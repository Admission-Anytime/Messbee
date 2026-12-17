import { loadProducts } from '../../services/inventoryApi';
import React, { useEffect, useState } from 'react';
import axios from '../../context/axios';
import { toast } from 'react-toastify';

const emptyItem = { product: '', quantity: 1, sellingPrice: 0, discount: 0, gst: 0 };

const SalesWorkflow = () => {
  const [activeTab, setActiveTab] = useState('orders');
  const [orders, setOrders] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [returns, setReturns] = useState([]);
  const [outstanding, setOutstanding] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [orderModal, setOrderModal] = useState(false);
  const [deliveryModal, setDeliveryModal] = useState(false);
  const [returnModal, setReturnModal] = useState(false);
  const [confirmOrderAction, setConfirmOrderAction] = useState(null); // { mode: 'approve' | 'cancel', order }
  const [confirmingOrder, setConfirmingOrder] = useState(false);
  const [receiptModal, setReceiptModal] = useState(false);
  const [receiptForm, setReceiptForm] = useState({ customer: '', amount: 0, receiptDate: new Date().toISOString().slice(0, 10), paymentMethod: 'cash', referenceNumber: '', notes: '' });
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [deliveryItems, setDeliveryItems] = useState([]);
  const [orderForm, setOrderForm] = useState({
    customer: '', warehouse: '', orderDate: new Date().toISOString().slice(0, 10),
    deliveryDate: '', status: 'draft', notes: '', items: [emptyItem]
  });
  const [returnForm, setReturnForm] = useState({
    customer: '', warehouse: '', sales: '', reason: '',
    items: [{ product: '', quantity: 1, sellingPrice: 0, gst: 0 }]
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const [orderRes, deliveryRes, returnRes, customerRes, warehouseRes, productRes, outstandingRes, receiptRes] = await Promise.all([
        axios.get('/sales-workflow/orders?limit=100', { withCredentials: true }),
        axios.get('/sales-workflow/deliveries?limit=100', { withCredentials: true }),
        axios.get('/sales-workflow/returns?limit=100', { withCredentials: true }),
        axios.get('/customers?limit=100', { withCredentials: true }),
        axios.get('/warehouses?limit=100&status=active', { withCredentials: true }),
        loadProducts(),
        axios.get('/customer-finance/outstanding', { withCredentials: true }),
        axios.get('/customer-finance/receipts?limit=100', { withCredentials: true })
      ]);
      setOrders(orderRes.data?.data || []);
      setDeliveries(deliveryRes.data?.data || []);
      setReturns(returnRes.data?.data || []);
      setCustomers(customerRes.data?.data || []);
      setWarehouses(warehouseRes.data?.data || []);
      setProducts(productRes);
      setOutstanding(outstandingRes.data?.data || []);
      setReceipts(receiptRes.data?.data || []);
    } catch (error) {
      toast.error('Failed to load sales workflow');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const selectProduct = (index, productId) => {
    const product = products.find(item => item._id === productId);
    const items = [...orderForm.items];
    items[index] = { ...items[index], product: productId, sellingPrice: product?.sellingPrice || 0, gst: product?.gstPercentage || 0 };
    setOrderForm({ ...orderForm, items });
  };

  const updateItem = (index, field, value) => {
    const items = [...orderForm.items];
    items[index] = { ...items[index], [field]: value };
    setOrderForm({ ...orderForm, items });
  };

  const createOrder = async event => {
    event.preventDefault();
    if (!orderForm.customer || !orderForm.warehouse) return toast.warning('Select customer and warehouse');
    if (orderForm.items.some(item => !item.product || Number(item.quantity) <= 0)) return toast.warning('Add valid sales items');
    try {
      await axios.post('/sales-workflow/orders', orderForm, { withCredentials: true });
      toast.success('Sales order created');
      setOrderModal(false);
      setOrderForm({ customer: '', warehouse: '', orderDate: new Date().toISOString().slice(0, 10), deliveryDate: '', status: 'draft', notes: '', items: [emptyItem] });
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to create sales order');
    }
  };

  const executeOrderConfirm = async () => {
    if (!confirmOrderAction?.order) return;
    const { mode, order } = confirmOrderAction;
    setConfirmingOrder(true);
    try {
      if (mode === 'approve') {
        await axios.post(`/sales-workflow/orders/${order._id}/approve`, {}, { withCredentials: true });
        toast.success('Sales order approved');
      } else {
        await axios.post(`/sales-workflow/orders/${order._id}/cancel`, {}, { withCredentials: true });
        toast.success('Sales order cancelled');
      }
      setConfirmOrderAction(null);
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || `Failed to ${mode} sales order`);
    } finally {
      setConfirmingOrder(false);
    }
  };

  const openDelivery = order => {
    setSelectedOrder(order);
    setDeliveryItems(order.items.map(item => ({
      product: item.product?._id || item.product,
      deliveredQuantity: Math.max(item.quantity - (item.deliveredQuantity || 0), 0),
      batchNumber: ''
    })).filter(item => item.deliveredQuantity > 0));
    setDeliveryModal(true);
  };

  const createDelivery = async event => {
    event.preventDefault();
    if (!selectedOrder || deliveryItems.length === 0) return toast.warning('No remaining items to deliver');
    try {
      await axios.post('/sales-workflow/deliveries', {
        salesOrder: selectedOrder._id,
        challanDate: new Date().toISOString().slice(0, 10),
        items: deliveryItems
      }, { withCredentials: true });
      toast.success('Delivery challan posted and stock deducted');
      setDeliveryModal(false);
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to create delivery challan');
    }
  };

  const createReturn = async event => {
    event.preventDefault();
    if (!returnForm.customer || !returnForm.warehouse) return toast.warning('Select customer and warehouse');
    if (returnForm.items.some(item => !item.product || Number(item.quantity) <= 0)) return toast.warning('Add valid return items');
    try {
      await axios.post('/sales-workflow/returns', returnForm, { withCredentials: true });
      toast.success('Sales return posted');
      setReturnModal(false);
      setReturnForm({ customer: '', warehouse: '', sales: '', reason: '', items: [{ product: '', quantity: 1, sellingPrice: 0, gst: 0 }] });
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to create sales return');
    }
  };

  const createReceipt = async event => {
    event.preventDefault();
    if (!receiptForm.customer) return toast.warning('Select customer');
    if (Number(receiptForm.amount) <= 0) return toast.warning('Enter receipt amount');
    try {
      await axios.post('/customer-finance/receipts', receiptForm, { withCredentials: true });
      toast.success('Customer receipt posted');
      setReceiptModal(false);
      setReceiptForm({ customer: '', amount: 0, receiptDate: new Date().toISOString().slice(0, 10), paymentMethod: 'cash', referenceNumber: '', notes: '' });
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to post customer receipt');
    }
  };

  const statusClass = status => ({
    draft: 'bg-slate-100 text-slate-600',
    approved: 'bg-blue-50 text-blue-700 border border-blue-200',
    partially_delivered: 'bg-amber-50 text-amber-700 border border-amber-200',
    delivered: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    cancelled: 'bg-rose-50 text-rose-700 border border-rose-200',
    posted: 'bg-emerald-50 text-emerald-700 border border-emerald-200'
  }[status] || 'bg-slate-100 text-slate-600');

  return (
    <div className="p-4 md:p-6 bg-slate-50 min-h-screen font-['Urbanist',sans-serif]">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-emerald-50 border border-emerald-100 rounded-xl flex items-center justify-center">
            <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h18v18H3V3zm4 4h10M7 11h10M7 15h6" /></svg>
          </div>
          <div><h1 className="text-2xl font-bold tracking-tight text-slate-900">Sales Workflow</h1><p className="text-slate-500 text-[13px] mt-1 font-medium">Quotations, sales orders, delivery challans and returns</p></div>
        </div>
        {activeTab === 'orders' && <button onClick={() => setOrderModal(true)} className="bg-[#10B981] hover:bg-[#059669] text-white px-4 py-2 rounded-lg font-semibold text-sm shadow-sm">+ New Sales Order</button>}
        {activeTab === 'returns' && <button onClick={() => setReturnModal(true)} className="bg-[#10B981] hover:bg-[#059669] text-white px-4 py-2 rounded-lg font-semibold text-sm shadow-sm">+ Create Sales Return</button>}
        {activeTab === 'receipts' && <button onClick={() => setReceiptModal(true)} className="bg-[#10B981] hover:bg-[#059669] text-white px-4 py-2 rounded-lg font-semibold text-sm shadow-sm">+ Record Receipt</button>}
      </div>

      <div className="flex flex-wrap gap-2 mb-6 bg-white p-1.5 rounded-xl shadow-sm border border-slate-200 w-fit">
        {[['orders', 'Sales Orders'], ['deliveries', 'Delivery Challans'], ['returns', 'Sales Returns'], ['outstanding', 'Outstanding'], ['receipts', 'Receipts']].map(([tab, label]) => (
          <button key={tab} onClick={() => setActiveTab(tab)} className={`px-4 py-2 rounded-lg text-sm font-semibold ${activeTab === tab ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>{label}</button>
        ))}
      </div>

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">Loading sales workflow...</div>
      ) : activeTab === 'orders' ? (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto"><table className="w-full text-left border-collapse"><thead><tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-600"><th className="px-4 py-3">Order</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Warehouse</th><th className="px-4 py-3 text-right">Amount</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">
            {orders.map(order => (
              <tr key={order._id} className="hover:bg-slate-50"><td className="px-4 py-3"><p className="font-semibold text-sm text-slate-800 font-mono">{order.orderNumber}</p><p className="text-xs text-slate-400">{new Date(order.orderDate).toLocaleDateString()}</p></td><td className="px-4 py-3 text-sm text-slate-700">{order.customer?.customerName}</td><td className="px-4 py-3 text-sm text-slate-700">{order.warehouse?.name}</td><td className="px-4 py-3 text-right font-semibold text-slate-900">₹{Number(order.grandTotal || 0).toLocaleString()}</td><td className="px-4 py-3"><span className={`px-2 py-1 rounded-full text-xs font-semibold ${statusClass(order.status)}`}>{order.status.replace('_', ' ')}</span></td><td className="px-4 py-3 text-right space-x-2">{order.status === 'draft' && <button onClick={() => setConfirmOrderAction({ mode: 'approve', order })} className="text-sm font-semibold text-emerald-700 px-2 py-1 hover:bg-emerald-50 rounded">Approve</button>}{['approved', 'partially_delivered'].includes(order.status) && <button onClick={() => openDelivery(order)} className="text-sm font-semibold text-blue-600 px-2 py-1 hover:bg-blue-50 rounded">Deliver</button>}{['draft', 'approved', 'partially_delivered'].includes(order.status) && <button onClick={() => setConfirmOrderAction({ mode: 'cancel', order })} className="text-sm font-semibold text-rose-600 px-2 py-1 hover:bg-rose-50 rounded">Cancel</button>}</td></tr>
            ))}
            {!orders.length && <tr><td colSpan="6" className="p-8 text-center text-sm text-slate-400">No sales orders found</td></tr>}
          </tbody></table></div>
        </div>
      ) : activeTab === 'deliveries' ? (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden"><div className="overflow-x-auto"><table className="w-full text-left border-collapse"><thead><tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-600"><th className="px-4 py-3">Challan</th><th className="px-4 py-3">Sales Order</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Warehouse</th><th className="px-4 py-3">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{deliveries.map(item => <tr key={item._id}><td className="px-4 py-3"><p className="font-semibold text-sm font-mono text-slate-800">{item.challanNumber}</p><p className="text-xs text-slate-400">{new Date(item.challanDate).toLocaleDateString()}</p></td><td className="px-4 py-3 text-sm text-slate-700">{item.salesOrder?.orderNumber}</td><td className="px-4 py-3 text-sm text-slate-700">{item.customer?.customerName}</td><td className="px-4 py-3 text-sm text-slate-700">{item.warehouse?.name}</td><td className="px-4 py-3"><span className={`px-2 py-1 rounded-full text-xs font-semibold ${statusClass(item.status)}`}>{item.status}</span></td></tr>)}{!deliveries.length && <tr><td colSpan="5" className="p-8 text-center text-sm text-slate-400">No delivery challans found</td></tr>}</tbody></table></div></div>
      ) : activeTab === 'outstanding' ? (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead><tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-600"><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Mobile</th><th className="px-4 py-3 text-right">Unpaid Bills</th><th className="px-4 py-3 text-right">Outstanding</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {outstanding.map(item => <tr key={item._id}><td className="px-4 py-3 font-semibold text-slate-800">{item.customerName}</td><td className="px-4 py-3 text-sm text-slate-600 font-mono">{item.mobile}</td><td className="px-4 py-3 text-right text-sm text-slate-700">{item.unpaidCount}</td><td className="px-4 py-3 text-right font-bold text-rose-700">₹{Number(item.outstanding).toLocaleString()}</td></tr>)}
                {!outstanding.length && <tr><td colSpan="4" className="p-8 text-center text-sm text-slate-400">No customer outstanding found</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'receipts' ? (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead><tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-600"><th className="px-4 py-3">Receipt</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Method</th><th className="px-4 py-3 text-right">Amount</th><th className="px-4 py-3">Date</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {receipts.map(item => <tr key={item._id}><td className="px-4 py-3 font-mono font-semibold text-slate-800">{item.receiptNumber}</td><td className="px-4 py-3 text-sm text-slate-700">{item.customer?.customerName}</td><td className="px-4 py-3 text-sm text-slate-600 capitalize">{item.paymentMethod}</td><td className="px-4 py-3 text-right font-bold text-slate-900">₹{Number(item.amount).toLocaleString()}</td><td className="px-4 py-3 text-sm text-slate-600">{new Date(item.receiptDate).toLocaleDateString()}</td></tr>)}
                {!receipts.length && <tr><td colSpan="5" className="p-8 text-center text-sm text-slate-400">No customer receipts found</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden"><div className="overflow-x-auto"><table className="w-full text-left border-collapse"><thead><tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-600"><th className="px-4 py-3">Return</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Warehouse</th><th className="px-4 py-3 text-right">Amount</th><th className="px-4 py-3">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{returns.map(item => <tr key={item._id}><td className="px-4 py-3"><p className="font-semibold text-sm font-mono text-slate-800">{item.returnNumber}</p><p className="text-xs text-slate-400">{new Date(item.returnDate).toLocaleDateString()}</p></td><td className="px-4 py-3 text-sm text-slate-700">{item.customer?.customerName}</td><td className="px-4 py-3 text-sm text-slate-700">{item.warehouse?.name}</td><td className="px-4 py-3 text-right font-bold text-slate-900">₹{Number(item.grandTotal).toLocaleString()}</td><td className="px-4 py-3"><span className={`px-2 py-1 rounded-full text-xs font-semibold ${statusClass(item.status)}`}>{item.status}</span></td></tr>)}{!returns.length && <tr><td colSpan="5" className="p-8 text-center text-sm text-slate-400">No sales returns found</td></tr>}</tbody></table></div></div>
      )}

      {receiptModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md">
            <div className="p-5 border-b border-slate-100 flex justify-between"><h2 className="text-lg font-bold">Record Customer Receipt</h2><button onClick={() => setReceiptModal(false)} className="text-slate-400 text-xl">&times;</button></div>
            <form onSubmit={createReceipt} className="p-5 space-y-4">
              <div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Customer *</label><select required value={receiptForm.customer} onChange={event => setReceiptForm({...receiptForm, customer: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"><option value="">Select customer</option>{customers.map(item => <option key={item._id} value={item._id}>{item.customerName}</option>)}</select></div>
              <div className="grid grid-cols-2 gap-3"><div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Amount *</label><input type="number" min="1" value={receiptForm.amount} onChange={event => setReceiptForm({...receiptForm, amount: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" /></div><div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Date</label><input type="date" value={receiptForm.receiptDate} onChange={event => setReceiptForm({...receiptForm, receiptDate: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" /></div></div>
              <div className="grid grid-cols-2 gap-3"><div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Method</label><select value={receiptForm.paymentMethod} onChange={event => setReceiptForm({...receiptForm, paymentMethod: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank">Bank</option><option value="card">Card</option><option value="cheque">Cheque</option><option value="other">Other</option></select></div><div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Reference</label><input value={receiptForm.referenceNumber} onChange={event => setReceiptForm({...receiptForm, referenceNumber: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" /></div></div>
              <div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Notes</label><textarea value={receiptForm.notes} onChange={event => setReceiptForm({...receiptForm, notes: event.target.value})} rows="2" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" /></div>
              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100"><button type="button" onClick={() => setReceiptModal(false)} className="px-4 py-2 text-sm font-semibold text-slate-600">Cancel</button><button type="submit" className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-semibold">Post Receipt</button></div>
            </form>
          </div>
        </div>
      )}

      {orderModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-4xl max-h-[92vh] overflow-y-auto">
            <div className="p-5 border-b border-slate-100 flex justify-between sticky top-0 bg-white z-10"><h2 className="text-lg font-bold">Create Sales Order</h2><button onClick={() => setOrderModal(false)} className="text-slate-400 text-xl">&times;</button></div>
            <form onSubmit={createOrder} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Customer *</label><select required value={orderForm.customer} onChange={event => setOrderForm({...orderForm, customer: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"><option value="">Select customer</option>{customers.map(item => <option key={item._id} value={item._id}>{item.customerName}</option>)}</select></div>
                <div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Warehouse *</label><select required value={orderForm.warehouse} onChange={event => setOrderForm({...orderForm, warehouse: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"><option value="">Select warehouse</option>{warehouses.map(item => <option key={item._id} value={item._id}>{item.name}</option>)}</select></div>
                <div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Delivery Date</label><input type="date" value={orderForm.deliveryDate} onChange={event => setOrderForm({...orderForm, deliveryDate: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" /></div>
              </div>
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-3 bg-slate-50 border-b border-slate-200 flex justify-between"><h3 className="text-sm font-bold">Order Items</h3><button type="button" onClick={() => setOrderForm({...orderForm, items: [...orderForm.items, {...emptyItem}]})} className="text-xs font-semibold text-emerald-700">+ Add Item</button></div>
                <div className="p-3 space-y-3">
                  {orderForm.items.map((item, index) => (
                    <div key={index} className="grid grid-cols-2 sm:grid-cols-[2fr_1fr_1fr_1fr_40px] gap-2">
                      <select value={item.product} onChange={event => selectProduct(index, event.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"><option value="">Select product</option>{products.map(product => <option key={product._id} value={product._id}>{product.name} • {product.sku}</option>)}</select>
                      <input type="number" min="1" value={item.quantity} onChange={event => updateItem(index, 'quantity', Number(event.target.value))} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" placeholder="Qty" />
                      <input type="number" min="0" value={item.sellingPrice} onChange={event => updateItem(index, 'sellingPrice', Number(event.target.value))} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" placeholder="Price" />
                      <input type="number" min="0" value={item.gst} onChange={event => updateItem(index, 'gst', Number(event.target.value))} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" placeholder="GST %" />
                      <button type="button" disabled={orderForm.items.length === 1} onClick={() => setOrderForm({...orderForm, items: orderForm.items.filter((_, itemIndex) => itemIndex !== index)})} className="text-rose-600 disabled:opacity-30">×</button>
                    </div>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Status</label><select value={orderForm.status} onChange={event => setOrderForm({...orderForm, status: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"><option value="draft">Draft</option><option value="approved">Approved</option></select></div></div>
              <div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Notes</label><textarea value={orderForm.notes} onChange={event => setOrderForm({...orderForm, notes: event.target.value})} rows="2" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" /></div>
              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100"><button type="button" onClick={() => setOrderModal(false)} className="px-4 py-2 text-sm font-semibold text-slate-600">Cancel</button><button type="submit" className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-semibold">Create Order</button></div>
            </form>
          </div>
        </div>
      )}

      {deliveryModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[92vh] overflow-y-auto">
            <div className="p-5 border-b border-slate-100 flex justify-between sticky top-0 bg-white z-10"><h2 className="text-lg font-bold">Create Delivery Challan</h2><button onClick={() => setDeliveryModal(false)} className="text-slate-400 text-xl">&times;</button></div>
            <form onSubmit={createDelivery} className="p-5 space-y-4">
              <div><p className="text-xs text-slate-500">Sales Order</p><p className="font-semibold text-slate-800">{selectedOrder?.orderNumber}</p></div>
              <div className="border border-slate-200 rounded-xl overflow-hidden"><div className="p-3 bg-slate-50 border-b border-slate-200 text-sm font-bold">Delivery Items</div><div className="p-3 space-y-3">{deliveryItems.map((item, index) => { const product = products.find(value => value._id === item.product); return <div key={item.product} className="grid grid-cols-1 sm:grid-cols-[1fr_140px_140px] gap-2"><div className="px-3 py-2"><p className="text-sm font-semibold text-slate-800">{product?.name}</p><p className="text-xs text-slate-400">{product?.sku}</p></div><input type="number" min="1" value={item.deliveredQuantity} onChange={event => { const next = [...deliveryItems]; next[index] = {...item, deliveredQuantity: Number(event.target.value)}; setDeliveryItems(next); }} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" placeholder="Qty" /><input value={item.batchNumber} onChange={event => { const next = [...deliveryItems]; next[index] = {...item, batchNumber: event.target.value}; setDeliveryItems(next); }} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" placeholder="Batch" /></div>; })}</div></div>
              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100"><button type="button" onClick={() => setDeliveryModal(false)} className="px-4 py-2 text-sm font-semibold text-slate-600">Cancel</button><button type="submit" className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-semibold">Post Challan</button></div>
            </form>
          </div>
        </div>
      )}

      {returnModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[92vh] overflow-y-auto">
            <div className="p-5 border-b border-slate-100 flex justify-between sticky top-0 bg-white z-10"><h2 className="text-lg font-bold">Create Sales Return</h2><button onClick={() => setReturnModal(false)} className="text-slate-400 text-xl">&times;</button></div>
            <form onSubmit={createReturn} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3"><div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Customer *</label><select required value={returnForm.customer} onChange={event => setReturnForm({...returnForm, customer: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"><option value="">Select customer</option>{customers.map(item => <option key={item._id} value={item._id}>{item.customerName}</option>)}</select></div><div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Warehouse *</label><select required value={returnForm.warehouse} onChange={event => setReturnForm({...returnForm, warehouse: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"><option value="">Select warehouse</option>{warehouses.map(item => <option key={item._id} value={item._id}>{item.name}</option>)}</select></div></div>
              <div className="border border-slate-200 rounded-xl overflow-hidden"><div className="p-3 bg-slate-50 border-b border-slate-200 flex justify-between"><h3 className="text-sm font-bold">Return Items</h3><button type="button" onClick={() => setReturnForm({...returnForm, items: [...returnForm.items, { product: '', quantity: 1, sellingPrice: 0, gst: 0 }]})} className="text-xs font-semibold text-emerald-700">+ Add Item</button></div><div className="p-3 space-y-3">{returnForm.items.map((item, index) => (<div key={index} className="grid grid-cols-2 sm:grid-cols-[2fr_1fr_1fr_1fr_40px] gap-2"><select value={item.product} onChange={event => { const product = products.find(value => value._id === event.target.value); const items = [...returnForm.items]; items[index] = {...item, product: event.target.value, sellingPrice: product?.sellingPrice || 0, gst: product?.gstPercentage || 0}; setReturnForm({...returnForm, items}); }} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"><option value="">Select product</option>{products.map(product => <option key={product._id} value={product._id}>{product.name} • {product.sku}</option>)}</select><input type="number" min="1" value={item.quantity} onChange={event => { const items = [...returnForm.items]; items[index] = {...item, quantity: Number(event.target.value)}; setReturnForm({...returnForm, items}); }} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" placeholder="Qty" /><input type="number" min="0" value={item.sellingPrice} onChange={event => { const items = [...returnForm.items]; items[index] = {...item, sellingPrice: Number(event.target.value)}; setReturnForm({...returnForm, items}); }} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" placeholder="Price" /><input type="number" min="0" value={item.gst} onChange={event => { const items = [...returnForm.items]; items[index] = {...item, gst: Number(event.target.value)}; setReturnForm({...returnForm, items}); }} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" placeholder="GST %" /><button type="button" disabled={returnForm.items.length === 1} onClick={() => setReturnForm({...returnForm, items: returnForm.items.filter((_, itemIndex) => itemIndex !== index)})} className="text-rose-600 disabled:opacity-30">×</button></div>))}</div></div>
              <div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Reason</label><textarea value={returnForm.reason} onChange={event => setReturnForm({...returnForm, reason: event.target.value})} rows="2" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" /></div>
              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100"><button type="button" onClick={() => setReturnModal(false)} className="px-4 py-2 text-sm font-semibold text-slate-600">Cancel</button><button type="submit" className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-semibold">Post Return</button></div>
            </form>
          </div>
        </div>
      )}

      {confirmOrderAction && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4" onClick={() => !confirmingOrder && setConfirmOrderAction(null)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-slate-900 text-center">
              {confirmOrderAction.mode === 'approve' ? 'Approve Sales Order?' : 'Cancel Sales Order?'}
            </h3>
            <p className="text-sm text-slate-500 text-center mt-1.5 mb-6">
              {confirmOrderAction.mode === 'approve'
                ? `Approve order ${confirmOrderAction.order.orderNumber} for delivery?`
                : `Are you sure you want to cancel order ${confirmOrderAction.order.orderNumber}?`}
            </p>
            <div className="flex gap-3">
              <button type="button" disabled={confirmingOrder} onClick={() => setConfirmOrderAction(null)} className="flex-1 py-2.5 text-sm font-semibold text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50">
                Back
              </button>
              <button
                type="button"
                disabled={confirmingOrder}
                onClick={executeOrderConfirm}
                className={`flex-1 py-2.5 text-sm font-semibold text-white rounded-xl ${confirmOrderAction.mode === 'approve' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'} disabled:opacity-60`}
              >
                {confirmingOrder ? 'Processing...' : confirmOrderAction.mode === 'approve' ? 'Approve' : 'Cancel Order'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SalesWorkflow;
