import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { businessOsService, settingsService } from '../../services/api';
import { sendBillImageInFullChat, shareBillOnWhatsApp, shareBillSummary } from '../../utils/billShare';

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
  if (Number.isNaN(num)) return '₹0.00';
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const formatDate = (val) => {
  const d = val ? new Date(val) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

export default function BusinessBillPreviewScreen({ navigation, route }) {
  const params = route.params || {};
  const bill = params.bill || {};
  const billId = params.billId || bill._id || bill.id || '';
  const isSale = params.isSale !== false;
  const docNumber =
    params.docNumber || bill.invoiceNumber || bill.billNumber || String(billId || 'BILL').slice(-8).toUpperCase();
  const billType = isSale ? 'sales' : 'purchase';

  const [company, setCompany] = useState({
    name: params.sellerName || '',
    gstin: params.sellerGstin || '',
    phone: params.sellerPhone || '',
    address: params.sellerAddress || '',
  });
  const [imageUri, setImageUri] = useState('');
  const [imageOk, setImageOk] = useState(false);
  const [viewMode, setViewMode] = useState('sheet'); // 'sheet' | 'png'
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [sendingWa, setSendingWa] = useState(false);

  const items = useMemo(() => {
    if (Array.isArray(params.items) && params.items.length > 0) return params.items;
    if (Array.isArray(bill.lineItems) && bill.lineItems.length > 0) return bill.lineItems;
    if (Array.isArray(bill.products) && bill.products.length > 0) return bill.products;
    if (Array.isArray(bill.items) && bill.items.length > 0) return bill.items;
    return [];
  }, [bill.items, bill.lineItems, bill.products, params.items]);

  const totals = useMemo(() => {
    const grandTotal = Number(params.grandTotal ?? bill.grandTotal ?? bill.totalAmount ?? 0);
    const paidAmount = Number(
      params.paidAmount ??
        bill.paidAmount ??
        (String(bill.paymentStatus || '').toLowerCase() === 'paid' ? grandTotal : 0)
    );
    const balance = Math.max(0, grandTotal - paidAmount);
    const subtotal = Number(params.subtotal ?? bill.subtotal ?? bill.taxableAmount ?? grandTotal);
    const tax = Number(params.tax ?? bill.totalGst ?? bill.gstAmount ?? bill.taxAmount ?? 0);
    const discount = Number(params.discount ?? bill.totalDiscount ?? bill.discountAmount ?? 0);
    return { grandTotal, paidAmount, balance, subtotal, tax, discount };
  }, [bill, params]);

  const party = useMemo(
    () => ({
      name:
        params.partyName ||
        (isSale
          ? bill.customerName || bill.customer?.customerName || 'Walk-in Customer'
          : bill.supplierName || bill.supplier?.companyName || 'Supplier'),
      phone:
        params.partyPhone ||
        bill.customerPhone ||
        bill.customer?.mobile ||
        bill.supplier?.mobile ||
        '',
      gstin: bill.customer?.gstNumber || bill.supplier?.gstNumber || '',
      address: bill.customer?.address || bill.supplier?.address || '',
    }),
    [bill, isSale, params.partyName, params.partyPhone]
  );

  const statusLabel =
    params.statusLabel ||
    (totals.balance === 0 ? 'PAID' : totals.paidAmount > 0 ? 'PARTIALLY PAID' : 'UNPAID');

  useEffect(() => {
    settingsService
      .getSettings()
      .then((res) => {
        const s = res?.data || res || {};
        setCompany((prev) => ({
          name: prev.name || s.businessName || s.billing?.companyName || 'MessBee Business',
          gstin: prev.gstin || s.gstin || s.billing?.gstin || '',
          phone: prev.phone || s.phone || s.billing?.phone || '',
          address: prev.address || s.address || s.billing?.address || '',
        }));
      })
      .catch(() => {});

    if (billId) {
      businessOsService
        .getBillImageUrl(billId, billType)
        .then((u) => {
          if (u) setImageUri(u);
        })
        .catch(() => {});
    }
  }, [billId, billType]);

  const shareOpts = {
    isSale,
    docNumber,
    partyName: party.name,
    partyPhone: party.phone,
    items,
    subtotal: totals.subtotal,
    tax: totals.tax,
    grandTotal: totals.grandTotal,
    paidAmount: totals.paidAmount,
    statusLabel,
    navigation,
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      if (billId) {
        const available = await businessOsService.checkBillPdfAvailable(billId, billType);
        if (available) {
          const pdfUrl = await businessOsService.getBillPdfUrl(billId, billType);
          await Linking.openURL(pdfUrl);
          return;
        }
      }
      Alert.alert(
        'PDF Endpoint Not Active on Host',
        'Your current API host returned unavailable for raw PDF stream. Sharing the formatted Tax Invoice copy directly instead.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Share Formatted Bill', onPress: () => shareBillSummary(bill, shareOpts) },
        ]
      );
    } catch (err) {
      Alert.alert('Download Error', err?.message || 'Could not launch PDF downloader.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleSendWhatsAppChat = async () => {
    setSendingWa(true);
    try {
      await sendBillImageInFullChat(billId, bill, shareOpts);
    } finally {
      setSendingWa(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={TOKENS.ink} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>{isSale ? 'TAX INVOICE SHEET' : 'PURCHASE BILL SHEET'}</Text>
          <Text style={styles.title} numberOfLines={1}>
            {docNumber}
          </Text>
        </View>
        {!!imageUri && (
          <View style={styles.toggleRow}>
            <TouchableOpacity
              style={[styles.toggleBtn, viewMode === 'sheet' && styles.toggleBtnActive]}
              onPress={() => setViewMode('sheet')}
            >
              <Text style={[styles.toggleTxt, viewMode === 'sheet' && styles.toggleTxtActive]}>A4</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.toggleBtn, viewMode === 'png' && styles.toggleBtnActive]}
              onPress={() => setViewMode('png')}
            >
              <Text style={[styles.toggleTxt, viewMode === 'png' && styles.toggleTxtActive]}>PNG</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {viewMode === 'png' && !!imageUri ? (
          <View style={styles.pngCard}>
            <Image
              source={{ uri: imageUri }}
              style={styles.pngImg}
              resizeMode="contain"
              onLoad={() => setImageOk(true)}
              onError={() => {
                setImageOk(false);
                setViewMode('sheet');
              }}
            />
            {!imageOk && (
              <Text style={styles.pngHint}>Loading invoice image preview from server...</Text>
            )}
          </View>
        ) : (
          <View style={styles.invoicePaper}>
            {/* Top Seller Header */}
            <View style={styles.paperBanner}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sellerName}>{company.name || 'MessBee Business'}</Text>
                <Text style={styles.sellerSub}>
                  {isSale ? 'TAX INVOICE / ORIGINAL RECIPIENT' : 'PURCHASE VOUCHER'}
                </Text>
                {!!company.gstin && <Text style={styles.sellerMeta}>GSTIN: {company.gstin}</Text>}
                {!!company.phone && <Text style={styles.sellerMeta}>Ph: {company.phone}</Text>}
                {!!company.address && <Text style={styles.sellerMeta}>{company.address}</Text>}
              </View>
              <View style={styles.docBadge}>
                <Text style={styles.docBadgeCode}>{docNumber}</Text>
                <Text style={styles.docBadgeDate}>
                  {formatDate(bill.salesDate || bill.purchaseDate || bill.createdAt)}
                </Text>
              </View>
            </View>

            {/* Party + Payment Info */}
            <View style={styles.partyStrip}>
              <View style={{ flex: 1 }}>
                <Text style={styles.stripLbl}>{isSale ? 'BILL TO' : 'SUPPLIER'}</Text>
                <Text style={styles.partyTitle}>{party.name}</Text>
                {!!party.phone && party.phone !== '0000000000' && (
                  <Text style={styles.partyMeta}>Mobile: {party.phone}</Text>
                )}
                {!!party.gstin && <Text style={styles.partyMeta}>GSTIN: {party.gstin}</Text>}
                {!!party.address && <Text style={styles.partyMeta}>{party.address}</Text>}
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <View
                  style={[
                    styles.statusPill,
                    { backgroundColor: totals.balance === 0 ? TOKENS.mintSoft : TOKENS.amberSoft },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusPillText,
                      { color: totals.balance === 0 ? TOKENS.forest : TOKENS.amber },
                    ]}
                  >
                    {statusLabel}
                  </Text>
                </View>
                <Text style={styles.modeText}>Mode: {bill.paymentMode || 'Cash'}</Text>
              </View>
            </View>

            {/* Table Header */}
            <View style={styles.tableHead}>
              <Text style={[styles.thCell, { flex: 2.2 }]}>ITEM / SKU</Text>
              <Text style={[styles.thCell, { flex: 0.7, textAlign: 'right' }]}>QTY</Text>
              <Text style={[styles.thCell, { flex: 1.1, textAlign: 'right' }]}>RATE</Text>
              <Text style={[styles.thCell, { flex: 1.2, textAlign: 'right' }]}>TOTAL</Text>
            </View>

            {items.length === 0 ? (
              <View style={styles.emptyRow}>
                <Text style={styles.emptyRowTxt}>Summary document ({formatINR(totals.grandTotal)})</Text>
              </View>
            ) : (
              items.map((it, idx) => {
                const name =
                  it.name || it.productName || it.product?.name || it.productId?.name || `Item #${idx + 1}`;
                const qty = Number(it.q ?? it.quantity ?? it.qty ?? 1);
                const rate = Number(it.rate ?? it.sellingPrice ?? it.purchasePrice ?? it.unitPrice ?? 0);
                const gst = Number(it.gstPct ?? it.gst ?? it.gstRate ?? 0);
                const total = Number(it.total ?? it.lineTotal ?? qty * rate);
                return (
                  <View key={it._id || idx} style={styles.tableRow}>
                    <View style={{ flex: 2.2, paddingRight: 6 }}>
                      <Text style={styles.tdName} numberOfLines={2}>
                        {idx + 1}. {name}
                      </Text>
                      {gst > 0 && <Text style={styles.tdSub}>GST {gst}%</Text>}
                    </View>
                    <Text style={[styles.tdCell, { flex: 0.7, textAlign: 'right' }]}>{qty}</Text>
                    <Text style={[styles.tdCell, { flex: 1.1, textAlign: 'right' }]}>
                      {rate.toFixed(0)}
                    </Text>
                    <Text style={[styles.tdVal, { flex: 1.2, textAlign: 'right' }]}>
                      ₹{total.toFixed(2)}
                    </Text>
                  </View>
                );
              })
            )}

            {/* Totals Block */}
            <View style={styles.totalsBox}>
              <View style={styles.totLine}>
                <Text style={styles.totLbl}>Taxable Subtotal</Text>
                <Text style={styles.totVal}>{formatINR(totals.subtotal)}</Text>
              </View>
              {totals.discount > 0 && (
                <View style={styles.totLine}>
                  <Text style={styles.totLbl}>Discount</Text>
                  <Text style={[styles.totVal, { color: TOKENS.brand }]}>
                    - {formatINR(totals.discount)}
                  </Text>
                </View>
              )}
              <View style={styles.totLine}>
                <Text style={styles.totLbl}>GST / Tax</Text>
                <Text style={styles.totVal}>{formatINR(totals.tax)}</Text>
              </View>
              <View style={styles.grandDivider} />
              <View style={styles.totLine}>
                <Text style={styles.grandLbl}>GRAND TOTAL</Text>
                <Text style={styles.grandVal}>{formatINR(totals.grandTotal)}</Text>
              </View>
              <View style={styles.totLine}>
                <Text style={styles.totLbl}>Paid</Text>
                <Text style={styles.totVal}>{formatINR(totals.paidAmount)}</Text>
              </View>
              <View style={styles.totLine}>
                <Text style={[styles.totLbl, totals.balance > 0 && { color: TOKENS.amber, fontWeight: '800' }]}>
                  Balance Due
                </Text>
                <Text style={[styles.totVal, totals.balance > 0 && { color: TOKENS.amber }]}>
                  {formatINR(totals.balance)}
                </Text>
              </View>
            </View>

            {!!bill.notes && (
              <View style={styles.notesBox}>
                <Text style={styles.notesLbl}>Remarks: </Text>
                <Text style={styles.notesTxt}>{bill.notes}</Text>
              </View>
            )}

            <View style={styles.signRow}>
              <Text style={styles.signLeft}>Generated via MessBee Business OS</Text>
              <Text style={styles.signRight}>Authorized Signatory</Text>
            </View>
          </View>
        )}

        <View style={{ height: 110 }} />
      </ScrollView>

      {/* Bottom Export Dock */}
      <View style={styles.dock}>
        <TouchableOpacity
          style={[styles.dockWaBtn, sendingWa && { opacity: 0.7 }]}
          onPress={handleSendWhatsAppChat}
          disabled={sendingWa}
        >
          {sendingWa ? (
            <ActivityIndicator size="small" color={TOKENS.white} />
          ) : (
            <Ionicons name="logo-whatsapp" size={18} color={TOKENS.white} />
          )}
          <Text style={styles.dockWaTxt}>WhatsApp Image</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.dockPdfBtn, downloadingPdf && { opacity: 0.7 }]}
          onPress={handleDownloadPdf}
          disabled={downloadingPdf}
        >
          {downloadingPdf ? (
            <ActivityIndicator size="small" color={TOKENS.white} />
          ) : (
            <Ionicons name="download-outline" size={18} color={TOKENS.white} />
          )}
          <Text style={styles.dockPdfTxt}>Download PDF</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.dockShareBtn}
          onPress={() => shareBillOnWhatsApp(bill, { ...shareOpts, billId })}
        >
          <Ionicons name="share-social-outline" size={18} color={TOKENS.forest} />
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
  eyebrow: { fontSize: 10, fontWeight: '800', color: TOKENS.brand, letterSpacing: 0.7 },
  title: { fontSize: 17, fontWeight: '900', color: TOKENS.ink },
  toggleRow: {
    flexDirection: 'row',
    backgroundColor: TOKENS.surface,
    borderRadius: 10,
    padding: 3,
    borderWidth: 1,
    borderColor: TOKENS.line,
  },
  toggleBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  toggleBtnActive: { backgroundColor: TOKENS.forest },
  toggleTxt: { fontSize: 11.5, fontWeight: '800', color: TOKENS.ink },
  toggleTxtActive: { color: TOKENS.white },
  scroll: { flex: 1 },
  content: { padding: 14 },
  pngCard: {
    backgroundColor: TOKENS.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: TOKENS.line,
    padding: 10,
    alignItems: 'center',
  },
  pngImg: { width: '100%', height: 480, borderRadius: 8 },
  pngHint: { fontSize: 12, color: TOKENS.muted, marginTop: 8 },
  invoicePaper: {
    backgroundColor: TOKENS.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: TOKENS.line,
    overflow: 'hidden',
  },
  paperBanner: {
    backgroundColor: TOKENS.forest,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  sellerName: { fontSize: 17, fontWeight: '900', color: TOKENS.white },
  sellerSub: { fontSize: 10.5, fontWeight: '800', color: '#A7F3D0', marginTop: 3 },
  sellerMeta: { fontSize: 11, color: '#D1FAE5', marginTop: 2 },
  docBadge: {
    backgroundColor: TOKENS.brand,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  docBadgeCode: { fontSize: 12.5, fontWeight: '900', color: TOKENS.white },
  docBadgeDate: { fontSize: 10.5, color: '#D1FAE5', marginTop: 2 },
  partyStrip: {
    padding: 14,
    backgroundColor: '#F8FAF9',
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  stripLbl: { fontSize: 10, fontWeight: '800', color: TOKENS.muted, letterSpacing: 0.6 },
  partyTitle: { fontSize: 15, fontWeight: '800', color: TOKENS.ink, marginTop: 2 },
  partyMeta: { fontSize: 11.5, color: TOKENS.secondary, marginTop: 2 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  statusPillText: { fontSize: 11, fontWeight: '800' },
  modeText: { fontSize: 11.5, fontWeight: '700', color: TOKENS.secondary, marginTop: 6 },
  tableHead: {
    flexDirection: 'row',
    backgroundColor: TOKENS.mintSoft,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  thCell: { fontSize: 10.5, fontWeight: '900', color: TOKENS.forest },
  emptyRow: { padding: 18, alignItems: 'center' },
  emptyRowTxt: { fontSize: 12.5, color: TOKENS.muted },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2EF',
  },
  tdName: { fontSize: 12.5, fontWeight: '700', color: TOKENS.ink },
  tdSub: { fontSize: 10.5, color: TOKENS.muted, marginTop: 1 },
  tdCell: { fontSize: 12, color: TOKENS.secondary, fontWeight: '600' },
  tdVal: { fontSize: 12.5, color: TOKENS.ink, fontWeight: '800' },
  totalsBox: { padding: 14, gap: 6, backgroundColor: '#FCFEFD' },
  totLine: { flexDirection: 'row', justifyContent: 'space-between' },
  totLbl: { fontSize: 12, color: TOKENS.secondary, fontWeight: '600' },
  totVal: { fontSize: 12.5, color: TOKENS.ink, fontWeight: '700' },
  grandDivider: { height: 1, backgroundColor: TOKENS.line, marginVertical: 4 },
  grandLbl: { fontSize: 14, fontWeight: '900', color: TOKENS.ink },
  grandVal: { fontSize: 16, fontWeight: '900', color: TOKENS.forest },
  notesBox: {
    flexDirection: 'row',
    paddingHorizontal: 14,
    paddingBottom: 10,
  },
  notesLbl: { fontSize: 11.5, fontWeight: '800', color: TOKENS.ink },
  notesTxt: { flex: 1, fontSize: 11.5, color: TOKENS.secondary },
  signRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: TOKENS.line,
    backgroundColor: '#F8FAF9',
  },
  signLeft: { fontSize: 10.5, color: TOKENS.muted },
  signRight: { fontSize: 11, fontWeight: '800', color: TOKENS.ink },
  dock: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    paddingBottom: 16,
    backgroundColor: TOKENS.white,
    borderTopWidth: 1,
    borderTopColor: TOKENS.line,
  },
  dockWaBtn: {
    flex: 1.2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#16A34A',
    borderRadius: 12,
    paddingVertical: 13,
  },
  dockWaTxt: { fontSize: 13, fontWeight: '800', color: TOKENS.white },
  dockPdfBtn: {
    flex: 1.1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: TOKENS.forest,
    borderRadius: 12,
    paddingVertical: 13,
  },
  dockPdfTxt: { fontSize: 13, fontWeight: '800', color: TOKENS.white },
  dockShareBtn: {
    width: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: TOKENS.mintSoft,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: TOKENS.line,
  },
});
