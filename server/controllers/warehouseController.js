const mongoose = require('mongoose');
const Warehouse = require('../models/Warehouse');
const StockBalance = require('../models/StockBalance');

exports.getWarehouses = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const { search, status, page = 1, limit = 20 } = req.query;
    const query = { tenantId };

    if (!search && !status) {
      const count = await Warehouse.countDocuments({ tenantId });
      if (count === 0) {
        await Warehouse.create({
          tenantId,
          name: 'Main Warehouse',
          code: 'MAIN',
          type: 'main',
          isPrimary: true,
          status: 'active'
        });
      }
    }

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { code: { $regex: search, $options: 'i' } }
      ];
    }
    if (status) query.status = status;

    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
    const [warehouses, total] = await Promise.all([
      Warehouse.find(query).sort({ isPrimary: -1, name: 1 }).skip((currentPage - 1) * pageSize).limit(pageSize),
      Warehouse.countDocuments(query)
    ]);

    res.status(200).json({
      success: true,
      data: warehouses,
      pagination: { total, page: currentPage, pages: Math.ceil(total / pageSize) }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getWarehouse = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const warehouse = await Warehouse.findOne({ _id: req.params.id, tenantId });
    if (!warehouse) return res.status(404).json({ success: false, message: 'Warehouse not found' });
    res.status(200).json({ success: true, data: warehouse });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createWarehouse = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const payload = { ...req.body, tenantId };

    if (payload.isPrimary) {
      await Warehouse.updateMany({ tenantId, isPrimary: true }, { $set: { isPrimary: false } }, { session });
    }

    const warehouse = await Warehouse.create([payload], { session });
    await session.commitTransaction();
    session.endSession();
    res.status(201).json({ success: true, data: warehouse[0] });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    if (error.code === 11000) {
      return res.status(400).json({ success: false, message: 'Warehouse code already exists' });
    }
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.updateWarehouse = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const existing = await Warehouse.findOne({ _id: req.params.id, tenantId }).session(session);
    if (!existing) throw new Error('Warehouse not found');

    if (req.body.isPrimary) {
      await Warehouse.updateMany(
        { tenantId, isPrimary: true, _id: { $ne: existing._id } },
        { $set: { isPrimary: false } },
        { session }
      );
    }

    const warehouse = await Warehouse.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      req.body,
      { new: true, runValidators: true, session }
    );
    await session.commitTransaction();
    session.endSession();
    res.status(200).json({ success: true, data: warehouse });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    if (error.code === 11000) {
      return res.status(400).json({ success: false, message: 'Warehouse code already exists' });
    }
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteWarehouse = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const stockCount = await StockBalance.countDocuments({ tenantId, warehouse: req.params.id, quantity: { $ne: 0 } });
    if (stockCount > 0) {
      return res.status(400).json({ success: false, message: 'Warehouse cannot be deleted while it holds stock' });
    }

    const warehouse = await Warehouse.findOneAndDelete({ _id: req.params.id, tenantId, isPrimary: false });
    if (!warehouse) {
      return res.status(400).json({ success: false, message: 'Warehouse not found or primary warehouse cannot be deleted' });
    }
    await StockBalance.deleteMany({ tenantId, warehouse: req.params.id });
    res.status(200).json({ success: true, data: {} });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getWarehouseStock = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const stock = await StockBalance.find({ tenantId, warehouse: req.params.id, quantity: { $ne: 0 } })
      .populate('product', 'name sku unit currentStock purchasePrice sellingPrice minimumStock')
      .sort({ updatedAt: -1 });
    res.status(200).json({ success: true, data: stock });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
