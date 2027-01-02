import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
  inventoryService,
  purchaseService,
  supplierService,
} from '../../services/api';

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

export default function BusinessPurchaseWorkflowScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('bills'); // 'bills' | 'restock' | 'suppliers'
  const [search, setSearch] = useState('');

  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [lowStock, setLowStock] = useState([]);
  const [outStock, setOutStock] = useState([]);

  const loadData = useCallback(async () => {
    try {
      const [purs, sups, low, out] = await Promise.all([
        purchaseService.getPurchases(1, 40),
        supplierService.getSuppliers(''),
        inventoryService.getLowStockAlerts(),
        inventoryService.getOutOfStock(),
      ]);
      setPurchases(Array.isArray(purs) ? purs : []);
      setSuppliers(Array.isArray(sups) ? sups : []);
      setLowStock(Array.isArray(low) ? low : []);
      setOutStock(Array.isArray(out) ? out : []);
    } catch (err) {
      console.warn('BusinessPurchaseWorkflow load error:', err.message);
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

  const totalSpend = useMemo(
    () => purchases.reduce((acc, p) => acc + Number(p.grandTotal ?? p.totalAmount ?? 0), 0),
    [purchases]
  );

  const restockQueue = useMemo(
    () => [...outStock.map((x) => ({ ...x, _out: true })), ...lowStock],
    [lowStock, outStock]
  );

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = activeTab === 'bills' ? purchases : activeTab === 'restock' ? restockQueue : suppliers;
    if (!q) return base;
    return base.filter((it) => {
      const text = [
        it.billNumber,
        it.invoiceNumber,
        it.supplierName,
        it.supplier?.companyName,
        it.companyName,
        it.name,
        it.sku,
        it.mobile,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return text.includes(q);
    });
  }, [activeTab, purchases, restockQueue, search, suppliers]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerEyebrow}>PROCUREMENT & INWARD</Text>
          <Text style={styles.headerTitle}>Purchase Workflow</Text>
        </View>
        <TouchableOpacity style={styles.newBtn} onPress={() => navigation.navigate('CreatePurchaseBill')}>
          <Ionicons name="add" size={18} color="#FFFFFF" />
          <Text style={styles.newBtnText}>Bill</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={COLORS.brand} />
          <Text style={styles.loaderText}>Loading purchase workflow...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brand} />}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.heroCard}>
            <Text style={styles.heroEyebrow}>TOTAL PROCUREMENT SPEND</Text>
            <Text style={styles.heroAmount}>{formatCurrency(totalSpend)}</Text>
            <View style={styles.heroGrid}>
              <View style={styles.heroStat}>
                <Text style={styles.heroStatVal}>{purchases.length}</Text>
                <Text style={styles.heroStatLbl}>Purchase Bills</Text>
              </View>
              <View style={styles.heroDivider} />
              <View style={styles.heroStat}>
                <Text style={styles.heroStatVal}>{restockQueue.length}</Text>
                <Text style={styles.heroStatLbl}>Restock Needed</Text>
              </View>
              <View style={styles.heroDivider} />
              <View style={styles.heroStat}>
                <Text style={styles.heroStatVal}>{suppliers.length}</Text>
                <Text style={styles.heroStatLbl}>Suppliers</Text>
              </View>
            </View>
          </View>

          <View style={styles.segmentWrap}>
            {[
              { key: 'bills', label: `Bills (${purchases.length})` },
              { key: 'restock', label: `Restock (${restockQueue.length})` },
              { key: 'suppliers', label: `Suppliers (${suppliers.length})` },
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

          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={18} color={COLORS.textMuted} />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Search bills, items, or suppliers..."
              placeholderTextColor={COLORS.textMuted}
            />
          </View>

          {filteredList.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="cart-outline" size={36} color={COLORS.textMuted} />
              <Text style={styles.emptyTitle}>Nothing in this queue</Text>
              <Text style={styles.emptySub}>Create a purchase bill or add suppliers to get started.</Text>
            </View>
          ) : activeTab === 'bills' ? (
            filteredList.map((p, idx) => {
              const verified = String(p.status || '').toLowerCase() === 'verified';
              return (
                <TouchableOpacity
                  key={p._id || idx}
                  style={styles.rowCard}
                  activeOpacity={0.85}
                  onPress={() => {
                    if (!verified) {
                      navigation.navigate('BusinessGrnVerify', {
                        purchaseId: p._id,
                        code: p.billNumber || p.invoiceNumber || `PUR-${idx + 1}`,
                        supplierName: p.supplierName || p.supplier?.companyName || 'Supplier',
                        location: p.warehouse?.name || 'Main Warehouse',
                        amount: p.grandTotal ?? p.totalAmount ?? 0,
                        verified,
                        purchase: p,
                      });
                    } else {
                      navigation.navigate('BusinessBillDetail', {
                        billType: 'purchase',
                        billId: p._id || p.id,
                        billData: p,
                      });
                    }
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>
                      {p.billNumber || p.invoiceNumber || `PUR-${idx + 1}`}
                    </Text>
                    <Text style={styles.rowSub}>
                      {p.supplierName || p.supplier?.companyName || 'Supplier'} •{' '}
                      {(p.products || p.items || []).length} item(s) •{' '}
                      {verified ? 'GRN Verified' : 'Awaiting GRN'}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.rowAmt}>
                      {formatCurrency(p.grandTotal ?? p.totalAmount ?? 0)}
                    </Text>
                    <Text
                      style={{
                        fontSize: 10.5,
                        fontWeight: '800',
                        color: verified ? COLORS.brand : COLORS.amber,
                        marginTop: 2,
                      }}
                    >
                      {verified ? 'View Bill >' : 'Verify GRN >'}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })
          ) : activeTab === 'restock' ? (
            filteredList.map((it, idx) => (
              <View key={it._id || idx} style={styles.rowCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{it.name || 'Product'}</Text>
                  <Text style={styles.rowSub}>SKU: {it.sku || '—'}</Text>
                </View>
                <View style={[styles.badge, { backgroundColor: it._out ? COLORS.redSoft : COLORS.amberSoft }]}>
                  <Text style={[styles.badgeText, { color: it._out ? COLORS.red : COLORS.amber }]}>
                    {it._out ? 'Out' : `${Number(it.currentStock ?? it.stock ?? 0)} left`}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.orderBtn}
                  onPress={() => navigation.navigate('CreatePurchaseBill', { prefillProduct: it })}
                >
                  <Text style={styles.orderBtnText}>Order</Text>
                </TouchableOpacity>
              </View>
            ))
          ) : (
            filteredList.map((s, idx) => (
              <TouchableOpacity
                key={s._id || idx}
                style={styles.rowCard}
                onPress={() =>
                  navigation.navigate('BusinessPartyDetail', {
                    partyType: 'supplier',
                    partyId: s._id || s.id,
                    partyData: { ...s, name: s.companyName || s.name, phone: s.mobile || s.phone },
                  })
                }
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{s.companyName || s.name || 'Supplier'}</Text>
                  <Text style={styles.rowSub}>
                    {s.mobile || 'No phone'}{s.gstNumber ? ` • GSTIN: ${s.gstNumber}` : ''}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
              </TouchableOpacity>
            ))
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
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.brand,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  newBtnText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: COLORS.textMuted },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, gap: 12 },
  heroCard: { backgroundColor: COLORS.brandDark, borderRadius: 20, padding: 18 },
  heroEyebrow: { fontSize: 10, fontWeight: '800', color: '#A7F3D0', letterSpacing: 0.8 },
  heroAmount: { fontSize: 28, fontWeight: '900', color: '#FFFFFF', marginTop: 4, marginBottom: 14 },
  heroGrid: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
  },
  heroStat: { flex: 1, alignItems: 'center' },
  heroDivider: { width: 1, height: 24, backgroundColor: 'rgba(255,255,255,0.16)' },
  heroStatVal: { fontSize: 15, fontWeight: '900', color: '#FFFFFF' },
  heroStatLbl: { fontSize: 10.5, color: '#A7F3D0', marginTop: 2 },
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
  rowAmt: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  badge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '800' },
  orderBtn: { backgroundColor: COLORS.brandSoft, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10 },
  orderBtnText: { fontSize: 11.5, fontWeight: '800', color: COLORS.brandDark },
});
