const mongoose = require('mongoose');

const supplierPaymentAllocationSchema = new mongoose.Schema({
  purchase: { type: mongoose.Schema.Types.ObjectId, ref: 'Purchase', required: true },
  amount: { type: Number, required: true, min: 0 }
}, { _id: true });

const supplierPaymentSchema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', required: true },
  paymentNumber: { type: String, required: true, trim: true },
  paymentDate: { type: Date, required: true, default: Date.now },
  amount: { type: Number, required: true, min: 1 },
  paymentMethod: {
    type: String,
    enum: ['cash', 'bank', 'upi', 'cheque', 'card', 'other'],
    default: 'bank'
  },
  referenceNumber: { type: String, trim: true },
  allocations: { type: [supplierPaymentAllocationSchema], default: [] },
  notes: { type: String, trim: true },
  status: { type: String, enum: ['posted', 'cancelled'], default: 'posted' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

supplierPaymentSchema.index({ tenantId: 1, paymentNumber: 1 }, { unique: true });
supplierPaymentSchema.index({ tenantId: 1, supplier: 1, paymentDate: -1 });

module.exports = mongoose.model('SupplierPayment', supplierPaymentSchema);
