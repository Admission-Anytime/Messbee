import React, { useEffect, useState } from 'react';
import axios from '../../context/axios';
import { toast } from 'react-toastify';

export function useWarehouse(loadStock = false) {
  const [locations, setLocations] = useState(null);
  const [warehouse, select] = useState('');
  const [snapshot, setSnapshot] = useState(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState(false);
  const refresh = () => setRevision(n => n + 1);

  useEffect(() => {
    let live = true;
    async function fetchLocations() {
      const all = [];
      for (let page = 1; ; page++) {
        const { data } = await axios.get('/warehouses', { params: { status: 'active', page, limit: 100 } });
        if (!live) return;
        all.push(...data.data);
        if (page >= (data.pagination?.pages || 1)) break;
      }
      setLocations(all);
      select(all[0]?._id || '');
    }
    fetchLocations().catch(() => {
      if (live) { setError(true); toast.error('Unable to load warehouses'); }
    });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (!loadStock || !warehouse) return;
    let live = true;
    setError(false);
    axios.get('/warehouses/' + warehouse + '/stock').then(({ data }) => {
      if (!live) return;
      const amounts = new Map(data.data.map(row => [row.product?._id, row.quantity]));
      setSnapshot({ warehouse, revision, amounts });
    }).catch(() => {
      if (live) { setError(true); toast.error('Unable to load warehouse stock'); }
    });
    return () => { live = false; };
  }, [warehouse, revision, loadStock]);

  const ready = !!locations && (!loadStock || !warehouse ||
    (snapshot?.warehouse === warehouse && snapshot.revision === revision));
  const available = id => ready && warehouse ? snapshot?.amounts.get(id) ?? 0 : 0;
  return { locations, warehouse, select, ready, available, refresh, error };
}

export default function WarehousePicker({ state, disabled = false, label = 'Warehouse' }) {
  const { locations, warehouse, select, ready, error } = state;
  return <label className="mb-3 block text-xs font-semibold text-slate-600">
    {label}
    <select value={warehouse} disabled={disabled || !locations?.length} onChange={e => select(e.target.value)}
      className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2 text-sm font-normal">
      {!locations?.length && <option value="">{locations ? 'Default warehouse' : 'Loading…'}</option>}
      {locations?.map(w => <option key={w._id} value={w._id}>{w.name}{w.isPrimary ? ' (Primary)' : ''}</option>)}
    </select>
    {error ? <span className="text-rose-600">Could not load data. Refresh and retry.</span> :
      !ready && warehouse && <span>Checking stock…</span>}
  </label>;
}
