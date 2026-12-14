const mongoose = require('mongoose');

const warehouseSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true,
    index: true
  },
  name: { type: String, required: true, trim: true },
  code: { type: String, required: true, trim: true, uppercase: true },
  type: {
    type: String,
    enum: ['main', 'branch', 'godown', 'store', 'transit'],
    default: 'main'
  },
  address: { type: String, trim: true },
  isPrimary: { type: Boolean, default: false },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' }
}, { timestamps: true });

warehouseSchema.index({ tenantId: 1, code: 1 }, { unique: true });
warehouseSchema.index({ tenantId: 1, name: 1 });

module.exports = mongoose.model('Warehouse', warehouseSchema);
