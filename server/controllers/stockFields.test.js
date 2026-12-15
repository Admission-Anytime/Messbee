const test = require('node:test');
const assert = require('node:assert/strict');
const { normalize, builtins, prepare } = require('./stockFields');
const Product = require('../models/Product');
const base = { masters: [], fields: builtins };
const masters = [
  { kind: 'group', id: 'group1', name: 'AC' },
  { kind: 'group', id: 'group2', name: 'Split', parent: 'group1' }
];
const capacity = { key:'cf_capacity', type:'dropdown', label:'Capacity', options:['1 Ton','2 Ton'], group:'group1', visible:true, required:true };
const config = normalize({ masters, fields:[...builtins, capacity] }, base);

test('name alone plus generated SKU is a valid product', async () => {
  const data = prepare({ name:'LG' }, normalize(base, base));
  assert.equal(data.unit, 'NOS');
  assert.equal(data.stockGroup, 'Primary');
  assert.equal(data.currentStock, 0);
  await new Product({ ...data, sku:'LG-001' }).validate();
  assert.throws(() => prepare({ name:' ' }, config), /required/);
});

test('subgroups inherit requirements and choices, unrelated groups skip them', () => {
  const row = { name:'LG', stockGroup:'group2' };
  assert.throws(() => prepare(row, config), /Capacity is required/);
  assert.throws(() => prepare({ ...row, customFields:{ cf_capacity:'3 Ton' } }, config), /Invalid value/);
  assert.equal(prepare({ ...row, customFields:{ cf_capacity:'1 Ton' } }, config).customFields.cf_capacity, '1 Ton');
  assert.deepEqual(prepare({ name:'Phone' }, config).customFields, {});
});

test('archiving preserves history and edits do not replace live stock or tenant', () => {
  const old = { _id:'1', name:'AC', stockGroup:'group1', currentStock:3, customFields:{ cf_capacity:'1 Ton' } };
  const archived = normalize({ masters, fields:[...builtins, { ...capacity, archived:true }] }, config);
  const data = prepare({ name:'Changed', currentStock:10, tenantId:'other', customFields:{ cf_capacity:'2 Ton' } }, archived, old);
  assert.deepEqual(data.customFields, old.customFields);
  assert.equal(data.currentStock, undefined);
  assert.equal(data.tenantId, undefined);
});

test('rejects cyclic groups and removal of built-ins', () => {
  assert.throws(() => normalize({ fields:builtins, masters:[{ ...masters[0], parent:'group2' }, masters[1]] },base), /hierarchy/);
  assert.throws(() => normalize({ masters:[], fields:builtins.slice(1) },base), /hidden only/);
});

test('custom defaults and numeric validation', () => {
  const field = { ...capacity, group:'', type:'percentage', initial:25 };
  const settings = normalize({ masters:[], fields:[...builtins, field] }, base);
  assert.equal(prepare({ name:'Test' }, settings).customFields.cf_capacity, 25);
  assert.throws(() => prepare({ name:'Test', customFields:{ cf_capacity:105 } }, settings), /Invalid value/);
});

test('unique custom values are normalized, hidden field edits ignored', () => {
  const fields = [...builtins, { ...capacity, group:'', unique:true }];
  const settings = normalize({ masters:[], fields }, base);
  const row = prepare({ name:'Test', customFields:{ cf_capacity:'1 Ton' } }, settings);
  assert.deepEqual(row.uniqueStockValues, ['cf_capacity:1 ton']);
  settings.fields.at(-1).visible = false;
  const updated = prepare({ customFields:{ cf_capacity:'2 Ton' } }, settings, { ...row, _id:'id' });
  assert.equal(updated.customFields.cf_capacity, '1 Ton');
});

test('optional amounts stay empty, preserve zero and reject invalid pack, warranty and price values', () => {
  const row = prepare({ name:'Fan', mrp:'', packSize:'', wholesalePrice:0, leadTimeDays:'3', warrantyMonths:'24' }, base);
  assert.equal(row.mrp, null);
  assert.equal(row.packSize, null);
  assert.equal(row.wholesalePrice, 0);
  assert.equal(row.leadTimeDays, 3);
  assert.equal(row.warrantyMonths, 24);
  for (const invalid of [{packSize:0}, {leadTimeDays:1.5}, {dailyUsage:-1}, {warrantyMonths:'abc'},
    {mrp:-5}, {safetyStock:-1}, {minimumOrderQty:false}, {preferredSupplier:'unrecognized'}]) {
    assert.throws(() => prepare({ name:'AC', ...invalid }, base), /Invalid value/);
  }
});

test('sections can be named and reordered, custom choices are specific to a business and group', () => {
  const { sections } = require('./stockFields');
  const layout = { section_custom1:'Appliance details', ...sections, stock:'Store inventory' };
  const fields = [...builtins, { ...capacity, section:'section_custom1', options:['Small','Large'] }];
  const cfg = normalize({ masters, sections:layout, fields }, base);
  assert.deepEqual(cfg.sections, layout);
  assert.deepEqual(cfg.fields.at(-1).options, ['Small','Large']);
  assert.equal(cfg.fields.at(-1).section, 'section_custom1');
  assert.throws(() => normalize({ masters, fields }, base), /Unknown field section/);
  assert.throws(() => normalize({ masters, fields, sections:{ ...layout, stock:'appliance details' } }, base), /different/);
  assert.throws(() => normalize({ masters, fields, sections:{ ...layout, bad:'Invalid' } }, base), /section ID/);
});

test('unit settings preserve business labels, respect defaults and keep disabled units on existing items', () => {
  const masters = [
    { id:'custom1', kind:'unit', name:'Tray', label:'  Small tray  ', family:'Packing' },
    { id:'hidden1', kind:'unit', name:'NOS', disabled:true }
  ];
  assert.throws(() => normalize({ masters, fields:builtins }, base), /another default/);
  const fields = builtins.map(f => f.key === 'unit' ? { ...f, initial:'Tray' } : f);
  const settings = normalize({ masters, fields }, base);
  assert.equal(settings.masters[0].label, 'Small tray');
  assert.equal(settings.masters[0].family, 'Packing');
  assert.equal(prepare({ name:'Product', unit:'' }, settings).unit, 'Tray');
  assert.equal(prepare({ name:'Product' }, settings).unit, 'Tray');
  assert.throws(() => prepare({ name:'Product', unit:' nos ' }, settings), /disabled/);
  assert.equal(prepare({ name:'New name' }, settings, { _id:'1', unit:'NOS' }).unit, 'NOS');
  assert.throws(() => normalize({ fields, masters:[...masters, { id:'repeat1',kind:'unit',name:'TRAY' }] }, base), /already exists/);
});
