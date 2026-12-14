const mongoose = require('mongoose');

const salesOrderItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  quantity: { type: Number, required: true, min: 1 },
  deliveredQuantity: { type: Number, default: 0, min: 0 },
  sellingPrice: { type: Number, required: true, min: 0 },
  discount: { type: Number, default: 0, min: 0 },
  gst: { type: Number, default: 0, min: 0 },
  total: { type: Number, required: true, min: 0 }
}, { _id: true });

const salesOrderSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
  warehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true },
  orderNumber: { type: String, required: true, trim: true },
  orderDate: { type: Date, required: true, default: Date.now },
  deliveryDate: { type: Date },
  items: { type: [salesOrderItemSchema], validate: value => value.length > 0 },
  grandTotal: { type: Number, required: true, min: 0 },
  notes: { type: String, trim: true },
  status: { type: String, enum: ['draft', 'approved', 'partially_delivered', 'delivered', 'cancelled', 'closed'], default: 'draft' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

salesOrderSchema.index({ tenantId: 1, orderNumber: 1 }, { unique: true });

module.exports = mongoose.model('SalesOrder', salesOrderSchema);
