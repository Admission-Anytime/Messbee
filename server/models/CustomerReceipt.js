const mongoose = require('mongoose');

const customerReceiptSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
  receiptNumber: { type: String, required: true, trim: true },
  receiptDate: { type: Date, required: true, default: Date.now },
  amount: { type: Number, required: true, min: 1 },
  paymentMethod: { type: String, enum: ['cash', 'bank', 'upi', 'cheque', 'card', 'other'], default: 'cash' },
  referenceNumber: { type: String, trim: true },
  allocations: [{
    sales: { type: mongoose.Schema.Types.ObjectId, ref: 'Sales', required: true },
    amount: { type: Number, required: true, min: 0 }
  }],
  notes: { type: String, trim: true },
  status: { type: String, enum: ['posted', 'cancelled'], default: 'posted' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

customerReceiptSchema.index({ tenantId: 1, receiptNumber: 1 }, { unique: true });

module.exports = mongoose.model('CustomerReceipt', customerReceiptSchema);
