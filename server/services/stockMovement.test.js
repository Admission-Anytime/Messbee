// Run with node --test. Set MONGOD_BIN to a local mongod executable for integration tests.
// All test databases live in a fresh local replica set. No application connection string is read.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const os = require('node:os');
const mongoose = require('mongoose');
const { calculateSale } = require('./saleTotals');
const products = require('../controllers/productController');
const inventory = require('../controllers/inventoryController');
const sales = require('../controllers/salesController');
const purchases = require('../controllers/purchaseController');
const transfers = require('../controllers/stockTransferController');
const batches = require('../controllers/batchController');
const counts = require('../controllers/stockCountController');
const purchasing = require('../controllers/purchaseWorkflowController');
const fulfillment = require('../controllers/salesWorkflowController');
const finance = require('../controllers/purchaseFinanceController');
const Supplier = require('../models/Supplier');
const Customer = require('../models/Customer');
const PurchaseOrder = require('../models/PurchaseOrder');
const SalesOrder = require('../models/SalesOrder');
const Product = require('../models/Product');
const Warehouse = require('../models/Warehouse');
const Balance = require('../models/StockBalance');
const Log = require('../models/InventoryLog');
const Batch = require('../models/ProductBatch');
const Sales = require('../models/Sales');
const testDb = (title, fn) => test(title, { skip: !process.env.MONGOD_BIN }, fn);

let proc, directory, exit;
before(async () => {
  if (!process.env.MONGOD_BIN) return;
  const socket = net.createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const host = '127.0.0.1:' + socket.address().port;
  socket.close();
  await once(socket, 'close');
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'messbee-test-'));
  proc = spawn(process.env.MONGOD_BIN, [
    '--dbpath', directory, '--bind_ip', '127.0.0.1', '--port', host.split(':')[1],
    '--replSet', 'inventoryTest', '--wiredTigerCacheSizeGB', '0.25',
    '--logpath', path.join(directory, 'mongod.log')
  ], { windowsHide: true, stdio: 'ignore' });
  exit = once(proc, 'exit');
  const uri = 'mongodb://' + host + '/inventory_test';
  const client = new mongoose.mongo.MongoClient(uri, { directConnection: true, serverSelectionTimeoutMS: 180000 });
  try {
    await client.db('admin').command({ replSetInitiate: { _id: 'inventoryTest', members: [{ _id: 0, host }] } });
  } finally {
    await client.close();
  }
  await mongoose.connect(uri, { replicaSet: 'inventoryTest', serverSelectionTimeoutMS: 180000 });
  await Promise.all(Object.values(mongoose.models).map(model => model.init()));
});

after(async () => {
  await mongoose.disconnect();
  if (proc?.pid && proc.exitCode === null) {
    proc.kill();
    await exit;
  }
  if (directory && path.dirname(directory) === path.resolve(os.tmpdir()) &&
      path.basename(directory).startsWith('messbee-test-')) {
    fs.rmSync(directory, { recursive: true, force: true, maxRetries: 4 });
  }
});

const id = () => new mongoose.Types.ObjectId();
const line = (product, quantity) => ({ product, quantity, sellingPrice: 35000, discount: 0, gst: 0 });
function client() {
  const user = { _id: id(), tenantId: id() };
  async function call(handler, body = {}, key, expected = 200) {
    const result = {
      code: 200, status(n) { this.code = n; return this; }, json(v) { this.value = v; }
    };
    await handler({ user, body, params: { id: key }, query: {} }, result, e => { throw e; });
    if (expected) assert.equal(result.code, expected, result.value?.message);
    return result;
  }
  return { user, call };
}

async function setup(opening = 10) {
  const { user, call } = client();
  const tenantId = user.tenantId;
  const product = (await call(products.createProduct, {
    name: 'LG AC', sellingPrice: 35000, purchasePrice: 30000, currentStock: opening
  }, null, 201)).value.data._id;
  const main = (await Warehouse.findOne({ tenantId, isPrimary: true }))._id;
  const branch = (await Warehouse.create({ tenantId, code: 'B', name: 'Branch' }))._id;
  const balance = async warehouse => (await Balance.findOne({ product, warehouse }))?.quantity || 0;
  const total = async () => (await Product.findById(product)).currentStock;
  return { user, call, tenantId, main, branch, product, balance, total };
}

