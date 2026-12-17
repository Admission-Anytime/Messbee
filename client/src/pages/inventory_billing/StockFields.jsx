import { Box, ChevronRight, ClipboardList, IndianRupee, Package, ShieldCheck, SlidersHorizontal, Truck, Warehouse } from 'lucide-react';
import { reorderQuantity, suggestedMinimum } from './replenishment.mjs';
import UnitPicker, { UnitSettings } from './UnitPicker';
import ProductPhoto from './ProductPhoto';
import React, { useRef, useState } from 'react';

export const input = 'w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-emerald-500 focus:outline-none';
export const action = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50';
const sectionIcons = { identity: Box, specs: SlidersHorizontal, pricing: IndianRupee, stock: Warehouse, purchase: Truck,
  shipping: Package, tracking: ShieldCheck, catalog: ClipboardList };
const primary = 'rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700';
const uid = () => crypto.randomUUID();
const custom = f => f.key.startsWith('cf_');

export function ancestry(config, id) {
  const path = [];
  while (id && id !== 'Primary') {
    const node = config.masters.find(m => m.id === id);
    if (!node || path.includes(node)) break;
    path.unshift(node);
    id = node.parent;
  }
  return path;
}

export function applies(config, field, row) {
  return !field.archived && (!field.group || ancestry(config, row.stockGroup).some(g => g.id === field.group));
}

export function defaults(config, stockGroup) {
  const row = { customFields: {}, variants: [], stockGroup: stockGroup || config.fields.find(f => f.key === 'stockGroup').initial };
  for (const f of config.fields) {
    if (f.key === 'stockGroup' || f.type === 'variants' || !applies(config, f, row)) continue;
    const target = custom(f) ? row.customFields : row;
    target[f.key] = f.initial ?? '';
  }
  return row;
}

// Apply changed defaults to untouched controls without overwriting an in-progress product.
export function refreshDefaults(row, previous, config, editing) {
  const result = { ...row, customFields: { ...row.customFields } };
  const prior = new Map(previous.fields.map(f => [f.key, f.initial]));
  for (const field of config.fields) {
    const key = field.key;
    if (field.type === 'variants' || !applies(config, field, result)) continue;
    const target = custom(field) ? result.customFields : result;
    const untouched = !editing && JSON.stringify(target[key]) === JSON.stringify(prior.get(key));
    if ((target[key] === undefined && !prior.has(key)) || untouched) target[key] = field.initial ?? '';
  }
  return result;
}

export function display(config, categories, field, row) {
  if (!applies(config, field, row)) return '';
  const value = custom(field) ? row.customFields?.[field.key] : row[field.key];
  if (field.type === 'formula') {
    const profit = row.sellingPrice - row.purchasePrice;
    const result = field.formula === 'value' ? row.currentStock * row.purchasePrice :
      field.formula === 'profit' ? profit : (+row.sellingPrice ? 100 * profit / row.sellingPrice : 0);
    return Number(result || 0).toFixed(2) + (field.formula === 'margin' ? '%' : '');
  }
  if (field.type === 'supplier') return config.suppliers?.find(s => s._id === value)?.companyName || (value ? 'Unavailable supplier' : '');
  if (field.type === 'category') return categories.find(c => c._id === value)?.name || value?.name || value || '';
  if (field.type === 'group') return ancestry(config, value).map(m => m.name).join(' / ') || 'Primary';
  if (field.type === 'checkbox') return value ? 'Yes' : 'No';
  if (field.type === 'variants') return value?.length || 0;
  return Array.isArray(value) ? value.join(', ') : String(value ?? '');
}

function generateEan13Barcode(seed = '') {
  const digitsFromSeed = String(seed || '')
    .toUpperCase()
    .split('')
    .map((ch) => (ch.charCodeAt(0) % 10))
    .join('');
  const rand = String(Math.floor(100000000 + Math.random() * 900000000));
  const body12 = (`890${digitsFromSeed}${rand}`).replace(/\D/g, '').slice(0, 12).padEnd(12, '0');
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    sum += Number(body12[i]) * (i % 2 === 0 ? 1 : 3);
  }
  const checkDigit = (10 - (sum % 10)) % 10;
  return `${body12}${checkDigit}`;
}

