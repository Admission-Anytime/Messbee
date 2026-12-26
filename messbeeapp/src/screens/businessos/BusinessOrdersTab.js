import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const TOKENS = {
  forest: '#0f3d2e',
  ink: '#172a23',
  muted: '#50645a',
  surface: '#f6f8f7',
  line: '#e1e9e4',
  white: '#ffffff',
  mintSoft: '#e8f3ee',
  amberBg: '#fef7e6',
  amberText: '#b45309',
  blueBg: '#eef4ff',
  blueText: '#2563eb',
};

const FILTERS = [
  { key: 'all', label: 'All orders' },
  { key: 'retail', label: 'Retail' },
  { key: 'b2b', label: 'Bulk/B2B' },
  { key: 'pending', label: 'Pending' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'ready', label: 'Ready' },
];

const formatINR = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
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
  const [selectedOrder, setSelectedOrder] = useState(null);

  const normalizedOrders = useMemo(() => {
    const saleOrders = sales.map((s, idx) => {
      const statusRaw = String(s.paymentStatus || s.status || 'Confirmed');
      const isPending = statusRaw.toLowerCase().includes('unpaid') || statusRaw.toLowerCase().includes('pending');
      const channel = Number(s.grandTotal ?? s.totalAmount ?? 0) >= 5000 ? 'Bulk/B2B' : 'Retail';
      return {
        id: s._id || `sale-${idx}`,
        code: s.invoiceNumber || `INV-${idx + 1}`,
        customer: s.customerName || s.customer?.customerName || 'Walk-in Customer',
        location: s.warehouseName || s.warehouseId?.name || selectedBranch?.name || 'Main Warehouse',
        channel,
        status: isPending ? 'Pending' : 'Confirmed',
        total: Number(s.grandTotal ?? s.totalAmount ?? 0),
        type: 'sale',
        raw: s,
      };
    });

    const purchaseOrders = purchases.map((p, idx) => ({
      id: p._id || `pur-${idx}`,
      code: p.billNumber || p.invoiceNumber || `PUR-${idx + 1}`,
      customer: p.supplierName || p.supplier?.companyName || 'Supplier Order',
      location: p.warehouseName || selectedBranch?.name || 'Main Warehouse',
      channel: 'Bulk/B2B',
      status: String(p.status || 'Ready'),
      total: Number(p.grandTotal ?? p.totalAmount ?? 0),
      type: 'purchase',
      raw: p,
    }));

    return [...saleOrders, ...purchaseOrders];
  }, [purchases, sales, selectedBranch?.name]);

  const filtered = useMemo(() => {
    return normalizedOrders.filter((o) => {
      if (filter === 'retail') return o.channel === 'Retail';
      if (filter === 'b2b') return o.channel === 'Bulk/B2B';
      if (filter === 'pending') return o.status.toLowerCase().includes('pending');
      if (filter === 'confirmed') return o.status.toLowerCase().includes('confirmed');
      if (filter === 'ready') return o.status.toLowerCase().includes('ready');
      return true;
    });
  }, [filter, normalizedOrders]);

  return (
    <View style={styles.container}>
      <View style={styles.topBlock}>
        <TouchableOpacity style={styles.backLink} onPress={onBackHome}>
          <Ionicons name="chevron-back" size={16} color={TOKENS.forest} />
          <Text style={styles.backLinkText}>Back to Home</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Orders</Text>
        <Text style={styles.sub}>
          {selectedBranch ? selectedBranch.name : 'All Branches'} · {normalizedOrders.length} active orders
        </Text>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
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
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={TOKENS.forest} />}
        renderItem={({ item }) => {
          const isPending = item.status.toLowerCase().includes('pending');
          return (
            <TouchableOpacity
              style={styles.card}
              activeOpacity={0.82}
              onPress={() => setSelectedOrder(item)}
            >
              <View style={styles.cardTop}>
                <Text style={styles.orderCode} numberOfLines={1}>
                  #{item.code} · {item.customer}
                </Text>
                <Text style={styles.orderTotal}>{formatINR(item.total)}</Text>
              </View>
              <View style={styles.cardBottom}>
                <Text style={styles.orderMeta}>
                  {item.channel} · {item.location}
                </Text>
                <View style={[styles.statusBadge, isPending ? styles.badgeWarn : styles.badgeOk]}>
                  <Text style={[styles.statusText, isPending ? styles.textWarn : styles.textOk]}>
                    {item.status}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="cube-outline" size={38} color={TOKENS.muted} />
            <Text style={styles.emptyTitle}>No orders found</Text>
            <Text style={styles.emptySub}>Create a Quick Bill or Purchase Order to see live orders here.</Text>
          </View>
        }
      />

      {/* Nested Order #<ID> Modal */}
      <Modal
        visible={!!selectedOrder}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedOrder(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Order #{selectedOrder?.code}</Text>
              <TouchableOpacity onPress={() => setSelectedOrder(null)}>
                <Ionicons name="close" size={22} color={TOKENS.ink} />
              </TouchableOpacity>
            </View>

            <View style={styles.detailLine}>
              <Text style={styles.detailLbl}>Customer / Party</Text>
              <Text style={styles.detailVal}>{selectedOrder?.customer}</Text>
            </View>
            <View style={styles.detailLine}>
              <Text style={styles.detailLbl}>Location</Text>
              <Text style={styles.detailVal}>{selectedOrder?.location}</Text>
            </View>
            <View style={styles.detailLine}>
              <Text style={styles.detailLbl}>Channel</Text>
              <Text style={styles.detailVal}>{selectedOrder?.channel}</Text>
            </View>
            <View style={styles.detailLine}>
              <Text style={styles.detailLbl}>Status</Text>
              <Text style={styles.detailVal}>{selectedOrder?.status}</Text>
            </View>
            <View style={[styles.detailLine, { borderBottomWidth: 0 }]}>
              <Text style={styles.detailLbl}>Total</Text>
              <Text style={[styles.detailVal, { color: TOKENS.forest, fontSize: 16 }]}>
                {formatINR(selectedOrder?.total)}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.fullBtn}
              onPress={() => {
                setSelectedOrder(null);
                navigation.navigate('BusinessBillDetail', {
                  billType: selectedOrder?.type === 'sale' ? 'sale' : 'purchase',
                  billId: selectedOrder?.raw?._id || selectedOrder?.id,
                  billData: selectedOrder?.raw,
                });
              }}
            >
              <Text style={styles.fullBtnText}>Open Full Bill Details</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.subActionBtn, { marginTop: 8 }]}
              onPress={() => {
                const target = selectedOrder?.type === 'sale' ? 'BusinessSalesPipeline' : 'BusinessPurchaseWorkflow';
                setSelectedOrder(null);
                navigation.navigate(target);
              }}
            >
              <Text style={styles.subActionText}>Open Full Pipeline</Text>
            </TouchableOpacity>

            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <TouchableOpacity
                style={[styles.subActionBtn, { flex: 1 }]}
                onPress={() => {
                  setSelectedOrder(null);
                  navigation.navigate('BusinessLogistics');
                }}
              >
                <Text style={styles.subActionText}>Dispatch / Logistics</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.subActionBtn, { flex: 1 }]}
                onPress={() => {
                  setSelectedOrder(null);
                  navigation.navigate('BusinessPaymentsKhata');
                }}
              >
                <Text style={styles.subActionText}>Payments / Khata</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.subActionBtn, { marginTop: 8 }]}
              onPress={async () => {
                if (!selectedOrder) return;
                await Share.share({
                  message: `Order #${selectedOrder.code}\nParty: ${selectedOrder.customer}\nLocation: ${selectedOrder.location}\nStatus: ${selectedOrder.status}\nTotal: ${formatINR(selectedOrder.total)}`,
                });
              }}
            >
              <Text style={styles.subActionText}>Share Order Summary</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
  backLink: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 6 },
  backLinkText: { fontSize: 12.5, fontWeight: '700', color: TOKENS.forest },
  title: { fontSize: 21, fontWeight: '900', color: TOKENS.ink },
  sub: { fontSize: 12, color: TOKENS.muted, marginTop: 2 },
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
  listContent: { padding: 16, paddingBottom: 110, gap: 10 },
  card: {
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: TOKENS.line,
    gap: 8,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  orderCode: { flex: 1, fontSize: 14, fontWeight: '800', color: TOKENS.ink },
  orderTotal: { fontSize: 14.5, fontWeight: '900', color: TOKENS.ink },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderMeta: { fontSize: 12, color: TOKENS.muted },
  statusBadge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  badgeOk: { backgroundColor: TOKENS.mintSoft },
  badgeWarn: { backgroundColor: TOKENS.amberBg },
  statusText: { fontSize: 11, fontWeight: '800' },
  textOk: { color: TOKENS.forest },
  textWarn: { color: TOKENS.amberText },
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
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: TOKENS.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 28,
  },
  modalHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: TOKENS.ink },
  detailLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
  },
  detailLbl: { fontSize: 13, color: TOKENS.muted, fontWeight: '600' },
  detailVal: { fontSize: 13.5, color: TOKENS.ink, fontWeight: '800' },
  fullBtn: {
    backgroundColor: TOKENS.forest,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 16,
  },
  fullBtnText: { color: TOKENS.white, fontSize: 13.5, fontWeight: '800' },
  subActionBtn: {
    borderWidth: 1,
    borderColor: TOKENS.line,
    backgroundColor: TOKENS.surface,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  subActionText: { fontSize: 12, fontWeight: '700', color: TOKENS.ink },
});
