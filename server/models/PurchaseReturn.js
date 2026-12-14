const mongoose = require('mongoose');

const purchaseReturnItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  quantity: { type: Number, required: true, min: 1 },
  purchasePrice: { type: Number, required: true, min: 0 },
  gst: { type: Number, default: 0, min: 0 },
  total: { type: Number, required: true, min: 0 }
}, { _id: true });

const purchaseReturnSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  purchase: { type: mongoose.Schema.Types.ObjectId, ref: 'Purchase' },
  supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true },
  warehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true },
  returnNumber: { type: String, required: true, trim: true },
  returnDate: { type: Date, required: true, default: Date.now },
  items: { type: [purchaseReturnItemSchema], validate: value => value.length > 0 },
  grandTotal: { type: Number, required: true, min: 0 },
  reason: { type: String, trim: true },
  status: { type: String, enum: ['draft', 'posted', 'cancelled'], default: 'draft' },
  postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  postedAt: { type: Date }
}, { timestamps: true });

purchaseReturnSchema.index({ tenantId: 1, returnNumber: 1 }, { unique: true });
purchaseReturnSchema.index({ tenantId: 1, supplier: 1, returnDate: -1 });

module.exports = mongoose.model('PurchaseReturn', purchaseReturnSchema);
