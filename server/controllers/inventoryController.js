const Product = require('../models/Product');
const InventoryLog = require('../models/InventoryLog');
const { postMovement, resolveWarehouse, quantity } = require('../services/stockMovement');
const StockBalance = require('../models/StockBalance');
const mongoose = require('mongoose');

exports.getInventoryLogs = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const { productId, type, dateFrom, dateTo, page = 1, limit = 15 } = req.query;

    let query = { tenantId };

    if (productId) query.product = productId;
    if (type) query.type = type;
    if (dateFrom || dateTo) {
      query.createdAt = {};
      if (dateFrom) query.createdAt.$gte = new Date(`${dateFrom}T00:00:00.000Z`);
      if (dateTo) query.createdAt.$lte = new Date(`${dateTo}T23:59:59.999Z`);
    }

    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(limit, 10) || 15, 1), 100);

    const logs = await InventoryLog.find(query)
      .populate('product', 'name sku currentStock')
      .populate('warehouse', 'name')
      .sort({ createdAt: -1 })
      .skip((currentPage - 1) * pageSize)
      .limit(pageSize);

    const total = await InventoryLog.countDocuments(query);

    res.status(200).json({
      success: true,
      data: logs,
      pagination: {
        total,
        page: currentPage,
        pages: Math.ceil(total / pageSize),
        limit: pageSize
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getLowStockAlerts = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const products = await Product.find({ 
      tenantId,
      currentStock: { $gt: 0 },
      $expr: { $lte: ['$currentStock', '$minimumStock'] }
    }).sort({ currentStock: 1 });

    res.status(200).json({ success: true, data: products });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getOutofStock = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const products = await Product.find({ tenantId, currentStock: { $lte: 0 } })
      .sort({ name: 1 });

    res.status(200).json({ success: true, data: products });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getInventorySummary = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [summary, lowStockCount, outOfStockCount, movementToday] = await Promise.all([
      Product.aggregate([
        { $match: { tenantId: new mongoose.Types.ObjectId(tenantId), status: 'active' } },
        {
          $group: {
            _id: null,
            totalProducts: { $sum: 1 },
            totalUnits: { $sum: { $max: ['$currentStock', 0] } },
            purchaseStockValue: {
              $sum: {
                $multiply: [{ $max: ['$currentStock', 0] }, { $ifNull: ['$purchasePrice', 0] }]
              }
            },
            sellingStockValue: {
              $sum: {
                $multiply: [{ $max: ['$currentStock', 0] }, { $ifNull: ['$sellingPrice', 0] }]
              }
            }
          }
        }
      ]),
      Product.countDocuments({
        tenantId,
        status: 'active',
        currentStock: { $gt: 0 },
        $expr: { $lte: ['$currentStock', '$minimumStock'] }
      }),
      Product.countDocuments({
        tenantId,
        status: 'active',
        currentStock: { $lte: 0 }
      }),
      InventoryLog.countDocuments({
        tenantId,
        createdAt: { $gte: startOfToday }
      })
    ]);

    res.status(200).json({
      success: true,
      data: {
        totalProducts: summary[0]?.totalProducts || 0,
        totalUnits: summary[0]?.totalUnits || 0,
        purchaseStockValue: summary[0]?.purchaseStockValue || 0,
        sellingStockValue: summary[0]?.sellingStockValue || 0,
        lowStockCount,
        outOfStockCount,
        movementToday
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Compare existing records without assuming which quantity is correct.
exports.getDifferences = async (req, res) => {
  try {
    const tenantId = new mongoose.Types.ObjectId(req.user.tenantId || req.user._id);
    const data = await Product.aggregate([
      { $match: { tenantId } },
      { $lookup: {
        from: StockBalance.collection.name, localField: '_id', foreignField: 'product',
        pipeline: [{ $match: { tenantId } }, { $project: { quantity: 1, warehouse: 1 } }],
        as: 'balances'
      } },
      { $project: { name: 1, sku: 1, unit: 1, currentStock: 1, warehouseTotal: { $sum: '$balances.quantity' },
        minimum: { $min: '$balances.quantity' } } },
      { $match: { $or: [
        { $expr: { $gt: [{ $abs: { $subtract: ['$currentStock', '$warehouseTotal'] } }, 0.000001] } },
        { minimum: { $lt: 0 } }
      ] } },
      { $sort: { name: 1 } }
    ]);
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.adjustStock = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const { productId, warehouse, newStockLevel, notes, expected } = req.body;
    const target = quantity(newStockLevel);
    if (target < 0) throw new Error('Stock cannot be negative');
    const result = await mongoose.connection.transaction(async session => {
      const location = await resolveWarehouse(tenantId, warehouse, session);
      const movement = {
        tenantId, warehouse: location, product: productId, user: req.user._id,
        type: 'adjustment', notes: notes || 'Manual stock adjustment', expected
      };
      if (warehouse) {
        const result = await postMovement(session, { ...movement, target });
        if (req.body.confirmCount === true) {
          if (!notes?.trim()) throw new Error('Enter a reason for the correction');
          const balances = await StockBalance.find({ tenantId, product: productId }).session(session);
          if (balances.some(row => row.quantity < 0)) throw new Error('Resolve negative warehouse quantities first');
          const sum = balances.reduce((total, row) => total + row.quantity, 0);
          const previousTotal = result.currentStock - result.quantity;
          if (previousTotal !== quantity(req.body.expectedTotal) ||
              Math.abs(sum - result.quantity - quantity(req.body.expectedWarehouseTotal)) > 0.000001) {
            throw new Error('Product balances changed. Refresh before confirming the count.');
          }
          if (result.currentStock !== sum) {
            await Product.updateOne({ _id: productId, tenantId }, { $set: { currentStock: sum } }, { session });
            await InventoryLog.create([{
              tenantId, user: req.user._id, product: productId, type: 'reconciliation',
              previousStock: result.currentStock, newStock: sum, quantity: sum - result.currentStock, notes
            }], { session });
            result.currentStock = sum;
          }
        }
        return result;
      }
      // Legacy clients send a business-wide target. Only apply its difference to Main.
      const item = await Product.findOne({ _id: productId, tenantId }).session(session);
      if (!item) throw new Error('Product not found');
      return postMovement(session, { ...movement, delta: target - item.currentStock });
    });
    res.json({ success: true, currentStock: result.currentStock, warehouseQuantity: result.newStock });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};
