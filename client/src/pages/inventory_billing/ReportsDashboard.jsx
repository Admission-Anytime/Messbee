import { loadProducts } from '../../services/inventoryApi';
import React, { useState, useEffect } from 'react';
import axios from '../../context/axios';
import { useParams, useNavigate } from 'react-router-dom';
import Chart from 'react-apexcharts';
import { toast } from 'react-toastify';

const ReportsDashboard = () => {
  const { tab } = useParams();
  const navigate = useNavigate();
  const activeTab = tab || 'dashboard';

  const [stats, setStats] = useState({
    monthlySales: 0, monthlyPurchases: 0, netProfit: 0, dailyTrends: [], 
    lowStockAlerts: 0, outOfStockAlerts: 0, totalProducts: 0, totalCustomers: 0, totalSuppliers: 0
  });
  const [salesReport, setSalesReport] = useState([]);
  const [purchaseReport, setPurchaseReport] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reportSearch, setReportSearch] = useState('');
  const [inventoryReport, setInventoryReport] = useState({
    summary: {
      totalProducts: 0,
      totalUnits: 0,
      purchaseValuation: 0,
      sellingValuation: 0,
      lowStockCount: 0,
      outOfStockCount: 0,
      warehouseCount: 0
    },
    inventoryItems: [],
    warehouseSummary: [],
    batchSummary: { expired: [], expiring30: [], expiring60: [], expiring90: [], healthy: [] }
  });

  useEffect(() => {
    fetchDashboardData();
  }, [startDate, endDate]);

  const applyPresetRange = (preset) => {
    const now = new Date();
    const fmt = (d) => d.toISOString().slice(0, 10);
    if (preset === 'all') {
      setStartDate('');
      setEndDate('');
    } else if (preset === 'today') {
      const t = fmt(now);
      setStartDate(t);
      setEndDate(t);
    } else if (preset === 'week') {
      const start = new Date(now);
      start.setDate(now.getDate() - 6);
      setStartDate(fmt(start));
      setEndDate(fmt(now));
    } else if (preset === 'month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      setStartDate(fmt(start));
      setEndDate(fmt(now));
    }
  };

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const dateParams = startDate && endDate ? `?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}` : '';
      const [statsRes, salesRes, purchaseRes, productsRes, inventoryRes] = await Promise.all([
        axios.get('/reports/dashboard', { withCredentials: true }),
        axios.get(`/reports/sales${dateParams}`, { withCredentials: true }),
        axios.get(`/reports/purchases${dateParams}`, { withCredentials: true }),
        loadProducts(true).catch(() => []),
        axios.get('/reports/inventory', { withCredentials: true }).catch(() => ({ data: { data: null } }))
      ]);
      setStats(statsRes.data.data);
      setSalesReport(salesRes.data.data || []);
      setPurchaseReport(purchaseRes.data.data || []);
      setProducts(productsRes);
      if (inventoryRes.data.data) setInventoryReport(inventoryRes.data.data);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load reports data');
    } finally {
      setLoading(false);
    }
  };

  const exportToCSV = (data, filename) => {
    if (!data || !data.length) return toast.info('No data to export');
    const headers = Object.keys(data[0]).join(',');
    const rows = data.map(obj => Object.values(obj).map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','));
    const csvContent = [headers, ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const exportSales = () => {
    const formatted = salesReport.map(item => ({
      'Product Name': item.productInfo?.name,
      'SKU': item.productInfo?.sku,
      'Qty Sold': item.totalQuantitySold,
      'Revenue (INR)': item.totalRevenue,
      'GST Collected (INR)': item.totalGST
    }));
    exportToCSV(formatted, 'sales_report.csv');
  };

  const exportPurchases = () => {
    const formatted = purchaseReport.map(item => ({
      'Product Name': item.productInfo?.name,
      'SKU': item.productInfo?.sku,
      'Qty Purchased': item.totalQuantityPurchased,
      'Amount Spent (INR)': item.totalSpent
    }));
    exportToCSV(formatted, 'purchase_report.csv');
  };

  const exportInventory = () => {
    const formatted = products.map(item => ({
      'Product Name': item.name,
      'SKU': item.sku,
      'Stock Status': item.currentStock <= 0 ? 'Out of Stock' : (item.currentStock <= item.minimumStock ? 'Low Stock' : 'In Stock'),
      'Current Stock': item.currentStock,
      'Purchase Price (INR)': item.purchasePrice,
      'Selling Price (INR)': item.sellingPrice
    }));
    exportToCSV(formatted, 'inventory_report.csv');
  };

  const exportGST = () => {
    const formatted = salesReport.map(item => ({
      'Product Name': item.productInfo?.name,
      'Qty Sold': item.totalQuantitySold,
      'Total Sales (INR)': item.totalRevenue,
      'GST Collected (INR)': item.totalGST || 0
    }));
    exportToCSV(formatted, 'gst_report.csv');
  };

  const renderOverview = () => (
    <>
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        <div className="bg-gradient-to-br from-emerald-600 to-teal-700 p-5 rounded-xl shadow-sm text-white">
          <h3 className="text-emerald-100 text-xs font-semibold uppercase tracking-wider">Net Profit</h3>
          <p className="text-2xl sm:text-3xl font-bold mt-2">₹{(stats.netProfit || 0).toLocaleString()}</p>
        </div>
        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 border-l-4 border-l-blue-500">
          <h3 className="text-slate-500 text-xs font-semibold uppercase tracking-wider">Monthly Sales</h3>
          <p className="text-2xl sm:text-3xl font-bold text-slate-800 mt-2">₹{(stats.monthlySales || 0).toLocaleString()}</p>
        </div>
        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 border-l-4 border-l-emerald-500">
          <h3 className="text-slate-500 text-xs font-semibold uppercase tracking-wider">Monthly Purchases</h3>
          <p className="text-2xl sm:text-3xl font-bold text-slate-800 mt-2">₹{(stats.monthlyPurchases || 0).toLocaleString()}</p>
        </div>
        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 border-l-4 border-l-amber-500 flex justify-between items-center">
          <div>
            <h3 className="text-slate-500 text-xs font-semibold uppercase tracking-wider">Low Stock</h3>
            <p className="text-2xl sm:text-3xl font-bold text-amber-600 mt-2">{stats.lowStockAlerts}</p>
          </div>
          <div>
            <h3 className="text-slate-500 text-xs font-semibold uppercase tracking-wider">Out Stock</h3>
            <p className="text-2xl sm:text-3xl font-bold text-rose-600 mt-2">{stats.outOfStockAlerts}</p>
          </div>
        </div>
        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 border-l-4 border-l-indigo-500">
          <h3 className="text-slate-500 text-xs font-semibold uppercase tracking-wider">Entities</h3>
          <p className="text-xs font-semibold text-slate-700 mt-2">{stats.totalProducts} Products</p>
          <p className="text-xs font-semibold text-slate-700 mt-1">{stats.totalCustomers} Customers</p>
          <p className="text-xs font-semibold text-slate-700 mt-1">{stats.totalSuppliers} Suppliers</p>
        </div>
      </div>

      {/* Analytics Chart */}
      <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 mb-6">
        <h2 className="font-bold text-base text-slate-800 mb-4">Sales & Profit Trends (This Month)</h2>
        <div className="h-[320px]">
          {stats.dailyTrends && stats.dailyTrends.length > 0 ? (
            <Chart
              options={{
                chart: { type: 'area', toolbar: { show: false }, fontFamily: 'Urbanist, sans-serif' },
                colors: ['#3b82f6', '#10b981'],
                dataLabels: { enabled: false },
                stroke: { curve: 'smooth', width: 2 },
                xaxis: { 
                  categories: stats.dailyTrends.map(t => t.date),
                  labels: { style: { colors: '#64748b', fontSize: '12px', fontFamily: 'Urbanist, sans-serif' } }
                },
                yaxis: { labels: { formatter: (val) => `₹${val.toLocaleString()}`, style: { colors: '#64748b', fontSize: '12px', fontFamily: 'Urbanist, sans-serif' } } },
                tooltip: { y: { formatter: (val) => `₹${val.toLocaleString()}` } },
                fill: { type: 'gradient', gradient: { shadeIntensity: 1, opacityFrom: 0.4, opacityTo: 0.05, stops: [0, 90, 100] } },
                legend: { position: 'top', horizontalAlign: 'right', fontFamily: 'Urbanist, sans-serif' }
              }}
              series={[
                { name: 'Revenue', data: stats.dailyTrends.map(t => t.sales) },
                { name: 'Net Profit', data: stats.dailyTrends.map(t => t.profit) }
              ]}
              type="area"
              height="100%"
            />
          ) : (
             <div className="h-full flex items-center justify-center text-sm font-medium text-slate-400">No sales data for this month to chart.</div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Sales Report Table */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
          <div className="p-4 border-b border-slate-100 bg-white flex justify-between items-center">
            <h2 className="font-bold text-base text-slate-800">Top Selling Products</h2>
            <button onClick={exportSales} className="text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 rounded-lg transition-colors">Export CSV</button>
          </div>
          <div className="overflow-x-auto p-4 flex-1">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-slate-600 text-xs font-semibold uppercase tracking-wider border-b border-slate-100 pb-2">
                  <th className="pb-2.5">Product</th>
                  <th className="pb-2.5 text-right">Qty</th>
                  <th className="pb-2.5 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {salesReport.slice(0, 5).map(item => (
                  <tr key={item._id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 font-semibold text-slate-800 text-sm">{item.productInfo?.name}</td>
                    <td className="py-3 text-right text-slate-600 text-sm">{item.totalQuantitySold}</td>
                    <td className="py-3 text-right text-[#10B981] font-bold text-sm">₹{item.totalRevenue.toLocaleString()}</td>
                  </tr>
                ))}
                {salesReport.length === 0 && <tr><td colSpan="3" className="py-6 text-center text-sm font-medium text-slate-400">No sales data</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        {/* Purchase Report Table */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
          <div className="p-4 border-b border-slate-100 bg-white flex justify-between items-center">
            <h2 className="font-bold text-base text-slate-800">Highest Purchase Cost</h2>
            <button onClick={exportPurchases} className="text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 rounded-lg transition-colors">Export CSV</button>
          </div>
          <div className="overflow-x-auto p-4 flex-1">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-slate-600 text-xs font-semibold uppercase tracking-wider border-b border-slate-100 pb-2">
                  <th className="pb-2.5">Product</th>
                  <th className="pb-2.5 text-right">Qty</th>
                  <th className="pb-2.5 text-right">Spent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {purchaseReport.slice(0, 5).map(item => (
                  <tr key={item._id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 font-semibold text-slate-800 text-sm">{item.productInfo?.name}</td>
                    <td className="py-3 text-right text-slate-600 text-sm">{item.totalQuantityPurchased}</td>
                    <td className="py-3 text-right text-rose-600 font-bold text-sm">₹{item.totalSpent.toLocaleString()}</td>
                  </tr>
                ))}
                {purchaseReport.length === 0 && <tr><td colSpan="3" className="py-6 text-center text-sm font-medium text-slate-400">No purchase data</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );

  const q = reportSearch.trim().toLowerCase();
  const filteredSalesReport = salesReport.filter(item =>
    !q || String(item.productInfo?.name || '').toLowerCase().includes(q) || String(item.productInfo?.sku || '').toLowerCase().includes(q)
  );
  const filteredPurchaseReport = purchaseReport.filter(item =>
    !q || String(item.productInfo?.name || '').toLowerCase().includes(q) || String(item.productInfo?.sku || '').toLowerCase().includes(q)
  );

  const renderFilterToolbar = (onExport) => (
    <div className="p-4 border-b border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={reportSearch}
          onChange={(e) => setReportSearch(e.target.value)}
          placeholder="Search product or SKU..."
          className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white outline-none focus:border-emerald-500 w-48"
        />
        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white outline-none focus:border-emerald-500"
          aria-label="Start Date"
        />
        <span className="text-xs text-slate-400">to</span>
        <input
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white outline-none focus:border-emerald-500"
          aria-label="End Date"
        />
        <div className="flex items-center gap-1">
          {[['all', 'All'], ['today', 'Today'], ['week', '7D'], ['month', 'Month']].map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => applyPresetRange(k)}
              className="px-2 py-1 text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 rounded-md transition-colors"
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={fetchDashboardData}
          disabled={loading}
          className="text-xs font-semibold bg-white text-slate-700 hover:bg-slate-100 border border-slate-200 px-3 py-1.5 rounded-lg transition-colors"
        >
          {loading ? 'Loading...' : 'Refresh'}
        </button>
        <button onClick={onExport} className="text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 rounded-lg transition-colors">Export CSV</button>
      </div>
    </div>
  );

  const renderSales = () => {
    const totalQty = filteredSalesReport.reduce((s, r) => s + Number(r.totalQuantitySold || 0), 0);
    const totalRev = filteredSalesReport.reduce((s, r) => s + Number(r.totalRevenue || 0), 0);
    const totalGst = filteredSalesReport.reduce((s, r) => s + Number(r.totalGST || 0), 0);
    const topSales = filteredSalesReport.slice(0, 8);
    const salesChartOptions = {
      chart: { type: 'bar', toolbar: { show: false }, fontFamily: 'Urbanist, sans-serif' },
      colors: ['#10B981', '#3B82F6', '#6366F1', '#F59E0B', '#EC4899', '#14B8A6', '#8B5CF6', '#64748B'],
      plotOptions: { bar: { horizontal: true, distributed: true, borderRadius: 6, barHeight: '28px' } },
      legend: { show: false },
      dataLabels: { enabled: true, formatter: v => `₹${Number(v || 0).toLocaleString()}`, style: { fontSize: '11px', colors: ['#fff'] } },
      xaxis: { categories: topSales.map(i => (i.productInfo?.name || 'Item').slice(0, 18)), labels: { formatter: v => `₹${Number(v || 0).toLocaleString()}`, style: { fontSize: '11px', colors: '#64748B' } } },
      yaxis: { labels: { style: { fontSize: '12px', fontWeight: 600, colors: '#334155' } } },
      tooltip: { y: { formatter: v => `₹${Number(v || 0).toLocaleString()}` } },
      grid: { borderColor: '#F1F5F9' }
    };
    const salesChartSeries = [{ name: 'Revenue', data: topSales.map(i => Number(i.totalRevenue || 0)) }];
    const salesDonutOptions = {
      chart: { type: 'donut', fontFamily: 'Urbanist, sans-serif' },
      labels: topSales.map(i => (i.productInfo?.name || 'Item').slice(0, 18)),
      colors: ['#10B981', '#3B82F6', '#6366F1', '#F59E0B', '#EC4899', '#14B8A6', '#8B5CF6', '#64748B'],
      legend: { position: 'bottom', fontSize: '11px' },
      dataLabels: { enabled: true, formatter: (val) => `${val.toFixed(0)}%` },
      plotOptions: { pie: { donut: { size: '64%', labels: { show: true, total: { show: true, label: 'Revenue', formatter: () => `₹${totalRev.toLocaleString()}` } } } } },
      tooltip: { y: { formatter: v => `₹${Number(v || 0).toLocaleString()}` } }
    };
    const salesDonutSeries = topSales.map(i => Number(i.totalRevenue || 0));

    return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
        <div className="p-4 border-b border-slate-200 bg-white flex flex-wrap justify-between items-center gap-3">
          <div>
            <h2 className="font-bold text-base text-slate-800">Sales Report</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {filteredSalesReport.length} products · {totalQty} units sold · Revenue <strong className="text-emerald-700">₹{totalRev.toLocaleString()}</strong> · GST ₹{totalGst.toLocaleString()}
            </p>
          </div>
        </div>
        {renderFilterToolbar(exportSales)}
        {topSales.length > 0 && (
          <div className="p-4 border-b border-slate-100 bg-white grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-8">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Top Selling Products (Revenue)</p>
              <Chart options={salesChartOptions} series={salesChartSeries} type="bar" height={Math.max(160, topSales.length * 44)} />
            </div>
            <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-100 pt-4 lg:pt-0 lg:pl-4">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Revenue Share</p>
              <Chart options={salesDonutOptions} series={salesDonutSeries} type="donut" height={220} />
            </div>
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 text-xs font-semibold uppercase tracking-wider">
                <th className="px-4 py-3.5">Product Name</th>
                <th className="px-4 py-3.5">SKU</th>
                <th className="px-4 py-3.5 text-right">Qty Sold</th>
                <th className="px-4 py-3.5 text-right">GST Collected</th>
                <th className="px-4 py-3.5 text-right">Total Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredSalesReport.map(item => (
                <tr key={item._id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="px-4 py-3.5 font-semibold text-slate-800 text-sm">{item.productInfo?.name}</td>
                  <td className="px-4 py-3.5 text-slate-500 text-xs font-mono">{item.productInfo?.sku}</td>
                  <td className="px-4 py-3.5 text-right font-medium text-slate-700 text-sm">{item.totalQuantitySold}</td>
                  <td className="px-4 py-3.5 text-right text-slate-600 text-sm">₹{(item.totalGST || 0).toLocaleString()}</td>
                  <td className="px-4 py-3.5 text-right text-[#10B981] font-bold text-sm">₹{item.totalRevenue.toLocaleString()}</td>
                </tr>
              ))}
              {filteredSalesReport.length === 0 && <tr><td colSpan="5" className="p-8 text-center text-sm font-medium text-slate-400">No sales data available</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
    );
  };

  const renderPurchases = () => {
    const totalQty = filteredPurchaseReport.reduce((s, r) => s + Number(r.totalQuantityPurchased || 0), 0);
    const totalSpent = filteredPurchaseReport.reduce((s, r) => s + Number(r.totalSpent || 0), 0);
    const topPurchases = filteredPurchaseReport.slice(0, 8);
    const purchaseChartOptions = {
      chart: { type: 'bar', toolbar: { show: false }, fontFamily: 'Urbanist, sans-serif' },
      colors: ['#F43F5E', '#FB923C', '#8B5CF6', '#3B82F6', '#14B8A6', '#F59E0B', '#EC4899', '#64748B'],
      plotOptions: { bar: { horizontal: true, distributed: true, borderRadius: 6, barHeight: '28px' } },
      legend: { show: false },
      dataLabels: { enabled: true, formatter: v => `₹${Number(v || 0).toLocaleString()}`, style: { fontSize: '11px', colors: ['#fff'] } },
      xaxis: { categories: topPurchases.map(i => (i.productInfo?.name || 'Item').slice(0, 18)), labels: { formatter: v => `₹${Number(v || 0).toLocaleString()}`, style: { fontSize: '11px', colors: '#64748B' } } },
      yaxis: { labels: { style: { fontSize: '12px', fontWeight: 600, colors: '#334155' } } },
      tooltip: { y: { formatter: v => `₹${Number(v || 0).toLocaleString()}` } },
      grid: { borderColor: '#F1F5F9' }
    };
    const purchaseChartSeries = [{ name: 'Total Spent', data: topPurchases.map(i => Number(i.totalSpent || 0)) }];
    const purchaseDonutOptions = {
      chart: { type: 'donut', fontFamily: 'Urbanist, sans-serif' },
      labels: topPurchases.map(i => (i.productInfo?.name || 'Item').slice(0, 18)),
      colors: ['#F43F5E', '#FB923C', '#8B5CF6', '#3B82F6', '#14B8A6', '#F59E0B', '#EC4899', '#64748B'],
      legend: { position: 'bottom', fontSize: '11px' },
      dataLabels: { enabled: true, formatter: (val) => `${val.toFixed(0)}%` },
      plotOptions: { pie: { donut: { size: '64%', labels: { show: true, total: { show: true, label: 'Spent', formatter: () => `₹${totalSpent.toLocaleString()}` } } } } },
      tooltip: { y: { formatter: v => `₹${Number(v || 0).toLocaleString()}` } }
    };
    const purchaseDonutSeries = topPurchases.map(i => Number(i.totalSpent || 0));

    return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
        <div className="p-4 border-b border-slate-200 bg-white flex flex-wrap justify-between items-center gap-3">
          <div>
            <h2 className="font-bold text-base text-slate-800">Purchase Report</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {filteredPurchaseReport.length} products · {totalQty} units purchased · Total Spent <strong className="text-rose-600">₹{totalSpent.toLocaleString()}</strong>
            </p>
          </div>
        </div>
        {renderFilterToolbar(exportPurchases)}
        {topPurchases.length > 0 && (
          <div className="p-4 border-b border-slate-100 bg-white grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-8">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Top Purchased Products (Spend)</p>
              <Chart options={purchaseChartOptions} series={purchaseChartSeries} type="bar" height={Math.max(160, topPurchases.length * 44)} />
            </div>
            <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-100 pt-4 lg:pt-0 lg:pl-4">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Spend Share</p>
              <Chart options={purchaseDonutOptions} series={purchaseDonutSeries} type="donut" height={220} />
            </div>
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 text-xs font-semibold uppercase tracking-wider">
                <th className="px-4 py-3.5">Product Name</th>
                <th className="px-4 py-3.5">SKU</th>
                <th className="px-4 py-3.5 text-right">Qty Purchased</th>
                <th className="px-4 py-3.5 text-right">Total Spent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredPurchaseReport.map(item => (
                <tr key={item._id} className="hover:bg-slate-50/60 transition-colors">
                  <td className="px-4 py-3.5 font-semibold text-slate-800 text-sm">{item.productInfo?.name}</td>
                  <td className="px-4 py-3.5 text-slate-500 text-xs font-mono">{item.productInfo?.sku}</td>
                  <td className="px-4 py-3.5 text-right font-medium text-slate-700 text-sm">{item.totalQuantityPurchased}</td>
                  <td className="px-4 py-3.5 text-right text-rose-600 font-bold text-sm">₹{item.totalSpent.toLocaleString()}</td>
                </tr>
              ))}
              {filteredPurchaseReport.length === 0 && <tr><td colSpan="4" className="p-8 text-center text-sm font-medium text-slate-400">No purchase data available</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
    );
  };

  const renderInventory = () => (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          ['Total Units', inventoryReport.summary.totalUnits.toLocaleString(), 'text-slate-700'],
          ['Purchase Valuation', `₹${inventoryReport.summary.purchaseValuation.toLocaleString()}`, 'text-emerald-700'],
          ['Selling Valuation', `₹${inventoryReport.summary.sellingValuation.toLocaleString()}`, 'text-blue-700'],
          ['Warehouses', inventoryReport.summary.warehouseCount, 'text-indigo-700']
        ].map(([label, value, colorClass]) => (
          <div key={label} className="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
            <p className={`text-xl sm:text-2xl font-bold mt-2 ${colorClass}`}>{value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex justify-between items-center">
            <h2 className="font-bold text-base text-slate-800">Warehouse Summary</h2>
            <button onClick={exportInventory} className="text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1.5 rounded-lg">Export CSV</button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead><tr className="bg-slate-50 text-xs uppercase tracking-wider text-slate-600"><th className="px-4 py-3">Warehouse</th><th className="px-4 py-3 text-right">Products</th><th className="px-4 py-3 text-right">Units</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {inventoryReport.warehouseSummary.map(warehouse => (
                  <tr key={warehouse._id}>
                    <td className="px-4 py-3"><p className="font-semibold text-slate-800">{warehouse.name}</p><p className="text-xs text-slate-400 font-mono">{warehouse.code}</p></td>
                    <td className="px-4 py-3 text-right">{warehouse.productCount}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-800">{warehouse.totalUnits.toLocaleString()}</td>
                  </tr>
                ))}
                {inventoryReport.warehouseSummary.length === 0 && <tr><td colSpan="3" className="p-8 text-center text-slate-400">No warehouse data</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200">
            <h2 className="font-bold text-base text-slate-800">Expiry Risk</h2>
          </div>
          <div className="p-4 grid grid-cols-2 gap-3">
            {[
              ['Expired', inventoryReport.batchSummary.expired.length, 'border-rose-200 bg-rose-50/40', 'text-rose-700'],
              ['0-30 Days', inventoryReport.batchSummary.expiring30.length, 'border-amber-200 bg-amber-50/40', 'text-amber-700'],
              ['31-60 Days', inventoryReport.batchSummary.expiring60.length, 'border-blue-200 bg-blue-50/40', 'text-blue-700'],
              ['61-90 Days', inventoryReport.batchSummary.expiring90.length, 'border-emerald-200 bg-emerald-50/40', 'text-emerald-700']
            ].map(([label, value, cardClass, textClass]) => (
              <div key={label} className={`border ${cardClass} rounded-lg p-3`}>
                <p className={`text-xs font-semibold ${textClass}`}>{label}</p>
                <p className={`text-xl font-bold mt-1 ${textClass}`}>{value}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200">
          <h2 className="font-bold text-base text-slate-800">Inventory Valuation &amp; Stock Status</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 text-xs font-semibold uppercase tracking-wider">
                <th className="px-4 py-3.5">Product</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5 text-right">Stock</th>
                <th className="px-4 py-3.5 text-right">Purchase Value</th>
                <th className="px-4 py-3.5 text-right">Selling Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {inventoryReport.inventoryItems.map(item => (
                <tr key={item._id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3.5"><p className="font-semibold text-slate-800">{item.name}</p><p className="text-xs text-slate-400 font-mono">{item.sku}</p></td>
                  <td className="px-4 py-3.5">
                    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${item.status === 'out' ? 'bg-rose-50 text-rose-700 border border-rose-200' : item.status === 'low' ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}`}>
                      {item.status === 'out' ? 'Out of Stock' : item.status === 'low' ? 'Low Stock' : 'In Stock'}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-right font-semibold text-slate-800">{item.currentStock} {item.unit}</td>
                  <td className="px-4 py-3.5 text-right text-slate-600">₹{item.purchaseValue.toLocaleString()}</td>
                  <td className="px-4 py-3.5 text-right font-semibold text-slate-900">₹{item.sellingValue.toLocaleString()}</td>
                </tr>
              ))}
              {inventoryReport.inventoryItems.length === 0 && <tr><td colSpan="5" className="p-8 text-center text-slate-400">No inventory data available</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );

  const renderGST = () => (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
      <div className="p-4 border-b border-slate-200 bg-white flex justify-between items-center">
        <h2 className="font-bold text-base text-slate-800">GST Output Report</h2>
        <button onClick={exportGST} className="text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 rounded-lg transition-colors">Export CSV</button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 text-xs font-semibold uppercase tracking-wider">
              <th className="px-4 py-3.5">Product Name</th>
              <th className="px-4 py-3.5">SKU</th>
              <th className="px-4 py-3.5 text-right">Total Quantity Sold</th>
              <th className="px-4 py-3.5 text-right">Total Revenue</th>
              <th className="px-4 py-3.5 text-right">Total GST Collected</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {salesReport.filter(item => item.totalGST > 0).map(item => (
              <tr key={item._id} className="hover:bg-slate-50/60 transition-colors">
                <td className="px-4 py-3.5 font-semibold text-slate-800 text-sm">{item.productInfo?.name}</td>
                <td className="px-4 py-3.5 text-slate-500 text-xs font-mono">{item.productInfo?.sku}</td>
                <td className="px-4 py-3.5 text-right font-medium text-slate-700 text-sm">{item.totalQuantitySold}</td>
                <td className="px-4 py-3.5 text-right text-[#10B981] font-bold text-sm">₹{item.totalRevenue.toLocaleString()}</td>
                <td className="px-4 py-3.5 text-right text-indigo-600 font-bold text-sm">₹{(item.totalGST || 0).toLocaleString()}</td>
              </tr>
            ))}
            {salesReport.filter(item => item.totalGST > 0).length === 0 && <tr><td colSpan="5" className="p-8 text-center text-sm font-medium text-slate-400">No GST data available</td></tr>}
          </tbody>
          <tfoot className="bg-slate-50/90 font-bold border-t border-slate-200">
            <tr>
              <td colSpan="3" className="px-4 py-3.5 text-right text-slate-700 text-sm">Total Output Tax (GST) Collected:</td>
              <td colSpan="2" className="px-4 py-3.5 text-right text-indigo-700 font-bold text-base">
                ₹{salesReport.reduce((acc, curr) => acc + (curr.totalGST || 0), 0).toLocaleString()}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );

  return (
    <div className="p-4 md:p-6 bg-slate-50 min-h-screen font-['Urbanist',sans-serif]">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-emerald-50 border border-emerald-100 rounded-xl flex items-center justify-center">
            <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Reports &amp; Analytics Dashboard</h1>
            <p className="text-slate-500 text-[13px] mt-1 font-medium">Financial overview, sales, purchases, inventory, and tax reports</p>
          </div>
        </div>
      </div>
      
      <div className="flex flex-wrap gap-2 mb-6 bg-white p-1.5 rounded-xl shadow-sm border border-slate-200">
        {['dashboard', 'sales', 'purchase', 'inventory', 'gst'].map(t => (
          <button 
            key={t}
            onClick={() => navigate(`/admin/billing/reports${t === 'dashboard' ? '' : '/' + t}`)}
            className={`px-4 py-2 rounded-lg font-semibold text-sm transition-all ${activeTab === t ? 'bg-[#10B981] text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}
          >
            {t === 'dashboard' ? 'Overview' : `${t.charAt(0).toUpperCase() + t.slice(1)} Report`}
          </button>
        ))}
      </div>

      {activeTab === 'dashboard' && renderOverview()}
      {activeTab === 'sales' && renderSales()}
      {activeTab === 'purchase' && renderPurchases()}
      {activeTab === 'inventory' && renderInventory()}
      {activeTab === 'gst' && renderGST()}
      
    </div>
  );
};

export default ReportsDashboard;
