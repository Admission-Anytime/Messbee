const mongoose = require('mongoose');

const b2bOrderItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
  productName: { type: String, required: true, trim: true },
  quantity: { type: Number, required: true, min: 1 },
  unitPrice: { type: Number, default: 0, min: 0 },
  total: { type: Number, default: 0, min: 0 },
}, { _id: true });

const b2bOrderSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true,
    index: true,
  },
  orderNumber: { type: String, required: true, trim: true },
  direction: {
    type: String,
    enum: ['inbound', 'outbound'],
    default: 'outbound',
  },
  buyerName: { type: String, required: true, trim: true },
  buyerNetworkId: { type: String, default: '', trim: true },
  supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier' },
  supplierName: { type: String, required: true, trim: true },
  warehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse' },
  items: {
    type: [b2bOrderItemSchema],
    validate: (v) => Array.isArray(v) && v.length > 0,
  },
  grandTotal: { type: Number, default: 0, min: 0 },
  status: {
    type: String,
    enum: ['awaiting_supplier', 'fulfilled', 'cancelled'],
    default: 'awaiting_supplier',
  },
  linkedSaleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Sales' },
  linkedPurchaseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Purchase' },
  notes: { type: String, default: '' },
}, { timestamps: true });

b2bOrderSchema.index({ tenantId: 1, orderNumber: 1 }, { unique: true });
b2bOrderSchema.index({ tenantId: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model('B2bOrder', b2bOrderSchema);
