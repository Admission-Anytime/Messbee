const mongoose = require('mongoose');
const Purchase = require('../models/Purchase');
const PurchaseReturn = require('../models/PurchaseReturn');
const Supplier = require('../models/Supplier');
const SupplierPayment = require('../models/SupplierPayment');
const Warehouse = require('../models/Warehouse');
const Product = require('../models/Product');
const StockBalance = require('../models/StockBalance');
const InventoryLog = require('../models/InventoryLog');

const tenantIdFor = req => req.user.tenantId || req.user._id;

exports.getSupplierOutstanding = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const suppliers = await Supplier.find({ tenantId }).sort({ companyName: 1 });
    const result = [];
    for (const supplier of suppliers) {
      const purchases = await Purchase.find({
        tenantId,
        supplier: supplier._id,
        status: { $ne: 'cancelled' }
      });
      const outstanding = purchases.reduce((sum, purchase) => sum + Math.max(Number(purchase.balanceAmount || 0), 0), 0);
      const unpaidCount = purchases.filter(purchase => Number(purchase.balanceAmount || 0) > 0).length;
      result.push({
        _id: supplier._id,
        companyName: supplier.companyName,
        contactPerson: supplier.contactPerson,
        mobile: supplier.mobile,
        outstanding,
        unpaidCount
      });
    }
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getSupplierPayments = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const { supplier, page = 1, limit = 20 } = req.query;
    const query = { tenantId, status: 'posted' };
    if (supplier) query.supplier = supplier;
    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
    const [payments, total] = await Promise.all([
      SupplierPayment.find(query)
        .populate('supplier', 'companyName contactPerson')
        .populate('allocations.purchase', 'invoiceNumber grandTotal')
        .sort({ paymentDate: -1, createdAt: -1 })
        .skip((currentPage - 1) * pageSize)
        .limit(pageSize),
      SupplierPayment.countDocuments(query)
    ]);
    res.status(200).json({ success: true, data: payments, pagination: { total, page: currentPage, pages: Math.ceil(total / pageSize) } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createSupplierPayment = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const tenantId = tenantIdFor(req);
    const { supplier, amount, paymentDate, paymentMethod, referenceNumber, notes, allocations } = req.body;
    const paymentAmount = Number(amount);
    if (!supplier) throw new Error('Supplier is required');
    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) throw new Error('Payment amount must be greater than 0');
    const supplierExists = await Supplier.findOne({ _id: supplier, tenantId }).session(session);
    if (!supplierExists) throw new Error('Supplier not found');

    let allocatedAmount = 0;
    const normalizedAllocations = [];
    for (const allocation of (allocations || [])) {
      const allocationAmount = Number(allocation.amount);
      if (!allocation.purchase || !Number.isFinite(allocationAmount) || allocationAmount <= 0) continue;
      const purchase = await Purchase.findOne({ _id: allocation.purchase, tenantId, supplier }).session(session);
      if (!purchase) throw new Error('One or more purchase bills are invalid');
      const payable = Math.max(Number(purchase.balanceAmount || purchase.grandTotal), 0);
      if (allocationAmount > payable) throw new Error(`Allocation exceeds outstanding amount for ${purchase.invoiceNumber}`);
      allocatedAmount += allocationAmount;
      normalizedAllocations.push({ purchase: purchase._id, amount: allocationAmount });
    }

    if (normalizedAllocations.length === 0) {
      const outstandingPurchases = await Purchase.find({
        tenantId,
        supplier,
        status: { $ne: 'cancelled' },
        balanceAmount: { $gt: 0 }
      }).sort({ purchaseDate: 1 }).session(session);
      let remaining = paymentAmount;
      for (const purchase of outstandingPurchases) {
        if (remaining <= 0) break;
        const allocationAmount = Math.min(remaining, Number(purchase.balanceAmount || 0));
        if (allocationAmount > 0) {
          normalizedAllocations.push({ purchase: purchase._id, amount: allocationAmount });
          remaining -= allocationAmount;
          allocatedAmount += allocationAmount;
        }
      }
    }

    if (allocatedAmount > paymentAmount) throw new Error('Total allocations exceed payment amount');

    const count = await SupplierPayment.countDocuments({ tenantId });
    const paymentNumber = `SP-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;
    const payment = await SupplierPayment.create([{
      tenantId,
      supplier,
      paymentNumber,
      paymentDate: paymentDate || new Date(),
      amount: paymentAmount,
      paymentMethod: paymentMethod || 'bank',
      referenceNumber,
      allocations: normalizedAllocations,
      notes,
      createdBy: req.user._id
    }], { session });

    for (const allocation of normalizedAllocations) {
      const purchase = await Purchase.findOne({ _id: allocation.purchase, tenantId, supplier }).session(session);
      const paidAmount = Number(purchase.paidAmount || 0) + allocation.amount;
      const balanceAmount = Math.max(Number(purchase.grandTotal || 0) - paidAmount, 0);
      const paymentStatus = balanceAmount === 0 ? 'paid' : (paidAmount > 0 ? 'partially_paid' : 'unpaid');
      await Purchase.findByIdAndUpdate(
        purchase._id,
        { $set: { paidAmount, balanceAmount, paymentStatus } },
        { session }
      );
    }

    await session.commitTransaction();
    session.endSession();
    res.status(201).json({ success: true, data: payment[0] });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.getPurchaseReturns = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const { search, status, page = 1, limit = 20 } = req.query;
    const query = { tenantId };
    if (status) query.status = status;
    if (search) query.returnNumber = { $regex: search, $options: 'i' };
    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
    const [returns, total] = await Promise.all([
      PurchaseReturn.find(query)
        .populate('supplier', 'companyName')
        .populate('warehouse', 'name code')
        .populate('purchase', 'invoiceNumber')
        .populate('items.product', 'name sku unit')
        .sort({ returnDate: -1, createdAt: -1 })
        .skip((currentPage - 1) * pageSize)
        .limit(pageSize),
      PurchaseReturn.countDocuments(query)
    ]);
    res.status(200).json({ success: true, data: returns, pagination: { total, page: currentPage, pages: Math.ceil(total / pageSize) } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createPurchaseReturn = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const tenantId = tenantIdFor(req);
    const { purchase, supplier, warehouse, returnDate, items, reason } = req.body;
    if (!supplier || !warehouse) throw new Error('Supplier and warehouse are required');
    if (!Array.isArray(items) || items.length === 0) throw new Error('At least one return item is required');

    const supplierExists = await Supplier.findOne({ _id: supplier, tenantId }).session(session);
    if (!supplierExists) throw new Error('Supplier not found');
    const warehouseExists = await Warehouse.findOne({ _id: warehouse, tenantId, status: 'active' }).session(session);
    if (!warehouseExists) throw new Error('Active warehouse not found');

    const normalizedItems = [];
    let grandTotal = 0;
    for (const item of items) {
      const quantity = Number(item.quantity);
      const purchasePrice = Number(item.purchasePrice);
      const gst = Number(item.gst) || 0;
      if (!item.product || !Number.isInteger(quantity) || quantity <= 0) throw new Error('Invalid purchase return item');
      const product = await Product.findOne({ _id: item.product, tenantId }).session(session);
      if (!product) throw new Error('One or more return products were not found');

      const balance = await StockBalance.findOne({ tenantId, warehouse, product: item.product }).session(session);
      if (!balance || balance.quantity < quantity) throw new Error(`Insufficient stock to return ${product.name}`);

      const net = Number(purchasePrice) * quantity;
      const total = net + net * gst / 100;
      grandTotal += total;
      normalizedItems.push({ product: item.product, quantity, purchasePrice: Number(purchasePrice) || 0, gst, total });
    }

    const count = await PurchaseReturn.countDocuments({ tenantId });
    const returnNumber = `PR-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;
    const purchaseReturn = await PurchaseReturn.create([{
      tenantId,
      purchase: purchase || undefined,
      supplier,
      warehouse,
      returnNumber,
      returnDate: returnDate || new Date(),
      items: normalizedItems,
      grandTotal,
      reason,
      status: 'posted',
      postedBy: req.user._id,
      postedAt: new Date()
    }], { session });

    for (const item of normalizedItems) {
      const product = await Product.findOne({ _id: item.product, tenantId }).session(session);
      const previousStock = product.currentStock;
      const newStock = previousStock - item.quantity;
      if (newStock < 0) throw new Error(`Stock cannot become negative for ${product.name}`);

      await Product.findByIdAndUpdate(item.product, { $inc: { currentStock: -item.quantity } }, { session });
      await StockBalance.findOneAndUpdate(
        { tenantId, warehouse, product: item.product },
        { $inc: { quantity: -item.quantity } },
        { session }
      );
      await InventoryLog.create([{
        tenantId,
        product: item.product,
        type: 'purchase-return',
        quantity: -item.quantity,
        previousStock,
        newStock,
        referenceId: purchaseReturn[0]._id,
        referenceNumber: returnNumber,
        warehouse,
        notes: reason || 'Purchase return / debit note'
      }], { session });
    }

    await session.commitTransaction();
    session.endSession();
    res.status(201).json({ success: true, data: purchaseReturn[0] });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    res.status(400).json({ success: false, message: error.message });
  }
};
