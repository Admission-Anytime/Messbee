import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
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
  warehouseService,
} from '../../services/api';
import { validateForm } from '../../utils/validation';

const COLORS = {
  bg: '#F4F7F5',
  surface: '#FFFFFF',
  surfaceMuted: '#F8FAF8',
  border: '#E4ECE7',
  brandDark: '#0C3B2A',
  brand: '#135D3E',
  brandSoft: '#E5F3EC',
  text: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  amber: '#D97706',
  amberSoft: '#FEF3C7',
  red: '#DC2626',
  redSoft: '#FEE2E2',
};

const EXPIRY_FILTERS = [
  { key: '', label: 'All Batches' },
  { key: '30', label: '30 Days' },
  { key: '60', label: '60 Days' },
  { key: '90', label: '90 Days' },
];

const formatDate = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const isValidIsoDateOrEmpty = (val) => {
  const s = String(val || '').trim();
  if (!s) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s);
  return !Number.isNaN(d.getTime());
};

export default function BusinessBatchManagementScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [batches, setBatches] = useState([]);
  const [products, setProducts] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [summary, setSummary] = useState({ expired: 0, expiring30: 0, expiring60: 0, expiring90: 0 });
  const [search, setSearch] = useState('');
  const [expiryWithin, setExpiryWithin] = useState('');

  // Create Batch modal
  const [createVisible, setCreateVisible] = useState(false);
  const [batchProductId, setBatchProductId] = useState('');
  const [batchWarehouseId, setBatchWarehouseId] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [manufacturingDate, setManufacturingDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [quantity, setQuantity] = useState('0');
  const [purchasePrice, setPurchasePrice] = useState('0');
  const [prodOpen, setProdOpen] = useState(false);
  const [whOpen, setWhOpen] = useState(false);
  const [createErrors, setCreateErrors] = useState({});
  const [savingBatch, setSavingBatch] = useState(false);

  // Adjust Batch modal
  const [adjustBatch, setAdjustBatch] = useState(null);
  const [adjustQty, setAdjustQty] = useState('0');
  const [adjustErrors, setAdjustErrors] = useState({});
  const [savingAdjust, setSavingAdjust] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (expiryWithin) params.expiryWithin = expiryWithin;

      const [batchList, summaryData, prodList, whList] = await Promise.all([
        batchService.getBatches(params),
        batchService.getExpirySummary(),
        commerceService.getProducts(),
        warehouseService.getWarehouses(),
      ]);

      setBatches(Array.isArray(batchList) ? batchList : []);
      if (summaryData) {
        setSummary({
          expired: Number(summaryData.expired || 0),
          expiring30: Number(summaryData.expiring30 || 0),
          expiring60: Number(summaryData.expiring60 || 0),
          expiring90: Number(summaryData.expiring90 || 0),
        });
      }
      const pList = Array.isArray(prodList) ? prodList : [];
      const wList = Array.isArray(whList) ? whList : [];
      setProducts(pList);
      setWarehouses(wList);
      if (!batchProductId && pList.length > 0) setBatchProductId(pList[0]._id || pList[0].id);
      if (!batchWarehouseId && wList.length > 0) {
        const primary = wList.find((w) => w.isPrimary) || wList[0];
        setBatchWarehouseId(primary._id || primary.id);
      }
    } catch (err) {
      Alert.alert('Load Failed', err?.response?.data?.message || err.message || 'Unable to load batches.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [batchProductId, batchWarehouseId, expiryWithin, search]);

  useEffect(() => {
    loadData();
  }, [expiryWithin]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [loadData]);

  const filteredBatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return batches;
    return batches.filter((b) => {
      const code = String(b.batchNumber || '').toLowerCase();
      const prodName = String(b.product?.name || '').toLowerCase();
      const whName = String(b.warehouse?.name || '').toLowerCase();
      return code.includes(q) || prodName.includes(q) || whName.includes(q);
    });
  }, [batches, search]);

  const handleOpenCreate = () => {
    setBatchNumber('');
    setManufacturingDate('');
    setExpiryDate('');
    setQuantity('0');
    setPurchasePrice('0');
    setCreateErrors({});
    setProdOpen(false);
    setWhOpen(false);
    setCreateVisible(true);
  };

  const handleCreateBatch = async () => {
    const { isValid, errors } = validateForm({
      batchNumber: { value: batchNumber, required: true, minLength: 2, label: 'Batch Number' },
      quantity: { value: quantity, required: true, number: true, min: 0, label: 'Quantity' },
    });
    const extraErrors = { ...errors };
    if (!batchProductId) extraErrors.product = 'Select a product SKU.';
    if (!batchWarehouseId) extraErrors.warehouse = 'Select a warehouse.';
    if (!isValidIsoDateOrEmpty(manufacturingDate)) {
      extraErrors.manufacturingDate = 'Use YYYY-MM-DD format.';
    }
    if (!isValidIsoDateOrEmpty(expiryDate)) {
      extraErrors.expiryDate = 'Use YYYY-MM-DD format.';
    }
    if (purchasePrice.trim() && (Number.isNaN(Number(purchasePrice)) || Number(purchasePrice) < 0)) {
      extraErrors.purchasePrice = 'Purchase price must be 0 or greater.';
    }

    setCreateErrors(extraErrors);
    if (!isValid || Object.keys(extraErrors).length > 0) return;

    setSavingBatch(true);
    try {
      await batchService.createBatch({
        product: batchProductId,
        warehouse: batchWarehouseId,
        batchNumber: batchNumber.trim(),
        manufacturingDate: manufacturingDate.trim() || undefined,
        expiryDate: expiryDate.trim() || undefined,
        quantity: Math.round(Number(quantity)),
        purchasePrice: Number(purchasePrice || 0),
      });
      setCreateVisible(false);
      Alert.alert('Batch Created', `Batch "${batchNumber.trim()}" saved successfully.`);
      loadData();
    } catch (err) {
      Alert.alert('Create Failed', err?.response?.data?.message || err.message || 'Could not create batch.');
    } finally {
      setSavingBatch(false);
    }
  };

  const openAdjust = (batch) => {
    setAdjustBatch(batch);
    setAdjustQty(String(Number(batch.quantity ?? 0)));
    setAdjustErrors({});
  };

  const handleAdjustBatch = async () => {
    const parsed = Number(adjustQty);
    const { isValid, errors } = validateForm({
      adjustQty: { value: adjustQty, required: true, number: true, min: 0, label: 'Batch Quantity' },
    });
    const nextErrors = { ...errors };
    if (isValid && !Number.isInteger(parsed)) {
      nextErrors.adjustQty = 'Quantity must be a whole number.';
    }
    setAdjustErrors(nextErrors);
    if (!isValid || Object.keys(nextErrors).length > 0 || !adjustBatch) return;

    setSavingAdjust(true);
    try {
      await batchService.adjustBatch(adjustBatch._id, parsed);
      setAdjustBatch(null);
      Alert.alert('Batch Adjusted', 'Batch stock quantity updated.');
      loadData();
    } catch (err) {
      Alert.alert('Adjust Failed', err?.response?.data?.message || err.message || 'Unable to adjust batch.');
    } finally {
      setSavingAdjust(false);
    }
  };

  const selectedProd = products.find((p) => (p._id || p.id) === batchProductId);
  const selectedWh = warehouses.find((w) => (w._id || w.id) === batchWarehouseId);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => {
            if (createVisible) setCreateVisible(false);
            else if (adjustBatch) setAdjustBatch(null);
            else navigation.goBack();
          }}
        >
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerEyebrow}>BATCH &amp; EXPIRY CONTROL</Text>
          <Text style={styles.headerTitle}>
            {createVisible
              ? 'Create Product Batch'
              : adjustBatch
              ? 'Adjust Batch Quantity'
              : 'Batch Management'}
          </Text>
        </View>
        {!createVisible && !adjustBatch && (
          <TouchableOpacity style={styles.addBtn} onPress={handleOpenCreate}>
            <Ionicons name="add" size={18} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Batch</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={COLORS.brand} />
          <Text style={styles.loaderText}>Loading batch ledger &amp; expiry dates...</Text>
        </View>
      ) : createVisible ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={{ backgroundColor: COLORS.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: COLORS.border }}>
            <Text style={styles.inputLbl}>Product *</Text>
            <TouchableOpacity style={styles.pickerBtn} onPress={() => { setProdOpen(!prodOpen); setWhOpen(false); }}>
              <Text style={styles.pickerBtnText} numberOfLines={1}>
                {selectedProd ? `${selectedProd.name} (${selectedProd.sku || 'SKU'})` : 'Select Product'}
              </Text>
              <Ionicons name={prodOpen ? 'chevron-up' : 'chevron-down'} size={16} color={COLORS.textMuted} />
            </TouchableOpacity>
            {prodOpen && (
              <View style={styles.dropdownBox}>
                {products.slice(0, 25).map((p) => (
                  <TouchableOpacity
                    key={p._id || p.id}
                    style={styles.dropdownItem}
                    onPress={() => {
                      setBatchProductId(p._id || p.id);
                      setProdOpen(false);
                    }}
                  >
                    <Text style={styles.dropdownText}>{p.name} ({p.sku || '—'})</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {!!createErrors.product && <Text style={styles.errText}>{createErrors.product}</Text>}

            <Text style={styles.inputLbl}>Warehouse *</Text>
            <TouchableOpacity style={styles.pickerBtn} onPress={() => { setWhOpen(!whOpen); setProdOpen(false); }}>
              <Text style={styles.pickerBtnText} numberOfLines={1}>
                {selectedWh ? `${selectedWh.name} (${selectedWh.code || ''})` : 'Select Warehouse'}
              </Text>
              <Ionicons name={whOpen ? 'chevron-up' : 'chevron-down'} size={16} color={COLORS.textMuted} />
            </TouchableOpacity>
            {whOpen && (
              <View style={styles.dropdownBox}>
                {warehouses.map((w) => (
                  <TouchableOpacity
                    key={w._id || w.id}
                    style={styles.dropdownItem}
                    onPress={() => {
                      setBatchWarehouseId(w._id || w.id);
                      setWhOpen(false);
                    }}
                  >
                    <Text style={styles.dropdownText}>{w.name} ({w.code || 'WH'})</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {!!createErrors.warehouse && <Text style={styles.errText}>{createErrors.warehouse}</Text>}

            <Text style={styles.inputLbl}>Batch Number *</Text>
            <TextInput
              style={styles.input}
              value={batchNumber}
              onChangeText={setBatchNumber}
              placeholder="e.g. BATCH-2027-01"
              placeholderTextColor={COLORS.textMuted}
            />
            {!!createErrors.batchNumber && <Text style={styles.errText}>{createErrors.batchNumber}</Text>}

            <View style={styles.twoCol}>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLbl}>Quantity *</Text>
                <TextInput
                  style={styles.input}
                  value={quantity}
                  onChangeText={setQuantity}
                  keyboardType="number-pad"
                  placeholder="0"
                  placeholderTextColor={COLORS.textMuted}
                />
                {!!createErrors.quantity && <Text style={styles.errText}>{createErrors.quantity}</Text>}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLbl}>Purchase Cost (₹)</Text>
                <TextInput
                  style={styles.input}
                  value={purchasePrice}
                  onChangeText={setPurchasePrice}
                  keyboardType="decimal-pad"
                  placeholder="0"
                  placeholderTextColor={COLORS.textMuted}
                />
                {!!createErrors.purchasePrice && <Text style={styles.errText}>{createErrors.purchasePrice}</Text>}
              </View>
            </View>

            <View style={styles.twoCol}>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLbl}>Mfg Date (YYYY-MM-DD)</Text>
                <TextInput
                  style={styles.input}
                  value={manufacturingDate}
                  onChangeText={setManufacturingDate}
                  placeholder="2027-01-01"
                  placeholderTextColor={COLORS.textMuted}
                />
                {!!createErrors.manufacturingDate && (
                  <Text style={styles.errText}>{createErrors.manufacturingDate}</Text>
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLbl}>Expiry Date (YYYY-MM-DD)</Text>
                <TextInput
                  style={styles.input}
                  value={expiryDate}
                  onChangeText={setExpiryDate}
                  placeholder="2027-12-31"
                  placeholderTextColor={COLORS.textMuted}
                />
                {!!createErrors.expiryDate && <Text style={styles.errText}>{createErrors.expiryDate}</Text>}
              </View>
            </View>

            <TouchableOpacity
              style={[styles.primaryBtn, savingBatch && { opacity: 0.7 }]}
              onPress={handleCreateBatch}
              disabled={savingBatch}
            >
              {savingBatch ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Create Batch</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : adjustBatch ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={{ backgroundColor: COLORS.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: COLORS.border }}>
            <Text style={styles.adjustSub}>
              {adjustBatch.batchNumber} • {adjustBatch.product?.name || 'Product'}
            </Text>
            <Text style={styles.inputLbl}>New Whole-Number Quantity *</Text>
            <TextInput
              style={styles.input}
              value={adjustQty}
              onChangeText={setAdjustQty}
              keyboardType="number-pad"
            />
            {!!adjustErrors.adjustQty && <Text style={styles.errText}>{adjustErrors.adjustQty}</Text>}

            <TouchableOpacity
              style={[styles.primaryBtn, savingAdjust && { opacity: 0.7 }]}
              onPress={handleAdjustBatch}
              disabled={savingAdjust}
            >
              {savingAdjust ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Save Quantity</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brand} />}
          showsVerticalScrollIndicator={false}
        >
          {/* Expiry KPIs */}
          <View style={styles.summaryGrid}>
            <View style={[styles.summaryCard, { borderColor: '#FECACA', backgroundColor: '#FEF2F2' }]}>
              <Text style={[styles.summaryVal, { color: COLORS.red }]}>{summary.expired}</Text>
              <Text style={styles.summaryLbl}>Expired</Text>
            </View>
            <View style={[styles.summaryCard, { borderColor: '#FDE68A', backgroundColor: '#FFFBEB' }]}>
              <Text style={[styles.summaryVal, { color: COLORS.amber }]}>{summary.expiring30}</Text>
              <Text style={styles.summaryLbl}>≤ 30 Days</Text>
            </View>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryVal}>{summary.expiring60}</Text>
              <Text style={styles.summaryLbl}>≤ 60 Days</Text>
            </View>
            <View style={styles.summaryCard}>
              <Text style={[styles.summaryVal, { color: COLORS.brand }]}>{summary.expiring90}</Text>
              <Text style={styles.summaryLbl}>≤ 90 Days</Text>
            </View>
          </View>

          {/* Expiry Filter Pills */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
            {EXPIRY_FILTERS.map((f) => {
              const active = expiryWithin === f.key;
              return (
                <TouchableOpacity
                  key={f.key || 'all'}
                  style={[styles.filterPill, active && styles.filterPillActive]}
                  onPress={() => setExpiryWithin(f.key)}
                >
                  <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                    {f.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Search */}
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={18} color={COLORS.textMuted} />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Search batch #, product, or warehouse..."
              placeholderTextColor={COLORS.textMuted}
            />
          </View>

          {filteredBatches.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="layers-outline" size={38} color={COLORS.textMuted} />
              <Text style={styles.emptyTitle}>No batches found</Text>
              <Text style={styles.emptySub}>Tap + Batch to register a batch with manufacturing &amp; expiry dates.</Text>
            </View>
          ) : (
            filteredBatches.map((b, idx) => {
              const expDate = b.expiryDate ? new Date(b.expiryDate) : null;
              const isExpired = expDate && expDate < new Date();
              const isExhausted = Number(b.quantity ?? 0) <= 0 || b.status === 'exhausted';
              return (
                <View key={b._id || idx} style={styles.batchCard}>
                  <View style={styles.batchTopRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.batchCode}>{b.batchNumber}</Text>
                      <Text style={styles.batchProduct} numberOfLines={1}>
                        {b.product?.name || 'Product'} {b.product?.sku ? `(${b.product.sku})` : ''}
                      </Text>
                      <Text style={styles.batchMeta}>
                        {b.warehouse?.name || 'Warehouse'} • Exp: {formatDate(b.expiryDate)}
                      </Text>
                    </View>
                    <View style={styles.qtyCol}>
                      <Text style={styles.qtyVal}>{Number(b.quantity ?? 0)}</Text>
                      <Text style={styles.qtyUnit}>{b.product?.unit || 'units'}</Text>
                    </View>
                  </View>

                  <View style={styles.batchBottomRow}>
                    <View style={styles.badgeRow}>
                      <View
                        style={[
                          styles.statusBadge,
                          {
                            backgroundColor: isExpired
                              ? COLORS.redSoft
                              : isExhausted
                              ? COLORS.amberSoft
                              : COLORS.brandSoft,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusText,
                            {
                              color: isExpired
                                ? COLORS.red
                                : isExhausted
                                ? COLORS.amber
                                : COLORS.brand,
                            },
                          ]}
                        >
                          {isExpired ? 'EXPIRED' : isExhausted ? 'EXHAUSTED' : 'ACTIVE'}
                        </Text>
                      </View>
                      {Number(b.purchasePrice || 0) > 0 && (
                        <Text style={styles.costText}>Cost: ₹{Number(b.purchasePrice)}</Text>
                      )}
                    </View>

                    <TouchableOpacity style={styles.adjustBtn} onPress={() => openAdjust(b)}>
                      <Ionicons name="create-outline" size={14} color={COLORS.brand} />
                      <Text style={styles.adjustBtnText}>Adjust Qty</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })
          )}
          <View style={{ height: 32 }} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerEyebrow: { fontSize: 10, fontWeight: '800', color: COLORS.brand, letterSpacing: 0.8 },
  headerTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.brand,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  addBtnText: { fontSize: 12.5, fontWeight: '700', color: '#FFFFFF' },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loaderText: { marginTop: 10, fontSize: 13, color: COLORS.textMuted },
  scroll: { flex: 1 },
  scrollContent: { padding: 14 },
  summaryGrid: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  summaryCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  summaryVal: { fontSize: 18, fontWeight: '900', color: COLORS.text },
  summaryLbl: { fontSize: 10.5, fontWeight: '600', color: COLORS.textMuted, marginTop: 2 },
  filterRow: { gap: 8, marginBottom: 12 },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterPillActive: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  filterPillText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  filterPillTextActive: { color: '#FFFFFF' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    height: 42,
    marginBottom: 12,
  },
  searchInput: { flex: 1, marginLeft: 8, fontSize: 13.5, color: COLORS.text },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 32,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text, marginTop: 10 },
  emptySub: { fontSize: 12.5, color: COLORS.textMuted, textAlign: 'center', marginTop: 4 },
  batchCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  batchTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  batchCode: { fontSize: 14.5, fontWeight: '800', color: COLORS.text },
  batchProduct: { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary, marginTop: 2 },
  batchMeta: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 3 },
  qtyCol: { alignItems: 'flex-end', marginLeft: 10 },
  qtyVal: { fontSize: 18, fontWeight: '900', color: COLORS.brand },
  qtyUnit: { fontSize: 10.5, color: COLORS.textMuted, fontWeight: '600' },
  batchBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  statusText: { fontSize: 10.5, fontWeight: '800' },
  costText: { fontSize: 11.5, color: COLORS.textMuted, fontWeight: '600' },
  adjustBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.brandSoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  adjustBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.brand },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: { backgroundColor: COLORS.surface, borderRadius: 18, padding: 18 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  modalTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  adjustSub: { fontSize: 12.5, color: COLORS.textSecondary, marginBottom: 8 },
  inputLbl: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, marginTop: 10, marginBottom: 4 },
  input: {
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 42,
    fontSize: 13.5,
    color: COLORS.text,
  },
  pickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 42,
  },
  pickerBtnText: { fontSize: 13, fontWeight: '600', color: COLORS.text, flex: 1, marginRight: 8 },
  dropdownBox: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    marginTop: 4,
    maxHeight: 150,
  },
  dropdownItem: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  dropdownText: { fontSize: 12.5, color: COLORS.text },
  twoCol: { flexDirection: 'row', gap: 10 },
  errText: { fontSize: 11.5, color: COLORS.red, marginTop: 3 },
  primaryBtn: {
    marginTop: 16,
    backgroundColor: COLORS.brand,
    borderRadius: 12,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
});
