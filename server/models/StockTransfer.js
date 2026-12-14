const mongoose = require('mongoose');

const transferItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  variant: { type: String, trim: true },
  batch: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductBatch' },
  quantity: { type: Number, required: true, min: 1 }
}, { _id: true });

const stockTransferSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true,
    index: true
  },
  transferNumber: { type: String, required: true, trim: true },
  fromWarehouse: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Warehouse',
    required: true
  },
  toWarehouse: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Warehouse',
    required: true
  },
  transferDate: { type: Date, required: true, default: Date.now },
  items: { type: [transferItemSchema], validate: value => value.length > 0 },
  notes: { type: String, trim: true },
  status: {
    type: String,
    enum: ['draft', 'pending', 'posted', 'cancelled'],
    default: 'draft'
  },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  postedAt: { type: Date },
  cancelledAt: { type: Date }
}, { timestamps: true });

stockTransferSchema.index({ tenantId: 1, transferNumber: 1 }, { unique: true });
stockTransferSchema.index({ tenantId: 1, status: 1, transferDate: -1 });

module.exports = mongoose.model('StockTransfer', stockTransferSchema);
