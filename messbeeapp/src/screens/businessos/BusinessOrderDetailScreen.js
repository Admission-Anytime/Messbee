import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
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
import { businessOsService, salesWorkflowService } from '../../services/api';
import {
  downloadBillDocument,
  openBillPreviewScreen,
  sendBillImageInFullChat,
} from '../../utils/billShare';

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
  amber: '#B45309',
  amberSoft: '#FEF3C7',
  blue: '#1D4ED8',
  blueSoft: '#EFF6FF',
};

const formatINR = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

export default function BusinessOrderDetailScreen({ navigation, route }) {
  const { order = {} } = route.params || {};
  const raw = order.raw || {};
  const isSale = order.type === 'sale';
  const isPurchase = order.type === 'purchase';
  const isSalesOrder = order.type === 'sales_order';

  const [actionLoading, setActionLoading] = useState(false);
  const [settling, setSettling] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [payMode, setPayMode] = useState('UPI');
  const [payInput, setPayInput] = useState(
    String(Math.max(0, Number(raw.balanceAmount ?? order.total ?? 0)))
  );
  const [paidOverride, setPaidOverride] = useState(null);

  const partyPhone =
    raw.customer?.mobile || raw.customerPhone || raw.supplier?.mobile || '';
  const items = useMemo(() => {
    if (Array.isArray(raw.products) && raw.products.length > 0) return raw.products;
    if (Array.isArray(raw.items) && raw.items.length > 0) return raw.items;
    return [];
  }, [raw.items, raw.products]);

  const totals = useMemo(() => {
    const grand = Number(raw.grandTotal ?? raw.totalAmount ?? order.total ?? 0);
    const paid =
      paidOverride !== null
        ? paidOverride
        : Number(
            raw.paidAmount ?? (String(raw.paymentStatus || '').toLowerCase() === 'paid' ? grand : 0)
          );
    const balance = Math.max(0, grand - paid);
    return { grand, paid, balance };
  }, [order.total, paidOverride, raw.grandTotal, raw.paidAmount, raw.paymentStatus, raw.totalAmount]);

  const dispatchInfo = raw.dispatchInfo && raw.dispatchInfo.trackingNo ? raw.dispatchInfo : null;

  const stages = useMemo(() => {
    if (isPurchase) {
      const verified = String(raw.status || '').toLowerCase() === 'verified';
      return [
        { label: 'PO Logged', done: true },
        { label: 'Received at Bay', done: true },
        { label: 'GRN Verified', done: verified },
      ];
    }
    if (isSalesOrder) {
      const st = String(raw.status || '').toLowerCase();
      return [
        { label: 'Order Created', done: true },
        { label: 'Approved', done: ['approved', 'partially_delivered', 'delivered', 'closed'].includes(st) },
        { label: 'Delivered', done: ['delivered', 'closed'].includes(st) },
      ];
    }
    return [
      { label: 'Billed', done: true },
      { label: 'Confirmed', done: totals.balance === 0 },
      { label: 'Dispatched', done: Boolean(dispatchInfo) },
      { label: 'Settled', done: totals.balance === 0 && Boolean(dispatchInfo) },
    ];
  }, [dispatchInfo, isPurchase, isSalesOrder, raw.status, totals.balance]);

  const shareOpts = {
    isSale: !isPurchase,
    docNumber: order.code,
    partyName: order.customer,
    partyPhone,
    items,
    grandTotal: totals.grand,
    paidAmount: totals.paid,
    statusLabel: totals.balance === 0 ? 'Paid' : order.status,
    navigation,
  };

  const handleSettlePayment = async () => {
    const amt = Number(payInput);
    if (!Number.isFinite(amt) || amt <= 0) {
      Alert.alert('Invalid Amount', 'Enter a valid amount greater than 0.');
      return;
    }
    setSettling(true);
    try {
      await businessOsService.resolveSalePayment(order.rawId, {
        amount: amt,
        paymentMode: payMode,
      });
      setPaidOverride(Math.min(totals.grand, totals.paid + amt));
      setPayOpen(false);
      Alert.alert('Payment Recorded', `${order.code} updated with ${formatINR(amt)} (${payMode}).`);
    } catch (err) {
      Alert.alert('Payment Error', err?.response?.data?.message || err.message || 'Could not settle due.');
    } finally {
      setSettling(false);
    }
  };

  const handleApproveSalesOrder = async () => {
    if (!order.rawId || actionLoading) return;
    setActionLoading(true);
    try {
      await salesWorkflowService.approveOrder(order.rawId);
      Alert.alert('Approved', `${order.code} approved for delivery challan & dispatch.`);
      navigation.goBack();
    } catch (err) {
      Alert.alert('Approve Failed', err?.response?.data?.message || err.message || 'Operation failed.');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={TOKENS.ink} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>{order.channel || 'ORDER CONTROL'}</Text>
          <Text style={styles.title} numberOfLines={1}>
            #{order.code}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.shareTopBtn}
          onPress={() =>
            Share.share({
              message: `Order #${order.code}\nParty: ${order.customer}\nLocation: ${order.location}\nTotal: ${formatINR(
                totals.grand
              )}\nStatus: ${order.status}`,
            }).catch(() => {})
          }
        >
          <Ionicons name="share-social-outline" size={18} color={TOKENS.forest} />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Hero Card */}
        <View style={styles.heroCard}>
          <View style={styles.rowBetween}>
            <View style={styles.statusChip}>
              <Text style={styles.statusChipTxt}>
                {paidOverride !== null && totals.balance === 0 ? 'Paid & Settled' : order.status}
              </Text>
            </View>
            <Text style={styles.dateTxt}>{order.date || 'Today'}</Text>
          </View>
          <Text style={styles.heroAmt}>{formatINR(totals.grand)}</Text>
          <View style={styles.heroStats}>
            <View style={styles.heroStatItem}>
              <Text style={styles.heroStatLbl}>Paid</Text>
              <Text style={styles.heroStatVal}>{formatINR(totals.paid)}</Text>
            </View>
            <View style={styles.heroStatItem}>
              <Text style={styles.heroStatLbl}>Balance Due</Text>
              <Text style={[styles.heroStatVal, totals.balance > 0 && { color: '#FDE68A' }]}>
                {formatINR(totals.balance)}
              </Text>
            </View>
            <View style={styles.heroStatItem}>
              <Text style={styles.heroStatLbl}>Line SKUs</Text>
              <Text style={styles.heroStatVal}>{items.length}</Text>
            </View>
          </View>
        </View>

        {/* OMS Lifecycle Stepper */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Fulfillment Lifecycle</Text>
          <View style={styles.stageRow}>
            {stages.map((st, idx) => (
              <View key={st.label} style={styles.stageItem}>
                <View style={[styles.stageDot, st.done && styles.stageDotDone]}>
                  <Ionicons
                    name={st.done ? 'checkmark' : 'ellipse-outline'}
                    size={13}
                    color={st.done ? TOKENS.white : TOKENS.muted}
                  />
                </View>
                <Text style={[styles.stageLbl, st.done && styles.stageLblDone]}>{st.label}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Party & Communication */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{isPurchase ? 'Supplier Details' : 'Customer Details'}</Text>
          <Text style={styles.partyName}>{order.customer}</Text>
          <Text style={styles.partySub}>
            Branch: {order.location}
            {partyPhone && partyPhone !== '0000000000' ? ` • ${partyPhone}` : ''}
          </Text>
          <View style={styles.partyBtnRow}>
            {!!partyPhone && partyPhone !== '0000000000' && (
              <TouchableOpacity
                style={styles.partyBtn}
                onPress={() => Linking.openURL(`tel:${partyPhone}`).catch(() => {})}
              >
                <Ionicons name="call-outline" size={15} color={TOKENS.forest} />
                <Text style={styles.partyBtnTxt}>Call</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.partyBtn}
              onPress={() => sendBillImageInFullChat(order.rawId, raw, shareOpts)}
            >
              <Ionicons name="logo-whatsapp" size={15} color="#16A34A" />
              <Text style={[styles.partyBtnTxt, { color: '#16A34A' }]}>WhatsApp Bill Image</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Inline Payment Settlement Drawer (No Modal!) */}
        {isSale && totals.balance > 0 && (
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <View>
                <Text style={styles.cardTitle}>Pending COD / Credit Due</Text>
                <Text style={styles.dueSub}>Collect {formatINR(totals.balance)} to settle invoice</Text>
              </View>
              <TouchableOpacity
                style={styles.settleToggleBtn}
                onPress={() => setPayOpen((v) => !v)}
              >
                <Text style={styles.settleToggleTxt}>{payOpen ? 'Hide' : 'Settle Due'}</Text>
              </TouchableOpacity>
            </View>
            {payOpen && (
              <View style={styles.payBox}>
                <View style={styles.modeRow}>
                  {['UPI', 'Cash', 'Card', 'Bank Transfer'].map((m) => (
                    <TouchableOpacity
                      key={m}
                      style={[styles.modeChip, payMode === m && styles.modeChipActive]}
                      onPress={() => setPayMode(m)}
                    >
                      <Text style={[styles.modeChipTxt, payMode === m && styles.modeChipTxtActive]}>
                        {m}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TextInput
                  style={styles.payInput}
                  value={payInput}
                  onChangeText={setPayInput}
                  keyboardType="decimal-pad"
                  placeholder="Amount ₹"
                />
                <TouchableOpacity
                  style={styles.confirmPayBtn}
                  onPress={handleSettlePayment}
                  disabled={settling}
                >
                  {settling ? (
                    <ActivityIndicator size="small" color={TOKENS.white} />
                  ) : (
                    <Text style={styles.confirmPayTxt}>Record Payment Now</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}

        {/* Logistics / Courier Dispatch Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Logistics &amp; Fulfillment</Text>
          {dispatchInfo ? (
            <View style={styles.dispatchActiveBox}>
              <Ionicons name="checkmark-circle" size={18} color={TOKENS.forest} />
              <View style={{ flex: 1 }}>
                <Text style={styles.dispatchTitle}>
                  {dispatchInfo.courier} • AWB: {dispatchInfo.trackingNo}
                </Text>
                {!!dispatchInfo.vehicleNo && (
                  <Text style={styles.dispatchSub}>{dispatchInfo.vehicleNo}</Text>
                )}
              </View>
            </View>
          ) : (
            <Text style={styles.partySub}>
              {isPurchase
                ? 'Incoming stock awaiting physical verification (GRN).'
                : 'Ready to assign Shadowfax / Ekart / Fleet tracking.'}
            </Text>
          )}

          {isSale && (
            <TouchableOpacity
              style={styles.dispatchBtn}
              onPress={() =>
                navigation.navigate('BusinessDispatch', {
                  orderId: order.rawId,
                  docNumber: order.code,
                  partyName: order.customer,
                  partyPhone,
                  location: order.location,
                  amount: totals.grand,
                  dispatchInfo,
                  raw,
                })
              }
            >
              <Ionicons name="car-outline" size={16} color={TOKENS.white} />
              <Text style={styles.dispatchBtnTxt}>
                {dispatchInfo ? 'Update Courier / AWB Tracking' : 'Dispatch via Shadowfax / Ekart'}
              </Text>
            </TouchableOpacity>
          )}

          {isPurchase && String(raw.status || '').toLowerCase() !== 'verified' && (
            <TouchableOpacity
              style={[styles.dispatchBtn, { backgroundColor: TOKENS.amber }]}
              onPress={() =>
                navigation.navigate('BusinessGrnVerify', {
                  purchaseId: order.rawId,
                  code: order.code,
                  supplierName: order.customer,
                  location: order.location,
                  amount: totals.grand,
                  purchase: raw,
                })
              }
            >
              <Ionicons name="scan-outline" size={16} color={TOKENS.white} />
              <Text style={styles.dispatchBtnTxt}>Open Physical GRN Verification</Text>
            </TouchableOpacity>
          )}

          {isSalesOrder && (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {String(raw.status || '').toLowerCase() === 'draft' && (
                <TouchableOpacity
                  style={[styles.dispatchBtn, { flex: 1, backgroundColor: TOKENS.blue }]}
                  onPress={handleApproveSalesOrder}
                  disabled={actionLoading}
                >
                  {actionLoading ? (
                    <ActivityIndicator size="small" color={TOKENS.white} />
                  ) : (
                    <Text style={styles.dispatchBtnTxt}>Approve SO</Text>
                  )}
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[styles.dispatchBtn, { flex: 1 }]}
                onPress={() => navigation.navigate('BusinessSalesPipeline')}
              >
                <Text style={styles.dispatchBtnTxt}>Open Sales Pipeline</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Line Items Table */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Order Line Items ({items.length})</Text>
          {items.length === 0 ? (
            <Text style={styles.partySub}>Summary order record ({formatINR(totals.grand)}).</Text>
          ) : (
            items.map((it, idx) => {
              const name = it.product?.name || it.productName || it.name || `Item ${idx + 1}`;
              const qty = Number(it.quantity ?? it.qty ?? 1);
              const rate = Number(it.sellingPrice ?? it.purchasePrice ?? it.unitPrice ?? 0);
              return (
                <View key={it._id || idx} style={styles.itemRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName} numberOfLines={1}>
                      {idx + 1}. {name}
                    </Text>
                    <Text style={styles.itemMeta}>
                      Qty {qty} × {formatINR(rate)}
                    </Text>
                  </View>
                  <Text style={styles.itemTotal}>{formatINR(it.total ?? qty * rate)}</Text>
                </View>
              );
            })
          )}
        </View>

        {!isSalesOrder && (
          <View style={styles.docButtons}>
            <TouchableOpacity
              style={styles.docBtn}
              onPress={() => openBillPreviewScreen(order.rawId, raw, shareOpts)}
            >
              <Ionicons name="eye-outline" size={16} color={TOKENS.forest} />
              <Text style={styles.docBtnTxt}>A4 Invoice Sheet</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.docBtn}
              onPress={() => downloadBillDocument(order.rawId, raw, shareOpts)}
            >
              <Ionicons name="download-outline" size={16} color={TOKENS.blue} />
              <Text style={[styles.docBtnTxt, { color: TOKENS.blue }]}>Download PDF</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={{ height: 36 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: TOKENS.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: TOKENS.white,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: TOKENS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { fontSize: 10, fontWeight: '800', color: TOKENS.brand, letterSpacing: 0.7 },
  title: { fontSize: 17, fontWeight: '900', color: TOKENS.ink },
  shareTopBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: TOKENS.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { flex: 1 },
  content: { padding: 14, gap: 12 },
  heroCard: {
    backgroundColor: TOKENS.forest,
    borderRadius: 18,
    padding: 16,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statusChip: {
    backgroundColor: '#1E6B4C',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusChipTxt: { fontSize: 11, fontWeight: '800', color: '#D1FAE5' },
  dateTxt: { fontSize: 12, color: '#A7F3D0', fontWeight: '600' },
  heroAmt: { fontSize: 28, fontWeight: '900', color: TOKENS.white, marginTop: 10 },
  heroStats: {
    flexDirection: 'row',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.16)',
  },
  heroStatItem: { flex: 1 },
  heroStatLbl: { fontSize: 11, color: '#A7F3D0' },
  heroStatVal: { fontSize: 14, fontWeight: '800', color: TOKENS.white, marginTop: 2 },
  card: {
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: TOKENS.line,
    gap: 8,
  },
  cardTitle: { fontSize: 14, fontWeight: '900', color: TOKENS.ink },
  stageRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  stageItem: { flex: 1, alignItems: 'center', gap: 5 },
  stageDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageDotDone: { backgroundColor: TOKENS.forest, borderColor: TOKENS.forest },
  stageLbl: { fontSize: 10.5, color: TOKENS.muted, fontWeight: '600', textAlign: 'center' },
  stageLblDone: { color: TOKENS.forest, fontWeight: '800' },
  partyName: { fontSize: 15, fontWeight: '800', color: TOKENS.ink },
  partySub: { fontSize: 12, color: TOKENS.secondary },
  partyBtnRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  partyBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 10,
    paddingVertical: 10,
  },
  partyBtnTxt: { fontSize: 12, fontWeight: '800', color: TOKENS.forest },
  dueSub: { fontSize: 11.5, color: TOKENS.amber, fontWeight: '700' },
  settleToggleBtn: {
    backgroundColor: TOKENS.amberSoft,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
  },
  settleToggleTxt: { fontSize: 12, fontWeight: '800', color: TOKENS.amber },
  payBox: { gap: 8, marginTop: 4 },
  modeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  modeChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
  },
  modeChipActive: { backgroundColor: TOKENS.forest, borderColor: TOKENS.forest },
  modeChipTxt: { fontSize: 11.5, fontWeight: '700', color: TOKENS.ink },
  modeChipTxtActive: { color: TOKENS.white },
  payInput: {
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    fontWeight: '700',
    color: TOKENS.ink,
  },
  confirmPayBtn: {
    backgroundColor: '#16A34A',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  confirmPayTxt: { fontSize: 13, fontWeight: '800', color: TOKENS.white },
  dispatchActiveBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: TOKENS.mintSoft,
    padding: 10,
    borderRadius: 11,
  },
  dispatchTitle: { fontSize: 13, fontWeight: '800', color: TOKENS.forest },
  dispatchSub: { fontSize: 11.5, color: TOKENS.secondary },
  dispatchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: TOKENS.forest,
    borderRadius: 11,
    paddingVertical: 12,
    marginTop: 4,
  },
  dispatchBtnTxt: { fontSize: 13, fontWeight: '800', color: TOKENS.white },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2EF',
  },
  itemName: { fontSize: 13, fontWeight: '700', color: TOKENS.ink },
  itemMeta: { fontSize: 11.5, color: TOKENS.muted, marginTop: 1 },
  itemTotal: { fontSize: 13, fontWeight: '800', color: TOKENS.ink },
  docButtons: { flexDirection: 'row', gap: 10 },
  docBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: TOKENS.white,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 12,
    paddingVertical: 13,
  },
  docBtnTxt: { fontSize: 12.5, fontWeight: '800', color: TOKENS.forest },
});
