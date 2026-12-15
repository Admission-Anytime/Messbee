const Master = require('../models/InventoryMaster');
const Product = require('../models/Product');
const Supplier = require('../models/Supplier');
// Reference data only. Each business can override or hide codes without editing products.
// https://docs.ewaybillgst.gov.in/apidocs/master-codes-list.html
const unitCatalog = require('./stockUnits.json');
const { builtins, sections, types, normalize, check, prepare } = require('./stockFields');

async function load(tenantId) {
  const saved = await Master.findOne({ tenantId }).lean();
  if (!saved) return { version: 0, sections: { ...sections }, fields: structuredClone(builtins), masters: [] };
  // New built-ins must not reset a business's existing labels, order or visibility.
  saved.sections ??= { ...sections };
  const keys = new Set(saved.fields.map(field => field.key));
  const labels = new Set(saved.fields.filter(f => !f.archived).map(f => f.label.trim().toLowerCase()));
  for (const field of saved.fields) {
    field.section ??= builtins.find(f => f.key === field.key)?.section || 'specs';
  }
  for (const field of builtins) {
    if (keys.has(field.key)) continue;
    // A business may already have configured e.g. MRP as a custom field.
    saved.fields.push(labels.has(field.label.toLowerCase()) ? { ...field, visible: false, summary: false } : structuredClone(field));
  }
  return saved;
}

async function settings(tenantId, config) {
  const suppliers = await Supplier.find({ tenantId }).select('companyName city').sort({ companyName: 1, _id: 1 }).lean();
  return { ...config, suppliers, builtins, types, unitCatalog };
}

async function checkSupplier(tenantId, id) {
  if (id) check(await Supplier.exists({ tenantId, _id: id }), 'Choose a supplier from this business');
}

exports.prepareProduct = async (tenantId, input, existing = {}) => {
  const data = prepare(input, await load(tenantId), existing);
  if (data.preferredSupplier !== String(existing.preferredSupplier || '')) {
    await checkSupplier(tenantId, data.preferredSupplier);
  }
  return data;
};

function failure(res, err) {
  if (err.code === 11000 && err.keyPattern?.uniqueStockValues) {
    return res.status(409).json({ message: 'A unique custom field value is already in use' });
  }
  if (err.code === 11000) return res.status(409).json({ message: err.keyPattern?.sku ? 'SKU already exists' : 'Reload to get the latest settings' });
  const status = err.status || (err.name === 'ValidationError' ? 400 : 500);
  res.status(status).json({ success: false, message: status === 500 ? 'Inventory operation failed' : err.message });
}

exports.load = load;
exports.failure = failure;

exports.get = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const config = await load(tenantId);
    res.json(await settings(tenantId, config));
  } catch (err) { failure(res, err); }
};

exports.save = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    const previous = await load(tenantId);
    if (previous.version !== req.body.version) return res.status(409).json({ message: 'Settings have changed. Reload before saving.' });
    check(Array.isArray(req.body.fields) && Array.isArray(req.body.masters), 'Invalid settings');
    const data = normalize(req.body, previous);
    const supplier = data.fields.find(f => f.key === 'preferredSupplier');
    await checkSupplier(tenantId, supplier.initial);
    for (const field of previous.fields) {
      const next = data.fields.find(f => f.key === field.key);
      if (!next || (next.unique && !field.unique)) {
        const used = await Product.exists({ tenantId, ['customFields.' + field.key]: { $exists: true, $nin: ['', null, []] } });
        if (next) check(!used, 'Enable uniqueness before entering values for ' + field.label);
        check(!used, field.label + ' contains saved data. Archive it instead.');
      }
    }
    const config = await Master.findOneAndUpdate(
      { tenantId, version: previous.version },
      { $set: data, $inc: { version: 1 } },
      { upsert: !previous.version, new: true }
    ).lean();
    if (!config) return res.status(409).json({ message: 'Settings changed. Reload before saving.' });
    res.json(await settings(tenantId, config));
  } catch (err) { failure(res, err); }
};
