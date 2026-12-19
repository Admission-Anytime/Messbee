import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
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

export default function BusinessStockTransfersScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('transfer'); // 'transfer' | 'batches' | 'history'
  const [search, setSearch] = useState('');

  const [products, setProducts] = useState([]);
  const [logs, setLogs] = useState([]);

  // Transfer modal
  const [transferProd, setTransferProd] = useState(null);
  const [sourceBranch, setSourceBranch] = useState('Main Warehouse');
  const [destBranch, setDestBranch] = useState('');
  const [transferQty, setTransferQty] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [prods, invLogs] = await Promise.all([
        commerceService.getProducts(),
        inventoryService.getInventoryLogs(1, 50),
      ]);
      setProducts(Array.isArray(prods) ? prods : []);
      setLogs(Array.isArray(invLogs) ? invLogs : []);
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

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [loadData]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.sku || '').toLowerCase().includes(q)
    );
  }, [products, search]);

  const openTransferModal = (prod) => {
    setTransferProd(prod);
    setSourceBranch('Main Warehouse');
    setDestBranch('');
    setTransferQty('1');
    setNote('');
    setErrors({});
  };

  const handleConfirmTransfer = async () => {
    const currentStock = Number(transferProd?.stock ?? transferProd?.currentStock ?? 0);
    const { isValid, errors: formErrors } = validateForm({
      sourceBranch: { value: sourceBranch, required: true, minLength: 2, label: 'Source Branch' },
      destBranch: { value: destBranch, required: true, minLength: 2, label: 'Destination Branch' },
      transferQty: {
        value: transferQty,
        required: true,
        number: true,
        min: 1,
        max: Math.max(1, currentStock),
        label: 'Transfer Quantity',
      },
    });
    setErrors(formErrors);
    if (!isValid || !transferProd) return;

    setSaving(true);
    try {
      const nextStock = Math.max(0, currentStock - Number(transferQty));
      const transferNote = `Transfer: ${sourceBranch.trim()} -> ${destBranch.trim()} (${transferQty} units)${
        note.trim() ? ` | ${note.trim()}` : ''
      }`;
      await inventoryService.adjustStock(transferProd._id || transferProd.id, nextStock, transferNote);
      setTransferProd(null);
      Alert.alert('Transfer Recorded', `${transferQty} units moved to ${destBranch.trim()}.`);
      loadData();
    } catch (err) {
      Alert.alert('Transfer Failed', err?.response?.data?.message || err.message || 'Could not record transfer.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerEyebrow}>WAREHOUSE & LOGISTICS</Text>
          <Text style={styles.headerTitle}>Stock Transfers & Batches</Text>
        </View>
        <TouchableOpacity
          style={styles.auditBtn}
          onPress={() => navigation.navigate('StockAdjustment')}
        >
          <Text style={styles.auditBtnText}>Adjust</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={COLORS.brand} />
          <Text style={styles.loaderText}>Loading stock & transfer logs...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brand} />}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.segmentWrap}>
            {[
              { key: 'transfer', label: `Move Stock (${products.length})` },
              { key: 'batches', label: 'Batch & Expiry' },
              { key: 'history', label: `History (${logs.length})` },
            ].map((t) => (
              <TouchableOpacity
                key={t.key}
                style={[styles.segmentBtn, activeTab === t.key && styles.segmentBtnActive]}
                onPress={() => setActiveTab(t.key)}
              >
                <Text style={[styles.segmentText, activeTab === t.key && styles.segmentTextActive]}>{t.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {activeTab !== 'history' && (
            <View style={styles.searchBox}>
              <Ionicons name="search-outline" size={18} color={COLORS.textMuted} />
              <TextInput
                style={styles.searchInput}
                value={search}
                onChangeText={setSearch}
                placeholder="Search SKU or product..."
                placeholderTextColor={COLORS.textMuted}
              />
            </View>
          )}

          {activeTab === 'transfer' && (
            filteredProducts.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="swap-horizontal-outline" size={36} color={COLORS.textMuted} />
                <Text style={styles.emptyTitle}>No products available</Text>
                <Text style={styles.emptySub}>Add products in Inventory to transfer stock across branches.</Text>
              </View>
            ) : (
              filteredProducts.map((p) => {
                const qty = Number(p.stock ?? p.currentStock ?? 0);
                return (
                  <View key={p._id || p.id} style={styles.rowCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle} numberOfLines={1}>{p.name}</Text>
                      <Text style={styles.rowSub}>SKU: {p.sku || '—'} • Available: {qty}</Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.moveBtn, qty <= 0 && { opacity: 0.4 }]}
                      disabled={qty <= 0}
                      onPress={() => openTransferModal(p)}
                    >
                      <Ionicons name="swap-horizontal" size={15} color="#FFFFFF" />
                      <Text style={styles.moveBtnText}>Transfer</Text>
                    </TouchableOpacity>
                  </View>
                );
              })
            )
          )}

          {activeTab === 'batches' && (
            filteredProducts.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="calendar-outline" size={36} color={COLORS.textMuted} />
                <Text style={styles.emptyTitle}>No batch items</Text>
                <Text style={styles.emptySub}>Products with batch or expiry metadata appear here.</Text>
              </View>
            ) : (
              filteredProducts.map((p) => {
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
            )
          )}

          {activeTab === 'history' && (
            <View style={styles.card}>
              {logs.length === 0 ? (
                <Text style={styles.emptySub}>No transfer or movement logs recorded yet.</Text>
              ) : (
                logs.map((l, idx) => {
                  const delta = Number(l.quantityChange ?? l.change ?? 0);
                  return (
                    <View
                      key={l._id || idx}
                      style={[styles.logRow, idx === logs.length - 1 && { borderBottomWidth: 0 }]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>{l.productId?.name || l.productName || 'Stock Item'}</Text>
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
      )}

      <Modal visible={!!transferProd} transparent animationType="slide" onRequestClose={() => setTransferProd(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Transfer Stock</Text>
              <TouchableOpacity onPress={() => setTransferProd(null)}>
                <Ionicons name="close" size={22} color={COLORS.text} />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSub}>{transferProd?.name}</Text>

            <Text style={styles.inputLabel}>From Branch / Warehouse *</Text>
            <TextInput style={styles.input} value={sourceBranch} onChangeText={setSourceBranch} placeholder="Main Warehouse" />
            {!!errors.sourceBranch && <Text style={styles.errText}>{errors.sourceBranch}</Text>}

            <Text style={styles.inputLabel}>To Destination Branch *</Text>
            <TextInput style={styles.input} value={destBranch} onChangeText={setDestBranch} placeholder="e.g. South Store" />
            {!!errors.destBranch && <Text style={styles.errText}>{errors.destBranch}</Text>}

            <Text style={styles.inputLabel}>Quantity to Move *</Text>
            <TextInput style={styles.input} value={transferQty} onChangeText={setTransferQty} keyboardType="numeric" placeholder="1" />
            {!!errors.transferQty && <Text style={styles.errText}>{errors.transferQty}</Text>}

            <Text style={styles.inputLabel}>Challan / Note</Text>
            <TextInput style={styles.input} value={note} onChangeText={setNote} placeholder="Optional reference note" />

            <TouchableOpacity
              style={[styles.submitBtn, saving && { opacity: 0.7 }]}
              onPress={handleConfirmTransfer}
              disabled={saving}
            >
              {saving ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.submitBtnText}>Confirm Stock Transfer</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
  scrollContent: { padding: 16, gap: 12 },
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
  segmentText: { fontSize: 11.5, fontWeight: '700', color: COLORS.textMuted },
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
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  rowTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  rowSub: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
  moveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.brand,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
  },
  moveBtnText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  qtyBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  qtyText: { fontSize: 12, fontWeight: '800' },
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
  deltaVal: { fontSize: 14, fontWeight: '800' },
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
