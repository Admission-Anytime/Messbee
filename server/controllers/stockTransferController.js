const mongoose = require('mongoose');
const StockTransfer = require('../models/StockTransfer');
const Warehouse = require('../models/Warehouse');
const ProductBatch = require('../models/ProductBatch');
const { postMovement } = require('../services/stockMovement');

const tenantIdFor = req => req.user.tenantId || req.user._id;

exports.getTransfers = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const { status, search, page = 1, limit = 20 } = req.query;
    const query = { tenantId };
    if (status) query.status = status;
    if (search) query.transferNumber = { $regex: search, $options: 'i' };

    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
    const [transfers, total] = await Promise.all([
      StockTransfer.find(query)
        .populate('fromWarehouse', 'name code')
        .populate('toWarehouse', 'name code')
        .populate('items.product', 'name sku unit')
        .sort({ transferDate: -1, createdAt: -1 })
        .skip((currentPage - 1) * pageSize)
        .limit(pageSize),
      StockTransfer.countDocuments(query)
    ]);
    res.status(200).json({
      success: true,
      data: transfers,
      pagination: { total, page: currentPage, pages: Math.ceil(total / pageSize) }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createTransfer = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const { fromWarehouse, toWarehouse, transferDate, items, notes, status } = req.body;
    if (!fromWarehouse || !toWarehouse) throw new Error('Source and destination warehouses are required');
    if (fromWarehouse === toWarehouse) throw new Error('Source and destination warehouses must be different');
    if (!Array.isArray(items) || items.length === 0) throw new Error('At least one transfer item is required');

    const warehouses = await Warehouse.find({
      _id: { $in: [fromWarehouse, toWarehouse] },
      tenantId,
      status: 'active'
    });
    if (warehouses.length !== 2) throw new Error('Active source or destination warehouse not found');

    const count = await StockTransfer.countDocuments({ tenantId });
    const transferNumber = `ST-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;

    const transfer = await StockTransfer.create({
      tenantId,
      transferNumber,
      fromWarehouse,
      toWarehouse,
      transferDate: transferDate || new Date(),
      items,
      notes,
      status: status === 'pending' ? 'pending' : 'draft',
      createdBy: req.user._id
    });
    res.status(201).json({ success: true, data: transfer });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

async function moveItems(session, transfer, user, reverse) {
  const { tenantId, fromWarehouse, toWarehouse } = transfer;
  const from = reverse ? toWarehouse : fromWarehouse;
  const to = reverse ? fromWarehouse : toWarehouse;
  for (const item of transfer.items) {
    const { product, quantity, variant } = item;
    if (!Number.isInteger(quantity) || quantity <= 0) throw new Error('Invalid transfer quantity');
    let sourceBatch, destinationBatch;
    if (item.batch) {
      const original = await ProductBatch.findOne({
        _id: item.batch, tenantId, product, warehouse: fromWarehouse
      }).session(session);
      if (!original) throw new Error('Source batch not found');
      const key = { tenantId, product, batchNumber: original.batchNumber };
      sourceBatch = await ProductBatch.findOneAndUpdate(
        { ...key, warehouse: from, quantity: { $gte: quantity } },
        { $inc: { quantity: -quantity } }, { session }
      );
      if (!sourceBatch) throw new Error('Insufficient batch quantity to move');
      const { manufacturingDate, expiryDate, purchasePrice, status } = sourceBatch;
      destinationBatch = await ProductBatch.findOneAndUpdate(
        { ...key, warehouse: to },
        { $inc: { quantity }, $setOnInsert: { manufacturingDate, expiryDate, purchasePrice, status } },
        { session, upsert: true, new: true }
      );
    }
    const details = {
      tenantId, user, product, variant, referenceId: transfer._id, referenceNumber: transfer.transferNumber,
      notes: reverse ? 'Transfer reversed' : 'Warehouse transfer'
    };
    await postMovement(session, {
      ...details, warehouse: from, batch: sourceBatch?._id, delta: -quantity,
      type: reverse ? 'transfer-reversal' : 'transfer-out'
    });
    await postMovement(session, {
      ...details, warehouse: to, batch: destinationBatch?._id, delta: quantity,
      type: reverse ? 'transfer-reversal' : 'transfer-in'
    });
  }
}

exports.postTransfer = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const tenantId = tenantIdFor(req);
    const transfer = await StockTransfer.findOne({ _id: req.params.id, tenantId }).session(session);
    if (!transfer) throw new Error('Stock transfer not found');
    if (transfer.status === 'posted') throw new Error('Stock transfer is already posted');
    if (transfer.status === 'cancelled') throw new Error('Cancelled stock transfer cannot be posted');

    await moveItems(session, transfer, req.user._id, false);

    transfer.status = 'posted';
    transfer.postedBy = req.user._id;
    transfer.postedAt = new Date();
    await transfer.save({ session });

    await session.commitTransaction();
    session.endSession();
    res.status(200).json({ success: true, data: transfer });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.reverseTransfer = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const tenantId = tenantIdFor(req);
    const transfer = await StockTransfer.findOne({ _id: req.params.id, tenantId }).session(session);
    if (!transfer) throw new Error('Stock transfer not found');
    if (transfer.status !== 'posted') throw new Error('Only posted transfers can be reversed');

    await moveItems(session, transfer, req.user._id, true);

    transfer.status = 'cancelled';
    transfer.cancelledAt = new Date();
    await transfer.save({ session });
    await session.commitTransaction();
    session.endSession();
    res.status(200).json({ success: true, data: transfer });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.cancelTransfer = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const transfer = await StockTransfer.findOne({ _id: req.params.id, tenantId });
    if (!transfer) return res.status(404).json({ success: false, message: 'Stock transfer not found' });
    if (transfer.status === 'posted') {
      return res.status(400).json({ success: false, message: 'Posted transfers must be reversed, not cancelled' });
    }
    transfer.status = 'cancelled';
    transfer.cancelledAt = new Date();
    await transfer.save();
    res.status(200).json({ success: true, data: transfer });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};
