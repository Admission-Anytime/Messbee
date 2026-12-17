import { loadProducts } from '../../services/inventoryApi';
import WarehousePicker, { useWarehouse } from './WarehousePicker';
import { lineAmount, billAmount } from './saleMath.mjs';
import React, { useEffect, useMemo, useState } from 'react';
import axios from '../../context/axios';
import { toast } from 'react-toastify';

const POS = () => {
  const [customers, setCustomers] = useState([]);
  const warehouseState = useWarehouse(true);
  const [catalog, setProducts] = useState([]);
  const products = catalog.map((p) => {
    const whQty = warehouseState.available(p._id);
    const fallbackStock = Number(p.currentStock ?? 0);
    return { ...p, currentStock: whQty > 0 ? whQty : fallbackStock };
  });
  const [cart, setCart] = useState([]);
  const [customer, setCustomer] = useState('');
  const [search, setSearch] = useState('');
  const [paidAmount, setPaidAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.all([
      axios.get('/customers?limit=100', { withCredentials: true }),
      loadProducts(true)
    ]).then(([customerRes, productRes]) => {
      setCustomers(customerRes.data?.data || []);
      setProducts(Array.isArray(productRes) ? productRes : []);
    }).catch(() => toast.error('Failed to initialize POS'));
  }, []);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return products.filter(product => Number(product.currentStock || 0) > 0).slice(0, 24);
    return products.filter(product =>
      Number(product.currentStock || 0) > 0 &&
      (`${product.name} ${product.sku} ${product.barcode || ''}`.toLowerCase().includes(query))
    ).slice(0, 24);
  }, [products, search]);

  const addToCart = product => {
    const existing = cart.find(item => item.product === product._id);
    if (existing) {
      if (existing.quantity >= Number(product.currentStock || 0)) {
        toast.warning('Quantity cannot exceed available stock');
        return;
      }
      updateCart(product._id, 'quantity', existing.quantity + 1);
    } else {
      const item = {
        product: product._id, name: product.name, sku: product.sku, quantity: 1,
        sellingPrice: Number(product.sellingPrice || 0), discount: 0, gst: Number(product.gstPercentage || 0)
      };
      setCart([...cart, { ...item, total: lineAmount(item) }]);
    }
  };

  const updateCart = (productId, field, value) => {
    setCart(cart.map(item => {
      if (item.product !== productId) return item;
      const updated = { ...item, [field]: Number(value) || 0 };
      return { ...updated, total: lineAmount(updated) };
    }));
  };

  const removeCart = productId => setCart(cart.filter(item => item.product !== productId));
  const grandTotal = billAmount(cart);
  const balance = Math.max(grandTotal - Number(paidAmount || 0), 0);

  const completeSale = async () => {
    if (!customer) return toast.warning('Please select a customer.');
    if (!warehouseState.ready) return toast.warning('Warehouse stock is still loading.');
    if (cart.length === 0) return toast.warning('Please add at least one product.');
    for (const item of cart) {
      const prod = products.find(p => p._id === item.product);
      const maxAvail = prod ? prod.currentStock : warehouseState.available(item.product);
      if (maxAvail <= 0) return toast.error(`"${item.name}" is out of stock.`);
      if (item.quantity < 1 || item.quantity > maxAvail) {
        warehouseState.refresh();
        return toast.error(`Insufficient stock for "${item.name}": only ${maxAvail} available.`);
      }
    }
    setSubmitting(true);
    try {
      const normalizedItems = cart.map(item => ({
        product: item.product,
        name: item.name,
        quantity: item.quantity,
        sellingPrice: item.sellingPrice,
        discount: item.discount,
        gst: item.gst,
        total: item.total
      }));
      const response = await axios.post('/sales', {
        warehouse: warehouseState.warehouse || undefined,
        customer,
        products: normalizedItems,
        grandTotal,
        paidAmount: Number(paidAmount || 0),
        paymentMethod
      }, { withCredentials: true });
      toast.success(`POS sale completed: ${response.data.data.invoiceNumber}`);
      setCart([]);
      warehouseState.refresh();
      setPaidAmount('');
      setCustomer('');
    } catch (error) {
      warehouseState.refresh();
      toast.error(error.response?.data?.message || 'Failed to complete POS sale');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-4 md:p-6 bg-slate-50 min-h-screen font-['Urbanist',sans-serif]">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 bg-emerald-50 border border-emerald-100 rounded-xl flex items-center justify-center">
          <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l2 12h10l2-8H6M10 21a1 1 0 100-2 1 1 0 000 2zm7 0a1 1 0 100-2 1 1 0 000 2z" /></svg>
        </div>
        <div><h1 className="text-2xl font-bold tracking-tight text-slate-900">Point of Sale</h1><p className="text-slate-500 text-[13px] mt-1 font-medium">Fast counter sales and instant invoice</p></div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_380px] gap-6">
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <input
              value={search}
              onChange={event => setSearch(event.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                const q = search.trim().toLowerCase();
                if (!q) return;
                const match = products.find(p => String(p.barcode || '').toLowerCase() === q || String(p.sku || '').toLowerCase() === q) || filteredProducts[0];
                if (match) {
                  if (Number(match.currentStock || 0) <= 0) return toast.error(`"${match.name}" is out of stock.`);
                  addToCart(match);
                  setSearch('');
                }
              }}
              placeholder="Scan barcode, SKU or search product & press Enter..."
              className="w-full px-4 py-3 text-sm border border-slate-200 rounded-lg outline-none focus:border-emerald-500"
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {filteredProducts.map(product => (
              <button key={product._id} onClick={() => addToCart(product)} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm text-left hover:border-emerald-300 hover:shadow-md transition-all">
                <p className="font-semibold text-sm text-slate-800 line-clamp-2">{product.name}</p>
                <p className="text-xs text-slate-400 mt-1 font-mono">{product.sku}</p>
                <div className="flex justify-between items-end mt-3"><p className="font-bold text-emerald-700">₹{Number(product.sellingPrice || 0).toLocaleString()}</p><p className="text-xs text-slate-500">{product.currentStock} left</p></div>
              </button>
            ))}
            {!filteredProducts.length && <div className="col-span-full bg-white p-8 rounded-xl border border-slate-200 text-center text-sm text-slate-400">No available products found</div>}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm h-fit xl:sticky xl:top-6 overflow-hidden">
          <div className="p-4 border-b border-slate-200"><h2 className="font-bold text-slate-800">Current Bill</h2></div>
          <div className="p-4">
            <WarehousePicker state={warehouseState} disabled={!!cart.length} />
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Customer *</label>
            <select value={customer} onChange={event => setCustomer(event.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white mb-4">
              <option value="">Walk-in / Select customer</option>
              {customers.map(item => <option key={item._id} value={item._id}>{item.customerName} • {item.mobile}</option>)}
            </select>

            <div className="max-h-[310px] overflow-y-auto divide-y divide-slate-100">
              {cart.map(item => (
                <div key={item.product} className="py-3">
                  <div className="flex justify-between gap-2"><div><p className="text-sm font-semibold text-slate-800">{item.name}</p><p className="text-xs text-slate-400">{item.sku}</p></div><button onClick={() => removeCart(item.product)} className="text-rose-500 text-sm">×</button></div>
                  <div className="grid grid-cols-[70px_1fr_80px] gap-2 mt-2"><input type="number" min="1" max={warehouseState.available(item.product)} value={item.quantity} onChange={event => updateCart(item.product, 'quantity', event.target.value)} className="px-2 py-1.5 text-sm border border-slate-200 rounded-lg" /><input type="number" value={item.sellingPrice} onChange={event => updateCart(item.product, 'sellingPrice', event.target.value)} className="px-2 py-1.5 text-sm border border-slate-200 rounded-lg" /><p className="text-right font-bold text-sm text-slate-800 py-1.5">₹{Number(item.total).toFixed(2)}</p></div>
                </div>
              ))}
              {!cart.length && <div className="py-10 text-center text-sm text-slate-400">Cart is empty</div>}
            </div>

            <div className="border-t border-slate-200 mt-3 pt-4 space-y-3">
              <div className="flex justify-between text-sm"><span className="text-slate-500">Items</span><span className="font-semibold text-slate-800">{cart.reduce((sum, item) => sum + item.quantity, 0)}</span></div>
              <div className="flex justify-between text-lg font-bold"><span className="text-slate-800">Grand Total</span><span className="text-emerald-700">₹{grandTotal.toFixed(2)}</span></div>
              <div className="grid grid-cols-2 gap-2">
                <select value={paymentMethod} onChange={event => setPaymentMethod(event.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"><option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option><option value="bank">Bank</option></select>
                <input type="number" min="0" value={paidAmount} onChange={event => setPaidAmount(event.target.value)} placeholder="Paid amount" className="px-3 py-2 text-sm border border-slate-200 rounded-lg" />
              </div>
              <div className="flex justify-between text-sm"><span className="text-slate-500">Balance Due</span><span className="font-bold text-rose-700">₹{balance.toFixed(2)}</span></div>
              <button onClick={completeSale} disabled={submitting || !warehouseState.ready || cart.length === 0} className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-sm font-bold shadow-sm">{submitting ? 'Processing...' : 'Complete Sale'}</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default POS;
