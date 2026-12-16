import { loadProducts } from '../../services/inventoryApi';
import React, { useEffect, useState } from 'react';
import axios from '../../context/axios';
import { toast } from 'react-toastify';

const StockCount = () => {
  const [counts, setCounts] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmCountAction, setConfirmCountAction] = useState(null); // { mode: 'post' | 'cancel', count }
  const [confirmingCount, setConfirmingCount] = useState(false);
  const [formData, setFormData] = useState({
    warehouse: '',
    countDate: new Date().toISOString().slice(0, 10),
    type: 'cycle',
    status: 'draft',
    notes: '',
    items: []
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (search) params.set('search', search);
      if (status) params.set('status', status);
      const [countRes, warehouseRes, productRes] = await Promise.all([
        axios.get(`/stock-counts?${params.toString()}`, { withCredentials: true }),
        axios.get('/warehouses?limit=100&status=active', { withCredentials: true }),
        loadProducts()
      ]);
      setCounts(countRes.data?.data || []);
      setTotalPages(countRes.data?.pagination?.pages || 1);
      setWarehouses(warehouseRes.data?.data || []);
      setProducts(productRes);
    } catch (error) {
      toast.error('Failed to load stock counts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [page, search, status]);

  const addProduct = productId => {
    if (!productId || formData.items.some(item => item.product === productId)) return;
    setFormData({
      ...formData,
      items: [...formData.items, { product: productId, countedQuantity: 0, notes: '' }]
    });
  };

  const updateItem = (index, field, value) => {
    const items = [...formData.items];
    items[index] = { ...items[index], [field]: value };
    setFormData({ ...formData, items });
  };

  const handleSubmit = async event => {
    event.preventDefault();
    if (!formData.warehouse) return toast.warning('Select a warehouse');
    if (formData.items.length === 0) return toast.warning('Add at least one product');
    try {
      await axios.post('/stock-counts', formData, { withCredentials: true });
      toast.success('Stock count created');
      setModalOpen(false);
      setFormData({
        warehouse: '',
        countDate: new Date().toISOString().slice(0, 10),
        type: 'cycle',
        status: 'draft',
        notes: '',
        items: []
      });
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to create stock count');
    }
  };

  const executeCountConfirm = async () => {
    if (!confirmCountAction?.count) return;
    const { mode, count } = confirmCountAction;
    setConfirmingCount(true);
    try {
      if (mode === 'post') {
        await axios.post(`/stock-counts/${count._id}/post`, {}, { withCredentials: true });
        toast.success('Stock count posted');
      } else {
        await axios.post(`/stock-counts/${count._id}/cancel`, {}, { withCredentials: true });
        toast.success('Stock count cancelled');
      }
      setConfirmCountAction(null);
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || `Failed to ${mode} stock count`);
    } finally {
      setConfirmingCount(false);
    }
  };

  const statusClass = value => ({
    draft: 'bg-slate-100 text-slate-600',
    in_progress: 'bg-amber-50 text-amber-700 border border-amber-200',
    posted: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    cancelled: 'bg-rose-50 text-rose-700 border border-rose-200'
  }[value] || 'bg-slate-100 text-slate-600');

  const varianceSummary = count => {
    const items = count.items || [];
    const gain = items.reduce((sum, item) => sum + Math.max(item.variance || 0, 0), 0);
    const loss = items.reduce((sum, item) => sum + Math.abs(Math.min(item.variance || 0, 0)), 0);
    return { gain, loss };
  };

  return (
    <div className="p-4 md:p-6 bg-slate-50 min-h-screen font-['Urbanist',sans-serif]">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-emerald-50 border border-emerald-100 rounded-xl flex items-center justify-center">
            <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
            </svg>
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Stock Count</h1>
            <p className="text-slate-500 text-[13px] mt-1 font-medium">Physical counts, cycle counts and stock variance posting</p>
          </div>
        </div>
        <button onClick={() => setModalOpen(true)} className="bg-[#10B981] hover:bg-[#059669] text-white px-4 py-2 rounded-lg font-semibold text-sm shadow-sm">
          + New Stock Count
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row gap-3">
          <input value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} placeholder="Search count number..." className="w-full sm:w-72 px-4 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-emerald-500" />
          <select value={status} onChange={event => { setStatus(event.target.value); setPage(1); }} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
            <option value="">All statuses</option>
            <option value="draft">Draft</option>
            <option value="in_progress">In Progress</option>
            <option value="posted">Posted</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading stock counts...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-600">
                  <th className="px-4 py-3">Count</th>
                  <th className="px-4 py-3">Warehouse</th>
                  <th className="px-4 py-3">Products</th>
                  <th className="px-4 py-3">Variance</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {counts.map(count => {
                  const variance = varianceSummary(count);
                  return (
                    <tr key={count._id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-sm text-slate-800 font-mono">{count.countNumber}</div>
                        <div className="text-xs text-slate-400">{count.type} • {new Date(count.countDate).toLocaleDateString()}</div>
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-700">{count.warehouse?.name}</td>
                      <td className="px-4 py-3 text-sm text-slate-600">{count.items?.length || 0} lines</td>
                      <td className="px-4 py-3 text-xs">
                        <span className="text-emerald-700 font-semibold">+{variance.gain}</span>
                        <span className="text-slate-300 mx-2">/</span>
                        <span className="text-rose-700 font-semibold">-{variance.loss}</span>
                      </td>
                      <td className="px-4 py-3"><span className={`px-2 py-1 rounded-full text-xs font-semibold ${statusClass(count.status)}`}>{count.status.replace('_', ' ')}</span></td>
                      <td className="px-4 py-3 text-right space-x-2">
                        {['draft', 'in_progress'].includes(count.status) && (
                          <button onClick={() => setConfirmCountAction({ mode: 'post', count })} className="text-sm font-semibold text-emerald-700 px-2 py-1 hover:bg-emerald-50 rounded">Post</button>
                        )}
                        {!['posted', 'cancelled'].includes(count.status) && (
                          <button onClick={() => setConfirmCountAction({ mode: 'cancel', count })} className="text-sm font-semibold text-rose-600 px-2 py-1 hover:bg-rose-50 rounded">Cancel</button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {!counts.length && (
                  <tr><td colSpan="6" className="p-8 text-center text-sm text-slate-400">No stock counts found</td></tr>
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
          <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto border border-slate-100">
            <div className="p-5 border-b border-slate-100 flex justify-between items-center sticky top-0 bg-white z-10">
              <h2 className="text-lg font-bold text-slate-800">Create Stock Count</h2>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 text-xl">&times;</button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Warehouse *</label>
                  <select required value={formData.warehouse} onChange={event => setFormData({...formData, warehouse: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                    <option value="">Select warehouse</option>
                    {warehouses.map(warehouse => <option key={warehouse._id} value={warehouse._id}>{warehouse.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Count Date</label>
                  <input type="date" value={formData.countDate} onChange={event => setFormData({...formData, countDate: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Count Type</label>
                  <select value={formData.type} onChange={event => setFormData({...formData, type: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                    <option value="cycle">Cycle Count</option>
                    <option value="full">Full Count</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Add Product</label>
                <select value="" onChange={event => addProduct(event.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                  <option value="">Select product to count</option>
                  {products.map(product => <option key={product._id} value={product._id}>{product.name} • {product.sku}</option>)}
                </select>
              </div>
              {formData.items.length > 0 && (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="p-3 bg-slate-50 border-b border-slate-200 text-sm font-bold text-slate-800">Count Lines</div>
                  <div className="p-3 space-y-3">
                    {formData.items.map((item, index) => {
                      const product = products.find(value => value._id === item.product);
                      return (
                        <div key={item.product} className="grid grid-cols-1 sm:grid-cols-[1fr_130px_40px] gap-2">
                          <div className="px-3 py-2">
                            <p className="text-sm font-semibold text-slate-800">{product?.name}</p>
                            <p className="text-xs text-slate-400">{product?.sku}</p>
                          </div>
                          <input type="number" min="0" value={item.countedQuantity} onChange={event => updateItem(index, 'countedQuantity', Number(event.target.value))} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" placeholder="Counted qty" />
                          <button type="button" onClick={() => setFormData({...formData, items: formData.items.filter((_, itemIndex) => itemIndex !== index)})} className="text-rose-600">×</button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Notes</label>
                <textarea value={formData.notes} onChange={event => setFormData({...formData, notes: event.target.value})} rows="2" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
              </div>
              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-semibold text-slate-600">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-[#10B981] text-white rounded-lg text-sm font-semibold">Create Count</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmCountAction && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4" onClick={() => !confirmingCount && setConfirmCountAction(null)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-slate-900 text-center">
              {confirmCountAction.mode === 'post' ? 'Post Stock Count?' : 'Cancel Stock Count?'}
            </h3>
            <p className="text-sm text-slate-500 text-center mt-1.5 mb-6">
              {confirmCountAction.mode === 'post'
                ? `Post count ${confirmCountAction.count.countNumber}? Warehouse quantities will be updated.`
                : `Are you sure you want to cancel count ${confirmCountAction.count.countNumber}?`}
            </p>
            <div className="flex gap-3">
              <button type="button" disabled={confirmingCount} onClick={() => setConfirmCountAction(null)} className="flex-1 py-2.5 text-sm font-semibold text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50">
                Back
              </button>
              <button
                type="button"
                disabled={confirmingCount}
                onClick={executeCountConfirm}
                className={`flex-1 py-2.5 text-sm font-semibold text-white rounded-xl ${confirmCountAction.mode === 'post' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'} disabled:opacity-60`}
              >
                {confirmingCount ? 'Processing...' : confirmCountAction.mode === 'post' ? 'Post Count' : 'Cancel Count'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StockCount;
