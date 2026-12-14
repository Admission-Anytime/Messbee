const mongoose = require('mongoose');

const goodsReceiptItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  orderedQuantity: { type: Number, required: true, min: 0 },
  receivedQuantity: { type: Number, required: true, min: 1 },
  purchasePrice: { type: Number, required: true, min: 0 },
  batchNumber: { type: String, trim: true },
  expiryDate: { type: Date }
}, { _id: true });

const goodsReceiptSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  purchaseOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseOrder', required: true },
  supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true },
  warehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true },
  receiptNumber: { type: String, required: true, trim: true },
  receiptDate: { type: Date, required: true, default: Date.now },
  items: { type: [goodsReceiptItemSchema], validate: value => value.length > 0 },
  notes: { type: String, trim: true },
  status: { type: String, enum: ['draft', 'posted', 'cancelled'], default: 'draft' },
  postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  postedAt: { type: Date }
}, { timestamps: true });

goodsReceiptSchema.index({ tenantId: 1, receiptNumber: 1 }, { unique: true });

module.exports = mongoose.model('GoodsReceipt', goodsReceiptSchema);
