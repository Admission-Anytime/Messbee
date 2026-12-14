const mongoose = require('mongoose');

const accountSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true,
    index: true
  },
  code: { type: String, required: true, trim: true, uppercase: true },
  name: { type: String, required: true, trim: true },
  type: {
    type: String,
    enum: ['asset', 'liability', 'equity', 'income', 'expense'],
    required: true
  },
  subType: { type: String, trim: true },
  openingBalance: { type: Number, default: 0 },
  openingBalanceType: { type: String, enum: ['debit', 'credit'], default: 'debit' },
  parent: { type: mongoose.Schema.Types.ObjectId, ref: 'Account' },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  allowManualEntry: { type: Boolean, default: true },
  description: { type: String, trim: true }
}, { timestamps: true });

accountSchema.index({ tenantId: 1, code: 1 }, { unique: true });
accountSchema.index({ tenantId: 1, name: 1 });

module.exports = mongoose.model('Account', accountSchema);
