import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import {
  purchaseService,
  salesService,
  tenantSettingsService,
} from '../../services/api';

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
};

const formatCurrency = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0.00';
  return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export default function BusinessTaxComplianceScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('output'); // 'output' | 'input'
  const [period, setPeriod] = useState('all'); // 'month' | 'prev_month' | 'all'

  const [gstin, setGstin] = useState('');
  const [businessName, setBusinessName] = useState('MessBee Business');
  const [sales, setSales] = useState([]);
  const [purchases, setPurchases] = useState([]);

  const loadTax = useCallback(async () => {
    try {
      const [settings, sls, purs] = await Promise.all([
        tenantSettingsService.getSettings(),
        salesService.getSales('', 1, 100),
        purchaseService.getPurchases(1, 100),
      ]);
      setGstin(settings?.gstin || settings?.gstNumber || '');
      setBusinessName(settings?.businessName || 'MessBee Business');
      setSales(Array.isArray(sls) ? sls : []);
      setPurchases(Array.isArray(purs) ? purs : []);
    } catch (err) {
      console.warn('BusinessTaxCompliance load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadTax();
    }, [loadTax])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadTax();
  }, [loadTax]);

  const matchesPeriod = useCallback(
    (rawDate) => {
      if (period === 'all') return true;
      const d = new Date(rawDate || Date.now());
      if (Number.isNaN(d.getTime())) return true;
      const now = new Date();
      if (period === 'month') {
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      }
      const prevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      return d.getMonth() === prevMonth.getMonth() && d.getFullYear() === prevMonth.getFullYear();
    },
    [period]
  );

  const filteredSales = useMemo(
    () => sales.filter((s) => matchesPeriod(s.salesDate || s.createdAt)),
    [matchesPeriod, sales]
  );

  const filteredPurchases = useMemo(
    () => purchases.filter((p) => matchesPeriod(p.purchaseDate || p.createdAt)),
    [matchesPeriod, purchases]
  );

  const getDocGst = (doc) => {
    const top = doc.totalGst ?? doc.gstAmount ?? doc.taxAmount;
    if (top !== undefined && top !== null) return Number(top || 0);
    const lines = Array.isArray(doc.products)
      ? doc.products
      : Array.isArray(doc.items)
      ? doc.items
      : [];
    const computed = lines.reduce((sum, it) => {
      const qty = Number(it.quantity ?? it.qty ?? 1);
      const rate = Number(it.sellingPrice ?? it.purchasePrice ?? it.unitPrice ?? it.price ?? 0);
      const disc = Number(it.discount ?? 0);
      const gstPct = Number(it.gst ?? it.gstRate ?? it.taxRate ?? 0);
      const base = Math.max(0, qty * rate - disc);
      return sum + (base * gstPct) / 100;
    }, 0);
    return Math.round(computed * 100) / 100;
  };

  const taxSummary = useMemo(() => {
    let outputGst = 0;
    let inputGst = 0;
    let b2bSalesCount = 0;
    let b2cSalesCount = 0;

    filteredSales.forEach((s) => {
      outputGst += getDocGst(s);
      if (s.customer?.gstNumber || s.customerGstin) b2bSalesCount += 1;
      else b2cSalesCount += 1;
    });
    filteredPurchases.forEach((p) => {
      inputGst += getDocGst(p);
    });
    const netPayable = Math.max(0, outputGst - inputGst);
    return {
      outputGst,
      cgstOut: outputGst / 2,
      sgstOut: outputGst / 2,
      inputGst,
      netPayable,
      b2bSalesCount,
      b2cSalesCount,
    };
  }, [filteredPurchases, filteredSales]);

  const handleShareGst = async () => {
    const docs = activeTab === 'output' ? filteredSales : filteredPurchases;
    const csvHeader = 'DocNo,Party,GSTIN,TaxableOrTotal,GSTAmount';
    const csvRows = docs.slice(0, 40).map((d, i) =>
      [
        d.invoiceNumber || d.billNumber || `DOC-${i + 1}`,
        `"${(d.customerName || d.customer?.customerName || d.supplierName || d.supplier?.companyName || 'Party').replace(/"/g, '""')}"`,
        d.customer?.gstNumber || d.supplier?.gstNumber || '',
        Number(d.grandTotal ?? d.totalAmount ?? 0).toFixed(2),
        getDocGst(d).toFixed(2),
      ].join(',')
    );

    const msg = [
      `GST COMPLIANCE STATEMENT — ${businessName}`,
      gstin ? `GSTIN: ${gstin}` : 'GSTIN: Not configured',
      `Output GST (${filteredSales.length} sales): ${formatCurrency(taxSummary.outputGst)} (CGST ${formatCurrency(
        taxSummary.cgstOut
      )} + SGST ${formatCurrency(taxSummary.sgstOut)})`,
      `Input ITC (${filteredPurchases.length} purchases): ${formatCurrency(taxSummary.inputGst)}`,
      `Net GST Payable: ${formatCurrency(taxSummary.netPayable)}`,
      `\n${csvHeader}\n${csvRows.join('\n')}`,
    ].join('\n');
    try {
      await Share.share({ message: msg });
    } catch (err) {
      console.warn('Share GST error:', err.message);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerEyebrow}>TAX & COMPLIANCE</Text>
          <Text style={styles.headerTitle}>GST, CGST/SGST &amp; ITC</Text>
        </View>
        <TouchableOpacity style={styles.shareBtn} onPress={handleShareGst}>
          <Ionicons name="share-social-outline" size={18} color={COLORS.brand} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={COLORS.brand} />
          <Text style={styles.loaderText}>Computing live GST figures...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brand} />}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.periodRow}>
            {[
              { key: 'month', label: 'This Month' },
              { key: 'prev_month', label: 'Last Month' },
              { key: 'all', label: 'All Periods' },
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

          <View style={styles.heroCard}>
            <Text style={styles.heroEyebrow}>{gstin ? `GSTIN: ${gstin}` : 'GSTIN NOT SET'}</Text>
            <Text style={styles.heroLabel}>Net GST Payable</Text>
            <Text style={styles.heroAmount}>{formatCurrency(taxSummary.netPayable)}</Text>
            <View style={styles.heroGrid}>
              <View style={styles.heroStat}>
                <Text style={styles.heroStatLbl}>Output GST</Text>
                <Text style={styles.heroStatVal}>{formatCurrency(taxSummary.outputGst)}</Text>
              </View>
              <View style={styles.heroDivider} />
              <View style={styles.heroStat}>
                <Text style={styles.heroStatLbl}>Input ITC</Text>
                <Text style={styles.heroStatVal}>{formatCurrency(taxSummary.inputGst)}</Text>
              </View>
            </View>
            <View style={styles.splitRow}>
              <Text style={styles.splitText}>
                CGST: {formatCurrency(taxSummary.cgstOut)} · SGST: {formatCurrency(taxSummary.sgstOut)} · B2B: {taxSummary.b2bSalesCount} / B2C: {taxSummary.b2cSalesCount}
              </Text>
            </View>
          </View>

          <View style={styles.segmentWrap}>
            <TouchableOpacity
              style={[styles.segmentBtn, activeTab === 'output' && styles.segmentBtnActive]}
              onPress={() => setActiveTab('output')}
            >
              <Text style={[styles.segmentText, activeTab === 'output' && styles.segmentTextActive]}>
                Output GST ({filteredSales.length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.segmentBtn, activeTab === 'input' && styles.segmentBtnActive]}
              onPress={() => setActiveTab('input')}
            >
              <Text style={[styles.segmentText, activeTab === 'input' && styles.segmentTextActive]}>
                Input ITC ({filteredPurchases.length})
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.listCard}>
            {(activeTab === 'output' ? filteredSales : filteredPurchases).length === 0 ? (
              <Text style={styles.emptyText}>No tax documents recorded in this period.</Text>
            ) : (
              (activeTab === 'output' ? filteredSales : filteredPurchases).slice(0, 40).map((doc, idx, arr) => {
                const gst = getDocGst(doc);
                const total = Number(doc.grandTotal ?? doc.totalAmount ?? 0);
                return (
                  <TouchableOpacity
                    key={doc._id || idx}
                    style={[styles.row, idx === arr.length - 1 && { borderBottomWidth: 0 }]}
                    onPress={() =>
                      navigation.navigate('BusinessBillDetail', {
                        billType: activeTab === 'output' ? 'sales' : 'purchase',
                        billId: doc._id || doc.id,
                        billData: doc,
                      })
                    }
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>
                        {doc.invoiceNumber || doc.billNumber || `DOC-${idx + 1}`}
                      </Text>
                      <Text style={styles.rowSub}>
                        {activeTab === 'output'
                          ? doc.customerName || doc.customer?.customerName || 'Customer'
                          : doc.supplierName || doc.supplier?.companyName || 'Supplier'}{' '}
                        • Total {formatCurrency(total)}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.rowAmt}>{formatCurrency(gst)}</Text>
                      <Text style={{ fontSize: 10, color: COLORS.textMuted }}>
                        CGST {(gst / 2).toFixed(0)} + SGST {(gst / 2).toFixed(0)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </View>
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
  headerEyebrow: { fontSize: 10, fontWeight: '800', color: COLORS.brand, letterSpacing: 0.8 },
  headerTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  shareBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: COLORS.textMuted },
  scroll: { flex: 1 },
  scrollContent: { padding: 14, gap: 12 },
  periodRow: { flexDirection: 'row', gap: 8 },
  periodPill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  periodPillActive: { backgroundColor: COLORS.brandDark, borderColor: COLORS.brandDark },
  periodTxt: { fontSize: 11.5, fontWeight: '700', color: COLORS.textSecondary },
  periodTxtActive: { color: '#FFFFFF' },
  heroCard: { backgroundColor: COLORS.brandDark, borderRadius: 20, padding: 18 },
  heroEyebrow: { fontSize: 10, fontWeight: '800', color: '#A7F3D0', letterSpacing: 0.8 },
  heroLabel: { fontSize: 12, color: '#D1FAE5', marginTop: 8 },
  heroAmount: { fontSize: 28, fontWeight: '900', color: '#FFFFFF', marginTop: 2, marginBottom: 12 },
  heroGrid: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
  },
  heroStat: { flex: 1, alignItems: 'center' },
  heroDivider: { width: 1, height: 24, backgroundColor: 'rgba(255,255,255,0.16)' },
  heroStatLbl: { fontSize: 11, color: '#A7F3D0' },
  heroStatVal: { fontSize: 14.5, fontWeight: '800', color: '#FFFFFF', marginTop: 2 },
  splitRow: { marginTop: 10, alignItems: 'center' },
  splitText: { fontSize: 11, color: '#A7F3D0', fontWeight: '700', textAlign: 'center' },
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
  listCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyText: { fontSize: 12.5, color: COLORS.textMuted, textAlign: 'center', paddingVertical: 18 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 8,
  },
  rowTitle: { fontSize: 13.5, fontWeight: '700', color: COLORS.text },
  rowSub: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
  rowAmt: { fontSize: 14, fontWeight: '800', color: COLORS.brandDark },
});
