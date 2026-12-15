import React, { useState } from 'react';
import { toast } from 'react-toastify';
import { getMetaSettings, updateMetaSettings, updateProduct } from '../../services/CommerceApi';
import { isListed } from '../../services/inventoryApi';
import ProductManagement from '../inventory_billing/ProductManagement';
import StockSummary from '../inventory_billing/StockSummary';
import { action, input } from '../inventory_billing/StockFields';

function CatalogSettings() {
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);

  async function open() {
    setBusy(true);
    try {
      const { metaCommerce } = await getMetaSettings();
      setDraft({ catalogId: metaCommerce?.catalogId || '', systemUserToken: metaCommerce?.systemUserToken || '' });
    } catch {
      toast.error('Could not load catalog settings');
    } finally { setBusy(false); }
  }

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    try {
      await updateMetaSettings({ metaCommerce: draft });
      setDraft(null);
      toast.success('Catalog settings saved');
    } catch {
      toast.error('Could not save catalog settings');
    } finally { setBusy(false); }
  }

  return <>
    <button className={action} disabled={busy} onClick={open}>Meta settings</button>
    {draft && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4">
      <form role="dialog" aria-label="Meta catalog settings" onSubmit={save}
        className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
        <h2 className="text-lg font-bold">Meta catalog settings</h2>
        <label className="block text-sm">Catalog ID
          <input className={input} value={draft.catalogId} onChange={e => setDraft({ ...draft, catalogId: e.target.value.trim() })} />
        </label>
        <label className="block text-sm">System user token (optional)
          <input className={input} type="password" autoComplete="off" value={draft.systemUserToken}
            onChange={e => setDraft({ ...draft, systemUserToken: e.target.value.trim() })} />
          <span className="text-xs text-slate-500">Leave blank to use your connected WhatsApp channel.</span>
        </label>
        <div className="flex justify-end gap-2">
          <button className={action} type="button" disabled={busy} onClick={() => setDraft(null)}>Cancel</button>
          <button className={action} disabled={busy}>Save settings</button>
        </div>
      </form>
    </div>}
  </>;
}

function Catalog({ products, setProducts, refresh, ...props }) {
  const [busy, setBusy] = useState(null);
  const [filter, setFilter] = useState('');
  const listed = products.filter(isListed);
  const results = products.filter(p => !filter || (filter === 'failed' ? p.metaSyncStatus === 'failed'
    : isListed(p) === (filter === 'listed')));

  async function updateListing(product, shop) {
    setBusy(product._id);
    try {
      const { data } = await updateProduct(product._id, { shop });
      setProducts(rows => rows.map(p => p._id === data._id ? { ...p, shop: data.shop, metaSyncStatus: data.metaSyncStatus } : p));
      toast.success('Listing preference saved');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Could not save listing');
    } finally { setBusy(null); }
  }

  function listing(p) {
    const enabled = isListed(p);
    return <div className="flex items-center gap-3">
      <button type="button" role="switch" aria-checked={enabled} aria-label={'WhatsApp listing for ' + p.name}
        disabled={!!busy || (!enabled && p.status === 'inactive')} onClick={() => updateListing(p, !enabled)}
        className={'flex h-6 w-11 items-center rounded-full p-1 disabled:opacity-50 ' + (enabled ? 'bg-emerald-600' : 'bg-slate-300')}>
        <span className={'h-4 w-4 rounded-full bg-white shadow transition-transform ' + (enabled ? 'translate-x-5' : '')} />
      </button>
      {busy === p._id ? 'Saving…' : p.metaSyncStatus === 'failed' ?
        <button className="text-rose-700" disabled={!!busy} onClick={() => updateListing(p, enabled)}>Failed · Retry</button> :
        !enabled ? 'Off' : p.metaSyncStatus === 'synced' ? 'Synced' : 'Pending'}
    </div>;
  }

  return <>
    <div className="flex flex-wrap items-center gap-2 border-b bg-slate-50 p-4">
      <span className="mr-auto text-sm font-semibold text-slate-700">{listed.length} of {products.length} enabled for WhatsApp</span>
      <select aria-label="Listing status" value={filter} onChange={e => setFilter(e.target.value)} className={action}>
        <option value="">All products</option><option value="listed">Enabled</option>
        <option value="off">Off</option><option value="failed">Sync failed</option>
      </select>
      <button className={action} disabled={!!busy} onClick={refresh}>Refresh</button>
      <CatalogSettings />
    </div>
    <StockSummary {...props} products={results} listing={listing} />
  </>;
}

export default function ProductList() {
  return <ProductManagement catalogView={Catalog} />;
}
