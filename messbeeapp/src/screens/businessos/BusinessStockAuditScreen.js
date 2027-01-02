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
  inventoryService,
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

export default function BusinessStockAuditScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('low'); // 'low' | 'out' | 'logs' | 'count'
  const [search, setSearch] = useState('');

  const [lowStock, setLowStock] = useState([]);
  const [outStock, setOutStock] = useState([]);
  const [products, setProducts] = useState([]);
  const [logs, setLogs] = useState([]);

  // Inline Stock Adjustment modal
  const [selectedProd, setSelectedProd] = useState(null);
  const [newStock, setNewStock] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const loadAuditData = useCallback(async () => {
    try {
      const [low, out, allProds, invLogs] = await Promise.all([
        inventoryService.getLowStockAlerts(),
        inventoryService.getOutOfStock(),
        commerceService.getProducts(),
        inventoryService.getInventoryLogs(1, 40),
      ]);
      setLowStock(Array.isArray(low) ? low : []);
      setOutStock(Array.isArray(out) ? out : []);
      setProducts(Array.isArray(allProds) ? allProds : []);
      setLogs(Array.isArray(invLogs) ? invLogs : []);
    } catch (err) {
      console.warn('BusinessStockAudit load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAuditData();
  }, [loadAuditData]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadAuditData();
  }, [loadAuditData]);

  const visibleList = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base =
      activeTab === 'low'
        ? lowStock
        : activeTab === 'out'
        ? outStock
        : activeTab === 'count'
        ? products
        : logs;
    if (!q) return base;
    return base.filter((item) => {
      const name = String(item.name || item.product?.name || item.productId?.name || item.productName || '').toLowerCase();
      const sku = String(item.sku || '').toLowerCase();
      const note = String(item.notes || '').toLowerCase();
      return name.includes(q) || sku.includes(q) || note.includes(q);
    });
  }, [activeTab, logs, lowStock, outStock, products, search]);

  const openAdjust = (item) => {
    setSelectedProd(item);
    setNewStock(String(Number(item.currentStock ?? item.stock ?? 0)));
    setNotes('Physical stock audit recount');
    setErrors({});
  };

  const handleSaveAdjustment = async () => {
    const { isValid, errors: formErrors } = validateForm({
      newStock: { value: newStock, required: true, number: true, min: 0, label: 'Stock Level' },
      notes: { value: notes, required: true, minLength: 3, label: 'Audit Note' },
    });
    setErrors(formErrors);
    if (!isValid || !selectedProd) return;

    setSaving(true);
    try {
      await inventoryService.adjustStock(selectedProd._id || selectedProd.id, Number(newStock), notes.trim());
      setSelectedProd(null);
      Alert.alert('Audit Saved', `${selectedProd.name} stock updated to ${newStock}.`);
      loadAuditData();
    } catch (err) {
      Alert.alert('Failed', err?.response?.data?.message || err.message || 'Could not adjust stock.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => (selectedProd ? setSelectedProd(null) : navigation.goBack())}
        >
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerEyebrow}>INVENTORY CONTROL</Text>
          <Text style={styles.headerTitle}>
            {selectedProd ? 'Update Physical Count' : 'Stock Audit & Alerts'}
          </Text>
        </View>
        {!selectedProd && (
          <TouchableOpacity
            style={styles.restockBtn}
            onPress={() => navigation.navigate('CreatePurchaseBill')}
          >
            <Ionicons name="add" size={16} color="#FFFFFF" />
            <Text style={styles.restockBtnText}>Restock</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={COLORS.brand} />
          <Text style={styles.loaderText}>Running live stock audit...</Text>
        </View>
      ) : selectedProd ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Text style={styles.modalTitle}>{selectedProd.name}</Text>
            <Text style={styles.modalSub}>
              SKU: {selectedProd.sku || '—'} · Current Recorded Stock:{' '}
              {Number(selectedProd.currentStock ?? selectedProd.stock ?? 0)}
            </Text>

            <Text style={styles.inputLabel}>Counted Stock Quantity *</Text>
            <TextInput
              style={styles.input}
              value={newStock}
              onChangeText={setNewStock}
              keyboardType="numeric"
              placeholder="0"
            />
            {!!errors.newStock && <Text style={styles.errText}>{errors.newStock}</Text>}

            <Text style={styles.inputLabel}>Audit Note *</Text>
            <TextInput
              style={styles.input}
              value={notes}
              onChangeText={setNotes}
              placeholder="Reason for stock update"
            />
            {!!errors.notes && <Text style={styles.errText}>{errors.notes}</Text>}

            <TouchableOpacity
              style={[styles.submitBtn, saving && { opacity: 0.7 }]}
              onPress={handleSaveAdjustment}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.submitBtnText}>Save Stock Count</Text>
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
          {/* Summary Strip */}
          <TouchableOpacity
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: '#ECFDF5',
              borderWidth: 1,
              borderColor: '#A7F3D0',
              borderRadius: 12,
              padding: 12,
              marginBottom: 10,
            }}
            onPress={() => navigation.navigate('StockCount')}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#0C3B2A' }}>
                Warehouse Cycle &amp; Full Stock Counts
              </Text>
              <Text style={{ fontSize: 11.5, color: '#047857', marginTop: 1 }}>
                Open formal stock count sessions with variance posting
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#059669" />
          </TouchableOpacity>
          <View style={styles.summaryRow}>
            <View style={[styles.summaryTile, { backgroundColor: COLORS.amberSoft }]}>
              <Text style={[styles.summaryVal, { color: COLORS.amber }]}>{lowStock.length}</Text>
              <Text style={styles.summaryLbl}>Low Stock</Text>
            </View>
            <View style={[styles.summaryTile, { backgroundColor: COLORS.redSoft }]}>
              <Text style={[styles.summaryVal, { color: COLORS.red }]}>{outStock.length}</Text>
              <Text style={styles.summaryLbl}>Out of Stock</Text>
            </View>
            <View style={[styles.summaryTile, { backgroundColor: COLORS.brandSoft }]}>
              <Text style={[styles.summaryVal, { color: COLORS.brand }]}>{products.length}</Text>
              <Text style={styles.summaryLbl}>Total SKUs</Text>
            </View>
          </View>

          {/* Sub-tabs */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {[
              { key: 'low', label: `Low (${lowStock.length})` },
              { key: 'out', label: `Out (${outStock.length})` },
              { key: 'count', label: `Quick Count (${products.length})` },
              { key: 'logs', label: `Audit Logs (${logs.length})` },
            ].map((t) => (
              <TouchableOpacity
                key={t.key}
                style={[styles.tabPill, activeTab === t.key && styles.tabPillActive]}
                onPress={() => setActiveTab(t.key)}
              >
                <Text style={[styles.tabText, activeTab === t.key && styles.tabTextActive]}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={18} color={COLORS.textMuted} />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Filter by product name, SKU, or notes..."
              placeholderTextColor={COLORS.textMuted}
            />
          </View>

          {visibleList.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="checkmark-done-circle-outline" size={38} color={COLORS.brand} />
              <Text style={styles.emptyTitle}>Nothing to show here</Text>
              <Text style={styles.emptySub}>No items match the current audit tab or search filter.</Text>
            </View>
          ) : activeTab === 'logs' ? (
            <View style={styles.card}>
              {visibleList.map((log, idx) => {
                const delta = Number(log.quantity ?? log.quantityChange ?? log.change ?? 0);
                return (
                  <View
                    key={log._id || idx}
                    style={[styles.logRow, idx === visibleList.length - 1 && { borderBottomWidth: 0 }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.itemName}>
                        {log.product?.name || log.productId?.name || log.productName || 'Inventory Item'}
                      </Text>
                      <Text style={styles.itemMeta}>
                        {log.type || 'ADJUST'} • {log.notes || 'Stock update'}
                      </Text>
                    </View>
                    <Text style={[styles.deltaText, { color: delta >= 0 ? COLORS.brand : COLORS.red }]}>
                      {delta >= 0 ? `+${delta}` : delta}
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : (
            visibleList.map((item, idx) => {
              const qty = Number(item.currentStock ?? item.stock ?? 0);
              const isOut = qty <= 0;
              return (
                <View key={item._id || idx} style={styles.itemCard}>
                  <TouchableOpacity
                    style={{ flex: 1 }}
                    onPress={() =>
                      navigation.navigate('ProductDetails', { productId: item._id || item.id, product: item })
                    }
                  >
                    <Text style={styles.itemName} numberOfLines={1}>{item.name || 'Product'}</Text>
                    <Text style={styles.itemMeta}>SKU: {item.sku || '—'}</Text>
                  </TouchableOpacity>
                  <View
                    style={[
                      styles.stockBadge,
                      { backgroundColor: isOut ? COLORS.redSoft : COLORS.amberSoft },
                    ]}
                  >
                    <Text style={[styles.stockBadgeText, { color: isOut ? COLORS.red : COLORS.amber }]}>
                      {qty} left
                    </Text>
                  </View>
                  <TouchableOpacity style={styles.adjustBtn} onPress={() => openAdjust(item)}>
                    <Ionicons name="create-outline" size={16} color={COLORS.brand} />
                  </TouchableOpacity>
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
  restockBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.brand,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  restockBtnText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: COLORS.textMuted },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, gap: 14 },
  summaryRow: { flexDirection: 'row', gap: 10 },
  summaryTile: { flex: 1, borderRadius: 16, padding: 14, alignItems: 'center' },
  summaryVal: { fontSize: 20, fontWeight: '900' },
  summaryLbl: { fontSize: 11.5, fontWeight: '700', color: COLORS.textSecondary, marginTop: 2 },
  tabPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
  },
  tabPillActive: { backgroundColor: COLORS.brandDark, borderColor: COLORS.brandDark },
  tabText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  tabTextActive: { color: '#FFFFFF' },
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
  card: {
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
  deltaText: { fontSize: 14, fontWeight: '900' },
  itemCard: {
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
  itemMeta: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
  stockBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  stockBadgeText: { fontSize: 11.5, fontWeight: '800' },
  adjustBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
  modalSub: { fontSize: 14, fontWeight: '700', color: COLORS.brand, marginBottom: 10 },
  inputLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, marginBottom: 5, marginTop: 6 },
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
  errText: { fontSize: 11.5, color: COLORS.red, marginTop: 3 },
  submitBtn: {
    backgroundColor: COLORS.brand,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 16,
  },
  submitBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
