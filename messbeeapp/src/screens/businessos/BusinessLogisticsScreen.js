import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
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
import { Ionicons } from '@expo/vector-icons';
import { businessOsService, purchaseService, salesService } from '../../services/api';
import { validateForm } from '../../utils/validation';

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
  red: '#dc2626',
};

const formatINR = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

export default function BusinessLogisticsScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('ready'); // 'ready' | 'dispatched' | 'pickup'
  const [search, setSearch] = useState('');

  const [sales, setSales] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [dispatchState, setDispatchState] = useState({}); // { id: { courier, tracking, vehicle } }

  // Dispatch modal
  const [activeOrder, setActiveOrder] = useState(null);
  const [courier, setCourier] = useState('');
  const [trackingNo, setTrackingNo] = useState('');
  const [vehicleNo, setVehicleNo] = useState('');
  const [errors, setErrors] = useState({});

  const loadLogistics = useCallback(async () => {
    try {
      const [sls, purs] = await Promise.all([
        salesService.getSales('', 1, 40),
        purchaseService.getPurchases(1, 30),
      ]);
      setSales(Array.isArray(sls) ? sls : []);
      setPurchases(Array.isArray(purs) ? purs : []);
      const hydrated = {};
      (Array.isArray(sls) ? sls : []).forEach((s) => {
        if (s.dispatchInfo && s.dispatchInfo.trackingNo) {
          hydrated[s._id] = {
            courier: s.dispatchInfo.courier,
            tracking: s.dispatchInfo.trackingNo,
            vehicle: s.dispatchInfo.vehicleNo || '',
          };
        }
      });
      setDispatchState(hydrated);
    } catch (err) {
      console.warn('BusinessLogistics load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadLogistics();
  }, [loadLogistics]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadLogistics();
  }, [loadLogistics]);

  const orders = useMemo(() => {
    const sl = sales.map((s, idx) => ({
      id: s._id || `s-${idx}`,
      code: s.invoiceNumber || `INV-${idx + 1}`,
      party: s.customerName || s.customer?.customerName || 'Walk-in Customer',
      address: s.billingAddress || s.customer?.address || 'Local pickup / store',
      amount: Number(s.grandTotal ?? s.totalAmount ?? 0),
      type: 'Outbound Delivery',
      isPickup: !s.billingAddress && !s.customer?.address,
    }));
    const pr = purchases.map((p, idx) => ({
      id: p._id || `p-${idx}`,
      code: p.billNumber || `PUR-${idx + 1}`,
      party: p.supplierName || p.supplier?.companyName || 'Supplier',
      address: p.warehouseName || 'Main Warehouse',
      amount: Number(p.grandTotal ?? p.totalAmount ?? 0),
      type: 'Inward Receiving',
      isPickup: true,
    }));
    return [...sl, ...pr];
  }, [purchases, sales]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      const isDispatched = !!dispatchState[o.id];
      if (activeTab === 'dispatched' && !isDispatched) return false;
      if (activeTab === 'ready' && (isDispatched || o.isPickup)) return false;
      if (activeTab === 'pickup' && (isDispatched || !o.isPickup)) return false;
      if (!q) return true;
      return (
        o.code.toLowerCase().includes(q) ||
        o.party.toLowerCase().includes(q) ||
        o.address.toLowerCase().includes(q)
      );
    });
  }, [activeTab, dispatchState, orders, search]);

  const openDispatch = (order) => {
    const prev = dispatchState[order.id] || {};
    setActiveOrder(order);
    setCourier(prev.courier || '');
    setTrackingNo(prev.tracking || '');
    setVehicleNo(prev.vehicle || '');
    setErrors({});
  };

  const handleSaveDispatch = async () => {
    const { isValid, errors: formErrors } = validateForm({
      courier: { value: courier, required: true, minLength: 2, label: 'Courier / Driver Name' },
      trackingNo: { value: trackingNo, required: true, minLength: 3, label: 'LR / Tracking Number' },
    });
    setErrors(formErrors);
    if (!isValid || !activeOrder) return;

    try {
      if (activeOrder.type === 'Outbound Delivery') {
        await businessOsService.dispatchOrder({
          orderId: activeOrder.id,
          courier: courier.trim(),
          trackingNo: trackingNo.trim(),
          vehicleNo: vehicleNo.trim(),
        });
      }
      setDispatchState((prev) => ({
        ...prev,
        [activeOrder.id]: {
          courier: courier.trim(),
          tracking: trackingNo.trim(),
          vehicle: vehicleNo.trim(),
        },
      }));
      setActiveOrder(null);
      Alert.alert('Dispatched', `${activeOrder.code} marked as dispatched.`);
    } catch (err) {
      Alert.alert('Dispatch Failed', err?.response?.data?.message || err.message || 'Could not save dispatch.');
    }
  };

  const handleShareSlip = async (order) => {
    const d = dispatchState[order.id];
    const msg = [
      `DISPATCH SLIP — ${order.code}`,
      `Party: ${order.party}`,
      `Destination: ${order.address}`,
      `Value: ${formatINR(order.amount)}`,
      d ? `Courier: ${d.courier}\nTracking/LR: ${d.tracking}${d.vehicle ? `\nVehicle: ${d.vehicle}` : ''}` : 'Status: Ready for dispatch',
    ].join('\n');
    try {
      await Share.share({ message: msg });
    } catch (err) {
      console.warn('Share slip error:', err.message);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backLink} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={16} color={TOKENS.forest} />
          <Text style={styles.backLinkText}>Back to Business OS</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Delivery &amp; Logistics</Text>
        <Text style={styles.sub}>{orders.length} active shipments &amp; pickups</Text>

        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={16} color={TOKENS.muted} />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Search order #, party, or address..."
            placeholderTextColor={TOKENS.muted}
          />
        </View>

        <View style={styles.tabsRow}>
          {[
            { key: 'ready', label: 'Ready Dispatch' },
            { key: 'pickup', label: 'Pickup / Inward' },
            { key: 'dispatched', label: `Dispatched (${Object.keys(dispatchState).length})` },
          ].map((t) => (
            <TouchableOpacity
              key={t.key}
              style={[styles.tabPill, activeTab === t.key && styles.tabPillActive]}
              onPress={() => setActiveTab(t.key)}
            >
              <Text style={[styles.tabText, activeTab === t.key && styles.tabTextActive]}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={TOKENS.forest} />
          <Text style={styles.loaderText}>Loading dispatch queue...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={TOKENS.forest} />}
          showsVerticalScrollIndicator={false}
        >
          {filtered.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="car-outline" size={38} color={TOKENS.muted} />
              <Text style={styles.emptyTitle}>No shipments in this queue</Text>
              <Text style={styles.emptySub}>New sales &amp; purchase orders appear here for dispatch.</Text>
            </View>
          ) : (
            filtered.map((o) => {
              const d = dispatchState[o.id];
              return (
                <View key={o.id} style={styles.card}>
                  <View style={styles.cardTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.code}>{o.code} · {o.party}</Text>
                      <Text style={styles.meta}>{o.type} · {o.address}</Text>
                      {!!d && (
                        <Text style={styles.trackText}>
                          {d.courier} · Tracking: {d.tracking}
                        </Text>
                      )}
                    </View>
                    <Text style={styles.amt}>{formatINR(o.amount)}</Text>
                  </View>
                  <View style={styles.cardActions}>
                    <TouchableOpacity style={styles.dispatchBtn} onPress={() => openDispatch(o)}>
                      <Ionicons name="send-outline" size={14} color={TOKENS.white} />
                      <Text style={styles.dispatchBtnText}>{d ? 'Update Tracking' : 'Mark Dispatched'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.slipBtn} onPress={() => handleShareSlip(o)}>
                      <Ionicons name="share-outline" size={15} color={TOKENS.forest} />
                      <Text style={styles.slipBtnText}>Slip</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })
          )}
          <View style={{ height: 32 }} />
        </ScrollView>
      )}

      <Modal visible={!!activeOrder} transparent animationType="slide" onRequestClose={() => setActiveOrder(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Dispatch {activeOrder?.code}</Text>
              <TouchableOpacity onPress={() => setActiveOrder(null)}>
                <Ionicons name="close" size={22} color={TOKENS.ink} />
              </TouchableOpacity>
            </View>
            <Text style={styles.inputLbl}>Courier / Driver Name *</Text>
            <TextInput style={styles.input} value={courier} onChangeText={setCourier} placeholder="e.g. Delhivery / Self Van" />
            {!!errors.courier && <Text style={styles.errText}>{errors.courier}</Text>}

            <Text style={styles.inputLbl}>Tracking / LR Number *</Text>
            <TextInput style={styles.input} value={trackingNo} onChangeText={setTrackingNo} placeholder="e.g. AWB-98421" />
            {!!errors.trackingNo && <Text style={styles.errText}>{errors.trackingNo}</Text>}

            <Text style={styles.inputLbl}>Vehicle Number (Optional)</Text>
            <TextInput style={styles.input} value={vehicleNo} onChangeText={setVehicleNo} autoCapitalize="characters" placeholder="e.g. UP14AB1234" />

            <TouchableOpacity style={styles.submitBtn} onPress={handleSaveDispatch}>
              <Text style={styles.submitBtnText}>Confirm Dispatch</Text>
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
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 10,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13.5, color: TOKENS.ink, padding: 0 },
  tabsRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  tabPill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    alignItems: 'center',
  },
  tabPillActive: { backgroundColor: TOKENS.forest, borderColor: TOKENS.forest },
  tabText: { fontSize: 11.5, fontWeight: '700', color: TOKENS.ink },
  tabTextActive: { color: TOKENS.white },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: TOKENS.muted },
  scroll: { flex: 1 },
  content: { padding: 16, gap: 10 },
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
  code: { fontSize: 14, fontWeight: '800', color: TOKENS.ink },
  meta: { fontSize: 12, color: TOKENS.muted, marginTop: 2 },
  trackText: { fontSize: 11.5, fontWeight: '700', color: TOKENS.forest, marginTop: 4 },
  amt: { fontSize: 14.5, fontWeight: '900', color: TOKENS.ink },
  cardActions: { flexDirection: 'row', gap: 8 },
  dispatchBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: TOKENS.forest,
    borderRadius: 10,
    paddingVertical: 9,
  },
  dispatchBtnText: { fontSize: 12, fontWeight: '800', color: TOKENS.white },
  slipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: TOKENS.mintSoft,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  slipBtnText: { fontSize: 12, fontWeight: '800', color: TOKENS.forest },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: TOKENS.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 28,
  },
  modalHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: TOKENS.ink },
  inputLbl: { fontSize: 12, fontWeight: '700', color: TOKENS.ink, marginBottom: 4, marginTop: 8 },
  input: {
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: TOKENS.ink,
  },
  errText: { fontSize: 11.5, color: TOKENS.red, marginTop: 3 },
  submitBtn: {
    backgroundColor: TOKENS.forest,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 16,
  },
  submitBtnText: { fontSize: 13.5, fontWeight: '800', color: TOKENS.white },
});
