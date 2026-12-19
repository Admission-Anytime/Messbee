import { commonSupplier, reorderLine } from './replenishment.mjs';
import { loadProducts, loadSuppliers } from '../../services/inventoryApi';
import WarehousePicker, { useWarehouse } from './WarehousePicker';
import React, { useState, useEffect, useRef, useCallback } from 'react';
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
  const [activeTab, setActiveTab] = useState('create'); // 'create' | 'history'
  const [productSearch, setProductSearch] = useState('');
  const [bills, setBills] = useState([]);
  const [billsLoading, setBillsLoading] = useState(false);
  const [billSearch, setBillSearch] = useState('');
  const [billPage, setBillPage] = useState(1);
  const [billTotalPages, setBillTotalPages] = useState(1);
  const [billDate, setBillDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [supplierBillNo, setSupplierBillNo] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('0');
  const [taxMode, setTaxMode] = useState('intra');
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [newSupplier, setNewSupplier] = useState({ companyName: '', contactPerson: '', mobile: '', gstNumber: '', address: '', city: '', state: '', pincode: '' });
  const [savingSupplier, setSavingSupplier] = useState(false);
  const [businessProfile, setBusinessProfile] = useState({});

  const fetchBills = useCallback(async (pageNum = billPage, query = billSearch) => {
    setBillsLoading(true);
    try {
      const { data } = await axios.get(`/purchases?page=${pageNum}&limit=15&search=${encodeURIComponent(query.trim())}`, {
        withCredentials: true,
      });
      if (data?.success) {
        setBills(data.data || []);
        setBillTotalPages(data.pagination?.pages || 1);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load purchase bills');
    } finally {
      setBillsLoading(false);
    }
  }, [billPage, billSearch]);

  useEffect(() => {
    if (activeTab === 'history') {
      fetchBills(billPage, billSearch);
    }
  }, [activeTab, billPage, billSearch, fetchBills]);

  const handleBarcodeOrSearchAdd = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const q = productSearch.trim().toLowerCase();
    if (!q) return;
    const match =
      products.find((p) => String(p.barcode || '').toLowerCase() === q || String(p.sku || '').toLowerCase() === q) ||
      products.find((p) => String(p.name || '').toLowerCase().includes(q));
    if (!match) {
      toast.warning(`No product found matching "${productSearch.trim()}"`);
      return;
    }
    const existingIdx = cart.findIndex((i) => i.product === match._id);
    if (existingIdx >= 0) {
      const nextQty = cart[existingIdx].quantity + 1;
      updateCartItem(existingIdx, 'quantity', nextQty);
      toast.success(`${match.name} qty updated to ${nextQty}`);
    } else {
      addProductToCart(match._id);
    }
    setProductSearch('');
  };

  const openBillDetail = async (billId) => {
    try {
      const { data } = await axios.get(`/purchases/${billId}`, { withCredentials: true });
      const bill = data?.data;
      if (!bill) return;
      setCreatedBill({
        invoiceNumber: bill.invoiceNumber,
        date: new Date(bill.purchaseDate || bill.createdAt).toLocaleDateString(),
        supplier: bill.supplier,
        items: (bill.products || []).map((it) => ({
          product: it.product?._id || it.product,
          name: it.product?.name || 'Product',
          quantity: it.quantity,
          purchasePrice: it.purchasePrice,
          discount: it.discount || 0,
          gst: it.gst || 0,
          total: it.total,
        })),
        grandTotal: bill.grandTotal,
      });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to load purchase bill');
    }
  };

  const invoiceRef = useRef();
  const location = useLocation();

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      loadSuppliers(),
      loadProducts(true),
      axios.get('/tenant-settings', { withCredentials: true }).catch(() => ({ data: {} }))
    ]).then(([vendors, items, tenantRes]) => {
      if (cancelled) return;
      setSuppliers(vendors);
      setProducts(items);
      setBusinessProfile(tenantRes?.data?.data?.billing || tenantRes?.data?.billing || {});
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

  const numberToWordsINR = (num) => {
    const n = Math.round(Number(num || 0));
    if (n <= 0) return 'Rupees Zero Only';
    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
      'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const twoDigits = (x) => (x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? ' ' + ones[x % 10] : ''}`);
    const threeDigits = (x) => (x >= 100 ? `${ones[Math.floor(x / 100)]} Hundred${x % 100 ? ' ' + twoDigits(x % 100) : ''}` : twoDigits(x));
    let rem = n;
    const parts = [];
    const crore = Math.floor(rem / 10000000); rem %= 10000000;
    const lakh = Math.floor(rem / 100000); rem %= 100000;
    const thousand = Math.floor(rem / 1000); rem %= 1000;
    if (crore) parts.push(`${twoDigits(crore)} Crore`);
    if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
    if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
    if (rem) parts.push(threeDigits(rem));
    return `Rupees ${parts.join(' ').trim()} Only`;
  };

  const handleQuickCreateSupplier = async (e) => {
    e.preventDefault();
    if (!newSupplier.companyName.trim() || !newSupplier.mobile.trim()) {
      return toast.warning('Company name and mobile are required');
    }
    setSavingSupplier(true);
    try {
      const { data } = await axios.post('/suppliers', newSupplier, { withCredentials: true });
      if (data?.success && data?.data) {
        setSuppliers((prev) => [data.data, ...prev]);
        setSelectedSupplier(data.data._id);
        setSupplierModalOpen(false);
        setNewSupplier({ companyName: '', contactPerson: '', mobile: '', gstNumber: '', address: '', city: '', state: '', pincode: '' });
        toast.success(`Supplier "${data.data.companyName}" added!`);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add supplier');
    } finally {
      setSavingSupplier(false);
    }
  };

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
  const grandTotal = cartTotal + Number(freight || 0);
  const summaryTotals = cart.reduce(
    (acc, item) => {
      const qty = Number(item.quantity || 0);
      const price = Number(item.purchasePrice || 0);
      const disc = Number(item.discount || 0);
      const gstPct = Number(item.gst || 0);
      const taxable = Math.max(0, qty * price - disc);
      const gstAmt = (taxable * gstPct) / 100;
      acc.subtotal += taxable;
      acc.discount += disc;
      acc.gst += gstAmt;
      return acc;
    },
    { subtotal: 0, discount: 0, gst: 0 }
  );
  const selectedSupplierObj = suppliers.find((s) => s._id === selectedSupplier);
  const dueDateStr = (() => {
    const d = new Date(billDate || Date.now());
    d.setDate(d.getDate() + Number(paymentTerms || 0));
    return d.toISOString().slice(0, 10);
  })();

  const handleGenerateBill = async () => {
    if (!warehouseState.ready) return toast.warning('Warehouse stock is still loading.');
    if (!selectedSupplier) return toast.error('Please select a supplier.');
    if (cart.length === 0) return toast.error('Please add at least one product.');
    for (const item of cart) {
      if (!(item.quantity > 0)) return toast.error(`Quantity for "${item.name}" must be greater than 0.`);
      if (Number(item.purchasePrice) < 0) return toast.error(`Purchase price for "${item.name}" cannot be negative.`);
      if (Number(item.discount) < 0 || Number(item.discount) > Number(item.quantity) * Number(item.purchasePrice)) {
        return toast.error(`Discount for "${item.name}" cannot exceed its line subtotal.`);
      }
    }
    if (Number(freight) < 0) return toast.error('Freight charges cannot be negative.');

    try {
      setIsSubmitting(true);
      const payload = {
        warehouse: warehouseState.warehouse || undefined,
        supplier: selectedSupplier,
        invoiceNumber: supplierBillNo.trim() || undefined,
        purchaseDate: billDate || undefined,
        products: cart,
        freight: Number(freight || 0),
        notes: [notes.trim(), `Due Date: ${dueDateStr}`].filter(Boolean).join('\n'),
        grandTotal
      };
      const res = await axios.post('/purchases', payload, { withCredentials: true });
      toast.success('Purchase Bill Created! Auto-stock updated. Bill No: ' + res.data.data.invoiceNumber);
      
      const billData = {
        invoiceNumber: res.data.data.invoiceNumber,
        date: new Date(billDate || Date.now()).toLocaleDateString(),
        dueDate: dueDateStr,
        taxMode,
        business: businessProfile,
        supplier: suppliers.find(s => s._id === selectedSupplier),
        items: [...cart],
        subtotal: summaryTotals.subtotal,
        discount: summaryTotals.discount,
        gstAmount: summaryTotals.gst,
        freight: Number(freight || 0),
        amountInWords: numberToWordsINR(grandTotal),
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
    const el = document.getElementById('printable-bill');
    if (!el) return toast.error('Printable bill content not ready');
    const printWindow = window.open('', '', 'height=800,width=800');
    if (!printWindow) return toast.error('Pop-up blocked! Please allow pop-ups or use Download PDF.');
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
    printWindow.document.write(el.innerHTML);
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

          {/* Professional A4 Purchase Bill Preview Sheet */}
          <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white">
            <div className="bg-emerald-800 text-white px-6 py-5 flex flex-col sm:flex-row justify-between gap-4 border-b-4 border-emerald-500">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-200">Purchase Bill</p>
                <h3 className="text-2xl font-extrabold tracking-tight mt-0.5">{createdBill.invoiceNumber}</h3>
              </div>
              <div className="sm:text-right text-xs text-emerald-100 space-y-0.5">
                <p className="text-base font-bold text-white">{createdBill.business?.companyName || 'MessBee Business'}</p>
                {(createdBill.business?.gstin || createdBill.business?.gstNumber) && (
                  <p className="font-mono">GSTIN: {createdBill.business.gstin || createdBill.business.gstNumber}</p>
                )}
                {(createdBill.business?.address || createdBill.business?.city) && (
                  <p>{[createdBill.business.address, createdBill.business.city, createdBill.business.state, createdBill.business.pincode].filter(Boolean).join(', ')}</p>
                )}
                {createdBill.business?.phone && <p>Ph: {createdBill.business.phone}</p>}
              </div>
            </div>

            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-6 bg-slate-50/70 border-b border-slate-200 text-xs">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Supplier</p>
                <p className="text-sm font-bold text-slate-900">{createdBill.supplier?.companyName || 'Supplier'}</p>
                {createdBill.supplier?.mobile && <p className="text-slate-600 mt-0.5">Ph: {createdBill.supplier.mobile}</p>}
                {createdBill.supplier?.gstNumber && <p className="text-slate-600 font-mono">GSTIN: {createdBill.supplier.gstNumber}</p>}
                {(createdBill.supplier?.address || createdBill.supplier?.city) && (
                  <p className="text-slate-600">
                    {[createdBill.supplier.address, createdBill.supplier.city, createdBill.supplier.state, createdBill.supplier.pincode].filter(Boolean).join(', ')}
                  </p>
                )}
              </div>
              <div className="sm:text-right space-y-1 text-slate-600">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Bill Details</p>
                <p>Bill Date: <strong className="text-slate-800">{createdBill.date}</strong></p>
                {createdBill.dueDate && <p>Due Date: <strong className="text-slate-800">{createdBill.dueDate}</strong></p>}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-200 text-slate-600 uppercase tracking-wider">
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Item Description</th>
                    <th className="px-4 py-3 text-right">Qty</th>
                    <th className="px-4 py-3 text-right">Rate</th>
                    <th className="px-4 py-3 text-right">Disc</th>
                    <th className="px-4 py-3 text-right">GST %</th>
                    <th className="px-4 py-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {createdBill.items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="px-4 py-3 text-slate-400 font-semibold">{idx + 1}</td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{it.name}</td>
                      <td className="px-4 py-3 text-right">{it.quantity}</td>
                      <td className="px-4 py-3 text-right">₹{Number(it.purchasePrice || 0).toFixed(2)}</td>
                      <td className="px-4 py-3 text-right">₹{Number(it.discount || 0).toFixed(2)}</td>
                      <td className="px-4 py-3 text-right">{Number(it.gst || 0)}%</td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900">₹{Number(it.total || 0).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-6 border-t border-slate-200 bg-slate-50/50 grid grid-cols-1 sm:grid-cols-2 gap-6 items-start">
              <div className="space-y-3 text-xs">
                {createdBill.amountInWords && (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Amount in Words</p>
                    <p className="font-bold text-slate-800 mt-0.5">{createdBill.amountInWords}</p>
                  </div>
                )}
                {createdBill.notes && (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Notes</p>
                    <p className="text-slate-600 whitespace-pre-line mt-0.5">{createdBill.notes}</p>
                  </div>
                )}
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
                {createdBill.subtotal !== undefined && (
                  <div className="flex justify-between text-slate-600">
                    <span>Taxable Subtotal</span>
                    <span className="font-semibold text-slate-800">₹{Number(createdBill.subtotal).toFixed(2)}</span>
                  </div>
                )}
                {createdBill.gstAmount !== undefined && (
                  <div className="flex justify-between text-slate-600">
                    <span>{createdBill.taxMode === 'inter' ? 'IGST' : 'CGST + SGST'}</span>
                    <span className="font-semibold text-slate-800">₹{Number(createdBill.gstAmount).toFixed(2)}</span>
                  </div>
                )}
                {Number(createdBill.freight || 0) > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Freight Charges</span>
                    <span className="font-semibold text-slate-800">₹{Number(createdBill.freight).toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between font-extrabold text-base border-t border-slate-200 pt-2 text-slate-900">
                  <span>Grand Total</span>
                  <span className="text-emerald-700">₹{Number(createdBill.grandTotal || 0).toFixed(2)}</span>
                </div>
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
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Purchase Bills</h1>
            <p className="text-slate-500 text-[13px] mt-1 font-medium">Record supplier purchases, inward stock, and view bill history</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-white border border-slate-200 p-1 rounded-xl shadow-xs">
            <button
              type="button"
              onClick={() => setActiveTab('create')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${activeTab === 'create' ? 'bg-[#10B981] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
            >
              + Create Bill
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all ${activeTab === 'history' ? 'bg-[#10B981] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
            >
              All Purchase Bills
            </button>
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
      </div>

      {activeTab === 'history' ? (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <input
              type="text"
              value={billSearch}
              onChange={(e) => { setBillSearch(e.target.value); setBillPage(1); }}
              placeholder="Search by bill number..."
              className="w-full sm:max-w-sm px-3.5 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#10B981]"
            />
            <button
              type="button"
              onClick={() => fetchBills(billPage, billSearch)}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors self-start sm:self-auto"
            >
              Refresh
            </button>
          </div>
          {billsLoading ? (
            <p className="p-8 text-center text-sm text-slate-500">Loading purchase bills...</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 text-xs font-semibold uppercase tracking-wider">
                    <th className="px-4 py-3">Bill No</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Supplier</th>
                    <th className="px-4 py-3">Items</th>
                    <th className="px-4 py-3">Grand Total</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {bills.map((bill) => (
                    <tr key={bill._id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-bold text-slate-800">{bill.invoiceNumber}</td>
                      <td className="px-4 py-3 text-slate-500">{new Date(bill.purchaseDate || bill.createdAt).toLocaleDateString()}</td>
                      <td className="px-4 py-3 font-semibold text-slate-800">{bill.supplier?.companyName || 'Supplier'}</td>
                      <td className="px-4 py-3 text-slate-600">{(bill.products || []).length} item(s)</td>
                      <td className="px-4 py-3 font-bold text-emerald-700">₹{Number(bill.grandTotal || 0).toFixed(2)}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openBillDetail(bill._id)}
                          className="text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 rounded-lg transition-colors"
                        >
                          View / Print / PDF
                        </button>
                      </td>
                    </tr>
                  ))}
                  {bills.length === 0 && (
                    <tr><td colSpan="6" className="p-8 text-center text-sm text-slate-400">No purchase bills found.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
          {!billsLoading && bills.length > 0 && (
            <div className="p-4 border-t border-slate-200 flex justify-between items-center bg-slate-50/50 text-xs font-semibold text-slate-600">
              <span>Page {billPage} of {billTotalPages}</span>
              <div className="space-x-2">
                <button type="button" disabled={billPage <= 1} onClick={() => setBillPage((p) => Math.max(1, p - 1))} className="px-3 py-1.5 border border-slate-200 rounded-lg bg-white disabled:opacity-40">Previous</button>
                <button type="button" disabled={billPage >= billTotalPages} onClick={() => setBillPage((p) => p + 1)} className="px-3 py-1.5 border border-slate-200 rounded-lg bg-white disabled:opacity-40">Next</button>
              </div>
            </div>
          )}
        </div>
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-5">
          {/* Zoho/Tally Purchase Bill Header Metadata */}
          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Supplier Bill No</label>
              <input
                type="text"
                value={supplierBillNo}
                onChange={(e) => setSupplierBillNo(e.target.value)}
                placeholder="AUTO"
                className="w-full px-2.5 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg outline-none focus:border-[#10B981]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Bill Date</label>
              <input
                type="date"
                value={billDate}
                onChange={(e) => setBillDate(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg outline-none focus:border-[#10B981]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Terms (Due: {dueDateStr})</label>
              <select
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg bg-white outline-none focus:border-[#10B981]"
              >
                <option value="0">Due on Receipt</option>
                <option value="7">Net 7 Days</option>
                <option value="15">Net 15 Days</option>
                <option value="30">Net 30 Days</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Tax Type</label>
              <select
                value={taxMode}
                onChange={(e) => setTaxMode(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg bg-white outline-none focus:border-[#10B981]"
              >
                <option value="intra">Intra-State (CGST+SGST)</option>
                <option value="inter">Inter-State (IGST)</option>
              </select>
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 space-y-3">
            <WarehousePicker state={warehouseState} />
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-base text-slate-800">Supplier (Vendor)</h2>
              <button
                type="button"
                onClick={() => setSupplierModalOpen(true)}
                className="text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1 rounded-lg transition-colors"
              >
                + New Supplier
              </button>
            </div>
            <select value={selectedSupplier} onChange={(e) => setSelectedSupplier(e.target.value)} className="w-full p-2.5 text-sm border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-[#10B981]/20 focus:border-[#10B981] text-slate-800 bg-white">
              <option value="">-- Choose Supplier --</option>
              {suppliers.map(s => <option key={s._id} value={s._id}>{s.companyName}{s.contactPerson ? ` (${s.contactPerson})` : ''}</option>)}
            </select>
            {selectedSupplierObj && (
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600">
                <span><strong>Mobile:</strong> {selectedSupplierObj.mobile || '—'}</span>
                {selectedSupplierObj.gstNumber && <span><strong>GSTIN:</strong> <span className="font-mono">{selectedSupplierObj.gstNumber}</span></span>}
                {(selectedSupplierObj.address || selectedSupplierObj.city) && (
                  <span><strong>Address:</strong> {[selectedSupplierObj.address, selectedSupplierObj.city, selectedSupplierObj.state, selectedSupplierObj.pincode].filter(Boolean).join(', ')}</span>
                )}
              </div>
            )}
          </div>

          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
            <div className="flex items-center justify-between mb-3 no-print">
              <h2 className="font-bold text-base text-slate-800">Add Products <span className="text-xs font-semibold text-slate-400">({products.length} available)</span></h2>
              <button
                type="button"
                onClick={() => loadProducts(true).then((list) => { setProducts(Array.isArray(list) ? list : []); toast.success('Products refreshed'); })}
                className="text-xs font-semibold text-slate-600 hover:text-emerald-700 bg-slate-100 hover:bg-emerald-50 px-2.5 py-1 rounded-lg transition-colors"
              >
                ↻ Refresh Products
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3 no-print">
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                onKeyDown={handleBarcodeOrSearchAdd}
                placeholder="Scan Barcode / SKU / Type name & press Enter..."
                className="w-full p-2.5 text-sm border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-[#10B981]/20 focus:border-[#10B981] text-slate-800 bg-white"
              />
              <select onChange={(e) => { addProductToCart(e.target.value); e.target.value=''; }} className="w-full p-2.5 text-sm border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-[#10B981]/20 focus:border-[#10B981] text-slate-800 bg-white">
                <option value="">-- Choose Product ({products.length}) --</option>
                {products
                  .filter((p) => !productSearch.trim() || [p.name, p.sku, p.barcode].some((v) => String(v || '').toLowerCase().includes(productSearch.trim().toLowerCase())))
                  .map(p => <option key={p._id} value={p._id}>{p.name} ({p.sku || 'No SKU'}) · Stock: {p.currentStock} · ₹{p.purchasePrice}</option>)}
              </select>
            </div>
            {productSearch.trim() && (
              <div className="mb-4 max-h-44 overflow-y-auto border border-emerald-200 rounded-xl divide-y divide-slate-100 bg-emerald-50/20 no-print">
                {products
                  .filter((p) => [p.name, p.sku, p.barcode].some((v) => String(v || '').toLowerCase().includes(productSearch.trim().toLowerCase())))
                  .slice(0, 8)
                  .map((p) => (
                    <button
                      key={p._id}
                      type="button"
                      onClick={() => { addProductToCart(p._id); setProductSearch(''); }}
                      className="w-full px-3.5 py-2 text-left flex items-center justify-between hover:bg-emerald-50 transition-colors"
                    >
                      <div>
                        <p className="text-xs font-bold text-slate-800">{p.name}</p>
                        <p className="text-[11px] text-slate-500">SKU: {p.sku || '—'}{p.barcode ? ` · Barcode: ${p.barcode}` : ''}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-bold text-emerald-700">₹{p.purchasePrice}</p>
                        <p className="text-[10px] font-semibold text-slate-500">Stock: {p.currentStock}</p>
                      </div>
                    </button>
                  ))}
              </div>
            )}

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
                      <td className="px-3 py-2.5">
                        <select value={item.gst} onChange={(e) => updateCartItem(i, 'gst', e.target.value)} className="border border-slate-200 p-1 rounded text-xs font-semibold text-slate-700 bg-white outline-none focus:border-[#10B981]">
                          {[0, 5, 12, 18, 28].map(rate => <option key={rate} value={rate}>{rate}%</option>)}
                        </select>
                      </td>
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
          <h2 className="font-bold text-base text-slate-800 mb-4 pb-2 border-b border-slate-100">Bill Summary</h2>
          <div className="space-y-2.5 text-sm">
            <div className="flex justify-between text-slate-600">
              <span className="font-medium">Items Count:</span>
              <span className="font-semibold text-slate-800">{cart.length}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span className="font-medium">Taxable Subtotal:</span>
              <span className="font-semibold text-slate-800">₹{summaryTotals.subtotal.toFixed(2)}</span>
            </div>
            {summaryTotals.discount > 0 && (
              <div className="flex justify-between text-rose-600">
                <span className="font-medium">Discount:</span>
                <span className="font-semibold">-₹{summaryTotals.discount.toFixed(2)}</span>
              </div>
            )}
            {taxMode === 'intra' ? (
              <div className="flex justify-between text-slate-600">
                <span className="font-medium">CGST + SGST:</span>
                <span className="font-semibold text-slate-800">₹{(summaryTotals.gst / 2).toFixed(2)} + ₹{(summaryTotals.gst / 2).toFixed(2)}</span>
              </div>
            ) : (
              <div className="flex justify-between text-slate-600">
                <span className="font-medium">IGST:</span>
                <span className="font-semibold text-slate-800">₹{summaryTotals.gst.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between items-center text-slate-600">
              <span className="font-medium">Freight Charges:</span>
              <input type="number" min="0" value={freight} onChange={e => setFreight(e.target.value)} className="w-24 border border-slate-200 p-1.5 rounded text-right text-sm outline-none focus:border-[#10B981] no-print" />
              <span className="hidden print:inline font-semibold text-slate-800">₹{freight}</span>
            </div>
            <div className="flex justify-between font-bold text-lg border-t border-slate-200 pt-3 text-slate-900">
              <span>Grand Total:</span>
              <span className="text-[#10B981]">₹{grandTotal.toFixed(2)}</span>
            </div>
            <p className="text-[11px] font-semibold text-slate-500 bg-slate-50 rounded-lg px-2.5 py-1.5">
              {numberToWordsINR(grandTotal)}
            </p>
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
      )}

      {supplierModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4" onClick={() => !savingSupplier && setSupplierModalOpen(false)}>
          <form onSubmit={handleQuickCreateSupplier} onClick={(e) => e.stopPropagation()} className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Quick Add Supplier</h3>
              <button type="button" onClick={() => setSupplierModalOpen(false)} className="text-slate-400 hover:text-slate-700 text-lg">×</button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Company Name *</label>
                <input required value={newSupplier.companyName} onChange={(e) => setNewSupplier({ ...newSupplier, companyName: e.target.value })} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Mobile *</label>
                <input required value={newSupplier.mobile} onChange={(e) => setNewSupplier({ ...newSupplier, mobile: e.target.value })} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Contact Person</label>
                <input value={newSupplier.contactPerson} onChange={(e) => setNewSupplier({ ...newSupplier, contactPerson: e.target.value })} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">GSTIN</label>
                <input value={newSupplier.gstNumber} onChange={(e) => setNewSupplier({ ...newSupplier, gstNumber: e.target.value.toUpperCase() })} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Address</label>
              <textarea rows="2" value={newSupplier.address} onChange={(e) => setNewSupplier({ ...newSupplier, address: e.target.value })} placeholder="Street, area, landmark..." className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">City</label>
                <input value={newSupplier.city} onChange={(e) => setNewSupplier({ ...newSupplier, city: e.target.value })} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">State</label>
                <input value={newSupplier.state} onChange={(e) => setNewSupplier({ ...newSupplier, state: e.target.value })} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Pincode</label>
                <input value={newSupplier.pincode} onChange={(e) => setNewSupplier({ ...newSupplier, pincode: e.target.value })} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setSupplierModalOpen(false)} className="px-4 py-2 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" disabled={savingSupplier} className="px-4 py-2 text-xs font-semibold text-white bg-[#10B981] hover:bg-[#059669] rounded-lg disabled:opacity-50">
                {savingSupplier ? 'Saving...' : 'Save Supplier'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default PurchaseModule;