test('repeated taps calculate both units, preserve discount and reject mismatched submitted totals', async () => {
  const { lineAmount, billAmount } = await import('../../client/src/pages/inventory_billing/saleMath.mjs');
  const item = { ...line('AC', 2), total: 35000 };
  assert.equal(billAmount([item]), 70000);
  assert.equal(calculateSale({ products: [item] }).grandTotal, 70000);
  assert.throws(() => calculateSale({ products: [item], grandTotal: 35000 }), /total differs/);
  const taxed = { ...item, discount: 555.54, gst: 18 };
  assert.equal(lineAmount(taxed), calculateSale({ products: [taxed] }).grandTotal);
  assert.throws(() => calculateSale({ products: [line('AC', -1)] }), /quantity/);
});

testDb('opening, transfer, legacy adjustment and warehouse recount conserve stock', async () => {
  const { call, main, branch, product, balance, total } = await setup();
  assert.equal((await Log.findOne({ product, type: 'opening' })).newStock, 10);
  const transfer = (await call(transfers.createTransfer, {
    fromWarehouse: main, toWarehouse: branch, items: [{ product, quantity: 4 }]
  }, null, 201)).value.data;
  await call(transfers.postTransfer, {}, transfer._id);
  await call(inventory.adjustStock, { productId: product, newStockLevel: 9 });
  assert.deepEqual([await balance(main), await balance(branch), await total()], [5, 4, 9]);
  await call(inventory.adjustStock, { productId: product, warehouse: branch, expected: 4, newStockLevel: 3 });
  await call(inventory.adjustStock, { productId: product, warehouse: branch, expected: 4, newStockLevel: 2 }, null, 400);
  assert.deepEqual([await balance(main), await balance(branch), await total()], [5, 3, 8]);
});

testDb('multi-line sale rollback, branch sale and tenant boundaries', async () => {
  const { call, main, branch, product, balance, total } = await setup(2);
  await call(purchases.createPurchase, {
    supplier: id(), warehouse: branch, products: [{ product, purchasePrice: 30000, quantity: 8, total: 240000 }],
    grandTotal: 240000
  }, null, 201);
  const customer = id();
  await call(sales.createSale, { customer, products: [line(product, 3)] }, null, 400);
  await call(sales.createSale, { customer, products: [line(product, 1), line(product, 2)] }, null, 400);
  assert.equal(await Sales.countDocuments({ 'products.product': product }), 0);
  assert.deepEqual([await balance(main), await balance(branch), await total()], [2, 8, 10]);
  await call(sales.createSale, { customer, products: [line(product, 3)], warehouse: branch }, null, 201);
  await client().call(inventory.adjustStock, { productId: product, warehouse: branch, newStockLevel: 100 }, null, 400);
  assert.deepEqual([await balance(main), await balance(branch), await total()], [2, 5, 7]);
});

testDb('two cashiers competing for one unit cannot both post', async () => {
  const { call, main, product, balance, total } = await setup(1);
  const results = await Promise.all(['A', 'B'].map(invoiceNumber =>
    call(sales.createSale, { invoiceNumber, customer: id(), products: [line(product, 1)] }, null, null)));
  assert.deepEqual(results.map(r => r.code).sort(), [201, 400]);
  assert.equal(await balance(main), 0);
  assert.equal(await total(), 0);
  assert.equal(await Log.countDocuments({ product, type: 'sale' }), 1);
});

testDb('batch transfer, reversal and count apply only their differences', async () => {
  const { call, main, branch, product, balance, total } = await setup(1);
  const batch = (await call(batches.createBatch, {
    product, warehouse: main, batchNumber: 'AC1', quantity: 6
  }, null, 201)).value.data._id;
  const transfer = (await call(transfers.createTransfer, {
    fromWarehouse: main, toWarehouse: branch, items: [{ product, quantity: 3, batch }]
  }, null, 201)).value.data;
  await call(transfers.postTransfer, {}, transfer._id);
  assert.equal((await Batch.findOne({ warehouse: branch, product })).quantity, 3);
  await call(transfers.reverseTransfer, {}, transfer._id);
  assert.equal((await Batch.findOne({ warehouse: branch, product })).quantity, 0);
  const count = (await call(counts.createCount, {
    warehouse: main, items: [{ product, batch, countedQuantity: 4 }]
  }, null, 201)).value.data;
  await call(counts.postCount, {}, count._id);
  assert.deepEqual([await balance(main), await total(), (await Batch.findById(batch)).quantity], [5, 5, 4]);
});

