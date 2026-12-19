const { postMovement, resolveWarehouse } = require('../services/stockMovement');
const Purchase = require('../models/Purchase');
const mongoose = require('mongoose');

exports.getPurchases = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const { search, page = 1, limit = 10 } = req.query;

    let query = { tenantId };

    if (search) {
      query.invoiceNumber = { $regex: search, $options: 'i' };
    }

    const purchases = await Purchase.find(query)
      .populate('supplier', 'companyName contactPerson')
      .sort({ purchaseDate: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    const total = await Purchase.countDocuments(query);

    res.status(200).json({
      success: true,
      data: purchases,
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

exports.getPurchase = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const purchase = await Purchase.findOne({ _id: req.params.id, tenantId })
      .populate('supplier')
      .populate('products.product');

    if (!purchase) {
      return res.status(404).json({ success: false, message: 'Purchase bill not found' });
    }

    res.status(200).json({ success: true, data: purchase });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createPurchase = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const tenantId = req.user.tenantId || req.user._id;
    req.body.tenantId = tenantId;

    // Validate products exist
    if (!req.body.products || req.body.products.length === 0) {
      throw new Error('At least one product is required in the purchase bill');
    }

    // Auto-generate unique invoice number if not provided
    if (!req.body.invoiceNumber) {
      const year = new Date().getFullYear();
      let seq = (await Purchase.countDocuments({ tenantId })) + 1;
      let candidate = `PUR-${year}-${seq.toString().padStart(4, '0')}`;
      while (await Purchase.exists({ tenantId, invoiceNumber: candidate }).session(session)) {
        seq += 1;
        candidate = `PUR-${year}-${seq.toString().padStart(4, '0')}`;
      }
      req.body.invoiceNumber = candidate;
    }

    // Create Purchase Bill
    req.body.paidAmount = req.body.paidAmount === undefined ? 0 : Number(req.body.paidAmount);
    req.body.balanceAmount = Math.max(Number(req.body.grandTotal || 0) - req.body.paidAmount, 0);
    req.body.paymentStatus = req.body.balanceAmount === 0 ? 'paid' : (req.body.paidAmount > 0 ? 'partially_paid' : 'unpaid');
    const warehouse = await resolveWarehouse(tenantId, req.body.warehouse, session);
    const [bill] = await Purchase.create([{ ...req.body, warehouse }], { session });
    for (const item of bill.products) {
      await postMovement(session, {
        tenantId, warehouse, user: req.user._id, product: item.product,
        type: 'purchase', delta: item.quantity,
        referenceId: bill._id, referenceNumber: bill.invoiceNumber,
        notes: 'Purchase bill ' + bill.invoiceNumber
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
