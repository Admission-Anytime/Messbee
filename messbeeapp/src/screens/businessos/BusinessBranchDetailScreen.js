import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  commerceService,
  inventoryService,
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

const formatCurrency = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

export default function BusinessBranchDetailScreen({ navigation, route }) {
  const { warehouseId, warehouseData } = route.params || {};

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [branch, setBranch] = useState(warehouseData || null);
  const [stockItems, setStockItems] = useState([]);
  const [logs, setLogs] = useState([]);
  const [activeTab, setActiveTab] = useState('stock'); // 'stock' | 'logs'
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all'); // 'all' | 'in' | 'low' | 'out'

  // Quick Stock Adjustment modal
  const [adjustItem, setAdjustItem] = useState(null);
  const [newQty, setNewQty] = useState('');
  const [adjustNotes, setAdjustNotes] = useState('');
  const [adjustErrors, setAdjustErrors] = useState({});
  const [savingAdjust, setSavingAdjust] = useState(false);

  // Edit / Delete Warehouse modal
  const [editBranchVisible, setEditBranchVisible] = useState(false);
  const [whName, setWhName] = useState('');
  const [whCode, setWhCode] = useState('');
  const [whType, setWhType] = useState('main');
  const [whAddress, setWhAddress] = useState('');
  const [whPrimary, setWhPrimary] = useState(false);
  const [whErrors, setWhErrors] = useState({});
  const [savingWh, setSavingWh] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [warehouses, branchStock, products, invLogs] = await Promise.all([
        warehouseService.getWarehouses(),
        warehouseId ? warehouseService.getWarehouseStock(warehouseId) : Promise.resolve([]),
        commerceService.getProducts(),
        inventoryService.getInventoryLogs(1, 30),
      ]);

      if (!branch && warehouseId && Array.isArray(warehouses)) {
        const found = warehouses.find((w) => (w._id || w.id) === warehouseId);
        if (found) setBranch(found);
      }

      const rawStock = Array.isArray(branchStock) && branchStock.length > 0 ? branchStock : products;
      setStockItems(Array.isArray(rawStock) ? rawStock : []);
      setLogs(Array.isArray(invLogs) ? invLogs : []);
    } catch (err) {
      console.warn('BusinessBranchDetail load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [branch, warehouseId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [loadData]);

  const normalizedItems = useMemo(() => {
    return stockItems.map((row) => {
      const prod =
        row.product && typeof row.product === 'object'
          ? row.product
          : row.productId && typeof row.productId === 'object'
          ? row.productId
          : row;
      const qty = Number(row.quantity ?? prod.currentStock ?? row.stock ?? prod.stock ?? 0);
      const minStock = Number(prod.minimumStock ?? prod.lowStockThreshold ?? prod.minStockLevel ?? 5);
      const price = Number(prod.price ?? prod.sellingPrice ?? 0);
      return {
        id: prod._id || prod.id || row._id,
        name: prod.name || 'Unnamed Product',
        sku: prod.sku || '',
        barcode: prod.barcode || '',
        qty,
        minStock,
        price,
        raw: prod,
      };
    });
  }, [stockItems]);

  const kpis = useMemo(() => {
    let totalUnits = 0;
    let totalValue = 0;
    let lowCount = 0;
    let outCount = 0;
    normalizedItems.forEach((it) => {
      totalUnits += it.qty;
      totalValue += it.qty * it.price;
      if (it.qty <= 0) outCount += 1;
      else if (it.qty <= it.minStock) lowCount += 1;
    });
    return {
      skus: normalizedItems.length,
      totalUnits,
      totalValue,
      lowCount,
      outCount,
    };
  }, [normalizedItems]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return normalizedItems.filter((it) => {
      if (filter === 'in' && it.qty <= it.minStock) return false;
      if (filter === 'low' && (it.qty <= 0 || it.qty > it.minStock)) return false;
      if (filter === 'out' && it.qty > 0) return false;
      if (!q) return true;
      return (
        it.name.toLowerCase().includes(q) ||
        it.sku.toLowerCase().includes(q) ||
        it.barcode.toLowerCase().includes(q)
      );
    });
  }, [normalizedItems, search, filter]);

  const openAdjustModal = (item) => {
    setAdjustItem(item);
    setNewQty(String(item.qty));
    setAdjustNotes(`Branch count update (${branch?.name || 'Main'})`);
    setAdjustErrors({});
  };

  const handleSaveAdjust = async () => {
    const { isValid, errors } = validateForm({
      newQty: {
        value: newQty,
        required: true,
        number: true,
        min: 0,
        label: 'Stock Quantity',
      },
      adjustNotes: {
        value: adjustNotes,
        required: true,
        minLength: 3,
        label: 'Reason / Notes',
      },
    });
    setAdjustErrors(errors);
    if (!isValid || !adjustItem) return;

    setSavingAdjust(true);
    try {
      await inventoryService.adjustStock(adjustItem.id, Number(newQty), adjustNotes.trim());
      setAdjustItem(null);
      Alert.alert('Stock Updated', `${adjustItem.name} updated to ${newQty} units.`);
      loadData();
    } catch (err) {
      Alert.alert('Update Failed', err?.response?.data?.message || err.message || 'Could not update stock.');
    } finally {
      setSavingAdjust(false);
    }
  };

  const openEditBranch = () => {
    setWhName(branch?.name || '');
    setWhCode(branch?.code || '');
    setWhType(branch?.type || 'main');
    setWhAddress(branch?.address || '');
    setWhPrimary(Boolean(branch?.isPrimary));
    setWhErrors({});
    setEditBranchVisible(true);
  };

  const handleUpdateBranch = async () => {
    const id = branch?._id || branch?.id || warehouseId;
    if (!id) return;
    const { isValid, errors } = validateForm({
      whName: { value: whName, required: true, minLength: 2, label: 'Warehouse Name' },
      whCode: { value: whCode, required: true, minLength: 2, label: 'Warehouse Code' },
    });
    setWhErrors(errors);
    if (!isValid) return;

    setSavingWh(true);
    try {
      const updated = await warehouseService.updateWarehouse(id, {
        name: whName.trim(),
        code: whCode.trim().toUpperCase(),
        type: whType,
        address: whAddress.trim(),
        isPrimary: whPrimary,
      });
      if (updated) setBranch(updated);
      setEditBranchVisible(false);
      Alert.alert('Branch Updated', `${whName.trim()} saved.`);
    } catch (err) {
      Alert.alert('Update Failed', err?.response?.data?.message || err.message || 'Could not update branch.');
    } finally {
      setSavingWh(false);
    }
  };

  const handleDeleteBranch = () => {
    const id = branch?._id || branch?.id || warehouseId;
    if (!id) return;
    Alert.alert(
      'Delete Warehouse?',
      'Only empty non-primary warehouses can be deleted.',
      [
        { text: 'Keep', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await warehouseService.deleteWarehouse(id);
              Alert.alert('Deleted', 'Warehouse removed.');
              navigation.goBack();
            } catch (err) {
              Alert.alert('Delete Blocked', err?.response?.data?.message || err.message || 'Could not delete warehouse.');
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => {
            if (adjustItem) setAdjustItem(null);
            else if (editBranchVisible) setEditBranchVisible(false);
            else navigation.goBack();
          }}
        >
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerEyebrow}>BRANCH / WAREHOUSE</Text>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {adjustItem
              ? 'Adjust Branch Stock'
              : editBranchVisible
              ? 'Edit Branch / Warehouse'
              : branch?.name || 'Main Warehouse'}
          </Text>
        </View>
        {!adjustItem && !editBranchVisible && (
          <>
            <TouchableOpacity style={[styles.auditBtn, { paddingHorizontal: 9 }]} onPress={openEditBranch}>
              <Ionicons name="create-outline" size={16} color={COLORS.brand} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.auditBtn}
              onPress={() => navigation.navigate('StockCount')}
            >
              <Ionicons name="clipboard-outline" size={16} color={COLORS.brand} />
              <Text style={styles.auditBtnText}>Count</Text>
            </TouchableOpacity>
          </>
        )}
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={COLORS.brand} />
          <Text style={styles.loaderText}>Loading branch inventory...</Text>
        </View>
      ) : adjustItem ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={{ backgroundColor: COLORS.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: COLORS.border }}>
            <Text style={styles.modalProduct}>{adjustItem.name}</Text>

            <Text style={styles.inputLabel}>New Stock Quantity *</Text>
            <TextInput
              style={styles.input}
              value={newQty}
              onChangeText={setNewQty}
              keyboardType="numeric"
              placeholder="0"
              placeholderTextColor={COLORS.textMuted}
            />
            {!!adjustErrors.newQty && <Text style={styles.errText}>{adjustErrors.newQty}</Text>}

            <Text style={styles.inputLabel}>Adjustment Reason *</Text>
            <TextInput
              style={styles.input}
              value={adjustNotes}
              onChangeText={setAdjustNotes}
              placeholder="Reason for adjustment"
              placeholderTextColor={COLORS.textMuted}
            />
            {!!adjustErrors.adjustNotes && <Text style={styles.errText}>{adjustErrors.adjustNotes}</Text>}

            <TouchableOpacity
              style={[styles.submitBtn, savingAdjust && { opacity: 0.7 }]}
              onPress={handleSaveAdjust}
              disabled={savingAdjust}
            >
              {savingAdjust ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.submitBtnText}>Update Stock</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : editBranchVisible ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={{ backgroundColor: COLORS.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: COLORS.border }}>
            <Text style={styles.inputLabel}>Branch Name *</Text>
            <TextInput style={styles.input} value={whName} onChangeText={setWhName} />
            {!!whErrors.whName && <Text style={styles.errText}>{whErrors.whName}</Text>}

            <Text style={styles.inputLabel}>Branch Code *</Text>
            <TextInput style={styles.input} value={whCode} onChangeText={setWhCode} autoCapitalize="characters" />
            {!!whErrors.whCode && <Text style={styles.errText}>{whErrors.whCode}</Text>}

            <Text style={styles.inputLabel}>Branch Type</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
              {['main', 'retail', 'godown'].map((t) => (
                <TouchableOpacity
                  key={t}
                  style={{
                    flex: 1,
                    paddingVertical: 8,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: whType === t ? COLORS.brand : COLORS.border,
                    backgroundColor: whType === t ? COLORS.brandSoft : COLORS.surfaceMuted,
                    alignItems: 'center',
                  }}
                  onPress={() => setWhType(t)}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: whType === t ? COLORS.brand : COLORS.textSecondary }}>
                    {t.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.inputLabel}>Address</Text>
            <TextInput style={styles.input} value={whAddress} onChangeText={setWhAddress} />

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
              <Text style={styles.inputLabel}>Primary Warehouse</Text>
              <Switch value={whPrimary} onValueChange={setWhPrimary} trackColor={{ true: COLORS.brand }} />
            </View>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
              {!branch?.isPrimary && (
                <TouchableOpacity
                  style={{
                    flex: 1,
                    borderRadius: 12,
                    paddingVertical: 13,
                    alignItems: 'center',
                    backgroundColor: COLORS.redSoft,
                  }}
                  onPress={handleDeleteBranch}
                >
                  <Text style={{ color: COLORS.red, fontWeight: '800', fontSize: 13.5 }}>Delete</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[styles.submitBtn, { flex: 1.5, marginTop: 0 }, savingWh && { opacity: 0.7 }]}
                onPress={handleUpdateBranch}
                disabled={savingWh}
              >
                {savingWh ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.submitBtnText}>Save Branch</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brand} />}
          showsVerticalScrollIndicator={false}
        >
          {/* Branch Hero */}
          <View style={styles.heroCard}>
            <View style={styles.heroTopRow}>
              <View style={styles.codePill}>
                <Text style={styles.codePillText}>{branch?.code || 'MAIN'}</Text>
              </View>
              <View style={styles.livePill}>
                <View style={styles.liveDot} />
                <Text style={styles.liveText}>{branch?.isActive === false ? 'Inactive' : 'Active Branch'}</Text>
              </View>
            </View>
            <Text style={styles.heroName}>{branch?.name || 'Main Warehouse'}</Text>
            <Text style={styles.heroAddr}>
              {[branch?.type, branch?.city, branch?.address].filter(Boolean).join(' • ') || 'Primary fulfillment location'}
            </Text>

            <View style={styles.kpiGrid}>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiVal}>{kpis.skus}</Text>
                <Text style={styles.kpiLbl}>SKUs</Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiVal}>{kpis.totalUnits}</Text>
                <Text style={styles.kpiLbl}>Units</Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiVal}>{formatCurrency(kpis.totalValue)}</Text>
                <Text style={styles.kpiLbl}>Stock Value</Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={[styles.kpiVal, (kpis.lowCount + kpis.outCount) > 0 && { color: '#FDE68A' }]}>
                  {kpis.lowCount + kpis.outCount}
                </Text>
                <Text style={styles.kpiLbl}>Alerts</Text>
              </View>
            </View>
          </View>

          {/* Sub-tabs */}
          <View style={styles.segmentWrap}>
            <TouchableOpacity
              style={[styles.segmentBtn, activeTab === 'stock' && styles.segmentBtnActive]}
              onPress={() => setActiveTab('stock')}
            >
              <Text style={[styles.segmentText, activeTab === 'stock' && styles.segmentTextActive]}>
                Branch Stock ({normalizedItems.length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.segmentBtn, activeTab === 'logs' && styles.segmentBtnActive]}
              onPress={() => setActiveTab('logs')}
            >
              <Text style={[styles.segmentText, activeTab === 'logs' && styles.segmentTextActive]}>
                Movement Logs ({logs.length})
              </Text>
            </TouchableOpacity>
          </View>

          {activeTab === 'stock' ? (
            <>
              <View style={styles.searchBox}>
                <Ionicons name="search-outline" size={18} color={COLORS.textMuted} />
                <TextInput
                  style={styles.searchInput}
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Search SKU, barcode, or item..."
                  placeholderTextColor={COLORS.textMuted}
                />
                {!!search && (
                  <TouchableOpacity onPress={() => setSearch('')}>
                    <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
                  </TouchableOpacity>
                )}
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 4 }}>
                {[
                  { key: 'all', label: `All (${normalizedItems.length})` },
                  { key: 'in', label: 'Healthy' },
                  { key: 'low', label: `Low (${kpis.lowCount})` },
                  { key: 'out', label: `Out (${kpis.outCount})` },
                ].map((f) => (
                  <TouchableOpacity
                    key={f.key}
                    style={[styles.filterPill, filter === f.key && styles.filterPillActive]}
                    onPress={() => setFilter(f.key)}
                  >
                    <Text style={[styles.filterText, filter === f.key && styles.filterTextActive]}>
                      {f.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {filteredItems.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="cube-outline" size={34} color={COLORS.textMuted} />
                  <Text style={styles.emptyTitle}>No matching stock items</Text>
                  <Text style={styles.emptySub}>Try clearing filters or add products in Inventory.</Text>
                </View>
              ) : (
                filteredItems.map((it) => {
                  const isOut = it.qty <= 0;
                  const isLow = !isOut && it.qty <= it.minStock;
                  const badgeBg = isOut ? COLORS.redSoft : isLow ? COLORS.amberSoft : COLORS.brandSoft;
                  const badgeColor = isOut ? COLORS.red : isLow ? COLORS.amber : COLORS.brand;
                  return (
                    <View key={it.id} style={styles.stockCard}>
                      <TouchableOpacity
                        style={{ flex: 1 }}
                        onPress={() => navigation.navigate('ProductDetails', { productId: it.id, product: it.raw })}
                      >
                        <Text style={styles.itemName} numberOfLines={1}>{it.name}</Text>
                        <Text style={styles.itemSku}>
                          {it.sku ? `SKU: ${it.sku}` : 'No SKU'} • {formatCurrency(it.price)}
                        </Text>
                      </TouchableOpacity>
                      <View style={[styles.qtyBadge, { backgroundColor: badgeBg }]}>
                        <Text style={[styles.qtyBadgeText, { color: badgeColor }]}>{it.qty} units</Text>
                      </View>
                      <TouchableOpacity style={styles.adjustBtn} onPress={() => openAdjustModal(it)}>
                        <Ionicons name="create-outline" size={16} color={COLORS.brand} />
                      </TouchableOpacity>
                    </View>
                  );
                })
              )}
            </>
          ) : (
            <View style={styles.logsCard}>
              {logs.length === 0 ? (
                <Text style={styles.emptySub}>No inventory movement logs yet.</Text>
              ) : (
                logs.map((log, idx) => {
                  const delta = Number(log.quantity ?? log.quantityChange ?? log.change ?? 0);
                  const isIn = delta >= 0;
                  return (
                    <View
                      key={log._id || idx}
                      style={[styles.logRow, idx === logs.length - 1 && { borderBottomWidth: 0 }]}
                    >
                      <View style={[styles.logIcon, { backgroundColor: isIn ? COLORS.brandSoft : COLORS.redSoft }]}>
                        <Ionicons
                          name={isIn ? 'arrow-down-outline' : 'arrow-up-outline'}
                          size={15}
                          color={isIn ? COLORS.brand : COLORS.red}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.logTitle} numberOfLines={1}>
                          {log.product?.name || log.productId?.name || log.productName || 'Stock Movement'}
                        </Text>
                        <Text style={styles.logMeta}>
                          {log.type || 'ADJUST'} • {log.notes || 'Inventory update'}
                        </Text>
                      </View>
                      <Text style={[styles.logDelta, { color: isIn ? COLORS.brand : COLORS.red }]}>
                        {isIn ? `+${delta}` : delta}
                      </Text>
                    </View>
                  );
                })
              )}
            </View>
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
  auditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.brandSoft,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  auditBtnText: { fontSize: 12, fontWeight: '800', color: COLORS.brand },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: COLORS.textMuted },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, gap: 14 },
  heroCard: { backgroundColor: COLORS.brandDark, borderRadius: 20, padding: 18 },
  heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  codePill: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  codePillText: { fontSize: 11, fontWeight: '800', color: '#FFFFFF' },
  livePill: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#34D399' },
  liveText: { fontSize: 11.5, color: '#A7F3D0', fontWeight: '700' },
  heroName: { fontSize: 20, fontWeight: '900', color: '#FFFFFF' },
  heroAddr: { fontSize: 12.5, color: '#D1FAE5', marginTop: 4, marginBottom: 16 },
  kpiGrid: { flexDirection: 'row', gap: 8 },
  kpiBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  kpiVal: { fontSize: 14, fontWeight: '900', color: '#FFFFFF' },
  kpiLbl: { fontSize: 10.5, color: '#A7F3D0', marginTop: 2 },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  segmentBtn: { flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center' },
  segmentBtnActive: { backgroundColor: COLORS.brandSoft },
  segmentText: { fontSize: 12.5, fontWeight: '700', color: COLORS.textMuted },
  segmentTextActive: { color: COLORS.brandDark },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13.5, color: COLORS.text, padding: 0 },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
  },
  filterPillActive: { backgroundColor: COLORS.brandSoft, borderColor: COLORS.brand },
  filterText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  filterTextActive: { color: COLORS.brandDark },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  emptySub: { fontSize: 12.5, color: COLORS.textMuted, textAlign: 'center' },
  stockCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  itemName: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  itemSku: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
  qtyBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  qtyBadgeText: { fontSize: 11.5, fontWeight: '800' },
  adjustBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logsCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 10,
  },
  logIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  logTitle: { fontSize: 13.5, fontWeight: '700', color: COLORS.text },
  logMeta: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
  logDelta: { fontSize: 14, fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 28,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  modalProduct: { fontSize: 14, fontWeight: '700', color: COLORS.brand, marginBottom: 10 },
  inputLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, marginBottom: 6, marginTop: 6 },
  input: {
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.text,
  },
  errText: { fontSize: 11.5, color: COLORS.red, marginTop: 4 },
  submitBtn: {
    backgroundColor: COLORS.brand,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 18,
  },
  submitBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
