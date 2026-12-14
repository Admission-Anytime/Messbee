const mongoose = require('mongoose');
const PurchaseOrder = require('../models/PurchaseOrder');
const GoodsReceipt = require('../models/GoodsReceipt');
const Supplier = require('../models/Supplier');
const Warehouse = require('../models/Warehouse');
const Product = require('../models/Product');
const StockBalance = require('../models/StockBalance');
const ProductBatch = require('../models/ProductBatch');
const InventoryLog = require('../models/InventoryLog');

const tenantIdFor = req => req.user.tenantId || req.user._id;

exports.getPurchaseOrders = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const { search, status, supplier, page = 1, limit = 20 } = req.query;
    const query = { tenantId };
    if (status) query.status = status;
    if (supplier) query.supplier = supplier;
    if (search) query.orderNumber = { $regex: search, $options: 'i' };
    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
    const [orders, total] = await Promise.all([
      PurchaseOrder.find(query)
        .populate('supplier', 'companyName contactPerson mobile')
        .populate('warehouse', 'name code')
        .populate('items.product', 'name sku unit')
        .sort({ orderDate: -1, createdAt: -1 })
        .skip((currentPage - 1) * pageSize)
        .limit(pageSize),
      PurchaseOrder.countDocuments(query)
    ]);
    res.status(200).json({ success: true, data: orders, pagination: { total, page: currentPage, pages: Math.ceil(total / pageSize) } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createPurchaseOrder = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const { supplier, warehouse, orderDate, expectedDate, items, freight, notes, status } = req.body;
    if (!supplier) throw new Error('Supplier is required');
    if (!warehouse) throw new Error('Receiving warehouse is required');
    if (!Array.isArray(items) || items.length === 0) throw new Error('At least one purchase item is required');

    const [supplierExists, warehouseExists] = await Promise.all([
      Supplier.findOne({ _id: supplier, tenantId }),
      Warehouse.findOne({ _id: warehouse, tenantId, status: 'active' })
    ]);
    if (!supplierExists) throw new Error('Supplier not found');
    if (!warehouseExists) throw new Error('Active warehouse not found');

    const normalizedItems = [];
    let subtotal = 0;
    for (const item of items) {
      const quantity = Number(item.quantity);
      const purchasePrice = Number(item.purchasePrice);
      const discount = Number(item.discount) || 0;
      const gst = Number(item.gst) || 0;
      if (!item.product || !Number.isInteger(quantity) || quantity <= 0) throw new Error('Invalid purchase order item');
      if (!Number.isFinite(purchasePrice) || purchasePrice < 0) throw new Error('Invalid purchase price');
      const product = await Product.findOne({ _id: item.product, tenantId });
      if (!product) throw new Error('One or more purchase products were not found');
      const net = purchasePrice * quantity - discount;
      const total = net + net * gst / 100;
      subtotal += total;
      normalizedItems.push({ product: item.product, quantity, receivedQuantity: 0, purchasePrice, discount, gst, total });
    }

    const count = await PurchaseOrder.countDocuments({ tenantId });
    const orderNumber = `PO-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;
    const order = await PurchaseOrder.create({
      tenantId,
      supplier,
      orderNumber,
      orderDate: orderDate || new Date(),
      expectedDate: expectedDate || undefined,
      warehouse,
      items: normalizedItems,
      freight: Number(freight) || 0,
      grandTotal: subtotal + (Number(freight) || 0),
      notes,
      status: status === 'approved' ? 'approved' : 'draft',
      createdBy: req.user._id,
      approvedBy: status === 'approved' ? req.user._id : undefined,
      approvedAt: status === 'approved' ? new Date() : undefined
    });
    res.status(201).json({ success: true, data: order });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.approvePurchaseOrder = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const order = await PurchaseOrder.findOne({ _id: req.params.id, tenantId });
    if (!order) return res.status(404).json({ success: false, message: 'Purchase order not found' });
    if (!['draft', 'cancelled'].includes(order.status)) return res.status(400).json({ success: false, message: 'Only draft purchase orders can be approved' });
    order.status = 'approved';
    order.approvedBy = req.user._id;
    order.approvedAt = new Date();
    await order.save();
    res.status(200).json({ success: true, data: order });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.cancelPurchaseOrder = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const order = await PurchaseOrder.findOne({ _id: req.params.id, tenantId });
    if (!order) return res.status(404).json({ success: false, message: 'Purchase order not found' });
    if (['received', 'closed'].includes(order.status)) return res.status(400).json({ success: false, message: 'A received purchase order cannot be cancelled' });
    order.status = 'cancelled';
    await order.save();
    res.status(200).json({ success: true, data: order });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.getGoodsReceipts = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const { search, status, page = 1, limit = 20 } = req.query;
    const query = { tenantId };
    if (status) query.status = status;
    if (search) query.receiptNumber = { $regex: search, $options: 'i' };
    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
    const [receipts, total] = await Promise.all([
      GoodsReceipt.find(query)
        .populate('purchaseOrder', 'orderNumber')
        .populate('supplier', 'companyName')
        .populate('warehouse', 'name code')
        .populate('items.product', 'name sku unit')
        .sort({ receiptDate: -1, createdAt: -1 })
        .skip((currentPage - 1) * pageSize)
        .limit(pageSize),
      GoodsReceipt.countDocuments(query)
    ]);
    res.status(200).json({ success: true, data: receipts, pagination: { total, page: currentPage, pages: Math.ceil(total / pageSize) } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createGoodsReceipt = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const tenantId = tenantIdFor(req);
    const { purchaseOrder, receiptDate, items, notes } = req.body;
    if (!purchaseOrder) throw new Error('Purchase order is required');
    if (!Array.isArray(items) || items.length === 0) throw new Error('At least one received item is required');

    const order = await PurchaseOrder.findOne({ _id: purchaseOrder, tenantId }).session(session);
    if (!order) throw new Error('Purchase order not found');
    if (!['approved', 'partially_received'].includes(order.status)) throw new Error('Purchase order must be approved before receiving goods');

    const normalizedItems = [];
    for (const item of items) {
      const quantity = Number(item.receivedQuantity);
      if (!Number.isInteger(quantity) || quantity <= 0) throw new Error('Received quantities must be positive whole numbers');
      const orderItem = order.items.find(value => value.product.toString() === item.product);
      if (!orderItem) throw new Error('Received product is not part of the purchase order');
      const remaining = orderItem.quantity - orderItem.receivedQuantity;
      if (quantity > remaining) throw new Error(`Received quantity exceeds remaining quantity for ${item.product}`);

      normalizedItems.push({
        product: item.product,
        orderedQuantity: orderItem.quantity,
        receivedQuantity: quantity,
        purchasePrice: orderItem.purchasePrice,
        batchNumber: item.batchNumber,
        expiryDate: item.expiryDate || undefined
      });
    }

    const count = await GoodsReceipt.countDocuments({ tenantId });
    const receiptNumber = `GRN-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;
    const receipt = await GoodsReceipt.create([{
      tenantId,
      purchaseOrder: order._id,
      supplier: order.supplier,
      warehouse: order.warehouse,
      receiptNumber,
      receiptDate: receiptDate || new Date(),
      items: normalizedItems,
      notes,
      status: 'posted',
      postedBy: req.user._id,
      postedAt: new Date()
    }], { session });

    for (const item of normalizedItems) {
      const product = await Product.findOne({ _id: item.product, tenantId }).session(session);
      if (!product) throw new Error('Product not found');
      const previousStock = product.currentStock;
      const newStock = previousStock + item.receivedQuantity;

      await Product.findByIdAndUpdate(item.product, { $inc: { currentStock: item.receivedQuantity } }, { session });
      await StockBalance.findOneAndUpdate(
        { tenantId, warehouse: order.warehouse, product: item.product },
        { $inc: { quantity: item.receivedQuantity } },
        { upsert: true, setDefaultsOnInsert: true, session }
      );

      if (item.batchNumber) {
        await ProductBatch.findOneAndUpdate(
          { tenantId, warehouse: order.warehouse, product: item.product, batchNumber: item.batchNumber },
          {
            $inc: { quantity: item.receivedQuantity },
            $set: { expiryDate: item.expiryDate || undefined, purchasePrice: item.purchasePrice }
          },
          { upsert: true, setDefaultsOnInsert: true, session }
        );
      }

      await InventoryLog.create([{
        tenantId,
        product: item.product,
        type: 'purchase',
        quantity: item.receivedQuantity,
        previousStock,
        newStock,
        referenceId: receipt[0]._id,
        referenceNumber: receiptNumber,
        warehouse: order.warehouse,
        notes: `Goods received against ${order.orderNumber}`
      }], { session });

      const orderItem = order.items.find(value => value.product.toString() === item.product);
      orderItem.receivedQuantity += item.receivedQuantity;
    }

    const allReceived = order.items.every(item => item.receivedQuantity >= item.quantity);
    order.status = allReceived ? 'received' : 'partially_received';
    await order.save({ session });

    await session.commitTransaction();
    session.endSession();
    res.status(201).json({ success: true, data: receipt[0] });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    res.status(400).json({ success: false, message: error.message });
  }
};
