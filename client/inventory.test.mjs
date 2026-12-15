import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server.js';
import { commerceLinks, commercePath, matchesMenuLink } from './src/components/mainsidebar/commerceMenu.mjs';
import { inventoryCsv } from './src/pages/inventory_billing/stockExport.mjs';

const require = createRequire(import.meta.url);
const { builtins, sections, types } = require('../server/controllers/stockFields');
const calls = [];
const samples = [
  { _id: '1', name: 'LG AC', sku: 'LG01', stockGroup: 'Primary', category: 'abc', shop: true,
    currentStock: 2, minimumStock: 3, unit: 'NOS', sellingPrice: 35000, purchasePrice: 30000 },
  { _id: '2', name: 'Old name', category: 'AC', shop: false, metaSyncStatus: 'synced' }
];
const categories = [{ _id: 'abc', name: 'AC' }];
const http = { get: async (path, { params }) => {
  calls.push([path, params]);
  const category = path === '/categories';
  return { data: { data: category ? categories : [samples[params.page - 1]], pagination: { pages: category ? 1 : 2 } } };
} };

// Exercise production components and data loaders, substituting only the browser HTTP client.
const bundle = buildSync({
  stdin: {
    contents: `export * from './services/inventoryApi';
      export * from './pages/inventory_billing/StockFields';
      export * from './pages/inventory_billing/UnitPicker';
      export { fileError, uploadProductPhoto } from './pages/inventory_billing/ProductPhoto';
      export { default as Menu } from './components/mainsidebar/CommerceLinks';
      export { default as Summary } from './pages/inventory_billing/StockSummary';
      export { default as Master } from './pages/inventory_billing/ProductManagement';
      export { default as Legacy } from './pages/commerce/Inventory';
      export { default as Catalog } from './pages/commerce/ProductList';`,
    resolveDir: fileURLToPath(new URL('./src/', import.meta.url))
  },
  external: ['*/context/axios'], jsx: 'automatic', packages: 'external', platform: 'node',
  define: { 'import.meta.env': '{}' }, format: 'cjs', bundle: true, write: false
});
const mod = { exports: {} };
new Function('require', 'module', bundle.outputFiles[0].text)(
  key => key.endsWith('/context/axios') ? http : require(key), mod
);
const { Menu, Master, Legacy, Summary, Catalog, loadCatalogProducts, categoryId } = mod.exports;
const render = (component, props = {}) => renderToStaticMarkup(
  React.createElement(StaticRouter, { location: '/admin/inventory/products' }, React.createElement(component, props))
);

test('six commerce sections retain all distinct routes, aliases and search terms', () => {
  assert.equal(new Set(commerceLinks.map(l => l.group)).size, 6);
  assert.equal(new Set(commerceLinks.map(l => l.path)).size, 22);
  const app = readFileSync(new URL('./src/App.jsx', import.meta.url), 'utf8');
  for (const item of commerceLinks) {
    assert.ok(app.includes(item.path) || (item.path.startsWith('/admin/billing/reports/') && app.includes('/admin/billing/reports/:tab?')));
  }
  const active = commercePath('/admin/commerce/inventory');
  assert.equal(active, '/admin/inventory/products');
  assert.equal(commerceLinks.find(l => matchesMenuLink(l, 'commerce inventory')).path, active);
  assert.equal(commerceLinks.find(l => matchesMenuLink(l, 'stock logs')).path, '/admin/inventory/logs');
  const menu = render(Menu, { links: commerceLinks, isActive: path => path === active });
  assert.match(menu, /Inventory Master/);
  assert.match(menu, /aria-current="page"/);
  assert.doesNotMatch(menu, /Commerce Inventory/);
});

test('legacy link and catalog use one master with separate listing controls', () => {
  assert.equal(Legacy, Master);
  assert.equal(Catalog().type, Master);
  const props = { config: { fields: builtins, masters: [] }, categories, products: [samples[0]] };
  const master = render(Summary, props);
  assert.match(master, /Export CSV/);
  assert.match(master, /60,000/);
  const catalog = render(Catalog().props.catalogView, props);
  assert.match(catalog, /WhatsApp listing for LG AC/);
  assert.match(catalog, /Meta settings/);
  assert.doesNotMatch(catalog, /Value at cost|Delete|60,000/);
});

test('product loader reads every page, resolves category names and excludes disabled listings', async () => {
  const rows = await loadCatalogProducts();
  assert.deepEqual(calls.filter(([path]) => path === '/products').map(([,p]) => p.page), [1,2]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].category, 'AC');
  assert.equal(categoryId(categories, 'ac'), 'abc');
  assert.equal(categoryId(categories, 'Unknown'), 'Unknown');
});

