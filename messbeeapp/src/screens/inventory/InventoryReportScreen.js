import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  Platform,
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { commerceService, inventoryService, reportsService } from '../../services/api';
import InventoryMenuModal from './InventoryMenuModal';

const fmtInr = (num) => {
  const n = Number(num || 0);
  if (Number.isNaN(n)) return '₹0';
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

export default function InventoryReportScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [filter, setFilter] = useState('ALL'); // 'ALL' | 'LOW' | 'OUT' | 'WAREHOUSES' | 'EXPIRY'
  const [search, setSearch] = useState('');

  const [report, setReport] = useState(null);
  const [products, setProducts] = useState([]);
  const [lowStock, setLowStock] = useState([]);
  const [outOfStock, setOutOfStock] = useState([]);

  const loadData = useCallback(async () => {
    try {
      const [invRep, prods, low, out] = await Promise.all([
        reportsService.getInventoryReport(),
        commerceService.getProducts(),
        inventoryService.getLowStockAlerts(),
        inventoryService.getOutOfStock(),
      ]);
      setReport(invRep || null);
      setProducts(Array.isArray(prods) ? prods : []);
      setLowStock(Array.isArray(low) ? low : []);
      setOutOfStock(Array.isArray(out) ? out : []);
    } catch (err) {
      console.warn('InventoryReport load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const valuation = useMemo(() => {
    if (report?.summary) {
      return {
        purchaseValuation: Number(report.summary.purchaseValuation || 0),
        sellingValuation: Number(report.summary.sellingValuation || 0),
        totalUnits: Number(report.summary.totalUnits || 0),
        totalProducts: Number(report.summary.totalProducts || products.length),
        lowStockCount: Number(report.summary.lowStockCount ?? lowStock.length),
        outOfStockCount: Number(report.summary.outOfStockCount ?? outOfStock.length),
        warehouseCount: Number(report.summary.warehouseCount || 0),
      };
    }
    let purchaseValuation = 0;
    let sellingValuation = 0;
    let totalUnits = 0;
    products.forEach((p) => {
      const qty = Math.max(0, Number(p.currentStock ?? p.stock ?? 0));
      const cost = Math.max(0, Number(p.purchasePrice ?? p.costPrice ?? 0));
      const sell = Math.max(0, Number(p.sellingPrice ?? p.price ?? 0));
      totalUnits += qty;
      purchaseValuation += qty * cost;
      sellingValuation += qty * sell;
    });
    return {
      purchaseValuation,
      sellingValuation,
      totalUnits,
      totalProducts: products.length,
      lowStockCount: lowStock.length,
      outOfStockCount: outOfStock.length,
      warehouseCount: 0,
    };
  }, [lowStock.length, outOfStock.length, products, report]);

  const itemsSource = useMemo(() => {
    const base = Array.isArray(report?.inventoryItems) && report.inventoryItems.length > 0
      ? report.inventoryItems
      : products;
    const q = search.trim().toLowerCase();
    const list =
      filter === 'LOW'
        ? base.filter((p) => p.status === 'low' || (Number(p.currentStock ?? 0) > 0 && Number(p.currentStock ?? 0) <= Number(p.minimumStock ?? 5)))
        : filter === 'OUT'
        ? base.filter((p) => p.status === 'out' || Number(p.currentStock ?? p.stock ?? 0) <= 0)
        : base;
    if (!q) return list;
    return list.filter(
      (p) =>
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.sku || '').toLowerCase().includes(q) ||
        String(p.category || '').toLowerCase().includes(q)
    );
  }, [filter, products, report, search]);

  const warehouseSummary = Array.isArray(report?.warehouseSummary) ? report.warehouseSummary : [];
  const batchSummary = report?.batchSummary || { expired: [], expiring30: [], expiring60: [], expiring90: [], healthy: [] };

  const handleShareReport = async () => {
    const msg = [
      'MESSBEE INVENTORY VALUATION REPORT',
      `SKUs: ${valuation.totalProducts} | Total Units: ${valuation.totalUnits}`,
      `Cost Valuation (Purchase): ${fmtInr(valuation.purchaseValuation)}`,
      `Retail Valuation (Selling): ${fmtInr(valuation.sellingValuation)}`,
      `Low Stock: ${valuation.lowStockCount} | Out of Stock: ${valuation.outOfStockCount}`,
      `Expired Batches: ${(batchSummary.expired || []).length} | Expiring <=30d: ${(batchSummary.expiring30 || []).length}`,
    ].join('\n');
    try {
      await Share.share({ message: msg });
    } catch (_) {}
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn}>
          <Ionicons name="chevron-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Inventory Valuation Report</Text>
          <Text style={styles.headerSub}>Cost vs selling value, branches &amp; expiry</Text>
        </View>
        <TouchableOpacity onPress={handleShareReport} style={styles.iconBtn}>
          <Ionicons name="share-outline" size={20} color="#00875A" />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setMenuVisible(true)} style={styles.iconBtn}>
          <Ionicons name="menu-outline" size={22} color="#0F172A" />
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#00B67A" style={{ marginTop: 60 }} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.body}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadData();
              }}
              colors={['#00B67A']}
            />
          }
        >
          {/* Valuation Hero Card */}
          <View style={styles.heroCard}>
            <Text style={styles.heroLabel}>RETAIL STOCK VALUATION (SELLING)</Text>
            <Text style={styles.heroValue}>{fmtInr(valuation.sellingValuation)}</Text>
            <Text style={styles.heroSub}>
              Cost Value: {fmtInr(valuation.purchaseValuation)} • {valuation.totalProducts} SKUs •{' '}
              {valuation.totalUnits.toLocaleString()} units
            </Text>
          </View>

          {/* Summary Row */}
          <View style={styles.kpiRow}>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>Low Stock</Text>
              <Text style={[styles.kpiVal, { color: '#D97706' }]}>{valuation.lowStockCount}</Text>
            </View>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>Out of Stock</Text>
              <Text style={[styles.kpiVal, { color: '#EF4444' }]}>{valuation.outOfStockCount}</Text>
            </View>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>Branches</Text>
              <Text style={[styles.kpiVal, { color: '#00875A' }]}>{valuation.warehouseCount}</Text>
            </View>
          </View>

          {/* Filter Pills */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
            {[
              { id: 'ALL', label: `All SKUs (${valuation.totalProducts})` },
              { id: 'LOW', label: `Low (${valuation.lowStockCount})` },
              { id: 'OUT', label: `Out (${valuation.outOfStockCount})` },
              { id: 'WAREHOUSES', label: `Branches (${warehouseSummary.length})` },
              { id: 'EXPIRY', label: 'Batch Expiry' },
            ].map((f) => (
              <TouchableOpacity
                key={f.id}
                style={[styles.filterPill, filter === f.id && styles.filterPillActive]}
                onPress={() => setFilter(f.id)}
              >
                <Text style={[styles.filterText, filter === f.id && styles.filterTextActive]}>
                  {f.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {filter === 'WAREHOUSES' ? (
            <>
              <Text style={styles.sectionTitle}>Warehouse Stock Summary</Text>
              {warehouseSummary.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyTitle}>No warehouse stock data</Text>
                </View>
              ) : (
                warehouseSummary.map((wh) => (
                  <TouchableOpacity
                    key={wh._id}
                    style={styles.prodRow}
                    onPress={() =>
                      navigation.navigate('BusinessBranchDetail', { warehouseId: wh._id, warehouseData: wh })
                    }
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.prodName}>
                        {wh.name} {wh.isPrimary ? '(Primary)' : ''}
                      </Text>
                      <Text style={styles.prodMeta}>
                        Code: {wh.code} • Type: {wh.type || 'main'} • {wh.productCount} active SKUs
                      </Text>
                    </View>
                    <Text style={styles.prodVal}>{Number(wh.totalUnits || 0)} units</Text>
                  </TouchableOpacity>
                ))
              )}
            </>
          ) : filter === 'EXPIRY' ? (
            <>
              <View style={styles.sectionHeadRow}>
                <Text style={styles.sectionTitle}>Batch Expiry Breakdown</Text>
                <TouchableOpacity onPress={() => navigation.navigate('BatchManagement')}>
                  <Text style={styles.linkText}>Manage Batches →</Text>
                </TouchableOpacity>
              </View>
              {[
                { label: 'Expired', list: batchSummary.expired || [], color: '#DC2626' },
                { label: 'Expiring within 30 Days', list: batchSummary.expiring30 || [], color: '#D97706' },
                { label: 'Expiring within 60 Days', list: batchSummary.expiring60 || [], color: '#0284C7' },
                { label: 'Expiring within 90 Days', list: batchSummary.expiring90 || [], color: '#00875A' },
              ].map((grp) => (
                <View key={grp.label} style={styles.expiryGroupCard}>
                  <View style={styles.expiryGroupHeader}>
                    <Text style={[styles.expiryGroupTitle, { color: grp.color }]}>{grp.label}</Text>
                    <Text style={styles.expiryGroupCount}>{grp.list.length} batch(es)</Text>
                  </View>
                  {grp.list.slice(0, 6).map((b) => (
                    <Text key={b._id} style={styles.expiryItemText}>
                      • {b.batchNumber} — {b.productName || 'SKU'} ({b.quantity} units)
                    </Text>
                  ))}
                </View>
              ))}
            </>
          ) : (
            <>
              <View style={styles.searchBox}>
                <Ionicons name="search-outline" size={16} color="#94A3B8" />
                <TextInput
                  style={styles.searchInput}
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Search SKU, product name, or category..."
                  placeholderTextColor="#94A3B8"
                />
              </View>

              <Text style={styles.sectionTitle}>Stock Valuation</Text>
              {itemsSource.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Ionicons name="cube-outline" size={32} color="#94A3B8" />
                  <Text style={styles.emptyTitle}>No products match this filter</Text>
                </View>
              ) : (
                itemsSource.map((p, idx) => {
                  const qty = Number(p.currentStock ?? p.stock ?? 0);
                  const cost = Number(p.purchasePrice ?? p.costPrice ?? 0);
                  const sell = Number(p.sellingPrice ?? p.price ?? 0);
                  const lineSellVal = Number(p.sellingValue ?? qty * sell);
                  return (
                    <View key={p._id || idx} style={styles.prodRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.prodName}>{p.name || 'Product'}</Text>
                        <Text style={styles.prodMeta}>
                          SKU: {p.sku || '—'} • Qty: {qty} • Cost: {fmtInr(cost)} • Sell: {fmtInr(sell)}
                        </Text>
                      </View>
                      <Text style={styles.prodVal}>{fmtInr(lineSellVal)}</Text>
                    </View>
                  );
                })
              )}
            </>
          )}
        </ScrollView>
      )}

      <InventoryMenuModal
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        navigation={navigation}
        activeRoute="InventoryReport"
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC', paddingTop: Platform.OS === 'android' ? 4 : 0 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 8,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 16.5, fontWeight: '800', color: '#0F172A' },
  headerSub: { fontSize: 11.5, color: '#64748B', marginTop: 1 },
  body: { padding: 16, paddingBottom: 40 },
  heroCard: { backgroundColor: '#00875A', borderRadius: 18, padding: 18, marginBottom: 14 },
  heroLabel: { fontSize: 10.5, fontWeight: '800', color: '#BBF7D0', letterSpacing: 0.7 },
  heroValue: { fontSize: 27, fontWeight: '900', color: '#FFFFFF', marginTop: 4 },
  heroSub: { fontSize: 12, color: '#DCFCE7', marginTop: 4 },
  kpiRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  kpiCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 12,
  },
  kpiLabel: { fontSize: 11, color: '#64748B', fontWeight: '600' },
  kpiVal: { fontSize: 20, fontWeight: '800', marginTop: 4 },
  filterRow: { gap: 8, marginBottom: 14 },
  filterPill: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterPillActive: { backgroundColor: '#EDF9F2', borderColor: '#00B67A' },
  filterText: { fontSize: 11.5, fontWeight: '600', color: '#64748B' },
  filterTextActive: { color: '#00875A', fontWeight: '700' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    marginBottom: 12,
  },
  searchInput: { flex: 1, marginLeft: 8, fontSize: 13, color: '#0F172A' },
  sectionHeadRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A', marginBottom: 10 },
  linkText: { fontSize: 12.5, fontWeight: '700', color: '#00875A' },
  emptyBox: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 26,
    alignItems: 'center',
  },
  emptyTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A', marginTop: 8 },
  prodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 13,
    marginBottom: 8,
    gap: 10,
  },
  prodName: { fontSize: 13.5, fontWeight: '700', color: '#0F172A' },
  prodMeta: { fontSize: 11.5, color: '#64748B', marginTop: 2 },
  prodVal: { fontSize: 13.5, fontWeight: '800', color: '#00875A' },
  expiryGroupCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    marginBottom: 10,
  },
  expiryGroupHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  expiryGroupTitle: { fontSize: 13, fontWeight: '800' },
  expiryGroupCount: { fontSize: 12, fontWeight: '700', color: '#64748B' },
  expiryItemText: { fontSize: 12, color: '#475569', marginTop: 3 },
});
