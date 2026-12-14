import React, { useEffect, useState } from 'react';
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
  const [warehouses, setWarehouses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState(null);
  const [formData, setFormData] = useState(emptyForm);
  const [selectedWarehouse, setSelectedWarehouse] = useState(null);
  const [stock, setStock] = useState([]);
  const [stockLoading, setStockLoading] = useState(false);

  const fetchWarehouses = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`/warehouses?search=${encodeURIComponent(search)}&page=${page}&limit=20`, { withCredentials: true });
      setWarehouses(res.data?.data || []);
      setTotalPages(res.data?.pagination?.pages || 1);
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

  const handleDelete = async warehouse => {
    if (!window.confirm(`Delete "${warehouse.name}"?`)) return;
    try {
      await axios.delete(`/warehouses/${warehouse._id}`, { withCredentials: true });
      toast.success('Warehouse deleted');
      if (selectedWarehouse?._id === warehouse._id) setSelectedWarehouse(null);
      fetchWarehouses();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to delete warehouse');
    }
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

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        <div className="xl:col-span-3 bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200">
            <input
              type="text"
              value={search}
              onChange={event => { setSearch(event.target.value); setPage(1); }}
              placeholder="Search warehouse name or code..."
              className="w-full sm:w-80 px-4 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-emerald-500"
            />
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
                  {warehouses.map(warehouse => (
                    <tr
                      key={warehouse._id}
                      onClick={() => viewStock(warehouse)}
                      className={`cursor-pointer hover:bg-slate-50 ${selectedWarehouse?._id === warehouse._id ? 'bg-emerald-50/50' : ''}`}
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800">{warehouse.name}</div>
                        <div className="text-xs text-slate-400 font-mono mt-0.5">
                          {warehouse.code}{warehouse.isPrimary ? ' • Primary' : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600 capitalize">{warehouse.type}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 rounded-full text-xs font-semibold ${warehouse.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                          {warehouse.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button onClick={event => { event.stopPropagation(); openEdit(warehouse); }} className="text-blue-600 text-sm font-semibold px-2 py-1">Edit</button>
                        {!warehouse.isPrimary && (
                          <button onClick={event => { event.stopPropagation(); handleDelete(warehouse); }} className="text-rose-600 text-sm font-semibold px-2 py-1">Delete</button>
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
          <div className="p-4 border-b border-slate-200">
            <h2 className="font-bold text-slate-800">{selectedWarehouse ? `${selectedWarehouse.name} Stock` : 'Warehouse Stock'}</h2>
            <p className="text-xs text-slate-500 mt-1">{selectedWarehouse ? 'Current product quantities in this location' : 'Select a warehouse to view stock'}</p>
          </div>
          <div className="max-h-[520px] overflow-y-auto">
            {stockLoading ? (
              <div className="p-8 text-center text-sm text-slate-500">Loading stock...</div>
            ) : selectedWarehouse ? stock.length ? (
              stock.map(item => (
                <div key={item._id} className="p-4 border-b border-slate-100 flex justify-between items-center">
                  <div>
                    <p className="font-semibold text-sm text-slate-800">{item.product?.name}</p>
                    <p className="text-xs text-slate-400 font-mono">{item.product?.sku}</p>
                  </div>
                  <span className="font-bold text-slate-800">{item.quantity} {item.product?.unit || 'pcs'}</span>
                </div>
              ))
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
    </div>
  );
};

export default WarehouseManagement;
