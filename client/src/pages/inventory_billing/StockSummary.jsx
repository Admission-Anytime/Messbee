import { toast } from 'react-toastify';
import { getBackendFileUrl } from '../../utils/urlHelper';
import { categoryId, isListed } from '../../services/inventoryApi';
import { downloadCsv } from './stockExport.mjs';
import React, { useState } from 'react';
import { action, ancestry, display, input } from './StockFields';

const money = n => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
function totals(rows, listing) {
  const units = new Map();
  let amount = 0;
  for (const row of rows) {
    const unit = row.unit || 'NOS';
    units.set(unit, (units.get(unit) || 0) + (row.currentStock || 0));
    amount += (row.currentStock || 0) * (row.purchasePrice || 0);
  }
  return [...units].map(([unit,n]) => Number(n.toFixed(4)) + ' ' + unit).concat(listing ? [] : [money(amount)]).join(' · ');
}

export default function StockSummary({ config, categories, products, edit, remove, listing }) {
  const [search, setSearch] = useState('');
  const [stock, setStock] = useState('');
  const [group, setGroup] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const fields = config.fields.filter(f => !f.archived);
  const show = key => fields.some(f => f.key === key && f.summary);
  const columns = listing ? fields.filter(f => ['category', 'sellingPrice'].includes(f.key)) : fields.filter(f => f.summary && !['name','sku','unit','currentStock'].includes(f.key));
  const groups = fields.filter(f => ['stockGroup','brand','category','unit','status','manufacturer','preferredSupplier','rackBin','countryOfOrigin'].includes(f.key) || f.key.startsWith('cf_'));
  const selected = groups.find(f => f.key === group);
  const value = (f,p) => display(config,categories,f,p);
  const categoryField = fields.find(f => f.key === 'category');
  const namedCategories = new Map(categories.map(c => [c._id, c.name]));
  for (const p of products) {
    const id = categoryId(categories, p.category);
    if (id && !namedCategories.has(id)) namedCategories.set(id, value(categoryField, p));
  }
  const rows = products.filter(p => (!category || category === categoryId(categories, p.category)) &&
    (!stock || (stock === 'out' ? p.currentStock <= 0 :
      p.currentStock > 0 && (stock === 'in' || p.currentStock <= p.minimumStock))) &&
    (!search || fields.some(f => (f.searchable || ['name','sku','barcode','brand','stockGroup'].includes(f.key)) &&
      String(value(f,p)).toLowerCase().includes(search.trim().toLowerCase()))));
  const shortfall = rows.reduce((sum, p) => sum + Math.max(0, (p.goal || 0) - (p.currentStock || 0)) * (p.sellingPrice || 0), 0);
  const pages = Math.max(1,Math.ceil(rows.length / 25));
  const current = Math.min(page,pages);
  function exportRows() {
    const keys = new Set(['name', 'sku', 'category', 'sellingPrice', 'currentStock', 'unit', 'goal']);
    const selectedFields = fields.filter(f => keys.has(f.key) || (!listing && f.summary));
    downloadCsv(rows, [
      ...selectedFields.map(f => ({ label: f.key === 'currentStock' ? 'Stock' : f.label, value: p => value(f, p) })),
      { label: 'WhatsApp Shop', value: p => isListed(p) ? 'Yes' : 'No' }
    ]);
  }

  async function copySku(sku) {
    try { await navigator.clipboard.writeText(sku); toast.success('SKU copied'); }
    catch { toast.error('Select and copy the SKU manually'); }
  }

  function table(items) {
    return <div className="overflow-x-auto">
      <table className="w-full whitespace-nowrap text-left text-sm text-slate-700">
        <thead className="bg-slate-50 text-xs text-slate-500"><tr>
          <th className="p-3">Product{(listing || show('sku')) && ' / SKU'}</th>
          {columns.map(f => <th key={f.key} className="p-3">{f.label}</th>)}
          {(listing || show('currentStock')) && <th className="p-3">Stock</th>}
          <th className="p-3">{listing ? 'WhatsApp Shop' : 'Value at cost'}</th><th className="p-3">Actions</th>
        </tr></thead>
        <tbody className="divide-y divide-slate-100">{items.map(p => <tr key={p._id}>
          <td className="p-3"><div className="flex items-center gap-3">
            {p.productImage && <img src={getBackendFileUrl(p.productImage)} alt="" loading="lazy" className="h-10 w-10 rounded-lg border object-contain" />}
            <div><button className="font-semibold text-emerald-700" onClick={() => edit(p)}>{p.name}</button>
            {(listing || show('sku')) && <button className="block text-xs text-slate-500 hover:underline"
              title="Copy SKU" onClick={() => copySku(p.sku)}>{p.sku}</button>}</div></div></td>
          {columns.map(f => <td key={f.key} className="p-3">{f.type === 'currency' && value(f,p) !== '' ? money(value(f,p)) : value(f,p) || '—'}</td>)}
          {(listing || show('currentStock')) && <td className={'p-3 font-semibold ' + (p.currentStock <= p.minimumStock ? 'text-amber-700' : 'text-emerald-700')}>{p.currentStock} {(listing || show('unit')) && p.unit}{p.goal > 0 && <div className="text-xs font-normal text-slate-500">Goal {p.goal}</div>}</td>}
          <td className="p-3">{listing ? listing(p) : money(p.currentStock * p.purchasePrice)}</td>
          <td className="space-x-3 p-3"><button onClick={() => edit(p)}>Edit</button>{!listing && <button className="text-rose-600" onClick={() => remove(p)}>Delete</button>}</td>
        </tr>)}</tbody>
      </table>
    </div>;
  }
  function renderTallyTree(items) {
    const root = { key: 'Primary', label: 'Primary', children: new Map(), items: [] };
    for (const row of items) {
      const chain = ancestry(config, row.stockGroup).map((g) => g.name);
      let node = root;
      for (const seg of chain) {
        if (!node.children.has(seg)) {
          node.children.set(seg, { key: `${node.key}/${seg}`, label: seg, children: new Map(), items: [] });
        }
        node = node.children.get(seg);
      }
      node.items.push(row);
    }

    const collectAll = (node) => {
      const all = [...node.items];
      for (const child of node.children.values()) all.push(...collectAll(child));
      return all;
    };

    const renderNode = (node, depth = 0) => {
      const allRows = collectAll(node);
      if (allRows.length === 0) return null;
      return (
        <details key={node.key} open className={`border-t border-slate-100 ${depth > 0 ? 'ml-5 border-l border-slate-200 pl-3' : ''}`}>
          <summary className="cursor-pointer py-2.5 pr-3 flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-slate-800 hover:bg-slate-50/70 rounded-lg px-2">
            <span className="flex items-center gap-2">
              <span className="text-emerald-600">{depth === 0 ? '◆' : '▸'}</span>
              <span>{node.label}</span>
              <span className="text-xs font-semibold text-slate-400">({allRows.length})</span>
            </span>
            <span className="text-xs font-semibold text-slate-600">{totals(allRows, listing)}</span>
          </summary>
          <div className="space-y-1 pb-2">
            {[...node.children.values()].map((child) => renderNode(child, depth + 1))}
            {node.items.length > 0 && <div className="mt-1 rounded-xl border border-slate-100 overflow-hidden">{table(node.items)}</div>}
          </div>
        </details>
      );
    };

    return (
      <div className="p-3 space-y-1">
        {[...root.children.values()].map((child) => renderNode(child, 0))}
        {root.items.length > 0 && renderNode({ ...root, children: new Map() }, 0)}
      </div>
    );
  }

  function grouped(items, by, nested = false) {
    const buckets = new Map();
    for (const row of items) {
      const key = value(by,row) || 'Unassigned';
      if (!buckets.has(key)) buckets.set(key,[]);
      buckets.get(key).push(row);
    }
    return [...buckets].map(([key,list]) => <details key={by.key + key} className="border-t border-slate-100 pl-3">
      <summary className="cursor-pointer py-3 pr-3 text-sm font-semibold text-slate-700">{key} ({list.length})
        <span className="ml-3 font-normal text-slate-500">{totals(list, listing)}</span></summary>
      {!nested && by.key === 'stockGroup' && list.some(p => p.brand) ? grouped(list,groups.find(f => f.key === 'brand'),true) : table(list)}
    </details>);
  }
  return <>
    <div className="grid gap-2 p-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]">
      <input className={input} placeholder="Search products and fields" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
      <select className={input} value={category} onChange={e => { setCategory(e.target.value); setPage(1); }}>
        <option value="">All categories</option>{[...namedCategories].map(([id,name]) => <option key={id} value={id}>{name}</option>)}</select>
      <select className={input} aria-label="Stock level" value={stock} onChange={e => { setStock(e.target.value); setPage(1); }}>
        <option value="">All stock levels</option><option value="in">In stock</option>
        <option value="low">Low stock</option><option value="out">Out of stock</option>
      </select>
      <select className={input} value={group} onChange={e => setGroup(e.target.value)}>
        <option value="">List view</option>
        <option value="__tally_tree__">Tally Tree View (Hierarchy)</option>
        {groups.map(f => <option key={f.key} value={f.key}>Group by {f.label}</option>)}
      </select>
      <button className={action} disabled={!rows.length} onClick={exportRows}>Export CSV</button>
    </div>
    <div className="bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
      <strong>{rows.length} items</strong> · {totals(rows, listing)}{!listing && ' at purchase cost'} · {rows.filter(p => p.currentStock > 0 && p.currentStock <= p.minimumStock).length} low · {rows.filter(p => p.currentStock <= 0).length} out of stock
      {!listing && shortfall > 0 && <span> · Gap to target at selling price {money(shortfall)}</span>}
    </div>
    {!rows.length ? <p className="p-6 text-center text-sm">No products found</p> : group === '__tally_tree__' ? renderTallyTree(rows) : selected ? grouped(rows,selected) : <>
      {table(rows.slice((current-1)*25,current*25))}
      <div className="flex justify-between border-t p-4 text-sm">
        <button disabled={current === 1} onClick={() => setPage(current-1)}>Previous</button>
        {current} / {pages}
        <button disabled={current === pages} onClick={() => setPage(current+1)}>Next</button>
      </div>
    </>}
  </>;
}
