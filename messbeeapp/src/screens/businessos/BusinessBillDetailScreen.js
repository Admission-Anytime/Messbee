import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import {
  billingService,
  salesService,
} from '../../services/api';
import {
  downloadBillDocument,
  openBillPreviewScreen,
  sendBillImageInFullChat,
  shareBillSummary,
} from '../../utils/billShare';
import { validateForm } from '../../utils/validation';

const COLORS = {
  bg: '#F4F7F5',
  surface: '#FFFFFF',
  surfaceMuted: '#F8FAF8',
  border: '#E4ECE7',
  brandDark: '#0C3B2A',
  brand: '#135D3E',
  brandSoft: '#E5F3EC',
  text: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  amber: '#D97706',
  amberSoft: '#FEF3C7',
  blue: '#1D4ED8',
  blueSoft: '#DBEAFE',
  red: '#DC2626',
  redSoft: '#FEE2E2',
};

const formatCurrency = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0.00';
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const formatDate = (dateStr) => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const PAYMENT_MODES = ['UPI', 'Cash', 'Bank Transfer', 'Card', 'Cheque'];

export default function BusinessBillDetailScreen({ navigation, route }) {
  const { billType = 'sale', billId, billData: initialBill } = route.params || {};
  const isSale = billType === 'sale';

  const [loading, setLoading] = useState(isSale && !!billId);
  const [refreshing, setRefreshing] = useState(false);
  const [bill, setBill] = useState(initialBill || null);
  const [activeSection, setActiveSection] = useState('items'); // 'items' | 'tax' | 'timeline'

  // Payment recording modal
  const [payModalVisible, setPayModalVisible] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('UPI');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [payErrors, setPayErrors] = useState({});
  const [submittingPay, setSubmittingPay] = useState(false);

  const loadBillDetail = useCallback(async () => {
    if (!isSale || !billId) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const fresh = await salesService.getSale(billId);
      if (fresh) {
        setBill(fresh);
      }
    } catch (err) {
      console.warn('BusinessBillDetail load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [billId, isSale]);

  useEffect(() => {
    loadBillDetail();
  }, [loadBillDetail]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadBillDetail();
  }, [loadBillDetail]);

  const docNumber = useMemo(() => {
    if (!bill) return isSale ? 'Invoice' : 'Purchase Bill';
    return (
      bill.invoiceNumber ||
      bill.billNumber ||
      bill.referenceNumber ||
      `#${String(bill._id || bill.id || '').slice(-6).toUpperCase()}`
    );
  }, [bill, isSale]);

  const party = useMemo(() => {
    if (!bill) return { name: 'Walk-in Party', phone: '', email: '', gstin: '', address: '', id: null };
    if (isSale) {
      const c =
        bill.customer && typeof bill.customer === 'object'
          ? bill.customer
          : bill.customerId && typeof bill.customerId === 'object'
          ? bill.customerId
          : {};
      return {
        id: c._id || (typeof bill.customer === 'string' ? bill.customer : typeof bill.customerId === 'string' ? bill.customerId : null),
        name: bill.customerName || c.customerName || c.name || 'Walk-in Customer',
        phone: bill.customerPhone || c.mobile || c.phone || '',
        email: bill.customerEmail || c.email || '',
        gstin: bill.customerGstin || c.gstNumber || c.gstin || '',
        address: bill.billingAddress || c.address || '',
      };
    }
    const s =
      bill.supplier && typeof bill.supplier === 'object'
        ? bill.supplier
        : bill.supplierId && typeof bill.supplierId === 'object'
        ? bill.supplierId
        : {};
    return {
      id: s._id || (typeof bill.supplier === 'string' ? bill.supplier : typeof bill.supplierId === 'string' ? bill.supplierId : null),
      name: bill.supplierName || s.companyName || s.contactPerson || s.name || 'Supplier',
      phone: bill.supplierPhone || s.mobile || s.phone || '',
      email: bill.supplierEmail || s.email || '',
      gstin: bill.supplierGstin || s.gstNumber || s.gstin || '',
      address: s.address || '',
    };
  }, [bill, isSale]);

  const items = useMemo(() => {
    if (!bill) return [];
    if (Array.isArray(bill.items)) return bill.items;
    if (Array.isArray(bill.products)) return bill.products;
    return [];
  }, [bill]);

  const totals = useMemo(() => {
    if (!bill) {
      return { subtotal: 0, tax: 0, discount: 0, freight: 0, grandTotal: 0, paid: 0, balance: 0 };
    }
    const grandTotal = Number(bill.grandTotal ?? bill.totalAmount ?? bill.amount ?? 0);
    let computedTax = 0;
    let computedSub = 0;
    let computedDisc = 0;
    items.forEach((it) => {
      const qty = Number(it.quantity ?? it.qty ?? 1);
      const unitRate = Number(it.sellingPrice ?? it.unitPrice ?? it.price ?? it.purchasePrice ?? 0);
      const disc = Number(it.discount ?? 0);
      const gstPct = Number(it.gst ?? it.gstRate ?? it.taxRate ?? 0);
      const lineSub = Math.max(0, qty * unitRate - disc);
      computedSub += lineSub;
      computedDisc += disc;
      computedTax += (lineSub * gstPct) / 100;
    });
    const hasTopTax = bill.totalGst !== undefined || bill.taxAmount !== undefined || bill.gstAmount !== undefined;
    const tax = hasTopTax ? Number(bill.totalGst ?? bill.taxAmount ?? bill.gstAmount ?? 0) : Math.round(computedTax * 100) / 100;
    const subtotal =
      bill.subtotal !== undefined || bill.taxableAmount !== undefined
        ? Number(bill.subtotal ?? bill.taxableAmount ?? grandTotal)
        : computedSub > 0
        ? Math.round(computedSub * 100) / 100
        : grandTotal;
    const discount = Number(bill.totalDiscount ?? bill.discountAmount ?? computedDisc);
    const freight = Number(bill.freight ?? bill.freightCharges ?? bill.shippingCharges ?? 0);
    const paid = Number(
      bill.paidAmount ?? (String(bill.paymentStatus || '').toLowerCase() === 'paid' ? grandTotal : 0)
    );
    const balance = Math.max(0, grandTotal - paid);
    return { subtotal, tax, discount, freight, grandTotal, paid, balance };
  }, [bill, items]);

  const statusMeta = useMemo(() => {
    const raw = String(bill?.paymentStatus || bill?.status || 'Completed').toLowerCase();
    if (raw.includes('unpaid') || raw.includes('cancel') || raw.includes('overdue')) {
      return { label: bill?.paymentStatus || 'Unpaid', bg: COLORS.redSoft, color: COLORS.red };
    }
    if (raw.includes('partial') || raw.includes('pending')) {
      return {
        label: raw === 'partially_paid' ? 'Partially Paid' : bill?.paymentStatus || 'Pending',
        bg: COLORS.amberSoft,
        color: COLORS.amber,
      };
    }
    if (raw.includes('paid') || raw.includes('completed') || raw.includes('received') || raw.includes('verified')) {
      return { label: bill?.paymentStatus || 'Paid', bg: COLORS.brandSoft, color: COLORS.brand };
    }
    return { label: bill?.paymentStatus || bill?.status || 'Recorded', bg: COLORS.blueSoft, color: COLORS.blue };
  }, [bill]);

  const getShareOpts = () => ({
    isSale,
    docNumber,
    partyName: party.name,
    partyPhone: party.phone,
    items,
    subtotal: totals.subtotal,
    tax: totals.tax,
    grandTotal: totals.grandTotal,
    paidAmount: totals.paid,
    statusLabel: statusMeta.label,
    navigation,
  });

  const handleOpenPreview = () => {
    if (!bill) return;
    openBillPreviewScreen(bill._id || bill.id || billId, bill, getShareOpts());
  };

  const handleShareBill = async () => {
    if (!bill) return;
    await shareBillSummary(bill, getShareOpts());
  };

  const handleDownloadPdf = async () => {
    if (!bill) return;
    await downloadBillDocument(bill._id || bill.id || billId, bill, getShareOpts());
  };

  const handleWhatsAppShare = async () => {
    if (!bill) return;
    await sendBillImageInFullChat(bill._id || bill.id || billId, bill, {
      ...getShareOpts(),
      navigation,
    });
  };

  const openPaymentModal = () => {
    setPayAmount(String(totals.balance > 0 ? totals.balance.toFixed(2) : totals.grandTotal.toFixed(2)));
    setPayMode(bill?.paymentMode || 'UPI');
    setPayRef('');
    setPayNotes(`Payment for ${docNumber}`);
    setPayErrors({});
    setPayModalVisible(true);
  };

  const handleRecordPayment = async () => {
    const { isValid, errors } = validateForm({
      payAmount: {
        value: payAmount,
        required: true,
        number: true,
        min: 1,
        label: 'Payment Amount',
      },
      payNotes: {
        value: payNotes,
        required: true,
        minLength: 3,
        label: 'Payment Note',
      },
    });
    setPayErrors(errors);
    if (!isValid) return;

    setSubmittingPay(true);
    try {
      await billingService.createTransaction({
        type: isSale ? 'credit' : 'debit',
        amount: Number(payAmount),
        paymentMode: payMode,
        referenceNumber: payRef.trim(),
        desc: payNotes.trim(),
        description: payNotes.trim(),
        referenceId: bill?._id || bill?.id || billId,
        referenceType: isSale ? 'sale' : 'purchase',
      });
      setPayModalVisible(false);
      Alert.alert('Payment Recorded', `${formatCurrency(payAmount)} recorded via ${payMode}.`);
      loadBillDetail();
    } catch (err) {
      Alert.alert('Failed to Record', err?.response?.data?.message || err.message || 'Unable to record transaction.');
    } finally {
      setSubmittingPay(false);
    }
  };

  const handleOpenParty = () => {
    if (!party.id && !party.name) return;
    navigation.navigate('BusinessPartyDetail', {
      partyType: isSale ? 'customer' : 'supplier',
      partyId: party.id,
      partyData: party,
    });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => (payModalVisible ? setPayModalVisible(false) : navigation.goBack())}
        >
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerEyebrow}>
            {payModalVisible ? 'SETTLEMENT PAYMENT' : isSale ? 'SALES INVOICE' : 'PURCHASE BILL'}
          </Text>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {payModalVisible ? `Record Payment · ${docNumber}` : docNumber}
          </Text>
        </View>
        {!payModalVisible && (
          <>
            <TouchableOpacity style={styles.iconActionBtn} onPress={handleDownloadPdf}>
              <Ionicons name="download-outline" size={18} color={COLORS.brand} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconActionBtn} onPress={handleShareBill}>
              <Ionicons name="share-social-outline" size={18} color={COLORS.brand} />
            </TouchableOpacity>
          </>
        )}
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={COLORS.brand} />
          <Text style={styles.loaderText}>Loading document details...</Text>
        </View>
      ) : payModalVisible ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={styles.sectionCard}>
            <Text style={styles.inputLabel}>Amount (₹) *</Text>
            <TextInput
              style={styles.input}
              value={payAmount}
              onChangeText={setPayAmount}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor={COLORS.textMuted}
            />
            {!!payErrors.payAmount && <Text style={styles.errText}>{payErrors.payAmount}</Text>}

            <Text style={styles.inputLabel}>Payment Mode</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
              {PAYMENT_MODES.map((m) => (
                <TouchableOpacity
                  key={m}
                  style={[styles.modeChip, payMode === m && styles.modeChipActive]}
                  onPress={() => setPayMode(m)}
                >
                  <Text style={[styles.modeChipText, payMode === m && styles.modeChipTextActive]}>{m}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={styles.inputLabel}>Reference / UTR Number</Text>
            <TextInput
              style={styles.input}
              value={payRef}
              onChangeText={setPayRef}
              placeholder="Optional transaction ID"
              placeholderTextColor={COLORS.textMuted}
            />

            <Text style={styles.inputLabel}>Notes *</Text>
            <TextInput
              style={styles.input}
              value={payNotes}
              onChangeText={setPayNotes}
              placeholder="Payment description"
              placeholderTextColor={COLORS.textMuted}
            />
            {!!payErrors.payNotes && <Text style={styles.errText}>{payErrors.payNotes}</Text>}

            <TouchableOpacity
              style={[styles.submitBtn, submittingPay && { opacity: 0.7 }]}
              onPress={handleRecordPayment}
              disabled={submittingPay}
            >
              {submittingPay ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.submitBtnText}>Save Payment Transaction</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : !bill ? (
        <View style={styles.emptyWrap}>
          <Ionicons name="document-text-outline" size={44} color={COLORS.textMuted} />
          <Text style={styles.emptyTitle}>Document Not Found</Text>
          <Text style={styles.emptySub}>This bill may have been removed or is unavailable.</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brand} />}
          showsVerticalScrollIndicator={false}
        >
          {/* Hero Amount Card */}
          <View style={styles.heroCard}>
            <View style={styles.heroTop}>
              <View style={[styles.statusBadge, { backgroundColor: statusMeta.bg }]}>
                <Text style={[styles.statusBadgeText, { color: statusMeta.color }]}>{statusMeta.label}</Text>
              </View>
              <Text style={styles.heroDate}>
                {formatDate(bill.invoiceDate || bill.purchaseDate || bill.createdAt)}
              </Text>
            </View>
            <Text style={styles.heroLabel}>{isSale ? 'Invoice Grand Total' : 'Purchase Bill Total'}</Text>
            <Text style={styles.heroAmount}>{formatCurrency(totals.grandTotal)}</Text>
            <View style={styles.heroMetaRow}>
              <View style={styles.heroMetaItem}>
                <Text style={styles.heroMetaLabel}>Paid</Text>
                <Text style={styles.heroMetaVal}>{formatCurrency(totals.paid)}</Text>
              </View>
              <View style={styles.heroMetaDivider} />
              <View style={styles.heroMetaItem}>
                <Text style={styles.heroMetaLabel}>Balance Due</Text>
                <Text style={[styles.heroMetaVal, totals.balance > 0 && { color: '#FDE68A' }]}>
                  {formatCurrency(totals.balance)}
                </Text>
              </View>
              <View style={styles.heroMetaDivider} />
              <View style={styles.heroMetaItem}>
                <Text style={styles.heroMetaLabel}>Items</Text>
                <Text style={styles.heroMetaVal}>{items.length}</Text>
              </View>
            </View>
          </View>

          {/* Party Card */}
          <TouchableOpacity style={styles.partyCard} activeOpacity={0.85} onPress={handleOpenParty}>
            <View style={styles.partyAvatar}>
              <Ionicons name={isSale ? 'person-outline' : 'business-outline'} size={20} color={COLORS.brand} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.partyEyebrow}>{isSale ? 'BILL TO CUSTOMER' : 'SUPPLIER / VENDOR'}</Text>
              <Text style={styles.partyName}>{party.name}</Text>
              <Text style={styles.partySub}>
                {party.phone || party.email || 'Tap to view party ledger & history'}
              </Text>
              {!!party.gstin && <Text style={styles.partyGstin}>GSTIN: {party.gstin}</Text>}
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
          </TouchableOpacity>

          {/* Action Strip */}
          <View style={styles.actionRow}>
            <TouchableOpacity style={styles.actionTile} onPress={openPaymentModal}>
              <Ionicons name="wallet-outline" size={18} color={COLORS.brand} />
              <Text style={styles.actionTileText}>Pay</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionTile} onPress={handleDownloadPdf}>
              <Ionicons name="download-outline" size={18} color={COLORS.blue} />
              <Text style={styles.actionTileText}>Download PDF</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionTile} onPress={handleWhatsAppShare}>
              <Ionicons name="logo-whatsapp" size={18} color="#16A34A" />
              <Text style={styles.actionTileText}>WhatsApp</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionTile} onPress={handleOpenPreview}>
              <Ionicons name="document-text-outline" size={18} color={COLORS.brand} />
              <Text style={styles.actionTileText}>A4 Invoice</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionTile} onPress={handleShareBill}>
              <Ionicons name="share-social-outline" size={18} color={COLORS.amber} />
              <Text style={styles.actionTileText}>Share</Text>
            </TouchableOpacity>
          </View>

          {isSale && (
            <TouchableOpacity
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 7,
                backgroundColor: '#0F3D2E',
                borderRadius: 12,
                paddingVertical: 11,
                marginBottom: 12,
              }}
              onPress={() =>
                navigation.navigate('BusinessDispatch', {
                  orderId: bill._id || bill.id || billId,
                  docNumber,
                  partyName: party.name,
                  partyPhone: party.phone,
                  location: bill.warehouseId?.name || bill.warehouseName || 'Dispatch Hub',
                  amount: totals.grandTotal,
                  dispatchInfo: bill.dispatchInfo,
                  raw: bill,
                })
              }
            >
              <Ionicons name="car-outline" size={17} color="#FFFFFF" />
              <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '800' }}>
                {bill.dispatchInfo?.trackingNo
                  ? `Tracked: ${bill.dispatchInfo.courier} • ${bill.dispatchInfo.trackingNo}`
                  : 'Assign Courier & Dispatch Shipment'}
              </Text>
            </TouchableOpacity>
          )}

          {/* Segmented Section Tabs */}
          <View style={styles.segmentWrap}>
            {[
              { key: 'items', label: `Line Items (${items.length})` },
              { key: 'tax', label: 'Tax & Totals' },
              { key: 'timeline', label: 'Metadata' },
            ].map((tab) => {
              const active = activeSection === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                  onPress={() => setActiveSection(tab.key)}
                >
                  <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{tab.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {activeSection === 'items' && (
            <View style={styles.sectionCard}>
              {items.length === 0 ? (
                <Text style={styles.emptySectionText}>No line items recorded on this document.</Text>
              ) : (
                items.map((it, idx) => {
                  const name = it.productName || it.name || it.product?.name || it.productId?.name || `Item #${idx + 1}`;
                  const sku = it.sku || it.product?.sku || it.productId?.sku || '';
                  const qty = Number(it.quantity ?? it.qty ?? 1);
                  const unitPrice = Number(it.sellingPrice ?? it.unitPrice ?? it.price ?? it.purchasePrice ?? 0);
                  const gstRate = Number(it.gst ?? it.gstRate ?? it.taxRate ?? 0);
                  const lineTotal = Number(it.total ?? it.lineTotal ?? qty * unitPrice);
                  return (
                    <View
                      key={it._id || `${name}-${idx}`}
                      style={[styles.itemRow, idx === items.length - 1 && { borderBottomWidth: 0 }]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemName}>{name}</Text>
                        <Text style={styles.itemMeta}>
                          Qty {qty} × {formatCurrency(unitPrice)}
                          {gstRate > 0 ? ` • GST ${gstRate}%` : ''}
                          {sku ? ` • ${sku}` : ''}
                        </Text>
                      </View>
                      <Text style={styles.itemTotal}>{formatCurrency(lineTotal)}</Text>
                    </View>
                  );
                })
              )}
            </View>
          )}

          {activeSection === 'tax' && (
            <View style={styles.sectionCard}>
              <View style={styles.summaryLine}>
                <Text style={styles.summaryLabel}>Taxable Subtotal</Text>
                <Text style={styles.summaryVal}>{formatCurrency(totals.subtotal)}</Text>
              </View>
              <View style={styles.summaryLine}>
                <Text style={styles.summaryLabel}>Discount</Text>
                <Text style={[styles.summaryVal, { color: COLORS.red }]}>
                  -{formatCurrency(totals.discount)}
                </Text>
              </View>
              <View style={styles.summaryLine}>
                <Text style={styles.summaryLabel}>GST / Tax ({bill.taxType || 'Standard'})</Text>
                <Text style={styles.summaryVal}>{formatCurrency(totals.tax)}</Text>
              </View>
              {totals.freight > 0 && (
                <View style={styles.summaryLine}>
                  <Text style={styles.summaryLabel}>Freight / Shipping</Text>
                  <Text style={styles.summaryVal}>{formatCurrency(totals.freight)}</Text>
                </View>
              )}
              <View style={[styles.summaryLine, styles.summaryGrandRow]}>
                <Text style={styles.summaryGrandLabel}>Grand Total</Text>
                <Text style={styles.summaryGrandVal}>{formatCurrency(totals.grandTotal)}</Text>
              </View>
            </View>
          )}

          {activeSection === 'timeline' && (
            <View style={styles.sectionCard}>
              <View style={styles.summaryLine}>
                <Text style={styles.summaryLabel}>Document Number</Text>
                <Text style={styles.summaryVal}>{docNumber}</Text>
              </View>
              <View style={styles.summaryLine}>
                <Text style={styles.summaryLabel}>Payment Mode</Text>
                <Text style={styles.summaryVal}>{bill.paymentMode || 'Not specified'}</Text>
              </View>
              <View style={styles.summaryLine}>
                <Text style={styles.summaryLabel}>Place of Supply</Text>
                <Text style={styles.summaryVal}>{bill.placeOfSupply || '—'}</Text>
              </View>
              <View style={styles.summaryLine}>
                <Text style={styles.summaryLabel}>Warehouse / Branch</Text>
                <Text style={styles.summaryVal}>
                  {bill.warehouseId?.name || bill.warehouseName || 'Primary'}
                </Text>
              </View>
              <View style={[styles.summaryLine, { borderBottomWidth: 0 }]}>
                <Text style={styles.summaryLabel}>Notes</Text>
                <Text style={[styles.summaryVal, { maxWidth: '60%', textAlign: 'right' }]}>
                  {bill.notes || bill.remarks || '—'}
                </Text>
              </View>
            </View>
          )}

          <View style={{ height: 32 }} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 12,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleWrap: { flex: 1 },
  headerEyebrow: { fontSize: 10, fontWeight: '800', color: COLORS.brand, letterSpacing: 0.8 },
  headerTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  iconActionBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: COLORS.textMuted },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  emptySub: { fontSize: 13, color: COLORS.textMuted, textAlign: 'center' },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, gap: 14 },
  heroCard: {
    backgroundColor: COLORS.brandDark,
    borderRadius: 20,
    padding: 18,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  statusBadgeText: { fontSize: 11, fontWeight: '800' },
  heroDate: { fontSize: 12, color: '#A7F3D0', fontWeight: '600' },
  heroLabel: { fontSize: 12, color: '#D1FAE5', fontWeight: '600' },
  heroAmount: { fontSize: 30, fontWeight: '900', color: '#FFFFFF', marginTop: 4, marginBottom: 16 },
  heroMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    padding: 12,
  },
  heroMetaItem: { flex: 1, alignItems: 'center' },
  heroMetaDivider: { width: 1, height: 24, backgroundColor: 'rgba(255,255,255,0.16)' },
  heroMetaLabel: { fontSize: 11, color: '#A7F3D0' },
  heroMetaVal: { fontSize: 14, fontWeight: '800', color: '#FFFFFF', marginTop: 2 },
  partyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 12,
  },
  partyAvatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: COLORS.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  partyEyebrow: { fontSize: 10, fontWeight: '800', color: COLORS.textMuted, letterSpacing: 0.6 },
  partyName: { fontSize: 15, fontWeight: '800', color: COLORS.text, marginTop: 2 },
  partySub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  partyGstin: { fontSize: 11, fontWeight: '700', color: COLORS.brand, marginTop: 3 },
  actionRow: { flexDirection: 'row', gap: 10 },
  actionTile: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  actionTileText: { fontSize: 11.5, fontWeight: '700', color: COLORS.text, textAlign: 'center' },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  segmentBtn: { flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center' },
  segmentBtnActive: { backgroundColor: COLORS.brandSoft },
  segmentText: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  segmentTextActive: { color: COLORS.brandDark },
  sectionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptySectionText: { fontSize: 13, color: COLORS.textMuted, textAlign: 'center', paddingVertical: 18 },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 10,
  },
  itemName: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  itemMeta: { fontSize: 12, color: COLORS.textMuted, marginTop: 3 },
  itemTotal: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  summaryLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  summaryLabel: { fontSize: 13, color: COLORS.textSecondary, fontWeight: '600' },
  summaryVal: { fontSize: 13.5, color: COLORS.text, fontWeight: '700' },
  summaryGrandRow: { borderBottomWidth: 0, paddingTop: 12 },
  summaryGrandLabel: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  summaryGrandVal: { fontSize: 16, fontWeight: '900', color: COLORS.brand },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 28,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  inputLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, marginBottom: 6, marginTop: 6 },
  input: {
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.text,
  },
  errText: { fontSize: 11.5, color: COLORS.red, marginTop: 4 },
  modeChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    marginRight: 8,
  },
  modeChipActive: { backgroundColor: COLORS.brandSoft, borderColor: COLORS.brand },
  modeChipText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  modeChipTextActive: { color: COLORS.brandDark },
  submitBtn: {
    backgroundColor: COLORS.brand,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 18,
  },
  submitBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
