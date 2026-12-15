import React, { useEffect, useId, useMemo, useState } from 'react';
import { Check, ChevronDown, Plus } from 'lucide-react';
import { autoUpdate, flip, FloatingPortal, offset, shift, size, useFloating } from '@floating-ui/react';

const key = value => String(value ?? '').trim().toLowerCase();

// Existing product values are suggestions, never changes to stored quantity or unit.
export function unitChoices(config, products = []) {
  const rows = new Map((config.unitCatalog || []).map(u => [key(u.name), { ...u }]));
  for (const unit of config.masters) {
    if (unit.kind !== 'unit' || !key(unit.name)) continue;
    const original = rows.get(key(unit.name));
    rows.set(key(unit.name), { ...original, ...unit, custom: !original });
  }
  for (const product of products) {
    const code = key(product.unit);
    if (!code) continue;
    if (!rows.has(code)) rows.set(code, { name: product.unit.trim(), custom: true });
    const row = rows.get(code);
    row.uses = (row.uses || 0) + 1;
  }
  return [...rows.values()];
}

function rank(unit, query) {
  if (!query || key(unit.name) === query) return 0;
  if (key(unit.aliases).split(' ').includes(query)) return 1;
  if (key(unit.name).startsWith(query) || key(unit.label).startsWith(query)) return 2;
  return key([unit.name,unit.label,unit.aliases,unit.family].join(' ')).includes(query) ? 3 : Infinity;
}

export function findUnits(units, text, current) {
  const query = key(text);
  return units.filter(u => !u.disabled && Number.isFinite(rank(u, query)))
    .sort((a,b) => rank(a,query) - rank(b,query) ||
      Number(key(b.name) === key(current)) - Number(key(a.name) === key(current)) ||
      (b.uses || 0) - (a.uses || 0) || Number(!!b.custom) - Number(!!a.custom));
}

export default function UnitPicker({ config, products, field, value, change, quick, input, action }) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(null);
  const [active, setActive] = useState(0);
  const units = useMemo(() => unitChoices(config, products), [config, products]);
  const current = units.find(u => key(u.name) === key(value));
  const matches = useMemo(() => findUnits(units, query, value), [units, query, value]);
  const same = units.find(u => key(u.name) === key(query));
  const exact = same || (key(query) && matches.find(u => rank(u, key(query)) === 1 || key(u.label) === key(query)));
  const choices = [...matches];
  if (key(query) && !same) choices.push({ name: query.trim(), create: true });
  if (!field.required && field.key !== 'unit' && value && !query) choices.push({ name: '', label: 'Clear selection' });
  const { refs, floatingStyles } = useFloating({
    open, placement: 'bottom-start', whileElementsMounted: autoUpdate,
    middleware: [offset(5), flip({ padding: 8 }), shift({ padding: 8 }),
      size({ padding: 8, apply({ availableHeight, elements }) {
        elements.floating.style.maxHeight = Math.min(288, availableHeight) + 'px';
      } })]
  });
  useEffect(() => {
    if (open) document.getElementById(listId + '-' + active)?.scrollIntoView({ block: 'nearest' });
  }, [active, listId, open, query]);

  function close() {
    setOpen(false);
    setQuery(null);
    setActive(0);
  }
  function pick(unit) {
    close();
    if (unit.create && quick) quick('unit', change, unit.name);
    else change(unit.name);
  }
  function keyDown(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      const count = choices.length;
      if (count) setActive(open ? (active + (e.key === 'ArrowDown' ? 1 : -1) + count) % count : 0);
    } else if (open && e.key === 'Enter') {
      e.preventDefault();
      if (choices[active]) pick(choices[active]);
    } else if (open && e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  }

  return <div className="flex min-w-0 gap-1">
    <div className="relative min-w-0 flex-1">
      <input ref={refs.setReference} role="combobox" autoComplete="off" aria-autocomplete="list"
        aria-label={field.label} aria-controls={open ? listId : undefined} aria-expanded={open}
        aria-activedescendant={open && choices[active] ? listId + '-' + active : undefined}
        required={field.required} placeholder="Search units" className={input + ' pr-7'}
        value={query ?? value ?? ''} title={current?.label}
        onFocus={e => { e.target.select(); setOpen(true); }}
        onClick={e => { if (!open) e.target.select(); setOpen(true); }}
        onChange={e => { setOpen(true); setQuery(e.target.value); setActive(0); }}
        onBlur={() => {
          if (query !== null && !key(query) && !field.required && field.key !== 'unit') change('');
          else if (exact && !exact.disabled) change(exact.name);
          close();
        }}
        onKeyDown={keyDown} />
      <ChevronDown size={15} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-500" />
    </div>
    {quick && <button type="button" title="Add unit" aria-label="Add unit" className={action}
      onMouseDown={e => e.preventDefault()} onClick={() => {
        const name = query?.trim();
        close();
        quick('unit', change, name || undefined);
      }}><Plus size={14} /></button>}
    {open && <FloatingPortal>
      <div ref={refs.setFloating} style={floatingStyles} role="listbox" id={listId} aria-label={field.label + ' choices'}
        className="z-[100] w-72 max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white p-1 shadow-xl"
        onMouseDown={e => e.preventDefault()}>
        <div className="px-2 py-1.5 text-xs font-medium text-slate-500">
          {same?.disabled ? 'Disabled in unit settings' : matches.length ? 'Type a code or name to search' : 'No matching units'}
        </div>
        {choices.map((u, index) => {
          const selected = !!u.name && key(u.name) === key(value);
          return <div role="option" aria-selected={selected} key={u.name} id={listId + '-' + index}
            onClick={() => pick(u)} onMouseEnter={() => setActive(index)}
            className={'flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm ' +
              (index === active ? 'bg-emerald-50 text-emerald-900' : 'text-slate-700')}>
            {u.create ? <span className="break-all font-semibold text-emerald-700">{quick ? 'Add' : 'Use'} “{u.name}”</span> : <>
              {u.name && <strong className="min-w-10 break-all text-emerald-700">{u.name}</strong>}
              <span className="min-w-0 flex-1 break-words">{u.label}</span>
              <span className="text-xs text-slate-500">{u.family || (u.custom ? 'Custom' : '')}</span>
              {selected && <Check size={15} className="shrink-0 text-emerald-700" />}
            </>}
          </div>;
        })}
      </div>
    </FloatingPortal>}
  </div>;
}

