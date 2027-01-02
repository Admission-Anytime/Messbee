import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { salesWorkflowService } from '../../services/api';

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

const FILTERS = [
  { key: 'all', label: 'All Orders' },
  { key: 'so', label: 'Sales Orders' },
  { key: 'retail', label: 'Retail POS' },
  { key: 'b2b', label: 'Bulk / B2B' },
  { key: 'pending', label: 'Action Needed' },
  { key: 'ready', label: 'Ready to Ship' },
  { key: 'dispatched', label: 'In-Transit' },
  { key: 'confirmed', label: 'Settled' },
];

const formatINR = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

const formatDate = (val) => {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
};

export default function BusinessOrdersTab({
  navigation,
  refreshing,
  onRefresh,
  selectedBranch,
  sales,
  purchases,
  onBackHome,
}) {
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [salesOrders, setSalesOrders] = useState([]);

  const loadSalesOrders = useCallback(async () => {
    try {
      const ords = await salesWorkflowService.getOrders();
      setSalesOrders(Array.isArray(ords) ? ords : []);
    } catch (_) {}
  }, []);

  useEffect(() => {
    loadSalesOrders();
  }, [loadSalesOrders, sales]);

  useFocusEffect(
    useCallback(() => {
      loadSalesOrders();
    }, [loadSalesOrders])
  );

  const handleFullRefresh = () => {
    loadSalesOrders();
    if (onRefresh) onRefresh();
  };

  const normalizedOrders = useMemo(() => {
    const soItems = salesOrders.map((o, idx) => {
      const st = String(o.status || 'draft').toLowerCase();
      const statusLabel =
        st === 'draft'
          ? 'Draft SO'
          : st === 'approved'
          ? 'Ready to Ship'
          : st === 'partially_delivered'
          ? 'Partial Delivery'
          : st === 'delivered'
          ? 'Delivered'
          : st.toUpperCase();
      return {
        id: `so-${o._id || idx}`,
        rawId: o._id,
        code: o.orderNumber || `SO-${idx + 1}`,
        customer: o.customer?.customerName || 'Customer',
        location: o.warehouse?.name || selectedBranch?.name || 'Main Warehouse',
        channel: 'Sales Order',
        status: statusLabel,
        rawStatus: st,
        date: formatDate(o.orderDate || o.createdAt),
        total: Number(o.grandTotal ?? 0),
        balanceDue: 0,
        itemCount: Array.isArray(o.items) ? o.items.length : 0,
        courierInfo: null,
        type: 'sales_order',
        isPending: st === 'draft',
        isReady: ['approved', 'partially_delivered'].includes(st),
        isDispatched: st === 'partially_delivered',
        isConfirmed: ['delivered', 'closed'].includes(st),
        raw: o,
      };
    });

    const saleOrders = (sales || []).map((s, idx) => {
      const payRaw = String(s.paymentStatus || '').toLowerCase();
      const totalAmt = Number(s.grandTotal ?? s.totalAmount ?? 0);
      const paidAmt = Number(s.paidAmount ?? (payRaw === 'paid' ? totalAmt : 0));
      const balanceDue = Math.max(0, totalAmt - paidAmt);
      const isPending = balanceDue > 0 || payRaw === 'unpaid' || payRaw === 'pending' || payRaw === 'partially_paid';
      const hasDispatch = Boolean(s.dispatchInfo?.trackingNo);
      const channel = totalAmt >= 5000 ? 'Bulk / B2B' : 'Retail POS';
      const statusLabel = hasDispatch
        ? 'In-Transit'
        : isPending
        ? payRaw === 'partially_paid'
          ? 'Partial COD'
          : 'Payment Due'
        : 'Ready / Paid';

      return {
        id: s._id || `sale-${idx}`,
        rawId: s._id,
        code: s.invoiceNumber || `INV-${idx + 1}`,
        customer: s.customerName || s.customer?.customerName || 'Walk-in Customer',
        location:
          s.warehouse?.name ||
          s.warehouseName ||
          s.warehouseId?.name ||
          selectedBranch?.name ||
          'Main Warehouse',
        channel,
        status: statusLabel,
        rawStatus: payRaw,
        date: formatDate(s.salesDate || s.createdAt),
        total: totalAmt,
        balanceDue,
        itemCount: Array.isArray(s.products) ? s.products.length : 0,
        courierInfo: hasDispatch ? s.dispatchInfo : null,
        type: 'sale',
        isPending,
        isReady: !hasDispatch,
        isDispatched: hasDispatch,
        isConfirmed: !isPending,
        raw: s,
      };
    });

    const purchaseOrders = (purchases || []).map((p, idx) => {
      const st = String(p.status || 'posted').toLowerCase();
      const verified = st === 'verified';
      return {
        id: p._id || `pur-${idx}`,
        rawId: p._id,
        code: p.billNumber || p.invoiceNumber || `PUR-${idx + 1}`,
        customer: p.supplierName || p.supplier?.companyName || 'Supplier Order',
        location:
          p.warehouse?.name ||
          p.warehouseName ||
          selectedBranch?.name ||
          'Main Warehouse',
        channel: 'Inward PO',
        status: verified ? 'GRN Verified' : 'Awaiting GRN',
        rawStatus: st,
        date: formatDate(p.purchaseDate || p.createdAt),
        total: Number(p.grandTotal ?? p.totalAmount ?? 0),
        balanceDue: 0,
        itemCount: Array.isArray(p.products)
          ? p.products.length
          : Array.isArray(p.items)
          ? p.items.length
          : 0,
        courierInfo: null,
        type: 'purchase',
        isPending: !verified,
        isReady: !verified,
        isDispatched: false,
        isConfirmed: verified,
        raw: p,
      };
    });

    return [...soItems, ...saleOrders, ...purchaseOrders];
  }, [purchases, sales, salesOrders, selectedBranch?.name]);

  const metrics = useMemo(() => {
    const actionNeeded = normalizedOrders.filter((o) => o.isPending).length;
    const readyToShip = normalizedOrders.filter((o) => o.isReady && !o.isDispatched).length;
    const inTransit = normalizedOrders.filter((o) => o.isDispatched).length;
    return {
      total: normalizedOrders.length,
      actionNeeded,
      readyToShip,
      inTransit,
    };
  }, [normalizedOrders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return normalizedOrders.filter((o) => {
      if (filter === 'so' && o.type !== 'sales_order') return false;
      if (filter === 'retail' && o.channel !== 'Retail POS') return false;
      if (filter === 'b2b' && o.channel !== 'Bulk / B2B') return false;
      if (filter === 'pending' && !o.isPending) return false;
      if (filter === 'ready' && (!o.isReady || o.isDispatched)) return false;
      if (filter === 'dispatched' && !o.isDispatched) return false;
      if (filter === 'confirmed' && !o.isConfirmed) return false;
      if (!q) return true;
      return (
        o.code.toLowerCase().includes(q) ||
        o.customer.toLowerCase().includes(q) ||
        o.location.toLowerCase().includes(q) ||
        o.status.toLowerCase().includes(q) ||
        (o.courierInfo?.trackingNo || '').toLowerCase().includes(q)
      );
    });
  }, [filter, normalizedOrders, search]);

  return (
    <View style={styles.container}>
      <View style={styles.topBlock}>
        <View style={styles.headTopRow}>
          <View style={{ flex: 1 }}>
            <TouchableOpacity style={styles.backLink} onPress={onBackHome}>
              <Ionicons name="chevron-back" size={16} color={TOKENS.forest} />
              <Text style={styles.backLinkText}>Back to Home</Text>
            </TouchableOpacity>
            <Text style={styles.title}>Order Management</Text>
            <Text style={styles.sub}>
              {selectedBranch ? selectedBranch.name : 'All Branches'} · {metrics.total} active orders
            </Text>
          </View>
          <View style={styles.headActions}>
            <TouchableOpacity
              style={styles.newBillBtn}
              onPress={() => navigation.navigate('BusinessQuickBilling')}
            >
              <Ionicons name="add" size={15} color={TOKENS.white} />
              <Text style={styles.newBillText}>Quick Bill</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.pipeBtn}
              onPress={() => navigation.navigate('BusinessLogistics')}
            >
              <Ionicons name="car-outline" size={14} color={TOKENS.forest} />
              <Text style={styles.pipeBtnText}>Logistics</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* OMS Metric Cards */}
        <View style={styles.kpiStrip}>
          <TouchableOpacity style={styles.kpiPill} onPress={() => setFilter('pending')}>
            <Text style={[styles.kpiVal, { color: TOKENS.amberText }]}>{metrics.actionNeeded}</Text>
            <Text style={styles.kpiLbl}>Action</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.kpiPill} onPress={() => setFilter('ready')}>
            <Text style={[styles.kpiVal, { color: TOKENS.forest }]}>{metrics.readyToShip}</Text>
            <Text style={styles.kpiLbl}>Ready Ship</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.kpiPill} onPress={() => setFilter('dispatched')}>
            <Text style={[styles.kpiVal, { color: TOKENS.blueText }]}>{metrics.inTransit}</Text>
            <Text style={styles.kpiLbl}>Dispatched</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={16} color={TOKENS.muted} />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Search order #, AWB, customer, supplier..."
            placeholderTextColor={TOKENS.muted}
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={16} color={TOKENS.muted} />
            </TouchableOpacity>
          )}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
          {FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <TouchableOpacity
                key={f.key}
                style={[styles.pill, active && styles.pillActive]}
                onPress={() => setFilter(f.key)}
              >
                <Text style={[styles.pillText, active && styles.pillTextActive]}>{f.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleFullRefresh} tintColor={TOKENS.forest} />
        }
        renderItem={({ item }) => {
          const isWarn = item.isPending || item.status === 'Awaiting GRN';
          return (
            <TouchableOpacity
              style={styles.card}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('BusinessOrderDetail', { order: item })}
            >
              <View style={styles.cardHeaderRow}>
                <View style={styles.channelTag}>
                  <Text style={styles.channelTagTxt}>{item.channel.toUpperCase()}</Text>
                </View>
                <View
                  style={[
                    styles.statusBadge,
                    isWarn
                      ? styles.badgeWarn
                      : item.isDispatched
                      ? { backgroundColor: TOKENS.blueBg }
                      : styles.badgeOk,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      isWarn
                        ? styles.textWarn
                        : item.isDispatched
                        ? { color: TOKENS.blueText }
                        : styles.textOk,
                    ]}
                  >
                    {item.status}
                  </Text>
                </View>
              </View>

              <View style={styles.cardTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.orderCode} numberOfLines={1}>
                    #{item.code} · {item.customer}
                  </Text>
                  <Text style={styles.orderMeta} numberOfLines={1}>
                    {item.location}
                    {item.itemCount > 0 ? ` · ${item.itemCount} SKU` : ''}
                    {item.date ? ` · ${item.date}` : ''}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.orderTotal}>{formatINR(item.total)}</Text>
                  {item.balanceDue > 0 && (
                    <Text style={styles.dueText}>Due {formatINR(item.balanceDue)}</Text>
                  )}
                </View>
              </View>

              {!!item.courierInfo && (
                <View style={styles.awbStrip}>
                  <Ionicons name="car-outline" size={13} color={TOKENS.blueText} />
                  <Text style={styles.awbText} numberOfLines={1}>
                    {item.courierInfo.courier} · AWB: {item.courierInfo.trackingNo}
                  </Text>
                </View>
              )}

              <View style={styles.cardFooter}>
                <Text style={styles.openHint}>Tap to open Order Control, Invoice &amp; Dispatch</Text>
                <Ionicons name="chevron-forward" size={16} color={TOKENS.forest} />
              </View>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="cube-outline" size={38} color={TOKENS.muted} />
            <Text style={styles.emptyTitle}>No orders match</Text>
            <Text style={styles.emptySub}>
              Create a Quick Bill, Sales Order, or Purchase Bill to manage fulfillment here.
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: TOKENS.surface },
  topBlock: {
    backgroundColor: TOKENS.white,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
  },
  headTopRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 },
  headActions: { flexDirection: 'row', gap: 6 },
  newBillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: TOKENS.forest,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  newBillText: { fontSize: 12, fontWeight: '800', color: TOKENS.white },
  pipeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: TOKENS.mintSoft,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  pipeBtnText: { fontSize: 12, fontWeight: '800', color: TOKENS.forest },
  backLink: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 },
  backLinkText: { fontSize: 12.5, fontWeight: '700', color: TOKENS.forest },
  title: { fontSize: 21, fontWeight: '900', color: TOKENS.ink },
  sub: { fontSize: 12, color: TOKENS.muted, marginTop: 2 },
  kpiStrip: { flexDirection: 'row', gap: 8, marginTop: 10 },
  kpiPill: {
    flex: 1,
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 11,
    paddingVertical: 7,
    paddingHorizontal: 10,
  },
  kpiVal: { fontSize: 15, fontWeight: '900' },
  kpiLbl: { fontSize: 10.5, fontWeight: '700', color: TOKENS.muted },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 11,
    paddingHorizontal: 11,
    height: 39,
    marginTop: 10,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13, color: TOKENS.ink, padding: 0 },
  pill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    marginRight: 8,
  },
  pillActive: { backgroundColor: TOKENS.forest, borderColor: TOKENS.forest },
  pillText: { fontSize: 12, fontWeight: '700', color: TOKENS.ink },
  pillTextActive: { color: TOKENS.white },
  listContent: { padding: 14, paddingBottom: 110, gap: 10 },
  card: {
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: TOKENS.line,
    gap: 8,
  },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  channelTag: {
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  channelTagTxt: { fontSize: 9.5, fontWeight: '800', color: TOKENS.secondary },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  orderCode: { fontSize: 14.5, fontWeight: '800', color: TOKENS.ink },
  orderTotal: { fontSize: 15, fontWeight: '900', color: TOKENS.ink },
  dueText: { fontSize: 10.5, fontWeight: '800', color: TOKENS.amberText, marginTop: 1 },
  orderMeta: { fontSize: 12, color: TOKENS.muted, marginTop: 2 },
  statusBadge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  badgeOk: { backgroundColor: TOKENS.mintSoft },
  badgeWarn: { backgroundColor: TOKENS.amberBg },
  statusText: { fontSize: 10.5, fontWeight: '800' },
  textOk: { color: TOKENS.forest },
  textWarn: { color: TOKENS.amberText },
  awbStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: TOKENS.blueBg,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  awbText: { flex: 1, fontSize: 11.5, fontWeight: '700', color: TOKENS.blueText },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#EEF2EF',
  },
  openHint: { fontSize: 11.5, fontWeight: '700', color: TOKENS.brand },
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
});
