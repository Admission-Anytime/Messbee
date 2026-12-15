import { commonSupplier, reorderLine } from './replenishment.mjs';
import { loadProducts, loadSuppliers } from '../../services/inventoryApi';
import WarehousePicker, { useWarehouse } from './WarehousePicker';
import React, { useState, useEffect, useRef } from 'react';
import axios from '../../context/axios';
import { toast } from 'react-toastify';
import { generateInvoicePDF } from '../../utils/generateInvoicePDF';
import { useLocation } from 'react-router-dom';

const PurchaseModule = () => {
  const warehouseState = useWarehouse();
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [selectedSupplier, setSelectedSupplier] = useState('');
  const [notes, setNotes] = useState('');
  const [freight, setFreight] = useState(0);
  const [createdBill, setCreatedBill] = useState(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const invoiceRef = useRef();
  const location = useLocation();

  useEffect(() => {
    let cancelled = false;
    Promise.all([loadSuppliers(), loadProducts()]).then(([vendors, items]) => {
      if (cancelled) return;
      setSuppliers(vendors);
      setProducts(items);
      if (location.state?.reorderItems?.length) {
        // Recheck balances and prices when opening a saved dashboard link.
        const ids = new Set(location.state.reorderItems.map(p => p._id));
        const low = items.filter(p => ids.has(p._id) && p.currentStock <= p.minimumStock);
        setSelectedSupplier(commonSupplier(low, vendors));
        setCart(low.map(reorderLine));
        if (!low.length) toast.info('These items are no longer low on stock or active.');
      }
    }).catch(() => { if (!cancelled) toast.error('Failed to initialize purchase module'); });
    return () => { cancelled = true; };
  }, [location.state]);

  const addProductToCart = (productId) => {
    const product = products.find(p => p._id === productId);
    if (!product) return;
    if (cart.find(item => item.product === productId)) {
      toast.info('Product already in bill. Update quantity instead.');
      return;
    }
    if (!cart.length && !selectedSupplier) setSelectedSupplier(commonSupplier([product], suppliers));
    setCart([...cart, { 
      product: product._id, 
      name: product.name, 
      quantity: 1, 
      purchasePrice: product.purchasePrice, 
      discount: 0, 
      gst: product.gstPercentage,
      total: product.purchasePrice + (product.purchasePrice * (product.gstPercentage / 100))
    }]);
  };

  const updateCartItem = (index, field, value) => {
    const newCart = [...cart];
    newCart[index][field] = Number(value);
    
    // Recalculate total
    const item = newCart[index];
    const basePrice = item.purchasePrice * item.quantity;
    const afterDiscount = basePrice - item.discount;
    const gstAmount = afterDiscount * (item.gst / 100);
    item.total = afterDiscount + gstAmount;

    setCart(newCart);
  };

  const removeCartItem = (index) => {
    setCart(cart.filter((_, i) => i !== index));
  };

  const cartTotal = cart.reduce((acc, item) => acc + item.total, 0);
  const grandTotal = cartTotal + Number(freight);

  const handleGenerateBill = async () => {
    if (!warehouseState.ready) return toast.warning('Wait for warehouse details');
    if (!selectedSupplier) return toast.error('Select a supplier');
    if (cart.length === 0) return toast.error('Add at least one product');
    if (cart.some(item => !(item.quantity > 0))) return toast.error('Enter a positive quantity for each item');

    try {
      setIsSubmitting(true);
      const payload = {
        warehouse: warehouseState.warehouse || undefined,
        supplier: selectedSupplier,
        products: cart,
        freight: Number(freight),
        notes,
        grandTotal
      };
      const res = await axios.post('/purchases', payload, { withCredentials: true });
      toast.success('Purchase Bill Created! Auto-stock updated. Bill No: ' + res.data.data.invoiceNumber);
      
      const billData = {
        invoiceNumber: res.data.data.invoiceNumber,
        date: new Date().toLocaleDateString(),
        supplier: suppliers.find(s => s._id === selectedSupplier),
        items: [...cart],
        freight: Number(freight),
        notes,
        grandTotal
      };
      
      setCreatedBill(billData);
      setCart([]);
      setFreight(0);
      setNotes('');
      setSelectedSupplier('');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create purchase bill');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleScanInvoice = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsScanning(true);
    const formData = new FormData();
    formData.append('invoice', file);

    try {
      const res = await axios.post('/purchases/scan-invoice', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        withCredentials: true
      });

      const { data } = res.data;
      if (data.supplierId) {
        setSelectedSupplier(data.supplierId);
        toast.success(`Matched Supplier: ${data.supplierName}`);
      } else {
        toast.info(`Could not match supplier: ${data.supplierName || 'Unknown'}. Please select manually.`);
      }

      setCart(data.items);
      toast.success('Invoice products extracted successfully!');

      // Reset file input
      e.target.value = '';
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || 'Failed to scan invoice image');
    } finally {
      setIsScanning(false);
    }
  };

  const handlePrint = () => {
    const printContent = document.getElementById('printable-bill').innerHTML;
    const printWindow = window.open('', '', 'height=800,width=800');
    printWindow.document.write('<html><head><title>Print Purchase Bill</title>');
    printWindow.document.write(`
      <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: #333; padding: 20px; }
        .invoice-header { display: flex; justify-content: space-between; margin-bottom: 30px; border-bottom: 2px solid #eee; padding-bottom: 20px; }
        .invoice-title { font-size: 28px; font-weight: bold; color: #1e293b; margin: 0; }
        .invoice-details { text-align: right; }
        .invoice-details p { margin: 4px 0; color: #64748b; }
        .customer-info { margin-bottom: 30px; }
        .customer-info h2 { font-size: 16px; color: #475569; border-bottom: 1px solid #eee; padding-bottom: 8px; margin-bottom: 12px; }
        .customer-info p { margin: 4px 0; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
        th, td { padding: 12px; text-align: left; border-bottom: 1px solid #eee; }
        th { background-color: #f8fafc; color: #475569; font-weight: 600; }
        .text-right { text-align: right; }
        .total-section { display: flex; justify-content: flex-end; }
        .total-box { width: 300px; border-top: 2px solid #eee; padding-top: 15px; }
        .total-row { display: flex; justify-content: space-between; margin-bottom: 8px; }
        .grand-total { font-size: 18px; font-weight: bold; border-top: 1px solid #eee; padding-top: 8px; margin-top: 8px; }
        .notes-section { margin-top: 30px; padding: 15px; background: #f8fafc; border-radius: 8px; font-size: 14px; }
      </style>
    `);
    printWindow.document.write('</head><body>');
    printWindow.document.write(printContent);
    printWindow.document.write('</body></html>');
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 250);
  };


  if (createdBill) {
    return (
      <div className="p-6 bg-slate-50 min-h-screen flex flex-col items-center">
        <div className="w-full max-w-4xl bg-white p-8 rounded-xl shadow-md border border-slate-200 mb-6 relative">
          
          {/* Hidden Printable Content */}
          <div id="printable-bill" className="hidden">
            <div className="invoice-header">
              <div>
                <h1 className="invoice-title">PURCHASE BILL</h1>
              </div>
              <div className="invoice-details">
                <p><strong>Bill No:</strong> {createdBill.invoiceNumber}</p>
                <p><strong>Date:</strong> {createdBill.date}</p>
              </div>
            </div>
            
            <div className="customer-info">
              <h2>Supplier Details:</h2>
              <p><strong>{createdBill.supplier?.companyName}</strong></p>
              <p>Contact Person: {createdBill.supplier?.contactPerson}</p>
              <p>Mobile: {createdBill.supplier?.mobile}</p>
              {createdBill.supplier?.gstNumber && <p>GST: {createdBill.supplier?.gstNumber}</p>}
            </div>

            <table>
              <thead>
                <tr>
                  <th>Item</th>
                  <th className="text-right">Qty</th>
                  <th className="text-right">Pur. Price</th>
                  <th className="text-right">GST(%)</th>
                  <th className="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {createdBill.items.map((item, i) => (
                  <tr key={i}>
                    <td>{item.name}</td>
                    <td className="text-right">{item.quantity}</td>
                    <td className="text-right">₹{item.purchasePrice}</td>
                    <td className="text-right">{item.gst}%</td>
                    <td className="text-right">₹{item.total.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="total-section">
              <div className="total-box">
                <div className="total-row">
                  <span>Cart Total:</span>
                  <span>₹{(createdBill.grandTotal - createdBill.freight).toFixed(2)}</span>
                </div>
                <div className="total-row">
                  <span>Freight Charges:</span>
                  <span>₹{createdBill.freight.toFixed(2)}</span>
                </div>
                <div className="total-row grand-total">
                  <span>Grand Total:</span>
                  <span>₹{createdBill.grandTotal.toFixed(2)}</span>
                </div>
              </div>
            </div>

            {createdBill.notes && (
              <div className="notes-section">
                <strong>Notes:</strong> {createdBill.notes}
              </div>
            )}
          </div>

          {/* Visible Screen Content */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 pb-6 border-b border-slate-100">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-800">Purchase Bill Created!</h2>
              <p className="text-slate-500 text-[13px] mt-1 font-medium">Bill #{createdBill.invoiceNumber}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => generateInvoicePDF(createdBill)} className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg font-semibold text-sm transition-all shadow-sm">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M6 2a2 2 0 00-2 2v12a2 2 0 002 2h8a2 2 0 002-2V7.414A2 2 0 0015.414 6L12 2.586A2 2 0 0010.586 2H6zm5 6a1 1 0 10-2 0v3.586l-1.293-1.293a1 1 0 10-1.414 1.414l3 3a1 1 0 001.414 0l3-3a1 1 0 00-1.414-1.414L11 11.586V8z" clipRule="evenodd" />
                </svg>
                Download PDF
              </button>
              <button onClick={handlePrint} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-semibold text-sm transition-all shadow-sm">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M5 4v3H4a2 2 0 00-2 2v3a2 2 0 002 2h1v2a2 2 0 002 2h6a2 2 0 002-2v-2h1a2 2 0 002-2V9a2 2 0 00-2-2h-1V4a2 2 0 00-2-2H7a2 2 0 00-2 2zm8 0H7v3h6V4zm0 8H7v4h6v-4z" clipRule="evenodd" />
                </svg>
                Print Receipt
              </button>
              <button onClick={() => setCreatedBill(null)} className="bg-white border border-slate-200 text-slate-700 px-4 py-2 rounded-lg font-semibold text-sm hover:bg-slate-50 transition-all shadow-sm">
                Create New Bill
              </button>
            </div>
          </div>

          <div className="bg-slate-50/70 p-5 rounded-xl border border-slate-200">
            <h3 className="text-base font-bold mb-4 text-slate-800">Bill Summary</h3>
            <div className="grid grid-cols-2 gap-4 mb-4 text-sm">
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Supplier</p>
                <p className="font-semibold text-slate-800">{createdBill.supplier?.companyName}</p>
                <p className="text-xs text-slate-500 font-mono mt-0.5">{createdBill.supplier?.mobile}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Date</p>
                <p className="font-semibold text-slate-800">{createdBill.date}</p>
              </div>
            </div>
            
            <div className="border-t border-slate-200 pt-3">
              <p className="text-xs font-medium text-slate-500 mb-1">Items ({createdBill.items.length})</p>
              <div className="flex justify-between items-center font-bold text-xl text-slate-900">
                <span>Grand Total:</span>
                <span className="text-[#10B981]">₹{createdBill.grandTotal.toFixed(2)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 bg-slate-50 min-h-screen font-['Urbanist',sans-serif]">

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-emerald-50 border border-emerald-100 rounded-xl flex items-center justify-center">
            <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Create Purchase Bill</h1>
            <p className="text-slate-500 text-[13px] mt-1 font-medium">Record supplier purchases, inward stock, and taxes</p>
          </div>
        </div>
        <div className="relative">
          <input 
            type="file" 
            id="invoice-upload" 
            accept="image/*,application/pdf" 
            className="hidden" 
            onChange={handleScanInvoice} 
            disabled={isScanning}
          />
          <label 
            htmlFor="invoice-upload" 
            className={`flex items-center gap-2 px-4 py-2 rounded-lg font-semibold text-sm border transition-all shadow-sm cursor-pointer ${isScanning ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed' : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'}`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-emerald-600" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM6.293 6.707a1 1 0 010-1.414l3-3a1 1 0 011.414 0l3 3a1 1 0 01-1.414 1.414L11 5.414V13a1 1 0 11-2 0V5.414L7.707 6.707a1 1 0 01-1.414 0z" clipRule="evenodd" />
            </svg>
            {isScanning ? 'Analyzing Invoice...' : 'Scan Auto-Invoice'}
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
            <WarehousePicker state={warehouseState} />
            <h2 className="font-bold text-base text-slate-800 mb-3">Select Supplier</h2>
            <select value={selectedSupplier} onChange={(e) => setSelectedSupplier(e.target.value)} className="w-full p-2.5 text-sm border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-[#10B981]/20 focus:border-[#10B981] text-slate-800 bg-white">
              <option value="">-- Choose Supplier --</option>
              {suppliers.map(s => <option key={s._id} value={s._id}>{s.companyName} ({s.contactPerson})</option>)}
            </select>
          </div>

          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
            <h2 className="font-bold text-base text-slate-800 mb-3 no-print">Add Products</h2>
            <select onChange={(e) => { addProductToCart(e.target.value); e.target.value=''; }} className="w-full p-2.5 text-sm border border-slate-200 rounded-lg mb-4 outline-none focus:ring-2 focus:ring-[#10B981]/20 focus:border-[#10B981] text-slate-800 bg-white no-print">
              <option value="">-- Search & Add Product --</option>
              {products.map(p => <option key={p._id} value={p._id}>{p.name} (Stock: {p.currentStock}) - ₹{p.purchasePrice}</option>)}
            </select>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 text-xs font-semibold uppercase tracking-wider">
                    <th className="px-3 py-2.5">Product</th>
                    <th className="px-3 py-2.5 w-20">Qty</th>
                    <th className="px-3 py-2.5 w-24">Pur. Price</th>
                    <th className="px-3 py-2.5 w-20">Disc(₹)</th>
                    <th className="px-3 py-2.5 w-20">GST(%)</th>
                    <th className="px-3 py-2.5">Total</th>
                    <th className="px-3 py-2.5 no-print w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {cart.map((item, i) => (
                    <tr key={i} className="hover:bg-slate-50/60">
                      <td className="px-3 py-2.5 font-semibold text-slate-800 text-sm">{item.name}</td>
                      <td className="px-3 py-2.5"><input type="number" min="0" step="any" value={item.quantity} onChange={(e) => updateCartItem(i, 'quantity', e.target.value)} className="w-full border border-slate-200 p-1.5 rounded text-sm outline-none focus:border-[#10B981]" /></td>
                      <td className="px-3 py-2.5"><input type="number" value={item.purchasePrice} onChange={(e) => updateCartItem(i, 'purchasePrice', e.target.value)} className="w-full border border-slate-200 p-1.5 rounded text-sm outline-none focus:border-[#10B981]" /></td>
                      <td className="px-3 py-2.5"><input type="number" value={item.discount} onChange={(e) => updateCartItem(i, 'discount', e.target.value)} className="w-full border border-slate-200 p-1.5 rounded text-sm outline-none focus:border-[#10B981]" /></td>
                      <td className="px-3 py-2.5 text-xs font-semibold text-slate-600">{item.gst}%</td>
                      <td className="px-3 py-2.5 font-bold text-slate-800 text-sm">₹{item.total.toFixed(2)}</td>
                      <td className="px-3 py-2.5 no-print text-center"><button onClick={() => removeCartItem(i)} className="text-rose-500 hover:text-rose-700 font-bold text-sm px-1.5 py-0.5 rounded hover:bg-rose-50">✕</button></td>
                    </tr>
                  ))}
                  {cart.length === 0 && <tr><td colSpan="7" className="p-6 text-center text-sm font-medium text-slate-400">No products added yet</td></tr>}
                </tbody>
              </table>
            </div>
            
            <div className="mt-4 no-print">
              <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1">Notes / Remarks</label>
              <textarea value={notes} onChange={e => setNotes(e.target.value)} className="w-full border border-slate-200 p-2.5 rounded-lg text-sm outline-none focus:ring-2 focus:ring-[#10B981]/20 focus:border-[#10B981] text-slate-800" rows="2" placeholder="Optional notes..."></textarea>
            </div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 h-fit sticky top-6">
          <h2 className="font-bold text-base text-slate-800 mb-4 pb-2 border-b border-slate-100">Order Summary</h2>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between text-slate-600">
              <span className="font-medium">Items Count:</span>
              <span className="font-semibold text-slate-800">{cart.length}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span className="font-medium">Cart Subtotal:</span>
              <span className="font-semibold text-slate-800">₹{cartTotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between items-center text-slate-600">
              <span className="font-medium">Freight Charges:</span>
              <input type="number" value={freight} onChange={e => setFreight(e.target.value)} className="w-24 border border-slate-200 p-1.5 rounded text-right text-sm outline-none focus:border-[#10B981] no-print" />
              <span className="hidden print:inline font-semibold text-slate-800">₹{freight}</span>
            </div>
            <div className="flex justify-between font-bold text-lg border-t border-slate-200 pt-3 text-slate-900">
              <span>Grand Total:</span>
              <span className="text-[#10B981]">₹{grandTotal.toFixed(2)}</span>
            </div>
          </div>
          <button 
            onClick={handleGenerateBill} 
            disabled={isSubmitting}
            className={`w-full mt-5 text-white py-2.5 px-4 rounded-lg font-semibold text-sm transition-all shadow-sm no-print ${isSubmitting ? 'bg-slate-400 cursor-not-allowed' : 'bg-[#10B981] hover:bg-[#059669]'}`}
          >
            {isSubmitting ? 'Saving...' : 'Save & Print Bill'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default PurchaseModule;
