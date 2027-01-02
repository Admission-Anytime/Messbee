import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  batchService,
  commerceService,
  inventoryService,
  stockTransferService,
  warehouseService,
} from '../../services/api';
import { validateForm } from '../../utils/validation';

const COLORS = {
  bg: '#F4F7F5',
  surface: '#FFFFFF',
  surfaceMuted: '#F8FAF8',
  border: '#E2EAE5',
  brandDark: '#0F3D2E',
  brand: '#135D3E',
  brandSoft: '#E6F4ED',
  text: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  amber: '#D97706',
  amberSoft: '#FEF3C7',
  red: '#DC2626',
  redSoft: '#FEE2E2',
};

export default function BusinessStockTransfersScreen({ navigation, route }) {
  const initialProduct = route?.params?.product || null;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('transfer'); // 'transfer' | 'batches' | 'history'

  const [products, setProducts] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [batches, setBatches] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [logs, setLogs] = useState([]);

  // Full-screen transfer form state (zero modal)
  const [sourceBranch, setSourceBranch] = useState('Main Warehouse');
  const [destBranch, setDestBranch] = useState('');
  const [fromOpen, setFromOpen] = useState(false);
  const [toOpen, setToOpen] = useState(false);
  const [skuSearch, setSkuSearch] = useState('');
  const [skuPickerOpen, setSkuPickerOpen] = useState(false);
  const [transferItems, setTransferItems] = useState([]);
  const [note, setNote] = useState('');
  const [batchSearch, setBatchSearch] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [lastPostedTransfer, setLastPostedTransfer] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [prods, invLogs, whs, trs, bts] = await Promise.all([
        commerceService.getProducts(),
        inventoryService.getInventoryLogs(1, 50),
        warehouseService.getWarehouses(),
        stockTransferService.getTransfers(),
        batchService.getBatches(),
      ]);
      const whList = Array.isArray(whs) ? whs : [];
      setProducts(Array.isArray(prods) ? prods : []);
      setLogs(Array.isArray(invLogs) ? invLogs : []);
      setWarehouses(whList);
      setTransfers(Array.isArray(trs) ? trs : []);
      setBatches(Array.isArray(bts) ? bts : []);
      if (whList.length > 0) {
        setSourceBranch((prev) => (prev === 'Main Warehouse' || !prev ? whList[0].name : prev));
        if (whList.length > 1) {
          setDestBranch((prev) => prev || whList[1].name);
        }
      }
    } catch (err) {
      console.warn('BusinessStockTransfers load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!initialProduct) return;
    const pid = initialProduct._id || initialProduct.id;
    if (!pid) return;
    setTransferItems((prev) => {
      if (prev.some((it) => it.productId === pid)) return prev;
      return [
        ...prev,
        {
          productId: pid,
          name: initialProduct.name,
          sku: initialProduct.sku || '',
          available: Number(initialProduct.stock ?? initialProduct.currentStock ?? 0),
          quantity: '1',
          batchId: '',
          batchNumber: '',
        },
      ];
    });
  }, [initialProduct]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [loadData]);

  const filteredProducts = useMemo(() => {
    const q = skuSearch.trim().toLowerCase();
    const list = !q
      ? products
      : products.filter(
          (p) =>
            String(p.name || '').toLowerCase().includes(q) ||
            String(p.sku || '').toLowerCase().includes(q) ||
            String(p.barcode || '').toLowerCase().includes(q)
        );
    return list.slice(0, 25);
  }, [products, skuSearch]);

  const filteredBatches = useMemo(() => {
    const q = batchSearch.trim().toLowerCase();
    if (!q) return batches;
    return batches.filter(
      (b) =>
        String(b.product?.name || '').toLowerCase().includes(q) ||
        String(b.batchNumber || '').toLowerCase().includes(q) ||
        String(b.warehouse?.name || '').toLowerCase().includes(q)
    );
  }, [batches, batchSearch]);

  const filteredBatchProducts = useMemo(() => {
    const q = batchSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.sku || '').toLowerCase().includes(q) ||
        String(p.batchNumber || '').toLowerCase().includes(q)
    );
  }, [batchSearch, products]);

  const addProductToTransfer = (prod) => {
    const pid = prod._id || prod.id;
    const avail = Number(prod.stock ?? prod.currentStock ?? 0);
    setTransferItems((prev) => {
      const idx = prev.findIndex((it) => it.productId === pid);
      if (idx >= 0) {
        return prev.map((it, i) =>
          i === idx
            ? { ...it, quantity: String(Math.min(Math.max(1, avail), Number(it.quantity || 0) + 1)) }
            : it
        );
      }
      return [
        ...prev,
        {
          productId: pid,
          name: prod.name,
          sku: prod.sku || '',
          available: avail,
          quantity: '1',
          batchId: '',
          batchNumber: '',
        },
      ];
    });
    setLastPostedTransfer(null);
    setErrors((prev) => ({ ...prev, items: undefined }));
    setSkuSearch('');
    setSkuPickerOpen(false);
  };

  const updateItem = (productId, patch) => {
    setTransferItems((prev) => prev.map((it) => (it.productId === productId ? { ...it, ...patch } : it)));
  };

  const removeItem = (productId) => {
    setTransferItems((prev) => prev.filter((it) => it.productId !== productId));
  };

  const handleSwapWarehouses = () => {
    const prevFrom = sourceBranch;
    setSourceBranch(destBranch || 'Main Warehouse');
    setDestBranch(prevFrom);
  };

  const totalUnits = useMemo(
    () => transferItems.reduce((sum, it) => sum + Math.max(0, Math.round(Number(it.quantity || 0))), 0),
    [transferItems]
  );

  const handleResetForm = () => {
    setLastPostedTransfer(null);
    setTransferItems([]);
    setNote('');
    setErrors({});
  };

  const handleConfirmTransfer = async () => {
    const { isValid, errors: formErrors } = validateForm({
      sourceBranch: { value: sourceBranch, required: true, minLength: 2, label: 'Source Branch' },
      destBranch: { value: destBranch, required: true, minLength: 2, label: 'Destination Branch' },
    });

    const nextErrors = { ...formErrors };
    if (sourceBranch.trim().toLowerCase() === destBranch.trim().toLowerCase() && destBranch.trim()) {
      nextErrors.destBranch = 'Source and destination branches must be different.';
    }
    if (transferItems.length === 0) {
      nextErrors.items = 'Add at least one SKU to transfer.';
    } else {
      for (const it of transferItems) {
        const q = Number(it.quantity);
        if (!Number.isFinite(q) || q < 1 || !Number.isInteger(q)) {
          nextErrors.items = `Enter a whole quantity (>= 1) for "${it.name}".`;
          break;
        }
        if (it.available > 0 && q > it.available) {
          nextErrors.items = `Quantity for "${it.name}" exceeds available stock (${it.available}).`;
          break;
        }
      }
    }

    setErrors(nextErrors);
    if (!isValid || Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      const fromWh = warehouses.find(
        (w) => String(w.name || '').trim().toLowerCase() === sourceBranch.trim().toLowerCase()
      );
      const toWh = warehouses.find(
        (w) => String(w.name || '').trim().toLowerCase() === destBranch.trim().toLowerCase()
      );

      let postedDoc = null;
      const itemsSnapshot = transferItems.map((it) => ({
        name: it.name,
        sku: it.sku,
        quantity: Math.max(1, Math.round(Number(it.quantity))),
        batchNumber: it.batchNumber || '',
      }));

      if (fromWh && toWh && String(fromWh._id) !== String(toWh._id)) {
        const created = await stockTransferService.createTransfer({
          fromWarehouse: fromWh._id,
          toWarehouse: toWh._id,
          items: transferItems.map((it) => ({
            product: it.productId,
            quantity: Math.max(1, Math.round(Number(it.quantity))),
            ...(it.batchId ? { batch: it.batchId } : {}),
          })),
          notes: note.trim() || `Transfer: ${sourceBranch.trim()} -> ${destBranch.trim()}`,
        });
        const transferId = created?._id || created?.id;
        if (transferId) {
          postedDoc = await stockTransferService.postTransfer(transferId);
        } else {
          postedDoc = created;
        }
      } else {
        for (const it of transferItems) {
          const qtyInt = Math.max(1, Math.round(Number(it.quantity)));
          const nextStock = Math.max(0, Number(it.available || 0) - qtyInt);
          const transferNote = `Transfer: ${sourceBranch.trim()} -> ${destBranch.trim()} (${qtyInt} units)${
            note.trim() ? ` | ${note.trim()}` : ''
          }`;
          await inventoryService.adjustStock(it.productId, nextStock, transferNote);
        }
      }

      setLastPostedTransfer({
        transferNumber: postedDoc?.transferNumber || `TR-${Date.now().toString().slice(-6)}`,
        from: sourceBranch.trim(),
        to: destBranch.trim(),
        items: itemsSnapshot,
        totalUnits,
        notes: note.trim(),
      });
      setTransferItems([]);
      setNote('');
      loadData();
    } catch (err) {
      Alert.alert(
        'Transfer Failed',
        err?.response?.data?.message || err.message || 'Could not record stock transfer.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleShareChallan = async (doc) => {
    if (!doc) return;
    const lines = (doc.items || [])
      .map((it, idx) => `${idx + 1}. ${it.name} (${it.sku || 'SKU'}) × ${it.quantity} units`)
      .join('\n');
    const msg = [
      `*STOCK TRANSFER CHALLAN: ${doc.transferNumber}*`,
      `From: ${doc.from}`,
      `To: ${doc.to}`,
      lines ? `\n*Items (${doc.totalUnits} total units):*\n${lines}` : '',
      doc.notes ? `\nNotes: ${doc.notes}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await Share.share({ message: msg });
    } catch (_) {}
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerEyebrow}>WAREHOUSE &amp; LOGISTICS</Text>
          <Text style={styles.headerTitle}>Stock &amp; Branch Transfers</Text>
        </View>
        <TouchableOpacity
          style={styles.auditBtn}
          onPress={() => navigation.navigate('BatchManagement')}
        >
          <Text style={styles.auditBtnText}>Batches</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={COLORS.brand} />
          <Text style={styles.loaderText}>Loading warehouses, batches &amp; stock...</Text>
        </View>
      ) : (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brand} />}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.segmentWrap}>
              {[
                { key: 'transfer', label: 'New Transfer' },
                { key: 'batches', label: `Batches (${batches.length || products.length})` },
                { key: 'history', label: `History (${transfers.length + logs.length})` },
              ].map((t) => (
                <TouchableOpacity
                  key={t.key}
                  style={[styles.segmentBtn, activeTab === t.key && styles.segmentBtnActive]}
                  onPress={() => setActiveTab(t.key)}
                >
                  <Text style={[styles.segmentText, activeTab === t.key && styles.segmentTextActive]}>
                    {t.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {activeTab === 'transfer' && (
              <>
                {lastPostedTransfer && (
                  <View style={styles.successCard}>
                    <View style={styles.successRow}>
                      <Ionicons name="checkmark-circle" size={24} color={COLORS.brand} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.successTitle}>
                          Challan {lastPostedTransfer.transferNumber} Posted
                        </Text>
                        <Text style={styles.successSub}>
                          {lastPostedTransfer.totalUnits} units moved: {lastPostedTransfer.from} {'->'} {lastPostedTransfer.to}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.successBtnRow}>
                      <TouchableOpacity
                        style={styles.successShareBtn}
                        onPress={() => handleShareChallan(lastPostedTransfer)}
                      >
                        <Ionicons name="share-social-outline" size={16} color="#FFFFFF" />
                        <Text style={styles.successShareTxt}>Share Challan</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.successHistoryBtn}
                        onPress={() => setActiveTab('history')}
                      >
                        <Text style={styles.successHistoryTxt}>View History</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}

                {/* SECTION 1: SOURCE & DESTINATION WAREHOUSE FORM */}
                <View style={styles.card}>
                  <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionTitle}>1. Source &amp; Destination Branch</Text>
                    <TouchableOpacity style={styles.swapBtn} onPress={handleSwapWarehouses}>
                      <Ionicons name="swap-vertical" size={15} color={COLORS.brand} />
                      <Text style={styles.swapBtnTxt}>Swap</Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.inputLabel}>From Branch / Godown *</Text>
                  {warehouses.length > 0 ? (
                    <>
                      <TouchableOpacity
                        style={styles.selectBox}
                        onPress={() => setFromOpen((v) => !v)}
                      >
                        <View style={styles.selectLeft}>
                          <Ionicons name="business-outline" size={17} color={COLORS.brand} />
                          <Text style={styles.selectVal}>{sourceBranch || 'Select source'}</Text>
                        </View>
                        <Ionicons name={fromOpen ? 'chevron-up' : 'chevron-down'} size={17} color={COLORS.textMuted} />
                      </TouchableOpacity>
                      {fromOpen && (
                        <View style={styles.dropdownList}>
                          {warehouses.map((w) => {
                            const active = sourceBranch === w.name;
                            return (
                              <TouchableOpacity
                                key={w._id || w.id}
                                style={[styles.dropdownRow, active && styles.dropdownRowActive]}
                                onPress={() => {
                                  setSourceBranch(w.name);
                                  setFromOpen(false);
                                }}
                              >
                                <Text style={styles.dropdownText}>{w.name}</Text>
                                {active && <Ionicons name="checkmark-circle" size={17} color={COLORS.brand} />}
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      )}
                    </>
                  ) : (
                    <TextInput
                      style={styles.input}
                      value={sourceBranch}
                      onChangeText={setSourceBranch}
                      placeholder="Main Warehouse"
                      placeholderTextColor={COLORS.textMuted}
                    />
                  )}
                  {!!errors.sourceBranch && <Text style={styles.errText}>{errors.sourceBranch}</Text>}

                  <Text style={styles.inputLabel}>To Destination Branch *</Text>
                  {warehouses.length > 1 ? (
                    <>
                      <TouchableOpacity
                        style={styles.selectBox}
                        onPress={() => setToOpen((v) => !v)}
                      >
                        <View style={styles.selectLeft}>
                          <Ionicons name="location-outline" size={17} color={COLORS.amber} />
                          <Text style={styles.selectVal}>
                            {destBranch || 'Select destination branch'}
                          </Text>
                        </View>
                        <Ionicons name={toOpen ? 'chevron-up' : 'chevron-down'} size={17} color={COLORS.textMuted} />
                      </TouchableOpacity>
                      {toOpen && (
                        <View style={styles.dropdownList}>
                          {warehouses.map((w) => {
                            const active = destBranch === w.name;
                            return (
                              <TouchableOpacity
                                key={w._id || w.id}
                                style={[styles.dropdownRow, active && styles.dropdownRowActive]}
                                onPress={() => {
                                  setDestBranch(w.name);
                                  setToOpen(false);
                                }}
                              >
                                <Text style={styles.dropdownText}>{w.name}</Text>
                                {active && <Ionicons name="checkmark-circle" size={17} color={COLORS.brand} />}
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      )}
                    </>
                  ) : (
                    <TextInput
                      style={styles.input}
                      value={destBranch}
                      onChangeText={setDestBranch}
                      placeholder="e.g. South Branch / Retail Store"
                      placeholderTextColor={COLORS.textMuted}
                    />
                  )}
                  {!!errors.destBranch && <Text style={styles.errText}>{errors.destBranch}</Text>}
                </View>

                {/* SECTION 2: TRANSFER ITEMS CART */}
                <View style={styles.card}>
                  <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionTitle}>2. Transfer Items ({transferItems.length})</Text>
                    <TouchableOpacity
                      style={styles.addSkuBtn}
                      onPress={() => setSkuPickerOpen((v) => !v)}
                    >
                      <Ionicons name={skuPickerOpen ? 'close' : 'add'} size={15} color="#FFFFFF" />
                      <Text style={styles.addSkuBtnTxt}>{skuPickerOpen ? 'Close' : 'Add SKU'}</Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.searchBox}>
                    <Ionicons name="search-outline" size={17} color={COLORS.textMuted} />
                    <TextInput
                      style={styles.searchInput}
                      value={skuSearch}
                      onFocus={() => setSkuPickerOpen(true)}
                      onChangeText={(txt) => {
                        setSkuSearch(txt);
                        setSkuPickerOpen(true);
                      }}
                      placeholder="Search product, SKU or barcode to add..."
                      placeholderTextColor={COLORS.textMuted}
                    />
                  </View>

                  {skuPickerOpen && (
                    <View style={styles.dropdownList}>
                      {filteredProducts.length === 0 ? (
                        <Text style={styles.emptyDropdown}>No matching SKUs found.</Text>
                      ) : (
                        filteredProducts.map((p) => {
                          const qty = Number(p.stock ?? p.currentStock ?? 0);
                          return (
                            <TouchableOpacity
                              key={p._id || p.id}
                              style={styles.dropdownRow}
                              onPress={() => addProductToTransfer(p)}
                            >
                              <View style={{ flex: 1 }}>
                                <Text style={styles.dropdownText} numberOfLines={1}>{p.name}</Text>
                                <Text style={styles.dropdownSub}>
                                  SKU: {p.sku || '—'} • Available: {qty}
                                </Text>
                              </View>
                              <Text style={styles.addTagTxt}>+ Add</Text>
                            </TouchableOpacity>
                          );
                        })
                      )}
                    </View>
                  )}

                  {!!errors.items && <Text style={styles.errText}>{errors.items}</Text>}

                  {transferItems.length === 0 ? (
                    <View style={styles.emptyCartBox}>
                      <Ionicons name="swap-horizontal-outline" size={26} color={COLORS.textMuted} />
                      <Text style={styles.emptyTitle}>No items queued for transfer</Text>
                      <Text style={styles.emptySub}>
                        Search or tap &quot;Add SKU&quot; above to add products to this branch transfer.
                      </Text>
                    </View>
                  ) : (
                    transferItems.map((it, idx) => {
                      const prodBatches = batches.filter(
                        (b) => String(b.product?._id || b.product) === String(it.productId)
                      );
                      return (
                        <View key={it.productId || idx} style={styles.lineCard}>
                          <View style={styles.lineHead}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.rowTitle} numberOfLines={1}>
                                {idx + 1}. {it.name}
                              </Text>
                              <Text style={styles.rowSub}>
                                SKU: {it.sku || '—'} • Available: {it.available}
                              </Text>
                            </View>
                            <TouchableOpacity
                              style={styles.trashBtn}
                              onPress={() => removeItem(it.productId)}
                            >
                              <Ionicons name="trash-outline" size={16} color={COLORS.red} />
                            </TouchableOpacity>
                          </View>

                          <View style={styles.lineBottomRow}>
                            <Text style={styles.miniLbl}>Move Qty</Text>
                            <View style={styles.stepper}>
                              <TouchableOpacity
                                style={styles.stepBtn}
                                onPress={() =>
                                  updateItem(it.productId, {
                                    quantity: String(Math.max(1, Number(it.quantity || 1) - 1)),
                                  })
                                }
                              >
                                <Ionicons name="remove" size={14} color={COLORS.text} />
                              </TouchableOpacity>
                              <TextInput
                                style={styles.stepInput}
                                value={it.quantity}
                                onChangeText={(v) => updateItem(it.productId, { quantity: v })}
                                keyboardType="number-pad"
                              />
                              <TouchableOpacity
                                style={styles.stepBtn}
                                onPress={() =>
                                  updateItem(it.productId, {
                                    quantity: String(Math.max(1, Number(it.quantity || 0) + 1)),
                                  })
                                }
                              >
                                <Ionicons name="add" size={14} color={COLORS.text} />
                              </TouchableOpacity>
                            </View>
                          </View>

                          {prodBatches.length > 0 && (
                            <View style={styles.batchPickerRow}>
                              <Text style={styles.miniLbl}>Batch (Optional)</Text>
                              <View style={styles.batchListWrap}>
                                {prodBatches.slice(0, 4).map((b) => {
                                  const bid = b._id || b.id;
                                  const active = it.batchId === bid;
                                  return (
                                    <TouchableOpacity
                                      key={bid}
                                      style={[styles.batchChip, active && styles.batchChipActive]}
                                      onPress={() =>
                                        updateItem(it.productId, {
                                          batchId: active ? '' : bid,
                                          batchNumber: active ? '' : b.batchNumber,
                                        })
                                      }
                                    >
                                      <Text style={[styles.batchChipTxt, active && styles.batchChipTxtActive]}>
                                        {b.batchNumber} ({b.quantity})
                                      </Text>
                                    </TouchableOpacity>
                                  );
                                })}
                              </View>
                            </View>
                          )}
                        </View>
                      );
                    })
                  )}
                </View>

                {/* SECTION 3: CHALLAN NOTE */}
                <View style={styles.card}>
                  <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionTitle}>3. Challan &amp; Dispatch Notes</Text>
                    {transferItems.length > 0 && (
                      <TouchableOpacity onPress={handleResetForm}>
                        <Text style={styles.clearLink}>Clear Form</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  <TextInput
                    style={styles.input}
                    value={note}
                    onChangeText={setNote}
                    placeholder="Driver name, vehicle no., or transfer challan remark"
                    placeholderTextColor={COLORS.textMuted}
                  />
                </View>

                <View style={{ height: 100 }} />
              </>
            )}

            {activeTab === 'batches' && (
              <>
                <View style={styles.searchBox}>
                  <Ionicons name="search-outline" size={18} color={COLORS.textMuted} />
                  <TextInput
                    style={styles.searchInput}
                    value={batchSearch}
                    onChangeText={setBatchSearch}
                    placeholder="Search batch number, SKU or warehouse..."
                    placeholderTextColor={COLORS.textMuted}
                  />
                </View>

                {filteredBatches.length > 0 ? (
                  filteredBatches.map((b, idx) => {
                    const qty = Number(b.quantity ?? 0);
                    const prodName = b.product?.name || 'Batch Item';
                    const whName = b.warehouse?.name || 'Main Warehouse';
                    const exp = b.expiryDate ? String(b.expiryDate).slice(0, 10) : 'No expiry';
                    return (
                      <View key={b._id || idx} style={styles.rowCard}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.rowTitle} numberOfLines={1}>{prodName}</Text>
                          <Text style={styles.rowSub}>
                            Batch: {b.batchNumber || 'Standard'} • {whName} • Exp: {exp}
                          </Text>
                        </View>
                        <View style={[styles.qtyBadge, { backgroundColor: qty <= 0 ? COLORS.redSoft : COLORS.brandSoft }]}>
                          <Text style={[styles.qtyText, { color: qty <= 0 ? COLORS.red : COLORS.brand }]}>{qty}</Text>
                        </View>
                      </View>
                    );
                  })
                ) : filteredBatchProducts.length === 0 ? (
                  <View style={styles.emptyCard}>
                    <Ionicons name="calendar-outline" size={36} color={COLORS.textMuted} />
                    <Text style={styles.emptyTitle}>No batch items</Text>
                    <Text style={styles.emptySub}>Products with batch or expiry metadata appear here.</Text>
                  </View>
                ) : (
                  filteredBatchProducts.map((p) => {
                    const qty = Number(p.stock ?? p.currentStock ?? 0);
                    return (
                      <TouchableOpacity
                        key={p._id || p.id}
                        style={styles.rowCard}
                        onPress={() => navigation.navigate('ProductDetails', { productId: p._id || p.id, product: p })}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={styles.rowTitle} numberOfLines={1}>{p.name}</Text>
                          <Text style={styles.rowSub}>
                            Batch: {p.batchNumber || 'Standard'} • Expiry: {p.expiryDate ? String(p.expiryDate).slice(0, 10) : 'No expiry'}
                          </Text>
                        </View>
                        <View style={[styles.qtyBadge, { backgroundColor: qty <= 0 ? COLORS.redSoft : COLORS.brandSoft }]}>
                          <Text style={[styles.qtyText, { color: qty <= 0 ? COLORS.red : COLORS.brand }]}>{qty}</Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })
                )}
              </>
            )}

            {activeTab === 'history' && (
              <View style={styles.card}>
                {transfers.map((tr, idx) => (
                  <View
                    key={`tr-${tr._id || idx}`}
                    style={[styles.logRow, idx === transfers.length - 1 && logs.length === 0 && { borderBottomWidth: 0 }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>
                        {tr.transferNumber || 'Stock Transfer'} ({tr.status || 'posted'})
                      </Text>
                      <Text style={styles.rowSub}>
                        {tr.fromWarehouse?.name || 'Source'} {'->'} {tr.toWarehouse?.name || 'Dest'} • {(tr.items || []).length} SKU(s)
                      </Text>
                    </View>
                    <Text style={[styles.deltaVal, { color: COLORS.brand }]}>
                      {(tr.items || []).reduce((s, it) => s + Number(it.quantity || 0), 0)} units
                    </Text>
                  </View>
                ))}
                {transfers.length === 0 && logs.length === 0 ? (
                  <Text style={styles.emptySub}>No transfer or movement logs recorded yet.</Text>
                ) : (
                  logs.map((l, idx) => {
                    const delta = Number(l.quantity ?? l.quantityChange ?? l.change ?? 0);
                    return (
                      <View
                        key={l._id || idx}
                        style={[styles.logRow, idx === logs.length - 1 && { borderBottomWidth: 0 }]}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={styles.rowTitle}>{l.product?.name || l.productId?.name || l.productName || 'Stock Item'}</Text>
                          <Text style={styles.rowSub}>{l.notes || l.type || 'Movement'}</Text>
                        </View>
                        <Text style={[styles.deltaVal, { color: delta >= 0 ? COLORS.brand : COLORS.amber }]}>
                          {delta >= 0 ? `+${delta}` : delta}
                        </Text>
                      </View>
                    );
                  })
                )}
              </View>
            )}
            <View style={{ height: 32 }} />
          </ScrollView>

          {activeTab === 'transfer' && (
            <View style={styles.stickyBar}>
              <View>
                <Text style={styles.stickySub}>
                  {transferItems.length} SKU(s) • {sourceBranch || 'Source'} {'->'} {destBranch || 'Dest'}
                </Text>
                <Text style={styles.stickyTitle}>{totalUnits} Total Units</Text>
              </View>
              <TouchableOpacity
                style={[styles.submitBtn, saving && { opacity: 0.7 }]}
                onPress={handleConfirmTransfer}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <>
                    <Ionicons name="swap-horizontal" size={17} color="#FFFFFF" />
                    <Text style={styles.submitBtnText}>Post Transfer</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          )}
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 12,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerEyebrow: { fontSize: 10, fontWeight: '800', color: COLORS.brand, letterSpacing: 0.8 },
  headerTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  auditBtn: { backgroundColor: COLORS.brandSoft, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  auditBtnText: { fontSize: 12, fontWeight: '800', color: COLORS.brandDark },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: COLORS.textMuted },
  scroll: { flex: 1 },
  scrollContent: { padding: 14, gap: 12 },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  segmentBtn: { flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center' },
  segmentBtnActive: { backgroundColor: COLORS.brandDark },
  segmentText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  segmentTextActive: { color: '#FFFFFF' },
  successCard: {
    backgroundColor: COLORS.brandSoft,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    gap: 10,
  },
  successRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  successTitle: { fontSize: 14, fontWeight: '900', color: COLORS.brandDark },
  successSub: { fontSize: 12, color: COLORS.brand, marginTop: 2, fontWeight: '600' },
  successBtnRow: { flexDirection: 'row', gap: 10 },
  successShareBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.brandDark,
    paddingVertical: 10,
    borderRadius: 11,
  },
  successShareTxt: { fontSize: 12.5, fontWeight: '800', color: '#FFFFFF' },
  successHistoryBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    paddingVertical: 10,
  },
  successHistoryTxt: { fontSize: 12.5, fontWeight: '800', color: COLORS.brandDark },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  sectionTitle: { fontSize: 14.5, fontWeight: '900', color: COLORS.text },
  swapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.brandSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9,
  },
  swapBtnTxt: { fontSize: 11.5, fontWeight: '800', color: COLORS.brand },
  inputLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, marginTop: 10, marginBottom: 5 },
  input: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: COLORS.text,
  },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  selectLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  selectVal: { fontSize: 13.5, fontWeight: '700', color: COLORS.text },
  dropdownList: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: COLORS.surface,
  },
  dropdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  dropdownRowActive: { backgroundColor: COLORS.brandSoft },
  dropdownText: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  dropdownSub: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
  emptyDropdown: { padding: 12, fontSize: 12.5, color: COLORS.textMuted, textAlign: 'center' },
  addSkuBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.brandDark,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  addSkuBtnTxt: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  addTagTxt: { fontSize: 12, fontWeight: '800', color: COLORS.brand },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    marginTop: 6,
    gap: 8,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 13.5, color: COLORS.text },
  emptyCartBox: {
    marginTop: 10,
    paddingVertical: 18,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.border,
    alignItems: 'center',
    gap: 4,
  },
  lineCard: {
    marginTop: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  lineHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  trashBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: COLORS.redSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lineBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  miniLbl: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    width: 130,
    overflow: 'hidden',
  },
  stepBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  stepInput: {
    flex: 1,
    textAlign: 'center',
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.text,
    paddingVertical: 4,
  },
  batchPickerRow: { gap: 6 },
  batchListWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  batchChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  batchChipActive: { backgroundColor: COLORS.brandDark, borderColor: COLORS.brandDark },
  batchChipTxt: { fontSize: 11, fontWeight: '700', color: COLORS.textSecondary },
  batchChipTxtActive: { color: '#FFFFFF' },
  clearLink: { fontSize: 12, fontWeight: '700', color: COLORS.red },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  rowTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  rowSub: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
  qtyBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  qtyText: { fontSize: 13, fontWeight: '900' },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 10,
  },
  deltaVal: { fontSize: 14, fontWeight: '900' },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  emptySub: { fontSize: 12, color: COLORS.textMuted, textAlign: 'center' },
  errText: { fontSize: 11.5, color: COLORS.red, marginTop: 4 },
  stickyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 12,
  },
  stickySub: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted, maxWidth: 200 },
  stickyTitle: { fontSize: 15, fontWeight: '900', color: COLORS.text, marginTop: 1 },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.brandDark,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 13,
  },
  submitBtnText: { fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' },
});
