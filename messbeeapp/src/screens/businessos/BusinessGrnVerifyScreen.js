import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { businessOsService } from '../../services/api';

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
};

const formatINR = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

export default function BusinessGrnVerifyScreen({ navigation, route }) {
  const params = route.params || {};
  const purchase = params.purchase || params.raw || {};
  const purchaseId = params.purchaseId || purchase._id || purchase.id || '';
  const code = params.code || purchase.billNumber || purchase.invoiceNumber || 'GRN';
  const supplierName =
    params.supplierName || purchase.supplierName || purchase.supplier?.companyName || 'Supplier';
  const location = params.location || purchase.warehouse?.name || 'Main Warehouse';
  const amount = Number(params.amount ?? purchase.grandTotal ?? purchase.totalAmount ?? 0);
  const alreadyVerified =
    Boolean(params.verified) || String(purchase.status || '').toLowerCase() === 'verified';

  const items = useMemo(() => {
    if (Array.isArray(purchase.products) && purchase.products.length > 0) return purchase.products;
    if (Array.isArray(purchase.items) && purchase.items.length > 0) return purchase.items;
    return [];
  }, [purchase.items, purchase.products]);

  const [qtyChecked, setQtyChecked] = useState(alreadyVerified);
  const [qualityChecked, setQualityChecked] = useState(alreadyVerified);
  const [verifying, setVerifying] = useState(false);
  const [verifiedDone, setVerifiedDone] = useState(alreadyVerified);

  const handleConfirmGrn = async () => {
    if (!qtyChecked || !qualityChecked) {
      Alert.alert(
        'Complete Inspection',
        'Please toggle both Physical Count and Packaging checks before posting stock.'
      );
      return;
    }
    if (!purchaseId || verifying) return;
    setVerifying(true);
    try {
      await businessOsService.verifyPurchaseGrn(purchaseId);
      setVerifiedDone(true);
      Alert.alert(
        'GRN Verified',
        `${code} stock quantities have been added to ${location}.`,
        [{ text: 'Back to Logistics', onPress: () => navigation.goBack() }]
      );
    } catch (err) {
      Alert.alert('Verification Failed', err?.response?.data?.message || err.message || 'Could not verify GRN.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={TOKENS.ink} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>INWARD GOODS RECEIPT (GRN)</Text>
          <Text style={styles.title} numberOfLines={1}>
            {code}
          </Text>
        </View>
        <View
          style={[
            styles.badge,
            { backgroundColor: verifiedDone ? TOKENS.mintSoft : TOKENS.amberSoft },
          ]}
        >
          <Text style={[styles.badgeTxt, { color: verifiedDone ? TOKENS.forest : TOKENS.amber }]}>
            {verifiedDone ? 'VERIFIED' : 'AWAITING COUNT'}
          </Text>
        </View>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Supplier &amp; Receiving Bay</Text>
          <View style={styles.infoRow}>
            <Text style={styles.infoLbl}>Supplier</Text>
            <Text style={styles.infoVal}>{supplierName}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLbl}>Destination Branch</Text>
            <Text style={styles.infoVal}>{location}</Text>
          </View>
          <View style={[styles.infoRow, { borderBottomWidth: 0 }]}>
            <Text style={styles.infoLbl}>Bill Value</Text>
            <Text style={[styles.infoVal, { color: TOKENS.forest, fontSize: 15 }]}>
              {formatINR(amount)}
            </Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Expected Stock Items ({items.length})</Text>
          {items.length === 0 ? (
            <Text style={styles.emptyTxt}>No SKU items listed on purchase bill.</Text>
          ) : (
            items.map((it, idx) => {
              const name = it.product?.name || it.productName || it.name || `SKU #${idx + 1}`;
              const qty = Number(it.quantity ?? it.qty ?? 1);
              const rate = Number(it.purchasePrice ?? it.unitPrice ?? it.price ?? 0);
              return (
                <View key={it._id || idx} style={styles.itemRow}>
                  <View style={styles.qtyChip}>
                    <Text style={styles.qtyChipTxt}>{qty} units</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName} numberOfLines={1}>
                      {name}
                    </Text>
                    <Text style={styles.itemSub}>Rate: {formatINR(rate)}</Text>
                  </View>
                  <Text style={styles.itemTotal}>{formatINR(it.total ?? qty * rate)}</Text>
                </View>
              );
            })
          )}
        </View>

        {!verifiedDone && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Physical Receiving Checklist</Text>
            <View style={styles.checkRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.checkTitle}>Physical Quantity Count Matched</Text>
                <Text style={styles.checkSub}>All cartons and SKU quantities match the supplier bill.</Text>
              </View>
              <Switch
                value={qtyChecked}
                onValueChange={setQtyChecked}
                trackColor={{ false: '#CBD5E1', true: '#10B981' }}
                thumbColor="#FFFFFF"
              />
            </View>
            <View style={[styles.checkRow, { borderBottomWidth: 0 }]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.checkTitle}>Packaging &amp; Quality Inspected</Text>
                <Text style={styles.checkSub}>No transit damage, leakage, or expired stock found.</Text>
              </View>
              <Switch
                value={qualityChecked}
                onValueChange={setQualityChecked}
                trackColor={{ false: '#CBD5E1', true: '#10B981' }}
                thumbColor="#FFFFFF"
              />
            </View>
          </View>
        )}

        <TouchableOpacity
          style={styles.billLinkBtn}
          onPress={() =>
            navigation.navigate('BusinessBillDetail', {
              billType: 'purchase',
              billId: purchaseId,
              billData: purchase,
            })
          }
        >
          <Ionicons name="document-text-outline" size={16} color={TOKENS.forest} />
          <Text style={styles.billLinkTxt}>Open Full Purchase Bill &amp; PDF</Text>
        </TouchableOpacity>

        <View style={{ height: 100 }} />
      </ScrollView>

      {!verifiedDone && (
        <View style={styles.dock}>
          <TouchableOpacity
            style={[styles.confirmBtn, verifying && { opacity: 0.7 }]}
            onPress={handleConfirmGrn}
            disabled={verifying}
          >
            {verifying ? (
              <ActivityIndicator size="small" color={TOKENS.white} />
            ) : (
              <>
                <Ionicons name="checkmark-done-outline" size={19} color={TOKENS.white} />
                <Text style={styles.confirmBtnTxt}>Verify Physical GRN &amp; Add Stock</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      )}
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
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  badgeTxt: { fontSize: 10.5, fontWeight: '800' },
  scroll: { flex: 1 },
  content: { padding: 14, gap: 12 },
  card: {
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: TOKENS.line,
    gap: 8,
  },
  cardTitle: { fontSize: 14, fontWeight: '900', color: TOKENS.ink },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2EF',
  },
  infoLbl: { fontSize: 12.5, color: TOKENS.muted, fontWeight: '600' },
  infoVal: { fontSize: 13, color: TOKENS.ink, fontWeight: '800' },
  emptyTxt: { fontSize: 12.5, color: TOKENS.muted },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2EF',
  },
  qtyChip: {
    backgroundColor: TOKENS.mintSoft,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  qtyChipTxt: { fontSize: 11.5, fontWeight: '800', color: TOKENS.forest },
  itemName: { fontSize: 13, fontWeight: '700', color: TOKENS.ink },
  itemSub: { fontSize: 11, color: TOKENS.muted },
  itemTotal: { fontSize: 13, fontWeight: '800', color: TOKENS.ink },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2EF',
  },
  checkTitle: { fontSize: 13, fontWeight: '700', color: TOKENS.ink },
  checkSub: { fontSize: 11.5, color: TOKENS.muted, marginTop: 2 },
  billLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: TOKENS.white,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 12,
    paddingVertical: 13,
  },
  billLinkTxt: { fontSize: 13, fontWeight: '800', color: TOKENS.forest },
  dock: {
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
  confirmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: TOKENS.amber,
    borderRadius: 13,
    paddingVertical: 14,
  },
  confirmBtnTxt: { fontSize: 14, fontWeight: '900', color: TOKENS.white },
});
