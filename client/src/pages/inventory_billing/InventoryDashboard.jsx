import React, { useState, useEffect } from 'react';
import axios from '../../context/axios';
import { toast } from 'react-toastify';
import { useNavigate } from 'react-router-dom';

const InventoryDashboard = () => {
  const navigate = useNavigate();
  const [logs, setLogs] = useState([]);
  const [lowStock, setLowStock] = useState([]);
  const [outOfStock, setOutOfStock] = useState([]);
  const [summary, setSummary] = useState({
    totalProducts: 0,
    totalUnits: 0,
    purchaseStockValue: 0,
    sellingStockValue: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
    movementToday: 0
  });
  const [logPage, setLogPage] = useState(1);
  const [logPagination, setLogPagination] = useState({ total: 0, pages: 1 });
  const [logFilters, setLogFilters] = useState({ type: '', dateFrom: '', dateTo: '' });
  const [loadingLogs, setLoadingLogs] = useState(false);
  
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [adjustData, setAdjustData] = useState({ productId: '', newStockLevel: 0, notes: '' });
  const [products, setProducts] = useState([]);

  useEffect(() => {
    fetchInventoryData(1);
  }, []);

  const fetchInventoryData = async (targetPage = logPage) => {
    try {
      setLoadingLogs(true);
      const params = new URLSearchParams({
        page: String(targetPage),
        limit: '10'
      });
      if (logFilters.type) params.set('type', logFilters.type);
      if (logFilters.dateFrom) params.set('dateFrom', logFilters.dateFrom);
      if (logFilters.dateTo) params.set('dateTo', logFilters.dateTo);

      const [logsRes, lowRes, outRes, prodRes, summaryRes] = await Promise.all([
        axios.get(`/inventory/logs?${params.toString()}`, { withCredentials: true }),
        axios.get('/inventory/low-stock', { withCredentials: true }),
        axios.get('/inventory/out-of-stock', { withCredentials: true }),
        axios.get('/products?status=active&limit=100', { withCredentials: true }),
        axios.get('/inventory/summary', { withCredentials: true })
      ]);
      setLogs(logsRes.data.data);
      setLogPagination(logsRes.data.pagination);
      setLogPage(logsRes.data.pagination?.page || targetPage);
      setLowStock(lowRes.data.data);
      setOutOfStock(outRes.data.data);
      setProducts(prodRes.data.data);
      setSummary(summaryRes.data.data);
    } catch (err) {
      toast.error('Failed to load inventory data');
    } finally {
      setLoadingLogs(false);
    }
  };

  const resetLogFilters = () => {
    setLogFilters({ type: '', dateFrom: '', dateTo: '' });
    fetchInventoryDataWithFilters({ type: '', dateFrom: '', dateTo: '' }, 1);
  };

  const fetchInventoryDataWithFilters = async (filters, targetPage = 1) => {
    try {
      setLoadingLogs(true);
      const params = new URLSearchParams({ page: String(targetPage), limit: '10' });
      if (filters.type) params.set('type', filters.type);
      if (filters.dateFrom) params.set('dateFrom', filters.dateFrom);
      if (filters.dateTo) params.set('dateTo', filters.dateTo);
      const res = await axios.get(`/inventory/logs?${params.toString()}`, { withCredentials: true });
      setLogs(res.data.data);
      setLogPagination(res.data.pagination);
      setLogPage(res.data.pagination?.page || targetPage);
    } catch (err) {
      toast.error('Failed to filter stock movements');
    } finally {
      setLoadingLogs(false);
    }
  };

  const exportLogs = () => {
    if (!logs.length) {
      toast.warning('No movement data to export');
      return;
    }
    const rows = [
      ['Date', 'Product', 'SKU', 'Type', 'Quantity', 'Previous Stock', 'Final Stock', 'Notes'],
      ...logs.map(log => [
        new Date(log.createdAt).toISOString(),
        log.product?.name || '',
        log.product?.sku || '',
        log.type,
        log.quantity,
        log.previousStock,
        log.newStock,
        log.notes || ''
      ])
    ];
    const csv = rows.map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `inventory-movement-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleAdjustStock = async (e) => {
    e.preventDefault();
    try {
      await axios.post('/inventory/adjust', adjustData, { withCredentials: true });
      toast.success('Stock adjusted successfully');
      setIsAdjustModalOpen(false);
      setAdjustData({ productId: '', newStockLevel: 0, notes: '' });
      fetchInventoryData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Adjustment failed');
    }
  };

  return (
    <div className="p-4 md:p-6 bg-slate-50 min-h-screen font-['Urbanist',sans-serif]">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-emerald-50 border border-emerald-100 rounded-xl flex items-center justify-center">
            <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" /></svg>
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Inventory Dashboard</h1>
            <p className="text-slate-500 text-[13px] mt-1 font-medium">Real-time stock levels, low-stock alerts, and movement logs</p>
          </div>
        </div>
        <button 
          onClick={() => setIsAdjustModalOpen(true)} 
          className="bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-lg font-semibold text-sm flex items-center gap-2 transition-all shadow-sm"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
          </svg>
          Adjust Stock
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Active Products</p>
          <p className="text-2xl font-bold text-slate-900 mt-2">{summary.totalProducts.toLocaleString()}</p>
          <p className="text-xs text-slate-500 mt-1">{summary.totalUnits.toLocaleString()} units in stock</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Stock Cost</p>
          <p className="text-2xl font-bold text-slate-900 mt-2">₹{summary.purchaseStockValue.toLocaleString()}</p>
          <p className="text-xs text-slate-500 mt-1">Based on purchase price</p>
        </div>
        <div className="bg-white border border-amber-200 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">Low Stock</p>
          <p className="text-2xl font-bold text-amber-700 mt-2">{summary.lowStockCount}</p>
          <p className="text-xs text-amber-600 mt-1">{summary.movementToday} movements today</p>
        </div>
        <div className="bg-white border border-rose-200 rounded-xl p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-rose-700">Out of Stock</p>
          <p className="text-2xl font-bold text-rose-700 mt-2">{summary.outOfStockCount}</p>
          <p className="text-xs text-rose-600 mt-1">Requires immediate reorder</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        {/* Out of stock alerts */}
        <div className="bg-white border border-rose-200 p-5 rounded-xl shadow-sm">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-rose-100">
            <h2 className="text-rose-700 font-bold text-base sm:text-lg flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span> Out of Stock ({outOfStock.length})
            </h2>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">Critical</span>
          </div>
          <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
            {outOfStock.length === 0 ? (
              <p className="text-sm font-medium text-slate-400 text-center py-4">All products are in stock.</p>
            ) : (
              <ul className="space-y-2">
                {outOfStock.map(p => (
                  <li key={p._id} className="text-sm font-medium text-slate-800 flex justify-between items-center bg-rose-50/50 p-2.5 rounded-lg border border-rose-100">
                    <span className="font-semibold text-slate-800">{p.name}</span>
                    <span className="text-xs font-bold text-rose-600 bg-white px-2 py-0.5 rounded border border-rose-200">0 {p.unit}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Low stock alerts */}
        <div className="bg-white border border-amber-200 p-5 rounded-xl shadow-sm flex flex-col h-full">
          <div className="flex justify-between items-center mb-4 pb-2 border-b border-amber-100">
            <h2 className="text-amber-800 font-bold text-base sm:text-lg flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span> Low Stock Alerts ({lowStock.length})
            </h2>
            {lowStock.length > 0 && (
              <button 
                onClick={() => navigate('/admin/purchase/bills', { state: { reorderItems: lowStock } })}
                className="bg-amber-500 hover:bg-amber-600 text-white px-3 py-1 rounded-lg text-xs font-semibold shadow-sm transition-colors"
              >
                1-Click Restock All
              </button>
            )}
          </div>
          <div className="flex-1 overflow-y-auto pr-1 max-h-48">
            {lowStock.length === 0 ? (
              <p className="text-sm font-medium text-slate-400 text-center py-4">No low stock items.</p>
            ) : (
              <ul className="space-y-2">
                {lowStock.map(p => {
                  const deficit = Math.max((p.minimumStock - p.currentStock), 10);
                  return (
                    <li key={p._id} className="text-sm font-medium text-slate-800 flex justify-between items-center bg-amber-50/40 p-2.5 rounded-lg border border-amber-100">
                      <div>
                        <span className="font-semibold text-slate-800">{p.name}</span>
                        <div className="text-xs text-amber-700 mt-0.5 font-medium">Current: {p.currentStock} {p.unit} | Min: {p.minimumStock}</div>
                      </div>
                      <button 
                        onClick={() => navigate('/admin/purchase/bills', { state: { reorderItems: [p] } })}
                        className="bg-white text-slate-700 border border-slate-200 px-2.5 py-1 rounded text-xs font-semibold hover:bg-slate-50 transition-all shadow-xs flex gap-1 items-center"
                      >
                        Restock +{deficit}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-white">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
            <div>
              <h2 className="font-bold text-base text-slate-800">Stock Movement</h2>
              <p className="text-xs text-slate-500 mt-1">{logPagination.total.toLocaleString()} movements found</p>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Movement</label>
                <select
                  value={logFilters.type}
                  onChange={e => setLogFilters(prev => ({ ...prev, type: e.target.value }))}
                  className="h-9 px-3 text-xs border border-slate-200 rounded-lg bg-white outline-none focus:border-emerald-500"
                >
                  <option value="">All types</option>
                  <option value="purchase">Purchase</option>
                  <option value="sale">Sale</option>
                  <option value="adjustment">Adjustment</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">From</label>
                <input
                  type="date"
                  value={logFilters.dateFrom}
                  onChange={e => setLogFilters(prev => ({ ...prev, dateFrom: e.target.value }))}
                  className="h-9 px-2 text-xs border border-slate-200 rounded-lg outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">To</label>
                <input
                  type="date"
                  value={logFilters.dateTo}
                  onChange={e => setLogFilters(prev => ({ ...prev, dateTo: e.target.value }))}
                  className="h-9 px-2 text-xs border border-slate-200 rounded-lg outline-none focus:border-emerald-500"
                />
              </div>
              <button
                onClick={() => fetchInventoryDataWithFilters(logFilters, 1)}
                className="h-9 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold"
              >
                Apply
              </button>
              <button
                onClick={resetLogFilters}
                className="h-9 px-3 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-lg text-xs font-semibold"
              >
                Reset
              </button>
              <button
                onClick={exportLogs}
                className="h-9 px-3 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-lg text-xs font-semibold"
              >
                Export
              </button>
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 text-xs font-semibold uppercase tracking-wider">
                <th className="px-4 py-3.5 font-semibold">Date</th>
                <th className="px-4 py-3.5 font-semibold">Product</th>
                <th className="px-4 py-3.5 font-semibold">Type</th>
                <th className="px-4 py-3.5 font-semibold">Qty Change</th>
                <th className="px-4 py-3.5 font-semibold">Final Stock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loadingLogs && (
                <tr>
                  <td colSpan="5" className="p-8 text-center text-sm font-medium text-slate-400">Loading stock movements...</td>
                </tr>
              )}
              {logs.map((log) => (
                <tr key={log._id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="px-4 py-3.5 text-xs sm:text-sm text-slate-500">{new Date(log.createdAt).toLocaleString()}</td>
                  <td className="px-4 py-3.5 font-semibold text-slate-800">{log.product?.name}</td>
                  <td className="px-4 py-3.5">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${log.type === 'sale' ? 'bg-rose-50 text-rose-700 border border-rose-200' : log.type === 'purchase' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}`}>
                      {log.type}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 font-bold text-sm text-slate-800">{log.quantity > 0 ? `+${log.quantity}` : log.quantity}</td>
                  <td className="px-4 py-3.5 font-semibold text-slate-700 text-sm">{log.newStock}</td>
                </tr>
              ))}
              {!loadingLogs && logs.length === 0 && (
                <tr>
                  <td colSpan="5" className="p-8 text-center text-sm font-medium text-slate-400">No stock movements found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/40 flex justify-between items-center">
          <p className="text-xs font-medium text-slate-500">
            Page {logPage} of {logPagination.pages || 1}
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => fetchInventoryDataWithFilters(logFilters, Math.max(1, logPage - 1))}
              disabled={logPage <= 1 || loadingLogs}
              className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold bg-white disabled:opacity-40"
            >
              Previous
            </button>
            <button
              onClick={() => fetchInventoryDataWithFilters(logFilters, Math.min(logPagination.pages || 1, logPage + 1))}
              disabled={logPage >= (logPagination.pages || 1) || loadingLogs}
              className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-semibold bg-white disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {isAdjustModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden border border-slate-100 animate-fade-in">
            <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <h2 className="text-lg font-bold text-slate-800">Manual Stock Adjustment</h2>
              <button onClick={() => setIsAdjustModalOpen(false)} className="text-slate-400 hover:text-slate-600 text-lg font-bold">&times;</button>
            </div>
            <form onSubmit={handleAdjustStock} className="p-5 space-y-4">
              <div>
                <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">Select Product *</label>
                <select required value={adjustData.productId} onChange={e=>setAdjustData({...adjustData, productId:e.target.value})} className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-[#10B981]/20 focus:border-[#10B981] text-slate-800 bg-white">
                  <option value="">-- Choose Product --</option>
                  {products.map(p => <option key={p._id} value={p._id}>{p.name} (Current: {p.currentStock})</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">New Final Stock Level *</label>
                <input type="number" required min="0" value={adjustData.newStockLevel} onChange={e=>setAdjustData({...adjustData, newStockLevel:Number(e.target.value)})} className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-[#10B981]/20 focus:border-[#10B981] text-slate-800" />
              </div>
              <div>
                <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">Adjustment Notes *</label>
                <textarea required value={adjustData.notes} onChange={e=>setAdjustData({...adjustData, notes:e.target.value})} className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-[#10B981]/20 focus:border-[#10B981] text-slate-800" placeholder="Reason for adjustment" rows="2"></textarea>
              </div>
              <div className="flex justify-end space-x-3 pt-4 border-t border-slate-100">
                <button type="button" onClick={()=>setIsAdjustModalOpen(false)} className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors">Cancel</button>
                <button type="submit" className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-sm font-semibold shadow-sm transition-colors">Apply Adjustment</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
export default InventoryDashboard;
