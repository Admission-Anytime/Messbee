const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const Product = require('../models/Product');
const Sales = require('../models/Sales');
const SalesReturn = require('../models/SalesReturn');
const Purchase = require('../models/Purchase');
const Warehouse = require('../models/Warehouse');
const Customer = require('../models/Customer');
const Supplier = require('../models/Supplier');
const B2bOrder = require('../models/B2bOrder');
const InventoryLog = require('../models/InventoryLog');
const TenantSettings = require('../models/TenantSettings');
const Chat = require('../models/Chat');
const Media = require('../models/Media');
const User = require('../models/User');

const getTenantId = (req) => req.user?.tenantId || req.user?._id;

/**
 * GET /api/business-os/pulse
 * Consolidated live Business OS Pulse KPIs, payment mix, and branch sales breakdown.
 */
exports.getBusinessPulse = async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const { warehouseId } = req.query;

    const saleFilter = { tenantId };
    const purchaseFilter = { tenantId };
    if (warehouseId) {
      saleFilter.warehouse = warehouseId;
      purchaseFilter.warehouse = warehouseId;
    }

    const [products, sales, purchases, warehouses, settings, pendingReturnsCount] = await Promise.all([
      Product.find({ tenantId }).lean(),
      Sales.find(saleFilter).populate('warehouse', 'name').sort({ createdAt: -1 }).limit(200).lean(),
      Purchase.find(purchaseFilter).sort({ createdAt: -1 }).limit(200).lean(),
      Warehouse.find({ tenantId, status: { $ne: 'inactive' } }).lean(),
      TenantSettings.findOne({ tenantId }).lean(),
      SalesReturn.countDocuments({ tenantId, status: 'draft' }),
    ]);

    let totalSales = 0;
    let pendingActions = 0;
    const paymentMix = { cash: 0, upi: 0, khata: 0 };
    const locationMap = {};

    warehouses.forEach((w) => {
      locationMap[w.name] = 0;
    });

    sales.forEach((s) => {
      const amt = Number(s.grandTotal || s.totalAmount || 0);
      totalSales += amt;

      const status = String(s.paymentStatus || '').toLowerCase();
      if (status === 'unpaid' || status === 'pending' || status === 'partial') {
        pendingActions += 1;
      }

      const mode = String(s.paymentMode || '').toLowerCase();
      if (mode.includes('upi')) paymentMix.upi += amt;
      else if (mode.includes('cash')) paymentMix.cash += amt;
      else paymentMix.khata += amt;

      const locName = s.warehouse?.name || s.warehouseName || warehouses[0]?.name || 'Main Warehouse';
      locationMap[locName] = (locationMap[locName] || 0) + amt;
    });

    const lowStockCount = products.filter((p) => {
      const qty = Number(p.currentStock || 0);
      const min = Number(p.minimumStock || 5);
      return qty > 0 && qty <= min;
    }).length;

    const outOfStockCount = products.filter((p) => Number(p.currentStock || 0) <= 0).length;

    const salesByLocation = Object.entries(locationMap).map(([name, amount]) => ({
      name,
      amount,
    }));

    res.json({
      success: true,
      data: {
        totalSales,
        activeOrdersCount: sales.length + purchases.length,
        salesCount: sales.length,
        purchasesCount: purchases.length,
        skuCount: products.length,
        lowStockCount,
        outOfStockCount,
        pendingActions,
        pendingReturnsCount,
        branchCount: warehouses.length,
        paymentMix,
        salesByLocation,
        businessNetwork: settings?.businessNetwork || {},
      },
    });
  } catch (err) {
    console.error('getBusinessPulse error:', err);
    res.status(500).json({ success: false, message: 'Failed to load business pulse' });
  }
};

/**
 * GET /api/business-os/network
 * MessBee Network workspace summary (network ID, partner counts, awaiting GRN verifications).
 */
exports.getNetworkWorkspace = async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const [settings, customersCount, suppliersCount, purchases, salesCount] = await Promise.all([
      TenantSettings.findOne({ tenantId }).lean(),
      Customer.countDocuments({ tenantId }),
      Supplier.countDocuments({ tenantId }),
      Purchase.find({ tenantId }).sort({ createdAt: -1 }).limit(30).lean(),
      Sales.countDocuments({ tenantId }),
    ]);

    const awaitingGrn = purchases.filter(
      (p) => String(p.grnStatus || p.status || '').toLowerCase() !== 'verified'
    );

    res.json({
      success: true,
      data: {
        businessNetwork: settings?.businessNetwork || {},
        businessName: settings?.businessName || settings?.billing?.companyName || '',
        customersCount,
        suppliersCount,
        awaitingGrnCount: awaitingGrn.length,
        awaitingGrn,
        b2bOrdersCount: purchases.length + salesCount,
      },
    });
  } catch (err) {
    console.error('getNetworkWorkspace error:', err);
    res.status(500).json({ success: false, message: 'Failed to load network workspace' });
  }
};

/**
 * PUT /api/business-os/network/id
 * Create or update a unique MessBee Network ID (@handle) for this tenant.
 */
