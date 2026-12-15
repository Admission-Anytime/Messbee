const mongoose = require('mongoose');
const ProductBatch = require('../models/ProductBatch');
const Warehouse = require('../models/Warehouse');
const { postMovement } = require('../services/stockMovement');

exports.getBatches = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const { productId, warehouseId, search, expiryWithin, page = 1, limit = 20 } = req.query;
    const query = { tenantId };

    if (productId) query.product = productId;
    if (warehouseId) query.warehouse = warehouseId;
    if (search) query.batchNumber = { $regex: search, $options: 'i' };
    if (expiryWithin) {
      const end = new Date();
      end.setDate(end.getDate() + parseInt(expiryWithin, 10));
      query.expiryDate = { $gte: new Date(), $lte: end };
    }

    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
    const [batches, total] = await Promise.all([
      ProductBatch.find(query)
        .populate('product', 'name sku unit')
        .populate('warehouse', 'name code')
        .sort({ expiryDate: 1, createdAt: -1 })
        .skip((currentPage - 1) * pageSize)
        .limit(pageSize),
      ProductBatch.countDocuments(query)
    ]);

    res.status(200).json({
      success: true,
      data: batches,
      pagination: { total, page: currentPage, pages: Math.ceil(total / pageSize) }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createBatch = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const { product, warehouse, batchNumber, manufacturingDate, expiryDate, quantity, purchasePrice } = req.body;

    if (!product || !warehouse || !batchNumber) {
      throw new Error('Product, warehouse and batch number are required');
    }

    const batchQuantity = Number(quantity);
    if (!Number.isFinite(batchQuantity) || batchQuantity < 0) {
      throw new Error('Batch quantity must be zero or greater');
    }

    const warehouseExists = await Warehouse.findOne({ _id: warehouse, tenantId, status: 'active' }).session(session);
    if (!warehouseExists) throw new Error('Warehouse not found');

    const batch = await ProductBatch.create([{
      tenantId,
      product,
      warehouse,
      batchNumber: batchNumber.trim(),
      manufacturingDate: manufacturingDate || undefined,
      expiryDate: expiryDate || undefined,
      quantity: batchQuantity,
      purchasePrice: Number(purchasePrice) || 0
    }], { session });

    await postMovement(session, {
      tenantId, product, warehouse, user: req.user._id, type: 'adjustment', delta: batchQuantity,
      batch: batch[0]._id, referenceId: batch[0]._id, referenceNumber: batchNumber, notes: 'Batch opening'
    });

    await session.commitTransaction();
    session.endSession();
    res.status(201).json({ success: true, data: batch[0] });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    if (error.code === 11000) {
      return res.status(400).json({ success: false, message: 'This batch already exists in the selected warehouse' });
    }
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.adjustBatch = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const batchQuantity = Number(req.body.quantity);
    if (!Number.isInteger(batchQuantity) || batchQuantity < 0) {
      throw new Error('Batch quantity must be a whole number greater than or equal to 0');
    }

    const batch = await ProductBatch.findOne({ _id: req.params.id, tenantId }).session(session);
    if (!batch) throw new Error('Batch not found');

    const difference = batchQuantity - batch.quantity;
    batch.quantity = batchQuantity;
    batch.status = batchQuantity === 0 ? 'exhausted' : 'active';
    await batch.save({ session });

    await postMovement(session, {
      tenantId, warehouse: batch.warehouse, product: batch.product, user: req.user._id,
      type: 'adjustment', delta: difference, batch: batch._id,
      referenceId: batch._id, referenceNumber: batch.batchNumber, notes: 'Batch adjustment'
    });

    await session.commitTransaction();
    session.endSession();
    res.status(200).json({ success: true, data: batch });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.getExpirySummary = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const now = new Date();
    const [expired, expiring30, expiring60, expiring90] = await Promise.all([
      ProductBatch.countDocuments({ tenantId, quantity: { $gt: 0 }, expiryDate: { $lt: now } }),
      ProductBatch.countDocuments({ tenantId, quantity: { $gt: 0 }, expiryDate: { $gte: now, $lte: new Date(now.getTime() + 30 * 86400000) } }),
      ProductBatch.countDocuments({ tenantId, quantity: { $gt: 0 }, expiryDate: { $gt: new Date(now.getTime() + 30 * 86400000), $lte: new Date(now.getTime() + 60 * 86400000) } }),
      ProductBatch.countDocuments({ tenantId, quantity: { $gt: 0 }, expiryDate: { $gt: new Date(now.getTime() + 60 * 86400000), $lte: new Date(now.getTime() + 90 * 86400000) } })
    ]);
    res.status(200).json({ success: true, data: { expired, expiring30, expiring60, expiring90 } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
