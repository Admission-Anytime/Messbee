import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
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
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import {
  billingService,
  businessOsService,
  customerService,
  salesService,
} from '../../services/api';
import { validateForm } from '../../utils/validation';

const TOKENS = {
  forest: '#0F3D2E',
  brand: '#135D3E',
  ink: '#0F172A',
  muted: '#64748B',
  surface: '#F4F7F5',
  line: '#DCE6E0',
  white: '#FFFFFF',
  mintSoft: '#E6F4ED',
  amberBg: '#FEF3C7',
  amberText: '#B45309',
  red: '#DC2626',
};

const formatINR = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

export default function BusinessPaymentsKhataScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'cash' | 'upi' | 'khata'

  const [transactions, setTransactions] = useState([]);
  const [sales, setSales] = useState([]);
  const [customers, setCustomers] = useState([]);

  // Full-screen Collect & Settle mode (Zero Modal!)
  const [collectMode, setCollectMode] = useState(false);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState('');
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
        salesService.getSales('', 1, 60),
        customerService.getCustomers('', 1, 60),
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

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [loadData]);

  // Accurate payment mix based on actual received/paid amount & unpaid receivables
  const mixTotals = useMemo(() => {
    let cash = 0;
    let upi = 0;
    let khataDue = 0;
    let otherPaid = 0;
    sales.forEach((s) => {
      const grand = Number(s.grandTotal ?? s.totalAmount ?? 0);
      const st = String(s.paymentStatus || '').toLowerCase();
      const paid =
        s.paidAmount !== undefined
          ? Number(s.paidAmount || 0)
          : st === 'paid'
          ? grand
          : 0;
      const due = Math.max(0, grand - paid);
      const m = String(s.paymentMode || '').toLowerCase();

      if (paid > 0) {
        if (m.includes('upi')) upi += paid;
        else if (m.includes('cash')) cash += paid;
        else otherPaid += paid;
      }
      khataDue += due;
    });
    return {
      cash,
      upi,
      otherPaid,
      khataDue,
      receivedTotal: cash + upi + otherPaid,
    };
  }, [sales]);

  const khataAccounts = useMemo(() => {
    const map = {};
    sales.forEach((s) => {
      const grand = Number(s.grandTotal ?? s.totalAmount ?? 0);
      const st = String(s.paymentStatus || '').toLowerCase();
      const paid =
        s.paidAmount !== undefined
          ? Number(s.paidAmount || 0)
          : st === 'paid'
          ? grand
          : 0;
      const due = Math.max(0, grand - paid);
      if (due <= 0) return;

      const name = s.customerName || s.customer?.customerName || 'B2B Party';
      const phone = s.customer?.mobile || s.customerPhone || '';
      if (!map[name]) {
        map[name] = { name, phone, due: 0, count: 0, pendingInvoices: [] };
      }
      map[name].due += due;
      map[name].count += 1;
      map[name].pendingInvoices.push({ ...s, balanceDue: due });
    });
    return Object.values(map).sort((a, b) => b.due - a.due);
  }, [sales]);

  const filteredTxns = useMemo(() => {
    return transactions.filter((t) => {
      const m = String(t.paymentMode || '').toLowerCase();
      if (activeTab === 'cash') return m.includes('cash');
      if (activeTab === 'upi') return m.includes('upi');
      if (activeTab === 'khata') {
        return m.includes('khata') || m.includes('bank') || m.includes('cheque');
      }
      return true;
    });
  }, [activeTab, transactions]);

  const openCollectFor = (acc = null) => {
    const firstInv = acc?.pendingInvoices?.[0] || null;
    setSelectedInvoiceId(firstInv?._id || '');
    setPartyName(acc?.name || '');
    setAmount(acc?.due ? String(acc.due) : '');
    setMode('UPI');
    setNotes(
      firstInv
        ? `Settlement for ${firstInv.invoiceNumber || 'Invoice'}`
        : acc?.name
        ? `Khata collection from ${acc.name}`
        : ''
    );
    setErrors({});
    setCollectMode(true);
  };

  const handleSavePayment = async () => {
    const { isValid, errors: formErrors } = validateForm({
      partyName: { value: partyName, required: true, minLength: 2, label: 'Party Name' },
      amount: { value: amount, required: true, number: true, min: 1, label: 'Amount' },
      notes: { value: notes, required: true, minLength: 3, label: 'Notes' },
    });
    setErrors(formErrors);
    if (!isValid || saving) return;

    const amtNum = Number(amount);
    setSaving(true);
    try {
      if (selectedInvoiceId) {
        await businessOsService.resolveSalePayment(selectedInvoiceId, {
          amount: amtNum,
          paymentMode: mode,
        });
      }
      await billingService.createTransaction({
        type: 'credit',
        amount: amtNum,
        paymentMode: mode,
        desc: `${partyName.trim()} — ${notes.trim()}`,
        description: `${partyName.trim()} — ${notes.trim()}`,
      });
      setCollectMode(false);
      Alert.alert(
        'Payment Recorded',
        `${formatINR(amtNum)} collected via ${mode}${selectedInvoiceId ? ' & invoice updated.' : '.'}`
      );
      loadData();
    } catch (err) {
      Alert.alert('Failed', err?.response?.data?.message || err.message || 'Could not record payment.');
    } finally {
      setSaving(false);
    }
  };

  const handleWhatsAppReminder = async (acc) => {
    const msg = `Hello ${acc.name},\nFriendly payment reminder from MessBee Business:\nPending Khata Balance: ${formatINR(
      acc.due
    )} across ${acc.count} invoice(s).\nPlease settle at your convenience.`;
    const digits = String(acc.phone || '').replace(/\D/g, '');
    const waUrl =
      digits.length >= 10 && digits !== '0000000000'
        ? `whatsapp://send?phone=${digits.length === 10 ? `91${digits}` : digits}&text=${encodeURIComponent(msg)}`
        : `whatsapp://send?text=${encodeURIComponent(msg)}`;
    try {
      const can = await Linking.canOpenURL(waUrl);
      if (can) {
        await Linking.openURL(waUrl);
        return;
      }
    } catch (_) {}
    await Share.share({ message: msg }).catch(() => {});
  };

  if (collectMode) {
    const pendingPool = sales.filter((s) => {
      const grand = Number(s.grandTotal ?? s.totalAmount ?? 0);
      const paid = Number(s.paidAmount ?? (String(s.paymentStatus).toLowerCase() === 'paid' ? grand : 0));
      return grand - paid > 0;
    });

    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <View style={styles.headRow}>
            <TouchableOpacity style={styles.backIconBtn} onPress={() => setCollectMode(false)}>
              <Ionicons name="arrow-back" size={20} color={TOKENS.ink} />
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>KHATA &amp; INVOICE SETTLEMENT</Text>
              <Text style={styles.title}>Collect Payment</Text>
            </View>
          </View>
        </View>

        <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {pendingPool.length > 0 && (
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Link Unpaid Invoice (Auto-Settle)</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                <TouchableOpacity
                  style={[styles.pill, !selectedInvoiceId && styles.pillActive]}
                  onPress={() => setSelectedInvoiceId('')}
                >
                  <Text style={[styles.pillText, !selectedInvoiceId && styles.pillTextActive]}>
                    General Khata
                  </Text>
                </TouchableOpacity>
                {pendingPool.slice(0, 15).map((inv) => {
                  const active = selectedInvoiceId === inv._id;
                  const due = Math.max(0, Number(inv.grandTotal || 0) - Number(inv.paidAmount || 0));
                  return (
                    <TouchableOpacity
                      key={inv._id}
                      style={[styles.pill, active && styles.pillActive]}
                      onPress={() => {
                        setSelectedInvoiceId(inv._id);
                        setPartyName(inv.customerName || inv.customer?.customerName || 'Customer');
                        setAmount(String(due));
                        setNotes(`Settlement for ${inv.invoiceNumber}`);
                      }}
                    >
                      <Text style={[styles.pillText, active && styles.pillTextActive]}>
                        {inv.invoiceNumber} ({formatINR(due)})
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          )}

          <View style={styles.sectionCard}>
            <Text style={styles.inputLbl}>Select Customer or Type Party Name *</Text>
            {customers.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginVertical: 6 }}
                contentContainerStyle={{ gap: 6 }}
              >
                {customers.slice(0, 15).map((c) => {
                  const cname = c.customerName || c.name;
                  return (
                    <TouchableOpacity
                      key={c._id || c.id}
                      style={[styles.pill, partyName === cname && styles.pillActive]}
                      onPress={() => setPartyName(cname)}
                    >
                      <Text style={[styles.pillText, partyName === cname && styles.pillTextActive]}>
                        {cname}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
            <TextInput
              style={styles.input}
              value={partyName}
              onChangeText={setPartyName}
              placeholder="e.g. Gupta Traders"
            />
            {!!errors.partyName && <Text style={styles.errText}>{errors.partyName}</Text>}

            <Text style={styles.inputLbl}>Amount Received (₹) *</Text>
            <TextInput
              style={styles.input}
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              placeholder="0"
            />
            {!!errors.amount && <Text style={styles.errText}>{errors.amount}</Text>}

            <Text style={styles.inputLbl}>Payment Mode</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
              {['UPI', 'Cash', 'Bank Transfer', 'Cheque'].map((m) => (
                <TouchableOpacity
                  key={m}
                  style={[styles.pill, mode === m && styles.pillActive]}
                  onPress={() => setMode(m)}
                >
                  <Text style={[styles.pillText, mode === m && styles.pillTextActive]}>{m}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.inputLbl}>Reference / Notes *</Text>
            <TextInput
              style={styles.input}
              value={notes}
              onChangeText={setNotes}
              placeholder="UTR ref or collection remark"
            />
            {!!errors.notes && <Text style={styles.errText}>{errors.notes}</Text>}

            <TouchableOpacity
              style={[styles.submitBtn, saving && { opacity: 0.7 }]}
              onPress={handleSavePayment}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator size="small" color={TOKENS.white} />
              ) : (
                <Text style={styles.submitBtnText}>Confirm &amp; Record Payment</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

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
            <Text style={styles.sub}>
              Cash, UPI &amp; B2B receivables · {khataAccounts.length} due parties
            </Text>
          </View>
          <TouchableOpacity style={styles.addBtn} onPress={() => openCollectFor(null)}>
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
            <Text style={styles.mixEyebrow}>RECEIVED COLLECTIONS (ACTUAL PAID)</Text>
            <Text style={styles.mixTotal}>{formatINR(mixTotals.receivedTotal)}</Text>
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
                <Text style={[styles.mixLbl, { color: '#FDE68A' }]}>Khata Due</Text>
                <Text style={[styles.mixVal, { color: '#FDE68A' }]}>{formatINR(mixTotals.khataDue)}</Text>
              </View>
            </View>
          </View>

          {/* Filter Tabs */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {[
              { key: 'all', label: `All Ledger (${transactions.length})` },
              { key: 'khata', label: `Khata Due (${khataAccounts.length})` },
              { key: 'upi', label: 'UPI' },
              { key: 'cash', label: 'Cash' },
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

          {(activeTab === 'khata' || activeTab === 'all') && khataAccounts.length > 0 && (
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Pending Khata &amp; Credit Parties</Text>
              {khataAccounts.map((acc) => (
                <View key={acc.name} style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>{acc.name}</Text>
                    <Text style={styles.rowSub}>{acc.count} pending bill(s)</Text>
                  </View>
                  <Text style={styles.dueAmt}>{formatINR(acc.due)}</Text>
                  <TouchableOpacity style={styles.iconBtn} onPress={() => handleWhatsAppReminder(acc)}>
                    <Ionicons name="logo-whatsapp" size={15} color="#16A34A" />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.collectChip} onPress={() => openCollectFor(acc)}>
                    <Text style={styles.collectChipText}>Collect</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}

          <View style={styles.sectionCard}>
            <View style={styles.headRow}>
              <Text style={[styles.sectionTitle, { flex: 1 }]}>Cashbook Transactions</Text>
              <TouchableOpacity onPress={() => navigation.navigate('BusinessLedger')}>
                <Text style={styles.linkAction}>Full Ledger &gt;</Text>
              </TouchableOpacity>
            </View>
            {filteredTxns.length === 0 ? (
              <Text style={styles.emptySub}>No payment records match this filter.</Text>
            ) : (
              filteredTxns.slice(0, 30).map((tx, idx) => (
                <View key={tx._id || idx} style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle} numberOfLines={1}>
                      {tx.desc || tx.description || 'Payment'}
                    </Text>
                    <Text style={styles.rowSub}>{tx.paymentMode || 'Cash'}</Text>
                  </View>
                  <Text style={[styles.txAmt, { color: tx.type === 'credit' ? TOKENS.forest : TOKENS.red }]}>
                    {tx.type === 'credit' ? '+' : '-'}
                    {formatINR(tx.amount)}
                  </Text>
                </View>
              ))
            )}
          </View>
          <View style={{ height: 32 }} />
        </ScrollView>
      )}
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
  backIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: TOKENS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { fontSize: 10, fontWeight: '800', color: TOKENS.brand, letterSpacing: 0.7 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 20, fontWeight: '900', color: TOKENS.ink },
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
  content: { padding: 14, gap: 12 },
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
  linkAction: { fontSize: 12, fontWeight: '800', color: TOKENS.brand, marginBottom: 8 },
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