exports.upsertNetworkId = async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const rawId = String(req.body.networkId || '').trim().replace(/^@/, '').toLowerCase();
    if (!rawId || !/^[a-z0-9_-]{3,30}$/.test(rawId)) {
      return res.status(400).json({
        success: false,
        message: 'Network ID must be 3-30 characters (letters, numbers, - or _).',
      });
    }

    const conflict = await TenantSettings.findOne({
      'businessNetwork.networkId': rawId,
      tenantId: { $ne: tenantId },
    }).lean();

    if (conflict) {
      return res.status(409).json({
        success: false,
        message: `MessBee ID "@${rawId}" is already taken.`,
      });
    }

    let settings = await TenantSettings.findOne({ tenantId });
    if (!settings) settings = new TenantSettings({ tenantId });

    settings.businessNetwork = {
      ...(settings.businessNetwork || {}),
      networkId: rawId,
      handle: rawId,
      tagline: req.body.tagline !== undefined ? String(req.body.tagline).trim() : (settings.businessNetwork?.tagline || ''),
      city: req.body.city !== undefined ? String(req.body.city).trim() : (settings.businessNetwork?.city || ''),
      isActive: true,
    };
    settings.markModified('businessNetwork');
    await settings.save();

    res.json({
      success: true,
      data: settings.businessNetwork,
    });
  } catch (err) {
    console.error('upsertNetworkId error:', err);
    res.status(500).json({ success: false, message: 'Failed to update Network ID' });
  }
};

/**
 * POST /api/business-os/network/grn/:purchaseId/verify
 * Verify incoming purchase invoice against stock received (GRN).
 */
exports.verifyPurchaseGrn = async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const { purchaseId } = req.params;
    const purchase = await Purchase.findOne({ _id: purchaseId, tenantId });
    if (!purchase) {
      return res.status(404).json({ success: false, message: 'Purchase bill not found' });
    }

    const items = Array.isArray(purchase.products) ? purchase.products : [];
    for (const item of items) {
      const prodId = item.product || item.productId;
      if (prodId && Number(item.quantity || 0) > 0) {
        const prod = await Product.findOne({ _id: prodId, tenantId });
        if (prod) {
          const prevStock = Number(prod.currentStock || 0);
          const qty = Number(item.quantity || 0);
          prod.currentStock = prevStock + qty;
          await prod.save();

          await InventoryLog.create({
            tenantId,
            product: prod._id,
            user: req.user._id,
            type: 'purchase',
            quantity: qty,
            previousStock: prevStock,
            newStock: prod.currentStock,
            referenceId: purchase._id,
            referenceNumber: purchase.invoiceNumber,
            notes: `GRN Verified: ${purchase.invoiceNumber || purchase._id}`,
          });
        }
      }
    }

    purchase.status = 'verified';
    purchase.grnVerifiedAt = new Date();
    await purchase.save();

    res.json({
      success: true,
      data: purchase,
      message: 'Purchase GRN verified and stock updated.',
    });
  } catch (err) {
    console.error('verifyPurchaseGrn error:', err);
    res.status(500).json({ success: false, message: 'Failed to verify purchase GRN' });
  }
};

/**
 * GET /api/business-os/catalog/:networkId?
 * Returns direct catalog storefront & active SKUs for a tenant or MessBee Network ID.
 */
exports.getDirectCatalog = async (req, res) => {
  try {
    const { networkId } = req.params;
    let tenantId = req.user ? getTenantId(req) : null;
    let settings = null;

    if (networkId && networkId !== 'all' && networkId !== 'catalog') {
      settings = await TenantSettings.findOne({
        'businessNetwork.networkId': String(networkId).trim().toLowerCase(),
      }).lean();
      if (settings) tenantId = settings.tenantId;
    } else if (tenantId) {
      settings = await TenantSettings.findOne({ tenantId }).lean();
    }

    if (!tenantId) {
      return res.status(404).json({ success: false, message: 'Catalog storefront not found' });
    }

    const products = await Product.find({
      tenantId,
      status: 'active',
    })
      .select('name sku barcode sellingPrice wholesalePrice distributorPrice mrp currentStock unit category')
      .sort({ name: 1 })
      .lean();

    res.json({
      success: true,
      data: {
        businessName: settings?.businessName || settings?.billing?.companyName || 'MessBee Storefront',
        networkId: settings?.businessNetwork?.networkId || '',
        tagline: settings?.businessNetwork?.tagline || '',
        products,
      },
    });
  } catch (err) {
    console.error('getDirectCatalog error:', err);
    res.status(500).json({ success: false, message: 'Failed to load direct catalog' });
  }
};

/**
 * POST /api/business-os/logistics/dispatch
 * Persist courier/tracking/vehicle dispatch details on a Sales order.
 */
exports.dispatchOrder = async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const { orderId, courier, trackingNo, vehicleNo } = req.body;
    if (!orderId || !courier || !trackingNo) {
      return res.status(400).json({ success: false, message: 'orderId, courier, and trackingNo are required.' });
    }

    const sale = await Sales.findOneAndUpdate(
      { _id: orderId, tenantId },
      {
        $set: {
          dispatchInfo: {
            courier: String(courier).trim(),
            trackingNo: String(trackingNo).trim(),
            vehicleNo: vehicleNo ? String(vehicleNo).trim() : '',
            dispatchedAt: new Date(),
          },
        },
      },
      { new: true }
    );

    if (!sale) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    res.json({ success: true, data: sale });
  } catch (err) {
    console.error('dispatchOrder error:', err);
    res.status(500).json({ success: false, message: 'Failed to update dispatch status' });
  }
};

/**
 * POST /api/business-os/followups/:customerId/toggle
 * Toggle follow-up completion timestamp on a customer.
 */
exports.toggleFollowUp = async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const { customerId } = req.params;
    const customer = await Customer.findOne({ _id: customerId, tenantId });
    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }

    customer.followUpCompletedAt = customer.followUpCompletedAt ? null : new Date();
    await customer.save();

    res.json({ success: true, data: customer });
  } catch (err) {
    console.error('toggleFollowUp error:', err);
    res.status(500).json({ success: false, message: 'Failed to toggle follow-up' });
  }
};

/**
 * POST /api/business-os/sales/:saleId/resolve
 * Mark an unpaid/pending sale invoice as settled/paid.
 */