testDb('catalog edits and shop toggle preserve cost, selling price and stock', async () => {
  const { call, product } = await setup();
  const commerce = require('../controllers/commerceController');
  await call(commerce.updateProduct, { shop: true, price: 0, currentStock: 11, purchasePrice: 35000 }, product);
  await call(commerce.updateProduct, { name: 'LG AC edited', stock: 200 }, product);
  const row = await Product.findById(product);
  assert.deepEqual([row.shop, row.sellingPrice, row.purchasePrice, row.currentStock], [true, 35000, 30000, 10]);
});

testDb('legacy mismatch is reported and is corrected only after explicit review', async () => {
  const { call, product, main, total } = await setup();
  await Balance.updateOne({ product }, { $set: { quantity: 6 } });
  assert.equal((await call(inventory.getDifferences)).value.data.length, 1);
  assert.equal(await total(), 10);
  await call(inventory.adjustStock, {
    productId: product, warehouse: main, newStockLevel: 7, expectedTotal: 10, expectedWarehouseTotal: 6,
    notes: 'Counted at both locations', confirmCount: true
  });
  assert.equal(await total(), 7);
  assert.equal((await call(inventory.getDifferences)).value.data.length, 0);
});

testDb('receipts, deliveries and both returns post matching movements at the branch', async () => {
  const { call, tenantId, product, main, branch, balance, total } = await setup(2);
  const supplier = (await Supplier.create({ tenantId, companyName: 'Test', contactPerson: 'Buyer', mobile: '1000000000' }))._id;
  const customer = (await Customer.create({ tenantId, customerName: 'Test', mobile: '1000000001' }))._id;
  const base = { tenantId, warehouse: branch, status: 'approved' };
  const po = await PurchaseOrder.create({
    ...base, supplier, orderNumber: 'PO1', grandTotal: 150000,
    items: [{ product, purchasePrice: 30000, quantity: 5, total: 150000 }]
  });
  const so = await SalesOrder.create({
    ...base, customer, orderNumber: 'SO1', grandTotal: 70000,
    items: [{ product, sellingPrice: 35000, quantity: 2, total: 70000 }]
  });
  const row = { product: String(product), batchNumber: 'Lot B' };
  await call(purchasing.createGoodsReceipt, {
    purchaseOrder: po._id, items: [{ ...row, receivedQuantity: 5 }]
  }, null, 201);
  await call(fulfillment.createDelivery, {
    salesOrder: so._id, items: [{ ...row, deliveredQuantity: 2 }]
  }, null, 201);
  assert.equal((await Batch.findOne({ product, warehouse: branch })).quantity, 3);
  assert.deepEqual([await balance(main), await balance(branch), await total()], [2, 3, 5]);
  await call(fulfillment.createSalesReturn, {
    customer, warehouse: branch, items: [line(product, 1)]
  }, null, 201);
  assert.equal(await balance(branch), 4);
  await call(finance.createPurchaseReturn, {
    supplier, warehouse: branch, items: [{ product, quantity: 1, purchasePrice: 30000 }]
  }, null, 201);
  assert.deepEqual([await balance(main), await balance(branch), await total()], [2, 3, 5]);
  assert.equal(await Log.countDocuments({ product, warehouse: branch }), 4);
});

testDb('commerce opening creates a warehouse balance and shared log, invalid locations roll back', async () => {
  const { call, user } = client();
  const commerce = require('../controllers/commerceController');
  const input = { name: 'Branch AC', price: 35000, stock: 4, shop: false };
  const result = await call(commerce.createProduct, input, null, 201);
  const product = result.value.data._id;
  const entry = await Log.findOne({ product });
  assert.equal(entry.type, 'opening');
  assert.equal(String(entry.user), String(user._id));
  assert.equal((await Balance.findOne({ product })).quantity, 4);
  await call(commerce.createProduct, { ...input, name: 'Invalid', warehouse: id() }, null, 400);
  assert.equal(await Product.countDocuments({ tenantId: user.tenantId }), 1);
});

