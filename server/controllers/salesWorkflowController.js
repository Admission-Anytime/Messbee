const mongoose = require('mongoose');
const SalesOrder = require('../models/SalesOrder');
const DeliveryChallan = require('../models/DeliveryChallan');
const Sales = require('../models/Sales');
const SalesReturn = require('../models/SalesReturn');
const Customer = require('../models/Customer');
const CustomerReceipt = require('../models/CustomerReceipt');
const Warehouse = require('../models/Warehouse');
const Product = require('../models/Product');
const StockBalance = require('../models/StockBalance');
const InventoryLog = require('../models/InventoryLog');

const tenantIdFor = req => req.user.tenantId || req.user._id;

exports.getSalesOrders = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const { search, status, page = 1, limit = 20 } = req.query;
    const query = { tenantId };
    if (status) query.status = status;
    if (search) query.orderNumber = { $regex: search, $options: 'i' };
    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
    const [orders, total] = await Promise.all([
      SalesOrder.find(query).populate('customer', 'customerName mobile').populate('warehouse', 'name code').populate('items.product', 'name sku unit').sort({ orderDate: -1 }).skip((currentPage - 1) * pageSize).limit(pageSize),
      SalesOrder.countDocuments(query)
    ]);
    res.status(200).json({ success: true, data: orders, pagination: { total, page: currentPage, pages: Math.ceil(total / pageSize) } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createSalesOrder = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const { customer, warehouse, orderDate, deliveryDate, items, notes, status } = req.body;
    if (!customer) throw new Error('Customer is required');
    if (!warehouse) throw new Error('Warehouse is required');
    if (!Array.isArray(items) || items.length === 0) throw new Error('At least one sales item is required');
    const [customerExists, warehouseExists] = await Promise.all([
      Customer.findOne({ _id: customer, tenantId }),
      Warehouse.findOne({ _id: warehouse, tenantId, status: 'active' })
    ]);
    if (!customerExists) throw new Error('Customer not found');
    if (!warehouseExists) throw new Error('Active warehouse not found');

    const normalizedItems = [];
    let grandTotal = 0;
    for (const item of items) {
      const quantity = Number(item.quantity);
      const sellingPrice = Number(item.sellingPrice);
      const discount = Number(item.discount) || 0;
      const gst = Number(item.gst) || 0;
      if (!item.product || !Number.isInteger(quantity) || quantity <= 0) throw new Error('Invalid sales item');
      const product = await Product.findOne({ _id: item.product, tenantId });
      if (!product) throw new Error('One or more sales products were not found');
      const net = sellingPrice * quantity - discount;
      const total = net + net * gst / 100;
      grandTotal += total;
      normalizedItems.push({ product: item.product, quantity, deliveredQuantity: 0, sellingPrice, discount, gst, total });
    }
    const count = await SalesOrder.countDocuments({ tenantId });
    const orderNumber = `SO-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;
    const order = await SalesOrder.create({
      tenantId, customer, warehouse, orderNumber,
      orderDate: orderDate || new Date(), deliveryDate: deliveryDate || undefined,
      items: normalizedItems, grandTotal, notes,
      status: status === 'approved' ? 'approved' : 'draft',
      createdBy: req.user._id
    });
    res.status(201).json({ success: true, data: order });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.approveSalesOrder = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const order = await SalesOrder.findOne({ _id: req.params.id, tenantId });
    if (!order) return res.status(404).json({ success: false, message: 'Sales order not found' });
    if (order.status !== 'draft') return res.status(400).json({ success: false, message: 'Only draft sales orders can be approved' });
    order.status = 'approved';
    await order.save();
    res.status(200).json({ success: true, data: order });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.cancelSalesOrder = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const order = await SalesOrder.findOne({ _id: req.params.id, tenantId });
    if (!order) return res.status(404).json({ success: false, message: 'Sales order not found' });
    if (['delivered', 'closed'].includes(order.status)) return res.status(400).json({ success: false, message: 'A delivered sales order cannot be cancelled' });
    order.status = 'cancelled';
    await order.save();
    res.status(200).json({ success: true, data: order });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.getDeliveries = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const { status, search, page = 1, limit = 20 } = req.query;
    const query = { tenantId };
    if (status) query.status = status;
    if (search) query.challanNumber = { $regex: search, $options: 'i' };
    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
    const [deliveries, total] = await Promise.all([
      DeliveryChallan.find(query).populate('salesOrder', 'orderNumber').populate('customer', 'customerName mobile').populate('warehouse', 'name code').populate('items.product', 'name sku unit').sort({ challanDate: -1 }).skip((currentPage - 1) * pageSize).limit(pageSize),
      DeliveryChallan.countDocuments(query)
    ]);
    res.status(200).json({ success: true, data: deliveries, pagination: { total, page: currentPage, pages: Math.ceil(total / pageSize) } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createDelivery = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const tenantId = tenantIdFor(req);
    const { salesOrder, challanDate, items, notes } = req.body;
    if (!salesOrder) throw new Error('Sales order is required');
    if (!Array.isArray(items) || items.length === 0) throw new Error('At least one delivery item is required');
    const order = await SalesOrder.findOne({ _id: salesOrder, tenantId }).session(session);
    if (!order) throw new Error('Sales order not found');
    if (!['approved', 'partially_delivered'].includes(order.status)) throw new Error('Sales order must be approved before delivery');

    const normalizedItems = [];
    for (const item of items) {
      const quantity = Number(item.deliveredQuantity);
      if (!Number.isInteger(quantity) || quantity <= 0) throw new Error('Delivered quantities must be positive whole numbers');
      const orderItem = order.items.find(value => value.product.toString() === item.product);
      if (!orderItem) throw new Error('Delivery product is not part of the sales order');
      const remaining = orderItem.quantity - orderItem.deliveredQuantity;
      if (quantity > remaining) throw new Error('Delivered quantity exceeds remaining order quantity');

      const product = await Product.findOne({ _id: item.product, tenantId }).session(session);
      if (!product) throw new Error('Delivery product not found');
      const balance = await StockBalance.findOne({ tenantId, warehouse: order.warehouse, product: item.product }).session(session);
      if (!balance || balance.quantity < quantity) throw new Error(`Insufficient stock for ${product.name}`);

      normalizedItems.push({ product: item.product, orderedQuantity: orderItem.quantity, deliveredQuantity: quantity, sellingPrice: orderItem.sellingPrice, batchNumber: item.batchNumber });
    }

    const count = await DeliveryChallan.countDocuments({ tenantId });
    const challanNumber = `DC-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;
    const challan = await DeliveryChallan.create([{
      tenantId, salesOrder: order._id, customer: order.customer, warehouse: order.warehouse,
      challanNumber, challanDate: challanDate || new Date(), items: normalizedItems, notes,
      status: 'posted', postedBy: req.user._id, postedAt: new Date()
    }], { session });

    for (const item of normalizedItems) {
      const product = await Product.findOne({ _id: item.product, tenantId }).session(session);
      const balance = await StockBalance.findOne({ tenantId, warehouse: order.warehouse, product: item.product }).session(session);
      const previousStock = balance.quantity;
      const newStock = previousStock - item.deliveredQuantity;

      await StockBalance.findOneAndUpdate(
        { tenantId, warehouse: order.warehouse, product: item.product },
        { $inc: { quantity: -item.deliveredQuantity } },
        { session }
      );
      await Product.findByIdAndUpdate(item.product, { $inc: { currentStock: -item.deliveredQuantity } }, { session });
      await InventoryLog.create([{
        tenantId, product: item.product, type: 'delivery', quantity: -item.deliveredQuantity,
        previousStock, newStock, referenceId: challan[0]._id, referenceNumber: challanNumber,
        warehouse: order.warehouse, notes: `Delivered against ${order.orderNumber}`
      }], { session });

      const orderItem = order.items.find(value => value.product.toString() === item.product);
      orderItem.deliveredQuantity += item.deliveredQuantity;
    }

    order.status = order.items.every(item => item.deliveredQuantity >= item.quantity) ? 'delivered' : 'partially_delivered';
    await order.save({ session });
    await session.commitTransaction();
    session.endSession();
    res.status(201).json({ success: true, data: challan[0] });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.getSalesReturns = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const { status, page = 1, limit = 20 } = req.query;
    const query = { tenantId };
    if (status) query.status = status;
    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
    const [returns, total] = await Promise.all([
      SalesReturn.find(query).populate('customer', 'customerName mobile').populate('warehouse', 'name code').populate('sales', 'invoiceNumber').populate('items.product', 'name sku unit').sort({ returnDate: -1 }).skip((currentPage - 1) * pageSize).limit(pageSize),
      SalesReturn.countDocuments(query)
    ]);
    res.status(200).json({ success: true, data: returns, pagination: { total, page: currentPage, pages: Math.ceil(total / pageSize) } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createSalesReturn = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const tenantId = tenantIdFor(req);
    const { sales, customer, warehouse, returnDate, items, reason } = req.body;
    if (!customer || !warehouse) throw new Error('Customer and warehouse are required');
    if (!Array.isArray(items) || items.length === 0) throw new Error('At least one return item is required');
    const customerExists = await Customer.findOne({ _id: customer, tenantId }).session(session);
    if (!customerExists) throw new Error('Customer not found');

    const normalizedItems = [];
    let grandTotal = 0;
    for (const item of items) {
      const quantity = Number(item.quantity);
      const sellingPrice = Number(item.sellingPrice);
      const gst = Number(item.gst) || 0;
      if (!item.product || !Number.isInteger(quantity) || quantity <= 0) throw new Error('Invalid sales return item');
      const product = await Product.findOne({ _id: item.product, tenantId }).session(session);
      if (!product) throw new Error('One or more return products were not found');
      const net = sellingPrice * quantity;
      const total = net + net * gst / 100;
      grandTotal += total;
      normalizedItems.push({ product: item.product, quantity, sellingPrice, gst, total });
    }

    const count = await SalesReturn.countDocuments({ tenantId });
    const returnNumber = `SR-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;
    const salesReturn = await SalesReturn.create([{
      tenantId, sales: sales || undefined, customer, warehouse, returnNumber,
      returnDate: returnDate || new Date(), items: normalizedItems, grandTotal, reason,
      status: 'posted', postedBy: req.user._id, postedAt: new Date()
    }], { session });

    for (const item of normalizedItems) {
      const product = await Product.findOne({ _id: item.product, tenantId }).session(session);
      const balance = await StockBalance.findOne({ tenantId, warehouse, product: item.product }).session(session);
      const previousStock = balance ? balance.quantity : 0;

      await Product.findByIdAndUpdate(item.product, { $inc: { currentStock: item.quantity } }, { session });
      await StockBalance.findOneAndUpdate(
        { tenantId, warehouse, product: item.product },
        { $inc: { quantity: item.quantity } },
        { upsert: true, setDefaultsOnInsert: true, session }
      );
      await InventoryLog.create([{
        tenantId, product: item.product, type: 'sales-return', quantity: item.quantity,
        previousStock, newStock: previousStock + item.quantity, referenceId: salesReturn[0]._id,
        referenceNumber: returnNumber, warehouse, notes: reason || 'Sales return / credit note'
      }], { session });
    }
    await session.commitTransaction();
    session.endSession();
    res.status(201).json({ success: true, data: salesReturn[0] });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    res.status(400).json({ success: false, message: error.message });
  }
};
