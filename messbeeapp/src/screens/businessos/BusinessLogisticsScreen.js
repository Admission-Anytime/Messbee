import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { purchaseService, salesService, salesWorkflowService } from '../../services/api';

const TOKENS = {
  forest: '#0F3D2E',
  brand: '#135D3E',
  ink: '#0F172A',
  secondary: '#475569',
  muted: '#64748B',
  surface: '#F4F7F5',
  line: '#DCE6E0',
  white: '#FFFFFF',
  mintSoft: '#E6F4ED',
  amberBg: '#FEF3C7',
  amberText: '#B45309',
  blueBg: '#EFF6FF',
  blueText: '#1D4ED8',
};

const formatINR = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

const formatDateTime = (val) => {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
};

export default function BusinessLogisticsScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('ready'); // 'ready' | 'dispatched' | 'cod' | 'receiving' | 'challans'
  const [search, setSearch] = useState('');

  const [sales, setSales] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [salesOrders, setSalesOrders] = useState([]);
  const [deliveries, setDeliveries] = useState([]);

  const loadLogistics = useCallback(async () => {
    try {
      const [sls, purs, ords, dels] = await Promise.all([
        salesService.getSales('', 1, 60),
        purchaseService.getPurchases(1, 50),
        salesWorkflowService.getOrders().catch(() => []),
        salesWorkflowService.getDeliveries().catch(() => []),
      ]);
      setSales(Array.isArray(sls) ? sls : []);
      setPurchases(Array.isArray(purs) ? purs : []);
      setSalesOrders(Array.isArray(ords) ? ords : []);
      setDeliveries(Array.isArray(dels) ? dels : []);
    } catch (err) {
      Alert.alert(
        'Load Failed',
        err?.response?.data?.message || err.message || 'Could not load logistics.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadLogistics();
    }, [loadLogistics])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadLogistics();
  }, [loadLogistics]);

  const mapSaleToShipment = useCallback((s, idx) => {
    const d = s.dispatchInfo && s.dispatchInfo.trackingNo ? s.dispatchInfo : null;
    const grand = Number(s.grandTotal ?? s.totalAmount ?? 0);
    const paid = Number(
      s.paidAmount ?? (String(s.paymentStatus || '').toLowerCase() === 'paid' ? grand : 0)
    );
    const codDue = Math.max(0, grand - paid);
    const itemCount = Array.isArray(s.products) ? s.products.length : 0;
    return {
      id: s._id || `s-${idx}`,
      kind: 'sale',
      code: s.invoiceNumber || `INV-${idx + 1}`,
      party: s.customerName || s.customer?.customerName || 'Walk-in Customer',
      phone: s.customer?.mobile || s.customerPhone || '',
      location: s.warehouse?.name || s.customer?.address || 'Main Dispatch Hub',
      amount: grand,
      codDue,
      itemCount,
      date: formatDateTime(d?.dispatchedAt || s.salesDate || s.createdAt),
      type: d ? 'Dispatched AWB' : 'Ready for Pickup',
      dispatch: d
        ? {
            courier: d.courier || 'Courier',
            tracking: d.trackingNo,
            vehicle: d.vehicleNo || '',
            dispatchedAt: d.dispatchedAt,
          }
        : null,
      raw: s,
    };
  }, []);

  const readyList = useMemo(() => {
    const outboundInvoices = sales
      .filter((s) => String(s.status || '').toLowerCase() !== 'cancelled' && !s.dispatchInfo?.trackingNo)
      .map(mapSaleToShipment);

    const pendingOrders = salesOrders
      .filter((o) => ['approved', 'partially_delivered'].includes(String(o.status || '').toLowerCase()))
      .map((o, idx) => ({
        id: `so-${o._id || idx}`,
        kind: 'sales_order',
        code: o.orderNumber || `SO-${idx + 1}`,
        party: o.customer?.customerName || 'Customer',
        phone: o.customer?.mobile || '',
        location: o.warehouse?.name || 'Main Warehouse',
        amount: Number(o.grandTotal ?? 0),
        codDue: 0,
        itemCount: Array.isArray(o.items) ? o.items.length : 0,
        date: formatDateTime(o.orderDate || o.createdAt),
        type: 'Approved Sales Order',
        raw: o,
      }));

    return [...outboundInvoices, ...pendingOrders];
  }, [mapSaleToShipment, sales, salesOrders]);

  const dispatchedList = useMemo(() => {
    return sales
      .filter((s) => Boolean(s.dispatchInfo?.trackingNo))
      .map(mapSaleToShipment);
  }, [mapSaleToShipment, sales]);

  const codList = useMemo(() => {
    return sales
      .filter((s) => String(s.status || '').toLowerCase() !== 'cancelled')
      .map(mapSaleToShipment)
      .filter((item) => item.codDue > 0);
  }, [mapSaleToShipment, sales]);

  const receivingList = useMemo(() => {
    return purchases.map((p, idx) => {
      const verified = String(p.status || '').toLowerCase() === 'verified';
      const itemCount = Array.isArray(p.products)
        ? p.products.length
        : Array.isArray(p.items)
        ? p.items.length
        : 0;
      return {
        id: p._id || `pur-${idx}`,
        kind: 'purchase',
        code: p.billNumber || p.invoiceNumber || `PUR-${idx + 1}`,
        party: p.supplierName || p.supplier?.companyName || 'Supplier',
        phone: p.supplier?.mobile || '',
        location: p.warehouse?.name || 'Main Warehouse',
        amount: Number(p.grandTotal ?? p.totalAmount ?? 0),
        codDue: 0,
        itemCount,
        date: formatDateTime(p.purchaseDate || p.createdAt),
        verified,
        type: verified ? 'GRN Stock Verified' : 'Awaiting Physical Verification',
        raw: p,
      };
    });
  }, [purchases]);

  const challanList = useMemo(() => {
    return deliveries.map((dc, idx) => ({
      id: `dc-${dc._id || idx}`,
      kind: 'challan',
      code: dc.challanNumber || `DC-${idx + 1}`,
      party: dc.customer?.customerName || 'Customer',
      phone: dc.customer?.mobile || '',
      location: dc.warehouse?.name || 'Warehouse',
      amount: (dc.items || []).reduce(
        (sum, it) => sum + Number(it.deliveredQuantity || 0) * Number(it.sellingPrice || 0),
        0
      ),
      codDue: 0,
      itemCount: (dc.items || []).length,
      date: formatDateTime(dc.challanDate || dc.createdAt),
      type: `Delivery Challan (${(dc.items || []).length} SKUs)`,
      raw: dc,
    }));
  }, [deliveries]);

  const kpis = useMemo(() => {
    const totalCodValue = codList.reduce((sum, x) => sum + x.codDue, 0);
    const pendingGrn = receivingList.filter((r) => !r.verified).length;
    return {
      ready: readyList.length,
      inTransit: dispatchedList.length,
      codValue: totalCodValue,
      pendingGrn,
    };
  }, [codList, dispatchedList.length, readyList.length, receivingList]);

  const activeRows = useMemo(() => {
    let base = readyList;
    if (activeTab === 'dispatched') base = dispatchedList;
    else if (activeTab === 'cod') base = codList;
    else if (activeTab === 'receiving') base = receivingList;
    else if (activeTab === 'challans') base = challanList;

    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (o) =>
        o.code.toLowerCase().includes(q) ||
        o.party.toLowerCase().includes(q) ||
        o.location.toLowerCase().includes(q) ||
        (o.dispatch?.courier || '').toLowerCase().includes(q) ||
        (o.dispatch?.tracking || '').toLowerCase().includes(q)
    );
  }, [activeTab, challanList, codList, dispatchedList, readyList, receivingList, search]);

  const openShipmentScreen = (order) => {
    if (order.kind === 'sales_order') {
      navigation.navigate('BusinessSalesPipeline');
      return;
    }
    if (order.kind === 'purchase') {
      navigation.navigate('BusinessGrnVerify', {
        purchaseId: order.id,
        code: order.code,
        supplierName: order.party,
        location: order.location,
        amount: order.amount,
        verified: order.verified,
        purchase: order.raw,
      });
      return;
    }
    if (order.kind === 'challan') {
      navigation.navigate('BusinessSalesPipeline');
      return;
    }
    navigation.navigate('BusinessDispatch', { shipment: order });
  };

  const handleShareSlip = async (order) => {
    const d = order.dispatch;
    const msg = [
      `DISPATCH & AWB MANIFEST — ${order.code}`,
      `Consignee: ${order.party}`,
      `Hub / Branch: ${order.location}`,
      `Value: ${formatINR(order.amount)}${order.codDue > 0 ? ` (COD ${formatINR(order.codDue)})` : ' (PREPAID)'}`,
      d
        ? `Courier: ${d.courier}\nAWB / LR: ${d.tracking}${d.vehicle ? `\nFleet / Stage: ${d.vehicle}` : ''}`
        : `Queue Status: ${order.type}`,
    ].join('\n');
    try {
      await Share.share({ message: msg });
    } catch (_) {}
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={19} color={TOKENS.ink} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>FLEET, COURIER &amp; GRN HUB</Text>
            <Text style={styles.title}>Logistics Control Tower</Text>
          </View>
          <TouchableOpacity
            style={styles.transferBtn}
            onPress={() => navigation.navigate('BusinessStockTransfers')}
          >
            <Ionicons name="swap-horizontal" size={15} color={TOKENS.forest} />
            <Text style={styles.transferBtnTxt}>Transfers</Text>
          </TouchableOpacity>
        </View>

        {/* Enterprise KPI Strip (Shadowfax / Ekart Hub metrics) */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.kpiRow}
        >
          <TouchableOpacity style={styles.kpiCard} onPress={() => setActiveTab('ready')}>
            <Text style={styles.kpiVal}>{kpis.ready}</Text>
            <Text style={styles.kpiLbl}>Ready Pickup</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.kpiCard} onPress={() => setActiveTab('dispatched')}>
            <Text style={[styles.kpiVal, { color: TOKENS.blueText }]}>{kpis.inTransit}</Text>
            <Text style={styles.kpiLbl}>Active AWB</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.kpiCard} onPress={() => setActiveTab('cod')}>
            <Text style={[styles.kpiVal, { color: TOKENS.amberText }]}>{formatINR(kpis.codValue)}</Text>
            <Text style={styles.kpiLbl}>COD Receivable</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.kpiCard} onPress={() => setActiveTab('receiving')}>
            <Text style={[styles.kpiVal, { color: TOKENS.brand }]}>{kpis.pendingGrn}</Text>
            <Text style={styles.kpiLbl}>Pending GRN</Text>
          </TouchableOpacity>
        </ScrollView>

        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={16} color={TOKENS.muted} />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Search AWB, courier, invoice #, or consignee..."
            placeholderTextColor={TOKENS.muted}
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={16} color={TOKENS.muted} />
            </TouchableOpacity>
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsRow}
        >
          {[
            { key: 'ready', label: `Pickup Queue (${readyList.length})` },
            { key: 'dispatched', label: `In-Transit (${dispatchedList.length})` },
            { key: 'cod', label: `COD Due (${codList.length})` },
            { key: 'receiving', label: `Inward GRN (${receivingList.length})` },
            { key: 'challans', label: `Challans (${challanList.length})` },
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
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={TOKENS.forest} />
          <Text style={styles.loaderText}>Syncing live courier &amp; warehouse queues...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={TOKENS.forest} />
          }
          showsVerticalScrollIndicator={false}
        >
          {activeRows.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="car-outline" size={38} color={TOKENS.muted} />
              <Text style={styles.emptyTitle}>No shipments in this lane</Text>
              <Text style={styles.emptySub}>
                Bills created in Quick Billing, approved Sales Orders, and inward Purchases appear here automatically.
              </Text>
            </View>
          ) : (
            activeRows.map((o) => {
              const d = o.dispatch;
              return (
                <TouchableOpacity
                  key={o.id}
                  style={styles.card}
                  activeOpacity={0.85}
                  onPress={() => openShipmentScreen(o)}
                >
                  <View style={styles.cardTop}>
                    <View style={{ flex: 1 }}>
                      <View style={styles.badgeRow}>
                        <View
                          style={[
                            styles.laneChip,
                            o.kind === 'purchase' && !o.verified
                              ? { backgroundColor: TOKENS.amberBg }
                              : d
                              ? { backgroundColor: TOKENS.blueBg }
                              : { backgroundColor: TOKENS.mintSoft },
                          ]}
                        >
                          <Text
                            style={[
                              styles.laneChipTxt,
                              o.kind === 'purchase' && !o.verified
                                ? { color: TOKENS.amberText }
                                : d
                                ? { color: TOKENS.blueText }
                                : { color: TOKENS.forest },
                            ]}
                          >
                            {o.type.toUpperCase()}
                          </Text>
                        </View>
                        {o.kind === 'sale' && (
                          <View
                            style={[
                              styles.laneChip,
                              { backgroundColor: o.codDue > 0 ? TOKENS.amberBg : TOKENS.mintSoft },
                            ]}
                          >
                            <Text
                              style={[
                                styles.laneChipTxt,
                                { color: o.codDue > 0 ? TOKENS.amberText : TOKENS.forest },
                              ]}
                            >
                              {o.codDue > 0 ? `COD ${formatINR(o.codDue)}` : 'PREPAID'}
                            </Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.code} numberOfLines={1}>
                        {o.code} · {o.party}
                      </Text>
                      <Text style={styles.meta}>
                        {o.location}
                        {o.itemCount > 0 ? ` · ${o.itemCount} SKU${o.itemCount > 1 ? 's' : ''}` : ''}
                        {o.date ? ` · ${o.date}` : ''}
                      </Text>

                      {!!d && (
                        <View style={styles.trackBadge}>
                          <Ionicons name="barcode-outline" size={14} color={TOKENS.forest} />
                          <Text style={styles.trackText} numberOfLines={1}>
                            {d.courier} · AWB: {d.tracking}
                            {d.vehicle ? ` · ${d.vehicle}` : ''}
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.amt}>{formatINR(o.amount)}</Text>
                  </View>

                  <View style={styles.cardActions}>
                    {o.kind === 'sale' && (
                      <TouchableOpacity
                        style={styles.dispatchBtn}
                        onPress={() => openShipmentScreen(o)}
                      >
                        <Ionicons
                          name={d ? 'navigate-outline' : 'paper-plane-outline'}
                          size={14}
                          color={TOKENS.white}
                        />
                        <Text style={styles.dispatchBtnText}>
                          {d ? 'Track / Update AWB' : 'Assign Courier & Dispatch'}
                        </Text>
                      </TouchableOpacity>
                    )}

                    {o.kind === 'sales_order' && (
                      <TouchableOpacity
                        style={styles.dispatchBtn}
                        onPress={() => navigation.navigate('BusinessSalesPipeline')}
                      >
                        <Ionicons name="cube-outline" size={14} color={TOKENS.white} />
                        <Text style={styles.dispatchBtnText}>Create Delivery Challan</Text>
                      </TouchableOpacity>
                    )}

                    {o.kind === 'purchase' && !o.verified && (
                      <TouchableOpacity
                        style={[styles.dispatchBtn, { backgroundColor: TOKENS.amberText }]}
                        onPress={() => openShipmentScreen(o)}
                      >
                        <Ionicons name="scan-outline" size={14} color={TOKENS.white} />
                        <Text style={styles.dispatchBtnText}>Inspect &amp; Verify GRN</Text>
                      </TouchableOpacity>
                    )}

                    {o.kind === 'purchase' && o.verified && (
                      <View style={[styles.verifiedChip, { flex: 1 }]}>
                        <Ionicons name="checkmark-done" size={15} color={TOKENS.forest} />
                        <Text style={styles.verifiedChipText}>Physical Stock Verified</Text>
                      </View>
                    )}

                    {o.kind === 'challan' && (
                      <View style={[styles.verifiedChip, { flex: 1, backgroundColor: TOKENS.blueBg }]}>
                        <Ionicons name="document-text-outline" size={14} color={TOKENS.blueText} />
                        <Text style={[styles.verifiedChipText, { color: TOKENS.blueText }]}>
                          Challan Delivered
                        </Text>
                      </View>
                    )}

                    {!!o.phone && o.phone !== '0000000000' && (
                      <TouchableOpacity
                        style={styles.slipBtn}
                        onPress={() => Linking.openURL(`tel:${o.phone}`).catch(() => {})}
                      >
                        <Ionicons name="call-outline" size={15} color={TOKENS.forest} />
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity style={styles.slipBtn} onPress={() => handleShareSlip(o)}>
                      <Ionicons name="share-outline" size={15} color={TOKENS.forest} />
                    </TouchableOpacity>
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
  safeArea: { flex: 1, backgroundColor: TOKENS.surface },
  header: {
    backgroundColor: TOKENS.white,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
  },
  headerTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: TOKENS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { fontSize: 9.5, fontWeight: '800', color: TOKENS.brand, letterSpacing: 0.7 },
  title: { fontSize: 19, fontWeight: '900', color: TOKENS.ink },
  transferBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: TOKENS.mintSoft,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  transferBtnTxt: { fontSize: 11.5, fontWeight: '800', color: TOKENS.forest },
  kpiRow: { gap: 8, paddingTop: 10 },
  kpiCard: {
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minWidth: 96,
  },
  kpiVal: { fontSize: 15, fontWeight: '900', color: TOKENS.ink },
  kpiLbl: { fontSize: 10.5, fontWeight: '700', color: TOKENS.muted, marginTop: 1 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 11,
    paddingHorizontal: 12,
    height: 39,
    marginTop: 10,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13, color: TOKENS.ink, padding: 0 },
  tabsRow: { gap: 7, marginTop: 10 },
  tabPill: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
  },
  tabPillActive: { backgroundColor: TOKENS.forest, borderColor: TOKENS.forest },
  tabText: { fontSize: 11.5, fontWeight: '700', color: TOKENS.ink },
  tabTextActive: { color: TOKENS.white },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: TOKENS.muted },
  scroll: { flex: 1 },
  content: { padding: 14, gap: 10 },
  emptyBox: {
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: TOKENS.line,
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: TOKENS.ink },
  emptySub: { fontSize: 12.5, color: TOKENS.muted, textAlign: 'center' },
  card: {
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: TOKENS.line,
    gap: 10,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  badgeRow: { flexDirection: 'row', gap: 6, marginBottom: 5 },
  laneChip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  laneChipTxt: { fontSize: 9.5, fontWeight: '900', letterSpacing: 0.4 },
  code: { fontSize: 14.5, fontWeight: '800', color: TOKENS.ink },
  meta: { fontSize: 12, color: TOKENS.muted, marginTop: 2 },
  trackBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 6,
    backgroundColor: TOKENS.mintSoft,
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  trackText: { fontSize: 11.5, fontWeight: '700', color: TOKENS.forest },
  amt: { fontSize: 15, fontWeight: '900', color: TOKENS.ink },
  cardActions: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  dispatchBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: TOKENS.forest,
    borderRadius: 10,
    paddingVertical: 10,
  },
  dispatchBtnText: { fontSize: 12, fontWeight: '800', color: TOKENS.white },
  verifiedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: TOKENS.mintSoft,
    borderRadius: 10,
    paddingVertical: 9,
  },
  verifiedChipText: { fontSize: 12, fontWeight: '800', color: TOKENS.forest },
  slipBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: TOKENS.mintSoft,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
});
