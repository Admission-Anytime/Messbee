const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    index: true
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  name: { type: String, required: true },
  sku: { type: String, required: true },
  barcode: { type: String },
  category: { type: String, default: '' },
  stockGroup: { type: String, default: 'Primary' },
  uniqueStockValues: { type: [String], default: undefined, select: false },
  customFields: { type: mongoose.Schema.Types.Mixed, default: {} },
  brand: { type: String },
  alias: String,
  modelNumber: String,
  manufacturer: String,
  partNumber: String,
  countryOfOrigin: String,
  mrp: { type: Number, min: 0 },
  wholesalePrice: { type: Number, min: 0 },
  distributorPrice: { type: Number, min: 0 },
  preferredSupplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier' },
  supplierSku: String,
  rackBin: String,
  leadTimeDays: { type: Number, min: 0 },
  dailyUsage: { type: Number, min: 0 },
  safetyStock: { type: Number, min: 0 },
  minimumOrderQty: { type: Number, min: 0 },
  packSize: { type: Number, min: Number.MIN_VALUE },
  warrantyMonths: { type: Number, min: 0 },
  shelfLifeDays: { type: Number, min: 0 },
  netWeightKg: { type: Number, min: 0 },
  grossWeightKg: { type: Number, min: 0 },
  lengthCm: { type: Number, min: 0 },
  widthCm: { type: Number, min: 0 },
  heightCm: { type: Number, min: 0 },
  description: { type: String },
  purchasePrice: { type: Number, required: true, default: 0 },
  sellingPrice: { type: Number, required: true, default: 0 },
  gstPercentage: { type: Number, default: 18 },
  hsnCode: { type: String },
  unit: { type: String, default: 'pcs' },
  trackBatch: { type: Boolean, default: false },
  trackExpiry: { type: Boolean, default: false },
  trackSerial: { type: Boolean, default: false },
  variants: [{
    name: { type: String, required: true, trim: true },
    sku: { type: String, required: true, trim: true },
    barcode: { type: String, trim: true },
    attributes: { type: Map, of: String, default: {} },
    purchasePrice: { type: Number, default: 0 },
    sellingPrice: { type: Number, default: 0 },
    currentStock: { type: Number, default: 0 },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' }
  }],
  currentStock: { type: Number, default: 0 },
  minimumStock: { type: Number, default: 10 },
  productImage: { type: String },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  shop: { type: Boolean },
  goal: { type: Number, min: 0 },
  metaProductId: { type: String },
  metaSyncStatus: { type: String, enum: ['pending', 'synced', 'failed'], default: 'pending' },
  metaSyncError: { type: String }
}, { timestamps: true });

// Prevent index errors if sku is empty initially but we require it anyway
productSchema.index({ tenantId: 1, sku: 1 }, { unique: true });
productSchema.index({ tenantId: 1, name: 1 });

productSchema.index({ tenantId: 1, uniqueStockValues: 1 }, {
  unique: true, partialFilterExpression: { 'uniqueStockValues.0': { $exists: true } }
});

module.exports = mongoose.model('Product', productSchema);
