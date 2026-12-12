import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { commerceService, inventoryService } from '../../services/api';
import InventoryMenuModal from './InventoryMenuModal';

const fmtInr = (n) =>
  `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function InventoryReportScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [filter, setFilter] = useState('ALL'); // 'ALL' | 'LOW' | 'OUT'

  const [products, setProducts] = useState([]);
  const [lowStock, setLowStock] = useState([]);
  const [outOfStock, setOutOfStock] = useState([]);

  const loadData = useCallback(async () => {
    try {
      const [prods, low, out] = await Promise.all([
        commerceService.getProducts().catch(() => []),
        inventoryService.getLowStockAlerts().catch(() => []),
        inventoryService.getOutOfStock().catch(() => []),
      ]);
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
    let totalValue = 0;
    let totalUnits = 0;
    products.forEach((p) => {
      const qty = Math.max(0, Number(p.currentStock ?? p.stock ?? 0));
      const cost = Math.max(0, Number(p.costPrice ?? p.sellingPrice ?? p.price ?? 0));
      totalUnits += qty;
      totalValue += qty * cost;
    });
    return { totalValue, totalUnits };
  }, [products]);

  const visibleList = useMemo(() => {
    if (filter === 'LOW') return lowStock;
    if (filter === 'OUT') return outOfStock;
    return products;
  }, [filter, products, lowStock, outOfStock]);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn}>
          <Ionicons name="chevron-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Inventory Report</Text>
          <Text style={styles.headerSub}>Stock valuation & health alerts</Text>
        </View>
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
            <Text style={styles.heroLabel}>TOTAL INVENTORY VALUATION</Text>
            <Text style={styles.heroValue}>{fmtInr(valuation.totalValue)}</Text>
            <Text style={styles.heroSub}>
              Across {products.length} products • {valuation.totalUnits.toLocaleString()} total units
            </Text>
          </View>

          {/* Summary Row */}
          <View style={styles.kpiRow}>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>Low Stock Items</Text>
              <Text style={[styles.kpiVal, { color: '#D97706' }]}>{lowStock.length}</Text>
            </View>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>Out of Stock</Text>
              <Text style={[styles.kpiVal, { color: '#EF4444' }]}>{outOfStock.length}</Text>
            </View>
          </View>

          {/* Filter Pills */}
          <View style={styles.filterRow}>
            {[
              { id: 'ALL', label: `All (${products.length})` },
              { id: 'LOW', label: `Low Stock (${lowStock.length})` },
              { id: 'OUT', label: `Out of Stock (${outOfStock.length})` },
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
          </View>

          <Text style={styles.sectionTitle}>Stock Valuation</Text>
          {visibleList.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="cube-outline" size={32} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No products in this filter</Text>
            </View>
          ) : (
            visibleList.map((p, idx) => {
              const qty = Number(p.currentStock ?? p.stock ?? 0);
              const cost = Number(p.costPrice ?? p.sellingPrice ?? p.price ?? 0);
              const lineVal = qty * cost;
              return (
                <View key={p._id || idx} style={styles.prodRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.prodName}>{p.name || 'Product'}</Text>
                    <Text style={styles.prodMeta}>
                      SKU: {p.sku || '—'} • Qty: {qty} • Unit: {fmtInr(cost)}
                    </Text>
                  </View>
                  <Text style={styles.prodVal}>{fmtInr(lineVal)}</Text>
                </View>
              );
            })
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
    gap: 10,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  headerSub: { fontSize: 11.5, color: '#64748B', marginTop: 1 },
  body: { padding: 16, paddingBottom: 40 },
  heroCard: { backgroundColor: '#00875A', borderRadius: 18, padding: 18, marginBottom: 14 },
  heroLabel: { fontSize: 10.5, fontWeight: '800', color: '#BBF7D0', letterSpacing: 0.7 },
  heroValue: { fontSize: 28, fontWeight: '900', color: '#FFFFFF', marginTop: 4 },
  heroSub: { fontSize: 12, color: '#DCFCE7', marginTop: 4 },
  kpiRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  kpiCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 14,
  },
  kpiLabel: { fontSize: 11.5, color: '#64748B', fontWeight: '600' },
  kpiVal: { fontSize: 22, fontWeight: '800', marginTop: 4 },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  filterPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  filterPillActive: { backgroundColor: '#EDF9F2', borderColor: '#00B67A' },
  filterText: { fontSize: 11.5, fontWeight: '600', color: '#64748B' },
  filterTextActive: { color: '#00875A', fontWeight: '700' },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A', marginBottom: 10 },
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
});
