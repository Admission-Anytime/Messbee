const mongoose = require('mongoose');
const StockCount = require('../models/StockCount');
const Warehouse = require('../models/Warehouse');
const StockBalance = require('../models/StockBalance');
const Product = require('../models/Product');
const ProductBatch = require('../models/ProductBatch');
const InventoryLog = require('../models/InventoryLog');

const tenantIdFor = req => req.user.tenantId || req.user._id;

exports.getCounts = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const { status, warehouse, search, page = 1, limit = 20 } = req.query;
    const query = { tenantId };
    if (status) query.status = status;
    if (warehouse) query.warehouse = warehouse;
    if (search) query.countNumber = { $regex: search, $options: 'i' };

    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
    const [counts, total] = await Promise.all([
      StockCount.find(query)
        .populate('warehouse', 'name code')
        .populate('items.product', 'name sku unit')
        .sort({ countDate: -1, createdAt: -1 })
        .skip((currentPage - 1) * pageSize)
        .limit(pageSize),
      StockCount.countDocuments(query)
    ]);

    res.status(200).json({
      success: true,
      data: counts,
      pagination: { total, page: currentPage, pages: Math.ceil(total / pageSize) }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createCount = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const { warehouse, countDate, type, items, notes, status } = req.body;
    if (!warehouse) throw new Error('Warehouse is required');

    const warehouseExists = await Warehouse.findOne({ _id: warehouse, tenantId, status: 'active' });
    if (!warehouseExists) throw new Error('Active warehouse not found');
    if (!Array.isArray(items) || items.length === 0) throw new Error('Add at least one product to count');

    const normalizedItems = [];
    for (const item of items) {
      if (!item.product) throw new Error('Every count item requires a product');
      const countedQuantity = Number(item.countedQuantity);
      if (!Number.isInteger(countedQuantity) || countedQuantity < 0) {
        throw new Error('Counted quantities must be whole numbers greater than or equal to 0');
      }

      const balance = await StockBalance.findOne({ tenantId, warehouse, product: item.product });
      const systemQuantity = balance ? balance.quantity : 0;
      normalizedItems.push({
        product: item.product,
        variant: item.variant,
        batch: item.batch || undefined,
        systemQuantity,
        countedQuantity,
        variance: countedQuantity - systemQuantity,
        notes: item.notes
      });
    }

    const count = await StockCount.countDocuments({ tenantId });
    const countNumber = `SC-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;
    const stockCount = await StockCount.create({
      tenantId,
      countNumber,
      warehouse,
      countDate: countDate || new Date(),
      type: type === 'full' ? 'full' : 'cycle',
      items: normalizedItems,
      notes,
      status: status === 'in_progress' ? 'in_progress' : 'draft',
      createdBy: req.user._id
    });
    res.status(201).json({ success: true, data: stockCount });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.updateCountItem = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const stockCount = await StockCount.findOne({ _id: req.params.id, tenantId });
    if (!stockCount) return res.status(404).json({ success: false, message: 'Stock count not found' });
    if (!['draft', 'in_progress'].includes(stockCount.status)) {
      return res.status(400).json({ success: false, message: 'Only draft or in-progress counts can be edited' });
    }

    const item = stockCount.items.id(req.params.itemId);
    if (!item) return res.status(404).json({ success: false, message: 'Count item not found' });
    const countedQuantity = Number(req.body.countedQuantity);
    if (!Number.isInteger(countedQuantity) || countedQuantity < 0) {
      return res.status(400).json({ success: false, message: 'Counted quantity must be a whole number greater than or equal to 0' });
    }

    item.countedQuantity = countedQuantity;
    item.variance = countedQuantity - item.systemQuantity;
    item.notes = req.body.notes || item.notes;
    stockCount.status = 'in_progress';
    await stockCount.save();
    res.status(200).json({ success: true, data: stockCount });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.postCount = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const tenantId = tenantIdFor(req);
    const stockCount = await StockCount.findOne({ _id: req.params.id, tenantId }).session(session);
    if (!stockCount) throw new Error('Stock count not found');
    if (stockCount.status === 'posted') throw new Error('Stock count is already posted');
    if (stockCount.status === 'cancelled') throw new Error('Cancelled stock count cannot be posted');

    for (const item of stockCount.items) {
      if (!Number.isInteger(item.countedQuantity) || item.countedQuantity < 0) {
        throw new Error('Counted quantities must be whole numbers');
      }
      const countedQuantity = item.countedQuantity;
      const product = await Product.findOne({ _id: item.product, tenantId }).session(session);
      if (!product) throw new Error('One or more count products were not found');

      const previousBalance = await StockBalance.findOne({
        tenantId,
        warehouse: stockCount.warehouse,
        product: item.product
      }).session(session);
      const previousQuantity = previousBalance ? previousBalance.quantity : 0;
      const variance = countedQuantity - previousQuantity;
      item.variance = variance;

      await StockBalance.findOneAndUpdate(
        { tenantId, warehouse: stockCount.warehouse, product: item.product },
        { $set: { quantity: countedQuantity } },
        { upsert: true, setDefaultsOnInsert: true, session }
      );

      if (item.batch) {
        await ProductBatch.findOneAndUpdate(
          { _id: item.batch, tenantId, product: item.product, warehouse: stockCount.warehouse },
          { $set: { quantity: countedQuantity } },
          { session }
        );
      }

      if (variance !== 0) {
        await InventoryLog.create([{
          tenantId,
          product: item.product,
          type: 'count-adjustment',
          quantity: variance,
          previousStock: previousQuantity,
          newStock: countedQuantity,
          referenceId: stockCount._id,
          referenceNumber: stockCount.countNumber,
          warehouse: stockCount.warehouse,
          batch: item.batch,
          variant: item.variant,
          notes: `Physical stock count adjustment${item.notes ? `: ${item.notes}` : ''}`
        }], { session });
      }

      const aggregate = await StockBalance.aggregate([
        { $match: { tenantId: new mongoose.Types.ObjectId(tenantId), product: new mongoose.Types.ObjectId(item.product) } },
        { $group: { _id: null, quantity: { $sum: '$quantity' } } }
      ]).session(session);
      await Product.findByIdAndUpdate(
        item.product,
        { $set: { currentStock: aggregate[0]?.quantity || 0 } },
        { session }
      );
    }

    stockCount.status = 'posted';
    stockCount.postedBy = req.user._id;
    stockCount.postedAt = new Date();
    await stockCount.save({ session });
    await session.commitTransaction();
    session.endSession();
    res.status(200).json({ success: true, data: stockCount });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.cancelCount = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const stockCount = await StockCount.findOne({ _id: req.params.id, tenantId });
    if (!stockCount) return res.status(404).json({ success: false, message: 'Stock count not found' });
    if (stockCount.status === 'posted') {
      return res.status(400).json({ success: false, message: 'Posted stock counts cannot be cancelled' });
    }
    stockCount.status = 'cancelled';
    await stockCount.save();
    res.status(200).json({ success: true, data: stockCount });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};