function Control({ field, config, categories, value, change, quick, products = [] }) {
  const { type, key, required } = field;
  if (type === 'unit') return <UnitPicker config={config} products={products} field={field} value={value} change={change}
    quick={quick} input={input} action={action} />;
  const props = { className: input, required, value: value ?? '', onChange: e => change(e.target.value), 'aria-label': field.label };
  const masters = config.masters.filter(m => m.kind === type && !m.disabled);
  const options = type === 'group' ? [['Primary','Primary'], ...masters.map(m => [m.id, ancestry(config, m.id).map(g => g.name).join(' / ')])] :
    type === 'supplier' ? (config.suppliers || []).map(s => [s._id, [s.companyName, s.city].filter(Boolean).join(' · ')]) :
    type === 'category' ? categories.filter(c => c.status !== 'inactive').map(c => [c._id,c.name]) :
    (type === 'yes/no' ? ['Yes','No'] : field.options || []).map(v => [v,v]);
  const lookup = type === 'brand';
  const select = ['supplier','group','category','dropdown','multi','yes/no'].includes(type);
  const numeric = ['number','currency','percentage','decimal'].includes(type);
  if (type === 'checkbox') return <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm">
    <input type="checkbox" aria-label={field.label} checked={!!value} className="accent-emerald-600" onChange={e => change(e.target.checked)} />
    {value ? 'Enabled' : 'Disabled'}
  </label>;
  if (type === 'multi') return <select {...props} multiple value={value || []} onChange={e => change([...e.target.selectedOptions].map(o => o.value))}>
    {options.map(([v]) => <option key={v}>{v}</option>)}
  </select>;
  const disabled = config.masters.filter(m => m.kind === type && m.disabled).map(m => m.name);
  const choices = lookup && new Set([...masters.map(m => m.name), ...products.map(p => p[type]).filter(v => v && !disabled.includes(v))]);
  return <div className="flex gap-1">
    {select ? <select {...props}>
      {type !== 'group' && <option value="">{type === 'supplier' && !options.length ? 'No suppliers yet' : 'Select…'}</option>}
      {value && !options.some(([v]) => v === value) && <option value={value}>{type === 'supplier' ? 'Unavailable supplier' : value}</option>}
      {options.map(([v,label]) => <option key={v} value={v}>{label}</option>)}
    </select> : <>
      <input {...props} type={numeric ? 'number' : ['date','url'].includes(type) ? type : 'text'}
        min={numeric && (!custom(field) || type === 'percentage') ? 0 : undefined} max={type === 'percentage' ? 100 : undefined}
        step={type === 'number' ? 1 : 'any'} list={lookup ? 'choices-' + key : undefined}
        placeholder={['sku','barcode'].includes(key) ? 'Auto' : undefined} />
      {lookup && <datalist id={'choices-' + key}>{[...choices].map(v => <option key={v} value={v} />)}</datalist>}
      {key === 'barcode' && (
        <button
          type="button"
          className={action}
          title="Generate EAN-13 Barcode"
          onClick={() => change(generateEan13Barcode(value || ''))}
        >
          Generate
        </button>
      )}
    </>}
    {quick && (lookup || ['group','category'].includes(type)) &&
      <button type="button" className={action} title={'Add ' + type} onClick={() => quick(type, change)}>+</button>}
  </div>;
}