export function UnitSettings({ draft, setDraft, input, action }) {
  const [search, setSearch] = useState('');
  const [code, setCode] = useState('');
  const units = unitChoices(draft);
  const primary = draft.fields.find(f => f.key === 'unit');
  const inUse = draft.fields.filter(f => f.type === 'unit' && !f.archived);
  const duplicate = units.some(u => key(u.name) === key(code));
  const visible = units.filter(u => Number.isFinite(rank(u, key(search))));

  function edit(unit, patch) {
    const master = { id: unit.id || crypto.randomUUID(), name: unit.name, kind: 'unit',
      label: unit.label || '', family: unit.family || '', disabled: !!unit.disabled, ...patch };
    const masters = unit.id ? draft.masters.map(m => m.id === unit.id ? master : m) : [master, ...draft.masters];
    setDraft({ ...draft, masters });
  }
  function add() {
    if (!key(code) || duplicate) return;
    edit({ name: code.trim() }, {});
    setSearch(code.trim());
    setCode('');
  }
  return <div className="space-y-3">
    <p className="text-xs text-slate-600">Choose the default for new products. Hiding a unit keeps it on existing products. Pack sizes are configured per product.</p>
    <div className="flex gap-2">
      <input className={input} aria-label="New unit code" placeholder="New unit code" value={code}
        onChange={e => setCode(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') add(); }} />
      <button className={action + ' shrink-0 disabled:opacity-50'} disabled={!key(code) || duplicate} onClick={add}>+ Add unit</button>
    </div>
    {duplicate && <p className="text-xs text-amber-700">This unit already exists. Search below to edit or enable it.</p>}
    <input type="search" className={input} aria-label="Search unit settings" placeholder="Search code, name or measurement type"
      value={search} onChange={e => setSearch(e.target.value)} />
    <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
      <span className="w-16">Default</span><span className="w-16">Code</span>
      <span className="flex-1">Full name</span><span className="flex-1">Type</span><span className="w-12">Show</span>
    </div>
    {!visible.length && <p>No matching units</p>}
    {visible.map(u => {
      const defaultFor = inUse.find(f => key(f.initial) === key(u.name));
      return <div key={key(u.name)} className="flex items-center gap-2">
        <label className="w-16 shrink-0 text-center">
          <input type="radio" name="stock-unit-default" aria-label={'Default ' + u.name} checked={key(primary.initial) === key(u.name)}
            disabled={!!u.disabled} className="accent-emerald-600" onChange={() =>
              setDraft({ ...draft, fields:draft.fields.map(f => f === primary ? { ...f, initial:u.name } : f) })} />
        </label>
        <strong className="w-16 shrink-0 break-words text-xs">{u.name}</strong>
        <input className={input + ' flex-1'} aria-label={'Full name for ' + u.name} value={u.label || ''}
          onChange={e => edit(u,{ label:e.target.value })} />
        <input className={input + ' flex-1'} aria-label={'Type for ' + u.name} value={u.family || ''}
          onChange={e => edit(u,{ family:e.target.value })} />
        <label className="w-12 shrink-0 text-center" title={defaultFor ? 'Change the default for ' + defaultFor.label + ' first' : undefined}>
          <input type="checkbox" aria-label={'Show ' + u.name} checked={!u.disabled} className="accent-emerald-600"
            disabled={!!defaultFor && !u.disabled} onChange={e => edit(u,{ disabled: !e.target.checked })} />
        </label>
      </div>;
    })}
  </div>;
}