exports.resolveSalePayment = async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const { saleId } = req.params;
    const sale = await Sales.findOne({ _id: saleId, tenantId });
    if (!sale) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    const amount = Number(req.body.amount ?? sale.grandTotal ?? 0);
    sale.paidAmount = Math.min(Number(sale.grandTotal || 0), Number(sale.paidAmount || 0) + amount);
    sale.balanceAmount = Math.max(0, Number(sale.grandTotal || 0) - sale.paidAmount);
    sale.paymentStatus = sale.balanceAmount === 0 ? 'paid' : 'partially_paid';
    if (req.body.paymentMode) sale.paymentMode = String(req.body.paymentMode);
    await sale.save();

    res.json({ success: true, data: sale });
  } catch (err) {
    console.error('resolveSalePayment error:', err);
    res.status(500).json({ success: false, message: 'Failed to resolve invoice payment' });
  }
};

/**
 * GET /api/business-os/b2b-orders
 * List inbound (Supplier inbox) & outbound (Buyer orders) B2B Network Orders.
 */
exports.getB2bOrders = async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const orders = await B2bOrder.find({ tenantId })
      .populate('supplier', 'companyName mobile')
      .populate('warehouse', 'name code')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    res.json({
      success: true,
      data: {
        supplierInbox: orders.filter((o) => o.direction === 'inbound'),
        buyerOrders: orders.filter((o) => o.direction !== 'inbound'),
        all: orders,
      },
    });
  } catch (err) {
    console.error('getB2bOrders error:', err);
    res.status(500).json({ success: false, message: 'Failed to load B2B orders' });
  }
};

/**
 * POST /api/business-os/b2b-orders
 * Create a new B2B Network Order (inbound buyer request or outbound supplier PO).
 */
exports.createB2bOrder = async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const {
      direction = 'outbound',
      buyerName,
      buyerNetworkId = '',
      supplierId,
      supplierName,
      warehouseId,
      productId,
      productName,
      quantity = 1,
      unitPrice = 0,
      notes = '',
    } = req.body;

    if (!productName && !productId) {
      return res.status(400).json({ success: false, message: 'Product is required for B2B order.' });
    }

    let resolvedProductName = productName;
    let resolvedPrice = Number(unitPrice || 0);
    if (productId) {
      const prod = await Product.findOne({ _id: productId, tenantId }).lean();
      if (prod) {
        resolvedProductName = resolvedProductName || prod.name;
        if (!resolvedPrice) {
          resolvedPrice = Number(prod.wholesalePrice || prod.purchasePrice || prod.sellingPrice || 0);
        }
      }
    }

    let resolvedSupplierName = supplierName;
    if (supplierId && !resolvedSupplierName) {
      const sup = await Supplier.findOne({ _id: supplierId, tenantId }).lean();
      if (sup) resolvedSupplierName = sup.companyName;
    }

    const settings = await TenantSettings.findOne({ tenantId }).lean();
    const ownName = settings?.businessName || settings?.billing?.companyName || 'My Business';

    const qty = Math.max(1, Number(quantity || 1));
    const lineTotal = Math.round(qty * resolvedPrice * 100) / 100;
    const seq = (await B2bOrder.countDocuments({ tenantId })) + 2401;
    const orderNumber = `PO-${seq}`;

    const order = await B2bOrder.create({
      tenantId,
      orderNumber,
      direction: direction === 'inbound' ? 'inbound' : 'outbound',
      buyerName: String(buyerName || ownName).trim(),
      buyerNetworkId: String(buyerNetworkId || '').trim(),
      supplier: supplierId || undefined,
      supplierName: String(resolvedSupplierName || ownName).trim(),
      warehouse: warehouseId || undefined,
      items: [
        {
          product: productId || undefined,
          productName: String(resolvedProductName || 'B2B Item').trim(),
          quantity: qty,
          unitPrice: resolvedPrice,
          total: lineTotal,
        },
      ],
      grandTotal: lineTotal,
      status: 'awaiting_supplier',
      notes: String(notes || '').trim(),
    });

    res.status(201).json({ success: true, data: order });
  } catch (err) {
    console.error('createB2bOrder error:', err);
    res.status(500).json({ success: false, message: err.message || 'Failed to create B2B order' });
  }
};

/**
 * POST /api/business-os/b2b-orders/:id/fulfill
 * Fulfill an awaiting B2B Network Order & issue/link invoice.
 */
exports.fulfillB2bOrder = async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const order = await B2bOrder.findOne({ _id: req.params.id, tenantId });
    if (!order) {
      return res.status(404).json({ success: false, message: 'B2B order not found' });
    }

    order.status = 'fulfilled';
    await order.save();

    res.json({ success: true, data: order, message: `${order.orderNumber} marked fulfilled.` });
  } catch (err) {
    console.error('fulfillB2bOrder error:', err);
    res.status(500).json({ success: false, message: 'Failed to fulfill B2B order' });
  }
};

/**
 * POST /api/business-os/returns/:returnId/resolve
 * Mark a pending draft SalesReturn as posted/resolved and restock items.
 */
exports.resolveSalesReturn = async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const ret = await SalesReturn.findOne({ _id: req.params.returnId, tenantId });
    if (!ret) {
      return res.status(404).json({ success: false, message: 'Return case not found' });
    }

    if (ret.status === 'draft') {
      for (const item of ret.items || []) {
        const prod = await Product.findOne({ _id: item.product, tenantId });
        if (prod) {
          const prev = Number(prod.currentStock || 0);
          const qty = Number(item.quantity || 0);
          prod.currentStock = prev + qty;
          await prod.save();
          await InventoryLog.create({
            tenantId,
            product: prod._id,
            user: req.user._id,
            type: 'sales-return',
            quantity: qty,
            previousStock: prev,
            newStock: prod.currentStock,
            referenceId: ret._id,
            referenceNumber: ret.returnNumber,
            warehouse: ret.warehouse,
            notes: `Return Resolved: ${ret.returnNumber}`,
          });
        }
      }
      ret.status = 'posted';
      ret.postedBy = req.user._id;
      ret.postedAt = new Date();
      await ret.save();
    }

    res.json({ success: true, data: ret });
  } catch (err) {
    console.error('resolveSalesReturn error:', err);
    res.status(500).json({ success: false, message: 'Failed to resolve return case' });
  }
};

