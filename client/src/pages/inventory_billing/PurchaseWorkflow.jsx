import { loadProducts } from '../../services/inventoryApi';
import React, { useEffect, useState } from 'react';
import axios from '../../context/axios';
import { toast } from 'react-toastify';

const emptyItem = { product: '', quantity: 1, purchasePrice: 0, discount: 0, gst: 0 };

const PurchaseWorkflow = () => {
  const [activeTab, setActiveTab] = useState('orders');
  const [orders, setOrders] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [outstanding, setOutstanding] = useState([]);
  const [supplierPayments, setSupplierPayments] = useState([]);
  const [purchaseReturns, setPurchaseReturns] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [orderModal, setOrderModal] = useState(false);
  const [grnModal, setGrnModal] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [grnItems, setGrnItems] = useState([]);
  const [grnData, setGrnData] = useState({ receiptDate: new Date().toISOString().slice(0, 10), notes: '' });
  const [confirmOrderAction, setConfirmOrderAction] = useState(null); // { mode: 'approve' | 'cancel', order }
  const [confirmingOrder, setConfirmingOrder] = useState(false);
  const [paymentModal, setPaymentModal] = useState(false);
  const [returnModal, setReturnModal] = useState(false);
  const [paymentForm, setPaymentForm] = useState({ supplier: '', amount: 0, paymentDate: new Date().toISOString().slice(0, 10), paymentMethod: 'bank', referenceNumber: '', notes: '' });
  const [returnForm, setReturnForm] = useState({ supplier: '', warehouse: '', purchase: '', reason: '', items: [{ product: '', quantity: 1, purchasePrice: 0, gst: 0 }] });
  const [orderForm, setOrderForm] = useState({
    supplier: '', warehouse: '', orderDate: new Date().toISOString().slice(0, 10),
    expectedDate: '', freight: 0, notes: '', status: 'draft', items: [emptyItem]
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const [orderRes, receiptRes, supplierRes, warehouseRes, productRes, outstandingRes, paymentRes, returnRes] = await Promise.all([
        axios.get('/purchase-workflow/orders?limit=100', { withCredentials: true }),
        axios.get('/purchase-workflow/receipts?limit=100', { withCredentials: true }),
        axios.get('/suppliers?limit=100', { withCredentials: true }),
        axios.get('/warehouses?limit=100&status=active', { withCredentials: true }),
        loadProducts(),
        axios.get('/purchase-workflow/suppliers/outstanding', { withCredentials: true }),
        axios.get('/purchase-workflow/supplier-payments?limit=100', { withCredentials: true }),
        axios.get('/purchase-workflow/returns?limit=100', { withCredentials: true })
      ]);
      setOrders(orderRes.data?.data || []);
      setReceipts(receiptRes.data?.data || []);
      setSuppliers(supplierRes.data?.data || []);
      setWarehouses(warehouseRes.data?.data || []);
      setProducts(productRes);
      setOutstanding(outstandingRes.data?.data || []);
      setSupplierPayments(paymentRes.data?.data || []);
      setPurchaseReturns(returnRes.data?.data || []);
    } catch (error) {
      toast.error('Failed to load purchase workflow');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const updateOrderItem = (index, field, value) => {
    const items = [...orderForm.items];
    items[index] = { ...items[index], [field]: value };
    setOrderForm({ ...orderForm, items });
  };

  const selectProduct = (index, productId) => {
    const product = products.find(value => value._id === productId);
    const items = [...orderForm.items];
    items[index] = {
      ...items[index],
      product: productId,
      purchasePrice: product?.purchasePrice || 0,
      gst: product?.gstPercentage || 0
    };
    setOrderForm({ ...orderForm, items });
  };

  const createOrder = async event => {
    event.preventDefault();
    if (!orderForm.supplier) return toast.warning('Select supplier');
    if (!orderForm.warehouse) return toast.warning('Select receiving warehouse');
    if (orderForm.items.some(item => !item.product || Number(item.quantity) <= 0)) return toast.warning('Add valid purchase items');
    try {
      await axios.post('/purchase-workflow/orders', orderForm, { withCredentials: true });
      toast.success('Purchase order created');
      setOrderModal(false);
      setOrderForm({
        supplier: '', warehouse: '', orderDate: new Date().toISOString().slice(0, 10),
        expectedDate: '', freight: 0, notes: '', status: 'draft', items: [emptyItem]
      });
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to create purchase order');
    }
  };

  const executeOrderConfirm = async () => {
    if (!confirmOrderAction?.order) return;
    const { mode, order } = confirmOrderAction;
    setConfirmingOrder(true);
    try {
      if (mode === 'approve') {
        await axios.post(`/purchase-workflow/orders/${order._id}/approve`, {}, { withCredentials: true });
        toast.success('Purchase order approved');
      } else {
        await axios.post(`/purchase-workflow/orders/${order._id}/cancel`, {}, { withCredentials: true });
        toast.success('Purchase order cancelled');
      }
      setConfirmOrderAction(null);
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || `Failed to ${mode} purchase order`);
    } finally {
      setConfirmingOrder(false);
    }
  };

  const openGrn = order => {
    setSelectedOrder(order);
    setGrnItems(order.items.map(item => ({
      product: item.product?._id || item.product,
      receivedQuantity: Math.max(item.quantity - (item.receivedQuantity || 0), 0),
      batchNumber: '',
      expiryDate: ''
    })).filter(item => item.receivedQuantity > 0));
    setGrnData({ receiptDate: new Date().toISOString().slice(0, 10), notes: '' });
    setGrnModal(true);
  };

  const createGrn = async event => {
    event.preventDefault();
    if (!selectedOrder) return;
    if (grnItems.length === 0) return toast.warning('No remaining items to receive');
    try {
      await axios.post('/purchase-workflow/receipts', {
        purchaseOrder: selectedOrder._id,
        receiptDate: grnData.receiptDate,
        notes: grnData.notes,
        items: grnItems
      }, { withCredentials: true });
      toast.success('Goods received and stock updated');
      setGrnModal(false);
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to create GRN');
    }
  };

  const createPayment = async event => {
    event.preventDefault();
    if (!paymentForm.supplier) return toast.warning('Select supplier');
    if (Number(paymentForm.amount) <= 0) return toast.warning('Enter payment amount');
    try {
      await axios.post('/purchase-workflow/supplier-payments', paymentForm, { withCredentials: true });
      toast.success('Supplier payment posted');
      setPaymentModal(false);
      setPaymentForm({ supplier: '', amount: 0, paymentDate: new Date().toISOString().slice(0, 10), paymentMethod: 'bank', referenceNumber: '', notes: '' });
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to post supplier payment');
    }
  };

  const createReturn = async event => {
    event.preventDefault();
    if (!returnForm.supplier) return toast.warning('Select supplier');
    if (!returnForm.warehouse) return toast.warning('Select warehouse');
    if (returnForm.items.some(item => !item.product || Number(item.quantity) <= 0)) return toast.warning('Add valid return items');
    try {
      await axios.post('/purchase-workflow/returns', returnForm, { withCredentials: true });
      toast.success('Purchase return posted');
      setReturnModal(false);
      setReturnForm({ supplier: '', warehouse: '', purchase: '', reason: '', items: [{ product: '', quantity: 1, purchasePrice: 0, gst: 0 }] });
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to post purchase return');
    }
  };

  const statusClass = status => ({
    draft: 'bg-slate-100 text-slate-600',
    approved: 'bg-blue-50 text-blue-700 border border-blue-200',
    partially_received: 'bg-amber-50 text-amber-700 border border-amber-200',
    received: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    cancelled: 'bg-rose-50 text-rose-700 border border-rose-200',
    closed: 'bg-slate-100 text-slate-700',
    posted: 'bg-emerald-50 text-emerald-700 border border-emerald-200'
  }[status] || 'bg-slate-100 text-slate-600');

  return (
    <div className="p-4 md:p-6 bg-slate-50 min-h-screen font-['Urbanist',sans-serif]">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-emerald-50 border border-emerald-100 rounded-xl flex items-center justify-center">
            <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h18v18H3V3zm4 4h10M7 11h10M7 15h6" />
            </svg>
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Purchase Workflow</h1>
            <p className="text-slate-500 text-[13px] mt-1 font-medium">Purchase orders, approvals and goods received notes</p>
          </div>
        </div>
        {activeTab === 'orders' && (
          <button onClick={() => setOrderModal(true)} className="bg-[#10B981] hover:bg-[#059669] text-white px-4 py-2 rounded-lg font-semibold text-sm shadow-sm">
            + New Purchase Order
          </button>
        )}
        {activeTab === 'payments' && (
          <button onClick={() => setPaymentModal(true)} className="bg-[#10B981] hover:bg-[#059669] text-white px-4 py-2 rounded-lg font-semibold text-sm shadow-sm">
            + Record Payment
          </button>
        )}
        {activeTab === 'returns' && (
          <button onClick={() => setReturnModal(true)} className="bg-[#10B981] hover:bg-[#059669] text-white px-4 py-2 rounded-lg font-semibold text-sm shadow-sm">
            + Create Purchase Return
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2 mb-6 bg-white p-1.5 rounded-xl shadow-sm border border-slate-200 w-fit">
        {['orders', 'grn', 'payments', 'outstanding', 'returns'].map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)} className={`px-4 py-2 rounded-lg text-sm font-semibold ${activeTab === tab ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>
            {tab === 'orders' ? 'Purchase Orders' : tab === 'grn' ? 'Goods Receipts' : tab === 'payments' ? 'Payments' : tab === 'outstanding' ? 'Outstanding' : 'Purchase Returns'}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">Loading purchase workflow...</div>
      ) : activeTab === 'orders' ? (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-600">
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3">Warehouse</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map(order => (
                  <tr key={order._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3"><p className="font-semibold text-sm text-slate-800 font-mono">{order.orderNumber}</p><p className="text-xs text-slate-400">{new Date(order.orderDate).toLocaleDateString()}</p></td>
                    <td className="px-4 py-3 text-sm text-slate-700">{order.supplier?.companyName}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">{order.warehouse?.name}</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">₹{Number(order.grandTotal || 0).toLocaleString()}</td>
                    <td className="px-4 py-3"><span className={`px-2 py-1 rounded-full text-xs font-semibold ${statusClass(order.status)}`}>{order.status.replace('_', ' ')}</span></td>
                    <td className="px-4 py-3 text-right space-x-2">
                      {order.status === 'draft' && <button onClick={() => setConfirmOrderAction({ mode: 'approve', order })} className="text-sm font-semibold text-emerald-700 px-2 py-1 hover:bg-emerald-50 rounded">Approve</button>}
                      {['approved', 'partially_received'].includes(order.status) && <button onClick={() => openGrn(order)} className="text-sm font-semibold text-blue-600 px-2 py-1 hover:bg-blue-50 rounded">Receive</button>}
                      {['draft', 'approved', 'partially_received'].includes(order.status) && <button onClick={() => setConfirmOrderAction({ mode: 'cancel', order })} className="text-sm font-semibold text-rose-600 px-2 py-1 hover:bg-rose-50 rounded">Cancel</button>}
                    </td>
                  </tr>
                ))}
                {!orders.length && <tr><td colSpan="6" className="p-8 text-center text-sm text-slate-400">No purchase orders found</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'grn' ? (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead><tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-600"><th className="px-4 py-3">GRN</th><th className="px-4 py-3">PO</th><th className="px-4 py-3">Supplier</th><th className="px-4 py-3">Warehouse</th><th className="px-4 py-3">Status</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {receipts.map(receipt => (
                  <tr key={receipt._id}>
                    <td className="px-4 py-3"><p className="font-semibold text-sm text-slate-800 font-mono">{receipt.receiptNumber}</p><p className="text-xs text-slate-400">{new Date(receipt.receiptDate).toLocaleDateString()}</p></td>
                    <td className="px-4 py-3 text-sm text-slate-700">{receipt.purchaseOrder?.orderNumber}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">{receipt.supplier?.companyName}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">{receipt.warehouse?.name}</td>
                    <td className="px-4 py-3"><span className={`px-2 py-1 rounded-full text-xs font-semibold ${statusClass(receipt.status)}`}>{receipt.status}</span></td>
                  </tr>
                ))}
                {!receipts.length && <tr><td colSpan="5" className="p-8 text-center text-sm text-slate-400">No goods receipts found</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'payments' ? (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead><tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-600"><th className="px-4 py-3">Payment</th><th className="px-4 py-3">Supplier</th><th className="px-4 py-3">Method</th><th className="px-4 py-3 text-right">Amount</th><th className="px-4 py-3">Date</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {supplierPayments.map(payment => (
                  <tr key={payment._id}>
                    <td className="px-4 py-3 font-mono font-semibold text-slate-800">{payment.paymentNumber}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">{payment.supplier?.companyName}</td>
                    <td className="px-4 py-3 text-sm text-slate-600 capitalize">{payment.paymentMethod}</td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900">₹{Number(payment.amount).toLocaleString()}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{new Date(payment.paymentDate).toLocaleDateString()}</td>
                  </tr>
                ))}
                {!supplierPayments.length && <tr><td colSpan="5" className="p-8 text-center text-sm text-slate-400">No supplier payments found</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'outstanding' ? (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead><tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-600"><th className="px-4 py-3">Supplier</th><th className="px-4 py-3">Contact</th><th className="px-4 py-3 text-right">Unpaid Bills</th><th className="px-4 py-3 text-right">Outstanding</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {outstanding.map(item => (
                  <tr key={item._id}>
                    <td className="px-4 py-3"><p className="font-semibold text-slate-800">{item.companyName}</p><p className="text-xs text-slate-400">{item.mobile}</p></td>
                    <td className="px-4 py-3 text-sm text-slate-600">{item.contactPerson}</td>
                    <td className="px-4 py-3 text-right text-sm text-slate-700">{item.unpaidCount}</td>
                    <td className="px-4 py-3 text-right font-bold text-rose-700">₹{Number(item.outstanding).toLocaleString()}</td>
                  </tr>
                ))}
                {!outstanding.length && <tr><td colSpan="4" className="p-8 text-center text-sm text-slate-400">No supplier outstanding found</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead><tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-600"><th className="px-4 py-3">Return</th><th className="px-4 py-3">Supplier</th><th className="px-4 py-3">Warehouse</th><th className="px-4 py-3 text-right">Amount</th><th className="px-4 py-3">Status</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {purchaseReturns.map(item => (
                  <tr key={item._id}>
                    <td className="px-4 py-3"><p className="font-mono font-semibold text-slate-800">{item.returnNumber}</p><p className="text-xs text-slate-400">{new Date(item.returnDate).toLocaleDateString()}</p></td>
                    <td className="px-4 py-3 text-sm text-slate-700">{item.supplier?.companyName}</td>
                    <td className="px-4 py-3 text-sm text-slate-700">{item.warehouse?.name}</td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900">₹{Number(item.grandTotal).toLocaleString()}</td>
                    <td className="px-4 py-3"><span className={`px-2 py-1 rounded-full text-xs font-semibold ${statusClass(item.status)}`}>{item.status}</span></td>
                  </tr>
                ))}
                {!purchaseReturns.length && <tr><td colSpan="5" className="p-8 text-center text-sm text-slate-400">No purchase returns found</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {paymentModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md">
            <div className="p-5 border-b border-slate-100 flex justify-between"><h2 className="text-lg font-bold">Record Supplier Payment</h2><button onClick={() => setPaymentModal(false)} className="text-slate-400 text-xl">&times;</button></div>
            <form onSubmit={createPayment} className="p-5 space-y-4">
              <div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Supplier *</label><select required value={paymentForm.supplier} onChange={event => setPaymentForm({...paymentForm, supplier: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"><option value="">Select supplier</option>{suppliers.map(item => <option key={item._id} value={item._id}>{item.companyName}</option>)}</select></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Amount *</label><input type="number" min="1" required value={paymentForm.amount} onChange={event => setPaymentForm({...paymentForm, amount: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" /></div>
                <div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Date</label><input type="date" value={paymentForm.paymentDate} onChange={event => setPaymentForm({...paymentForm, paymentDate: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Method</label><select value={paymentForm.paymentMethod} onChange={event => setPaymentForm({...paymentForm, paymentMethod: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"><option value="bank">Bank</option><option value="upi">UPI</option><option value="cash">Cash</option><option value="cheque">Cheque</option><option value="card">Card</option><option value="other">Other</option></select></div>
                <div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Reference</label><input value={paymentForm.referenceNumber} onChange={event => setPaymentForm({...paymentForm, referenceNumber: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" /></div>
              </div>
              <div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Notes</label><textarea value={paymentForm.notes} onChange={event => setPaymentForm({...paymentForm, notes: event.target.value})} rows="2" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" /></div>
              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100"><button type="button" onClick={() => setPaymentModal(false)} className="px-4 py-2 text-sm font-semibold text-slate-600">Cancel</button><button type="submit" className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-semibold">Post Payment</button></div>
            </form>
          </div>
        </div>
      )}

      {returnModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[92vh] overflow-y-auto">
            <div className="p-5 border-b border-slate-100 flex justify-between sticky top-0 bg-white z-10"><h2 className="text-lg font-bold">Create Purchase Return</h2><button onClick={() => setReturnModal(false)} className="text-slate-400 text-xl">&times;</button></div>
            <form onSubmit={createReturn} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Supplier *</label><select required value={returnForm.supplier} onChange={event => setReturnForm({...returnForm, supplier: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"><option value="">Select supplier</option>{suppliers.map(item => <option key={item._id} value={item._id}>{item.companyName}</option>)}</select></div>
                <div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Warehouse *</label><select required value={returnForm.warehouse} onChange={event => setReturnForm({...returnForm, warehouse: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"><option value="">Select warehouse</option>{warehouses.map(item => <option key={item._id} value={item._id}>{item.name}</option>)}</select></div>
              </div>
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-3 bg-slate-50 border-b border-slate-200 flex justify-between"><h3 className="text-sm font-bold">Return Items</h3><button type="button" onClick={() => setReturnForm({...returnForm, items: [...returnForm.items, { product: '', quantity: 1, purchasePrice: 0, gst: 0 }]})} className="text-xs font-semibold text-emerald-700">+ Add Item</button></div>
                <div className="p-3 space-y-3">
                  {returnForm.items.map((item, index) => (
                    <div key={index} className="grid grid-cols-2 sm:grid-cols-[2fr_1fr_1fr_1fr_40px] gap-2">
                      <select value={item.product} onChange={event => { const product = products.find(value => value._id === event.target.value); const items = [...returnForm.items]; items[index] = {...item, product: event.target.value, purchasePrice: product?.purchasePrice || 0, gst: product?.gstPercentage || 0}; setReturnForm({...returnForm, items}); }} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"><option value="">Select product</option>{products.map(product => <option key={product._id} value={product._id}>{product.name} • {product.sku}</option>)}</select>
                      <input type="number" min="1" value={item.quantity} onChange={event => { const items = [...returnForm.items]; items[index] = {...item, quantity: Number(event.target.value)}; setReturnForm({...returnForm, items}); }} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" placeholder="Qty" />
                      <input type="number" min="0" value={item.purchasePrice} onChange={event => { const items = [...returnForm.items]; items[index] = {...item, purchasePrice: Number(event.target.value)}; setReturnForm({...returnForm, items}); }} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" placeholder="Price" />
                      <input type="number" min="0" value={item.gst} onChange={event => { const items = [...returnForm.items]; items[index] = {...item, gst: Number(event.target.value)}; setReturnForm({...returnForm, items}); }} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" placeholder="GST %" />
                      <button type="button" disabled={returnForm.items.length === 1} onClick={() => setReturnForm({...returnForm, items: returnForm.items.filter((_, itemIndex) => itemIndex !== index)})} className="text-rose-600 disabled:opacity-30">×</button>
                    </div>
                  ))}
                </div>
              </div>
              <div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Reason</label><textarea value={returnForm.reason} onChange={event => setReturnForm({...returnForm, reason: event.target.value})} rows="2" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" /></div>
              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100"><button type="button" onClick={() => setReturnModal(false)} className="px-4 py-2 text-sm font-semibold text-slate-600">Cancel</button><button type="submit" className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-semibold">Post Return</button></div>
            </form>
          </div>
        </div>
      )}

      {orderModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-4xl max-h-[92vh] overflow-y-auto">
            <div className="p-5 border-b border-slate-100 flex justify-between sticky top-0 bg-white z-10"><h2 className="text-lg font-bold">Create Purchase Order</h2><button onClick={() => setOrderModal(false)} className="text-slate-400 text-xl">&times;</button></div>
            <form onSubmit={createOrder} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Supplier *</label><select required value={orderForm.supplier} onChange={event => setOrderForm({...orderForm, supplier: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"><option value="">Select supplier</option>{suppliers.map(item => <option key={item._id} value={item._id}>{item.companyName}</option>)}</select></div>
                <div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Warehouse *</label><select required value={orderForm.warehouse} onChange={event => setOrderForm({...orderForm, warehouse: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"><option value="">Select warehouse</option>{warehouses.map(item => <option key={item._id} value={item._id}>{item.name}</option>)}</select></div>
                <div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Expected Date</label><input type="date" value={orderForm.expectedDate} onChange={event => setOrderForm({...orderForm, expectedDate: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" /></div>
              </div>
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-3 bg-slate-50 border-b border-slate-200 flex justify-between"><h3 className="text-sm font-bold">Order Items</h3><button type="button" onClick={() => setOrderForm({...orderForm, items: [...orderForm.items, {...emptyItem}]})} className="text-xs font-semibold text-emerald-700">+ Add Item</button></div>
                <div className="p-3 space-y-3">
                  {orderForm.items.map((item, index) => (
                    <div key={index} className="grid grid-cols-2 sm:grid-cols-[2fr_1fr_1fr_1fr_40px] gap-2">
                      <select value={item.product} onChange={event => selectProduct(index, event.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"><option value="">Select product</option>{products.map(product => <option key={product._id} value={product._id}>{product.name} • {product.sku}</option>)}</select>
                      <input type="number" min="1" value={item.quantity} onChange={event => updateOrderItem(index, 'quantity', Number(event.target.value))} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" placeholder="Qty" />
                      <input type="number" min="0" value={item.purchasePrice} onChange={event => updateOrderItem(index, 'purchasePrice', Number(event.target.value))} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" placeholder="Price" />
                      <input type="number" min="0" value={item.gst} onChange={event => updateOrderItem(index, 'gst', Number(event.target.value))} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" placeholder="GST %" />
                      <button type="button" disabled={orderForm.items.length === 1} onClick={() => setOrderForm({...orderForm, items: orderForm.items.filter((_, itemIndex) => itemIndex !== index)})} className="text-rose-600 disabled:opacity-30">×</button>
                    </div>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Freight</label><input type="number" min="0" value={orderForm.freight} onChange={event => setOrderForm({...orderForm, freight: Number(event.target.value)})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" /></div>
                <div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Status</label><select value={orderForm.status} onChange={event => setOrderForm({...orderForm, status: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"><option value="draft">Draft</option><option value="approved">Approved</option></select></div>
              </div>
              <div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Notes</label><textarea value={orderForm.notes} onChange={event => setOrderForm({...orderForm, notes: event.target.value})} rows="2" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" /></div>
              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100"><button type="button" onClick={() => setOrderModal(false)} className="px-4 py-2 text-sm font-semibold text-slate-600">Cancel</button><button type="submit" className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-semibold">Create Order</button></div>
            </form>
          </div>
        </div>
      )}

      {grnModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[92vh] overflow-y-auto">
            <div className="p-5 border-b border-slate-100 flex justify-between sticky top-0 bg-white z-10"><h2 className="text-lg font-bold">Create Goods Receipt</h2><button onClick={() => setGrnModal(false)} className="text-slate-400 text-xl">&times;</button></div>
            <form onSubmit={createGrn} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><div><p className="text-xs text-slate-500">Purchase Order</p><p className="font-semibold text-slate-800">{selectedOrder?.orderNumber}</p></div><div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Receipt Date</label><input type="date" value={grnData.receiptDate} onChange={event => setGrnData({...grnData, receiptDate: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" /></div></div>
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-3 bg-slate-50 border-b border-slate-200 text-sm font-bold">Received Items</div>
                <div className="p-3 space-y-3">
                  {grnItems.map((item, index) => {
                    const product = products.find(value => value._id === item.product);
                    return (
                      <div key={item.product} className="grid grid-cols-1 sm:grid-cols-[1fr_120px_140px_140px] gap-2">
                        <div className="px-3 py-2"><p className="text-sm font-semibold text-slate-800">{product?.name}</p><p className="text-xs text-slate-400">{product?.sku}</p></div>
                        <input type="number" min="1" value={item.receivedQuantity} onChange={event => { const next = [...grnItems]; next[index] = {...item, receivedQuantity: Number(event.target.value)}; setGrnItems(next); }} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" placeholder="Qty" />
                        <input value={item.batchNumber} onChange={event => { const next = [...grnItems]; next[index] = {...item, batchNumber: event.target.value}; setGrnItems(next); }} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" placeholder="Batch" />
                        <input type="date" value={item.expiryDate} onChange={event => { const next = [...grnItems]; next[index] = {...item, expiryDate: event.target.value}; setGrnItems(next); }} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" />
                      </div>
                    );
                  })}
                </div>
              </div>
              <div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Notes</label><textarea value={grnData.notes} onChange={event => setGrnData({...grnData, notes: event.target.value})} rows="2" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" /></div>
              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100"><button type="button" onClick={() => setGrnModal(false)} className="px-4 py-2 text-sm font-semibold text-slate-600">Cancel</button><button type="submit" className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-semibold">Post GRN</button></div>
            </form>
          </div>
        </div>
      )}
      {confirmOrderAction && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4" onClick={() => !confirmingOrder && setConfirmOrderAction(null)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-slate-900 text-center">
              {confirmOrderAction.mode === 'approve' ? 'Approve Purchase Order?' : 'Cancel Purchase Order?'}
            </h3>
            <p className="text-sm text-slate-500 text-center mt-1.5 mb-6">
              {confirmOrderAction.mode === 'approve'
                ? `Approve order ${confirmOrderAction.order.orderNumber} for receiving?`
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

export default PurchaseWorkflow;
