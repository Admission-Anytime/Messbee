const Sales = require('../models/Sales');
const Purchase = require('../models/Purchase');
const Product = require('../models/Product');
const Customer = require('../models/Customer');
const Supplier = require('../models/Supplier');
const StockBalance = require('../models/StockBalance');
const Warehouse = require('../models/Warehouse');
const ProductBatch = require('../models/ProductBatch');
const mongoose = require('mongoose');

exports.getDashboardStats = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const tenantObjId = new mongoose.Types.ObjectId(tenantId);

    // Get date boundaries
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const thisMonth = new Date(today.getFullYear(), today.getMonth(), 1);

    // Aggregate Sales and calculate COGS & Daily Trends for this month
    const salesStats = await Sales.aggregate([
      { $match: { tenantId: tenantObjId, salesDate: { $gte: thisMonth } } },
      { $unwind: "$products" },
      {
        $lookup: {
          from: "products",
          localField: "products.product",
          foreignField: "_id",
          as: "productInfo"
        }
      },
      { $unwind: { path: "$productInfo", preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: "$_id",
          salesDate: { $first: "$salesDate" },
          grandTotal: { $first: "$grandTotal" },
          totalCOGS: { 
            $sum: { $multiply: ["$products.quantity", { $ifNull: ["$productInfo.purchasePrice", 0] }] } 
          }
        }
      },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$salesDate" } },
          dailyRevenue: { $sum: "$grandTotal" },
          dailyCOGS: { $sum: "$totalCOGS" }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    let totalMonthlySales = 0;
    let totalMonthlyCOGS = 0;
    let dailyTrends = [];

    salesStats.forEach(dayStat => {
      totalMonthlySales += dayStat.dailyRevenue;
      totalMonthlyCOGS += dayStat.dailyCOGS;
      dailyTrends.push({
        date: dayStat._id,
        sales: dayStat.dailyRevenue,
        profit: dayStat.dailyRevenue - dayStat.dailyCOGS
      });
    });

    const netProfit = totalMonthlySales - totalMonthlyCOGS;

    // Aggregate Purchases for this month
    const purchaseStats = await Purchase.aggregate([
      { $match: { tenantId: tenantObjId, purchaseDate: { $gte: thisMonth } } },
      { $group: { _id: null, totalPurchase: { $sum: "$grandTotal" }, count: { $sum: 1 } } }
    ]);

    // Inventory Alerts
    const lowStockCount = await Product.countDocuments({ 
      tenantId: tenantObjId,
      status: 'active',
      currentStock: { $gt: 0 },
      $expr: { $lte: ['$currentStock', '$minimumStock'] } 
    });

    const outOfStockCount = await Product.countDocuments({ 
      tenantId: tenantObjId,
      status: 'active',
      currentStock: { $lte: 0 } 
    });

    // Counts
    const productsCount = await Product.countDocuments({ tenantId: tenantObjId });
    const customersCount = await Customer.countDocuments({ tenantId: tenantObjId });
    const suppliersCount = await Supplier.countDocuments({ tenantId: tenantObjId });

    res.status(200).json({
      success: true,
      data: {
        monthlySales: totalMonthlySales,
        monthlyPurchases: purchaseStats.length > 0 ? purchaseStats[0].totalPurchase : 0,
        netProfit: netProfit,
        dailyTrends: dailyTrends,
        lowStockAlerts: lowStockCount,
        outOfStockAlerts: outOfStockCount,
        totalProducts: productsCount,
        totalCustomers: customersCount,
        totalSuppliers: suppliersCount
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getSalesReport = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const { startDate, endDate } = req.query;

    let matchStage = { tenantId: new mongoose.Types.ObjectId(tenantId) };
    
    if (startDate && endDate) {
      const endOfDay = new Date(endDate);
      endOfDay.setHours(23, 59, 59, 999);
      matchStage.salesDate = { 
        $gte: new Date(startDate), 
        $lte: endOfDay 
      };
    }

    const report = await Sales.aggregate([
      { $match: matchStage },
      { $unwind: "$products" },
      {
        $group: {
          _id: "$products.product",
          totalQuantitySold: { $sum: "$products.quantity" },
          totalRevenue: { $sum: "$products.total" },
          totalGST: {
            $sum: {
              $multiply: [
                {
                  $max: [
                    0,
                    {
                      $subtract: [
                        { $multiply: ["$products.quantity", "$products.sellingPrice"] },
                        { $ifNull: ["$products.discount", 0] }
                      ]
                    }
                  ]
                },
                { $divide: [{ $ifNull: ["$products.gst", 0] }, 100] }
              ]
            }
          }
        }
      },
      {
        $lookup: {
          from: "products",
          localField: "_id",
          foreignField: "_id",
          as: "productInfo"
        }
      },
      { $unwind: "$productInfo" },
      { $sort: { totalRevenue: -1 } }
    ]);

    res.status(200).json({ success: true, data: report });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getPurchaseReport = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const { startDate, endDate } = req.query;

    let matchStage = { tenantId: new mongoose.Types.ObjectId(tenantId) };
    
    if (startDate && endDate) {
      const endOfDay = new Date(endDate);
      endOfDay.setHours(23, 59, 59, 999);
      matchStage.purchaseDate = { 
        $gte: new Date(startDate), 
        $lte: endOfDay 
      };
    }

    const report = await Purchase.aggregate([
      { $match: matchStage },
      { $unwind: "$products" },
      { 
        $group: { 
          _id: "$products.product", 
          totalQuantityPurchased: { $sum: "$products.quantity" },
          totalSpent: { $sum: "$products.total" }
        } 
      },
      {
        $lookup: {
          from: "products",
          localField: "_id",
          foreignField: "_id",
          as: "productInfo"
        }
      },
      { $unwind: "$productInfo" },
      { $sort: { totalSpent: -1 } }
    ]);

    res.status(200).json({ success: true, data: report });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getInventoryReport = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const tenantObjId = new mongoose.Types.ObjectId(tenantId);

    const [products, warehouseBalances, warehouses, batches] = await Promise.all([
      Product.find({ tenantId: tenantObjId, status: 'active' })
        .populate('category', 'name')
        .sort({ name: 1 }),
      StockBalance.find({ tenantId: tenantObjId })
        .populate('warehouse', 'name code')
        .populate('product', 'name sku unit purchasePrice sellingPrice minimumStock'),
      Warehouse.find({ tenantId: tenantObjId, status: 'active' }).sort({ isPrimary: -1, name: 1 }),
      ProductBatch.find({ tenantId: tenantObjId, quantity: { $gt: 0 } })
        .populate('product', 'name sku unit')
        .populate('warehouse', 'name code')
        .sort({ expiryDate: 1 })
    ]);

    const stockByProduct = {};
    warehouseBalances.forEach(balance => {
      if (!balance.product) return;
      const productId = balance.product._id.toString();
      if (!stockByProduct[productId]) stockByProduct[productId] = [];
      stockByProduct[productId].push({
        warehouseId: balance.warehouse?._id,
        warehouseName: balance.warehouse?.name || 'Unknown',
        warehouseCode: balance.warehouse?.code || '',
        quantity: balance.quantity
      });
    });

    let purchaseValuation = 0;
    let sellingValuation = 0;
    const inventoryItems = products.map(product => {
      const quantity = Math.max(Number(product.currentStock || 0), 0);
      const purchaseValue = quantity * Number(product.purchasePrice || 0);
      const sellingValue = quantity * Number(product.sellingPrice || 0);
      purchaseValuation += purchaseValue;
      sellingValuation += sellingValue;

      const status = quantity <= 0
        ? 'out'
        : quantity <= Number(product.minimumStock || 0)
          ? 'low'
          : 'in';

      return {
        _id: product._id,
        name: product.name,
        sku: product.sku,
        category: product.category?.name || '',
        unit: product.unit || 'pcs',
        currentStock: quantity,
        minimumStock: product.minimumStock || 0,
        purchasePrice: product.purchasePrice || 0,
        sellingPrice: product.sellingPrice || 0,
        purchaseValue,
        sellingValue,
        status,
        warehouseBalances: stockByProduct[product._id.toString()] || []
      };
    });

    const now = new Date();
    const batchSummary = {
      expired: [],
      expiring30: [],
      expiring60: [],
      expiring90: [],
      healthy: []
    };

    batches.forEach(batch => {
      const item = {
        _id: batch._id,
        productName: batch.product?.name || '',
        sku: batch.product?.sku || '',
        warehouseName: batch.warehouse?.name || '',
        batchNumber: batch.batchNumber,
        quantity: batch.quantity,
        expiryDate: batch.expiryDate
      };
      if (!batch.expiryDate) {
        batchSummary.healthy.push(item);
      } else {
        const expiry = new Date(batch.expiryDate);
        const days = Math.ceil((expiry - now) / 86400000);
        if (days < 0) batchSummary.expired.push(item);
        else if (days <= 30) batchSummary.expiring30.push(item);
        else if (days <= 60) batchSummary.expiring60.push(item);
        else if (days <= 90) batchSummary.expiring90.push(item);
        else batchSummary.healthy.push(item);
      }
    });

    const lowStockItems = inventoryItems.filter(item => item.status === 'low');
    const outOfStockItems = inventoryItems.filter(item => item.status === 'out');

    res.status(200).json({
      success: true,
      data: {
        summary: {
          totalProducts: inventoryItems.length,
          totalUnits: inventoryItems.reduce((sum, item) => sum + item.currentStock, 0),
          purchaseValuation,
          sellingValuation,
          lowStockCount: lowStockItems.length,
          outOfStockCount: outOfStockItems.length,
          warehouseCount: warehouses.length
        },
        inventoryItems,
        warehouseSummary: warehouses.map(warehouse => {
          const balances = warehouseBalances.filter(balance => balance.warehouse?._id?.toString() === warehouse._id.toString());
          return {
            _id: warehouse._id,
            name: warehouse.name,
            code: warehouse.code,
            type: warehouse.type,
            isPrimary: warehouse.isPrimary,
            totalUnits: balances.reduce((sum, balance) => sum + Math.max(Number(balance.quantity || 0), 0), 0),
            productCount: balances.filter(balance => balance.quantity !== 0).length
          };
        }),
        batchSummary
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
