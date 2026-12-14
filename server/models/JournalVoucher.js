const mongoose = require('mongoose');

const journalLineSchema = new mongoose.Schema({
  account: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', required: true },
  debit: { type: Number, default: 0, min: 0 },
  credit: { type: Number, default: 0, min: 0 },
  description: { type: String, trim: true },
  partyType: { type: String, enum: ['customer', 'supplier', 'employee', 'other'] },
  partyId: { type: mongoose.Schema.Types.ObjectId }
}, { _id: true });

const journalVoucherSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true,
    index: true
  },
  voucherNumber: { type: String, required: true, trim: true },
  voucherDate: { type: Date, required: true, default: Date.now },
  voucherType: {
    type: String,
    enum: ['journal', 'payment', 'receipt', 'contra', 'sales', 'purchase', 'opening', 'adjustment'],
    default: 'journal'
  },
  referenceNumber: { type: String, trim: true },
  narration: { type: String, trim: true },
  lines: {
    type: [journalLineSchema],
    validate: value => value.length >= 2
  },
  status: { type: String, enum: ['draft', 'posted', 'cancelled'], default: 'draft' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  postedAt: { type: Date },
  cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  cancelledAt: { type: Date }
}, { timestamps: true });

journalVoucherSchema.index({ tenantId: 1, voucherNumber: 1 }, { unique: true });
journalVoucherSchema.index({ tenantId: 1, voucherDate: -1, status: 1 });

module.exports = mongoose.model('JournalVoucher', journalVoucherSchema);