/**
 * POST /api/business-os/ai/ask
 * MessBee AI Business Partner — computes live workspace insights for the prompt.
 */
exports.askAiPartner = async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const prompt = String(req.body.prompt || '').trim();
    const { warehouseId } = req.body;

    const saleFilter = { tenantId };
    if (warehouseId) saleFilter.warehouse = warehouseId;

    const [products, sales, purchases, warehouses, settings, b2bCount] = await Promise.all([
      Product.find({ tenantId }).lean(),
      Sales.find(saleFilter).populate('warehouse', 'name').sort({ createdAt: -1 }).limit(150).lean(),
      Purchase.find({ tenantId }).sort({ createdAt: -1 }).limit(100).lean(),
      Warehouse.find({ tenantId, status: { $ne: 'inactive' } }).lean(),
      TenantSettings.findOne({ tenantId }).lean(),
      B2bOrder.countDocuments({ tenantId, status: 'awaiting_supplier' }),
    ]);

    const totalSales = sales.reduce((a, s) => a + Number(s.grandTotal || 0), 0);
    const totalPurchases = purchases.reduce((a, p) => a + Number(p.grandTotal || 0), 0);
    const lowStockItems = products.filter((p) => {
      const q = Number(p.currentStock || 0);
      const m = Number(p.minimumStock || 5);
      return q <= m;
    });
    const unpaidSales = sales.filter((s) => ['unpaid', 'partially_paid'].includes(s.paymentStatus));
    const totalReceivables = unpaidSales.reduce((a, s) => a + Number(s.balanceAmount || s.grandTotal || 0), 0);

    const branchTotals = {};
    warehouses.forEach((w) => { branchTotals[w.name] = 0; });
    sales.forEach((s) => {
      const n = s.warehouse?.name || warehouses[0]?.name || 'Main Warehouse';
      branchTotals[n] = (branchTotals[n] || 0) + Number(s.grandTotal || 0);
    });

    const businessName = settings?.businessName || settings?.billing?.companyName || 'Your Store';
    const netId = settings?.businessNetwork?.networkId || '';
    const storeUrl = netId ? `https://messbee.com/store/${netId}` : 'https://messbee.com/store';

    const q = prompt.toLowerCase();
    let headline = 'Live Business Pulse Summary';
    let answer = `${businessName} has ${products.length} SKUs across ${warehouses.length} branch(es), ₹${Math.round(totalSales).toLocaleString('en-IN')} in sales (${sales.length} invoices), and ₹${Math.round(totalReceivables).toLocaleString('en-IN')} pending receivables.`;
    let recommendedRoute = 'BusinessAnalytics';

    if (q.includes('stock') || q.includes('inventory') || q.includes('low')) {
      headline = 'Low & Out-of-Stock Alert';
      const topNames = lowStockItems.slice(0, 4).map((p) => `${p.name} (${p.currentStock} left)`).join(', ');
      answer = lowStockItems.length > 0
        ? `${lowStockItems.length} of ${products.length} SKUs need restock attention: ${topNames}.`
        : `All ${products.length} SKUs have healthy stock levels right now.`;
      recommendedRoute = 'BusinessStockAudit';
    } else if (q.includes('broadcast') || q.includes('whatsapp') || q.includes('catalog')) {
      headline = 'WhatsApp Broadcast Draft';
      const featured = products.slice(0, 3).map((p) => `• ${p.name} — ₹${p.sellingPrice || 0}`).join('\n');
      answer = `Direct Catalog Draft for ${businessName} (0% Commission):\n${featured || '• Full product catalog live'}\nOrder directly: ${storeUrl}`;
      recommendedRoute = 'BusinessCatalogShare';
    } else if (q.includes('branch') || q.includes('compare') || q.includes('location')) {
      headline = 'Branch Sales Comparison';
      const breakdown = Object.entries(branchTotals)
        .map(([n, v]) => `${n}: ₹${Math.round(v).toLocaleString('en-IN')}`)
        .join(' | ');
      answer = breakdown || `Sales across ${warehouses.length} branch(es): ₹${Math.round(totalSales).toLocaleString('en-IN')}.`;
      recommendedRoute = 'BusinessAnalytics';
    } else if (q.includes('khata') || q.includes('due') || q.includes('payment')) {
      headline = 'Receivables & Khata Status';
      answer = `${unpaidSales.length} unpaid/partial invoice(s) totaling ₹${Math.round(totalReceivables).toLocaleString('en-IN')}. Purchase spend is ₹${Math.round(totalPurchases).toLocaleString('en-IN')}.`;
      recommendedRoute = 'BusinessPaymentsKhata';
    } else if (q.includes('b2b') || q.includes('network')) {
      headline = 'MessBee Network Activity';
      answer = `${b2bCount} B2B order(s) awaiting fulfillment. Network Handle: ${netId ? `@${netId}` : 'Not created yet'}.`;
      recommendedRoute = 'BusinessNetworkWorkspace';
    }

    res.json({
      success: true,
      data: {
        headline,
        answer,
        recommendedRoute,
        metrics: {
          totalSales,
          totalPurchases,
          skuCount: products.length,
          lowStockCount: lowStockItems.length,
          totalReceivables,
          branchCount: warehouses.length,
          b2bAwaitingCount: b2bCount,
        },
      },
    });
  } catch (err) {
    console.error('askAiPartner error:', err);
    res.status(500).json({ success: false, message: 'Failed to generate AI business insights' });
  }
};

