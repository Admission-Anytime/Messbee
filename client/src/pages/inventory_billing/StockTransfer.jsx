import { loadProducts } from '../../services/inventoryApi';
import React, { useEffect, useState } from 'react';
import axios from '../../context/axios';
import { toast } from 'react-toastify';

const emptyItem = { product: '', quantity: 1, variant: '', batch: '' };

const StockTransfer = () => {
  const [transfers, setTransfers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmTransferAction, setConfirmTransferAction] = useState(null); // { mode: 'post' | 'cancel', transfer }
  const [confirmingTransfer, setConfirmingTransfer] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [formData, setFormData] = useState({
    fromWarehouse: '',
    toWarehouse: '',
    transferDate: new Date().toISOString().slice(0, 10),
    notes: '',
    status: 'draft',
    items: [emptyItem]
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (search) params.set('search', search);
      if (status) params.set('status', status);
      const [transferRes, warehouseRes, productRes] = await Promise.all([
        axios.get(`/stock-transfers?${params.toString()}`, { withCredentials: true }),
        axios.get('/warehouses?limit=100&status=active', { withCredentials: true }),
        loadProducts()
      ]);
      setTransfers(transferRes.data?.data || []);
      setTotalPages(transferRes.data?.pagination?.pages || 1);
      setWarehouses(warehouseRes.data?.data || []);
      setProducts(productRes);
    } catch (error) {
      toast.error('Failed to load stock transfers');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [page, search, status]);

  const updateItem = (index, field, value) => {
    const items = [...formData.items];
    items[index] = { ...items[index], [field]: value };
    setFormData({ ...formData, items });
  };

  const handleSubmit = async event => {
    event.preventDefault();
    if (!formData.fromWarehouse || !formData.toWarehouse) return toast.warning('Select source and destination warehouses');
    if (formData.fromWarehouse === formData.toWarehouse) return toast.warning('Warehouses must be different');
    if (formData.items.some(item => !item.product || Number(item.quantity) <= 0)) return toast.warning('Add valid transfer products');
    try {
      await axios.post('/stock-transfers', formData, { withCredentials: true });
      toast.success('Stock transfer created');
      setModalOpen(false);
      setFormData({
        fromWarehouse: '',
        toWarehouse: '',
        transferDate: new Date().toISOString().slice(0, 10),
        notes: '',
        status: 'draft',
        items: [emptyItem]
      });
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to create stock transfer');
    }
  };

  const executeTransferConfirm = async () => {
    if (!confirmTransferAction?.transfer) return;
    const { mode, transfer } = confirmTransferAction;
    setConfirmingTransfer(true);
    try {
      if (mode === 'post') {
        await axios.post(`/stock-transfers/${transfer._id}/post`, {}, { withCredentials: true });
        toast.success('Stock transfer posted');
      } else {
        await axios.post(`/stock-transfers/${transfer._id}/${transfer.status === 'posted' ? 'reverse' : 'cancel'}`, {}, { withCredentials: true });
        toast.success(transfer.status === 'posted' ? 'Stock transfer reversed' : 'Stock transfer cancelled');
      }
      setConfirmTransferAction(null);
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Transfer action failed');
    } finally {
      setConfirmingTransfer(false);
    }
  };

  const statusClass = value => ({
    draft: 'bg-slate-100 text-slate-600',
    pending: 'bg-amber-50 text-amber-700 border border-amber-200',
    posted: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    cancelled: 'bg-rose-50 text-rose-700 border border-rose-200'
  }[value] || 'bg-slate-100 text-slate-600');

  return (
    <div className="p-4 md:p-6 bg-slate-50 min-h-screen font-['Urbanist',sans-serif]">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-emerald-50 border border-emerald-100 rounded-xl flex items-center justify-center">
            <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m4 6H8m0 0l4 4m-4-4l4-4" />
            </svg>
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Stock Transfers</h1>
            <p className="text-slate-500 text-[13px] mt-1 font-medium">Move inventory between warehouses with posting and reversal</p>
          </div>
        </div>
        <button onClick={() => setModalOpen(true)} className="bg-[#10B981] hover:bg-[#059669] text-white px-4 py-2 rounded-lg font-semibold text-sm shadow-sm">
          + New Transfer
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row gap-3">
          <input value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} placeholder="Search transfer number..." className="w-full sm:w-72 px-4 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-emerald-500" />
          <select value={status} onChange={event => { setStatus(event.target.value); setPage(1); }} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
            <option value="">All statuses</option>
            <option value="draft">Draft</option>
            <option value="pending">Pending</option>
            <option value="posted">Posted</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading transfers...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-600">
                  <th className="px-4 py-3">Transfer</th>
                  <th className="px-4 py-3">Route</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transfers.map(transfer => (
                  <tr key={transfer._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-sm text-slate-800 font-mono">{transfer.transferNumber}</div>
                      <div className="text-xs text-slate-400">{new Date(transfer.transferDate).toLocaleDateString()}</div>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-700">
                      {transfer.fromWarehouse?.name} <span className="text-slate-400">→</span> {transfer.toWarehouse?.name}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">{transfer.items?.length || 0} products</td>
                    <td className="px-4 py-3"><span className={`px-2 py-1 rounded-full text-xs font-semibold ${statusClass(transfer.status)}`}>{transfer.status}</span></td>
                    <td className="px-4 py-3 text-right space-x-2">
                      {['draft', 'pending'].includes(transfer.status) && (
                        <button onClick={() => setConfirmTransferAction({ mode: 'post', transfer })} className="text-sm font-semibold text-emerald-700 px-2 py-1 hover:bg-emerald-50 rounded">Post</button>
                      )}
                      {['draft', 'pending', 'posted'].includes(transfer.status) && (
                        <button onClick={() => setConfirmTransferAction({ mode: 'cancel', transfer })} className="text-sm font-semibold text-rose-600 px-2 py-1 hover:bg-rose-50 rounded">
                          {transfer.status === 'posted' ? 'Reverse' : 'Cancel'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {!transfers.length && (
                  <tr><td colSpan="5" className="p-8 text-center text-sm text-slate-400">No stock transfers found</td></tr>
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
              <h2 className="text-lg font-bold text-slate-800">Create Stock Transfer</h2>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 text-xl">&times;</button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">From Warehouse *</label>
                  <select required value={formData.fromWarehouse} onChange={event => setFormData({...formData, fromWarehouse: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                    <option value="">Select source</option>
                    {warehouses.map(warehouse => <option key={warehouse._id} value={warehouse._id}>{warehouse.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">To Warehouse *</label>
                  <select required value={formData.toWarehouse} onChange={event => setFormData({...formData, toWarehouse: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                    <option value="">Select destination</option>
                    {warehouses.map(warehouse => <option key={warehouse._id} value={warehouse._id}>{warehouse.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Transfer Date</label>
                  <input type="date" value={formData.transferDate} onChange={event => setFormData({...formData, transferDate: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
                </div>
              </div>
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-3 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
                  <h3 className="text-sm font-bold text-slate-800">Transfer Items</h3>
                  <button type="button" onClick={() => setFormData({...formData, items: [...formData.items, { ...emptyItem }]})} className="text-xs font-semibold text-emerald-700">+ Add Item</button>
                </div>
                <div className="p-3 space-y-3">
                  {formData.items.map((item, index) => (
                    <div key={index} className="grid grid-cols-1 sm:grid-cols-[1fr_120px_40px] gap-2">
                      <select value={item.product} onChange={event => updateItem(index, 'product', event.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                        <option value="">Select product</option>
                        {products.map(product => <option key={product._id} value={product._id}>{product.name} • {product.sku}</option>)}
                      </select>
                      <input type="number" min="1" value={item.quantity} onChange={event => updateItem(index, 'quantity', Number(event.target.value))} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" placeholder="Quantity" />
                      <button type="button" disabled={formData.items.length === 1} onClick={() => setFormData({...formData, items: formData.items.filter((_, itemIndex) => itemIndex !== index)})} className="text-rose-600 disabled:opacity-30">×</button>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Notes</label>
                <textarea value={formData.notes} onChange={event => setFormData({...formData, notes: event.target.value})} rows="2" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="text-xs font-semibold text-slate-700">Initial Status</label>
                <select value={formData.status} onChange={event => setFormData({...formData, status: event.target.value})} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
                  <option value="draft">Draft</option>
                  <option value="pending">Pending approval</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-semibold text-slate-600">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-[#10B981] text-white rounded-lg text-sm font-semibold">Create Transfer</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmTransferAction && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4" onClick={() => !confirmingTransfer && setConfirmTransferAction(null)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-slate-900 text-center">
              {confirmTransferAction.mode === 'post' ? 'Post Stock Transfer?' : confirmTransferAction.transfer.status === 'posted' ? 'Reverse Stock Transfer?' : 'Cancel Stock Transfer?'}
            </h3>
            <p className="text-sm text-slate-500 text-center mt-1.5 mb-6">
              {confirmTransferAction.mode === 'post'
                ? `Post transfer ${confirmTransferAction.transfer.transferNumber}? Stock will move between warehouses.`
                : `Are you sure you want to ${confirmTransferAction.transfer.status === 'posted' ? 'reverse' : 'cancel'} transfer ${confirmTransferAction.transfer.transferNumber}?`}
            </p>
            <div className="flex gap-3">
              <button type="button" disabled={confirmingTransfer} onClick={() => setConfirmTransferAction(null)} className="flex-1 py-2.5 text-sm font-semibold text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50">
                Back
              </button>
              <button
                type="button"
                disabled={confirmingTransfer}
                onClick={executeTransferConfirm}
                className={`flex-1 py-2.5 text-sm font-semibold text-white rounded-xl ${confirmTransferAction.mode === 'post' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'} disabled:opacity-60`}
              >
                {confirmingTransfer ? 'Processing...' : confirmTransferAction.mode === 'post' ? 'Post Transfer' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StockTransfer;
