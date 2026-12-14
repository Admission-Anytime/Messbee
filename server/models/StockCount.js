const mongoose = require('mongoose');

const countItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  variant: { type: String, trim: true },
  batch: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductBatch' },
  systemQuantity: { type: Number, required: true, default: 0 },
  countedQuantity: { type: Number, required: true, min: 0 },
  variance: { type: Number, required: true, default: 0 },
  notes: { type: String, trim: true }
}, { _id: true });

const stockCountSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true,
    index: true
  },
  countNumber: { type: String, required: true, trim: true },
  warehouse: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Warehouse',
    required: true
  },
  countDate: { type: Date, required: true, default: Date.now },
  type: {
    type: String,
    enum: ['full', 'cycle'],
    default: 'cycle'
  },
  items: { type: [countItemSchema], validate: value => value.length > 0 },
  notes: { type: String, trim: true },
  status: {
    type: String,
    enum: ['draft', 'in_progress', 'posted', 'cancelled'],
    default: 'draft'
  },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  postedAt: { type: Date }
}, { timestamps: true });

stockCountSchema.index({ tenantId: 1, countNumber: 1 }, { unique: true });
stockCountSchema.index({ tenantId: 1, warehouse: 1, status: 1 });

module.exports = mongoose.model('StockCount', stockCountSchema);
