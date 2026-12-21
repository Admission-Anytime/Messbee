const { calculateSale } = require('../services/saleTotals');
const { postMovement, resolveWarehouse } = require('../services/stockMovement');
const Sales = require('../models/Sales');
const Customer = require('../models/Customer');
const mongoose = require('mongoose');

exports.getSales = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const { search, page = 1, limit = 10 } = req.query;

    let query = { tenantId };

    if (search) {
      query.invoiceNumber = { $regex: search, $options: 'i' };
    }

    const sales = await Sales.find(query)
      .populate('customer', 'customerName mobile')
      .sort({ salesDate: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    const total = await Sales.countDocuments(query);

    res.status(200).json({
      success: true,
      data: sales,
      pagination: {
        total,
        page: parseInt(page),
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getSale = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const sale = await Sales.findOne({ _id: req.params.id, tenantId })
      .populate('customer')
      .populate('products.product');

    if (!sale) {
      return res.status(404).json({ success: false, message: 'Sales invoice not found' });
    }

    res.status(200).json({ success: true, data: sale });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createSale = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const tenantId = req.user.tenantId || req.user._id;
    req.body.tenantId = tenantId;

    if (!req.body.products || req.body.products.length === 0) {
      throw new Error('At least one product is required in the sales invoice');
    }

    if (!req.body.customer) {
      let walkIn = await Customer.findOne({ tenantId, customerName: 'Walk-in Customer' }).session(session);
      if (!walkIn) {
        [walkIn] = await Customer.create([{
          tenantId,
          customerName: 'Walk-in Customer',
          mobile: '0000000000',
        }], { session });
      }
      req.body.customer = walkIn._id;
    }

    const { products, grandTotal, paidAmount } = calculateSale(req.body);
    req.body.products = products;
    req.body.grandTotal = grandTotal;
    req.body.paidAmount = paidAmount;
    req.body.balanceAmount = Math.max(Math.round((grandTotal - paidAmount) * 100) / 100, 0);
    req.body.paymentStatus = req.body.balanceAmount === 0 ? 'paid' : (paidAmount > 0 ? 'partially_paid' : 'unpaid');

    if (!req.body.invoiceNumber) {
      const year = new Date().getFullYear();
      let seq = (await Sales.countDocuments({ tenantId })) + 1;
      let candidate = `INV-${year}-${seq.toString().padStart(4, '0')}`;
      while (await Sales.exists({ tenantId, invoiceNumber: candidate }).session(session)) {
        seq += 1;
        candidate = `INV-${year}-${seq.toString().padStart(4, '0')}`;
      }
      req.body.invoiceNumber = candidate;
    }

    const warehouse = await resolveWarehouse(tenantId, req.body.warehouse, session);
    const [bill] = await Sales.create([{ ...req.body, warehouse }], { session });
    for (const item of bill.products) {
      await postMovement(session, {
        tenantId, warehouse, user: req.user._id, product: item.product,
        type: 'sale', delta: -item.quantity,
        referenceId: bill._id, referenceNumber: bill.invoiceNumber,
        notes: 'Sales invoice ' + bill.invoiceNumber
      });
    }

    await session.commitTransaction();
    session.endSession();

    res.status(201).json({ success: true, data: bill });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    if (error.code === 11000) {
      return res.status(400).json({ success: false, message: 'Invoice number already exists' });
    }
    res.status(400).json({ success: false, message: error.message });
  }
};