test('CSV quotes commas, line breaks, double quotes and spreadsheet formulas', () => {
  const csv = inventoryCsv(['AC, "A"\nUnit', '=1+1'], [{ label: 'Name', value: text => text }]);
  assert.ok(csv.includes('"AC, ""A""\nUnit"'));
  assert.ok(csv.includes("'=1+1"));
});

test('media keeps stock defaults, maps prices and uses the filename when only a link is provided', async () => {
  const { buildProductPayloadFromMedia } = await import('./src/pages/inventory_billing/mediaItem.mjs');
  const document = { name: 'LG AC.pdf', type: 'PDF', url: 'https://example.org/AC.pdf' };
  const row = buildProductPayloadFromMedia(document, [
    { label: 'Product Link', value: 'https://example.org' },
    { label: 'Purchase rate', value: '30,000' },
    { label: 'Offer price', value: '35000' }
  ]);
  assert.equal(row.name, 'LG AC');
  assert.equal(row.purchasePrice, 30000);
  assert.doesNotMatch(row.description, /purchase|30,000/i);
  assert.equal(row.sellingPrice, 35000);
  for (const field of ['sku','category','currentStock','productImage']) assert.equal(row[field], undefined);
  assert.deepEqual(buildProductPayloadFromMedia(document), { name: 'LG AC' });
  assert.match(render(Master, { initialItem: row }), /Preparing product/);
});

test('one product form shows business-specific fields, supplier names, computed values and group choices', () => {
  const { StockFields, Customize, defaults, display } = mod.exports;
  const config = {
    sections:{ ...sections, section_custom1:'Technical details' }, types, builtins,
    masters:[{ id:'group1', kind:'group', name:'Air conditioners' }],
    suppliers:[{ _id:'vendor', companyName:'XYZ Supplies' }],
    fields:[...builtins.filter(f => f.key !== 'wholesalePrice'),
      { key:'cf_custom1', group:'group1', section:'section_custom1', label:'Energy grade', type:'dropdown',
        visible:true, options:['Grade B','Grade A'] }]
  };
  const props = { config, categories, products:[] };
  const row = { ...defaults(config,'group1'), ...samples[0], stockGroup:'group1', preferredSupplier:'vendor',
    goal:13, packSize:4, leadTimeDays:4, safetyStock:2, dailyUsage:2 };
  const html = render(StockFields, { ...props, row });
  for (const text of ['Technical details','Energy grade','Grade B','XYZ Supplies','60,000','14.3% margin',
    'Set minimum stock to 10 NOS', 'Suggested order · 12 NOS', 'MRP', 'Warranty (months)', 'Length (cm)']) {
    assert.ok(html.includes(text), text);
  }
  assert.ok(!html.includes('Wholesale price'));
  assert.equal(display(config, categories, builtins.find(f => f.type === 'supplier'), row), 'XYZ Supplies');
  const simple = render(StockFields, { ...props, row:defaults(config) });
  assert.doesNotMatch(simple, /Energy grade|Technical details|Grade B/);
  assert.match(render(Customize, props), /Filter fields by section/);
  const summary = render(Summary, { ...props, products:[row] });
  assert.match(summary, /Gap to target at selling price ₹3,85,000/);
});

test('restock respects thresholds, decimal multiples, zero tax, supplier rules and unspecified quantities', async () => {
  const { suggestedMinimum, reorderQuantity, commonSupplier, reorderLine } = await import('./src/pages/inventory_billing/replenishment.mjs');
  const item = { ...samples[0], preferredSupplier:'v1', gstPercentage:0, minimumOrderQty:5, packSize:4, goal:6 };
  assert.equal(suggestedMinimum(item), null);
  assert.equal(suggestedMinimum({ dailyUsage:'2.5', safetyStock:2, leadTimeDays:4 }),12);
  assert.equal(reorderQuantity(item), 8);
  assert.equal(reorderLine(item).total, 240000);
  assert.equal(reorderQuantity({ ...item, currentStock:4 }), 0);
  assert.equal(reorderQuantity({ ...item, goal:16 }), 16);
  assert.equal(reorderQuantity({ minimumStock:0.4, currentStock:0.1, packSize:0.1 }), 0.3);
  assert.equal(reorderLine({ minimumStock:0, currentStock:0 }).quantity, '');
  const vendors = [{ _id:'v1' }];
  assert.equal(commonSupplier([item,item],vendors), 'v1');
  assert.equal(commonSupplier([item,{ ...item, preferredSupplier:'v2' }],vendors), '');
  assert.equal(commonSupplier([item],[]), '');
});

test('changing business defaults updates an open new form and protects typed edits and existing records', () => {
  const { refreshDefaults, defaults } = mod.exports;
  const original = { fields:builtins, masters:[] };
  const changed = { ...original, fields:builtins.map(f => f.key === 'unit' ? { ...f, initial:'box' } : f) };
  const row = defaults(original);
  assert.equal(refreshDefaults(row, original, changed, false).unit, 'box');
  assert.equal(refreshDefaults({ ...row, unit:'metre' }, original, changed, false).unit, 'metre');
  assert.equal(refreshDefaults(row, original, changed, true).unit, row.unit);
});

