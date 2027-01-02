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
import { businessOsService } from '../../services/api';
import { sendBillImageInFullChat } from '../../utils/billShare';
import { validateForm } from '../../utils/validation';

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
  red: '#DC2626',
};

const CARRIERS = [
  { name: 'Shadowfax Express', prefix: 'SFX', tag: 'Hyperlocal / Same-Day' },
  { name: 'Ekart Logistics', prefix: 'EKT', tag: 'Surface & Hub Express' },
  { name: 'Delhivery Surface', prefix: 'DLV', tag: 'Pan-India B2B / B2C' },
  { name: 'BlueDart Air', prefix: 'BDA', tag: 'Priority Air' },
  { name: 'Porter / Fleet Van', prefix: 'PRT', tag: 'Local Tempo / ISD' },
  { name: 'Own Delivery Rider', prefix: 'OWN', tag: 'In-House Rider' },
];

const STAGES = [
  { key: 'manifested', label: 'Manifested', icon: 'document-text-outline' },
  { key: 'picked', label: 'Picked Up', icon: 'cube-outline' },
  { key: 'transit', label: 'Hub Transit', icon: 'airplane-outline' },
  { key: 'ofd', label: 'Out for Delivery', icon: 'bicycle-outline' },
  { key: 'delivered', label: 'Delivered', icon: 'checkmark-done-circle-outline' },
];

const formatINR = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