export function StockFields({ config, categories, products, row, setRow, quick, edit, photoFile, setPhotoFile, saving, warehousePicker }) {
  const linkRef = useRef(null);
  const fields = config.fields.filter(f => f.visible && f.type !== 'variants' && applies(config, f, row));
  const imageField = fields.find(f => f.key === 'productImage');
  function update(f, value) {
    if (f.key === 'productImage') setPhotoFile?.(null);
    setRow(old => {
      if (custom(f)) return { ...old, customFields: { ...old.customFields, [f.key]: value } };
      if (f.type === 'group') return { ...old, stockGroup: value, customFields: { ...defaults(config, value).customFields, ...old.customFields } };
      return { ...old, [f.key]: value };
    });
  }
  const label = key => fields.find(f => f.key === key)?.label;
  const has = (...keys) => keys.every(key => fields.some(f => f.key === key));
  const suggested = suggestedMinimum(has('safetyStock') ? row : { ...row, safetyStock: 0 });
  const qty = reorderQuantity(row);
  const profit = row.sellingPrice - row.purchasePrice;
  const money = n => '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  function insight(items) {
    const includes = key => items.some(f => f.key === key);
    if (includes('sellingPrice') && has('sellingPrice','purchasePrice') && row.sellingPrice > 0) {
      return <span className={profit < 0 ? 'text-rose-700' : 'text-emerald-700'}>
        {money(profit)} / unit · {(100 * profit / row.sellingPrice).toFixed(1)}% margin
      </span>;
    }
    if (includes('currentStock') && has('currentStock','purchasePrice') && row.currentStock > 0) {
      return <span>Value at cost <strong>{money(row.currentStock * row.purchasePrice)}</strong></span>;
    }
    if (includes('packSize') && has('minimumStock','currentStock') && qty > 0 && (edit || row.minimumStock > 0 || row.goal > 0)) {
      return <span className="text-amber-700">Suggested order · {qty} {row.unit}</span>;
    }
  }

  function grid(items, compact = false) {
    const minWidth = compact ? 174 : 190;
    return <div className="grid gap-x-4 gap-y-3" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${minWidth}px), 1fr))` }}>
      {items.map(f => {
        const locked = edit && f.key === 'currentStock';
        return <div key={f.key} className="min-w-0 space-y-1 text-xs font-semibold text-slate-600">
          <div>{locked ? 'Current stock' : f.label}{f.required && <span className="text-rose-600"> *</span>}</div>
          {locked || f.type === 'formula' ? <output className="block rounded-lg bg-slate-100 p-2 text-sm">{display(config, categories, f, row)}</output> :
            f.key === 'productImage' ? <input ref={linkRef} type="url" pattern="https?://.*" aria-label={f.label}
              className={input} required={f.required && !photoFile} value={photoFile ? '' : row.productImage || ''}
              placeholder={photoFile ? 'Using selected photo' : 'https://…'} onChange={e => update(f, e.target.value)} /> :
            <Control field={f} config={config} categories={categories} products={products} quick={quick}
              value={custom(f) ? row.customFields?.[f.key] : row[f.key]} change={value => update(f, value)} />}
        </div>;
      })}
    </div>;
  }
  return <div className="space-y-4">
    {Object.entries(config.sections || { specs: 'Product details' }).map(([id, title]) => {
      const items = fields.filter(f => (f.section || 'specs') === id);
      if (!items.length) return null;
      const extra = items.filter(f => f.advanced && !f.required);
      const main = items.filter(f => !extra.includes(f));
      const Icon = sectionIcons[id] || Box;
      const heading = <span className="inline-flex shrink-0 items-center gap-2 text-sm font-bold text-slate-800">
        <Icon size={16} className="text-emerald-600" />{title}
      </span>;
      return <section key={id} data-stock-section={id} className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 md:p-6 space-y-4">
        {!!main.length && <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-600">
            {heading}{insight(items)}
          </div>
          {imageField && setPhotoFile && main.some(f => f.key === 'name') ?
            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_11rem]">
              <div className="order-last min-w-0 lg:order-none">{grid(main, true)}</div>
              <ProductPhoto field={imageField} value={row.productImage} file={photoFile} saving={saving}
                onFile={setPhotoFile} onUrl={url => update(imageField, url)} linkRef={linkRef} />
            </div> : grid(main)}
        </>}
        {!!extra.length && <details className="group text-xs font-semibold text-emerald-700">
          <summary className="flex cursor-pointer list-none items-center gap-1.5">
            <ChevronRight size={15} className="transition-transform group-open:rotate-90" />
            {main.length ? <span className="shrink-0">More fields</span> : heading}
            <span className="truncate font-normal text-slate-500">{extra.map(f => f.label).join(' · ')}</span>
          </summary>
          <div className="pt-3">{grid(extra)}</div>
        </details>}
        {items.some(f => f.key === 'sellingPrice') && has('mrp') && row.mrp > 0 && Number(row.sellingPrice) > Number(row.mrp) &&
          <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
            <span>{label('sellingPrice')} is {money(row.sellingPrice - row.mrp)} above {label('mrp')}.</span>
            <button type="button" className="font-bold underline underline-offset-2"
              onClick={() => update(items.find(f => f.key === 'sellingPrice'), row.mrp)}>Match {label('mrp')}</button>
          </div>}
        {items.some(f => f.key === 'currentStock') && warehousePicker}
        {items.some(f => f.key === 'minimumStock') && <>
          {has('dailyUsage','leadTimeDays') &&
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <span>Suggested {label('minimumStock').toLowerCase()} = {has('safetyStock') && label('safetyStock') + ' + '}{label('dailyUsage')} × {label('leadTimeDays')}</span>
              {suggested !== null && <button type="button" className="font-bold text-emerald-700 hover:underline"
                onClick={() => update(fields.find(f => f.key === 'minimumStock'), suggested)}>
                Set {label('minimumStock').toLowerCase()} to {suggested} {row.unit}
              </button>}
            </div>}
        </>}
      </section>;
    })}
    {!has('currentStock') && warehousePicker}
  </div>;
}

export function Customize({ config, categories, save, close, selectedGroup }) {
  const [draft, setDraft] = useState(config);
  const [opened, setOpened] = useState('');
  const [drag, setDrag] = useState('');
  const [tab, setTab] = useState('fields');
  const [filter, setFilter] = useState('');
  const { fields, masters, builtins, sections } = draft;
  const visibleRows = fields.filter(f => !filter || f.section === filter);
  function moveSection(index, direction) {
    const entries = Object.entries(sections);
    entries.splice(index + direction, 0, ...entries.splice(index, 1));
    setDraft({ ...draft, sections: Object.fromEntries(entries) });
  }
  const patch = (field, data) => setDraft({ ...draft, fields: fields.map(f => f === field ? { ...f, ...data } : f) });
  function move(key, rowIndex) {
    const index = fields.indexOf(visibleRows[rowIndex]);
    const from = fields.findIndex(f => f.key === key);
    if (from < 0 || index < 0 || index >= fields.length) return;
    const next = [...fields];
    next.splice(index, 0, ...next.splice(from, 1));
    setDraft({ ...draft, fields: next });
  }
  function add() {
    const key = 'cf_' + uid();
    const group = selectedGroup && selectedGroup !== 'Primary' ? selectedGroup : '';
    const field = { key, label: '', type: 'text', group, section: filter || 'specs', visible: true, options: [] };
    setDraft({ ...draft, fields: [field, ...fields] });
    setOpened(key);
  }
  function editMaster(item, data) {
    setDraft({ ...draft, masters: masters.map(m => m === item ? { ...m, ...data } : m) });
  }
  return <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/50 p-3">
    <section role="dialog" aria-label="Customize inventory" className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-2xl bg-white text-sm text-slate-700 shadow-xl">
      <header className="space-y-3 border-b p-4">
        <div className="flex items-center justify-between"><h2 className="text-lg font-bold">Customize inventory</h2>
          {tab === 'fields' && <button className={action} onClick={() => add()}>+ Add field</button>}</div>
        <div className="flex flex-wrap gap-2">{['fields','sections','group','brand','unit'].map(t =>
          <button key={t} className={(tab === t ? primary : action) + ' capitalize'} onClick={() => setTab(t)}>{t}</button>)}</div>
      </header>
      <div className="overflow-y-auto p-4">
        {tab === 'unit' ? <UnitSettings draft={draft} setDraft={setDraft} input={input} action={action} /> : tab === 'sections' ? <>
          <p className="mb-3 text-xs text-slate-500">Rename or reorder sections. Move fields between sections from the Fields tab. Empty sections stay hidden.</p>
          <button className={action} onClick={() => setDraft({ ...draft, sections: { ...sections, ['section_' + uid()]: '' } })}>+ Add section</button>
          {Object.entries(sections).map(([id, label], i) => {
            const count = fields.filter(f => f.section === id && f.type !== 'variants').length;
            return <div key={id} className="mt-3 flex items-center gap-3">
              <button aria-label="Move section up" disabled={!i} onClick={() => moveSection(i,-1)}>↑</button>
              <button aria-label="Move section down" disabled={i === Object.keys(sections).length-1} onClick={() => moveSection(i,1)}>↓</button>
              <input className={input} aria-label="Section name" value={label}
                onChange={e => setDraft({ ...draft, sections: { ...sections, [id]: e.target.value } })} />
              <span className="shrink-0 text-xs text-slate-500">{count} fields</span>
              {id.startsWith('section_') && !count && <button className="text-rose-600" onClick={() => {
                const next = { ...sections };
                delete next[id];
                if (filter === id) setFilter('');
                setDraft({ ...draft, sections: next });
              }}>Remove</button>}
            </div>;
          })}
        </> : tab === 'fields' ? <>
          <p className="mb-3 text-xs text-slate-500">Drag to reorder within a section. Open a field to edit its label, section or default. Hiding a field keeps saved values.</p>
          <select aria-label="Filter fields by section" value={filter} className={input} onChange={e => setFilter(e.target.value)}>
            <option value="">All sections</option>
            {Object.entries(sections).map(([id,label]) => <option key={id} value={id}>{label}</option>)}
          </select>
          {visibleRows.map((f,i) => <div key={f.key} onDragOver={e => e.preventDefault()} onDrop={() => move(drag,i)} className="border-b py-2">
            <div className="flex flex-wrap items-center gap-2">
              <span draggable onDragStart={() => setDrag(f.key)} className="cursor-grab">⠿</span>
              <button onClick={() => move(f.key,i-1)} aria-label="Move up">↑</button>
              <button onClick={() => move(f.key,i+1)} aria-label="Move down">↓</button>
              <button className="min-w-32 flex-1 text-left font-semibold text-emerald-700" onClick={() => setOpened(opened === f.key ? '' : f.key)}>
                {f.label || 'New field'} {f.archived ? '(archived)' : '⌄'}
                {!filter && <span className="ml-2 text-xs font-normal text-slate-500">{sections[f.section]}</span>}
              </button>
              {!f.archived && Object.entries({ visible:'Show', required:'Required', summary:'Summary' }).map(([key,label]) =>
                <label key={key} className="text-xs"><input type="checkbox" checked={f.key === 'name' || !!f[key]}
                  disabled={f.key === 'name' || (key === 'required' && (!f.visible || ['variants','formula','checkbox'].includes(f.type)))}
                  onChange={e => patch(f, { [key]: e.target.checked, ...(key === 'visible' && !e.target.checked ? { required:false } : {}) })} /> {label}</label>)}
            </div>
            {opened === f.key && <div className="mt-2 grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2">
              <label>Label<input className={input} value={f.label} onChange={e => patch(f,{ label:e.target.value })} /></label>
              {f.type !== 'variants' && <label>Section
                <select className={input} value={f.section} onChange={e => { patch(f,{ section:e.target.value }); setFilter(''); }}>
                  {Object.entries(sections).map(([id,label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </label>}
              {custom(f) && <>
                <label>Type<select className={input} value={f.type} disabled={config.fields.some(x => x.key === f.key)}
                  onChange={e => patch(f,{ type:e.target.value, initial:'', formula:'profit' })}>
                  {config.types.map(t => <option key={t}>{t}</option>)}</select></label>
                <label>Apply to<select className={input} value={f.group || ''} onChange={e => patch(f,{ group:e.target.value })}>
                  <option value="">All groups</option>{masters.filter(m => m.kind === 'group').map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
                {['dropdown','multi'].includes(f.type) && <label>Options, comma separated<input className={input} defaultValue={f.options.join(', ')}
                  onChange={e => {
                    const options = [...new Set(e.target.value.split(',').map(v => v.trim()).filter(Boolean))];
                    const initial = Array.isArray(f.initial) ? f.initial.filter(v => options.includes(v)) : options.includes(f.initial) ? f.initial : '';
                    patch(f, { options, initial });
                  }} /></label>}
                <label><input type="checkbox" checked={!!f.invoice} onChange={e => patch(f,{ invoice:e.target.checked })} /> Show on sales invoice</label>
                {!['multi','formula'].includes(f.type) && <label><input type="checkbox" checked={!!f.unique} onChange={e => patch(f,{ unique:e.target.checked })} /> Unique value</label>}
                {f.type === 'formula' && <label>Formula<select className={input} value={f.formula} onChange={e => patch(f,{ formula:e.target.value })}>
                  <option value="profit">Sale − purchase</option><option value="margin">Gross margin %</option><option value="value">Stock × purchase price</option></select></label>}
              </>}
              {!['name','currentStock','sku','barcode'].includes(f.key) && !['variants','formula'].includes(f.type) &&
                <div>Default<Control config={draft} categories={categories} field={{ ...f, required:false }} value={f.initial} change={initial => patch(f,{ initial })} /></div>}
              <div className="flex flex-wrap items-center gap-3">
                {!['name','variants'].includes(f.key) && <label><input type="checkbox" checked={!!f.advanced} onChange={e => patch(f,{ advanced:e.target.checked })} /> Advanced</label>}
                <label><input type="checkbox" checked={!!f.searchable} onChange={e => patch(f,{ searchable:e.target.checked })} /> Searchable</label>
              </div>
              {custom(f) && <div className="flex gap-4">
                <button onClick={() => patch(f,{ archived:!f.archived })}>{f.archived ? 'Restore' : 'Archive'}</button>
                <button className="text-rose-600" onClick={() => setDraft({ ...draft, fields:fields.filter(x => x !== f) })}>Delete unused</button></div>}
            </div>}
          </div>)}
        </> : <>
          <button className={action} onClick={() => setDraft({ ...draft, masters:[...masters,{ kind:tab, id:uid(), name:'' }] })}>+ Add {tab}</button>
          {masters.filter(m => m.kind === tab).map(m => <div key={m.id} className="mt-3 flex items-center gap-2">
            <input className={input} aria-label={tab + ' name'} placeholder="Name" value={m.name} onChange={e => editMaster(m,{name:e.target.value})} />
            {tab === 'group' && <select className={input} value={m.parent || ''} onChange={e => editMaster(m,{parent:e.target.value})}>
              <option value="">Under Primary</option>{masters.filter(g => g.kind === 'group' && g !== m).map(g => <option key={g.id} value={g.id}>Under {g.name}</option>)}</select>}
            <button className={action} onClick={() => editMaster(m,{disabled:!m.disabled})}>{m.disabled ? 'Enable' : 'Disable'}</button>
          </div>)}
        </>}
      </div>
      <footer className="flex flex-wrap justify-end gap-2 border-t p-4">
        <button className="mr-auto" onClick={() => setDraft({ ...draft, fields:[...builtins,...fields.filter(custom)] })}>Reset built-ins</button>
        <button className={action} onClick={close}>Cancel</button>
        <button className={primary} onClick={() => save(draft)}>Save settings</button>
      </footer>
    </section>
  </div>;
}
