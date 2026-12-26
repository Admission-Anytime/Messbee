import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  RefreshControl,
  ScrollView,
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
  purchaseService,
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
  red: '#DC2626',
  redSoft: '#FEE2E2',
};

const formatCurrency = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0.00';
  return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const formatDate = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return String(d);
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const MODES = ['UPI', 'Cash', 'Bank Transfer', 'Card', 'Cheque'];

export default function BusinessLedgerScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState('all'); // 'all' | 'credit' | 'debit'
  const [search, setSearch] = useState('');

  const [transactions, setTransactions] = useState([]);
  const [sales, setSales] = useState([]);
  const [purchases, setPurchases] = useState([]);

  // New Entry modal
  const [modalVisible, setModalVisible] = useState(false);
  const [entryType, setEntryType] = useState('credit');
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState('UPI');
  const [refNo, setRefNo] = useState('');
  const [desc, setDesc] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const loadLedger = useCallback(async () => {
    try {
      const [txns, sls, purs] = await Promise.all([
        billingService.getTransactions(),
        salesService.getSales('', 1, 25),
        purchaseService.getPurchases(1, 25),
      ]);
      setTransactions(Array.isArray(txns) ? txns : []);
      setSales(Array.isArray(sls) ? sls : []);
      setPurchases(Array.isArray(purs) ? purs : []);
    } catch (err) {
      console.warn('BusinessLedger load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadLedger();
  }, [loadLedger]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadLedger();
  }, [loadLedger]);

  const summary = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    transactions.forEach((t) => {
      const amt = Number(t.amount || 0);
      if (t.type === 'credit') inflow += amt;
      else outflow += amt;
    });
    if (transactions.length === 0) {
      sales.forEach((s) => {
        if (String(s.paymentStatus || '').toLowerCase() === 'paid') {
          inflow += Number(s.grandTotal ?? s.totalAmount ?? 0);
        }
      });
      purchases.forEach((p) => {
        outflow += Number(p.grandTotal ?? p.totalAmount ?? 0);
      });
    }
    return { inflow, outflow, net: inflow - outflow };
  }, [purchases, sales, transactions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (filter !== 'all' && t.type !== filter) return false;
      if (!q) return true;
      return (
        String(t.desc || t.description || '').toLowerCase().includes(q) ||
        String(t.paymentMode || '').toLowerCase().includes(q) ||
        String(t.referenceNumber || '').toLowerCase().includes(q)
      );
    });
  }, [filter, search, transactions]);

  const handleSaveEntry = async () => {
    const { isValid, errors: formErrors } = validateForm({
      amount: { value: amount, required: true, number: true, min: 1, label: 'Amount' },
      desc: { value: desc, required: true, minLength: 3, label: 'Description' },
    });
    setErrors(formErrors);
    if (!isValid) return;

    setSaving(true);
    try {
      await billingService.createTransaction({
        type: entryType,
        amount: Number(amount),
        paymentMode: mode,
        referenceNumber: refNo.trim(),
        desc: desc.trim(),
        description: desc.trim(),
      });
      setModalVisible(false);
      setAmount('');
      setRefNo('');
      setDesc('');
      Alert.alert('Entry Saved', 'Cashbook ledger updated.');
      loadLedger();
    } catch (err) {
      Alert.alert('Failed', err?.response?.data?.message || err.message || 'Could not record entry.');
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
          <Text style={styles.headerEyebrow}>ACCOUNTING & CASHBOOK</Text>
          <Text style={styles.headerTitle}>Business Payment Ledger</Text>
        </View>
        <TouchableOpacity style={styles.addBtn} onPress={() => setModalVisible(true)}>
          <Ionicons name="add" size={18} color="#FFFFFF" />
          <Text style={styles.addBtnText}>Entry</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={COLORS.brand} />
          <Text style={styles.loaderText}>Loading ledger & cashbook...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brand} />}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.heroCard}>
            <Text style={styles.heroEyebrow}>NET CASHFLOW BALANCE</Text>
            <Text style={styles.heroAmount}>{formatCurrency(summary.net)}</Text>
            <View style={styles.heroGrid}>
              <View style={styles.heroStat}>
                <Text style={styles.heroStatLbl}>Total Inflow (+)</Text>
                <Text style={styles.heroStatVal}>{formatCurrency(summary.inflow)}</Text>
              </View>
              <View style={styles.heroDivider} />
              <View style={styles.heroStat}>
                <Text style={styles.heroStatLbl}>Total Outflow (-)</Text>
                <Text style={[styles.heroStatVal, { color: '#FECACA' }]}>{formatCurrency(summary.outflow)}</Text>
              </View>
            </View>
          </View>

          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={18} color={COLORS.textMuted} />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Search description, UTR, payment mode..."
              placeholderTextColor={COLORS.textMuted}
            />
          </View>

          <View style={styles.filterRow}>
            {[
              { key: 'all', label: `All (${transactions.length})` },
              { key: 'credit', label: 'Inflow (+)' },
              { key: 'debit', label: 'Outflow (-)' },
            ].map((f) => (
              <TouchableOpacity
                key={f.key}
                style={[styles.filterPill, filter === f.key && styles.filterPillActive]}
                onPress={() => setFilter(f.key)}
              >
                <Text style={[styles.filterText, filter === f.key && styles.filterTextActive]}>{f.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {filtered.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="wallet-outline" size={36} color={COLORS.textMuted} />
              <Text style={styles.emptyTitle}>No ledger entries found</Text>
              <Text style={styles.emptySub}>Tap + Entry above to record a receipt or expense.</Text>
            </View>
          ) : (
            <View style={styles.listCard}>
              {filtered.map((tx, idx) => {
                const isCredit = tx.type === 'credit';
                return (
                  <View
                    key={tx._id || idx}
                    style={[styles.txRow, idx === filtered.length - 1 && { borderBottomWidth: 0 }]}
                  >
                    <View style={[styles.txIcon, { backgroundColor: isCredit ? COLORS.brandSoft : COLORS.redSoft }]}>
                      <Ionicons
                        name={isCredit ? 'arrow-down-outline' : 'arrow-up-outline'}
                        size={16}
                        color={isCredit ? COLORS.brand : COLORS.red}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.txTitle} numberOfLines={1}>{tx.desc || tx.description || 'Transaction'}</Text>
                      <Text style={styles.txMeta}>
                        {formatDate(tx.date || tx.createdAt)} • {tx.paymentMode || 'Cash'}
                        {tx.referenceNumber ? ` • ${tx.referenceNumber}` : ''}
                      </Text>
                    </View>
                    <Text style={[styles.txAmt, { color: isCredit ? COLORS.brand : COLORS.red }]}>
                      {isCredit ? '+' : '-'}{formatCurrency(tx.amount)}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
          <View style={{ height: 32 }} />
        </ScrollView>
      )}

      <Modal visible={modalVisible} transparent animationType="slide" onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Record Cashbook Entry</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={22} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            <View style={styles.typeRow}>
              {['credit', 'debit'].map((t) => (
                <TouchableOpacity
                  key={t}
                  style={[styles.typeChip, entryType === t && styles.typeChipActive]}
                  onPress={() => setEntryType(t)}
                >
                  <Text style={[styles.typeText, entryType === t && styles.typeTextActive]}>
                    {t === 'credit' ? 'Money In (+)' : 'Money Out (-)'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.inputLabel}>Amount (₹) *</Text>
            <TextInput style={styles.input} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0.00" />
            {!!errors.amount && <Text style={styles.errText}>{errors.amount}</Text>}

            <Text style={styles.inputLabel}>Payment Mode</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
              {MODES.map((m) => (
                <TouchableOpacity
                  key={m}
                  style={[styles.modeChip, mode === m && styles.modeChipActive]}
                  onPress={() => setMode(m)}
                >
                  <Text style={[styles.modeText, mode === m && styles.modeTextActive]}>{m}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={styles.inputLabel}>Reference / UTR</Text>
            <TextInput style={styles.input} value={refNo} onChangeText={setRefNo} placeholder="Optional reference" />

            <Text style={styles.inputLabel}>Description *</Text>
            <TextInput style={styles.input} value={desc} onChangeText={setDesc} placeholder="e.g. Office rent / Customer receipt" />
            {!!errors.desc && <Text style={styles.errText}>{errors.desc}</Text>}

            <TouchableOpacity
              style={[styles.submitBtn, saving && { opacity: 0.7 }]}
              onPress={handleSaveEntry}
              disabled={saving}
            >
              {saving ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.submitBtnText}>Save Ledger Entry</Text>}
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
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.brand,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  addBtnText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: COLORS.textMuted },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, gap: 14 },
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
  heroStatLbl: { fontSize: 11, color: '#A7F3D0' },
  heroStatVal: { fontSize: 14.5, fontWeight: '800', color: '#FFFFFF', marginTop: 2 },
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
  filterRow: { flexDirection: 'row', gap: 8 },
  filterPill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  filterPillActive: { backgroundColor: COLORS.brandSoft, borderColor: COLORS.brand },
  filterText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  filterTextActive: { color: COLORS.brandDark },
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
  listCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 10,
  },
  txIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  txTitle: { fontSize: 13.5, fontWeight: '700', color: COLORS.text },
  txMeta: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
  txAmt: { fontSize: 14, fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 28,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  typeRow: { flexDirection: 'row', gap: 10, marginBottom: 8 },
  typeChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
  },
  typeChipActive: { backgroundColor: COLORS.brandSoft, borderColor: COLORS.brand },
  typeText: { fontSize: 12.5, fontWeight: '700', color: COLORS.textSecondary },
  typeTextActive: { color: COLORS.brandDark },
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
  modeChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
  },
  modeChipActive: { backgroundColor: COLORS.brandSoft, borderColor: COLORS.brand },
  modeText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  modeTextActive: { color: COLORS.brandDark },
  submitBtn: {
    backgroundColor: COLORS.brand,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 16,
  },
  submitBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
