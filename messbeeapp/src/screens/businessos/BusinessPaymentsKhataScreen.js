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
  red: '#dc2626',
};

const formatINR = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

export default function BusinessPaymentsKhataScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'cash' | 'upi' | 'khata'

  const [transactions, setTransactions] = useState([]);
  const [sales, setSales] = useState([]);
  const [customers, setCustomers] = useState([]);

  // Collect Khata Modal
  const [collectModal, setCollectModal] = useState(false);
  const [partyName, setPartyName] = useState('');
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState('UPI');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [txns, sls, custs] = await Promise.all([
        billingService.getTransactions(),
        salesService.getSales('', 1, 50),
        customerService.getCustomers('', 1, 50),
      ]);
      setTransactions(Array.isArray(txns) ? txns : []);
      setSales(Array.isArray(sls) ? sls : []);
      setCustomers(Array.isArray(custs) ? custs : []);
    } catch (err) {
      console.warn('BusinessPaymentsKhata load error:', err.message);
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

  const mixTotals = useMemo(() => {
    let cash = 0;
    let upi = 0;
    let khata = 0;
    sales.forEach((s) => {
      const amt = Number(s.grandTotal ?? s.totalAmount ?? 0);
      const m = String(s.paymentMode || '').toLowerCase();
      if (m.includes('upi')) upi += amt;
      else if (m.includes('cash')) cash += amt;
      else khata += amt;
    });
    return { cash, upi, khata, total: cash + upi + khata };
  }, [sales]);

  const khataAccounts = useMemo(() => {
    const map = {};
    sales.forEach((s) => {
      const st = String(s.paymentStatus || '').toLowerCase();
      if (st === 'unpaid' || st === 'pending' || st === 'partial' || String(s.paymentMode || '').toLowerCase().includes('khata')) {
        const name = s.customerName || s.customer?.customerName || 'B2B Party';
        if (!map[name]) map[name] = { name, due: 0, count: 0 };
        map[name].due += Number(s.grandTotal ?? s.totalAmount ?? 0);
        map[name].count += 1;
      }
    });
    return Object.values(map).sort((a, b) => b.due - a.due);
  }, [sales]);

  const filteredTxns = useMemo(() => {
    return transactions.filter((t) => {
      const m = String(t.paymentMode || '').toLowerCase();
      if (activeTab === 'cash') return m.includes('cash');
      if (activeTab === 'upi') return m.includes('upi');
      if (activeTab === 'khata') return m.includes('khata') || m.includes('bank') || m.includes('cheque');
      return true;
    });
  }, [activeTab, transactions]);

  const openCollectFor = (name = '', amt = '') => {
    setPartyName(name);
    setAmount(amt ? String(amt) : '');
    setMode('UPI');
    setNotes(name ? `Khata collection from ${name}` : '');
    setErrors({});
    setCollectModal(true);
  };

  const handleSavePayment = async () => {
    const { isValid, errors: formErrors } = validateForm({
      partyName: { value: partyName, required: true, minLength: 2, label: 'Party Name' },
      amount: { value: amount, required: true, number: true, min: 1, label: 'Amount' },
      notes: { value: notes, required: true, minLength: 3, label: 'Notes' },
    });
    setErrors(formErrors);
    if (!isValid) return;

    setSaving(true);
    try {
      await billingService.createTransaction({
        type: 'credit',
        amount: Number(amount),
        paymentMode: mode,
        desc: `${partyName.trim()} — ${notes.trim()}`,
        description: `${partyName.trim()} — ${notes.trim()}`,
      });
      setCollectModal(false);
      Alert.alert('Payment Recorded', `${formatINR(amount)} recorded via ${mode}.`);
      loadData();
    } catch (err) {
      Alert.alert('Failed', err?.response?.data?.message || err.message || 'Could not record payment.');
    } finally {
      setSaving(false);
    }
  };

  const handleShareKhata = async (acc) => {
    try {
      await Share.share({
        message: `Khata Statement for ${acc.name}:\nPending Balance: ${formatINR(acc.due)} (${acc.count} invoice(s))`,
      });
    } catch (err) {
      console.warn('Share khata error:', err.message);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backLink} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={16} color={TOKENS.forest} />
          <Text style={styles.backLinkText}>Back to Business OS</Text>
        </TouchableOpacity>
        <View style={styles.headRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Payments &amp; Khata</Text>
            <Text style={styles.sub}>Cash, UPI &amp; B2B credit ledger · {customers.length} customers</Text>
          </View>
          <TouchableOpacity style={styles.addBtn} onPress={() => openCollectFor()}>
            <Ionicons name="add" size={16} color={TOKENS.white} />
            <Text style={styles.addBtnText}>Collect</Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={TOKENS.forest} />
          <Text style={styles.loaderText}>Loading Khata &amp; payment mix...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={TOKENS.forest} />}
          showsVerticalScrollIndicator={false}
        >
          {/* Payment Mix Card */}
          <View style={styles.mixCard}>
            <Text style={styles.mixEyebrow}>TOTAL PAYMENT MIX</Text>
            <Text style={styles.mixTotal}>{formatINR(mixTotals.total)}</Text>
            <View style={styles.mixGrid}>
              <View style={styles.mixBox}>
                <Text style={styles.mixLbl}>Cash</Text>
                <Text style={styles.mixVal}>{formatINR(mixTotals.cash)}</Text>
              </View>
              <View style={styles.mixBox}>
                <Text style={styles.mixLbl}>UPI</Text>
                <Text style={styles.mixVal}>{formatINR(mixTotals.upi)}</Text>
              </View>
              <View style={styles.mixBox}>
                <Text style={styles.mixLbl}>Khata / B2B</Text>
                <Text style={styles.mixVal}>{formatINR(mixTotals.khata)}</Text>
              </View>
            </View>
          </View>

          {/* Filter Tabs */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {[
              { key: 'all', label: `All Ledger (${transactions.length})` },
              { key: 'cash', label: 'Cash' },
              { key: 'upi', label: 'UPI' },
              { key: 'khata', label: `Khata / B2B (${khataAccounts.length})` },
            ].map((t) => (
              <TouchableOpacity
                key={t.key}
                style={[styles.pill, activeTab === t.key && styles.pillActive]}
                onPress={() => setActiveTab(t.key)}
              >
                <Text style={[styles.pillText, activeTab === t.key && styles.pillTextActive]}>{t.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {activeTab === 'khata' && (
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>B2B &amp; Customer Khata Balances</Text>
              {khataAccounts.length === 0 ? (
                <Text style={styles.emptySub}>No pending Khata balances.</Text>
              ) : (
                khataAccounts.map((acc) => (
                  <View key={acc.name} style={styles.row}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{acc.name}</Text>
                      <Text style={styles.rowSub}>{acc.count} pending bill(s)</Text>
                    </View>
                    <Text style={styles.dueAmt}>{formatINR(acc.due)}</Text>
                    <TouchableOpacity style={styles.iconBtn} onPress={() => handleShareKhata(acc)}>
                      <Ionicons name="share-outline" size={15} color={TOKENS.forest} />
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.collectChip} onPress={() => openCollectFor(acc.name, acc.due)}>
                      <Text style={styles.collectChipText}>Collect</Text>
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </View>
          )}

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Payment Records</Text>
            {filteredTxns.length === 0 ? (
              <Text style={styles.emptySub}>No payment records match this filter.</Text>
            ) : (
              filteredTxns.slice(0, 25).map((tx, idx) => (
                <View key={tx._id || idx} style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{tx.desc || tx.description || 'Payment'}</Text>
                    <Text style={styles.rowSub}>{tx.paymentMode || 'Cash'}</Text>
                  </View>
                  <Text style={[styles.txAmt, { color: tx.type === 'credit' ? TOKENS.forest : TOKENS.red }]}>
                    {tx.type === 'credit' ? '+' : '-'}{formatINR(tx.amount)}
                  </Text>
                </View>
              ))
            )}
          </View>
          <View style={{ height: 32 }} />
        </ScrollView>
      )}

      <Modal visible={collectModal} transparent animationType="slide" onRequestClose={() => setCollectModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Record Khata / Payment</Text>
              <TouchableOpacity onPress={() => setCollectModal(false)}>
                <Ionicons name="close" size={22} color={TOKENS.ink} />
              </TouchableOpacity>
            </View>
            <Text style={styles.inputLbl}>Customer / Party Name *</Text>
            <TextInput style={styles.input} value={partyName} onChangeText={setPartyName} placeholder="e.g. Gupta Traders" />
            {!!errors.partyName && <Text style={styles.errText}>{errors.partyName}</Text>}

            <Text style={styles.inputLbl}>Amount (₹) *</Text>
            <TextInput style={styles.input} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0" />
            {!!errors.amount && <Text style={styles.errText}>{errors.amount}</Text>}

            <Text style={styles.inputLbl}>Payment Mode</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
              {['Cash', 'UPI', 'Bank Transfer'].map((m) => (
                <TouchableOpacity
                  key={m}
                  style={[styles.pill, mode === m && styles.pillActive]}
                  onPress={() => setMode(m)}
                >
                  <Text style={[styles.pillText, mode === m && styles.pillTextActive]}>{m}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.inputLbl}>Notes *</Text>
            <TextInput style={styles.input} value={notes} onChangeText={setNotes} placeholder="Payment note" />
            {!!errors.notes && <Text style={styles.errText}>{errors.notes}</Text>}

            <TouchableOpacity
              style={[styles.submitBtn, saving && { opacity: 0.7 }]}
              onPress={handleSavePayment}
              disabled={saving}
            >
              <Text style={styles.submitBtnText}>{saving ? 'Saving...' : 'Save Payment'}</Text>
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
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 21, fontWeight: '900', color: TOKENS.ink },
  sub: { fontSize: 12, color: TOKENS.muted, marginTop: 2 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: TOKENS.forest,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  addBtnText: { fontSize: 12, fontWeight: '800', color: TOKENS.white },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: TOKENS.muted },
  scroll: { flex: 1 },
  content: { padding: 16, gap: 12 },
  mixCard: { backgroundColor: TOKENS.forest, borderRadius: 20, padding: 18 },
  mixEyebrow: { fontSize: 10, fontWeight: '800', color: '#c5e8b7', letterSpacing: 0.7 },
  mixTotal: { fontSize: 26, fontWeight: '900', color: TOKENS.white, marginTop: 4, marginBottom: 12 },
  mixGrid: { flexDirection: 'row', gap: 8 },
  mixBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
  },
  mixLbl: { fontSize: 10.5, color: '#c5e8b7' },
  mixVal: { fontSize: 13.5, fontWeight: '800', color: TOKENS.white, marginTop: 2 },
  pill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: TOKENS.white,
    borderWidth: 1,
    borderColor: TOKENS.line,
    marginRight: 8,
  },
  pillActive: { backgroundColor: TOKENS.forest, borderColor: TOKENS.forest },
  pillText: { fontSize: 12, fontWeight: '700', color: TOKENS.ink },
  pillTextActive: { color: TOKENS.white },
  sectionCard: {
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: TOKENS.line,
  },
  sectionTitle: { fontSize: 14.5, fontWeight: '800', color: TOKENS.ink, marginBottom: 8 },
  emptySub: { fontSize: 12.5, color: TOKENS.muted, paddingVertical: 14 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
    gap: 8,
  },
  rowTitle: { fontSize: 13.5, fontWeight: '700', color: TOKENS.ink },
  rowSub: { fontSize: 11.5, color: TOKENS.muted, marginTop: 2 },
  dueAmt: { fontSize: 13.5, fontWeight: '900', color: TOKENS.amberText },
  iconBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: TOKENS.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  collectChip: { backgroundColor: TOKENS.forest, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  collectChipText: { fontSize: 11.5, fontWeight: '800', color: TOKENS.white },
  txAmt: { fontSize: 14, fontWeight: '800' },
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
