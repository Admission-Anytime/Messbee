import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  inventoryService,
  purchaseService,
  reportsService,
  salesService,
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
  blue: '#1D4ED8',
  blueSoft: '#DBEAFE',
  red: '#DC2626',
  redSoft: '#FEE2E2',
};

const formatCurrency = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

export default function BusinessPulseAnalyticsScreen({ navigation, route }) {
  const initialTab = route?.params?.initialTab || 'revenue';
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState(initialTab); // 'revenue' | 'purchases' | 'stock' | 'audit'
  const [period, setPeriod] = useState('30d'); // '7d' | '30d' | 'all'

  const [dashboardStats, setDashboardStats] = useState(null);
  const [salesReport, setSalesReport] = useState(null);
  const [purchaseReport, setPurchaseReport] = useState(null);
  const [salesList, setSalesList] = useState([]);
  const [purchaseList, setPurchaseList] = useState([]);
  const [lowStock, setLowStock] = useState([]);
  const [outStock, setOutStock] = useState([]);
  const [logs, setLogs] = useState([]);

  const loadAnalytics = useCallback(async () => {
    try {
      const params = period === 'all' ? {} : { range: period };
      const [dash, sRep, pRep, sales, purchases, low, out, invLogs] = await Promise.all([
        reportsService.getDashboardStats(),
        reportsService.getSalesReport(params),
        reportsService.getPurchaseReport(params),
        salesService.getSales('', 1, 25),
        purchaseService.getPurchases(1, 25),
        inventoryService.getLowStockAlerts(),
        inventoryService.getOutOfStock(),
        inventoryService.getInventoryLogs(1, 25),
      ]);
      setDashboardStats(dash);
      setSalesReport(sRep);
      setPurchaseReport(pRep);
      setSalesList(Array.isArray(sales) ? sales : []);
      setPurchaseList(Array.isArray(purchases) ? purchases : []);
      setLowStock(Array.isArray(low) ? low : []);
      setOutStock(Array.isArray(out) ? out : []);
      setLogs(Array.isArray(invLogs) ? invLogs : []);
    } catch (err) {
      console.warn('BusinessPulseAnalytics load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [period]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadAnalytics();
  }, [loadAnalytics]);

  const totals = useMemo(() => {
    const salesTotal = Number(
      salesReport?.totalRevenue ??
        dashboardStats?.totalSalesAmount ??
        salesList.reduce((acc, s) => acc + Number(s.grandTotal ?? s.totalAmount ?? 0), 0)
    );
    const purchaseTotal = Number(
      purchaseReport?.totalPurchaseAmount ??
        dashboardStats?.totalPurchaseAmount ??
        purchaseList.reduce((acc, p) => acc + Number(p.grandTotal ?? p.totalAmount ?? 0), 0)
    );
    const netMargin = salesTotal - purchaseTotal;
    return { salesTotal, purchaseTotal, netMargin };
  }, [dashboardStats, purchaseList, purchaseReport, salesList, salesReport]);

  const topProducts = useMemo(() => {
    const map = {};
    salesList.forEach((s) => {
      const items = Array.isArray(s.items) ? s.items : Array.isArray(s.products) ? s.products : [];
      items.forEach((it) => {
        const name = it.productName || it.name || it.product?.name || it.productId?.name || 'Product';
        const amt = Number(it.total ?? it.lineTotal ?? Number(it.quantity ?? 1) * Number(it.sellingPrice ?? it.price ?? 0));
        const qty = Number(it.quantity ?? it.qty ?? 1);
        if (!map[name]) map[name] = { name, amt: 0, qty: 0 };
        map[name].amt += amt;
        map[name].qty += qty;
      });
    });
    const list = Object.values(map).sort((a, b) => b.amt - a.amt).slice(0, 6);
    const maxAmt = list[0]?.amt || 1;
    return list.map((x) => ({ ...x, pct: Math.max(8, Math.round((x.amt / maxAmt) * 100)) }));
  }, [salesList]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerEyebrow}>BUSINESS PULSE</Text>
          <Text style={styles.headerTitle} numberOfLines={1}>Deep Financial & Stock Analytics</Text>
        </View>
        <TouchableOpacity
          style={styles.gstBtn}
          onPress={() => navigation.navigate('GstReport')}
        >
          <Text style={styles.gstBtnText}>GST</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={COLORS.brand} />
          <Text style={styles.loaderText}>Crunching live business pulse...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brand} />}
          showsVerticalScrollIndicator={false}
        >
          {/* Period Filter */}
          <View style={styles.periodRow}>
            {[
              { key: '7d', label: 'Last 7 Days' },
              { key: '30d', label: 'Last 30 Days' },
              { key: 'all', label: 'All Time' },
            ].map((p) => (
              <TouchableOpacity
                key={p.key}
                style={[styles.periodChip, period === p.key && styles.periodChipActive]}
                onPress={() => setPeriod(p.key)}
              >
                <Text style={[styles.periodText, period === p.key && styles.periodTextActive]}>
                  {p.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Hero Financial Summary */}
          <View style={styles.heroCard}>
            <Text style={styles.heroEyebrow}>NET OPERATING SPREAD</Text>
            <Text style={styles.heroAmount}>{formatCurrency(totals.netMargin)}</Text>
            <View style={styles.heroGrid}>
              <View style={styles.heroStat}>
                <Text style={styles.heroStatLbl}>Sales Revenue</Text>
                <Text style={styles.heroStatVal}>{formatCurrency(totals.salesTotal)}</Text>
              </View>
              <View style={styles.heroDivider} />
              <View style={styles.heroStat}>
                <Text style={styles.heroStatLbl}>Purchase Spend</Text>
                <Text style={styles.heroStatVal}>{formatCurrency(totals.purchaseTotal)}</Text>
              </View>
            </View>
          </View>

          {/* Sub-Tabs */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {[
              { key: 'revenue', label: 'Revenue & Top SKUs' },
              { key: 'purchases', label: 'Purchase Spend' },
              { key: 'stock', label: `Stock Alerts (${lowStock.length + outStock.length})` },
              { key: 'audit', label: `Movement (${logs.length})` },
            ].map((t) => (
              <TouchableOpacity
                key={t.key}
                style={[styles.tabPill, activeTab === t.key && styles.tabPillActive]}
                onPress={() => setActiveTab(t.key)}
              >
                <Text style={[styles.tabPillText, activeTab === t.key && styles.tabPillTextActive]}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {activeTab === 'revenue' && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Top Selling Products</Text>
              {topProducts.length === 0 ? (
                <Text style={styles.emptyText}>No sales data available for this period.</Text>
              ) : (
                topProducts.map((tp) => (
                  <View key={tp.name} style={styles.barItem}>
                    <View style={styles.barTop}>
                      <Text style={styles.barName} numberOfLines={1}>{tp.name}</Text>
                      <Text style={styles.barVal}>
                        {formatCurrency(tp.amt)} ({tp.qty} qty)
                      </Text>
                    </View>
                    <View style={styles.barTrack}>
                      <View style={[styles.barFill, { width: `${tp.pct}%` }]} />
                    </View>
                  </View>
                ))
              )}
            </View>
          )}

          {activeTab === 'purchases' && (
            <View style={styles.card}>
              <View style={styles.cardHeaderRow}>
                <Text style={styles.cardTitle}>Recent Purchase Bills</Text>
                <TouchableOpacity onPress={() => navigation.navigate('CreatePurchaseBill')}>
                  <Text style={styles.linkAction}>+ Record Bill</Text>
                </TouchableOpacity>
              </View>
              {purchaseList.length === 0 ? (
                <Text style={styles.emptyText}>No purchase bills recorded yet.</Text>
              ) : (
                purchaseList.slice(0, 12).map((p, idx) => (
                  <TouchableOpacity
                    key={p._id || idx}
                    style={[styles.listRow, idx === Math.min(purchaseList.length, 12) - 1 && { borderBottomWidth: 0 }]}
                    onPress={() =>
                      navigation.navigate('BusinessBillDetail', {
                        billType: 'purchase',
                        billId: p._id || p.id,
                        billData: p,
                      })
                    }
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{p.billNumber || `PUR-${idx + 1}`}</Text>
                      <Text style={styles.rowSub}>{p.supplier?.companyName || p.supplier?.contactPerson || p.supplierName || p.supplierId?.name || 'Supplier'}</Text>
                    </View>
                    <Text style={styles.rowAmt}>{formatCurrency(p.grandTotal ?? p.totalAmount ?? 0)}</Text>
                  </TouchableOpacity>
                ))
              )}
            </View>
          )}

          {activeTab === 'stock' && (
            <View style={styles.card}>
              <View style={styles.cardHeaderRow}>
                <Text style={styles.cardTitle}>Low & Out-of-Stock Alerts</Text>
                <TouchableOpacity onPress={() => navigation.navigate('BusinessStockAudit')}>
                  <Text style={styles.linkAction}>Open Stock Audit</Text>
                </TouchableOpacity>
              </View>
              {lowStock.length === 0 && outStock.length === 0 ? (
                <Text style={styles.emptyText}>All inventory levels are healthy.</Text>
              ) : (
                [...outStock.map((x) => ({ ...x, _out: true })), ...lowStock].slice(0, 15).map((item, idx) => (
                  <TouchableOpacity
                    key={item._id || idx}
                    style={styles.listRow}
                    onPress={() => navigation.navigate('ProductDetails', { productId: item._id || item.id, product: item })}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{item.name || 'Product'}</Text>
                      <Text style={styles.rowSub}>SKU: {item.sku || '—'}</Text>
                    </View>
                    <View
                      style={[
                        styles.alertBadge,
                        { backgroundColor: item._out ? COLORS.redSoft : COLORS.amberSoft },
                      ]}
                    >
                      <Text
                        style={[
                          styles.alertBadgeText,
                          { color: item._out ? COLORS.red : COLORS.amber },
                        ]}
                      >
                        {item._out ? 'Out of Stock' : `${Number(item.currentStock ?? item.stock ?? 0)} left`}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))
              )}
            </View>
          )}

          {activeTab === 'audit' && (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Recent Stock Movements</Text>
              {logs.length === 0 ? (
                <Text style={styles.emptyText}>No stock movement logs yet.</Text>
              ) : (
                logs.slice(0, 15).map((log, idx) => {
                  const delta = Number(log.quantity ?? log.quantityChange ?? log.change ?? 0);
                  return (
                    <View key={log._id || idx} style={styles.listRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>
                          {log.product?.name || log.productId?.name || log.productName || 'Inventory Item'}
                        </Text>
                        <Text style={styles.rowSub}>{log.notes || log.type || 'Adjustment'}</Text>
                      </View>
                      <Text style={[styles.rowAmt, { color: delta >= 0 ? COLORS.brand : COLORS.red }]}>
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
  headerTitle: { fontSize: 16.5, fontWeight: '800', color: COLORS.text },
  gstBtn: {
    backgroundColor: COLORS.brandSoft,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  gstBtnText: { fontSize: 12, fontWeight: '800', color: COLORS.brandDark },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: COLORS.textMuted },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, gap: 14 },
  periodRow: { flexDirection: 'row', gap: 8 },
  periodChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  periodChipActive: { backgroundColor: COLORS.brandSoft, borderColor: COLORS.brand },
  periodText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  periodTextActive: { color: COLORS.brandDark },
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
  heroStatLbl: { fontSize: 11, color: '#A7F3D0' },
  heroStatVal: { fontSize: 15, fontWeight: '800', color: '#FFFFFF', marginTop: 2 },
  tabPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
  },
  tabPillActive: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  tabPillText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  tabPillTextActive: { color: '#FFFFFF' },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  cardTitle: { fontSize: 14.5, fontWeight: '800', color: COLORS.text, marginBottom: 8 },
  linkAction: { fontSize: 12, fontWeight: '800', color: COLORS.brand },
  emptyText: { fontSize: 13, color: COLORS.textMuted, textAlign: 'center', paddingVertical: 18 },
  barItem: { marginBottom: 12 },
  barTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  barName: { fontSize: 13, fontWeight: '700', color: COLORS.text, flex: 1, marginRight: 8 },
  barVal: { fontSize: 12, fontWeight: '700', color: COLORS.brand },
  barTrack: { height: 8, borderRadius: 999, backgroundColor: COLORS.surfaceMuted, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: COLORS.brand, borderRadius: 999 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 10,
  },
  rowTitle: { fontSize: 13.5, fontWeight: '700', color: COLORS.text },
  rowSub: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
  rowAmt: { fontSize: 13.5, fontWeight: '800', color: COLORS.text },
  alertBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  alertBadgeText: { fontSize: 11, fontWeight: '800' },
});
