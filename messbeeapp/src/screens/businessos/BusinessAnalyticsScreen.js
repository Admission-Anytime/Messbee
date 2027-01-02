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
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import {
  businessOsService,
  commerceService,
  purchaseService,
  reportsService,
  salesService,
  warehouseService,
} from '../../services/api';

const TOKENS = {
  forest: '#0F3D2E',
  brand: '#135D3E',
  ink: '#0F172A',
  muted: '#64748B',
  surface: '#F4F7F5',
  line: '#DCE6E0',
  white: '#FFFFFF',
  mintBtn: '#D9F0CB',
  mintSoft: '#E6F4ED',
  amberBg: '#FEF3C7',
  amberText: '#B45309',
  blueBg: '#EFF6FF',
  blueText: '#1D4ED8',
  redBg: '#FEE2E2',
  redText: '#DC2626',
};

const formatINR = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

export default function BusinessAnalyticsScreen({ navigation, route }) {
  const selectedBranch = route?.params?.selectedBranch || null;
  const aiPreset = route?.params?.aiPreset || '';

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [period, setPeriod] = useState('all'); // 'today' | '7d' | '30d' | 'all'
  const [dashboardStats, setDashboardStats] = useState(null);
  const [pulseData, setPulseData] = useState(null);
  const [sales, setSales] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [products, setProducts] = useState([]);
  const [warehouses, setWarehouses] = useState([]);

  // Inline MessBee AI Partner Q&A
  const [aiPrompt, setAiPrompt] = useState(aiPreset || 'Compare Branch Sales');
  const [aiReply, setAiReply] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [dash, sls, purs, prods, whs, pulse] = await Promise.all([
        reportsService.getDashboardStats(),
        salesService.getSales('', 1, 100),
        purchaseService.getPurchases(1, 80),
        commerceService.getProducts(),
        warehouseService.getWarehouses(),
        businessOsService.getPulse(selectedBranch?._id || null),
      ]);
      setDashboardStats(dash);
      setPulseData(pulse);
      setSales(Array.isArray(sls) ? sls : []);
      setPurchases(Array.isArray(purs) ? purs : []);
      setProducts(Array.isArray(prods) ? prods : []);
      setWarehouses(Array.isArray(whs) ? whs : []);
    } catch (err) {
      console.warn('BusinessAnalytics load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedBranch?._id]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  useEffect(() => {
    if (aiPreset) {
      setAiPrompt(aiPreset);
      setAiLoading(true);
      businessOsService
        .askAiPartner(aiPreset, selectedBranch?._id || null)
        .then((res) => setAiReply(res))
        .catch(() => {})
        .finally(() => setAiLoading(false));
    }
  }, [aiPreset, selectedBranch?._id]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [loadData]);

  const isWithinPeriod = useCallback(
    (dateVal) => {
      if (period === 'all') return true;
      const d = new Date(dateVal || Date.now());
      if (Number.isNaN(d.getTime())) return true;
      const now = new Date();
      const diffDays = (now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24);
      if (period === 'today') {
        return d.toDateString() === now.toDateString();
      }
      if (period === '7d') return diffDays <= 7;
      if (period === '30d') return diffDays <= 30;
      return true;
    },
    [period]
  );

  const periodSales = useMemo(
    () =>
      sales.filter((s) => {
        if (selectedBranch?._id) {
          const wh = String(s.warehouse?._id || s.warehouse || '');
          if (wh !== String(selectedBranch._id)) return false;
        }
        return isWithinPeriod(s.salesDate || s.createdAt);
      }),
    [isWithinPeriod, sales, selectedBranch?._id]
  );

  const periodPurchases = useMemo(
    () =>
      purchases.filter((p) => {
        if (selectedBranch?._id) {
          const wh = String(p.warehouse?._id || p.warehouse || '');
          if (wh !== String(selectedBranch._id)) return false;
        }
        return isWithinPeriod(p.purchaseDate || p.createdAt);
      }),
    [isWithinPeriod, purchases, selectedBranch?._id]
  );

  const totalSales = useMemo(() => {
    if (period === 'all' && pulseData?.totalSales !== undefined && !selectedBranch) {
      return Number(pulseData.totalSales || 0);
    }
    return periodSales.reduce((acc, s) => acc + Number(s.grandTotal ?? s.totalAmount ?? 0), 0);
  }, [period, periodSales, pulseData, selectedBranch]);

  const totalPurchases = useMemo(
    () => periodPurchases.reduce((acc, p) => acc + Number(p.grandTotal ?? p.totalAmount ?? 0), 0),
    [periodPurchases]
  );

  const lowStockCount = useMemo(() => {
    if (pulseData?.lowStockCount !== undefined) return Number(pulseData.lowStockCount || 0);
    return products.filter((p) => {
      const qty = Number(p.stock ?? p.currentStock ?? 0);
      const min = Number(p.lowStockThreshold ?? p.minimumStock ?? 5);
      return qty > 0 && qty <= min;
    }).length;
  }, [products, pulseData]);

  const pendingCount = useMemo(() => {
    return periodSales.filter((s) => {
      const grand = Number(s.grandTotal ?? s.totalAmount ?? 0);
      const paid = Number(
        s.paidAmount ?? (String(s.paymentStatus || '').toLowerCase() === 'paid' ? grand : 0)
      );
      return grand - paid > 0;
    }).length;
  }, [periodSales]);

  const paymentMix = useMemo(() => {
    let cash = 0;
    let upi = 0;
    let khataDue = 0;
    periodSales.forEach((s) => {
      const grand = Number(s.grandTotal ?? s.totalAmount ?? 0);
      const paid = Number(
        s.paidAmount ?? (String(s.paymentStatus || '').toLowerCase() === 'paid' ? grand : 0)
      );
      const mode = String(s.paymentMode || '').toLowerCase();
      if (paid > 0) {
        if (mode.includes('upi')) upi += paid;
        else if (mode.includes('cash')) cash += paid;
      }
      khataDue += Math.max(0, grand - paid);
    });
    return { cash, upi, khataDue };
  }, [periodSales]);

  const topProducts = useMemo(() => {
    const map = {};
    periodSales.forEach((s) => {
      (s.products || []).forEach((it) => {
        const name = it.product?.name || it.productName || it.name || 'SKU';
        const qty = Number(it.quantity ?? 1);
        const rev = Number(it.total ?? 0);
        if (!map[name]) map[name] = { name, qty: 0, rev: 0 };
        map[name].qty += qty;
        map[name].rev += rev;
      });
    });
    return Object.values(map)
      .sort((a, b) => b.rev - a.rev)
      .slice(0, 6);
  }, [periodSales]);

  const salesByLocation = useMemo(() => {
    const map = {};
    warehouses.forEach((w) => {
      map[w.name] = { id: w._id, raw: w, name: w.name, amount: 0, orders: 0 };
    });
    sales.filter((s) => isWithinPeriod(s.salesDate || s.createdAt)).forEach((s) => {
      const whId = s.warehouse?._id || s.warehouse || '';
      const matchedWh = warehouses.find((w) => String(w._id) === String(whId));
      const loc = matchedWh?.name || s.warehouseName || warehouses[0]?.name || 'Main Warehouse';
      if (!map[loc]) map[loc] = { id: whId, raw: matchedWh, name: loc, amount: 0, orders: 0 };
      map[loc].amount += Number(s.grandTotal ?? s.totalAmount ?? 0);
      map[loc].orders += 1;
    });
    return Object.values(map).sort((a, b) => b.amount - a.amount);
  }, [isWithinPeriod, sales, warehouses]);

  const maxBranchAmt = useMemo(
    () => Math.max(1, ...salesByLocation.map((x) => x.amount)),
    [salesByLocation]
  );

  const askAi = async (q) => {
    const prompt = String(q || aiPrompt).trim();
    if (!prompt) return;
    setAiPrompt(prompt);
    setAiLoading(true);
    try {
      const res = await businessOsService.askAiPartner(prompt, selectedBranch?._id || null);
      setAiReply(res);
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backLink} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={16} color={TOKENS.forest} />
          <Text style={styles.backLinkText}>Back to Business OS</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Business Analytics</Text>
        <Text style={styles.sub}>
          {selectedBranch ? selectedBranch.name : `All Branches (${warehouses.length})`} · Live telemetry
        </Text>

        <View style={styles.periodRow}>
          {[
            { key: 'today', label: 'Today' },
            { key: '7d', label: '7 Days' },
            { key: '30d', label: '30 Days' },
            { key: 'all', label: 'All Time' },
          ].map((p) => (
            <TouchableOpacity
              key={p.key}
              style={[styles.periodPill, period === p.key && styles.periodPillActive]}
              onPress={() => setPeriod(p.key)}
            >
              <Text style={[styles.periodTxt, period === p.key && styles.periodTxtActive]}>
                {p.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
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
              <Text style={styles.kpiLbl}>Sales Revenue</Text>
              <Text style={[styles.kpiVal, { color: TOKENS.forest }]}>{formatINR(totalSales)}</Text>
              <Text style={styles.kpiSub}>{periodSales.length} invoices</Text>
            </View>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLbl}>Purchase Spend</Text>
              <Text style={[styles.kpiVal, { color: TOKENS.blueText }]}>{formatINR(totalPurchases)}</Text>
              <Text style={styles.kpiSub}>{periodPurchases.length} bills</Text>
            </View>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLbl}>Low Stock Alerts</Text>
              <Text style={[styles.kpiVal, { color: TOKENS.amberText }]}>{lowStockCount}</Text>
              <Text style={styles.kpiSub}>{products.length} total SKUs</Text>
            </View>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLbl}>Due Invoices</Text>
              <Text style={[styles.kpiVal, { color: TOKENS.redText }]}>{pendingCount}</Text>
              <Text style={styles.kpiSub}>{formatINR(paymentMix.khataDue)} due</Text>
            </View>
          </View>

          {/* Payment mix */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Payment &amp; Receivables Mix</Text>
            <View style={styles.mixRow}>
              <Text style={styles.mixLbl}>Cash Received</Text>
              <Text style={styles.mixVal}>{formatINR(paymentMix.cash)}</Text>
            </View>
            <View style={styles.mixRow}>
              <Text style={styles.mixLbl}>UPI / Digital Received</Text>
              <Text style={styles.mixVal}>{formatINR(paymentMix.upi)}</Text>
            </View>
            <View style={[styles.mixRow, { borderBottomWidth: 0 }]}>
              <Text style={[styles.mixLbl, { color: TOKENS.amberText }]}>Pending Khata / COD Due</Text>
              <Text style={[styles.mixVal, { color: TOKENS.amberText }]}>{formatINR(paymentMix.khataDue)}</Text>
            </View>
          </View>

          {/* Inline Branch Sales Comparison Bars (Zero Modal!) */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Branch Sales Comparison</Text>
            {salesByLocation.length === 0 ? (
              <Text style={styles.emptyText}>No location sales data yet.</Text>
            ) : (
              salesByLocation.map((loc) => {
                const pct = Math.max(8, Math.round((loc.amount / maxBranchAmt) * 100));
                return (
                  <TouchableOpacity
                    key={loc.name}
                    style={{ marginTop: 8 }}
                    activeOpacity={0.8}
                    onPress={() => {
                      if (loc.id && loc.raw) {
                        navigation.navigate('BusinessBranchDetail', {
                          warehouseId: loc.id,
                          warehouseData: loc.raw,
                        });
                      }
                    }}
                  >
                    <View style={styles.barLabelRow}>
                      <Text style={styles.mixLbl}>
                        {loc.name} ({loc.orders})
                      </Text>
                      <Text style={styles.mixVal}>{formatINR(loc.amount)}</Text>
                    </View>
                    <View style={styles.barTrack}>
                      <View style={[styles.barFill, { width: `${pct}%` }]} />
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </View>

          {/* Top Products */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Top Selling Products</Text>
            {topProducts.length === 0 ? (
              <Text style={styles.emptyText}>No SKU sales in selected period.</Text>
            ) : (
              topProducts.map((tp, idx) => (
                <View
                  key={tp.name}
                  style={[styles.mixRow, idx === topProducts.length - 1 && { borderBottomWidth: 0 }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.mixLbl} numberOfLines={1}>
                      {idx + 1}. {tp.name}
                    </Text>
                    <Text style={styles.kpiSub}>{tp.qty} units sold</Text>
                  </View>
                  <Text style={styles.mixVal}>{formatINR(tp.rev)}</Text>
                </View>
              ))
            )}
          </View>

          {/* Inline MessBee AI Partner Console (No Modal!) */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>MessBee AI Business Partner</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 4 }}>
              {['Compare Branch Sales', 'Low Stock Summary', 'Khata Receivables'].map((q) => (
                <TouchableOpacity key={q} style={styles.aiChip} onPress={() => askAi(q)}>
                  <Text style={styles.aiChipTxt}>{q}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                style={styles.aiInput}
                value={aiPrompt}
                onChangeText={setAiPrompt}
                placeholder="Ask about sales, low stock, or receivables..."
              />
              <TouchableOpacity style={styles.aiAskBtn} onPress={() => askAi(aiPrompt)} disabled={aiLoading}>
                {aiLoading ? (
                  <ActivityIndicator size="small" color={TOKENS.white} />
                ) : (
                  <Text style={styles.aiAskTxt}>Ask</Text>
                )}
              </TouchableOpacity>
            </View>
            {!!aiReply && (
              <View style={styles.aiReplyBox}>
                <Text style={styles.aiReplyTitle}>{aiReply.headline || 'Live Workspace Insight'}</Text>
                <Text style={styles.aiReplyBody}>{aiReply.answer}</Text>
              </View>
            )}
          </View>

          <View style={{ height: 32 }} />
        </ScrollView>
      )}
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
  periodRow: { flexDirection: 'row', gap: 7, marginTop: 10 },
  periodPill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    alignItems: 'center',
  },
  periodPillActive: { backgroundColor: TOKENS.forest, borderColor: TOKENS.forest },
  periodTxt: { fontSize: 11.5, fontWeight: '700', color: TOKENS.ink },
  periodTxtActive: { color: TOKENS.white },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: TOKENS.muted },
  scroll: { flex: 1 },
  content: { padding: 14, gap: 12 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '48.4%',
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: TOKENS.line,
  },
  kpiLbl: { fontSize: 12, color: TOKENS.muted, fontWeight: '700' },
  kpiVal: { fontSize: 20, fontWeight: '900', marginTop: 4 },
  kpiSub: { fontSize: 11, color: TOKENS.muted, marginTop: 2 },
  card: {
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: TOKENS.line,
    gap: 6,
  },
  cardTitle: { fontSize: 14.5, fontWeight: '800', color: TOKENS.ink, marginBottom: 4 },
  mixRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
  },
  mixLbl: { fontSize: 13, fontWeight: '700', color: TOKENS.ink },
  mixVal: { fontSize: 13.5, fontWeight: '800', color: TOKENS.ink },
  barLabelRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  barTrack: { height: 8, backgroundColor: TOKENS.surface, borderRadius: 999, overflow: 'hidden' },
  barFill: { height: 8, backgroundColor: TOKENS.forest, borderRadius: 999 },
  emptyText: { fontSize: 12.5, color: TOKENS.muted, paddingVertical: 8 },
  aiChip: {
    backgroundColor: TOKENS.mintSoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    marginRight: 6,
  },
  aiChipTxt: { fontSize: 11.5, fontWeight: '800', color: TOKENS.forest },
  aiInput: {
    flex: 1,
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: TOKENS.ink,
  },
  aiAskBtn: {
    backgroundColor: TOKENS.forest,
    borderRadius: 11,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  aiAskTxt: { fontSize: 13, fontWeight: '800', color: TOKENS.white },
  aiReplyBox: {
    backgroundColor: TOKENS.mintSoft,
    borderRadius: 12,
    padding: 12,
    marginTop: 6,
  },
  aiReplyTitle: { fontSize: 13.5, fontWeight: '800', color: TOKENS.forest },
  aiReplyBody: { fontSize: 12.5, color: TOKENS.ink, marginTop: 3, lineHeight: 18 },
});
