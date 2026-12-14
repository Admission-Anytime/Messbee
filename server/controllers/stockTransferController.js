const mongoose = require('mongoose');
const StockTransfer = require('../models/StockTransfer');
const Product = require('../models/Product');
const Warehouse = require('../models/Warehouse');
const StockBalance = require('../models/StockBalance');
const ProductBatch = require('../models/ProductBatch');
const InventoryLog = require('../models/InventoryLog');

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

exports.postTransfer = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const tenantId = tenantIdFor(req);
    const transfer = await StockTransfer.findOne({ _id: req.params.id, tenantId }).session(session);
    if (!transfer) throw new Error('Stock transfer not found');
    if (transfer.status === 'posted') throw new Error('Stock transfer is already posted');
    if (transfer.status === 'cancelled') throw new Error('Cancelled stock transfer cannot be posted');

    for (const item of transfer.items) {
      const quantity = Number(item.quantity);
      if (!Number.isInteger(quantity) || quantity <= 0) throw new Error('Transfer quantities must be positive whole numbers');

      const product = await Product.findOne({ _id: item.product, tenantId }).session(session);
      if (!product) throw new Error('One or more transfer products were not found');

      const source = await StockBalance.findOne({
        tenantId,
        warehouse: transfer.fromWarehouse,
        product: item.product
      }).session(session);
      if (!source || source.quantity < quantity) {
        throw new Error(`Insufficient stock for ${product.name} at source warehouse`);
      }

      await StockBalance.findOneAndUpdate(
        { tenantId, warehouse: transfer.fromWarehouse, product: item.product },
        { $inc: { quantity: -quantity } },
        { session }
      );
      await StockBalance.findOneAndUpdate(
        { tenantId, warehouse: transfer.toWarehouse, product: item.product },
        { $inc: { quantity } },
        { upsert: true, setDefaultsOnInsert: true, session }
      );

      if (item.batch) {
        const batch = await ProductBatch.findOne({
          _id: item.batch,
          tenantId,
          product: item.product,
          warehouse: transfer.fromWarehouse
        }).session(session);
        if (!batch || batch.quantity < quantity) throw new Error(`Insufficient stock in batch ${batch?.batchNumber || ''}`);
        await ProductBatch.findOneAndUpdate(
          { _id: item.batch, tenantId },
          { $inc: { quantity: -quantity } },
          { session }
        );
      }

      await InventoryLog.create([{
        tenantId,
        product: item.product,
        type: 'transfer-out',
        quantity: -quantity,
        previousStock: source.quantity,
        newStock: source.quantity - quantity,
        referenceId: transfer._id,
        referenceNumber: transfer.transferNumber,
        warehouse: transfer.fromWarehouse,
        batch: item.batch,
        variant: item.variant,
        notes: `Transferred to warehouse`
      }], { session });

      const destination = await StockBalance.findOne({
        tenantId,
        warehouse: transfer.toWarehouse,
        product: item.product
      }).session(session);
      const previousDestination = (destination?.quantity || 0) - quantity;
      await InventoryLog.create([{
        tenantId,
        product: item.product,
        type: 'transfer-in',
        quantity,
        previousStock: previousDestination,
        newStock: destination?.quantity || quantity,
        referenceId: transfer._id,
        referenceNumber: transfer.transferNumber,
        warehouse: transfer.toWarehouse,
        batch: item.batch,
        variant: item.variant,
        notes: `Transferred from source warehouse`
      }], { session });

    }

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

    for (const item of transfer.items) {
      const quantity = Number(item.quantity);
      const destination = await StockBalance.findOne({
        tenantId,
        warehouse: transfer.toWarehouse,
        product: item.product
      }).session(session);
      if (!destination || destination.quantity < quantity) {
        throw new Error('Destination warehouse has insufficient stock to reverse this transfer');
      }
      const source = await StockBalance.findOne({
        tenantId,
        warehouse: transfer.fromWarehouse,
        product: item.product
      }).session(session);

      await StockBalance.findOneAndUpdate(
        { tenantId, warehouse: transfer.toWarehouse, product: item.product },
        { $inc: { quantity: -quantity } },
        { session }
      );
      await StockBalance.findOneAndUpdate(
        { tenantId, warehouse: transfer.fromWarehouse, product: item.product },
        { $inc: { quantity } },
        { upsert: true, setDefaultsOnInsert: true, session }
      );

      if (item.batch) {
        await ProductBatch.findOneAndUpdate(
          { _id: item.batch, tenantId, product: item.product, warehouse: transfer.fromWarehouse },
          { $inc: { quantity } },
          { session }
        );
      }

      await InventoryLog.create([{
        tenantId,
        product: item.product,
        type: 'transfer-reversal',
        quantity: -quantity,
        previousStock: destination.quantity,
        newStock: destination.quantity - quantity,
        referenceId: transfer._id,
        referenceNumber: transfer.transferNumber,
        warehouse: transfer.toWarehouse,
        batch: item.batch,
        variant: item.variant,
        notes: `Reversal of transfer ${transfer.transferNumber}`
      }], { session });

      await InventoryLog.create([{
        tenantId,
        product: item.product,
        type: 'transfer-reversal',
        quantity,
        previousStock: source?.quantity || 0,
        newStock: (source?.quantity || 0) + quantity,
        referenceId: transfer._id,
        referenceNumber: transfer.transferNumber,
        warehouse: transfer.fromWarehouse,
        batch: item.batch,
        variant: item.variant,
        notes: `Stock returned from transfer ${transfer.transferNumber}`
      }], { session });
    }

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
