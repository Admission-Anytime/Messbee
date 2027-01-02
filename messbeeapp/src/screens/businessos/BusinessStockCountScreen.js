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
  commerceService,
  stockCountService,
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
  blue: '#2563EB',
  blueSoft: '#EFF6FF',
};

const STATUS_FILTERS = [
  { key: '', label: 'All' },
  { key: 'draft', label: 'Draft' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'posted', label: 'Posted' },
  { key: 'cancelled', label: 'Cancelled' },
];

const formatDate = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const getStatusBadge = (st) => {
  const s = String(st || 'draft').toLowerCase();
  if (s === 'posted') return { bg: COLORS.brandSoft, text: COLORS.brand, label: 'POSTED' };
  if (s === 'in_progress') return { bg: COLORS.blueSoft, text: COLORS.blue, label: 'IN PROGRESS' };
  if (s === 'cancelled') return { bg: COLORS.redSoft, text: COLORS.red, label: 'CANCELLED' };
  return { bg: COLORS.amberSoft, text: COLORS.amber, label: 'DRAFT' };
};

export default function BusinessStockCountScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [counts, setCounts] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  // Create Count modal
  const [createVisible, setCreateVisible] = useState(false);
  const [whId, setWhId] = useState('');
  const [whOpen, setWhOpen] = useState(false);
  const [countType, setCountType] = useState('cycle'); // 'cycle' | 'full'
  const [notes, setNotes] = useState('');
  const [prodPickerOpen, setProdPickerOpen] = useState(false);
  const [draftItems, setDraftItems] = useState([]); // [{ product, name, sku, countedQuantity }]
  const [createErrors, setCreateErrors] = useState({});
  const [savingCreate, setSavingCreate] = useState(false);

  // Inspect / Recount Session modal
  const [activeCount, setActiveCount] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  const [editQty, setEditQty] = useState('0');
  const [editNote, setEditNote] = useState('');
  const [savingAction, setSavingAction] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const params = {};
      if (statusFilter) params.status = statusFilter;
      if (search.trim()) params.search = search.trim();

      const [cntList, whList, prodList] = await Promise.all([
        stockCountService.getCounts(params),
        warehouseService.getWarehouses(),
        commerceService.getProducts(),
      ]);

      const cList = Array.isArray(cntList) ? cntList : [];
      const wList = Array.isArray(whList) ? whList : [];
      setCounts(cList);
      setWarehouses(wList);
      setProducts(Array.isArray(prodList) ? prodList : []);
      if (!whId && wList.length > 0) {
        const primary = wList.find((w) => w.isPrimary) || wList[0];
        setWhId(primary._id || primary.id);
      }
      if (activeCount) {
        const updated = cList.find((c) => c._id === activeCount._id);
        if (updated) setActiveCount(updated);
      }
    } catch (err) {
      Alert.alert('Load Failed', err?.response?.data?.message || err.message || 'Could not load stock counts.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeCount, search, statusFilter, whId]);

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [loadData]);

  const filteredCounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return counts;
    return counts.filter((c) => {
      const num = String(c.countNumber || '').toLowerCase();
      const wh = String(c.warehouse?.name || '').toLowerCase();
      return num.includes(q) || wh.includes(q);
    });
  }, [counts, search]);

  const handleOpenCreate = () => {
    setCountType('cycle');
    setNotes('');
    setDraftItems([]);
    setCreateErrors({});
    setWhOpen(false);
    setProdPickerOpen(false);
    setCreateVisible(true);
  };

  const addDraftProduct = (prod) => {
    const pid = prod._id || prod.id;
    if (draftItems.some((it) => it.product === pid)) {
      setProdPickerOpen(false);
      return;
    }
    setDraftItems((prev) => [
      ...prev,
      {
        product: pid,
        name: prod.name,
        sku: prod.sku || '',
        countedQuantity: String(Number(prod.currentStock ?? prod.stock ?? 0)),
      },
    ]);
    setProdPickerOpen(false);
  };

  const handleCreateCount = async () => {
    const { isValid, errors } = validateForm({
      whId: { value: whId, required: true, label: 'Warehouse' },
    });
    const nextErr = { ...errors };
    if (draftItems.length === 0) {
      nextErr.items = 'Add at least one SKU to count.';
    } else if (
      draftItems.some((it) => {
        const n = Number(it.countedQuantity);
        return it.countedQuantity === '' || !Number.isInteger(n) || n < 0;
      })
    ) {
      nextErr.items = 'All counted quantities must be whole numbers >= 0.';
    }
    setCreateErrors(nextErr);
    if (!isValid || Object.keys(nextErr).length > 0) return;

    setSavingCreate(true);
    try {
      await stockCountService.createCount({
        warehouse: whId,
        type: countType,
        countDate: new Date().toISOString().slice(0, 10),
        notes: notes.trim(),
        status: 'draft',
        items: draftItems.map((it) => ({
          product: it.product,
          countedQuantity: Number(it.countedQuantity),
        })),
      });
      setCreateVisible(false);
      Alert.alert('Stock Count Created', 'Physical count session created in draft mode.');
      loadData();
    } catch (err) {
      Alert.alert('Create Failed', err?.response?.data?.message || err.message || 'Unable to create stock count.');
    } finally {
      setSavingCreate(false);
    }
  };

  const handleUpdateCountItem = async () => {
    if (!activeCount || !editingItem) return;
    const qty = Number(editQty);
    if (editQty === '' || !Number.isInteger(qty) || qty < 0) {
      Alert.alert('Invalid Quantity', 'Counted quantity must be a whole number >= 0.');
      return;
    }

    setSavingAction(true);
    try {
      await stockCountService.updateCountItem(activeCount._id, editingItem._id, {
        countedQuantity: qty,
        notes: editNote.trim(),
      });
      setEditingItem(null);
      await loadData();
    } catch (err) {
      Alert.alert('Update Failed', err?.response?.data?.message || err.message || 'Could not update count item.');
    } finally {
      setSavingAction(false);
    }
  };

  const handlePostCount = (cnt) => {
    Alert.alert(
      'Post Stock Count?',
      `Posting ${cnt.countNumber} will reconcile warehouse balances to the counted quantities.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Post Reconciliation',
          onPress: async () => {
            setSavingAction(true);
            try {
              await stockCountService.postCount(cnt._id);
              Alert.alert('Posted', `${cnt.countNumber} posted and inventory adjusted.`);
              setActiveCount(null);
              loadData();
            } catch (err) {
              Alert.alert('Post Failed', err?.response?.data?.message || err.message || 'Could not post count.');
            } finally {
              setSavingAction(false);
            }
          },
        },
      ]
    );
  };

  const handleCancelCount = (cnt) => {
    Alert.alert('Cancel Stock Count?', `Mark ${cnt.countNumber} as cancelled?`, [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Cancel Count',
        style: 'destructive',
        onPress: async () => {
          setSavingAction(true);
          try {
            await stockCountService.cancelCount(cnt._id);
            Alert.alert('Cancelled', `${cnt.countNumber} marked cancelled.`);
            setActiveCount(null);
            loadData();
          } catch (err) {
            Alert.alert('Cancel Failed', err?.response?.data?.message || err.message || 'Could not cancel count.');
          } finally {
            setSavingAction(false);
          }
        },
      },
    ]);
  };

  const selectedWh = warehouses.find((w) => (w._id || w.id) === whId);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => {
            if (createVisible) setCreateVisible(false);
            else if (activeCount) setActiveCount(null);
            else navigation.goBack();
          }}
        >
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerEyebrow}>PHYSICAL INVENTORY AUDIT</Text>
          <Text style={styles.headerTitle}>
            {createVisible
              ? 'New Physical Stock Count'
              : activeCount
              ? activeCount.countNumber || 'Stock Count'
              : 'Stock Counts & Cycles'}
          </Text>
        </View>
        {!createVisible && !activeCount && (
          <TouchableOpacity style={styles.addBtn} onPress={handleOpenCreate}>
            <Ionicons name="add" size={18} color="#FFFFFF" />
            <Text style={styles.addBtnText}>New Count</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={COLORS.brand} />
          <Text style={styles.loaderText}>Loading stock count sessions...</Text>
        </View>
      ) : createVisible ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={{ backgroundColor: COLORS.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: COLORS.border }}>
            <Text style={styles.inputLbl}>Warehouse *</Text>
            <TouchableOpacity style={styles.pickerBtn} onPress={() => setWhOpen(!whOpen)}>
              <Text style={styles.pickerBtnText}>
                {selectedWh ? `${selectedWh.name} (${selectedWh.code || 'WH'})` : 'Select Warehouse'}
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
                      setWhId(w._id || w.id);
                      setWhOpen(false);
                    }}
                  >
                    <Text style={styles.dropdownText}>{w.name} ({w.code || 'WH'})</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {!!createErrors.whId && <Text style={styles.errText}>{createErrors.whId}</Text>}

            <Text style={styles.inputLbl}>Count Type</Text>
            <View style={styles.typeRow}>
              {['cycle', 'full'].map((t) => (
                <TouchableOpacity
                  key={t}
                  style={[styles.typeChip, countType === t && styles.typeChipActive]}
                  onPress={() => setCountType(t)}
                >
                  <Text style={[styles.typeChipText, countType === t && styles.typeChipTextActive]}>
                    {t === 'cycle' ? 'Cycle Count' : 'Full Audit'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.inputLbl}>Count Items ({draftItems.length}) *</Text>
            <TouchableOpacity style={styles.addSkuBtn} onPress={() => setProdPickerOpen(!prodPickerOpen)}>
              <Ionicons name="add-circle-outline" size={16} color={COLORS.brand} />
              <Text style={styles.addSkuBtnText}>Add Product to Count</Text>
            </TouchableOpacity>
            {prodPickerOpen && (
              <View style={styles.dropdownBox}>
                {products.slice(0, 30).map((p) => (
                  <TouchableOpacity key={p._id || p.id} style={styles.dropdownItem} onPress={() => addDraftProduct(p)}>
                    <Text style={styles.dropdownText}>
                      {p.name} (Stock: {Number(p.currentStock ?? p.stock ?? 0)})
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {!!createErrors.items && <Text style={styles.errText}>{createErrors.items}</Text>}

            {draftItems.map((it, idx) => (
              <View key={it.product} style={styles.draftItemRow}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.draftName} numberOfLines={1}>{it.name}</Text>
                  <Text style={styles.draftSku}>{it.sku || 'SKU'}</Text>
                </View>
                <TextInput
                  style={styles.qtySmallInput}
                  value={it.countedQuantity}
                  keyboardType="number-pad"
                  onChangeText={(val) =>
                    setDraftItems((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, countedQuantity: val } : row))
                    )
                  }
                />
                <TouchableOpacity
                  onPress={() => setDraftItems((prev) => prev.filter((_, i) => i !== idx))}
                  style={{ marginLeft: 8 }}
                >
                  <Ionicons name="trash-outline" size={17} color={COLORS.red} />
                </TouchableOpacity>
              </View>
            ))}

            <Text style={styles.inputLbl}>Notes</Text>
            <TextInput
              style={styles.input}
              value={notes}
              onChangeText={setNotes}
              placeholder="Optional audit remarks..."
              placeholderTextColor={COLORS.textMuted}
            />

            <TouchableOpacity
              style={[styles.primaryBtn, savingCreate && { opacity: 0.7 }]}
              onPress={handleCreateCount}
              disabled={savingCreate}
            >
              {savingCreate ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Create Stock Count</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : activeCount ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={{ backgroundColor: COLORS.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: COLORS.border }}>
            <Text style={styles.adjustSub}>
              {activeCount.warehouse?.name || 'Warehouse'} • {getStatusBadge(activeCount.status).label}
            </Text>

            {(activeCount.items || []).map((it) => {
              const canEdit = ['draft', 'in_progress'].includes(activeCount.status);
              const variance = Number(it.variance ?? 0);
              return (
                <View key={it._id} style={styles.sessionItemRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.draftName}>{it.product?.name || 'Product'}</Text>
                    <Text style={styles.draftSku}>
                      System: {it.systemQuantity} • Counted: {it.countedQuantity} • Var:{' '}
                      <Text style={{ color: variance === 0 ? COLORS.brand : COLORS.red, fontWeight: '800' }}>
                        {variance >= 0 ? `+${variance}` : variance}
                      </Text>
                    </Text>
                  </View>
                  {canEdit && (
                    <TouchableOpacity
                      style={styles.recountMiniBtn}
                      onPress={() => {
                        setEditingItem(it);
                        setEditQty(String(it.countedQuantity ?? 0));
                        setEditNote(it.notes || '');
                      }}
                    >
                      <Text style={styles.recountMiniText}>Recount</Text>
                    </TouchableOpacity>
                  )}
                </View>
              );
            })}

            {editingItem && (
              <View style={styles.inlineEditBox}>
                <Text style={styles.inputLbl}>
                  Update Count: {editingItem.product?.name || 'Item'}
                </Text>
                <TextInput
                  style={styles.input}
                  value={editQty}
                  onChangeText={setEditQty}
                  keyboardType="number-pad"
                  placeholder="Counted Qty"
                />
                <TextInput
                  style={[styles.input, { marginTop: 8 }]}
                  value={editNote}
                  onChangeText={setEditNote}
                  placeholder="Item note..."
                  placeholderTextColor={COLORS.textMuted}
                />
                <View style={styles.twoCol}>
                  <TouchableOpacity
                    style={[styles.outlineBtn, { flex: 1 }]}
                    onPress={() => setEditingItem(null)}
                  >
                    <Text style={styles.outlineBtnText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.primaryBtn, { flex: 1, marginTop: 10 }]}
                    onPress={handleUpdateCountItem}
                    disabled={savingAction}
                  >
                    <Text style={styles.primaryBtnText}>Save Item</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {['draft', 'in_progress'].includes(activeCount.status) && (
              <View style={[styles.twoCol, { marginTop: 14 }]}>
                <TouchableOpacity
                  style={[styles.dangerBtn, { flex: 1 }]}
                  onPress={() => handleCancelCount(activeCount)}
                  disabled={savingAction}
                >
                  <Text style={styles.dangerBtnText}>Cancel Count</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.primaryBtn, { flex: 1.4, marginTop: 0 }]}
                  onPress={() => handlePostCount(activeCount)}
                  disabled={savingAction}
                >
                  <Text style={styles.primaryBtnText}>Post Reconciliation</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </ScrollView>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brand} />}
          showsVerticalScrollIndicator={false}
        >
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
            {STATUS_FILTERS.map((f) => {
              const active = statusFilter === f.key;
              return (
                <TouchableOpacity
                  key={f.key || 'all'}
                  style={[styles.filterPill, active && styles.filterPillActive]}
                  onPress={() => setStatusFilter(f.key)}
                >
                  <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                    {f.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={18} color={COLORS.textMuted} />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Search count # (SC-...) or warehouse..."
              placeholderTextColor={COLORS.textMuted}
            />
          </View>

          {filteredCounts.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="clipboard-outline" size={38} color={COLORS.textMuted} />
              <Text style={styles.emptyTitle}>No stock count sessions</Text>
              <Text style={styles.emptySub}>Create a cycle or full warehouse count to reconcile physical stock.</Text>
            </View>
          ) : (
            filteredCounts.map((cnt, idx) => {
              const badge = getStatusBadge(cnt.status);
              const totalVar = (cnt.items || []).reduce((s, it) => s + Math.abs(Number(it.variance || 0)), 0);
              return (
                <TouchableOpacity
                  key={cnt._id || idx}
                  style={styles.countCard}
                  activeOpacity={0.85}
                  onPress={() => setActiveCount(cnt)}
                >
                  <View style={styles.cardTopRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.countCode}>{cnt.countNumber}</Text>
                      <Text style={styles.countMeta}>
                        {cnt.warehouse?.name || 'Warehouse'} • {String(cnt.type || 'cycle').toUpperCase()} • {formatDate(cnt.countDate)}
                      </Text>
                    </View>
                    <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                      <Text style={[styles.badgeText, { color: badge.text }]}>{badge.label}</Text>
                    </View>
                  </View>

                  <View style={styles.cardBottomRow}>
                    <Text style={styles.countItemsTxt}>
                      {(cnt.items || []).length} SKU(s) • Variance units: {totalVar}
                    </Text>
                    <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
                  </View>
                </TouchableOpacity>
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
  countCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  countCode: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  countMeta: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  badge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 6 },
  badgeText: { fontSize: 10.5, fontWeight: '800' },
  cardBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  countItemsTxt: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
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
  adjustSub: { fontSize: 12.5, color: COLORS.textSecondary, marginBottom: 10 },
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
  pickerBtnText: { fontSize: 13, fontWeight: '600', color: COLORS.text },
  dropdownBox: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    marginTop: 4,
    maxHeight: 150,
  },
  dropdownItem: { paddingHorizontal: 12, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  dropdownText: { fontSize: 12.5, color: COLORS.text },
  typeRow: { flexDirection: 'row', gap: 10 },
  typeChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  typeChipActive: { backgroundColor: COLORS.brandSoft, borderColor: COLORS.brand },
  typeChipText: { fontSize: 12.5, fontWeight: '700', color: COLORS.textSecondary },
  typeChipTextActive: { color: COLORS.brand },
  addSkuBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: COLORS.brandSoft,
    marginBottom: 8,
  },
  addSkuBtnText: { fontSize: 12.5, fontWeight: '700', color: COLORS.brand },
  draftItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 10,
    padding: 10,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  draftName: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  draftSku: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 1 },
  qtySmallInput: {
    width: 64,
    height: 36,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    textAlign: 'center',
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.text,
  },
  sessionItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 8,
  },
  recountMiniBtn: {
    backgroundColor: COLORS.brandSoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  recountMiniText: { fontSize: 11.5, fontWeight: '700', color: COLORS.brand },
  inlineEditBox: {
    marginTop: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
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
  primaryBtnText: { fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' },
  outlineBtn: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineBtnText: { fontSize: 13.5, fontWeight: '700', color: COLORS.textSecondary },
  dangerBtn: {
    backgroundColor: COLORS.redSoft,
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerBtnText: { fontSize: 13.5, fontWeight: '700', color: COLORS.red },
});
