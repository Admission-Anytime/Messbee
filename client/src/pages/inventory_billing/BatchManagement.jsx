import { loadProducts } from '../../services/inventoryApi';
import React, { useEffect, useState } from 'react';
import axios from '../../context/axios';
import { toast } from 'react-toastify';

const emptyForm = {
  product: '',
  warehouse: '',
  batchNumber: '',
  manufacturingDate: '',
  expiryDate: '',
  quantity: 0,
  purchasePrice: 0
};

const BatchManagement = () => {
  const [batches, setBatches] = useState([]);
  const [products, setProducts] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [summary, setSummary] = useState({ expired: 0, expiring30: 0, expiring60: 0, expiring90: 0 });
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [expiryWithin, setExpiryWithin] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [adjustModal, setAdjustModal] = useState(null); // { batch, quantity }
  const [adjusting, setAdjusting] = useState(false);
  const [formData, setFormData] = useState(emptyForm);

  const fetchData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (search) params.set('search', search);
      if (expiryWithin) params.set('expiryWithin', expiryWithin);
      const [batchRes, productRes, warehouseRes, summaryRes] = await Promise.all([
        axios.get(`/batches?${params.toString()}`, { withCredentials: true }),
        loadProducts(),
        axios.get('/warehouses?limit=100&status=active', { withCredentials: true }),
        axios.get('/batches/expiry-summary', { withCredentials: true })
      ]);
      setBatches(batchRes.data?.data || []);
      setTotalPages(batchRes.data?.pagination?.pages || 1);
      setProducts(productRes);
      setWarehouses(warehouseRes.data?.data || []);
      setSummary(summaryRes.data?.data || summary);
    } catch (error) {
      toast.error('Failed to load batch inventory');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [search, expiryWithin, page]);

  const handleSubmit = async event => {
    event.preventDefault();
    if (!formData.product) return toast.warning('Select a product');
    if (!formData.warehouse) return toast.warning('Select a warehouse');
    if (!formData.batchNumber.trim()) return toast.warning('Enter batch number');
    try {
      await axios.post('/batches', formData, { withCredentials: true });
      toast.success('Batch created');
      setModalOpen(false);
      setFormData(emptyForm);
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to create batch');
    }
  };

  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    if (!adjustModal?.batch) return;
    const quantity = Number(adjustModal.quantity);
    if (!Number.isInteger(quantity) || quantity < 0) return toast.error('Quantity must be a whole number');
    setAdjusting(true);
    try {
      await axios.put(`/batches/${adjustModal.batch._id}/adjust`, { quantity }, { withCredentials: true });
      toast.success('Batch quantity updated');
      setAdjustModal(null);
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to adjust batch');
    } finally {
      setAdjusting(false);
    }
  };

  const getExpiryStatus = batch => {
    if (!batch.expiryDate) return { label: 'No expiry', className: 'bg-slate-100 text-slate-600' };
    const expiry = new Date(batch.expiryDate);
    const now = new Date();
    if (expiry < now) return { label: 'Expired', className: 'bg-rose-50 text-rose-700 border border-rose-200' };
    const days = Math.ceil((expiry - now) / 86400000);
    if (days <= 30) return { label: `${days} days`, className: 'bg-amber-50 text-amber-700 border border-amber-200' };
    return { label: expiry.toLocaleDateString(), className: 'bg-emerald-50 text-emerald-700 border border-emerald-200' };
  };

  return (
    <div className="p-4 md:p-6 bg-slate-50 min-h-screen font-['Urbanist',sans-serif]">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-emerald-50 border border-emerald-100 rounded-xl flex items-center justify-center">
            <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
            </svg>
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Batch & Expiry</h1>
            <p className="text-slate-500 text-[13px] mt-1 font-medium">Track batch quantities, manufacturing and expiry dates</p>
          </div>
        </div>
        <button onClick={() => setModalOpen(true)} className="bg-[#10B981] hover:bg-[#059669] text-white px-4 py-2 rounded-lg font-semibold text-sm shadow-sm">
          + Add Batch
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[
          ['Expired', summary.expired, 'rose'],
          ['Next 30 Days', summary.expiring30, 'amber'],
          ['31-60 Days', summary.expiring60, 'blue'],
          ['61-90 Days', summary.expiring90, 'emerald']
        ].map(([label, value, color]) => (
          <div key={label} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
            <p className={`text-2xl font-bold mt-2 text-${color}-600`}>{value}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row gap-3">
          <input
            value={search}
            onChange={event => { setSearch(event.target.value); setPage(1); }}
            placeholder="Search batch number..."
            className="w-full sm:w-72 px-4 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-emerald-500"
          />
          <select
            value={expiryWithin}
            onChange={event => { setExpiryWithin(event.target.value); setPage(1); }}
            className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
          >
            <option value="">All expiry dates</option>
            <option value="30">Expiring in 30 days</option>
            <option value="60">Expiring in 60 days</option>
            <option value="90">Expiring in 90 days</option>
          </select>
        </div>
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading batches...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-600">
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Batch</th>
                  <th className="px-4 py-3">Warehouse</th>
                  <th className="px-4 py-3">Quantity</th>
                  <th className="px-4 py-3">Expiry</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batches.map(batch => {
                  const expiry = getExpiryStatus(batch);
                  return (
                    <tr key={batch._id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-sm text-slate-800">{batch.product?.name}</div>
                        <div className="text-xs text-slate-400">{batch.product?.sku}</div>
                      </td>
                      <td className="px-4 py-3 text-sm font-mono font-semibold text-slate-700">{batch.batchNumber}</td>
                      <td className="px-4 py-3 text-sm text-slate-600">{batch.warehouse?.name}</td>
                      <td className="px-4 py-3 text-sm font-bold text-slate-800">{batch.quantity} {batch.product?.unit || 'pcs'}</td>
                      <td className="px-4 py-3"><span className={`px-2 py-1 rounded-full text-xs font-semibold ${expiry.className}`}>{expiry.label}</span></td>
                      <td className="px-4 py-3 text-right">
                        <button onClick={() => setAdjustModal({ batch, quantity: String(batch.quantity ?? 0) })} className="text-sm font-semibold text-blue-600 px-2 py-1 hover:bg-blue-50 rounded">Adjust</button>
                      </td>
                    </tr>
                  );
                })}
                {!batches.length && (
                  <tr><td colSpan="6" className="p-8 text-center text-sm text-slate-400">No batches found</td></tr>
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

      {modalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg border border-slate-100">
            <div className="p-5 border-b border-slate-100 flex justify-between items-center">
              <h2 className="text-lg font-bold text-slate-800">Add Batch</h2>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 text-xl">&times;</button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Product *</label>
                  <select required value={formData.product} onChange={event => setFormData({...formData, product: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                    <option value="">Select product</option>
                    {products.map(product => <option key={product._id} value={product._id}>{product.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Warehouse *</label>
                  <select required value={formData.warehouse} onChange={event => setFormData({...formData, warehouse: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                    <option value="">Select warehouse</option>
                    {warehouses.map(warehouse => <option key={warehouse._id} value={warehouse._id}>{warehouse.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Batch Number *</label>
                  <input required value={formData.batchNumber} onChange={event => setFormData({...formData, batchNumber: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Quantity *</label>
                  <input type="number" min="0" required value={formData.quantity} onChange={event => setFormData({...formData, quantity: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Manufacturing Date</label>
                  <input type="date" value={formData.manufacturingDate} onChange={event => setFormData({...formData, manufacturingDate: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Expiry Date</label>
                  <input type="date" value={formData.expiryDate} onChange={event => setFormData({...formData, expiryDate: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Purchase Price</label>
                <input type="number" min="0" value={formData.purchasePrice} onChange={event => setFormData({...formData, purchasePrice: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
              </div>
              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-semibold text-slate-600">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-[#10B981] text-white rounded-lg text-sm font-semibold">Create Batch</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {adjustModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4" onClick={() => !adjusting && setAdjustModal(null)}>
          <form onSubmit={handleAdjustSubmit} onClick={(e) => e.stopPropagation()} className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Adjust Batch Quantity</h3>
            <p className="text-xs text-slate-500">Batch: <span className="font-mono font-semibold text-slate-700">{adjustModal.batch.batchNumber}</span></p>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Final Quantity *</label>
              <input
                autoFocus
                type="number"
                min="0"
                step="1"
                required
                value={adjustModal.quantity}
                onChange={(e) => setAdjustModal({ ...adjustModal, quantity: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl outline-none focus:border-emerald-500"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" disabled={adjusting} onClick={() => setAdjustModal(null)} className="px-4 py-2 text-xs font-semibold text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50">
                Cancel
              </button>
              <button type="submit" disabled={adjusting} className="px-4 py-2 text-xs font-semibold text-white bg-[#10B981] hover:bg-[#059669] rounded-xl disabled:opacity-60">
                {adjusting ? 'Updating...' : 'Update Quantity'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default BatchManagement;
