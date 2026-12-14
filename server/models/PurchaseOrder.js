const mongoose = require('mongoose');

const purchaseOrderItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  quantity: { type: Number, required: true, min: 1 },
  receivedQuantity: { type: Number, default: 0, min: 0 },
  purchasePrice: { type: Number, required: true, min: 0 },
  discount: { type: Number, default: 0, min: 0 },
  gst: { type: Number, default: 0, min: 0 },
  total: { type: Number, required: true, min: 0 }
}, { _id: true });

const purchaseOrderSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true },
  orderNumber: { type: String, required: true, trim: true },
  orderDate: { type: Date, required: true, default: Date.now },
  expectedDate: { type: Date },
  warehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true },
  items: { type: [purchaseOrderItemSchema], validate: value => value.length > 0 },
  freight: { type: Number, default: 0, min: 0 },
  grandTotal: { type: Number, required: true, min: 0 },
  notes: { type: String, trim: true },
  status: {
    type: String,
    enum: ['draft', 'approved', 'partially_received', 'received', 'cancelled', 'closed'],
    default: 'draft'
  },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedAt: { type: Date }
}, { timestamps: true });

purchaseOrderSchema.index({ tenantId: 1, orderNumber: 1 }, { unique: true });
purchaseOrderSchema.index({ tenantId: 1, supplier: 1, orderDate: -1 });

module.exports = mongoose.model('PurchaseOrder', purchaseOrderSchema);
