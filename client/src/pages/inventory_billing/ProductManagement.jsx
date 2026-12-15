import { Link } from 'react-router-dom';
import { categoryId, loadCategories, loadProducts } from '../../services/inventoryApi';
import WarehousePicker, { useWarehouse } from './WarehousePicker';
import React, { useState, useEffect, useRef } from 'react';
import axios from '../../context/axios';
import { toast } from 'react-toastify';
import StockSummary from './StockSummary';
import { uploadProductPhoto } from './ProductPhoto';
import { action, applies, Customize, defaults, refreshDefaults, StockFields } from './StockFields';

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

  async function quick(kind, change, typed) {
    const name = (typed ?? window.prompt('New ' + kind + ' name'))?.trim();
    if (!name) return;
    if (kind === 'unit') {
      const unit = [...config.masters.filter(m => m.kind === 'unit'), ...(config.unitCatalog || [])]
        .find(m => m.name.toLowerCase() === name.toLowerCase());
      if (unit?.disabled) return toast.warning('Enable this unit in Customize fields first');
      if (unit) return change(unit.name);
    }
    if (kind === 'category') {
      try {
        const { data } = await axios.post('/categories', { name });
        setCategories(list => [...list, data.data]);
        change(data.data._id);
      } catch (err) { toast.error(err.response?.data?.message || 'Could not create category'); }
      return;
    }
    const item = { kind, name, id: crypto.randomUUID() };
    if (kind === 'group' && formData.stockGroup !== 'Primary') item.parent = formData.stockGroup;
    if (await saveSettings({ ...config, masters:[...config.masters,item] })) change(kind === 'group' ? item.id : name);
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

  function closeEditor() {
    setPhotoFile(null);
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
    {!initialItem && <div className="p-4 md:p-6 bg-slate-50 min-h-screen font-['Urbanist',sans-serif]">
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
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-[65] p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="product-title" className="flex w-full max-w-5xl max-h-[94dvh] flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-xl">
            <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-3 sm:gap-3 sm:px-6">
              <h2 id="product-title" className="mr-auto text-base font-bold text-slate-800 sm:text-lg">{editId ? 'Edit Product' : 'Add Product'}</h2>
              {visibleSections.length > 1 && <select aria-label="Jump to section" className={action + ' order-last w-full sm:order-none sm:max-w-44'}
                value="" onChange={e => jumpTo(e.target.value)} disabled={saving}>
                <option value="">Jump to…</option>
                {visibleSections.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
                {variantField?.visible && <option value="variants">{variantField.label}</option>}
              </select>}
              <button className={action} disabled={saving} onClick={() => setCustomizing(true)}>Customize fields</button>
              <button disabled={saving} aria-label="Close product editor" onClick={closeEditor} className="text-slate-400 hover:text-slate-600 text-lg font-bold">&times;</button>
            </div>
            <form onSubmit={handleSubmit} className="flex min-h-0 flex-col" onInvalid={event => { const panel = event.target.closest('details'); if (panel) panel.open = true; }}>
              <fieldset key={newItem} ref={editor} disabled={saving} className="min-h-0 min-w-0 space-y-5 overflow-y-auto p-4 sm:px-6">
              <StockFields warehousePicker={!editId && Number(formData.currentStock) > 0 && <WarehousePicker state={location} label="Opening stock warehouse" />}
                photoFile={photoFile} setPhotoFile={setPhotoFile} saving={saving} config={config} categories={categories} products={products} quick={quick} row={formData} setRow={setFormData} edit={!!editId} />
              {variantField?.visible && (
              <div data-stock-section="variants" className="border border-slate-200 rounded-xl p-4">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-800">{variantField.label}</h3>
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
                    className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg"
                  >
                    + Add Variant
                  </button>
                </div>
                {(formData.variants || []).length === 0 ? (
                  <p className="text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg p-4 text-center">No variants configured</p>
                ) : (
                  <div className="space-y-3">
                    {formData.variants.map((variant, index) => (
                      <div key={index} className="grid grid-cols-1 sm:grid-cols-6 gap-2 p-3 bg-slate-50 rounded-lg">
                        <input
                          value={variant.name || ''}
                          onChange={event => {
                            const variants = [...formData.variants];
                            variants[index] = {...variant, name: event.target.value};
                            setFormData({...formData, variants});
                          }}
                          placeholder="Variant name"
                          className="sm:col-span-2 px-3 py-2 text-xs border border-slate-200 rounded-lg"
                        />
                        <input
                          value={variant.sku || ''}
                          onChange={event => {
                            const variants = [...formData.variants];
                            variants[index] = {...variant, sku: event.target.value};
                            setFormData({...formData, variants});
                          }}
                          placeholder="Variant SKU"
                          className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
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
                          className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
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
                          className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() => setFormData({...formData, variants: formData.variants.filter((_, variantIndex) => variantIndex !== index)})}
                          className="text-xs font-semibold text-rose-600 border border-rose-200 rounded-lg"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              )}
              </fieldset>
              <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-6">
                <button type="button" disabled={saving} onClick={closeEditor} className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors">Cancel</button>
                {!editId && !initialItem && <button type="submit" disabled={saving} value="next" className={action}>Save & new</button>}
                <button type="submit" disabled={saving} className="px-4 py-2 bg-[#10B981] hover:bg-[#059669] text-white rounded-lg text-sm font-semibold shadow-sm transition-colors">{saving ? (photoFile ? 'Uploading…' : 'Saving…') : editId ? 'Update Product' : 'Save Product'}</button>
              </div>
            </form>
          </div>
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
