const mongoose = require('mongoose');

const stockBalanceSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true,
    index: true
  },
  warehouse: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Warehouse',
    required: true,
    index: true
  },
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true,
    index: true
  },
  quantity: { type: Number, required: true, default: 0 }
}, { timestamps: true });

stockBalanceSchema.index({ tenantId: 1, warehouse: 1, product: 1 }, { unique: true });

module.exports = mongoose.model('StockBalance', stockBalanceSchema);