/**
 * GET /api/business-os/search?q=...
 * Unified live search across Products, Sales, Purchases, Customers, and Suppliers.
 */
exports.searchWorkspace = async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const q = String(req.query.q || '').trim();
    const regex = q ? { $regex: q, $options: 'i' } : null;

    const [products, sales, purchases, customers, suppliers] = await Promise.all([
      Product.find(
        regex
          ? { tenantId, $or: [{ name: regex }, { sku: regex }, { barcode: regex }] }
          : { tenantId }
      )
        .limit(25)
        .lean(),
      Sales.find(regex ? { tenantId, invoiceNumber: regex } : { tenantId })
        .populate('customer', 'customerName mobile')
        .sort({ createdAt: -1 })
        .limit(25)
        .lean(),
      Purchase.find(regex ? { tenantId, invoiceNumber: regex } : { tenantId })
        .populate('supplier', 'companyName mobile')
        .sort({ createdAt: -1 })
        .limit(25)
        .lean(),
      Customer.find(
        regex ? { tenantId, $or: [{ customerName: regex }, { mobile: regex }] } : { tenantId }
      )
        .limit(25)
        .lean(),
      Supplier.find(
        regex ? { tenantId, $or: [{ companyName: regex }, { mobile: regex }] } : { tenantId }
      )
        .limit(25)
        .lean(),
    ]);

    res.json({
      success: true,
      data: { products, sales, purchases, customers, suppliers },
    });
  } catch (err) {
    console.error('searchWorkspace error:', err);
    res.status(500).json({ success: false, message: 'Failed to search workspace' });
  }
};

const pdfEscape = (str) =>
  String(str || '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');

const buildSimpleInvoicePdf = (lines) => {
  const ops = ['BT', '/F2 14 Tf', '48 790 Td', `(${pdfEscape(lines[0] || 'INVOICE')}) Tj`, '/F1 10 Tf'];
  let y = 768;
  for (let i = 1; i < lines.length && y > 48; i += 1) {
    const entry = lines[i];
    if (entry.bold) {
      ops.push('/F2 10 Tf');
    } else {
      ops.push('/F1 10 Tf');
    }
    ops.push(`1 0 0 1 48 ${y} Tm (${pdfEscape(entry.text || entry)}) Tj`);
    y -= entry.gap || 16;
  }
  ops.push('ET');
  const stream = ops.join('\n');

  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >> endobj',
    '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj',
    `6 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream\nendobj`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${obj}\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
};

/**
 * GET /api/business-os/bills/:billId/pdf
 * Generates a downloadable A4 PDF receipt for a Sales Invoice or Purchase Bill.
 */
exports.downloadBillPdf = async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const { billId } = req.params;
    const typeHint = String(req.query.type || '').toLowerCase();

    let bill = null;
    let isSale = typeHint !== 'purchase';

    if (typeHint !== 'purchase') {
      bill = await Sales.findOne({ _id: billId, tenantId })
        .populate('customer', 'customerName mobile gstNumber address')
        .populate('products.product', 'name sku')
        .lean();
    }
    if (!bill && typeHint !== 'sales') {
      bill = await Purchase.findOne({ _id: billId, tenantId })
        .populate('supplier', 'companyName mobile gstNumber address')
        .populate('items.product', 'name sku')
        .lean();
      if (bill) isSale = false;
    }

    if (!bill) {
      return res.status(404).json({ success: false, message: 'Bill not found' });
    }

    if (String(req.query.check || '') === '1') {
      return res.json({ success: true, available: true });
    }

    const settings = await TenantSettings.findOne({ tenantId }).lean();
    const companyName = settings?.businessName || settings?.billing?.companyName || 'MessBee Business';
    const docNumber = bill.invoiceNumber || bill.billNumber || String(bill._id).slice(-8).toUpperCase();
    const partyName = isSale
      ? bill.customer?.customerName || bill.customerName || 'Walk-in Customer'
      : bill.supplier?.companyName || bill.supplierName || 'Supplier';
    const partyPhone = isSale ? bill.customer?.mobile || '' : bill.supplier?.mobile || '';
    const partyGstin = isSale ? bill.customer?.gstNumber || '' : bill.supplier?.gstNumber || '';
    const rawDate = new Date(bill.salesDate || bill.purchaseDate || bill.createdAt || Date.now());
    const dateStr = Number.isNaN(rawDate.getTime()) ? '' : rawDate.toISOString().slice(0, 10);

    const rows = Array.isArray(bill.products) ? bill.products : Array.isArray(bill.items) ? bill.items : [];
    const pdfLines = [
      `${companyName} - ${isSale ? 'TAX INVOICE' : 'PURCHASE BILL'}`,
      { text: `Document No: ${docNumber}    Date: ${dateStr}`, bold: true },
      { text: `Status: ${String(bill.paymentStatus || bill.status || 'Paid').toUpperCase()}    Mode: ${bill.paymentMode || 'Cash'}` },
      ...(settings?.gstin ? [{ text: `Seller GSTIN: ${settings.gstin}${settings?.phone ? `   Ph: ${settings.phone}` : ''}` }] : []),
      { text: '--------------------------------------------------------------------------', gap: 14 },
      { text: `${isSale ? 'Bill To' : 'Supplier'}: ${partyName}${partyPhone ? ` (${partyPhone})` : ''}`, bold: true },
      ...(partyGstin ? [{ text: `Party GSTIN: ${partyGstin}` }] : []),
      { text: '--------------------------------------------------------------------------', gap: 14 },
      { text: 'Item                          Qty    Rate       GST     Total (Rs.)', bold: true, gap: 18 },
    ];

    rows.slice(0, 26).forEach((r, idx) => {
      const name = String(r.product?.name || r.productName || r.name || `Item ${idx + 1}`).slice(0, 28).padEnd(29, ' ');
      const qty = String(Number(r.quantity || 1)).padStart(3, ' ');
      const rate = Number(r.sellingPrice ?? r.purchasePrice ?? r.unitPrice ?? 0).toFixed(2).padStart(9, ' ');
      const gst = `${Number(r.gst ?? r.gstRate ?? 0)}%`.padStart(6, ' ');
      const total = Number(r.total ?? 0).toFixed(2).padStart(11, ' ');
      pdfLines.push({ text: `${name} ${qty} ${rate} ${gst} ${total}`, gap: 15 });
    });

    const grand = Number(bill.grandTotal ?? bill.totalAmount ?? 0);
    const paid = Number(bill.paidAmount ?? (String(bill.paymentStatus).toLowerCase() === 'paid' ? grand : 0));
    const bal = Math.max(0, grand - paid);

    pdfLines.push({ text: '--------------------------------------------------------------------------', gap: 16 });
    pdfLines.push({ text: `Grand Total: Rs. ${grand.toFixed(2)}`, bold: true, gap: 16 });
    pdfLines.push({ text: `Paid Amount: Rs. ${paid.toFixed(2)}    Balance Due: Rs. ${bal.toFixed(2)}`, gap: 16 });
    if (bill.notes) pdfLines.push({ text: `Notes: ${String(bill.notes).slice(0, 80)}`, gap: 16 });

    const buffer = buildSimpleInvoicePdf(pdfLines);
    const safeName = String(docNumber).replace(/[^a-zA-Z0-9_-]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.pdf"`);
    res.send(buffer);
  } catch (err) {
    console.error('downloadBillPdf error:', err);
    res.status(500).json({ success: false, message: 'Failed to generate bill PDF' });
  }
};

