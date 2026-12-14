const mongoose = require('mongoose');

const salesReturnItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  quantity: { type: Number, required: true, min: 1 },
  sellingPrice: { type: Number, required: true, min: 0 },
  gst: { type: Number, default: 0, min: 0 },
  total: { type: Number, required: true, min: 0 }
}, { _id: true });

const salesReturnSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  sales: { type: mongoose.Schema.Types.ObjectId, ref: 'Sales' },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
  warehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true },
  returnNumber: { type: String, required: true, trim: true },
  returnDate: { type: Date, required: true, default: Date.now },
  items: { type: [salesReturnItemSchema], validate: value => value.length > 0 },
  grandTotal: { type: Number, required: true, min: 0 },
  reason: { type: String, trim: true },
  status: { type: String, enum: ['draft', 'posted', 'cancelled'], default: 'draft' },
  postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  postedAt: { type: Date }
}, { timestamps: true });

salesReturnSchema.index({ tenantId: 1, returnNumber: 1 }, { unique: true });

module.exports = mongoose.model('SalesReturn', salesReturnSchema);