testDb('legacy settings preserve custom labels and support the shared editor and listing', async () => {
  const { tenantId, call, product, total } = await setup();
  const master = require('../controllers/inventoryMaster');
  const Master = require('../models/InventoryMaster');
  const commerce = require('../controllers/commerceController');
  const old = (await master.load(tenantId)).fields.filter(f => f.key !== 'goal')
    .map(f => f.key === 'name' ? { ...f, label: 'Stock item' } : f);
  await Master.create({ tenantId, version: 1, fields: old, masters: [] });
  const config = await master.load(tenantId);
  assert.equal(config.fields.find(f => f.key === 'name').label, 'Stock item');
  assert.equal(config.fields.filter(f => f.key === 'goal').length, 1);
  const update = await call(products.updateProduct, { goal: 12, currentStock: 55 }, product);
  assert.equal(update.value.data.goal, 12);
  assert.equal(update.value.data.shop, false);
  await call(commerce.updateProduct, { shop: true }, product);
  const change = await call(products.updateProduct, { sellingPrice: 37000 }, product);
  assert.equal(change.value.data.shop, true);
  assert.equal(change.value.data.metaSyncStatus, 'pending');
  assert.equal(change.value.data.purchasePrice, 30000);
  await call(products.updateProduct, { sku: 'CHANGED' }, product, 400);
  assert.equal(await total(), 10);
  const disabled = await call(products.updateProduct, { status: 'inactive' }, product);
  assert.equal(disabled.value.data.shop, false);
  await call(commerce.updateProduct, { shop: true }, product, 400);
});

testDb('product fields, custom layout and supplier links persist only within the current business', async () => {
  const { user, call } = client();
  const master = require('../controllers/inventoryMaster');
  const vendor = { companyName:'Local supplier', contactPerson:'Supplier', mobile:'123' };
  const own = await Supplier.create({ ...vendor, tenantId:user.tenantId });
  const other = await Supplier.create({ ...vendor, tenantId:id() });
  const config = (await call(master.get)).value;
  assert.deepEqual(config.suppliers.map(s => String(s._id)), [String(own._id)]);
  assert.equal(config.suppliers[0].mobile, undefined);
  const link = config.fields.find(f => f.key === 'preferredSupplier');
  link.initial = String(other._id);
  const unrelated = await master.load(id());
  assert.equal(unrelated.fields.find(f => f.key === 'preferredSupplier').initial, '');
  await call(master.save, config, null, 400);
  link.initial = String(own._id);
  config.sections = { section_custom1:'Shop details', ...config.sections };
  const model = config.fields.find(f => f.key === 'modelNumber');
  model.section = 'section_custom1';
  model.label = 'My model';
  const saved = (await call(master.save, config)).value;
  assert.equal(saved.sections.section_custom1, 'Shop details');
  const loaded = (await call(master.get)).value;
  assert.equal(loaded.fields.find(f => f.key === 'modelNumber').section, 'section_custom1');
  assert.equal(Object.keys(loaded.sections)[0], 'section_custom1');
  const data = { name:'Test model', modelNumber:'A001', packSize:'2.5', lengthCm:30, mrp:100, warrantyMonths:6 };
  await call(products.createProduct, { ...data, preferredSupplier:String(other._id) }, null, 400);
  const item = (await call(products.createProduct, data, null, 201)).value.data;
  assert.equal(String(item.preferredSupplier), String(own._id));
  await call(products.updateProduct, { preferredSupplier:String(other._id) }, item._id, 400);
  const updated = (await call(products.updateProduct, { mrp:'', rackBin:'B02' }, item._id)).value.data;
  assert.equal(updated.mrp, null);
  assert.equal(updated.packSize, 2.5);
  assert.equal(updated.lengthCm, 30);
  assert.equal(updated.modelNumber, 'A001');
  assert.equal(updated.warrantyMonths, 6);
  assert.equal(String(updated.preferredSupplier), String(own._id));
  const cleared = (await call(products.updateProduct, { preferredSupplier:'' }, item._id)).value.data;
  assert.equal(cleared.preferredSupplier, null);
});

testDb('upgrading a business with its own MRP preserves its custom value and avoids duplicate inputs', async () => {
  const { user, call } = client();
  const master = require('../controllers/inventoryMaster');
  const Master = require('../models/InventoryMaster');
  const fields = (await master.load(user.tenantId)).fields.filter(f => f.key !== 'mrp');
  fields.push({ key:'cf_oldmrp', label:'MRP', type:'currency', visible:true });
  await Master.create({ tenantId:user.tenantId, version:1, fields, masters:[] });
  const cfg = (await call(master.get)).value;
  assert.deepEqual(cfg.fields.filter(f => f.visible && f.label === 'MRP').map(f => f.key), ['cf_oldmrp']);
  const item = (await call(products.createProduct, { name:'Item', customFields:{cf_oldmrp:300} }, null, 201)).value.data;
  assert.equal(item.customFields.cf_oldmrp, 300);
});
