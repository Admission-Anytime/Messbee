import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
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
  businessOsService,
  commerceService,
  reportsService,
  salesService,
  warehouseService,
} from '../../services/api';

const TOKENS = {
  forest: '#0f3d2e',
  ink: '#172a23',
  muted: '#50645a',
  surface: '#f6f8f7',
  line: '#e1e9e4',
  white: '#ffffff',
  mintBtn: '#d9f0cb',
  mintSoft: '#e8f3ee',
  amberBg: '#fef7e6',
  amberText: '#b45309',
  blueBg: '#eef4ff',
  blueText: '#2563eb',
  redBg: '#fef2f2',
  redText: '#dc2626',
};

const formatINR = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

export default function BusinessAnalyticsScreen({ navigation, route }) {
  const selectedBranch = route?.params?.selectedBranch || null;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [compareModal, setCompareModal] = useState(false);
  const [dashboardStats, setDashboardStats] = useState(null);
  const [pulseData, setPulseData] = useState(null);
  const [sales, setSales] = useState([]);
  const [products, setProducts] = useState([]);
  const [warehouses, setWarehouses] = useState([]);

  const loadData = useCallback(async () => {
    try {
      const [dash, sls, prods, whs, pulse] = await Promise.all([
        reportsService.getDashboardStats(),
        salesService.getSales('', 1, 50),
        commerceService.getProducts(),
        warehouseService.getWarehouses(),
        businessOsService.getPulse(selectedBranch?._id || null),
      ]);
      setDashboardStats(dash);
      setPulseData(pulse);
      setSales(Array.isArray(sls) ? sls : []);
      setProducts(Array.isArray(prods) ? prods : []);
      setWarehouses(Array.isArray(whs) ? whs : []);
    } catch (err) {
      console.warn('BusinessAnalytics load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedBranch?._id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [loadData]);

  const totalSales = useMemo(() => {
    if (pulseData?.totalSales !== undefined) return Number(pulseData.totalSales || 0);
    if (dashboardStats?.monthlySales !== undefined) return Number(dashboardStats.monthlySales || 0);
    return sales.reduce((acc, s) => acc + Number(s.grandTotal ?? s.totalAmount ?? 0), 0);
  }, [dashboardStats, pulseData, sales]);

  const lowStockCount = useMemo(() => {
    if (pulseData?.lowStockCount !== undefined) return Number(pulseData.lowStockCount || 0);
    return products.filter((p) => {
      const qty = Number(p.stock ?? p.currentStock ?? 0);
      const min = Number(p.lowStockThreshold ?? p.minimumStock ?? 5);
      return qty > 0 && qty <= min;
    }).length;
  }, [products, pulseData]);

  const pendingCount = useMemo(() => {
    if (pulseData?.pendingActions !== undefined) return Number(pulseData.pendingActions || 0);
    return sales.filter((s) => {
      const st = String(s.paymentStatus || '').toLowerCase();
      return st === 'unpaid' || st === 'pending' || st === 'partial';
    }).length;
  }, [pulseData, sales]);

  const paymentMix = useMemo(() => {
    if (pulseData?.paymentMix) return pulseData.paymentMix;
    let cash = 0;
    let upi = 0;
    let khata = 0;
    sales.forEach((s) => {
      const amt = Number(s.grandTotal ?? s.totalAmount ?? 0);
      const mode = String(s.paymentMode || '').toLowerCase();
      if (mode.includes('upi')) upi += amt;
      else if (mode.includes('cash')) cash += amt;
      else khata += amt;
    });
    return { cash, upi, khata };
  }, [pulseData, sales]);

  const salesByLocation = useMemo(() => {
    if (Array.isArray(pulseData?.salesByLocation) && pulseData.salesByLocation.length > 0) {
      return pulseData.salesByLocation;
    }
    const map = {};
    warehouses.forEach((w) => {
      map[w.name] = 0;
    });
    sales.forEach((s) => {
      const loc = s.warehouse?.name || s.warehouseName || s.warehouseId?.name || warehouses[0]?.name || 'Main Warehouse';
      map[loc] = (map[loc] || 0) + Number(s.grandTotal ?? s.totalAmount ?? 0);
    });
    return Object.entries(map).map(([name, amount]) => ({ name, amount }));
  }, [pulseData, sales, warehouses]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backLink} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={16} color={TOKENS.forest} />
          <Text style={styles.backLinkText}>Back to Home</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Business Analytics</Text>
        <Text style={styles.sub}>
          {selectedBranch ? selectedBranch.name : `All Branches (${warehouses.length})`} · Live workspace
        </Text>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={TOKENS.forest} />
          <Text style={styles.loaderText}>Loading live analytics...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={TOKENS.forest} />}
          showsVerticalScrollIndicator={false}
        >
          {/* 2x2 KPI Grid */}
          <View style={styles.kpiGrid}>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLbl}>Total Sales</Text>
              <Text style={[styles.kpiVal, { color: TOKENS.forest }]}>{formatINR(totalSales)}</Text>
            </View>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLbl}>Active Orders</Text>
              <Text style={[styles.kpiVal, { color: TOKENS.blueText }]}>{sales.length}</Text>
            </View>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLbl}>Low Stock</Text>
              <Text style={[styles.kpiVal, { color: TOKENS.amberText }]}>{lowStockCount}</Text>
            </View>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLbl}>Pending / Action</Text>
              <Text style={[styles.kpiVal, { color: TOKENS.redText }]}>{pendingCount}</Text>
            </View>
          </View>

          {/* Payment mix */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              Payment mix · {selectedBranch ? selectedBranch.name : `All Branches (${warehouses.length})`}
            </Text>
            <View style={styles.mixRow}>
              <Text style={styles.mixLbl}>Cash</Text>
              <Text style={styles.mixVal}>{formatINR(paymentMix.cash)}</Text>
            </View>
            <View style={styles.mixRow}>
              <Text style={styles.mixLbl}>UPI</Text>
              <Text style={styles.mixVal}>{formatINR(paymentMix.upi)}</Text>
            </View>
            <View style={[styles.mixRow, { borderBottomWidth: 0 }]}>
              <Text style={styles.mixLbl}>Khata / B2B</Text>
              <Text style={styles.mixVal}>{formatINR(paymentMix.khata)}</Text>
            </View>
          </View>

          {/* Sales by location */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Sales by location</Text>
            {salesByLocation.length === 0 ? (
              <Text style={styles.emptyText}>No location sales data yet.</Text>
            ) : (
              salesByLocation.map((loc, idx) => (
                <View
                  key={loc.name}
                  style={[styles.mixRow, idx === salesByLocation.length - 1 && { borderBottomWidth: 0 }]}
                >
                  <Text style={styles.mixLbl}>{loc.name}</Text>
                  <Text style={styles.mixVal}>{formatINR(loc.amount)}</Text>
                </View>
              ))
            )}
          </View>

          <TouchableOpacity
            style={styles.aiCompareBtn}
            onPress={() => setCompareModal(true)}
          >
            <Text style={styles.aiCompareText}>Compare Branch Sales ✨</Text>
          </TouchableOpacity>
          <View style={{ height: 32 }} />
        </ScrollView>
      )}

      {/* Compare Branch Sales Modal */}
      <Modal visible={compareModal} transparent animationType="slide" onRequestClose={() => setCompareModal(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: TOKENS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 28 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={{ fontSize: 17, fontWeight: '900', color: TOKENS.ink }}>Branch Sales Comparison</Text>
              <TouchableOpacity onPress={() => setCompareModal(false)}>
                <Ionicons name="close" size={22} color={TOKENS.ink} />
              </TouchableOpacity>
            </View>
            {salesByLocation.length === 0 ? (
              <Text style={styles.emptyText}>No branch sales recorded yet.</Text>
            ) : (
              salesByLocation.map((loc) => {
                const maxAmt = Math.max(1, ...salesByLocation.map((x) => x.amount));
                const pct = Math.max(8, Math.round((loc.amount / maxAmt) * 100));
                return (
                  <View key={loc.name} style={{ marginBottom: 12 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                      <Text style={{ fontSize: 13, fontWeight: '700', color: TOKENS.ink }}>{loc.name}</Text>
                      <Text style={{ fontSize: 13, fontWeight: '800', color: TOKENS.forest }}>{formatINR(loc.amount)}</Text>
                    </View>
                    <View style={{ height: 8, backgroundColor: TOKENS.surface, borderRadius: 999, overflow: 'hidden' }}>
                      <View style={{ width: `${pct}%`, height: '100%', backgroundColor: TOKENS.forest, borderRadius: 999 }} />
                    </View>
                  </View>
                );
              })
            )}
            <TouchableOpacity
              style={[styles.aiCompareBtn, { marginTop: 8 }]}
              onPress={() => {
                setCompareModal(false);
                navigation.navigate('BusinessSalesPipeline');
              }}
            >
              <Text style={styles.aiCompareText}>Open Sales &amp; Receivables</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: TOKENS.surface },
  header: {
    backgroundColor: TOKENS.white,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
  },
  backLink: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 6 },
  backLinkText: { fontSize: 12.5, fontWeight: '700', color: TOKENS.forest },
  title: { fontSize: 21, fontWeight: '900', color: TOKENS.ink },
  sub: { fontSize: 12, color: TOKENS.muted, marginTop: 2 },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: TOKENS.muted },
  scroll: { flex: 1 },
  content: { padding: 16, gap: 14 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '48.4%',
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: TOKENS.line,
  },
  kpiLbl: { fontSize: 12, fontWeight: '700', color: TOKENS.muted },
  kpiVal: { fontSize: 20, fontWeight: '900', marginTop: 4 },
  card: {
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: TOKENS.line,
  },
  cardTitle: { fontSize: 14.5, fontWeight: '800', color: TOKENS.ink, marginBottom: 8 },
  mixRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
  },
  mixLbl: { fontSize: 13.5, fontWeight: '600', color: TOKENS.muted },
  mixVal: { fontSize: 14, fontWeight: '800', color: TOKENS.ink },
  emptyText: { fontSize: 13, color: TOKENS.muted, paddingVertical: 12 },
  aiCompareBtn: {
    backgroundColor: TOKENS.forest,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  aiCompareText: { fontSize: 14, fontWeight: '800', color: TOKENS.mintBtn },
});
