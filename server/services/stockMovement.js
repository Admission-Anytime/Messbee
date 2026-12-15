const mongoose = require('mongoose');
const Product = require('../models/Product');
const Warehouse = require('../models/Warehouse');
const StockBalance = require('../models/StockBalance');
const InventoryLog = require('../models/InventoryLog');

function invalid(message) {
  throw Object.assign(new Error(message), { status: 400 });
}

function quantity(value) {
  if (!['number', 'string'].includes(typeof value) || String(value).trim() === '' ||
      !Number.isFinite(Number(value)) || Math.abs(Number(value)) > Number.MAX_SAFE_INTEGER) {
    invalid('Invalid stock quantity');
  }
  return Number(value);
}

async function resolveWarehouse(tenantId, id, session) {
  const filter = { tenantId, status: 'active' };
  if (id) {
    if (!mongoose.isObjectIdOrHexString(id)) invalid('Invalid warehouse');
    filter._id = id;
  }
  const found = await Warehouse.findOne(filter).sort({ isPrimary: -1, createdAt: 1 }).session(session);
  if (found) return found._id;
  if (id || await Warehouse.exists({ tenantId }).session(session)) invalid('Active warehouse not found');
  const [created] = await Warehouse.create([{
    tenantId, name: 'Main Warehouse', code: 'MAIN', isPrimary: true
  }], { session });
  return created._id;
}

// All writes belong to the same transaction as the originating document.
// Log quantities are local to the warehouse. Product.currentStock is a cached total.
async function postMovement(session, movement) {
  if (!session?.inTransaction()) throw new Error('Stock changes require a transaction');
  const { tenantId, product, warehouse, type, user, expected, target, delta, ...details } = movement;
  if (!warehouse || !mongoose.isObjectIdOrHexString(product)) invalid('Product and warehouse required');
  const location = await resolveWarehouse(tenantId, warehouse, session);
  const key = { tenantId, warehouse: location, product };
  const item = await Product.findOne({ tenantId, _id: product }).select('name currentStock').session(session);
  if (!item) invalid('Product not found');
  const balance = await StockBalance.findOne(key).session(session);
  const before = balance?.quantity ?? 0;
  if (expected !== undefined && before !== quantity(expected)) {
    invalid('Warehouse stock changed. Refresh and verify the count again.');
  }
  const change = target === undefined ? quantity(delta) : quantity(target) - before;
  const after = quantity(before + change);
  if (after < 0 || item.currentStock + change < 0) {
    invalid('Insufficient stock for ' + item.name + ' in selected warehouse. Available: ' + before);
  }
  if (!change) return { currentStock: item.currentStock, previousStock: before, newStock: before, quantity: 0 };

  const updated = await StockBalance.findOneAndUpdate(
    change < 0 ? { ...key, quantity: { $gte: -change } } : key,
    { $inc: { quantity: change } },
    { upsert: change > 0, new: true, session }
  );
  if (!updated) invalid('Insufficient stock at selected warehouse');
  const filter = { tenantId, _id: product };
  if (change < 0) filter.currentStock = { $gte: -change };
  const result = await Product.findOneAndUpdate(filter, { $inc: { currentStock: change } }, { session, new: true });
  if (!result) invalid('Product stock changed. Please refresh.');
  const entry = { ...key, type, user, ...details, quantity: change, previousStock: before, newStock: updated.quantity };
  await InventoryLog.create([entry], { session });
  return { ...entry, currentStock: result.currentStock };
}

async function createWithOpening(data, warehouseId, user) {
  const opening = quantity(data.currentStock ?? 0);
  if (opening < 0) invalid('Opening stock cannot be negative');
  if (!opening) return Product.create({ ...data, currentStock: 0 });
  return mongoose.connection.transaction(async session => {
    const warehouse = await resolveWarehouse(data.tenantId, warehouseId, session);
    const [item] = await Product.create([{ ...data, currentStock: 0 }], { session });
    await postMovement(session, {
      tenantId: data.tenantId, warehouse, product: item._id, user,
      type: 'opening', delta: opening, referenceId: item._id, referenceNumber: item.sku
    });
    return Product.findById(item._id).session(session);
  });
}

module.exports = { resolveWarehouse, postMovement, createWithOpening, quantity };
