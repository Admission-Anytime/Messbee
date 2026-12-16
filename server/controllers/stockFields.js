const sections = {
  identity: 'Product details', specs: 'Specifications', pricing: 'Pricing & tax',
  stock: 'Stock & replenishment', purchase: 'Supplier & ordering',
  shipping: 'Packaging & shipping', tracking: 'Tracking & warranty', catalog: 'Catalog details'
};

const definitions = {
  identity: [
    ['name', 'Product name'], ['stockGroup', 'Stock group', 'group', 'Primary'],
    ['brand', 'Brand / Company', 'brand'], ['category', 'Category', 'category'],
    ['modelNumber', 'Model number'], ['sku', 'SKU'], ['barcode', 'Barcode'], ['unit', 'Unit', 'unit', 'NOS'],
    ['alias', 'Alias'], ['manufacturer', 'Manufacturer'], ['partNumber', 'Manufacturer part no. (MPN)'],
    ['countryOfOrigin', 'Country of origin']
  ],
  pricing: [
    ['purchasePrice', 'Purchase price', 'currency', 0], ['sellingPrice', 'Selling price', 'currency', 0],
    ['mrp', 'MRP', 'currency'], ['wholesalePrice', 'Wholesale price', 'currency'],
    ['gstPercentage', 'GST %', 'percentage', 18], ['hsnCode', 'HSN code']
  ],
  stock: [
    ['currentStock', 'Opening quantity', 'decimal', 0], ['minimumStock', 'Minimum stock', 'decimal', 0],
    ['goal', 'Target stock', 'decimal', 0], ['rackBin', 'Rack / bin'],
    ['safetyStock', 'Safety stock', 'decimal'], ['dailyUsage', 'Average daily usage', 'decimal'],
    ['leadTimeDays', 'Lead time (days)', 'number']
  ],
  purchase: [
    ['preferredSupplier', 'Preferred supplier', 'supplier'], ['supplierSku', 'Supplier item code'],
    ['minimumOrderQty', 'Minimum order qty', 'decimal'], ['packSize', 'Order multiple (units)', 'decimal']
  ],
  shipping: [
    ['netWeightKg', 'Net weight (kg)', 'decimal'], ['grossWeightKg', 'Packed weight (kg)', 'decimal'],
    ['lengthCm', 'Length (cm)', 'decimal'], ['widthCm', 'Width (cm)', 'decimal'], ['heightCm', 'Height (cm)', 'decimal']
  ],
  tracking: [
    ['warrantyMonths', 'Warranty (months)', 'number'], ['shelfLifeDays', 'Shelf life (days)', 'number'],
    ['trackBatch', 'Track batches', 'checkbox'], ['trackExpiry', 'Track expiry', 'checkbox'],
    ['trackSerial', 'Track serial numbers', 'checkbox']
  ],
  catalog: [
    ['description', 'Description'], ['productImage', 'Product image URL', 'url'],
    ['status', 'Status', 'dropdown', 'active'], ['variants', 'Product variants', 'variants']
  ]
};
const builtins = Object.entries(definitions).flatMap(([section, fields]) =>
  fields.map(([key, label, type = 'text', initial = '']) => ({
    key, label, type, section, initial: type === 'checkbox' ? false : initial, visible: true, required: key === 'name',
    advanced: ['modelNumber','alias','manufacturer','partNumber','countryOfOrigin','goal','safetyStock','dailyUsage','shelfLifeDays'].includes(key) || section === 'shipping',
    searchable: ['modelNumber','partNumber','alias','manufacturer','supplierSku','rackBin','preferredSupplier'].includes(key),
    summary: ['sku','unit','currentStock','category','purchasePrice','sellingPrice','status'].includes(key),
    options: key === 'status' ? ['active', 'inactive'] : []
  }))
);

const types = ['text','number','decimal','currency','percentage','date','dropdown','multi','yes/no','url','brand','unit','category','formula'];
const blank = value => value == null || String(value).trim() === '';
function check(condition, message) {
  if (!condition) throw Object.assign(new Error(message), { status: 400 });
}

