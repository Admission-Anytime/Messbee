const mongoose = require('mongoose');

const productBatchSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true,
    index: true
  },
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true,
    index: true
  },
  warehouse: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Warehouse',
    required: true,
    index: true
  },
  batchNumber: { type: String, required: true, trim: true },
  manufacturingDate: { type: Date },
  expiryDate: { type: Date },
  quantity: { type: Number, required: true, min: 0, default: 0 },
  purchasePrice: { type: Number, default: 0 },
  status: { type: String, enum: ['active', 'expired', 'exhausted', 'blocked'], default: 'active' }
}, { timestamps: true });

productBatchSchema.index({ tenantId: 1, product: 1, warehouse: 1, batchNumber: 1 }, { unique: true });
productBatchSchema.index({ tenantId: 1, expiryDate: 1 });

module.exports = mongoose.model('ProductBatch', productBatchSchema);
