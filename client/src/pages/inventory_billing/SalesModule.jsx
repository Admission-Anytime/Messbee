import { loadProducts, loadCategories } from '../../services/inventoryApi';
import WarehousePicker, { useWarehouse } from './WarehousePicker';
import { lineAmount, billAmount } from './saleMath.mjs';
import React, { useState, useEffect, useCallback } from 'react';
import axios from '../../context/axios';
import { toast } from 'react-toastify';
import { generateInvoicePDF } from '../../utils/generateInvoicePDF';

import { display } from './StockFields';

const SalesModule = () => {
  const [config, setConfig] = useState(null);
  const [categories, setCategories] = useState([]);
  const [customers, setCustomers] = useState([]);
  const warehouseState = useWarehouse(true);
  const [catalog, setProducts] = useState([]);
  const products = catalog.map((p) => {
    const whQty = warehouseState.available(p._id);
    const fallbackStock = Number(p.currentStock ?? 0);
    return { ...p, currentStock: whQty > 0 ? whQty : fallbackStock };
  });
  const [cart, setCart] = useState([]);
  const [selectedCustomer, setSelectedCustomer] = useState('');
  const [createdInvoice, setCreatedInvoice] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState('create'); // 'create' | 'history'
  const [productSearch, setProductSearch] = useState('');
  const [invoices, setInvoices] = useState([]);
  const [invoicesLoading, setInvoicesLoading] = useState(false);
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [invoicePage, setInvoicePage] = useState(1);
  const [invoiceTotalPages, setInvoiceTotalPages] = useState(1);
  const [invoiceDate, setInvoiceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [paymentTerms, setPaymentTerms] = useState('0'); // days
  const [taxMode, setTaxMode] = useState('intra'); // 'intra' (CGST+SGST) | 'inter' (IGST)
  const [roundOffEnabled, setRoundOffEnabled] = useState(false);
  const [paymentStatus, setPaymentStatus] = useState('paid');
  const [paymentMode, setPaymentMode] = useState('upi');
  const [paymentRef, setPaymentRef] = useState('');
  const [placeOfSupply, setPlaceOfSupply] = useState('Uttar Pradesh');
  const [poNumber, setPoNumber] = useState('');
  const [ewayBillNo, setEwayBillNo] = useState('');
  const [paidAmountInput, setPaidAmountInput] = useState('');
  const [notes, setNotes] = useState('');
  const [terms, setTerms] = useState('Goods once sold will not be taken back. Payment due as per terms.');
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [newCustomer, setNewCustomer] = useState({ customerName: '', mobile: '', email: '', gstin: '', address: '' });
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [businessProfile, setBusinessProfile] = useState({});

  const fetchInvoices = useCallback(async (pageNum = invoicePage, query = invoiceSearch) => {
    setInvoicesLoading(true);
    try {
      const { data } = await axios.get(`/sales?page=${pageNum}&limit=15&search=${encodeURIComponent(query.trim())}`, {
        withCredentials: true,
      });
      if (data?.success) {
        setInvoices(data.data || []);
        setInvoiceTotalPages(data.pagination?.pages || 1);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load invoices');
    } finally {
      setInvoicesLoading(false);
    }
  }, [invoicePage, invoiceSearch]);
  
  useEffect(() => {
    Promise.all([axios.get('/products/master'), loadCategories(), axios.get('/tenant-settings', { withCredentials: true }).catch(() => ({ data: {} }))])
      .then(([settings, list, tenantRes]) => {
        setConfig(settings.data);
        setCategories(list);
        const billing = tenantRes?.data?.data?.billing || tenantRes?.data?.billing || {};
        setBusinessProfile(billing);
        if (billing.termsText) setTerms(billing.termsText);
      })
      .catch(() => toast.warning('Invoice field settings unavailable'));
    // 1. Fetch customers and products
    Promise.all([
      axios.get('/customers?limit=100', { withCredentials: true }),
      loadProducts(true)
    ]).then(([customerRes, productRes]) => {
      setCustomers(customerRes.data?.data || []);
      setProducts(Array.isArray(productRes) ? productRes : []);
    }).catch(err => toast.error('Failed to initialize sales module'));
  }, []);

  useEffect(() => {
    if (activeTab === 'history') {
      fetchInvoices(invoicePage, invoiceSearch);
    }
  }, [activeTab, invoicePage, invoiceSearch, fetchInvoices]);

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
    if (match.currentStock <= 0) {
      toast.error(`"${match.name}" is out of stock`);
      return;
    }
    const existingIdx = cart.findIndex((i) => i.product === match._id);
    if (existingIdx >= 0) {
      const nextQty = cart[existingIdx].quantity + 1;
      if (nextQty > match.currentStock) {
        toast.warning(`Only ${match.currentStock} unit(s) available`);
        return;
      }
      updateCartItem(existingIdx, 'quantity', nextQty);
      toast.success(`${match.name} qty updated to ${nextQty}`);
    } else {
      addProductToCart(match._id);
    }
    setProductSearch('');
  };

  const openInvoiceDetail = async (saleId) => {
    try {
      const { data } = await axios.get(`/sales/${saleId}`, { withCredentials: true });
      const sale = data?.data;
      if (!sale) return;
      setCreatedInvoice({
        invoiceNumber: sale.invoiceNumber,
        date: new Date(sale.salesDate || sale.createdAt).toLocaleDateString(),
        business: businessProfile,
        customer: sale.customer,
        items: (sale.products || []).map((it) => ({
          product: it.product?._id || it.product,
          name: it.product?.name || 'Product',
          quantity: it.quantity,
          sellingPrice: it.sellingPrice,
          discount: it.discount || 0,
          gst: it.gst || 0,
          total: it.total,
        })),
        grandTotal: sale.grandTotal,
        paidAmount: sale.paidAmount,
        balanceAmount: sale.balanceAmount,
        paymentStatus: sale.paymentStatus,
        amountInWords: numberToWordsINR(sale.grandTotal),
        notes: sale.notes || '',
      });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to load invoice details');
    }
  };

  const shareInvoiceOnWhatsApp = (inv) => {
    if (!inv) return;
    const mobile = String(inv.customer?.mobile || '').replace(/\D/g, '');
    const lines = [
      `*Sales Invoice: ${inv.invoiceNumber}*`,
      `Date: ${inv.date}`,
      inv.customer?.customerName ? `Customer: ${inv.customer.customerName}` : '',
      '',
      ...(inv.items || []).map((it) => `• ${it.name} × ${it.quantity} = ₹${Number(it.total || 0).toFixed(2)}`),
      '',
      `*Grand Total: ₹${Number(inv.grandTotal || 0).toFixed(2)}*`,
    ].filter((l) => l !== undefined && l !== null && l !== false);
    const url = mobile
      ? `https://wa.me/${mobile}?text=${encodeURIComponent(lines.join('\n'))}`
      : `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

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

  const handleQuickCreateCustomer = async (e) => {
    e.preventDefault();
    if (!newCustomer.customerName.trim() || !newCustomer.mobile.trim()) {
      return toast.warning('Customer name and mobile are required');
    }
    setSavingCustomer(true);
    try {
      const { data } = await axios.post('/customers', { ...newCustomer, gstNumber: newCustomer.gstin }, { withCredentials: true });
      if (data?.success && data?.data) {
        setCustomers((prev) => [data.data, ...prev]);
        setSelectedCustomer(data.data._id);
        setCustomerModalOpen(false);
        setNewCustomer({ customerName: '', mobile: '', email: '', gstin: '', address: '' });
        toast.success(`Customer "${data.data.customerName}" added!`);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add customer');
    } finally {
      setSavingCustomer(false);
    }
  };

  const addProductToCart = (productId) => {
    const product = products.find(p => p._id === productId);
    if (!product) return;
    if (cart.find(item => item.product === productId)) {
      toast.info('Product already in invoice. Update quantity.');
      return;
    }
    setCart([...cart, { 
      product: product._id, 
      name: product.name, 
      quantity: 1, 
      sellingPrice: product.sellingPrice, 
      discount: 0, 
      gst: product.gstPercentage,
      total: lineAmount({ quantity: 1, sellingPrice: product.sellingPrice, gst: product.gstPercentage })
    }]);
  };

  const updateCartItem = (index, field, value) => {
    const newCart = [...cart];
    newCart[index][field] = Number(value);
    
    // Recalculate total
    const item = newCart[index];
    item.total = lineAmount(item);

    setCart(newCart);
  };

  const removeCartItem = (index) => {
    setCart(cart.filter((_, i) => i !== index));
  };

  const rawTotal = billAmount(cart);
  const roundedTotal = roundOffEnabled ? Math.round(rawTotal) : rawTotal;
  const roundOffDiff = Number((roundedTotal - rawTotal).toFixed(2));
  const grandTotal = roundedTotal;
  const summaryTotals = cart.reduce(
    (acc, item) => {
      const qty = Number(item.quantity || 0);
      const price = Number(item.sellingPrice || 0);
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
  const effectivePaid = paymentStatus === 'paid' ? grandTotal : paymentStatus === 'unpaid' ? 0 : Math.min(grandTotal, Math.max(0, Number(paidAmountInput || 0)));
  const balanceDue = Math.max(0, grandTotal - effectivePaid);
  const selectedCustomerObj = customers.find((c) => c._id === selectedCustomer);
  const dueDateStr = (() => {
    const d = new Date(invoiceDate || Date.now());
    d.setDate(d.getDate() + Number(paymentTerms || 0));
    return d.toISOString().slice(0, 10);
  })();

  const handleGenerateInvoice = async () => {
    if (!selectedCustomer) return toast.error('Please select a customer before generating the invoice.');
    if (!warehouseState.ready) return toast.warning('Warehouse stock is still loading. Please wait a moment.');
    if (cart.length === 0) return toast.error('Please add at least one product to the invoice.');

    for (const item of cart) {
      const prod = products.find(p => p._id === item.product);
      const maxAvail = prod ? prod.currentStock : warehouseState.available(item.product);
      if (!item.quantity || item.quantity < 1) {
        return toast.error(`Invalid quantity for "${item.name}". Minimum quantity is 1.`);
      }
      if (maxAvail <= 0) {
        return toast.error(`"${item.name}" is out of stock.`);
      }
      if (item.quantity > maxAvail) {
        warehouseState.refresh();
        return toast.error(`Insufficient stock for "${item.name}": requested ${item.quantity}, only ${maxAvail} available.`);
      }
      if (Number(item.sellingPrice) < 0) {
        return toast.error(`Selling price for "${item.name}" cannot be negative.`);
      }
      if (Number(item.discount) < 0 || Number(item.discount) > Number(item.quantity) * Number(item.sellingPrice)) {
        return toast.error(`Discount for "${item.name}" cannot exceed its line subtotal.`);
      }
    }
    if (paymentStatus === 'partially_paid' && (Number(paidAmountInput) <= 0 || Number(paidAmountInput) >= grandTotal)) {
      return toast.error('For Partially Paid invoices, enter an amount greater than ₹0 and less than Grand Total.');
    }

    try {
      setIsSubmitting(true);
      const payload = {
        warehouse: warehouseState.warehouse || undefined,
        customer: selectedCustomer,
        salesDate: invoiceDate || undefined,
        products: cart,
        grandTotal: rawTotal,
        paidAmount: effectivePaid,
        balanceAmount: balanceDue,
        paymentStatus,
        notes: [
          placeOfSupply ? `Place of Supply: ${placeOfSupply}` : '',
          poNumber.trim() ? `PO Ref: ${poNumber.trim()}` : '',
          ewayBillNo.trim() ? `E-Way / Vehicle: ${ewayBillNo.trim()}` : '',
          paymentStatus !== 'unpaid' ? `Payment Mode: ${paymentMode.toUpperCase()}${paymentRef.trim() ? ` (Ref: ${paymentRef.trim()})` : ''}` : '',
          notes.trim(),
          roundOffEnabled && roundOffDiff !== 0 ? `Round Off: ${roundOffDiff >= 0 ? '+' : ''}₹${roundOffDiff.toFixed(2)}` : '',
          terms.trim() ? `Terms: ${terms.trim()}` : '',
        ].filter(Boolean).join('\n'),
      };
      const res = await axios.post('/sales', payload, { withCredentials: true });
      toast.success('Sales Invoice Created! Invoice No: ' + res.data.data.invoiceNumber);
      
      const invoiceData = {
        invoiceNumber: res.data.data.invoiceNumber,
        date: new Date(invoiceDate || Date.now()).toLocaleDateString(),
        dueDate: dueDateStr,
        taxMode,
        placeOfSupply,
        paymentMode: paymentStatus !== 'unpaid' ? paymentMode : '',
        paymentRef: paymentRef.trim(),
        poNumber: poNumber.trim(),
        ewayBillNo: ewayBillNo.trim(),
        business: businessProfile,
        customer: customers.find(c => c._id === selectedCustomer),
        items: cart.map(item => {
          const product = products.find(p => p._id === item.product);
          if (!product || !config) return item;
          const extra = config.fields.filter(f => f.invoice && !f.archived).flatMap(f => {
            const value = display(config, categories, f, product);
            return value ? [f.label + ' ' + value] : [];
          });
          return { ...item, name: [item.name, ...extra].join(' · ') };
        }),
        subtotal: summaryTotals.subtotal,
        discount: summaryTotals.discount,
        gstAmount: summaryTotals.gst,
        grandTotal: rawTotal,
        paidAmount: effectivePaid,
        balanceAmount: balanceDue,
        paymentStatus,
        amountInWords: numberToWordsINR(rawTotal),
        notes: payload.notes,
      };
      setCreatedInvoice(invoiceData);
      setCart([]);
      warehouseState.refresh();
    } catch (err) {
      warehouseState.refresh();
      toast.error(err.response?.data?.message || 'Failed to create invoice');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePrint = () => {
    const el = document.getElementById('printable-invoice');
    if (!el) return toast.error('Printable invoice content not ready');
    const printWindow = window.open('', '', 'height=800,width=800');
    if (!printWindow) return toast.error('Pop-up blocked! Please allow pop-ups or use Download PDF.');
    printWindow.document.write('<html><head><title>Print Invoice</title>');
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
        .total-row { display: flex; justify-content: space-between; font-size: 18px; font-weight: bold; }
      </style>
    `);
    printWindow.document.write('</head><body>');
    printWindow.document.write(el.innerHTML);
    printWindow.document.write('</body></html>');
    printWindow.document.close();
    printWindow.focus();
    // Use a slight timeout to ensure styles are applied before printing
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 250);
  };


  if (createdInvoice) {
    return (
      <div className="p-6 bg-slate-50 min-h-screen flex flex-col items-center">
        <div className="w-full max-w-4xl bg-white p-8 rounded-xl shadow-md border border-slate-200 mb-6 relative">
          
          {/* Hidden Printable Content */}
          <div id="printable-invoice" className="hidden">
            <div className="invoice-header">
              <div>
                <h1 className="invoice-title">INVOICE</h1>
              </div>
              <div className="invoice-details">
                <p><strong>Invoice No:</strong> {createdInvoice.invoiceNumber}</p>
                <p><strong>Date:</strong> {createdInvoice.date}</p>
              </div>
            </div>
            
            <div className="customer-info">
              <h2>Billed To:</h2>
              <p><strong>{createdInvoice.customer?.customerName}</strong></p>
              <p>Mobile: {createdInvoice.customer?.mobile}</p>
              {createdInvoice.customer?.email && <p>Email: {createdInvoice.customer?.email}</p>}
              {createdInvoice.customer?.address && <p>Address: {createdInvoice.customer?.address}</p>}
            </div>

            <table>
              <thead>
                <tr>
                  <th>Item</th>
                  <th className="text-right">Qty</th>
                  <th className="text-right">Price</th>
                  <th className="text-right">GST(%)</th>
                  <th className="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {createdInvoice.items.map((item, i) => (
                  <tr key={i}>
                    <td>{item.name}</td>
                    <td className="text-right">{item.quantity}</td>
                    <td className="text-right">₹{item.sellingPrice}</td>
                    <td className="text-right">{item.gst}%</td>
                    <td className="text-right">₹{item.total.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="total-section">
              <div className="total-box">
                <div className="total-row">
                  <span>Grand Total:</span>
                  <span>₹{createdInvoice.grandTotal.toFixed(2)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Visible Screen Content */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 pb-6 border-b border-slate-100">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-800">Invoice Created Successfully!</h2>
              <p className="text-slate-500 text-[13px] mt-1 font-medium">Invoice #{createdInvoice.invoiceNumber}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => generateInvoicePDF(createdInvoice)} className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg font-semibold text-sm transition-all shadow-sm">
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
              <button onClick={() => shareInvoiceOnWhatsApp(createdInvoice)} className="flex items-center gap-2 bg-emerald-50 text-emerald-700 border border-emerald-200 px-4 py-2 rounded-lg font-semibold text-sm hover:bg-emerald-100 transition-all shadow-sm">
                Share on WhatsApp
              </button>
              <button onClick={() => setCreatedInvoice(null)} className="bg-white border border-slate-200 text-slate-700 px-4 py-2 rounded-lg font-semibold text-sm hover:bg-slate-50 transition-all shadow-sm">
                Back to Billing
              </button>
            </div>
          </div>

          {/* Professional A4 Tax Invoice Preview Sheet */}
          <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white">
            {/* Emerald Tax Invoice Banner */}
            <div className="bg-emerald-800 text-white px-6 py-5 flex flex-col sm:flex-row justify-between gap-4 border-b-4 border-emerald-500">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-200">Tax Invoice</p>
                <h3 className="text-2xl font-extrabold tracking-tight mt-0.5">{createdInvoice.invoiceNumber}</h3>
              </div>
              <div className="sm:text-right text-xs text-emerald-100 space-y-0.5">
                <p className="text-base font-bold text-white">{createdInvoice.business?.companyName || 'MessBee Business'}</p>
                {(createdInvoice.business?.gstin || createdInvoice.business?.gstNumber) && (
                  <p className="font-mono">GSTIN: {createdInvoice.business.gstin || createdInvoice.business.gstNumber}</p>
                )}
                {(createdInvoice.business?.address || createdInvoice.business?.city) && (
                  <p>{[createdInvoice.business.address, createdInvoice.business.city, createdInvoice.business.state, createdInvoice.business.pincode].filter(Boolean).join(', ')}</p>
                )}
                {createdInvoice.business?.phone && <p>Ph: {createdInvoice.business.phone}</p>}
              </div>
            </div>

            {/* Billed To & Invoice Details */}
            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-6 bg-slate-50/70 border-b border-slate-200 text-xs">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Billed To</p>
                <p className="text-sm font-bold text-slate-900">{createdInvoice.customer?.customerName || 'Walk-in Customer'}</p>
                {createdInvoice.customer?.mobile && <p className="text-slate-600 mt-0.5">Ph: {createdInvoice.customer.mobile}</p>}
                {(createdInvoice.customer?.gstin || createdInvoice.customer?.gstNumber) && <p className="text-slate-600 font-mono">GSTIN: {createdInvoice.customer.gstin || createdInvoice.customer.gstNumber}</p>}
                {createdInvoice.customer?.address && <p className="text-slate-600">{createdInvoice.customer.address}</p>}
              </div>
              <div className="sm:text-right space-y-1 text-slate-600">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Invoice Details</p>
                <p>Date Issued: <strong className="text-slate-800">{createdInvoice.date}</strong></p>
                {createdInvoice.dueDate && <p>Due Date: <strong className="text-slate-800">{createdInvoice.dueDate}</strong></p>}
                {createdInvoice.paymentStatus && (
                  <p>
                    Status:{' '}
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800">
                      {createdInvoice.paymentStatus.replace('_', ' ')}
                    </span>
                  </p>
                )}
              </div>
            </div>

            {/* Itemized Table */}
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
                  {createdInvoice.items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="px-4 py-3 text-slate-400 font-semibold">{idx + 1}</td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{it.name}</td>
                      <td className="px-4 py-3 text-right">{it.quantity}</td>
                      <td className="px-4 py-3 text-right">₹{Number(it.sellingPrice || 0).toFixed(2)}</td>
                      <td className="px-4 py-3 text-right">₹{Number(it.discount || 0).toFixed(2)}</td>
                      <td className="px-4 py-3 text-right">{Number(it.gst || 0)}%</td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900">₹{Number(it.total || 0).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Bottom Summary */}
            <div className="p-6 border-t border-slate-200 bg-slate-50/50 grid grid-cols-1 sm:grid-cols-2 gap-6 items-start">
              <div className="space-y-3 text-xs">
                {createdInvoice.amountInWords && (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Amount in Words</p>
                    <p className="font-bold text-slate-800 mt-0.5">{createdInvoice.amountInWords}</p>
                  </div>
                )}
                {createdInvoice.notes && (
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Notes &amp; Terms</p>
                    <p className="text-slate-600 whitespace-pre-line mt-0.5">{createdInvoice.notes}</p>
                  </div>
                )}
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
                {createdInvoice.subtotal !== undefined && (
                  <div className="flex justify-between text-slate-600">
                    <span>Taxable Subtotal</span>
                    <span className="font-semibold text-slate-800">₹{Number(createdInvoice.subtotal).toFixed(2)}</span>
                  </div>
                )}
                {createdInvoice.gstAmount !== undefined && (
                  <div className="flex justify-between text-slate-600">
                    <span>{createdInvoice.taxMode === 'inter' ? 'IGST' : 'CGST + SGST'}</span>
                    <span className="font-semibold text-slate-800">₹{Number(createdInvoice.gstAmount).toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between font-extrabold text-base border-t border-slate-200 pt-2 text-slate-900">
                  <span>Grand Total</span>
                  <span className="text-emerald-700">₹{Number(createdInvoice.grandTotal || 0).toFixed(2)}</span>
                </div>
                {createdInvoice.balanceAmount !== undefined && (
                  <div className="flex justify-between text-[11px] text-slate-500 pt-1">
                    <span>Paid: ₹{Number(createdInvoice.paidAmount || 0).toFixed(2)}</span>
                    <span className={createdInvoice.balanceAmount > 0 ? 'text-rose-600 font-bold' : 'text-emerald-700 font-semibold'}>
                      Balance: ₹{Number(createdInvoice.balanceAmount || 0).toFixed(2)}
                    </span>
                  </div>
                )}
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
            <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" /></svg>
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Billing &amp; Sales Invoices</h1>
            <p className="text-slate-500 text-[13px] mt-1 font-medium">Generate GST invoices, scan barcodes, download PDF &amp; manage billing history</p>
          </div>
        </div>
        <div className="flex bg-white border border-slate-200 p-1 rounded-xl shadow-xs">
          <button
            type="button"
            onClick={() => setActiveTab('create')}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${activeTab === 'create' ? 'bg-[#10B981] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
          >
            + Create Invoice
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${activeTab === 'history' ? 'bg-[#10B981] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
          >
            All Invoices
          </button>
        </div>
      </div>

      {activeTab === 'history' ? (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <input
              type="text"
              value={invoiceSearch}
              onChange={(e) => { setInvoiceSearch(e.target.value); setInvoicePage(1); }}
              placeholder="Search by invoice number (e.g. INV-0001)..."
              className="w-full sm:max-w-sm px-3.5 py-2 text-sm border border-slate-200 rounded-lg outline-none focus:border-[#10B981]"
            />
            <button
              type="button"
              onClick={() => fetchInvoices(invoicePage, invoiceSearch)}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors self-start sm:self-auto"
            >
              Refresh
            </button>
          </div>

          {invoicesLoading ? (
            <p className="p-8 text-center text-sm text-slate-500">Loading invoices...</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 text-xs font-semibold uppercase tracking-wider">
                    <th className="px-4 py-3">Invoice No</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Items</th>
                    <th className="px-4 py-3">Grand Total</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {invoices.map((sale) => (
                    <tr key={sale._id} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3 font-bold text-slate-800">{sale.invoiceNumber}</td>
                      <td className="px-4 py-3 text-slate-500">{new Date(sale.salesDate || sale.createdAt).toLocaleDateString()}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-800">{sale.customer?.customerName || 'Walk-in'}</p>
                        {sale.customer?.mobile && <p className="text-xs text-slate-400 font-mono">{sale.customer.mobile}</p>}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{(sale.products || []).length} item(s)</td>
                      <td className="px-4 py-3 font-bold text-emerald-700">₹{Number(sale.grandTotal || 0).toFixed(2)}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openInvoiceDetail(sale._id)}
                          className="text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 rounded-lg transition-colors"
                        >
                          View / Print / PDF
                        </button>
                      </td>
                    </tr>
                  ))}
                  {invoices.length === 0 && (
                    <tr>
                      <td colSpan="6" className="p-8 text-center text-sm text-slate-400">No invoices found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {!invoicesLoading && invoices.length > 0 && (
            <div className="p-4 border-t border-slate-200 flex justify-between items-center bg-slate-50/50 text-xs font-semibold text-slate-600">
              <span>Page {invoicePage} of {invoiceTotalPages}</span>
              <div className="space-x-2">
                <button
                  type="button"
                  disabled={invoicePage <= 1}
                  onClick={() => setInvoicePage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 border border-slate-200 rounded-lg bg-white disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={invoicePage >= invoiceTotalPages}
                  onClick={() => setInvoicePage((p) => p + 1)}
                  className="px-3 py-1.5 border border-slate-200 rounded-lg bg-white disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-5">
          {/* Zoho/Tally Invoice Header Metadata */}
          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Invoice No</label>
              <div className="px-3 py-2 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg">
                AUTO-GENERATED
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Invoice Date</label>
              <input
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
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
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Place of Supply</label>
              <input
                type="text"
                value={placeOfSupply}
                onChange={(e) => setPlaceOfSupply(e.target.value)}
                placeholder="State (e.g. Delhi, UP)"
                className="w-full px-2.5 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg outline-none focus:border-[#10B981]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">PO / Reference No</label>
              <input
                type="text"
                value={poNumber}
                onChange={(e) => setPoNumber(e.target.value)}
                placeholder="Optional PO #"
                className="w-full px-2.5 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg outline-none focus:border-[#10B981]"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">E-Way Bill / Vehicle No</label>
              <input
                type="text"
                value={ewayBillNo}
                onChange={(e) => setEwayBillNo(e.target.value)}
                placeholder="Optional E-Way Bill or Transport / Vehicle No"
                className="w-full px-2.5 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg outline-none focus:border-[#10B981]"
              />
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 space-y-3">
            <WarehousePicker state={warehouseState} disabled={!!cart.length} />
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-base text-slate-800">Bill To (Customer)</h2>
              <button
                type="button"
                onClick={() => setCustomerModalOpen(true)}
                className="text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1 rounded-lg transition-colors"
              >
                + New Customer
              </button>
            </div>
            <select value={selectedCustomer} onChange={(e) => setSelectedCustomer(e.target.value)} className="w-full p-2.5 text-sm border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-[#10B981]/20 focus:border-[#10B981] text-slate-800 bg-white">
              <option value="">-- Choose Customer --</option>
              {customers.map(c => <option key={c._id} value={c._id}>{c.customerName} ({c.mobile})</option>)}
            </select>
            {selectedCustomerObj && (
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600">
                <span><strong>Mobile:</strong> {selectedCustomerObj.mobile || '—'}</span>
                {selectedCustomerObj.email && <span><strong>Email:</strong> {selectedCustomerObj.email}</span>}
                {(selectedCustomerObj.gstin || selectedCustomerObj.gstNumber) && <span><strong>GSTIN:</strong> <span className="font-mono">{selectedCustomerObj.gstin || selectedCustomerObj.gstNumber}</span></span>}
                {selectedCustomerObj.address && <span><strong>Address:</strong> {selectedCustomerObj.address}</span>}
              </div>
            )}
          </div>

          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-bold text-base text-slate-800">Add Products <span className="text-xs font-semibold text-slate-400">({products.length} available)</span></h2>
              <button
                type="button"
                onClick={() => loadProducts(true).then((list) => { setProducts(Array.isArray(list) ? list : []); toast.success('Products refreshed'); })}
                className="text-xs font-semibold text-slate-600 hover:text-emerald-700 bg-slate-100 hover:bg-emerald-50 px-2.5 py-1 rounded-lg transition-colors"
              >
                ↻ Refresh Products
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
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
                  .map(p => (
                    <option key={p._id} value={p._id}>
                      {p.name} ({p.sku || 'No SKU'}) · Stock: {p.currentStock} · ₹{p.sellingPrice}
                    </option>
                  ))}
              </select>
            </div>

            {productSearch.trim() && (
              <div className="mb-4 max-h-48 overflow-y-auto border border-emerald-200 rounded-xl divide-y divide-slate-100 bg-emerald-50/20">
                {products
                  .filter((p) => [p.name, p.sku, p.barcode].some((v) => String(v || '').toLowerCase().includes(productSearch.trim().toLowerCase())))
                  .slice(0, 8)
                  .map((p) => (
                    <button
                      key={p._id}
                      type="button"
                      onClick={() => {
                        if (p.currentStock <= 0) {
                          toast.warning(`"${p.name}" has 0 stock — add stock in Products or Purchase Bills first.`);
                          return;
                        }
                        addProductToCart(p._id);
                        setProductSearch('');
                      }}
                      className="w-full px-3.5 py-2 text-left flex items-center justify-between hover:bg-emerald-50 transition-colors"
                    >
                      <div>
                        <p className="text-xs font-bold text-slate-800">{p.name}</p>
                        <p className="text-[11px] text-slate-500">SKU: {p.sku || '—'}{p.barcode ? ` · Barcode: ${p.barcode}` : ''}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-bold text-emerald-700">₹{p.sellingPrice}</p>
                        <p className={`text-[10px] font-semibold ${p.currentStock > 0 ? 'text-slate-500' : 'text-rose-600'}`}>
                          {p.currentStock > 0 ? `Stock: ${p.currentStock}` : 'Out of Stock (0)'}
                        </p>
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
                    <th className="px-3 py-2.5 w-24">Price</th>
                    <th className="px-3 py-2.5 w-20">Disc(₹)</th>
                    <th className="px-3 py-2.5 w-20">GST(%)</th>
                    <th className="px-3 py-2.5">Total</th>
                    <th className="px-3 py-2.5 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {cart.map((item, i) => {
                    const productDetails = products.find(p => p._id === item.product);
                    return (
                      <tr key={i} className="hover:bg-slate-50/60">
                        <td className="px-3 py-2.5">
                          <p className="font-semibold text-slate-800 text-sm">{item.name}</p>
                          <p className="text-[11px] text-slate-400">
                            {productDetails?.sku ? `SKU: ${productDetails.sku}` : ''}{productDetails?.hsnCode ? ` · HSN: ${productDetails.hsnCode}` : ''} · Stock: {productDetails?.currentStock ?? 0}
                          </p>
                          {(productDetails?.currentStock ?? 0) <= 0 ? (
                            <p className="text-[11px] font-semibold text-rose-600 mt-0.5">Out of stock</p>
                          ) : item.quantity > (productDetails?.currentStock ?? 0) ? (
                            <p className="text-[11px] font-semibold text-rose-600 mt-0.5">Exceeds available stock ({productDetails.currentStock})</p>
                          ) : null}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden w-24">
                            <button type="button" onClick={() => item.quantity > 1 && updateCartItem(i, 'quantity', item.quantity - 1)} className="px-2 py-1 text-xs font-bold text-slate-600 hover:bg-slate-100">-</button>
                            <input 
                              type="number" 
                              min="1" 
                              max={productDetails?.currentStock || 1} 
                              value={item.quantity} 
                              onChange={(e) => updateCartItem(i, 'quantity', e.target.value)} 
                              className="w-full text-center text-xs font-semibold outline-none py-1" 
                            />
                            <button type="button" onClick={() => item.quantity < (productDetails?.currentStock || 1) && updateCartItem(i, 'quantity', item.quantity + 1)} className="px-2 py-1 text-xs font-bold text-slate-600 hover:bg-slate-100">+</button>
                          </div>
                        </td>
                        <td className="px-3 py-2.5"><input type="number" value={item.sellingPrice} onChange={(e) => updateCartItem(i, 'sellingPrice', e.target.value)} className="w-full border border-slate-200 p-1.5 rounded text-sm outline-none focus:border-[#10B981]" /></td>
                        <td className="px-3 py-2.5"><input type="number" value={item.discount} onChange={(e) => updateCartItem(i, 'discount', e.target.value)} className="w-full border border-slate-200 p-1.5 rounded text-sm outline-none focus:border-[#10B981]" /></td>
                        <td className="px-3 py-2.5">
                          <select
                            value={item.gst}
                            onChange={(e) => updateCartItem(i, 'gst', e.target.value)}
                            className="border border-slate-200 p-1 rounded text-xs font-semibold text-slate-700 bg-white outline-none focus:border-[#10B981]"
                          >
                            {[0, 5, 12, 18, 28].map((rate) => (
                              <option key={rate} value={rate}>{rate}%</option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2.5 font-bold text-slate-800 text-sm">₹{item.total.toFixed(2)}</td>
                        <td className="px-3 py-2.5 text-center"><button onClick={() => removeCartItem(i)} className="text-rose-500 hover:text-rose-700 font-bold text-sm px-1.5 py-0.5 rounded hover:bg-rose-50">✕</button></td>
                      </tr>
                    );
                  })}
                  {cart.length === 0 && <tr><td colSpan="7" className="p-6 text-center text-sm font-medium text-slate-400">No products added yet</td></tr>}
                </tbody>
              </table>
            </div>
          </div>

          {/* Notes & Terms */}
          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Customer Notes</label>
              <textarea
                rows="2"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Thank you for your business!"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg outline-none focus:border-[#10B981]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Terms &amp; Conditions</label>
              <textarea
                rows="2"
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg outline-none focus:border-[#10B981]"
              />
            </div>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 h-fit sticky top-6 space-y-4">
          <h2 className="font-bold text-base text-slate-800 pb-2 border-b border-slate-100">Invoice Summary</h2>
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
            <div className="flex items-center justify-between text-slate-600">
              <label className="flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                <input type="checkbox" checked={roundOffEnabled} onChange={(e) => setRoundOffEnabled(e.target.checked)} className="accent-emerald-600" />
                Round Off
              </label>
              <span className="text-xs font-semibold text-slate-700">{roundOffDiff >= 0 ? '+' : ''}₹{roundOffDiff.toFixed(2)}</span>
            </div>
            <div className="flex justify-between font-bold text-lg border-t border-slate-200 pt-3 text-slate-900">
              <span>Grand Total:</span>
              <span className="text-[#10B981]">₹{grandTotal.toFixed(2)}</span>
            </div>
            <p className="text-[11px] font-semibold text-slate-500 bg-slate-50 rounded-lg px-2.5 py-1.5">
              {numberToWordsINR(grandTotal)}
            </p>
          </div>

          <div className="border-t border-slate-100 pt-3 space-y-2.5">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Payment Status</label>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value)}
                className="w-full px-3 py-2 text-xs font-semibold border border-slate-200 rounded-lg bg-white outline-none focus:border-[#10B981]"
              >
                <option value="paid">Paid (Full Received)</option>
                <option value="partially_paid">Partially Paid</option>
                <option value="unpaid">Unpaid / Credit</option>
              </select>
            </div>
            {paymentStatus !== 'unpaid' && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Mode</label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg bg-white outline-none focus:border-[#10B981]"
                  >
                    <option value="upi">UPI</option>
                    <option value="cash">Cash</option>
                    <option value="bank">Bank / NEFT</option>
                    <option value="card">Card</option>
                    <option value="cheque">Cheque</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Ref / UTR</label>
                  <input
                    type="text"
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg outline-none focus:border-[#10B981]"
                  />
                </div>
              </div>
            )}
            {paymentStatus === 'partially_paid' && (
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Amount Received (₹)</label>
                <input
                  type="number"
                  min="0"
                  max={grandTotal}
                  value={paidAmountInput}
                  onChange={(e) => setPaidAmountInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-semibold border border-slate-200 rounded-lg outline-none focus:border-[#10B981]"
                />
              </div>
            )}
            <div className="flex justify-between text-xs font-semibold text-slate-600">
              <span>Balance Due:</span>
              <span className={balanceDue > 0 ? 'text-rose-600 font-bold' : 'text-emerald-700'}>₹{balanceDue.toFixed(2)}</span>
            </div>
          </div>

          <button 
            onClick={handleGenerateInvoice} 
            disabled={isSubmitting}
            className={`w-full text-white py-2.5 px-4 rounded-lg font-semibold text-sm transition-all shadow-sm ${isSubmitting ? 'bg-slate-400 cursor-not-allowed' : 'bg-[#10B981] hover:bg-[#059669]'}`}
          >
            {isSubmitting ? 'Generating...' : 'Generate & Save Invoice'}
          </button>
        </div>
      </div>
      )}

      {customerModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4" onClick={() => !savingCustomer && setCustomerModalOpen(false)}>
          <form onSubmit={handleQuickCreateCustomer} onClick={(e) => e.stopPropagation()} className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Quick Add Customer</h3>
              <button type="button" onClick={() => setCustomerModalOpen(false)} className="text-slate-400 hover:text-slate-700 text-lg">×</button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Customer Name *</label>
                <input required value={newCustomer.customerName} onChange={(e) => setNewCustomer({ ...newCustomer, customerName: e.target.value })} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Mobile *</label>
                <input required value={newCustomer.mobile} onChange={(e) => setNewCustomer({ ...newCustomer, mobile: e.target.value })} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Email</label>
                <input type="email" value={newCustomer.email} onChange={(e) => setNewCustomer({ ...newCustomer, email: e.target.value })} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">GSTIN</label>
                <input value={newCustomer.gstin} onChange={(e) => setNewCustomer({ ...newCustomer, gstin: e.target.value.toUpperCase() })} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Billing Address</label>
              <textarea rows="2" value={newCustomer.address} onChange={(e) => setNewCustomer({ ...newCustomer, address: e.target.value })} className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCustomerModalOpen(false)} className="px-4 py-2 text-xs font-semibold text-slate-600">Cancel</button>
              <button type="submit" disabled={savingCustomer} className="px-4 py-2 text-xs font-semibold text-white bg-[#10B981] hover:bg-[#059669] rounded-lg disabled:opacity-50">
                {savingCustomer ? 'Saving...' : 'Save Customer'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default SalesModule;