test('product photo and MRP controls follow field settings and allow edits without a photo', () => {
  const { StockFields } = mod.exports;
  const config = { fields:builtins, sections, masters:[] };
  const props = { config, categories, row:{ ...samples[0], mrp:'30000', productImage:'https://example.org/p.png' }, setPhotoFile(){} };
  const html = render(StockFields, props);
  assert.ok(html.indexOf('Change photo') < html.indexOf('Pricing &amp; tax'));
  assert.match(html, /alt="Product preview"/);
  assert.match(html, /Remove product image/);
  assert.match(html, /Selling price is ₹5,000 above MRP/);
  assert.match(html, /Match MRP/);
  const fresh = render(StockFields, { ...props, row:{ ...samples[0], mrp:'40000' } });
  assert.match(fresh, /Upload photo/);
  assert.doesNotMatch(fresh, /Match MRP|Remove product image/);
  const hidden = { ...config, fields:builtins.map(f => ['mrp','productImage'].includes(f.key) ? { ...f, visible:false } : f) };
  assert.doesNotMatch(render(StockFields, { ...props, config:hidden }), /Choose product photo|Change photo|Match MRP|Product image URL/);
});

test('product photos reject empty, unsupported and oversized files', () => {
  const { fileError } = mod.exports;
  const max = 5 * 1024 * 1024;
  for (const type of ['image/jpeg','image/png','image/webp']) assert.equal(fileError({type, size:max}), '');
  assert.match(fileError({type:'image/png', size:max + 1}), /5 MB/);
  assert.ok(fileError({type:'image/png', size:0}));
  assert.ok(fileError({type:'application/pdf', size:500}));
});

test('uploads only decodable images and keeps the original public link', async t => {
  const { uploadProductPhoto } = mod.exports;
  const file = new File(['sample'], 'item.png', { type:'image/png' });
  const url = 'https://images.example.org/item.png';
  const original = { Image:globalThis.Image, window:globalThis.window };
  t.after(() => {
    delete http.post;
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
  let valid = false;
  let uploads = 0;
  globalThis.Image = class { async decode() { if (!valid) throw new Error('Corrupt'); } };
  globalThis.window = { location:{ origin:'http://localhost' } };
  http.post = async (path, body) => {
    uploads++;
    assert.equal(path, '/media');
    assert.equal(body.get('file').name, file.name);
    return { data:{ data:{ url } } };
  };
  await assert.rejects(uploadProductPhoto(file), /cannot be opened/);
  assert.equal(uploads, 0);
  valid = true;
  assert.equal(await uploadProductPhoto(file), url);
  assert.equal(uploads, 1);
});

test('unit search works with an existing selection, short forms, names and families', () => {
  const { unitChoices, findUnits, StockFields, defaults } = mod.exports;
  const config = { fields:builtins, sections, masters:[], unitCatalog:require('../server/controllers/stockUnits.json') };
  const units = unitChoices(config);
  assert.equal(units.length, 45);
  assert.equal(findUnits(units, '', 'NOS').length, 45);
  for (const [text, code] of [['KG','KGS'], ['gram','GMS'], ['litre','LTR'], ['ml','MLT'], ['sq ft','SQF'], ['pieces','PCS']]) {
    assert.equal(findUnits(units, text, 'NOS')[0]?.name, code);
  }
  assert.ok(findUnits(units,'Packaging').some(u => u.name === 'BOX'));
  const html = render(StockFields, { config, categories, row:defaults(config), quick:()=>{} });
  assert.match(html, /role="combobox"/);
  assert.match(html, /aria-label="Add unit"/);
  assert.doesNotMatch(html, /choices-unit/);
});

test('business units override reference names, merge old spellings and stay hidden when disabled', () => {
  const { unitChoices, findUnits } = mod.exports;
  const config = { unitCatalog:require('../server/controllers/stockUnits.json'), masters:[
    { kind:'unit', name:'pcs', disabled:true }, { kind:'unit', name:'KGS', label:'Kilo weight' },
    { kind:'unit', name:'Kit', label:'Assembly kit', family:'Equipment' }
  ] };
  const units = unitChoices(config, [{unit:'PCS'}, {unit:'kit'}, {unit:'KIT'}, {unit:'crate'}]);
  assert.equal(units.filter(u=>u.name.toLowerCase()==='pcs').length, 1);
  assert.equal(findUnits(units,'pcs').length, 0);
  assert.equal(findUnits(units,'kg')[0].label,'Kilo weight');
  assert.equal(findUnits(units,'')[0].name,'Kit');
  assert.equal(findUnits(units,'Equipment')[0].uses,2);
  assert.equal(findUnits(units,'crate')[0].name,'crate');
});