const svgEscape = (str) =>
  String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const loadBillContext = async (tenantId, billId, typeHint = '') => {
  const hint = String(typeHint || '').toLowerCase();
  let bill = null;
  let isSale = hint !== 'purchase';

  if (hint !== 'purchase') {
    bill = await Sales.findOne({ _id: billId, tenantId })
      .populate('customer', 'customerName mobile gstNumber address')
      .populate('products.product', 'name sku')
      .lean();
  }
  if (!bill && hint !== 'sales') {
    bill = await Purchase.findOne({ _id: billId, tenantId })
      .populate('supplier', 'companyName mobile gstNumber address')
      .populate('items.product', 'name sku')
      .lean();
    if (bill) isSale = false;
  }
  if (!bill) return null;

  const settings = await TenantSettings.findOne({ tenantId }).lean();
  const companyName = settings?.businessName || settings?.billing?.companyName || 'MessBee Business';
  const docNumber = bill.invoiceNumber || bill.billNumber || String(bill._id).slice(-8).toUpperCase();
  const partyName = isSale
    ? bill.customer?.customerName || bill.customerName || 'Walk-in Customer'
    : bill.supplier?.companyName || bill.supplierName || 'Supplier';
  const partyPhone = isSale ? bill.customer?.mobile || '' : bill.supplier?.mobile || '';
  const partyGstin = isSale ? bill.customer?.gstNumber || '' : bill.supplier?.gstNumber || '';
  const rawDate = new Date(bill.salesDate || bill.purchaseDate || bill.createdAt || Date.now());
  const dateStr = Number.isNaN(rawDate.getTime()) ? '' : rawDate.toISOString().slice(0, 10);
  const rows = Array.isArray(bill.products) ? bill.products : Array.isArray(bill.items) ? bill.items : [];
  const grandTotal = Number(bill.grandTotal ?? bill.totalAmount ?? 0);
  const paidAmount = Number(
    bill.paidAmount ?? (String(bill.paymentStatus).toLowerCase() === 'paid' ? grandTotal : 0)
  );
  const balanceAmount = Math.max(0, grandTotal - paidAmount);
  const statusLabel = String(bill.paymentStatus || bill.status || (balanceAmount === 0 ? 'PAID' : 'UNPAID')).toUpperCase();

  return {
    bill,
    isSale,
    settings,
    companyName,
    docNumber,
    partyName,
    partyPhone,
    partyGstin,
    dateStr,
    rows,
    grandTotal,
    paidAmount,
    balanceAmount,
    statusLabel,
  };
};

