import React, { useCallback, useEffect, useMemo, useState } from 'react';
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

  const [gstin, setGstin] = useState('');
  const [businessName, setBusinessName] = useState('MessBee Business');
  const [sales, setSales] = useState([]);
  const [purchases, setPurchases] = useState([]);

  const loadTax = useCallback(async () => {
    try {
      const [settings, sls, purs] = await Promise.all([
        tenantSettingsService.getSettings(),
        salesService.getSales('', 1, 50),
        purchaseService.getPurchases(1, 50),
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

  useEffect(() => {
    loadTax();
  }, [loadTax]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadTax();
  }, [loadTax]);

  const taxSummary = useMemo(() => {
    let outputGst = 0;
    let inputGst = 0;
    sales.forEach((s) => {
      outputGst += Number(s.totalGst ?? s.gstAmount ?? s.taxAmount ?? 0);
    });
    purchases.forEach((p) => {
      inputGst += Number(p.totalGst ?? p.gstAmount ?? p.taxAmount ?? 0);
    });
    const netPayable = Math.max(0, outputGst - inputGst);
    return { outputGst, inputGst, netPayable };
  }, [purchases, sales]);

  const handleShareGst = async () => {
    const msg = [
      `GST COMPLIANCE SUMMARY — ${businessName}`,
      gstin ? `GSTIN: ${gstin}` : 'GSTIN: Not configured',
      `Output GST (Sales - ${sales.length} invoices): ${formatCurrency(taxSummary.outputGst)}`,
      `Input Tax Credit (Purchases - ${purchases.length} bills): ${formatCurrency(taxSummary.inputGst)}`,
      `Net GST Payable: ${formatCurrency(taxSummary.netPayable)}`,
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
          <Text style={styles.headerTitle}>GST & ITC Summary</Text>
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
          <View style={styles.heroCard}>
            <Text style={styles.heroEyebrow}>{gstin ? `GSTIN: ${gstin}` : 'GSTIN NOT SET'}</Text>
            <Text style={styles.heroLabel}>Net GST Payable</Text>
            <Text style={styles.heroAmount}>{formatCurrency(taxSummary.netPayable)}</Text>
            <View style={styles.heroGrid}>
              <View style={styles.heroStat}>
                <Text style={styles.heroStatLbl}>Output Tax (Sales)</Text>
                <Text style={styles.heroStatVal}>{formatCurrency(taxSummary.outputGst)}</Text>
              </View>
              <View style={styles.heroDivider} />
              <View style={styles.heroStat}>
                <Text style={styles.heroStatLbl}>Input ITC (Purchases)</Text>
                <Text style={styles.heroStatVal}>{formatCurrency(taxSummary.inputGst)}</Text>
              </View>
            </View>
          </View>

          <View style={styles.segmentWrap}>
            <TouchableOpacity
              style={[styles.segmentBtn, activeTab === 'output' && styles.segmentBtnActive]}
              onPress={() => setActiveTab('output')}
            >
              <Text style={[styles.segmentText, activeTab === 'output' && styles.segmentTextActive]}>
                Output GST ({sales.length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.segmentBtn, activeTab === 'input' && styles.segmentBtnActive]}
              onPress={() => setActiveTab('input')}
            >
              <Text style={[styles.segmentText, activeTab === 'input' && styles.segmentTextActive]}>
                Input ITC ({purchases.length})
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.listCard}>
            {(activeTab === 'output' ? sales : purchases).length === 0 ? (
              <Text style={styles.emptyText}>No tax documents recorded in this category yet.</Text>
            ) : (
              (activeTab === 'output' ? sales : purchases).slice(0, 25).map((doc, idx, arr) => {
                const gst = Number(doc.totalGst ?? doc.gstAmount ?? doc.taxAmount ?? 0);
                const total = Number(doc.grandTotal ?? doc.totalAmount ?? 0);
                return (
                  <View
                    key={doc._id || idx}
                    style={[styles.row, idx === arr.length - 1 && { borderBottomWidth: 0 }]}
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
                    <Text style={styles.rowAmt}>{formatCurrency(gst)}</Text>
                  </View>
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
  scrollContent: { padding: 16, gap: 14 },
  heroCard: { backgroundColor: COLORS.brandDark, borderRadius: 20, padding: 18 },
  heroEyebrow: { fontSize: 10, fontWeight: '800', color: '#A7F3D0', letterSpacing: 0.8, marginBottom: 6 },
  heroLabel: { fontSize: 12.5, color: '#D1FAE5', fontWeight: '600' },
  heroAmount: { fontSize: 28, fontWeight: '900', color: '#FFFFFF', marginTop: 3, marginBottom: 14 },
  heroGrid: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
  },
  heroStat: { flex: 1, alignItems: 'center' },
  heroDivider: { width: 1, height: 24, backgroundColor: 'rgba(255,255,255,0.16)' },
  heroStatLbl: { fontSize: 11, color: '#A7F3D0' },
  heroStatVal: { fontSize: 14.5, fontWeight: '800', color: '#FFFFFF', marginTop: 2 },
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
  emptyText: { fontSize: 13, color: COLORS.textMuted, textAlign: 'center', paddingVertical: 20 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 10,
  },
  rowTitle: { fontSize: 13.5, fontWeight: '700', color: COLORS.text },
  rowSub: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
  rowAmt: { fontSize: 14, fontWeight: '800', color: COLORS.brand },
});
