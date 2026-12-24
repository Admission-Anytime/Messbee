const { createWithOpening } = require('../services/stockMovement');
const { generateSKU } = require('./productController');
const { prepareProduct, failure } = require('./inventoryMaster');
const Product = require('../models/Product');
const Payment = require('../models/Payment');
const { syncProductToMeta } = require('../services/metaCatalogService');

// --- PRODUCT CONTROLLERS ---

// @desc    Get all products
// @route   GET /api/commerce/products
// @access  Private
exports.getProducts = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const products = await Product.find({
      $or: [
        { user: req.user.id },
        { tenantId: tenantId }
      ]
    }).sort('-createdAt');
    res.status(200).json({
      success: true,
      count: products.length,
      data: products
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create product
// @route   POST /api/commerce/products
// @access  Private
exports.createProduct = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const input = { ...req.body };
    input.sellingPrice ??= input.price;
    input.currentStock ??= input.stock;
    input.productImage ??= input.img;
    const data = await prepareProduct(tenantId, input);
    if (!data.sku) data.sku = await generateSKU(tenantId, data.name);
    if (!data.barcode) data.barcode = data.sku;
    const product = await createWithOpening({
      ...data, tenantId, user: req.user._id, shop: input.shop
    }, input.warehouse, req.user._id);
    if (product.shop !== false) syncProductToMeta(product, tenantId, 'CREATE');

    res.status(201).json({
      success: true,
      data: product
    });
  } catch (error) {
    failure(res, error);
  }
};

// @desc    Update product
// @route   PUT /api/commerce/products/:id
// @access  Private
exports.updateProduct = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const filter = { _id: req.params.id, tenantId };
    const existing = await Product.findOne(filter);
    if (!existing) return res.status(404).json({ success: false, message: 'Product not found' });

    // Catalog edits must never post stock or revalue inventory, even from older clients.
    const patch = {};
    const body = req.body;
    const allowedFields = [
      'name', 'description', 'sku', 'category', 'stockGroup', 'alias', 'modelNumber',
      'manufacturer', 'partNumber', 'countryOfOrigin', 'brand', 'unit',
      'sellingPrice', 'purchasePrice', 'wholesalePrice', 'distributorPrice', 'mrp',
      'gstPercentage', 'hsnCode', 'barcode', 'productImage',
      'minimumStock', 'safetyStock', 'dailyUsage', 'leadTimeDays', 'rackBin',
      'preferredSupplier', 'supplierSku', 'minimumOrderQty', 'packSize',
      'warrantyMonths', 'shelfLifeDays', 'netWeightKg', 'grossWeightKg',
      'lengthCm', 'widthCm', 'heightCm',
      'trackBatch', 'trackExpiry', 'trackSerial',
      'shop', 'goal', 'status',
    ];
    for (const key of allowedFields) {
      if (body[key] !== undefined && body[key] !== '') patch[key] = body[key];
    }
    if (body.description === '') patch.description = '';
    if (body.barcode === '') patch.barcode = '';
    if (body.hsnCode === '') patch.hsnCode = '';
    if (body.rackBin === '') patch.rackBin = '';
    if (body.isActive !== undefined && patch.status === undefined) {
      patch.status = body.isActive ? 'active' : 'inactive';
    }
    if (body.img !== undefined) patch.productImage ??= body.img;
    if (body.price !== undefined && body.shop === undefined) patch.sellingPrice ??= body.price;
    if (patch.sellingPrice !== undefined && (!Number.isFinite(Number(patch.sellingPrice)) || Number(patch.sellingPrice) < 0)) {
      return res.status(400).json({ message: 'Invalid selling price' });
    }
    if (patch.shop === true && existing.status === 'inactive') {
      return res.status(400).json({ message: 'Activate this item in Inventory Master before listing it.' });
    }
    if (patch.shop !== undefined) {
      patch.metaSyncStatus = 'pending';
      patch.metaSyncError = '';
    }
    const product = await Product.findOneAndUpdate(filter, { $set: patch }, { new: true, runValidators: true });
    if (!product) return res.status(404).json({ message: 'Product not found' });
    if (product.shop !== false) {
      syncProductToMeta(product, tenantId, (existing.shop === false || (!existing.shop && !existing.metaProductId && existing.metaSyncStatus !== 'synced')) ? 'CREATE' : 'UPDATE');
    } else if (existing.shop !== false || existing.metaSyncStatus === 'failed') {
      syncProductToMeta(product, tenantId, 'DELETE');
    }

    res.status(200).json({ success: true, data: product });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete product
// @route   DELETE /api/commerce/products/:id
// @access  Private
exports.deleteProduct = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });

    const isOwner = product.user && product.user.toString() === req.user.id;
    const isSameTenant = (product.tenantId && req.user.tenantId && product.tenantId.toString() === req.user.tenantId.toString()) ||
                         (product.tenantId && product.tenantId.toString() === req.user._id.toString());
    if (!isOwner && !isSameTenant) return res.status(401).json({ success: false, message: 'Not authorized' });

    // Async background sync to Meta (before deleting locally, though we just pass the object)
    syncProductToMeta(product, product.tenantId, 'DELETE');
    
    await product.deleteOne();
    res.status(200).json({ success: true, data: {} });
  } catch (error) {
    next(error);
  }
};

// --- PAYMENT CONTROLLERS ---

// @desc    Get all payments
// @route   GET /api/commerce/payments
// @access  Private
exports.getPayments = async (req, res, next) => {
  try {
    const payments = await Payment.find({ user: req.user.id }).sort('-createdAt');
    res.status(200).json({
      success: true,
      count: payments.length,
      data: payments
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create payment (usually via webhook or internal)
// @route   POST /api/commerce/payments
// @access  Private
exports.createPayment = async (req, res, next) => {
  try {
    req.body.user = req.user.id;
    const payment = await Payment.create(req.body);
    res.status(201).json({
      success: true,
      data: payment
    });
  } catch (error) {
    next(error);
  }
};
