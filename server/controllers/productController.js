const { syncProductToMeta } = require('../services/metaCatalogService');
const { createWithOpening } = require('../services/stockMovement');
const { prepareProduct, failure } = require('./inventoryMaster');
const Product = require('../models/Product');

// Automatically generate SKU if not provided
const generateSKU = async (tenantId, name) => {
  const prefix = name.substring(0, 3).toUpperCase();
  let count = await Product.countDocuments({ tenantId }) + 1;
  let code;
  do {
    code = prefix + '-' + String(count++).padStart(4, '0');
  } while (await Product.exists({ tenantId, sku: code }));
  return code;
};

exports.generateSKU = generateSKU;

exports.getProducts = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const { search, category, status, page = 1, limit = 10 } = req.query;

    let query = { tenantId };

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { sku: { $regex: search, $options: 'i' } },
        { barcode: { $regex: search, $options: 'i' } }
      ];
    }
    
    if (category) query.category = category;
    if (status) query.status = status;

    const products = await Product.find(query)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    const total = await Product.countDocuments(query);

    res.status(200).json({
      success: true,
      data: products,
      pagination: {
        total,
        page: parseInt(page),
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getProduct = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const product = await Product.findOne({ _id: req.params.id, tenantId });

    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    res.status(200).json({ success: true, data: product });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createProduct = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const data = await prepareProduct(tenantId, req.body);
    data.tenantId = tenantId;
    data.shop = false;
    if (!data.sku) data.sku = await generateSKU(tenantId, data.name);
    if (!data.barcode) data.barcode = data.sku;
    const product = await createWithOpening(data, req.body.warehouse, req.user._id);
    res.status(201).json({ success: true, data: product });
  } catch (error) {
    failure(res, error);
  }
};

exports.updateProduct = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const filter = { _id: req.params.id, tenantId };
    const existing = await Product.findOne(filter).lean();
    if (!existing) return res.status(404).json({ message: 'Product not found' });
    const data = await prepareProduct(tenantId, req.body, existing);
    if (!data.sku) data.sku = existing.sku;
    const listed = existing.shop ?? Boolean(existing.metaProductId || existing.metaSyncStatus === 'synced');
    if (listed && existing.sku !== data.sku) {
      return res.status(400).json({ message: 'Turn off the WhatsApp listing before changing its SKU.' });
    }
    const sync = listed && ['name','description','sellingPrice','brand','productImage','status']
      .some(key => data[key] !== undefined && existing[key] !== data[key]);
    if (sync) {
      data.shop = data.status !== 'inactive';
      data.metaSyncStatus = 'pending';
      data.metaSyncError = '';
    }
    const product = await Product.findOneAndUpdate(filter, { $set: data }, { new: true, runValidators: true });
    if (!product) return res.status(404).json({ message: 'Product not found' });
    if (sync) syncProductToMeta(product, tenantId, product.shop ? 'UPDATE' : 'DELETE');
    res.json({ success: true, data: product });
  } catch (error) {
    failure(res, error);
  }
};

exports.deleteProduct = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const product = await Product.findOneAndDelete({ _id: req.params.id, tenantId });

    if (!product) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    res.status(200).json({ success: true, data: {} });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
