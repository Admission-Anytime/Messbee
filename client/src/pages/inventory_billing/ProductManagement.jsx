import { Link } from 'react-router-dom';
import { categoryId, loadCategories, loadProducts } from '../../services/inventoryApi';
import WarehousePicker, { useWarehouse } from './WarehousePicker';
import React, { useState, useEffect, useRef } from 'react';
import axios from '../../context/axios';
import { toast } from 'react-toastify';
import StockSummary from './StockSummary';
import { uploadProductPhoto } from './ProductPhoto';
import { action, ancestry, applies, Customize, defaults, refreshDefaults, StockFields } from './StockFields';

const ProductManagement = ({ catalogView: CatalogView, initialItem, onDismiss }) => {
  const location = useWarehouse();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [editId, setEditId] = useState(null);
  const [formData, setFormData] = useState({});
  const [config, setConfig] = useState(null);
  const [customizing, setCustomizing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [photoFile, setPhotoFile] = useState(null);
  const editor = useRef(null);
  const [newItem, setNewItem] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [manualBarcode, setManualBarcode] = useState(false);
  const [quickModal, setQuickModal] = useState(null);
  const [quickSaving, setQuickSaving] = useState(false);
  const variantField = config?.fields.find(f => f.key === 'variants');
  const Summary = CatalogView || StockSummary;

  async function fetchProducts() {
    setLoading(true);
    try {
      setProducts(await loadProducts(true));
    } catch {
      setLoadError(true);
      toast.error('Failed to fetch products');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!initialItem) fetchProducts();
    Promise.all([axios.get('/products/master'), loadCategories()])
      .then(([response, list]) => {
        setConfig(response.data);
        setCategories(list);
        if (initialItem) {
          setFormData({ ...defaults(response.data), ...initialItem });
          setIsModalOpen(true);
        }
      })
      .catch(() => { setLoadError(true); toast.error('Could not load inventory settings'); });
  }, []);

  function edit(product) {
    setEditId(product._id);
    setManualBarcode(Boolean(product.barcode));
    setFormData({ ...product, category: categoryId(categories, product.category), stockGroup: product.stockGroup || 'Primary' });
    setIsModalOpen(true);
  }

  async function saveSettings(draft) {
    try {
      const { version, fields, masters, sections } = draft;
      const { data } = await axios.put('/products/master', { version, fields, masters, sections });
      setConfig(data);
      if (!data.fields.some(f => f.key === 'productImage' && f.visible)) setPhotoFile(null);
      if (isModalOpen) setFormData(old => refreshDefaults(old, config, data, !!editId));
      setCustomizing(false);
      toast.success('Inventory settings saved');
      return true;
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save settings');
      return false;
    }
  }

  async function saveQuickMaster(kind, rawName, parentGroup, change) {
    const name = String(rawName || '').trim();
    if (!name) return;
    if (kind === 'unit') {
      const unit = [...config.masters.filter(m => m.kind === 'unit'), ...(config.unitCatalog || [])]
        .find(m => m.name.toLowerCase() === name.toLowerCase());
      if (unit?.disabled) { toast.warning('Enable this unit in Customize fields first'); return false; }
      if (unit) { change(unit.name); return true; }
    }
    if (kind === 'category') {
      try {
        const { data } = await axios.post('/categories', { name });
        setCategories(list => [...list, data.data]);
        change(data.data._id);
        toast.success(`Category "${name}" added`);
        return true;
      } catch (err) { toast.error(err.response?.data?.message || 'Could not create category'); return false; }
    }
    const item = { kind, name, id: crypto.randomUUID() };
    if (kind === 'group' && parentGroup && parentGroup !== 'Primary') item.parent = parentGroup;
    if (await saveSettings({ ...config, masters: [...config.masters, item] })) {
      change(kind === 'group' ? item.id : name);
      return true;
    }
    return false;
  }

  async function quick(kind, change, typed) {
    if (typed !== undefined) {
      await saveQuickMaster(kind, typed, formData.stockGroup || 'Primary', change);
      return;
    }
    setQuickModal({
      kind,
      name: '',
      parent: kind === 'group' ? (formData.stockGroup || 'Primary') : '',
      change,
    });
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    const next = e.nativeEvent.submitter?.value === 'next';
    setSaving(true);
    try {
      if (!editId && !location.ready && Number(formData.currentStock)) return toast.warning('Wait for warehouses to load');
      let product = formData;
      if (photoFile && config.fields.some(f => f.key === 'productImage' && f.visible)) {
        const productImage = await uploadProductPhoto(photoFile);
        product = { ...formData, productImage };
        // Keep the Media URL on a product save failure so retrying won't upload twice.
        setFormData(product);
        setPhotoFile(null);
      }
      if (editId) await axios.put('/products/' + editId, product);
      else await axios.post('/products', { ...product, warehouse: location.warehouse || undefined });
      toast.success(editId ? 'Product updated' : 'Product created');
      if (initialItem) return onDismiss();
      if (next) {
        setNewItem(n => n + 1);
        const { stockGroup, category, unit, brand } = formData;
        setFormData({ ...defaults(config, stockGroup), category, unit, brand });
      } else setIsModalOpen(false);
      setEditId(null);
      fetchProducts();
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Operation failed');
    } finally { setSaving(false); }
  };
  const handleConfirmDelete = async () => {
    if (!deleteTarget?._id) return;
    setDeleting(true);
    try {
      await axios.delete(`/products/${deleteTarget._id}`, { withCredentials: true });
      toast.success('Product deleted successfully');
      setDeleteTarget(null);
      fetchProducts();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete product');
    } finally {
      setDeleting(false);
    }
  };

  const handleScanInvoice = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsScanning(true);
    const uploadData = new FormData();
    uploadData.append('invoice', file);

    try {
      const res = await axios.post('/purchases/scan-invoice', uploadData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        withCredentials: true
      });
      
      const { data } = res.data;
      if (data.items && data.items.length > 0) {
        toast.success(`${data.items.length} products found and updated in inventory!`);
        fetchProducts(); // Refresh list to show new products
      } else {
        toast.info('No products could be extracted from this image.');
      }
      
      e.target.value = '';
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.message || 'Failed to scan invoice image');
    } finally {
      setIsScanning(false);
    }
  };

  // Auto-generate EAN-13 barcode when user fills product details (for new products unless manually edited)
  useEffect(() => {
    if (!isModalOpen || editId || manualBarcode) return;
    const hasName = String(formData.name || '').trim().length >= 2;
    if (hasName && !formData.barcode) {
      const seed = `${formData.name || ''}${formData.sku || ''}`;
      const digits = seed.toUpperCase().split('').map((c) => c.charCodeAt(0) % 10).join('');
      const rand = String(Math.floor(100000000 + Math.random() * 900000000));
      const body12 = (`890${digits}${rand}`).replace(/\D/g, '').slice(0, 12).padEnd(12, '0');
      let sum = 0;
      for (let i = 0; i < 12; i += 1) sum += Number(body12[i]) * (i % 2 === 0 ? 1 : 3);
      const checkDigit = (10 - (sum % 10)) % 10;
      setFormData((prev) => (prev.barcode ? prev : { ...prev, barcode: `${body12}${checkDigit}` }));
    }
  }, [isModalOpen, editId, manualBarcode, formData.name, formData.sku, formData.barcode]);

  function handleFormRowChange(nextRow) {
    if (typeof nextRow === 'function') {
      setFormData(nextRow);
      return;
    }
    if (nextRow?.barcode !== formData.barcode && nextRow?.barcode) {
      setManualBarcode(true);
    }
    setFormData(nextRow);
  }
  function closeEditor() {
    setPhotoFile(null);
    setManualBarcode(false);
    if (initialItem) onDismiss();
    else setIsModalOpen(false);
  }

  function jumpTo(section) {
    if (!section) return;
    const panel = editor.current?.querySelector('[data-stock-section="' + section + '"]');
    if (!panel) return;
    if (panel.firstElementChild?.tagName === 'DETAILS') panel.firstElementChild.open = true;
    panel.scrollIntoView({ block: 'start' });
    panel.querySelector('input:not([type=hidden]),select,textarea')?.focus({ preventScroll: true });
  }
  const visibleSections = isModalOpen ? Object.entries(config.sections || {}).filter(([id]) =>
    config.fields.some(f => f.section === id && f.type !== 'variants' && f.visible && applies(config, f, formData))) : [];

  const purchaseVal = Number(formData.purchasePrice || 0);
  const sellingVal = Number(formData.sellingPrice || 0);
  const mrpVal = Number(formData.mrp || 0);
  const marginRs = sellingVal - purchaseVal;
  const marginPct = purchaseVal > 0 ? ((marginRs / purchaseVal) * 100).toFixed(1) : (sellingVal > 0 ? '100.0' : '0.0');
  const selectedCategoryName = categories.find(c => c._id === formData.category)?.name || formData.category || 'Uncategorized';
  const groupTrail = config ? ['Primary', ...ancestry(config, formData.stockGroup).map(g => g.name)] : ['Primary'];

  if (initialItem && !isModalOpen) return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center bg-black/40">
      <div className="space-x-4 rounded-xl bg-white p-5">
        <span>{loadError ? 'Could not open Inventory Master' : 'Preparing product…'}</span>
        <button className={action} onClick={onDismiss}>Cancel</button>
      </div>
    </div>
  );

  return (
    <>
    {!initialItem && !isModalOpen && <div className="p-4 md:p-6 bg-slate-50 min-h-screen font-['Urbanist',sans-serif]">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-emerald-50 border border-emerald-100 rounded-xl flex items-center justify-center">
            <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></svg>
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{CatalogView ? 'WhatsApp Catalog' : 'Inventory Master'}</h1>
            <p className="text-slate-500 text-[13px] mt-1 font-medium">{CatalogView
              ? 'Choose products to list. Check Meta settings if sync stays pending.'
              : 'Manage products, prices and stock by group'}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to={CatalogView ? '/admin/inventory/products' : '/admin/commerce/products'} className={action}>
            {CatalogView ? 'Inventory Master' : 'WhatsApp Catalog'}
          </Link>
          {!CatalogView && <button disabled={!config} className={action} onClick={() => setCustomizing(true)}>Customize fields</button>}
          {!CatalogView && <div className="relative">
            <input 
              type="file" 
              id="product-invoice-upload" 
              accept="image/*,application/pdf" 
              className="hidden" 
              onChange={handleScanInvoice} 
              disabled={isScanning}
            />
            <label 
              htmlFor="product-invoice-upload" 
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg font-semibold text-sm border transition-all shadow-sm cursor-pointer ${isScanning ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed' : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'}`}
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-emerald-600" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM6.293 6.707a1 1 0 010-1.414l3-3a1 1 0 011.414 0l3 3a1 1 0 01-1.414 1.414L11 5.414V13a1 1 0 11-2 0V5.414L7.707 6.707a1 1 0 01-1.414 0z" clipRule="evenodd" />
              </svg>
              {isScanning ? 'Scanning...' : 'Scan Image'}
            </label>
          </div>}
          <button 
            disabled={!config} onClick={() => {
              setEditId(null); 
              setManualBarcode(false);
              setFormData(defaults(config));
              setIsModalOpen(true); 
            }}
            className="bg-[#10B981] hover:bg-[#059669] text-white px-4 py-2 rounded-lg font-semibold text-sm flex items-center gap-2 transition-all shadow-sm"
          >
            <span className="text-base font-bold">+</span>
            Add Product
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        {loadError ? <p className="p-5">Inventory unavailable. <button className={action} onClick={() => window.location.reload()}>Reload</button></p> :
          loading || !config ? <p className="p-5">Loading inventory…</p> :
          <Summary setProducts={setProducts} refresh={fetchProducts} config={config} categories={categories} products={products} edit={edit} remove={setDeleteTarget} />}
      </div>
      </div>}
      {customizing && <Customize selectedGroup={isModalOpen ? formData.stockGroup : undefined} config={config} categories={categories} save={saveSettings} close={() => setCustomizing(false)} />}
      {isModalOpen && (
        <div className={`${initialItem ? 'fixed inset-0 z-[65] overflow-y-auto bg-slate-50' : 'min-h-screen bg-slate-50'} font-['Urbanist',sans-serif]`}>
          <form onSubmit={handleSubmit} onInvalid={event => { const panel = event.target.closest('details'); if (panel) panel.open = true; }}>
            {/* Sticky Industry-Standard Top Header Bar */}
            <div className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm px-4 py-3.5 md:px-6 shadow-xs">
              <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={closeEditor}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
                    Back
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-400 font-medium">
                      <span>{CatalogView ? 'WhatsApp Catalog' : 'Inventory Master'}</span>
                      <span>/</span>
                      <span className="text-emerald-600 font-semibold">{editId ? 'Edit Product' : 'New Product'}</span>
                    </div>
                    <h2 id="product-title" className="text-lg md:text-xl font-bold text-slate-900 truncate">
                      {editId ? (formData.name || 'Edit Product') : 'Add New Product'}
                    </h2>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className={action} disabled={saving} onClick={() => setCustomizing(true)}>
                    Customize fields
                  </button>
                  <button type="button" disabled={saving} onClick={closeEditor} className="px-3.5 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors">
                    Cancel
                  </button>
                  {!editId && !initialItem && (
                    <button type="submit" disabled={saving} value="next" className={action}>
                      Save &amp; New
                    </button>
                  )}
                  <button type="submit" disabled={saving} className="px-4 py-2 bg-[#10B981] hover:bg-[#059669] text-white rounded-lg text-sm font-semibold shadow-sm transition-colors">
                    {saving ? (photoFile ? 'Uploading…' : 'Saving…') : editId ? 'Update Product' : 'Save Product'}
                  </button>
                </div>
              </div>

              {/* Section Quick-Jump Pills */}
              {(visibleSections.length > 1 || variantField?.visible) && (
                <div className="max-w-7xl mx-auto flex items-center gap-2 overflow-x-auto pt-3 mt-3 border-t border-slate-100">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 shrink-0 mr-1">Sections:</span>
                  {visibleSections.map(([id, title]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => jumpTo(id)}
                      className="px-3 py-1 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 rounded-full transition-colors shrink-0"
                    >
                      {title}
                    </button>
                  ))}
                  {variantField?.visible && (
                    <button
                      type="button"
                      onClick={() => jumpTo('variants')}
                      className="px-3 py-1 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 rounded-full transition-colors shrink-0"
                    >
                      {variantField.label}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => jumpTo('custom-extra')}
                    className="px-3 py-1 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 rounded-full transition-colors shrink-0"
                  >
                    Custom fields
                  </button>
                </div>
              )}
            </div>

            {/* Full-Page 2-Column Workspace */}
            <div className="max-w-7xl mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Main Form Sections (Left 8 cols) */}
              <fieldset key={newItem} ref={editor} disabled={saving} className="lg:col-span-8 min-w-0 space-y-4">
                <StockFields
                  warehousePicker={!editId && Number(formData.currentStock) > 0 && <WarehousePicker state={location} label="Opening stock warehouse" />}
                  photoFile={photoFile}
                  setPhotoFile={setPhotoFile}
                  saving={saving}
                  config={config}
                  categories={categories}
                  products={products}
                  quick={quick}
                  row={formData}
                  setRow={handleFormRowChange}
                  edit={!!editId}
                />

                {variantField?.visible && (
                  <div data-stock-section="variants" className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 md:p-6">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="text-base font-bold text-slate-800">{variantField.label}</h3>
                        <p className="text-xs text-slate-500 mt-0.5">Size, color, model or other sellable variants</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setFormData({
                          ...formData,
                          variants: [
                            ...(formData.variants || []),
                            { name: '', sku: '', barcode: '', purchasePrice: formData.purchasePrice || 0, sellingPrice: formData.sellingPrice || 0, currentStock: 0, status: 'active', attributes: {} }
                          ]
                        })}
                        className="text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3.5 py-2 rounded-lg transition-colors"
                      >
                        + Add Variant
                      </button>
                    </div>
                    {(formData.variants || []).length === 0 ? (
                      <p className="text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl p-6 text-center">No variants configured</p>
                    ) : (
                      <div className="space-y-3">
                        {formData.variants.map((variant, index) => (
                          <div key={index} className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 p-3.5 bg-slate-50 border border-slate-200/70 rounded-xl">
                            <input
                              value={variant.name || ''}
                              onChange={event => {
                                const variants = [...formData.variants];
                                variants[index] = {...variant, name: event.target.value};
                                setFormData({...formData, variants});
                              }}
                              placeholder="Variant name"
                              className="sm:col-span-2 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-emerald-400"
                            />
                            <input
                              value={variant.sku || ''}
                              onChange={event => {
                                const variants = [...formData.variants];
                                variants[index] = {...variant, sku: event.target.value};
                                setFormData({...formData, variants});
                              }}
                              placeholder="Variant SKU"
                              className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-emerald-400"
                            />
                            <input
                              type="number"
                              value={variant.sellingPrice ?? 0}
                              onChange={event => {
                                const variants = [...formData.variants];
                                variants[index] = {...variant, sellingPrice: Number(event.target.value)};
                                setFormData({...formData, variants});
                              }}
                              placeholder="Sell ₹"
                              className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-emerald-400"
                            />
                            <input
                              type="number"
                              value={variant.currentStock ?? 0}
                              onChange={event => {
                                const variants = [...formData.variants];
                                variants[index] = {...variant, currentStock: Number(event.target.value)};
                                setFormData({...formData, variants});
                              }}
                              placeholder="Stock"
                              className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-emerald-400"
                            />
                            <button
                              type="button"
                              onClick={() => setFormData({...formData, variants: formData.variants.filter((_, variantIndex) => variantIndex !== index)})}
                              className="text-xs font-semibold text-rose-600 bg-white hover:bg-rose-50 border border-rose-200 rounded-lg transition-colors"
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Inline Per-Product Custom Fields */}
                <div data-stock-section="custom-extra" className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 md:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <div>
                      <h3 className="text-base font-bold text-slate-800">Custom Fields</h3>
                      <p className="text-xs text-slate-500 mt-0.5">Add any extra field for this product (e.g. Color, Fabric, Size, Dealer Code)</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCustomizing(true)}
                        className="text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg transition-colors"
                      >
                        Global Fields
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const existingExtra = Array.isArray(formData.customFields?._extra) ? formData.customFields._extra : [];
                          setFormData({
                            ...formData,
                            customFields: {
                              ...(formData.customFields || {}),
                              _extra: [...existingExtra, { label: '', value: '' }],
                            },
                          });
                        }}
                        className="text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3.5 py-1.5 rounded-lg transition-colors"
                      >
                        + Add Custom Field
                      </button>
                    </div>
                  </div>

                  {!(formData.customFields?._extra?.length > 0) ? (
                    <p className="text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl p-5 text-center">
                      No custom fields added yet. Click <strong>+ Add Custom Field</strong> to add your own.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {formData.customFields._extra.map((item, idx) => (
                        <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center bg-slate-50 border border-slate-200/70 rounded-xl p-2.5">
                          <input
                            type="text"
                            value={item.label || ''}
                            onChange={(e) => {
                              const next = [...formData.customFields._extra];
                              next[idx] = { ...item, label: e.target.value };
                              setFormData({
                                ...formData,
                                customFields: { ...(formData.customFields || {}), _extra: next },
                              });
                            }}
                            placeholder="Field name (e.g. Color)"
                            className="sm:col-span-5 px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-lg outline-none focus:border-emerald-400"
                          />
                          <input
                            type="text"
                            value={item.value || ''}
                            onChange={(e) => {
                              const next = [...formData.customFields._extra];
                              next[idx] = { ...item, value: e.target.value };
                              setFormData({
                                ...formData,
                                customFields: { ...(formData.customFields || {}), _extra: next },
                              });
                            }}
                            placeholder="Value (e.g. Royal Blue)"
                            className="sm:col-span-6 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-emerald-400"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const next = formData.customFields._extra.filter((_, i) => i !== idx);
                              setFormData({
                                ...formData,
                                customFields: { ...(formData.customFields || {}), _extra: next },
                              });
                            }}
                            className="sm:col-span-1 h-8 flex items-center justify-center text-xs font-bold text-rose-600 bg-white hover:bg-rose-50 border border-rose-200 rounded-lg transition-colors"
                            title="Remove custom field"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </fieldset>

              {/* Sticky Live Product Summary Sidebar (Right 4 cols) */}
              <aside className="lg:col-span-4 lg:sticky lg:top-28 space-y-4">
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <h3 className="text-sm font-bold text-slate-900">Live Product Summary</h3>
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${formData.status === 'inactive' ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}`}>
                      {formData.status || 'active'}
                    </span>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Product Name</span>
                      <span className="font-bold text-slate-800 truncate max-w-[180px]">{formData.name || '—'}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">SKU</span>
                      <span className="font-semibold text-slate-700">{formData.sku || 'Auto-generated'}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Category</span>
                      <span className="font-semibold text-slate-700 truncate max-w-[180px]">{selectedCategoryName}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-500">Stock Group</span>
                      <span className="font-semibold text-slate-700 text-right">{groupTrail.join(' › ')}</span>
                    </div>
                  </div>

                  {/* Tally Hierarchy Path */}
                  <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Tally Hierarchy Path</p>
                    <div className="flex flex-wrap items-center gap-1 text-[11px] font-semibold text-slate-700">
                      {groupTrail.map((part, idx) => (
                        <React.Fragment key={`${part}-${idx}`}>
                          {idx > 0 && <span className="text-slate-400">›</span>}
                          <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200/80">{part}</span>
                        </React.Fragment>
                      ))}
                      {formData.category && (
                        <>
                          <span className="text-slate-400">›</span>
                          <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">{selectedCategoryName}</span>
                        </>
                      )}
                      {formData.name && (
                        <>
                          <span className="text-slate-400">›</span>
                          <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white">{formData.name}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
                    <div className="bg-slate-50 rounded-xl p-3">
                      <p className="text-[10px] font-bold uppercase text-slate-400">Purchase</p>
                      <p className="text-sm font-bold text-slate-800 mt-0.5">₹{purchaseVal.toLocaleString('en-IN')}</p>
                    </div>
                    <div className="bg-slate-50 rounded-xl p-3">
                      <p className="text-[10px] font-bold uppercase text-slate-400">Selling</p>
                      <p className="text-sm font-bold text-emerald-700 mt-0.5">₹{sellingVal.toLocaleString('en-IN')}</p>
                    </div>
                    <div className={`border rounded-xl p-3 ${marginRs < 0 && purchaseVal > 0 ? 'bg-rose-50/70 border-rose-200' : 'bg-emerald-50/70 border-emerald-100'}`}>
                      <div className="flex items-center justify-between gap-1">
                        <p className={`text-[10px] font-bold uppercase ${marginRs < 0 && purchaseVal > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>Est. Margin</p>
                        {marginRs < 0 && purchaseVal > 0 && (
                          <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase bg-rose-100 text-rose-700 rounded">Below Cost</span>
                        )}
                      </div>
                      <p className={`text-sm font-bold mt-0.5 ${marginRs >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                        ₹{marginRs.toLocaleString('en-IN')} ({marginPct}%)
                      </p>
                    </div>
                    <div className="bg-slate-50 rounded-xl p-3">
                      <p className="text-[10px] font-bold uppercase text-slate-400">Opening / Stock</p>
                      <p className="text-sm font-bold text-slate-800 mt-0.5">
                        {Number(formData.currentStock || 0)} {formData.unit || 'pcs'}
                      </p>
                    </div>
                  </div>

                  {mrpVal > 0 && (
                    <div className="flex justify-between items-center text-xs pt-2 border-t border-slate-100">
                      <span className="text-slate-500">MRP</span>
                      <span className="font-bold text-slate-700">₹{mrpVal.toLocaleString('en-IN')}</span>
                    </div>
                  )}

                  {variantField?.visible && (
                    <div className="flex justify-between items-center text-xs pt-2 border-t border-slate-100">
                      <span className="text-slate-500">Variants</span>
                      <span className="font-bold text-slate-700">{(formData.variants || []).length} configured</span>
                    </div>
                  )}

                  {/* Live Barcode Preview */}
                  {formData.barcode && (
                    <div className="pt-3 border-t border-slate-100">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Barcode Preview</span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(String(formData.barcode));
                            toast.success('Barcode copied');
                          }}
                          className="text-[11px] font-semibold text-emerald-600 hover:text-emerald-700"
                        >
                          Copy
                        </button>
                      </div>
                      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col items-center">
                        <svg viewBox="0 0 180 42" className="w-full max-w-[180px] h-10" aria-label="Barcode preview">
                          {String(formData.barcode).split('').map((ch, idx) => {
                            const code = ch.charCodeAt(0);
                            const x = 6 + idx * 13;
                            const w1 = (code % 2) + 1.5;
                            const w2 = ((code >> 1) % 2) + 1;
                            const w3 = ((code >> 2) % 2) + 1.5;
                            return (
                              <g key={idx} fill="#0f172a">
                                <rect x={x} y={2} width={w1} height={36} />
                                <rect x={x + w1 + 1.5} y={2} width={w2} height={36} />
                                <rect x={x + w1 + w2 + 3.5} y={2} width={w3} height={36} />
                              </g>
                            );
                          })}
                        </svg>
                        <span className="font-mono text-xs font-bold tracking-[0.2em] text-slate-800 mt-1">
                          {formData.barcode}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Product Readiness Checklist */}
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Readiness Checklist</h4>
                  <div className="space-y-2 text-xs">
                    {[
                      { label: 'Product name added', ok: Boolean(String(formData.name || '').trim()) },
                      { label: 'Category selected', ok: Boolean(formData.category) },
                      { label: 'Selling price set', ok: sellingVal > 0 },
                      { label: 'Product image attached', ok: Boolean(photoFile || formData.productImage) },
                    ].map((chk) => (
                      <div key={chk.label} className="flex items-center gap-2">
                        <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold ${chk.ok ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400'}`}>
                          {chk.ok ? '✓' : '•'}
                        </span>
                        <span className={chk.ok ? 'text-slate-700 font-semibold' : 'text-slate-400'}>{chk.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </aside>
            </div>
          </form>
        </div>
      )}

      {quickModal && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[70] flex items-center justify-center p-4"
          onClick={() => !quickSaving && setQuickModal(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!quickModal.name.trim() || quickSaving) return;
              setQuickSaving(true);
              const ok = await saveQuickMaster(quickModal.kind, quickModal.name, quickModal.parent, quickModal.change);
              setQuickSaving(false);
              if (ok) setQuickModal(null);
            }}
            className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 capitalize">
                New {quickModal.kind === 'group' ? 'Stock Group' : quickModal.kind}
              </h3>
              <button
                type="button"
                disabled={quickSaving}
                onClick={() => setQuickModal(null)}
                className="w-7 h-7 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center"
              >
                ×
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Name *</label>
              <input
                autoFocus
                required
                value={quickModal.name}
                onChange={(e) => setQuickModal({ ...quickModal, name: e.target.value })}
                placeholder={quickModal.kind === 'group' ? 'e.g. AC or Split AC' : `Enter ${quickModal.kind} name`}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl outline-none focus:border-emerald-400 focus:ring-1 focus:ring-emerald-200"
              />
            </div>

            {quickModal.kind === 'group' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Under (Parent Group)</label>
                <select
                  value={quickModal.parent}
                  onChange={(e) => setQuickModal({ ...quickModal, parent: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl outline-none focus:border-emerald-400 bg-white"
                >
                  <option value="Primary">Primary (Main Heading)</option>
                  {(config?.masters || [])
                    .filter((m) => m.kind === 'group' && !m.disabled)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {ancestry(config, m.id).map((g) => g.name).join(' › ')}
                      </option>
                    ))}
                </select>
                <p className="text-[11px] text-slate-400 mt-1">
                  Select <strong>Primary</strong> for a main heading, or an existing group for a sub-heading.
                </p>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={quickSaving}
                onClick={() => setQuickModal(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={quickSaving || !quickModal.name.trim()}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#10B981] hover:bg-[#059669] rounded-xl disabled:opacity-50"
              >
                {quickSaving ? 'Creating...' : 'Create'}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteTarget && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-50 flex items-center justify-center mx-auto mb-4">
              <svg className="w-6 h-6 text-rose-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </div>
            <h3 className="text-lg font-bold text-slate-900 text-center">Delete Product?</h3>
            <p className="text-sm text-slate-500 text-center mt-1.5 mb-6">
              Are you sure you want to delete <span className="font-semibold text-slate-800">"{deleteTarget.name}"</span>? This action cannot be undone.
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="flex-1 py-2.5 text-sm font-semibold text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50 transition disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="flex-1 py-2.5 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition disabled:opacity-60"
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default ProductManagement;
