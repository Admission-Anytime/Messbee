const Product = require('../models/Product');
const InventoryLog = require('../models/InventoryLog');
const Warehouse = require('../models/Warehouse');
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
    }).populate('category', 'name').sort({ currentStock: 1 });

    res.status(200).json({ success: true, data: products });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getOutofStock = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const products = await Product.find({ tenantId, currentStock: { $lte: 0 } })
      .populate('category', 'name').sort({ name: 1 });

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

exports.adjustStock = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const { productId, newStockLevel, notes } = req.body;

    if (!Number.isInteger(Number(newStockLevel)) || Number(newStockLevel) < 0) {
      throw new Error('Stock level must be a whole number greater than or equal to 0');
    }
    const finalStockLevel = Number(newStockLevel);

    const product = await Product.findOne({ _id: productId, tenantId }).session(session);
    if (!product) {
      throw new Error('Product not found');
    }

    const previousStock = product.currentStock;
    const difference = finalStockLevel - previousStock;

    if (difference !== 0) {
      await Product.findOneAndUpdate(
        { _id: productId, tenantId },
        { $set: { currentStock: finalStockLevel } },
        { session, new: true }
      );

      let warehouse = await Warehouse.findOne({ tenantId, status: 'active', isPrimary: true }).session(session);
      if (!warehouse) {
        warehouse = await Warehouse.findOne({ tenantId, status: 'active' }).sort({ createdAt: 1 }).session(session);
      }
      if (!warehouse) {
        const createdWarehouse = await Warehouse.create([{
          tenantId,
          name: 'Main Warehouse',
          code: 'MAIN',
          type: 'main',
          isPrimary: true,
          status: 'active'
        }], { session });
        warehouse = createdWarehouse[0];
      }

      await StockBalance.findOneAndUpdate(
        { tenantId, warehouse: warehouse._id, product: productId },
        { $set: { quantity: finalStockLevel } },
        { upsert: true, setDefaultsOnInsert: true, session, new: true }
      );

      await InventoryLog.create([{
        tenantId,
        product: productId,
        type: 'adjustment',
        quantity: difference,
        previousStock,
        newStock: finalStockLevel,
        notes: notes || 'Manual stock adjustment'
      }], { session });
    }

    await session.commitTransaction();
    session.endSession();

    res.status(200).json({ success: true, message: 'Stock adjusted successfully', currentStock: newStockLevel });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    res.status(400).json({ success: false, message: error.message });
  }
};
