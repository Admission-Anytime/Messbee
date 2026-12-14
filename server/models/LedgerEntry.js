const mongoose = require('mongoose');

const ledgerEntrySchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true,
    index: true
  },
  account: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', required: true, index: true },
  voucher: { type: mongoose.Schema.Types.ObjectId, ref: 'JournalVoucher', required: true },
  voucherNumber: { type: String, required: true },
  voucherDate: { type: Date, required: true },
  voucherType: { type: String, required: true },
  debit: { type: Number, default: 0, min: 0 },
  credit: { type: Number, default: 0, min: 0 },
  description: { type: String, trim: true },
  partyType: { type: String, enum: ['customer', 'supplier', 'employee', 'other'] },
  partyId: { type: mongoose.Schema.Types.ObjectId }
}, { timestamps: true });

ledgerEntrySchema.index({ tenantId: 1, account: 1, voucherDate: -1 });
ledgerEntrySchema.index({ tenantId: 1, voucher: 1 });

module.exports = mongoose.model('LedgerEntry', ledgerEntrySchema);
