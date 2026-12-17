import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from '../../context/axios';
import { toast } from 'react-toastify';

const emptyForm = {
  name: '',
  code: '',
  type: 'main',
  address: '',
  isPrimary: false,
  status: 'active'
};

const WarehouseManagement = () => {
  const navigate = useNavigate();
  const [warehouses, setWarehouses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState(null);
  const [formData, setFormData] = useState(emptyForm);
  const [selectedWarehouse, setSelectedWarehouse] = useState(null);
  const [stock, setStock] = useState([]);
  const [stockSearch, setStockSearch] = useState('');
  const [stockLoading, setStockLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchWarehouses = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`/warehouses?search=${encodeURIComponent(search)}&page=${page}&limit=20`, { withCredentials: true });
      const list = res.data?.data || [];
      setWarehouses(list);
      setTotalPages(res.data?.pagination?.pages || 1);
      if (!selectedWarehouse && list.length > 0) {
        const primary = list.find((w) => w.isPrimary) || list[0];
        viewStock(primary);
      }
    } catch (error) {
      toast.error('Failed to load warehouses');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWarehouses();
  }, [search, page]);

  const openAdd = () => {
    setEditId(null);
    setFormData(emptyForm);
    setModalOpen(true);
  };

  const openEdit = warehouse => {
    setEditId(warehouse._id);
    setFormData({
      name: warehouse.name || '',
      code: warehouse.code || '',
      type: warehouse.type || 'main',
      address: warehouse.address || '',
      isPrimary: Boolean(warehouse.isPrimary),
      status: warehouse.status || 'active'
    });
    setModalOpen(true);
  };

  const handleSubmit = async event => {
    event.preventDefault();
    if (!formData.name.trim()) return toast.warning('Warehouse name is required');
    if (!formData.code.trim()) return toast.warning('Warehouse code is required');
    try {
      if (editId) {
        await axios.put(`/warehouses/${editId}`, formData, { withCredentials: true });
        toast.success('Warehouse updated');
      } else {
        await axios.post('/warehouses', formData, { withCredentials: true });
        toast.success('Warehouse created');
      }
      setModalOpen(false);
      fetchWarehouses();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Warehouse operation failed');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget?._id) return;
    setDeleting(true);
    try {
      await axios.delete(`/warehouses/${deleteTarget._id}`, { withCredentials: true });
      toast.success('Warehouse deleted');
      if (selectedWarehouse?._id === deleteTarget._id) {
        setSelectedWarehouse(null);
        setStock([]);
      }
      setDeleteTarget(null);
      fetchWarehouses();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to delete warehouse');
    } finally {
      setDeleting(false);
    }
  };

  const exportWarehouseStockCSV = () => {
    if (!selectedWarehouse || !stock.length) return toast.info('No stock data to export');
    const headers = ['Product Name', 'SKU', 'Quantity', 'Unit', 'Purchase Price', 'Stock Value'];
    const rows = stock.map((item) => [
      `"${String(item.product?.name || '').replace(/"/g, '""')}"`,
      `"${String(item.product?.sku || '').replace(/"/g, '""')}"`,
      item.quantity || 0,
      item.product?.unit || 'pcs',
      item.product?.purchasePrice || 0,
      ((item.quantity || 0) * (item.product?.purchasePrice || 0)).toFixed(2),
    ].join(','));
    const blob = new Blob([[headers.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${selectedWarehouse.code || 'warehouse'}_stock.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const viewStock = async warehouse => {
    setSelectedWarehouse(warehouse);
    setStockLoading(true);
    try {
      const res = await axios.get(`/warehouses/${warehouse._id}/stock`, { withCredentials: true });
      setStock(res.data?.data || []);
    } catch (error) {
      toast.error('Failed to load warehouse stock');
    } finally {
      setStockLoading(false);
    }
  };

  return (
    <div className="p-4 md:p-6 bg-slate-50 min-h-screen font-['Urbanist',sans-serif]">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-emerald-50 border border-emerald-100 rounded-xl flex items-center justify-center">
            <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 21V8l8-5 8 5v13M4 21h16M8 21v-6h8v6M8 10h.01M12 10h.01M16 10h.01" />
            </svg>
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Warehouse Management</h1>
            <p className="text-slate-500 text-[13px] mt-1 font-medium">Manage locations, godowns, stores and stock visibility</p>
          </div>
        </div>
        <button onClick={openAdd} className="bg-[#10B981] hover:bg-[#059669] text-white px-4 py-2 rounded-lg font-semibold text-sm shadow-sm">
          + Add Warehouse
        </button>
      </div>

      {/* Top KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Locations</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{warehouses.length}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Active Godowns / Stores</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">{warehouses.filter((w) => w.status === 'active').length}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Selected SKUs</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{stock.length}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Selected Stock Value</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">
            ₹{stock.reduce((sum, it) => sum + Number(it.quantity || 0) * Number(it.product?.purchasePrice || 0), 0).toLocaleString('en-IN')}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        <div className="xl:col-span-3 bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              value={search}
              onChange={event => { setSearch(event.target.value); setPage(1); }}
              placeholder="Search warehouse name or code..."
              className="w-full sm:w-64 px-4 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-emerald-500"
            />
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-3 py-2 text-xs font-semibold border border-slate-200 rounded-lg bg-white outline-none focus:border-emerald-500"
            >
              <option value="">All Types</option>
              <option value="main">Main Warehouse</option>
              <option value="branch">Branch</option>
              <option value="godown">Godown</option>
              <option value="store">Store</option>
              <option value="transit">Transit</option>
            </select>
          </div>
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading warehouses...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-600">
                    <th className="px-4 py-3">Warehouse</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {warehouses
                    .filter((w) => !typeFilter || w.type === typeFilter)
                    .map(warehouse => (
                    <tr
                      key={warehouse._id}
                      onClick={() => viewStock(warehouse)}
                      className={`cursor-pointer hover:bg-slate-50 ${selectedWarehouse?._id === warehouse._id ? 'bg-emerald-50/50' : ''}`}
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800">{warehouse.name}</div>
                        <div className="text-xs text-slate-400 font-mono mt-0.5">
                          {warehouse.code}{warehouse.isPrimary ? ' • Primary' : ''}{warehouse.address ? ` • ${warehouse.address}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600 capitalize">{warehouse.type}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 rounded-full text-xs font-semibold ${warehouse.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                          {warehouse.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button onClick={event => { event.stopPropagation(); openEdit(warehouse); }} className="text-blue-600 text-sm font-semibold px-2 py-1 hover:bg-blue-50 rounded">Edit</button>
                        {!warehouse.isPrimary && (
                          <button onClick={event => { event.stopPropagation(); setDeleteTarget(warehouse); }} className="text-rose-600 text-sm font-semibold px-2 py-1 hover:bg-rose-50 rounded">Delete</button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!warehouses.length && (
                    <tr><td colSpan="4" className="p-8 text-center text-sm text-slate-400">No warehouses found</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
          <div className="p-4 border-t border-slate-200 flex justify-between items-center text-xs text-slate-600">
            <span>Page {page} of {totalPages}</span>
            <div className="space-x-2">
              <button disabled={page === 1} onClick={() => setPage(value => value - 1)} className="px-3 py-1.5 border rounded-lg bg-white disabled:opacity-40">Prev</button>
              <button disabled={page === totalPages} onClick={() => setPage(value => value + 1)} className="px-3 py-1.5 border rounded-lg bg-white disabled:opacity-40">Next</button>
            </div>
          </div>
        </div>

        <div className="xl:col-span-2 bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-bold text-slate-800">{selectedWarehouse ? `${selectedWarehouse.name} Stock` : 'Warehouse Stock'}</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedWarehouse
                    ? `${stock.reduce((s, i) => s + Number(i.quantity || 0), 0)} total units across ${stock.length} product(s)`
                    : 'Select a warehouse to view stock'}
                </p>
              </div>
              {selectedWarehouse && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => navigate('/admin/inventory/transfers')}
                    className="px-2.5 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg"
                  >
                    ⇄ Transfer
                  </button>
                  <button
                    type="button"
                    onClick={exportWarehouseStockCSV}
                    className="px-2.5 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg"
                  >
                    Export CSV
                  </button>
                </div>
              )}
            </div>
            {selectedWarehouse && stock.length > 0 && (
              <input
                type="text"
                value={stockSearch}
                onChange={(e) => setStockSearch(e.target.value)}
                placeholder="Filter stock by product or SKU..."
                className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg outline-none focus:border-emerald-500"
              />
            )}
          </div>
          <div className="max-h-[460px] overflow-y-auto">
            {stockLoading ? (
              <div className="p-8 text-center text-sm text-slate-500">Loading stock...</div>
            ) : selectedWarehouse ? stock.length ? (
              stock
                .filter((item) => !stockSearch.trim() || `${item.product?.name || ''} ${item.product?.sku || ''}`.toLowerCase().includes(stockSearch.trim().toLowerCase()))
                .map(item => {
                  const isLow = Number(item.quantity || 0) <= Number(item.product?.minimumStock || 0);
                  const val = Number(item.quantity || 0) * Number(item.product?.purchasePrice || 0);
                  return (
                    <div key={item._id} className="p-3.5 border-b border-slate-100 flex justify-between items-center hover:bg-slate-50/70">
                      <div>
                        <p className="font-semibold text-sm text-slate-800">{item.product?.name}</p>
                        <p className="text-xs text-slate-400 font-mono">
                          {item.product?.sku} · Cost ₹{val.toLocaleString('en-IN')}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className={`font-bold text-sm ${isLow ? 'text-amber-600' : 'text-emerald-700'}`}>
                          {item.quantity} {item.product?.unit || 'pcs'}
                        </span>
                        {isLow && <p className="text-[10px] font-semibold text-amber-600">Low stock</p>}
                      </div>
                    </div>
                  );
                })
            ) : (
              <div className="p-8 text-center text-sm text-slate-400">No stock in this warehouse</div>
            ) : (
              <div className="p-8 text-center text-sm text-slate-400">Select a warehouse</div>
            )}
          </div>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md border border-slate-100">
            <div className="p-5 border-b border-slate-100 flex justify-between items-center">
              <h2 className="text-lg font-bold text-slate-800">{editId ? 'Edit Warehouse' : 'Add Warehouse'}</h2>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 text-xl">&times;</button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Name *</label>
                  <input required value={formData.name} onChange={event => setFormData({...formData, name: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Code *</label>
                  <input required value={formData.code} onChange={event => setFormData({...formData, code: event.target.value.toUpperCase()})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Type</label>
                <select value={formData.type} onChange={event => setFormData({...formData, type: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                  <option value="main">Main Warehouse</option>
                  <option value="branch">Branch</option>
                  <option value="godown">Godown</option>
                  <option value="store">Store</option>
                  <option value="transit">Transit</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Address</label>
                <textarea value={formData.address} onChange={event => setFormData({...formData, address: event.target.value})} rows="3" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" checked={formData.isPrimary} onChange={event => setFormData({...formData, isPrimary: event.target.checked})} />
                  Primary warehouse
                </label>
                <select value={formData.status} onChange={event => setFormData({...formData, status: event.target.value})} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-semibold text-slate-600">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-[#10B981] text-white rounded-lg text-sm font-semibold">{editId ? 'Update' : 'Create'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4" onClick={() => !deleting && setDeleteTarget(null)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-slate-900 text-center">Delete Warehouse?</h3>
            <p className="text-sm text-slate-500 text-center mt-1.5 mb-6">
              Are you sure you want to delete <span className="font-semibold text-slate-800">"{deleteTarget.name}"</span>?
            </p>
            <div className="flex gap-3">
              <button type="button" disabled={deleting} onClick={() => setDeleteTarget(null)} className="flex-1 py-2.5 text-sm font-semibold text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50">
                Cancel
              </button>
              <button type="button" disabled={deleting} onClick={handleConfirmDelete} className="flex-1 py-2.5 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl disabled:opacity-60">
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WarehouseManagement;