function validate(field, value) {
  if (blank(value)) return;
  const { type, options, label } = field;
  const bad = 'Invalid value for ' + label;
  if (type === 'multi') {
    check(Array.isArray(value) && value.every(v => options.includes(v)), bad);
    return;
  }
  check(['string','number','boolean'].includes(typeof value), bad);
  if (['number','decimal','currency','percentage'].includes(type)) {
    check(typeof value !== 'boolean' && Number.isFinite(Number(value)), bad);
    if (!field.key.startsWith('cf_')) check(+value >= 0, bad);
    if (type === 'number') check(Number.isInteger(Number(value)), bad);
    if (type === 'percentage') check(+value >= 0 && +value <= 100, bad);
  }
  if (field.key === 'packSize') check(+value > 0, bad);
  if (type === 'supplier') check(typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value), bad);
  if (type === 'dropdown') check(options.includes(value), bad);
  if (type === 'yes/no') check(['Yes','No'].includes(value), bad);
  if (type === 'url') check(/^https?:\/\/\S+$/i.test(value), bad);
  if (type === 'date') check(/^\d{4}-\d{2}-\d{2}$/.test(value) && !isNaN(Date.parse(value))
    && new Date(value).toISOString().startsWith(value), bad);
}

function normalize(body, previous) {
  const layout = body.sections ?? previous.sections ?? sections;
  check(layout && typeof layout === 'object' && !Array.isArray(layout), 'Invalid sections');
  const namesById = {};
  const seenLabels = new Set();
  for (const [id, name] of Object.entries(layout)) {
    check(Object.hasOwn(sections, id) || /^section_[a-z0-9-]{6,64}$/i.test(id), 'Invalid section ID');
    check(typeof name === 'string' && name.trim(), 'Enter a section name');
    const label = name.trim().toLowerCase();
    check(!seenLabels.has(label), 'Section names must be different');
    seenLabels.add(label);
    namesById[id] = name.trim();
  }
  check(Object.keys(sections).every(id => Object.hasOwn(namesById, id)), 'Missing default section');
  const ids = new Set();
  const masters = body.masters.map(({ id, kind, name, parent = '', disabled, label = '', family = '' }) => {
    check(/^[a-z0-9-]{6,64}$/i.test(id) && !ids.has(id) && ['group','brand','unit'].includes(kind), 'Invalid master');
    ids.add(id);
    check(typeof name === 'string' && name.trim(), 'Enter a master name');
    const master = { id, kind, name: name.trim(), parent: kind === 'group' ? parent : '', disabled: !!disabled };
    if (kind === 'unit') {
      check(typeof label === 'string' && typeof family === 'string', 'Invalid unit details');
      if (label.trim()) master.label = label.trim();
      if (family.trim()) master.family = family.trim();
    }
    return master;
  });
  const names = new Set(['group:primary']);
  for (const item of masters) {
    const name = item.kind + ':' + item.name.toLowerCase();
    check(!names.has(name), 'Master already exists');
    names.add(name);
    const seen = new Set([item.id]);
    let parent = item.parent;
    while (parent) {
      const node = masters.find(m => m.id === parent && m.kind === 'group');
      check(node && !seen.has(parent), 'Invalid group hierarchy');
      seen.add(parent);
      parent = node.parent;
    }
  }
  for (const old of previous.masters) {
    check(masters.some(m => m.id === old.id && m.kind === old.kind), 'Disable existing masters instead');
  }
  const keys = new Set();
  const fields = body.fields.map(input => {
    const { key, type, group = '', initial = '', options = [] } = input;
    const base = builtins.find(f => f.key === key);
    const old = previous.fields.find(f => f.key === key);
    check(!keys.has(key) && (base || (/^cf_[a-z0-9-]{6,64}$/i.test(key) && types.includes(type))), 'Invalid field');
    keys.add(key);
    check(!old || old.type === type, 'Create a new field to change its type');
    check(typeof input.label === 'string' && input.label.trim(), 'Field label is required');
    check(!group || masters.some(m => m.kind === 'group' && m.id === group), 'Unknown field group');
    check(Array.isArray(options) && options.every(v => typeof v === 'string' && v.trim()), 'Invalid choices');
    const section = input.section ?? base?.section ?? 'specs';
    check(typeof section === 'string' && Object.hasOwn(namesById, section), 'Unknown field section');
    const field = {
      section,
      key, label: input.label.trim(), type: base?.type || type, initial,
      options: base?.options || [...new Set(options)], group: base ? '' : group,
      visible: key === 'name' || !!input.visible, summary: !!input.summary,
      advanced: key !== 'name' && !!input.advanced, archived: !base && !!input.archived,
      searchable: !!input.searchable, formula: input.formula,
      invoice: !base && !!input.invoice,
      unique: !base && !['multi','formula'].includes(type) && !!input.unique
    };
    field.required = key === 'name' || (field.visible && !!input.required && !['checkbox','variants','formula'].includes(field.type));
    if (['dropdown','multi'].includes(field.type)) check(field.options.length, 'Add choices for ' + field.label);
    if (field.type === 'formula') check(['profit','margin','value'].includes(field.formula), 'Select a formula');
    if (field.type === 'group') check(initial === 'Primary' || masters.some(m => m.kind === 'group' && m.id === initial), 'Invalid default group');
    if (field.type === 'unit') {
      check(typeof initial === 'string', 'Invalid default unit');
      field.initial = initial.trim();
      const code = field.initial || (key === 'unit' ? base.initial : '');
      check(field.archived || !disabledUnit(masters, code), 'Enable the unit or choose another default for ' + field.label);
    }
    validate(field, initial);
    return field;
  });
  check(builtins.every(f => keys.has(f.key)), 'Built-in fields can be hidden only');
  return { masters, fields, sections: namesById };
}

