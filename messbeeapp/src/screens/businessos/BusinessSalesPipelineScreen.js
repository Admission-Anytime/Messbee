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
import {
  billingService,
  customerService,
  salesService,
} from '../../services/api';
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
  red: '#DC2626',
};

const formatCurrency = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

export default function BusinessSalesPipelineScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('invoices'); // 'invoices' | 'receivables' | 'customers'
  const [search, setSearch] = useState('');

  const [sales, setSales] = useState([]);
  const [customers, setCustomers] = useState([]);

  // Collect Payment Modal
  const [collectSale, setCollectSale] = useState(null);
  const [collectAmount, setCollectAmount] = useState('');
  const [collectMode, setCollectMode] = useState('UPI');
  const [collectNote, setCollectNote] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [sls, custs] = await Promise.all([
        salesService.getSales('', 1, 40),
        customerService.getCustomers('', 1, 40),
      ]);
      setSales(Array.isArray(sls) ? sls : []);
      setCustomers(Array.isArray(custs) ? custs : []);
    } catch (err) {
      console.warn('BusinessSalesPipeline load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [loadData]);

  const receivables = useMemo(
    () =>
      sales.filter((s) => {
        const st = String(s.paymentStatus || '').toLowerCase();
        return st !== 'paid' && st !== 'completed';
      }),
    [sales]
  );

  const metrics = useMemo(() => {
    let totalSales = 0;
    let totalDue = 0;
    sales.forEach((s) => {
      const amt = Number(s.grandTotal ?? s.totalAmount ?? 0);
      totalSales += amt;
      const st = String(s.paymentStatus || '').toLowerCase();
      if (st !== 'paid' && st !== 'completed') {
        totalDue += Math.max(0, amt - Number(s.paidAmount ?? 0));
      }
    });
    return { totalSales, totalDue };
  }, [sales]);

  const visibleList = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = activeTab === 'invoices' ? sales : activeTab === 'receivables' ? receivables : customers;
    if (!q) return base;
    return base.filter((it) => {
      const text = [
        it.invoiceNumber,
        it.customerName,
        it.customer?.customerName,
        it.mobile,
        it.phone,
        it.city,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return text.includes(q);
    });
  }, [activeTab, customers, receivables, sales, search]);

  const handleShareReminder = async (sale) => {
    const party = sale.customerName || sale.customer?.customerName || 'Customer';
    const amt = formatCurrency(sale.grandTotal ?? sale.totalAmount ?? 0);
    const inv = sale.invoiceNumber || 'Invoice';
    try {
      await Share.share({
        message: `Hi ${party}, gentle reminder for ${inv} of ${amt}. Please let us know once settled. Thank you!`,
      });
    } catch (err) {
      console.warn('Share reminder error:', err.message);
    }
  };

  const openCollectModal = (sale) => {
    const due = Math.max(0, Number(sale.grandTotal ?? sale.totalAmount ?? 0) - Number(sale.paidAmount ?? 0));
    setCollectSale(sale);
    setCollectAmount(String(due || 0));
    setCollectMode('UPI');
    setCollectNote(`Receipt for ${sale.invoiceNumber || 'Invoice'}`);
    setErrors({});
  };

  const handleCollect = async () => {
    const { isValid, errors: formErrors } = validateForm({
      collectAmount: { value: collectAmount, required: true, number: true, min: 1, label: 'Amount' },
      collectNote: { value: collectNote, required: true, minLength: 3, label: 'Note' },
    });
    setErrors(formErrors);
    if (!isValid || !collectSale) return;

    setSaving(true);
    try {
      await billingService.createTransaction({
        type: 'credit',
        amount: Number(collectAmount),
        paymentMode: collectMode,
        desc: collectNote.trim(),
        description: collectNote.trim(),
        referenceId: collectSale._id || collectSale.id,
        referenceType: 'sale',
      });
      setCollectSale(null);
      Alert.alert('Payment Collected', `${formatCurrency(collectAmount)} recorded.`);
      loadData();
    } catch (err) {
      Alert.alert('Failed', err?.response?.data?.message || err.message || 'Could not record payment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerEyebrow}>SALES & RECEIVABLES</Text>
          <Text style={styles.headerTitle}>Sales Pipeline</Text>
        </View>
        <TouchableOpacity style={styles.newBtn} onPress={() => navigation.navigate('CreateSalesInvoice')}>
          <Ionicons name="add" size={18} color="#FFFFFF" />
          <Text style={styles.newBtnText}>Invoice</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={COLORS.brand} />
          <Text style={styles.loaderText}>Loading sales & receivables...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brand} />}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.heroCard}>
            <Text style={styles.heroEyebrow}>TOTAL BILLED REVENUE</Text>
            <Text style={styles.heroAmount}>{formatCurrency(metrics.totalSales)}</Text>
            <View style={styles.heroGrid}>
              <View style={styles.heroStat}>
                <Text style={styles.heroStatVal}>{sales.length}</Text>
                <Text style={styles.heroStatLbl}>Invoices</Text>
              </View>
              <View style={styles.heroDivider} />
              <View style={styles.heroStat}>
                <Text style={[styles.heroStatVal, metrics.totalDue > 0 && { color: '#FDE68A' }]}>
                  {formatCurrency(metrics.totalDue)}
                </Text>
                <Text style={styles.heroStatLbl}>Receivables</Text>
              </View>
              <View style={styles.heroDivider} />
              <View style={styles.heroStat}>
                <Text style={styles.heroStatVal}>{customers.length}</Text>
                <Text style={styles.heroStatLbl}>Customers</Text>
              </View>
            </View>
          </View>

          <View style={styles.segmentWrap}>
            {[
              { key: 'invoices', label: `Invoices (${sales.length})` },
              { key: 'receivables', label: `Due (${receivables.length})` },
              { key: 'customers', label: `Customers (${customers.length})` },
            ].map((t) => (
              <TouchableOpacity
                key={t.key}
                style={[styles.segmentBtn, activeTab === t.key && styles.segmentBtnActive]}
                onPress={() => setActiveTab(t.key)}
              >
                <Text style={[styles.segmentText, activeTab === t.key && styles.segmentTextActive]}>{t.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={18} color={COLORS.textMuted} />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Search invoice # or customer..."
              placeholderTextColor={COLORS.textMuted}
            />
          </View>

          {visibleList.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="receipt-outline" size={36} color={COLORS.textMuted} />
              <Text style={styles.emptyTitle}>No records found</Text>
              <Text style={styles.emptySub}>Create a sales invoice or clear your filter.</Text>
            </View>
          ) : activeTab === 'customers' ? (
            visibleList.map((c, idx) => (
              <TouchableOpacity
                key={c._id || idx}
                style={styles.rowCard}
                onPress={() => navigation.navigate('CategoriesCustomers')}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{c.customerName || c.name || 'Customer'}</Text>
                  <Text style={styles.rowSub}>{c.mobile || c.phone || 'No phone'}{c.city ? ` • ${c.city}` : ''}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
              </TouchableOpacity>
            ))
          ) : (
            visibleList.map((s, idx) => {
              const isPaid = ['paid', 'completed'].includes(String(s.paymentStatus || '').toLowerCase());
              return (
                <View key={s._id || idx} style={styles.rowCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>{s.invoiceNumber || `INV-${idx + 1}`}</Text>
                    <Text style={styles.rowSub}>
                      {s.customerName || s.customer?.customerName || 'Walk-in Customer'} •{' '}
                      {formatCurrency(s.grandTotal ?? s.totalAmount ?? 0)}
                    </Text>
                  </View>
                  {!isPaid ? (
                    <View style={styles.actionPair}>
                      <TouchableOpacity style={styles.remindBtn} onPress={() => handleShareReminder(s)}>
                        <Ionicons name="share-outline" size={15} color={COLORS.amber} />
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.collectBtn} onPress={() => openCollectModal(s)}>
                        <Text style={styles.collectText}>Collect</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <View style={styles.paidBadge}>
                      <Text style={styles.paidText}>PAID</Text>
                    </View>
                  )}
                </View>
              );
            })
          )}
          <View style={{ height: 32 }} />
        </ScrollView>
      )}

      <Modal visible={!!collectSale} transparent animationType="slide" onRequestClose={() => setCollectSale(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Collect Invoice Payment</Text>
              <TouchableOpacity onPress={() => setCollectSale(null)}>
                <Ionicons name="close" size={22} color={COLORS.text} />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSub}>{collectSale?.invoiceNumber}</Text>

            <Text style={styles.inputLabel}>Amount (₹) *</Text>
            <TextInput style={styles.input} value={collectAmount} onChangeText={setCollectAmount} keyboardType="decimal-pad" />
            {!!errors.collectAmount && <Text style={styles.errText}>{errors.collectAmount}</Text>}

            <Text style={styles.inputLabel}>Note *</Text>
            <TextInput style={styles.input} value={collectNote} onChangeText={setCollectNote} />
            {!!errors.collectNote && <Text style={styles.errText}>{errors.collectNote}</Text>}

            <TouchableOpacity
              style={[styles.submitBtn, saving && { opacity: 0.7 }]}
              onPress={handleCollect}
              disabled={saving}
            >
              {saving ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.submitBtnText}>Confirm Collection</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.brand,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  newBtnText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: COLORS.textMuted },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, gap: 12 },
  heroCard: { backgroundColor: COLORS.brandDark, borderRadius: 20, padding: 18 },
  heroEyebrow: { fontSize: 10, fontWeight: '800', color: '#A7F3D0', letterSpacing: 0.8 },
  heroAmount: { fontSize: 28, fontWeight: '900', color: '#FFFFFF', marginTop: 4, marginBottom: 14 },
  heroGrid: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
  },
  heroStat: { flex: 1, alignItems: 'center' },
  heroDivider: { width: 1, height: 24, backgroundColor: 'rgba(255,255,255,0.16)' },
  heroStatVal: { fontSize: 15, fontWeight: '900', color: '#FFFFFF' },
  heroStatLbl: { fontSize: 10.5, color: '#A7F3D0', marginTop: 2 },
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
  segmentText: { fontSize: 11.5, fontWeight: '700', color: COLORS.textMuted },
  segmentTextActive: { color: COLORS.brandDark },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13.5, color: COLORS.text, padding: 0 },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  emptySub: { fontSize: 12.5, color: COLORS.textMuted, textAlign: 'center' },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  rowTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  rowSub: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
  actionPair: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  remindBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.amberSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  collectBtn: { backgroundColor: COLORS.brandSoft, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 10 },
  collectText: { fontSize: 11.5, fontWeight: '800', color: COLORS.brandDark },
  paidBadge: { backgroundColor: COLORS.brandSoft, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  paidText: { fontSize: 10.5, fontWeight: '800', color: COLORS.brand },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 28,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  modalSub: { fontSize: 14, fontWeight: '700', color: COLORS.brand, marginBottom: 10 },
  inputLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, marginBottom: 5, marginTop: 6 },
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
  errText: { fontSize: 11.5, color: COLORS.red, marginTop: 3 },
  submitBtn: {
    backgroundColor: COLORS.brand,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 16,
  },
  submitBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
