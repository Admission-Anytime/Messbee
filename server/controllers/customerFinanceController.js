const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const Sales = require('../models/Sales');
const CustomerReceipt = require('../models/CustomerReceipt');

const tenantIdFor = req => req.user.tenantId || req.user._id;

exports.getCustomerOutstanding = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const customers = await Customer.find({ tenantId }).sort({ customerName: 1 });
    const result = [];
    for (const customer of customers) {
      const invoices = await Sales.find({
        tenantId,
        customer: customer._id,
        status: { $ne: 'cancelled' }
      });
      const outstanding = invoices.reduce((sum, invoice) => sum + Math.max(Number(invoice.balanceAmount || 0), 0), 0);
      const unpaidCount = invoices.filter(invoice => Number(invoice.balanceAmount || 0) > 0).length;
      result.push({
        _id: customer._id,
        customerName: customer.customerName,
        mobile: customer.mobile,
        outstanding,
        unpaidCount
      });
    }
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getCustomerReceipts = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const { customer, page = 1, limit = 20 } = req.query;
    const query = { tenantId, status: 'posted' };
    if (customer) query.customer = customer;
    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
    const [receipts, total] = await Promise.all([
      CustomerReceipt.find(query)
        .populate('customer', 'customerName mobile')
        .populate('allocations.sales', 'invoiceNumber grandTotal')
        .sort({ receiptDate: -1, createdAt: -1 })
        .skip((currentPage - 1) * pageSize)
        .limit(pageSize),
      CustomerReceipt.countDocuments(query)
    ]);
    res.status(200).json({ success: true, data: receipts, pagination: { total, page: currentPage, pages: Math.ceil(total / pageSize) } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createCustomerReceipt = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const tenantId = tenantIdFor(req);
    const { customer, amount, receiptDate, paymentMethod, referenceNumber, notes, allocations } = req.body;
    const receiptAmount = Number(amount);
    if (!customer) throw new Error('Customer is required');
    if (!Number.isFinite(receiptAmount) || receiptAmount <= 0) throw new Error('Receipt amount must be greater than 0');

    const customerExists = await Customer.findOne({ _id: customer, tenantId }).session(session);
    if (!customerExists) throw new Error('Customer not found');

    let allocatedAmount = 0;
    const normalizedAllocations = [];
    for (const allocation of (allocations || [])) {
      const allocationAmount = Number(allocation.amount);
      if (!allocation.sales || !Number.isFinite(allocationAmount) || allocationAmount <= 0) continue;
      const invoice = await Sales.findOne({ _id: allocation.sales, tenantId, customer }).session(session);
      if (!invoice) throw new Error('One or more sales invoices are invalid');
      const receivable = Math.max(Number(invoice.balanceAmount || invoice.grandTotal), 0);
      if (allocationAmount > receivable) throw new Error(`Allocation exceeds outstanding amount for ${invoice.invoiceNumber}`);
      allocatedAmount += allocationAmount;
      normalizedAllocations.push({ sales: invoice._id, amount: allocationAmount });
    }

    if (normalizedAllocations.length === 0) {
      const outstandingInvoices = await Sales.find({
        tenantId,
        customer,
        status: { $ne: 'cancelled' },
        balanceAmount: { $gt: 0 }
      }).sort({ salesDate: 1 }).session(session);
      let remaining = receiptAmount;
      for (const invoice of outstandingInvoices) {
        if (remaining <= 0) break;
        const allocationAmount = Math.min(remaining, Number(invoice.balanceAmount || 0));
        if (allocationAmount > 0) {
          normalizedAllocations.push({ sales: invoice._id, amount: allocationAmount });
          remaining -= allocationAmount;
          allocatedAmount += allocationAmount;
        }
      }
    }

    if (allocatedAmount > receiptAmount) throw new Error('Total allocations exceed receipt amount');

    const count = await CustomerReceipt.countDocuments({ tenantId });
    const receiptNumber = `CR-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;
    const receipt = await CustomerReceipt.create([{
      tenantId,
      customer,
      receiptNumber,
      receiptDate: receiptDate || new Date(),
      amount: receiptAmount,
      paymentMethod: paymentMethod || 'cash',
      referenceNumber,
      allocations: normalizedAllocations,
      notes,
      createdBy: req.user._id
    }], { session });

    for (const allocation of normalizedAllocations) {
      const invoice = await Sales.findOne({ _id: allocation.sales, tenantId, customer }).session(session);
      const paidAmount = Number(invoice.paidAmount || 0) + allocation.amount;
      const balanceAmount = Math.max(Number(invoice.grandTotal || 0) - paidAmount, 0);
      const paymentStatus = balanceAmount === 0 ? 'paid' : (paidAmount > 0 ? 'partially_paid' : 'unpaid');
      await Sales.findByIdAndUpdate(invoice._id, { $set: { paidAmount, balanceAmount, paymentStatus } }, { session });
    }

    await session.commitTransaction();
    session.endSession();
    res.status(201).json({ success: true, data: receipt[0] });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    res.status(400).json({ success: false, message: error.message });
  }
};