function disabledUnit(masters, code) {
  return code && masters.some(m => m.kind === 'unit' && m.disabled && m.name.toLowerCase() === code.toLowerCase());
}

function prepare(body, config, existing = {}) {
  const data = {};
  const custom = { ...existing.customFields };
  const groupField = config.fields.find(f => f.key === 'stockGroup');
  const group = (groupField.visible ? body.stockGroup : null) ?? existing.stockGroup ?? groupField.initial;
  const groups = new Set();
  let parent = group;
  while (parent && parent !== 'Primary') {
    const node = config.masters.find(m => m.kind === 'group' && m.id === parent);
    check(node && !groups.has(parent), 'Unknown stock group');
    groups.add(parent);
    parent = node.parent;
  }
  for (const f of config.fields) {
    if (f.archived || (f.group && !groups.has(f.group)) || f.type === 'formula') continue;
    const isCustom = f.key.startsWith('cf_');
    if (!f.visible && existing._id) continue;
    const old = isCustom ? custom[f.key] : existing[f.key];
    let value = !f.visible ? f.initial : (isCustom ? body.customFields?.[f.key] : body[f.key]) ?? old;
    if (value === undefined && !blank(f.initial)) value = f.initial;
    if (f.type === 'supplier' && value === old && old) value = String(old);
    if (typeof value === 'string') value = value.trim();
    if (f.required) check(!blank(value), f.label + ' is required');
    if (value === undefined || (existing._id && f.key === 'currentStock')) continue;
    if (f.type === 'variants' && !Array.isArray(value)) continue;
    if (f.type !== 'variants') validate(f, value);
    if (f.key === 'name') check(typeof value === 'string', 'Enter a product name');
    if (f.type === 'unit') {
      if (value == null) value = '';
      check(typeof value === 'string', 'Invalid unit');
      if (f.key === 'unit' && !value) value = f.initial || builtins.find(b => b.key === 'unit').initial;
      // A discontinued unit can remain on an existing record.
      check(value === old || !disabledUnit(config.masters, value), 'This unit is disabled. Choose an enabled unit.');
    }
    if (isCustom) custom[f.key] = value;
    else if (f.type === 'checkbox') data[f.key] = value === true;
    else if (f.type === 'supplier') data[f.key] = value || null;
    else if (['number','currency','percentage','decimal'].includes(f.type)) {
      data[f.key] = blank(value) && blank(builtins.find(b => b.key === f.key)?.initial) ? null : Number(value);
    } else data[f.key] = value;
  }
  if (Array.isArray(body.customFields?._extra)) {
    custom._extra = body.customFields._extra
      .filter(item => item && typeof item === 'object' && !blank(item.label))
      .map(item => ({
        label: String(item.label).trim(),
        value: blank(item.value) ? '' : String(item.value).trim(),
      }));
  }
  data.uniqueStockValues = config.fields.filter(f => f.unique && !blank(custom[f.key]))
    .map(f => f.key + ':' + String(custom[f.key]).trim().toLowerCase());
  data.customFields = custom;
  return data;
}

module.exports = { sections, builtins, types, normalize, prepare, check };