export default function BusinessDispatchScreen({ navigation, route }) {
  const params = route.params || {};
  const shipment = params.shipment || {};
  const raw = shipment.raw || params.raw || {};
  const existingDispatch = shipment.dispatch || raw.dispatchInfo || params.dispatchInfo || {};

  const orderId = params.orderId || shipment.id || raw._id || raw.id || '';
  const docNumber = params.docNumber || shipment.code || raw.invoiceNumber || 'SHIPMENT';
  const partyName =
    params.partyName || shipment.party || raw.customerName || raw.customer?.customerName || 'Customer';
  const partyPhone =
    params.partyPhone || shipment.phone || raw.customer?.mobile || raw.customerPhone || '';
  const location =
    params.location || shipment.location || raw.warehouse?.name || raw.customer?.address || 'Dispatch Counter';
  const grandTotal = Number(params.amount ?? shipment.amount ?? raw.grandTotal ?? raw.totalAmount ?? 0);
  const paidAmount = Number(
    raw.paidAmount ?? (String(raw.paymentStatus || '').toLowerCase() === 'paid' ? grandTotal : 0)
  );
  const codAmount = Math.max(0, grandTotal - paidAmount);

  const items = useMemo(() => {
    if (Array.isArray(raw.products) && raw.products.length > 0) return raw.products;
    if (Array.isArray(raw.lineItems) && raw.lineItems.length > 0) return raw.lineItems;
    if (Array.isArray(params.items) && params.items.length > 0) return params.items;
    return [];
  }, [params.items, raw.lineItems, raw.products]);

  const [courier, setCourier] = useState(existingDispatch.courier || 'Shadowfax Express');
  const [trackingNo, setTrackingNo] = useState(existingDispatch.tracking || existingDispatch.trackingNo || '');
  const [vehicleNo, setVehicleNo] = useState(existingDispatch.vehicle || existingDispatch.vehicleNo || '');
  const [riderName, setRiderName] = useState('');
  const [stageKey, setStageKey] = useState(
    existingDispatch.tracking || existingDispatch.trackingNo ? 'transit' : 'picked'
  );
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(Boolean(existingDispatch.tracking || existingDispatch.trackingNo));

  const currentStageIndex = Math.max(
    0,
    STAGES.findIndex((s) => s.key === stageKey)
  );

  const handleSelectCarrier = (c) => {
    setCourier(c.name);
    if (!trackingNo.trim()) {
      setTrackingNo(`${c.prefix}-${String(Date.now()).slice(-7)}`);
    }
  };

  const handleGenerateAwb = () => {
    const matched = CARRIERS.find((c) => courier.toLowerCase().includes(c.name.split(' ')[0].toLowerCase()));
    const prefix = matched?.prefix || 'MB';
    setTrackingNo(`${prefix}-${String(Date.now()).slice(-7)}`);
    setErrors((e) => ({ ...e, trackingNo: undefined }));
  };

  const handleSaveDispatch = async () => {
    const { isValid, errors: formErrors } = validateForm({
      courier: { value: courier, required: true, minLength: 2, label: 'Courier Partner' },
      trackingNo: { value: trackingNo, required: true, minLength: 3, label: 'AWB / LR Number' },
    });
    setErrors(formErrors);
    if (!isValid || saving) return;

    if (!orderId) {
      Alert.alert('Missing Reference', 'Invoice ID missing for this dispatch.');
      return;
    }

    const stageLabel = STAGES.find((s) => s.key === stageKey)?.label || 'Dispatched';
    const combinedVehicle = [
      vehicleNo.trim(),
      riderName.trim() ? `Rider: ${riderName.trim()}` : '',
      `[${stageLabel}]`,
    ]
      .filter(Boolean)
      .join(' · ');

    setSaving(true);
    try {
      await businessOsService.dispatchOrder({
        orderId,
        courier: courier.trim(),
        trackingNo: trackingNo.trim(),
        vehicleNo: combinedVehicle,
      });
      setSavedSuccess(true);
      Alert.alert(
        'Dispatch Confirmed',
        `${docNumber} is now tracked via ${courier.trim()} (AWB: ${trackingNo.trim()}).`,
        [{ text: 'Done', onPress: () => navigation.goBack() }, { text: 'Stay Here', style: 'cancel' }]
      );
    } catch (err) {
      Alert.alert('Dispatch Failed', err?.response?.data?.message || err.message || 'Could not update dispatch.');
    } finally {
      setSaving(false);
    }
  };

  const buildManifestText = () =>
    [
      `*MESSBEE LOGISTICS MANIFEST — ${docNumber}*`,
      `Courier Partner: ${courier || 'Pending'}`,
      `AWB / Tracking No: ${trackingNo || 'Pending Assignment'}`,
      `Status: ${STAGES.find((s) => s.key === stageKey)?.label || 'Ready'}`,
      vehicleNo ? `Vehicle / Fleet: ${vehicleNo}` : '',
      riderName ? `Rider: ${riderName}` : '',
      `Consignee: ${partyName}${partyPhone && partyPhone !== '0000000000' ? ` (${partyPhone})` : ''}`,
      `Destination / Hub: ${location}`,
      `Payment Mode: ${codAmount > 0 ? `COD Collect ${formatINR(codAmount)}` : 'PREPAID'}`,
      `Package Value: ${formatINR(grandTotal)} (${items.length} SKU line${items.length === 1 ? '' : 's'})`,
    ]
      .filter(Boolean)
      .join('\n');

  const handleWhatsAppAwb = async () => {
    const clean = String(partyPhone || '').replace(/\D/g, '');
    const msg = buildManifestText();
    const waUrl =
      clean.length >= 10 && clean !== '0000000000'
        ? `whatsapp://send?phone=${clean.length === 10 ? `91${clean}` : clean}&text=${encodeURIComponent(msg)}`
        : `whatsapp://send?text=${encodeURIComponent(msg)}`;
    try {
      const can = await Linking.canOpenURL(waUrl);
      if (can) {
        await Linking.openURL(waUrl);
        return;
      }
    } catch (_) {}
    await Share.share({ message: msg });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Top Bar */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={TOKENS.ink} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>COURIER &amp; FLEET DISPATCH CONSOLE</Text>
          <Text style={styles.title} numberOfLines={1}>
            {docNumber}
          </Text>
        </View>
        <View
          style={[
            styles.codBadge,
            { backgroundColor: codAmount > 0 ? TOKENS.amberSoft : TOKENS.mintSoft },
          ]}
        >
          <Text style={[styles.codBadgeText, { color: codAmount > 0 ? TOKENS.amber : TOKENS.forest }]}>
            {codAmount > 0 ? `COD ${formatINR(codAmount)}` : 'PREPAID'}
          </Text>
        </View>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Enterprise Live Milestone Tracker (Shadowfax / Ekart style) */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>Shipment Hub Lifecycle</Text>
            {savedSuccess && (
              <View style={styles.liveTag}>
                <View style={styles.liveDot} />
                <Text style={styles.liveTagTxt}>AWB ACTIVE</Text>
              </View>
            )}
          </View>
          <View style={styles.stepperWrap}>
            {STAGES.map((st, idx) => {
              const active = idx <= currentStageIndex;
              const isCurrent = idx === currentStageIndex;
              return (
                <TouchableOpacity
                  key={st.key}
                  style={styles.stepItem}
                  onPress={() => setStageKey(st.key)}
                  activeOpacity={0.8}
                >
                  <View
                    style={[
                      styles.stepCircle,
                      active && styles.stepCircleActive,
                      isCurrent && styles.stepCircleCurrent,
                    ]}
                  >
                    <Ionicons
                      name={st.icon}
                      size={15}
                      color={active ? TOKENS.white : TOKENS.muted}
                    />
                  </View>
                  <Text
                    style={[styles.stepLabel, active && styles.stepLabelActive]}
                    numberOfLines={2}
                  >
                    {st.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Consignee & COD Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Consignee &amp; Route Details</Text>
          <View style={styles.routeBox}>
            <View style={{ flex: 1 }}>
              <Text style={styles.partyName}>{partyName}</Text>
              <Text style={styles.partySub}>{location}</Text>
              {!!partyPhone && partyPhone !== '0000000000' && (
                <Text style={styles.partyPhone}>Ph: {partyPhone}</Text>
              )}
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.amtLbl}>Order Value</Text>
              <Text style={styles.amtVal}>{formatINR(grandTotal)}</Text>
            </View>
          </View>
          {!!partyPhone && partyPhone !== '0000000000' && (
            <View style={styles.quickContactRow}>
              <TouchableOpacity
                style={styles.quickContactBtn}
                onPress={() => Linking.openURL(`tel:${partyPhone}`).catch(() => {})}
              >
                <Ionicons name="call-outline" size={15} color={TOKENS.forest} />
                <Text style={styles.quickContactTxt}>Call Recipient</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.quickContactBtn}
                onPress={() =>
                  sendBillImageInFullChat(orderId, raw, {
                    isSale: true,
                    docNumber,
                    partyName,
                    partyPhone,
                    items,
                    grandTotal,
                    paidAmount,
                    navigation,
                  })
                }
              >
                <Ionicons name="logo-whatsapp" size={15} color="#16A34A" />
                <Text style={[styles.quickContactTxt, { color: '#16A34A' }]}>Send Bill Image</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Carrier Partner Picker */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>1. Select Courier / Fleet Partner</Text>
          <View style={styles.carrierGrid}>
            {CARRIERS.map((c) => {
              const selected = courier.toLowerCase() === c.name.toLowerCase();
              return (
                <TouchableOpacity
                  key={c.prefix}
                  style={[styles.carrierChip, selected && styles.carrierChipActive]}
                  onPress={() => handleSelectCarrier(c)}
                >
                  <Text style={[styles.carrierName, selected && styles.carrierNameActive]}>
                    {c.name}
                  </Text>
                  <Text style={[styles.carrierSub, selected && { color: '#D1FAE5' }]}>{c.tag}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.inputLbl}>Courier / Logistics Provider *</Text>
          <TextInput
            style={styles.input}
            value={courier}
            onChangeText={setCourier}
            placeholder="e.g. Shadowfax Express / Ekart / Own Van"
            placeholderTextColor={TOKENS.muted}
          />
          {!!errors.courier && <Text style={styles.errText}>{errors.courier}</Text>}

          <View style={styles.rowBetween}>
            <Text style={styles.inputLbl}>AWB / LR / Tracking ID *</Text>
            <TouchableOpacity onPress={handleGenerateAwb}>
              <Text style={styles.autoGenLink}>+ Auto-Generate AWB</Text>
            </TouchableOpacity>
          </View>
          <TextInput
            style={styles.input}
            value={trackingNo}
            onChangeText={setTrackingNo}
            autoCapitalize="characters"
            placeholder="e.g. SFX-8941203"
            placeholderTextColor={TOKENS.muted}
          />
          {!!errors.trackingNo && <Text style={styles.errText}>{errors.trackingNo}</Text>}

          <View style={styles.twoColRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLbl}>Vehicle Reg. No.</Text>
              <TextInput
                style={styles.input}
                value={vehicleNo}
                onChangeText={setVehicleNo}
                autoCapitalize="characters"
                placeholder="UP14AB1234"
                placeholderTextColor={TOKENS.muted}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.inputLbl}>Rider / Driver Name</Text>
              <TextInput
                style={styles.input}
                value={riderName}
                onChangeText={setRiderName}
                placeholder="e.g. Ramesh Kumar"
                placeholderTextColor={TOKENS.muted}
              />
            </View>
          </View>
        </View>

        {/* Manifest Items */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Package Contents ({items.length} SKU Lines)</Text>
          {items.length === 0 ? (
            <Text style={styles.emptyItemsTxt}>Dispatch linked to invoice {docNumber}.</Text>
          ) : (
            items.map((it, idx) => {
              const name = it.product?.name || it.productName || it.name || `Item ${idx + 1}`;
              const qty = Number(it.quantity ?? it.qty ?? it.q ?? 1);
              const lineTotal = Number(it.total ?? 0);
              return (
                <View key={it._id || idx} style={styles.itemRow}>
                  <View style={styles.qtyBadge}>
                    <Text style={styles.qtyBadgeTxt}>{qty}×</Text>
                  </View>
                  <Text style={styles.itemName} numberOfLines={1}>
                    {name}
                  </Text>
                  <Text style={styles.itemTotal}>{formatINR(lineTotal)}</Text>
                </View>
              );
            })
          )}
        </View>

        {/* Secondary Export Actions */}
        <View style={styles.secondaryActions}>
          <TouchableOpacity style={styles.outlineBtn} onPress={() => Share.share({ message: buildManifestText() })}>
            <Ionicons name="share-outline" size={16} color={TOKENS.forest} />
            <Text style={styles.outlineBtnTxt}>Share Manifest</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.outlineBtn} onPress={handleWhatsAppAwb}>
            <Ionicons name="logo-whatsapp" size={16} color="#16A34A" />
            <Text style={[styles.outlineBtnTxt, { color: '#16A34A' }]}>Send AWB Alert</Text>
          </TouchableOpacity>
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Bottom Primary Dispatch Bar */}
      <View style={styles.footerDock}>
        <TouchableOpacity
          style={[styles.primaryDispatchBtn, saving && { opacity: 0.7 }]}
          onPress={handleSaveDispatch}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator size="small" color={TOKENS.white} />
          ) : (
            <>
              <Ionicons name="paper-plane-outline" size={18} color={TOKENS.white} />
              <Text style={styles.primaryDispatchTxt}>
                {savedSuccess ? 'Update AWB & Tracking' : 'Confirm Courier Dispatch'}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </View>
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
  eyebrow: { fontSize: 9.5, fontWeight: '800', color: TOKENS.brand, letterSpacing: 0.7 },
  title: { fontSize: 17, fontWeight: '900', color: TOKENS.ink },
  codBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  codBadgeText: { fontSize: 11, fontWeight: '900' },
  scroll: { flex: 1 },
  content: { padding: 14, gap: 12 },
  card: {
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: TOKENS.line,
    gap: 10,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 14, fontWeight: '900', color: TOKENS.ink },
  liveTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: TOKENS.mintSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#16A34A' },
  liveTagTxt: { fontSize: 10, fontWeight: '800', color: TOKENS.forest },
  stepperWrap: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  stepItem: { flex: 1, alignItems: 'center', gap: 5 },
  stepCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleActive: { backgroundColor: TOKENS.brand, borderColor: TOKENS.brand },
  stepCircleCurrent: { backgroundColor: TOKENS.forest, borderColor: TOKENS.forest },
  stepLabel: { fontSize: 10, fontWeight: '600', color: TOKENS.muted, textAlign: 'center' },
  stepLabelActive: { color: TOKENS.forest, fontWeight: '800' },
  routeBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: TOKENS.surface,
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  partyName: { fontSize: 14.5, fontWeight: '800', color: TOKENS.ink },
  partySub: { fontSize: 12, color: TOKENS.secondary, marginTop: 2 },
  partyPhone: { fontSize: 12, fontWeight: '700', color: TOKENS.brand, marginTop: 3 },
  amtLbl: { fontSize: 10.5, color: TOKENS.muted, fontWeight: '600' },
  amtVal: { fontSize: 15, fontWeight: '900', color: TOKENS.ink },
  quickContactRow: { flexDirection: 'row', gap: 8 },
  quickContactBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 10,
    paddingVertical: 9,
  },
  quickContactTxt: { fontSize: 12, fontWeight: '800', color: TOKENS.forest },
  carrierGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  carrierChip: {
    width: '48%',
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 11,
    padding: 10,
  },
  carrierChipActive: { backgroundColor: TOKENS.forest, borderColor: TOKENS.forest },
  carrierName: { fontSize: 12.5, fontWeight: '800', color: TOKENS.ink },
  carrierNameActive: { color: TOKENS.white },
  carrierSub: { fontSize: 10.5, color: TOKENS.muted, marginTop: 2 },
  inputLbl: { fontSize: 12, fontWeight: '700', color: TOKENS.ink, marginTop: 4 },
  autoGenLink: { fontSize: 12, fontWeight: '800', color: TOKENS.brand },
  input: {
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: TOKENS.ink,
  },
  errText: { fontSize: 11.5, color: TOKENS.red },
  twoColRow: { flexDirection: 'row', gap: 10 },
  emptyItemsTxt: { fontSize: 12.5, color: TOKENS.muted },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2EF',
  },
  qtyBadge: {
    backgroundColor: TOKENS.mintSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
  },
  qtyBadgeTxt: { fontSize: 12, fontWeight: '800', color: TOKENS.forest },
  itemName: { flex: 1, fontSize: 13, fontWeight: '700', color: TOKENS.ink },
  itemTotal: { fontSize: 13, fontWeight: '800', color: TOKENS.ink },
  secondaryActions: { flexDirection: 'row', gap: 10 },
  outlineBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: TOKENS.white,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 12,
    paddingVertical: 12,
  },
  outlineBtnTxt: { fontSize: 12.5, fontWeight: '800', color: TOKENS.forest },
  footerDock: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: TOKENS.white,
    borderTopWidth: 1,
    borderTopColor: TOKENS.line,
    padding: 12,
    paddingBottom: 16,
  },
  primaryDispatchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: TOKENS.forest,
    borderRadius: 13,
    paddingVertical: 14,
  },
  primaryDispatchTxt: { fontSize: 14, fontWeight: '900', color: TOKENS.white },
});