const buildBillPngBuffer = async (ctx) => {
  const displayRows = ctx.rows.slice(0, 12);
  const height = Math.max(660, 410 + displayRows.length * 42 + (ctx.bill.notes ? 44 : 0));
  const width = 860;
  const statusBg = ctx.balanceAmount === 0 ? '#DCFCE7' : '#FEF3C7';
  const statusFg = ctx.balanceAmount === 0 ? '#166534' : '#92400E';

  const rowSvgs = displayRows
    .map((r, idx) => {
      const y = 305 + idx * 42;
      const itemName = String(r.product?.name || r.productName || r.name || `Item ${idx + 1}`).slice(0, 34);
      const qty = Number(r.quantity || 1);
      const rate = Number(r.sellingPrice ?? r.purchasePrice ?? r.unitPrice ?? 0).toFixed(2);
      const gst = Number(r.gst ?? r.gstRate ?? 0);
      const total = Number(r.total ?? 0).toFixed(2);
      return `
        <line x1="40" y1="${y + 24}" x2="820" y2="${y + 24}" stroke="#E2EAE5" stroke-width="1" />
        <text x="48" y="${y + 8}" font-family="Arial, sans-serif" font-size="16" font-weight="600" fill="#0F172A">${svgEscape(`${idx + 1}. ${itemName}`)}</text>
        <text x="470" y="${y + 8}" font-family="Arial, sans-serif" font-size="15" text-anchor="end" fill="#334155">${qty}</text>
        <text x="585" y="${y + 8}" font-family="Arial, sans-serif" font-size="15" text-anchor="end" fill="#334155">Rs. ${rate}</text>
        <text x="670" y="${y + 8}" font-family="Arial, sans-serif" font-size="15" text-anchor="end" fill="#334155">${gst}%</text>
        <text x="812" y="${y + 8}" font-family="Arial, sans-serif" font-size="16" font-weight="700" text-anchor="end" fill="#0F3D2E">Rs. ${total}</text>
      `;
    })
    .join('');

  const summaryY = 305 + displayRows.length * 42 + 18;
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <rect width="${width}" height="${height}" fill="#FFFFFF" />
      <rect x="0" y="0" width="${width}" height="122" fill="#0F3D2E" />
      <text x="40" y="48" font-family="Arial, sans-serif" font-size="26" font-weight="800" fill="#FFFFFF">${svgEscape(ctx.companyName)}</text>
      <text x="40" y="76" font-family="Arial, sans-serif" font-size="14" fill="#A7F3D0">${svgEscape(ctx.isSale ? 'TAX INVOICE / BILL RECEIPT' : 'PURCHASE BILL RECEIPT')}${ctx.settings?.gstin ? `  |  GSTIN: ${svgEscape(ctx.settings.gstin)}` : ''}</text>
      <text x="40" y="100" font-family="Arial, sans-serif" font-size="13" fill="#D1FAE5">${svgEscape(ctx.settings?.phone ? `Ph: ${ctx.settings.phone}` : 'MessBee Business OS')}</text>

      <rect x="610" y="24" width="210" height="72" rx="12" fill="#135D3E" />
      <text x="715" y="52" font-family="Arial, sans-serif" font-size="18" font-weight="800" text-anchor="middle" fill="#FFFFFF">${svgEscape(ctx.docNumber)}</text>
      <text x="715" y="76" font-family="Arial, sans-serif" font-size="13" text-anchor="middle" fill="#D1FAE5">Date: ${svgEscape(ctx.dateStr)}</text>

      <rect x="40" y="140" width="780" height="86" rx="12" fill="#F4F7F5" stroke="#E2EAE5" />
      <text x="58" y="166" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#64748B">${ctx.isSale ? 'BILL TO CUSTOMER' : 'SUPPLIER / VENDOR'}</text>
      <text x="58" y="192" font-family="Arial, sans-serif" font-size="19" font-weight="800" fill="#0F172A">${svgEscape(ctx.partyName)}</text>
      <text x="58" y="214" font-family="Arial, sans-serif" font-size="14" fill="#475569">${svgEscape(`${ctx.partyPhone && ctx.partyPhone !== '0000000000' ? `Mobile: ${ctx.partyPhone}` : 'Counter / Direct Bill'}${ctx.partyGstin ? `  |  GSTIN: ${ctx.partyGstin}` : ''}`)}</text>

      <rect x="640" y="156" width="160" height="32" rx="16" fill="${statusBg}" />
      <text x="720" y="177" font-family="Arial, sans-serif" font-size="13" font-weight="800" text-anchor="middle" fill="${statusFg}">${svgEscape(ctx.statusLabel)}</text>
      <text x="720" y="210" font-family="Arial, sans-serif" font-size="13" font-weight="700" text-anchor="middle" fill="#475569">Mode: ${svgEscape(ctx.bill.paymentMode || 'Cash')}</text>

      <rect x="40" y="244" width="780" height="38" rx="8" fill="#E6F4ED" />
      <text x="48" y="268" font-family="Arial, sans-serif" font-size="13" font-weight="800" fill="#0F3D2E">ITEM</text>
      <text x="470" y="268" font-family="Arial, sans-serif" font-size="13" font-weight="800" text-anchor="end" fill="#0F3D2E">QTY</text>
      <text x="585" y="268" font-family="Arial, sans-serif" font-size="13" font-weight="800" text-anchor="end" fill="#0F3D2E">RATE</text>
      <text x="670" y="268" font-family="Arial, sans-serif" font-size="13" font-weight="800" text-anchor="end" fill="#0F3D2E">GST</text>
      <text x="812" y="268" font-family="Arial, sans-serif" font-size="13" font-weight="800" text-anchor="end" fill="#0F3D2E">AMOUNT</text>

      ${rowSvgs}

      <rect x="460" y="${summaryY}" width="360" height="114" rx="12" fill="#F4F7F5" stroke="#E2EAE5" />
      <text x="480" y="${summaryY + 32}" font-family="Arial, sans-serif" font-size="15" font-weight="700" fill="#475569">Paid (${svgEscape(ctx.bill.paymentMode || 'Cash')}):</text>
      <text x="802" y="${summaryY + 32}" font-family="Arial, sans-serif" font-size="15" font-weight="700" text-anchor="end" fill="#0F172A">Rs. ${ctx.paidAmount.toFixed(2)}</text>
      <text x="480" y="${summaryY + 58}" font-family="Arial, sans-serif" font-size="15" font-weight="700" fill="#475569">Balance Due:</text>
      <text x="802" y="${summaryY + 58}" font-family="Arial, sans-serif" font-size="15" font-weight="700" text-anchor="end" fill="${ctx.balanceAmount > 0 ? '#D97706' : '#135D3E'}">Rs. ${ctx.balanceAmount.toFixed(2)}</text>
      <line x1="480" y1="${summaryY + 72}" x2="802" y2="${summaryY + 72}" stroke="#CBD5E1" stroke-width="1" />
      <text x="480" y="${summaryY + 98}" font-family="Arial, sans-serif" font-size="19" font-weight="800" fill="#0F3D2E">GRAND TOTAL:</text>
      <text x="802" y="${summaryY + 98}" font-family="Arial, sans-serif" font-size="21" font-weight="900" text-anchor="end" fill="#0F3D2E">Rs. ${ctx.grandTotal.toFixed(2)}</text>

      ${ctx.bill.notes ? `<text x="40" y="${summaryY + 148}" font-family="Arial, sans-serif" font-size="13" fill="#64748B">Notes: ${svgEscape(String(ctx.bill.notes).slice(0, 80))}</text>` : ''}
      <text x="430" y="${height - 20}" font-family="Arial, sans-serif" font-size="12" text-anchor="middle" fill="#94A3B8">Generated digitally via MessBee Business OS</text>
    </svg>
  `;

  return sharp(Buffer.from(svg)).png().toBuffer();
};

/**
 * GET /api/business-os/bills/:billId/image
 * Streams a crisp PNG invoice image for preview, sharing, or WhatsApp delivery.
 */
exports.downloadBillImage = async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const ctx = await loadBillContext(tenantId, req.params.billId, req.query.type);
    if (!ctx) {
      return res.status(404).json({ success: false, message: 'Bill not found' });
    }
    if (String(req.query.check || '') === '1') {
      return res.json({ success: true, available: true });
    }

    const buffer = await buildBillPngBuffer(ctx);
    const safeName = String(ctx.docNumber).replace(/[^a-zA-Z0-9_-]/g, '_');
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Disposition', `inline; filename="${safeName}.png"`);
    res.send(buffer);
  } catch (err) {
    console.error('downloadBillImage error:', err);
    res.status(500).json({ success: false, message: 'Failed to generate bill image' });
  }
};

/**
 * POST /api/business-os/bills/:billId/whatsapp-image
 * Renders the invoice as a hosted PNG, registers a Media asset + WhatsApp Chat, and prepares chat delivery.
 */
exports.prepareBillWhatsappImage = async (req, res) => {
  try {
    const tenantId = getTenantId(req);
    const ctx = await loadBillContext(tenantId, req.params.billId, req.body?.billType);
    if (!ctx) {
      return res.status(404).json({ success: false, message: 'Bill not found' });
    }

    const pngBuffer = await buildBillPngBuffer(ctx);
    const effectiveUploadDir =
      process.env.UPLOAD_PATH && fs.existsSync(process.env.UPLOAD_PATH)
        ? process.env.UPLOAD_PATH
        : path.join(__dirname, '..', 'uploads');
    if (!fs.existsSync(effectiveUploadDir)) {
      fs.mkdirSync(effectiveUploadDir, { recursive: true });
    }

    const safeDoc = String(ctx.docNumber).replace(/[^a-zA-Z0-9_-]/g, '_');
    const filename = `invoice-${safeDoc}-${Date.now()}.png`;
    const filePath = path.join(effectiveUploadDir, filename);
    fs.writeFileSync(filePath, pngBuffer);

    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
    const host = req.headers['x-forwarded-host'] || req.get('host');
    const fileUrl = `${proto}://${host}/uploads/${filename}`;

    const senderUser = await User.findById(tenantId).select('whatsappChannelType').lean();
    const isFreeQrTier =
      senderUser?.whatsappChannelType === 'free_qr' || req.user?.whatsappChannelType === 'free_qr';
    let whatsappMediaId = isFreeQrTier ? `qr_media_${Date.now()}` : null;

    if (!isFreeQrTier) {
      try {
        const { getTenantWhatsAppService } = require('./whatsappController');
        const tenantWhatsAppService = await getTenantWhatsAppService(tenantId);
        if (tenantWhatsAppService) {
          const uploadResult = await tenantWhatsAppService.uploadMedia(filePath, 'image/png');
          if (uploadResult?.success && uploadResult.mediaId) {
            whatsappMediaId = uploadResult.mediaId;
          }
        }
      } catch (_) {}
    }

    const media = await Media.create({
      name: `${ctx.docNumber}.png`,
      filename,
      url: fileUrl,
      size: `${Math.max(1, Math.round(pngBuffer.length / 1024))} KB`,
      ext: '.png',
      type: 'IMAGE',
      user: req.user._id,
      thumb: fileUrl,
      whatsappMediaId: whatsappMediaId || undefined,
    });

    const rawPhone = String(req.body?.phone || ctx.partyPhone || '').replace(/\D/g, '');
    let chat = null;
    if (rawPhone && rawPhone !== '0000000000') {
      const normalized = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
      const partyName = String(req.body?.customerName || ctx.partyName || 'Customer').trim();
      chat = await Chat.findOne({
        user: tenantId,
        $or: [{ phone: normalized }, { phone: rawPhone }, { whatsappId: normalized }],
      });
      if (!chat) {
        chat = await Chat.create({
          user: tenantId,
          name: partyName,
          phone: normalized,
          whatsappId: normalized,
          source: isFreeQrTier ? 'free_qr' : 'whatsapp',
          status: 'active',
        });
      }
    }

    const caption = `Invoice ${ctx.docNumber} • Total Rs. ${ctx.grandTotal.toFixed(2)} (${ctx.statusLabel})`;
    res.json({
      success: true,
      data: {
        fileUrl,
        mediaId: media._id,
        whatsappMediaId,
        chat,
        caption,
        docNumber: ctx.docNumber,
      },
    });
  } catch (err) {
    console.error('prepareBillWhatsappImage error:', err);
    res.status(500).json({ success: false, message: 'Failed to prepare WhatsApp invoice image' });
  }
};
