const mongoose = require('mongoose');

const deliveryItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  orderedQuantity: { type: Number, required: true, min: 0 },
  deliveredQuantity: { type: Number, required: true, min: 1 },
  sellingPrice: { type: Number, required: true, min: 0 },
  batchNumber: { type: String, trim: true }
}, { _id: true });

const deliveryChallanSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  salesOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'SalesOrder', required: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
  warehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true },
  challanNumber: { type: String, required: true, trim: true },
  challanDate: { type: Date, required: true, default: Date.now },
  items: { type: [deliveryItemSchema], validate: value => value.length > 0 },
  notes: { type: String, trim: true },
  status: { type: String, enum: ['draft', 'posted', 'cancelled'], default: 'draft' },
  postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  postedAt: { type: Date }
}, { timestamps: true });

deliveryChallanSchema.index({ tenantId: 1, challanNumber: 1 }, { unique: true });

module.exports = mongoose.model('DeliveryChallan', deliveryChallanSchema);
