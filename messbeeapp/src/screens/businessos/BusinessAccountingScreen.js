import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { accountingService } from '../../services/api';
import { validateForm } from '../../utils/validation';

const COLORS = {
  bg: '#F4F7F5',
  surface: '#FFFFFF',
  surfaceMuted: '#F8FAF8',
  border: '#E2EAE5',
  brandDark: '#0F3D2E',
  brand: '#135D3E',
  brandSoft: '#E6F4ED',
  text: '#0F172A',
  secondary: '#475569',
  muted: '#64748B',
  amber: '#B45309',
  amberSoft: '#FEF3C7',
  blue: '#1D4ED8',
  blueSoft: '#DBEAFE',
  indigo: '#4338CA',
  indigoSoft: '#E0E7FF',
  red: '#DC2626',
  redSoft: '#FEE2E2',
};

const TABS = [
  { key: 'accounts', label: 'Accounts', icon: 'list-outline' },
  { key: 'vouchers', label: 'Vouchers', icon: 'document-text-outline' },
  { key: 'ledger', label: 'Ledger', icon: 'book-outline' },
  { key: 'trial', label: 'Trial Bal', icon: 'git-compare-outline' },
  { key: 'profit', label: 'P&L', icon: 'trending-up-outline' },
  { key: 'balance', label: 'Bal Sheet', icon: 'layers-outline' },
];

const ACCOUNT_TYPES = [
  { key: 'asset', label: 'Asset', bg: COLORS.brandSoft, color: COLORS.brand },
  { key: 'liability', label: 'Liability', bg: COLORS.redSoft, color: COLORS.red },
  { key: 'equity', label: 'Equity', bg: COLORS.indigoSoft, color: COLORS.indigo },
  { key: 'income', label: 'Income', bg: COLORS.blueSoft, color: COLORS.blue },
  { key: 'expense', label: 'Expense', bg: COLORS.amberSoft, color: COLORS.amber },
];

const VOUCHER_TYPES = ['journal', 'payment', 'receipt', 'contra', 'adjustment'];

const formatINR = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0.00';
  const sign = num < 0 ? '-' : '';
  return `${sign}₹${Math.abs(num).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const formatDate = (dateStr) => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const todayIso = () => new Date().toISOString().slice(0, 10);

const isValidIsoDate = (s) => {
  if (!s || !String(s).trim()) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s).trim())) return false;
  const d = new Date(`${String(s).trim()}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime());
};

const typeStyleFor = (type) =>
  ACCOUNT_TYPES.find((t) => t.key === String(type || '').toLowerCase()) || {
    key: type || 'other',
    label: type || 'Other',
    bg: COLORS.surfaceMuted,
    color: COLORS.secondary,
  };

const statusStyleFor = (status) => {
  const s = String(status || '').toLowerCase();
  if (s === 'posted' || s === 'active') return { bg: COLORS.brandSoft, color: COLORS.brand, label: s };
  if (s === 'cancelled' || s === 'inactive') return { bg: COLORS.redSoft, color: COLORS.red, label: s };
  return { bg: COLORS.surfaceMuted, color: COLORS.secondary, label: s || 'draft' };
};

const emptyVoucherLine = () => ({ account: '', debit: '', credit: '', description: '' });

export default function BusinessAccountingScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [apiError, setApiError] = useState('');
  const [activeTab, setActiveTab] = useState('accounts'); // 'accounts' | 'vouchers' | 'ledger' | 'trial' | 'profit' | 'balance'
  const [viewMode, setViewMode] = useState('main'); // 'main' | 'accountForm' | 'voucherForm'

  // Live backend state
  const [accounts, setAccounts] = useState([]);
  const [vouchers, setVouchers] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [trialBalance, setTrialBalance] = useState({
    rows: [],
    totalDebit: 0,
    totalCredit: 0,
    balanced: true,
  });
  const [profitLoss, setProfitLoss] = useState({
    income: [],
    expenses: [],
    totalIncome: 0,
    totalExpenses: 0,
    netProfit: 0,
  });
  const [balanceSheet, setBalanceSheet] = useState({
    assets: [],
    liabilities: [],
    equity: [],
    totalAssets: 0,
    totalLiabilities: 0,
    totalEquity: 0,
    balanced: true,
  });

  // Filters per view
  const [accountSearch, setAccountSearch] = useState('');
  const [accountTypeFilter, setAccountTypeFilter] = useState('');
  const [voucherSearch, setVoucherSearch] = useState('');
  const [voucherStatusFilter, setVoucherStatusFilter] = useState('');
  const [ledgerAccountId, setLedgerAccountId] = useState('');
  const [ledgerPickerOpen, setLedgerPickerOpen] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [processingVoucherId, setProcessingVoucherId] = useState('');

  // Account Create / Edit Form State
  const [editingAccount, setEditingAccount] = useState(null);
  const [accCode, setAccCode] = useState('');
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState('asset');
  const [accSubType, setAccSubType] = useState('');
  const [accOpeningBal, setAccOpeningBal] = useState('0');
  const [accOpeningSide, setAccOpeningSide] = useState('debit');
  const [accStatus, setAccStatus] = useState('active');
  const [accAllowManual, setAccAllowManual] = useState(true);
  const [accDesc, setAccDesc] = useState('');
  const [accErrors, setAccErrors] = useState({});
  const [savingAccount, setSavingAccount] = useState(false);

  // Double-Entry Voucher Form State
  const [vDate, setVDate] = useState(todayIso);
  const [vType, setVType] = useState('journal');
  const [vRef, setVRef] = useState('');
  const [vStatus, setVStatus] = useState('draft');
  const [vNarration, setVNarration] = useState('');
  const [vLines, setVLines] = useState([emptyVoucherLine(), emptyVoucherLine()]);
  const [activeLineAccPicker, setActiveLineAccPicker] = useState(-1);
  const [vErrors, setVErrors] = useState({});
  const [savingVoucher, setSavingVoucher] = useState(false);

  const loadAll = useCallback(async () => {
    setApiError('');
    const dateRangeParams = {};
    if (startDate.trim() && isValidIsoDate(startDate)) dateRangeParams.startDate = startDate.trim();
    if (endDate.trim() && isValidIsoDate(endDate)) dateRangeParams.endDate = endDate.trim();

    const ledgerParams = { ...dateRangeParams };
    if (ledgerAccountId) ledgerParams.accountId = ledgerAccountId;

    const endOnlyParams = {};
    if (endDate.trim() && isValidIsoDate(endDate)) endOnlyParams.endDate = endDate.trim();

    try {
      const [accList, vouchList, ledgerList, trialRes, pnlRes, bsRes] = await Promise.all([
        accountingService.getAccounts(),
        accountingService.getVouchers(),
        accountingService.getLedger(ledgerParams),
        accountingService.getTrialBalance(endOnlyParams),
        accountingService.getProfitAndLoss(dateRangeParams),
        accountingService.getBalanceSheet(endOnlyParams),
      ]);
      setAccounts(Array.isArray(accList) ? accList : []);
      setVouchers(Array.isArray(vouchList) ? vouchList : []);
      setLedger(Array.isArray(ledgerList) ? ledgerList : []);
      if (trialRes) setTrialBalance(trialRes);
      if (pnlRes) setProfitLoss(pnlRes);
      if (bsRes) setBalanceSheet(bsRes);
    } catch (err) {
      const msg = err?.response?.data?.message || err.message || 'Failed to load accounting data';
      setApiError(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [endDate, ledgerAccountId, startDate]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadAll();
  }, [loadAll]);

  const filteredAccounts = useMemo(() => {
    const q = accountSearch.trim().toLowerCase();
    return accounts.filter((a) => {
      if (accountTypeFilter && a.type !== accountTypeFilter) return false;
      if (!q) return true;
      return (
        String(a.code || '').toLowerCase().includes(q) ||
        String(a.name || '').toLowerCase().includes(q) ||
        String(a.subType || '').toLowerCase().includes(q)
      );
    });
  }, [accountSearch, accountTypeFilter, accounts]);

  const filteredVouchers = useMemo(() => {
    const q = voucherSearch.trim().toLowerCase();
    return vouchers.filter((v) => {
      if (voucherStatusFilter && v.status !== voucherStatusFilter) return false;
      if (!q) return true;
      return (
        String(v.voucherNumber || '').toLowerCase().includes(q) ||
        String(v.referenceNumber || '').toLowerCase().includes(q) ||
        String(v.narration || '').toLowerCase().includes(q) ||
        String(v.voucherType || '').toLowerCase().includes(q)
      );
    });
  }, [voucherSearch, voucherStatusFilter, vouchers]);

  const voucherTotals = useMemo(() => {
    let debit = 0;
    let credit = 0;
    vLines.forEach((l) => {
      debit += Number(l.debit || 0) || 0;
      credit += Number(l.credit || 0) || 0;
    });
    const diff = Math.abs(debit - credit);
    return { debit, credit, diff, balanced: diff < 0.001 && debit > 0 };
  }, [vLines]);

  const activeAccountsForVoucher = useMemo(
    () => accounts.filter((a) => a.status === 'active'),
    [accounts]
  );

  // Open Account Form (New or Edit)
  const openAccountForm = (acc = null) => {
    setEditingAccount(acc);
    setAccCode(acc?.code || '');
    setAccName(acc?.name || '');
    setAccType(acc?.type || 'asset');
    setAccSubType(acc?.subType || '');
    setAccOpeningBal(acc?.openingBalance !== undefined ? String(acc.openingBalance) : '0');
    setAccOpeningSide(acc?.openingBalanceType || 'debit');
    setAccStatus(acc?.status || 'active');
    setAccAllowManual(acc ? acc.allowManualEntry !== false : true);
    setAccDesc(acc?.description || '');
    setAccErrors({});
    setViewMode('accountForm');
  };

  const handleSaveAccount = async () => {
    const { isValid, errors } = validateForm({
      accCode: { value: accCode, required: true, minLength: 2, label: 'Account Code' },
      accName: { value: accName, required: true, minLength: 2, label: 'Account Name' },
      accOpeningBal: {
        value: accOpeningBal,
        number: true,
        min: 0,
        label: 'Opening Balance',
      },
    });
    setAccErrors(errors);
    if (!isValid) return;

    const payload = {
      code: accCode.trim().toUpperCase(),
      name: accName.trim(),
      type: accType,
      subType: accSubType.trim(),
      openingBalance: accOpeningBal.trim() ? Number(accOpeningBal) : 0,
      openingBalanceType: accOpeningSide,
      status: accStatus,
      allowManualEntry: accAllowManual,
      description: accDesc.trim(),
    };

    setSavingAccount(true);
    try {
      const editId = editingAccount?._id || editingAccount?.id;
      if (editId) {
        await accountingService.updateAccount(editId, payload);
        Alert.alert('Account Updated', `${payload.code} • ${payload.name} updated.`);
      } else {
        await accountingService.createAccount(payload);
        Alert.alert('Account Created', `${payload.code} • ${payload.name} added to Chart of Accounts.`);
      }
      setViewMode('main');
      loadAll();
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err?.response?.data?.message || err.message || 'Could not save account.'
      );
    } finally {
      setSavingAccount(false);
    }
  };

  // Open Double-Entry Voucher Form
  const openVoucherForm = () => {
    setVDate(todayIso());
    setVType('journal');
    setVRef('');
    setVStatus('draft');
    setVNarration('');
    setVLines([emptyVoucherLine(), emptyVoucherLine()]);
    setActiveLineAccPicker(-1);
    setVErrors({});
    setViewMode('voucherForm');
  };

  const updateVoucherLine = (index, field, value) => {
    setVLines((prev) =>
      prev.map((line, i) => {
        if (i !== index) return line;
        if (field === 'debit') {
          return { ...line, debit: value, credit: value && Number(value) > 0 ? '' : line.credit };
        }
        if (field === 'credit') {
          return { ...line, credit: value, debit: value && Number(value) > 0 ? '' : line.debit };
        }
        return { ...line, [field]: value };
      })
    );
  };

  const handleSaveVoucher = async () => {
    const nextErrors = {};
    const { isValid, errors } = validateForm({
      vDate: {
        value: vDate,
        required: true,
        custom: (val) => (isValidIsoDate(val) ? null : 'Use YYYY-MM-DD date format.'),
        label: 'Voucher Date',
      },
    });
    if (!isValid) Object.assign(nextErrors, errors);

    if (vLines.length < 2) {
      nextErrors.lines = 'At least two accounting lines are required.';
    } else {
      for (let i = 0; i < vLines.length; i += 1) {
        const line = vLines[i];
        const dr = Number(line.debit || 0);
        const cr = Number(line.credit || 0);
        if (!line.account) {
          nextErrors.lines = `Line ${i + 1}: Please select an account.`;
          break;
        }
        if (Number.isNaN(dr) || Number.isNaN(cr) || dr < 0 || cr < 0) {
          nextErrors.lines = `Line ${i + 1}: Debit and credit must be non-negative numbers.`;
          break;
        }
        if ((dr > 0 && cr > 0) || (dr === 0 && cr === 0)) {
          nextErrors.lines = `Line ${i + 1}: Enter either a Debit or a Credit amount.`;
          break;
        }
      }
    }

    if (!nextErrors.lines && Math.abs(voucherTotals.debit - voucherTotals.credit) > 0.001) {
      nextErrors.lines = `Voucher is out of balance: Debit ${formatINR(
        voucherTotals.debit
      )} vs Credit ${formatINR(voucherTotals.credit)}.`;
    }

    setVErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSavingVoucher(true);
    try {
      await accountingService.createVoucher({
        voucherDate: vDate.trim(),
        voucherType: vType,
        referenceNumber: vRef.trim(),
        narration: vNarration.trim(),
        status: vStatus,
        lines: vLines.map((l) => ({
          account: l.account,
          debit: Number(l.debit || 0) || 0,
          credit: Number(l.credit || 0) || 0,
          description: l.description.trim(),
        })),
      });
      Alert.alert(
        'Voucher Saved',
        vStatus === 'posted'
          ? 'Journal voucher created and posted to the general ledger.'
          : 'Journal voucher saved as draft.'
      );
      setViewMode('main');
      setActiveTab('vouchers');
      loadAll();
    } catch (err) {
      Alert.alert(
        'Voucher Failed',
        err?.response?.data?.message || err.message || 'Could not create voucher.'
      );
    } finally {
      setSavingVoucher(false);
    }
  };

  const handleConfirmVoucherAction = (mode, voucher) => {
    const actionWord = mode === 'post' ? 'Post' : voucher.status === 'posted' ? 'Reverse' : 'Cancel';
    Alert.alert(
      `${actionWord} Voucher?`,
      mode === 'post'
        ? `Post ${voucher.voucherNumber} to the General Ledger?`
        : `Are you sure you want to ${actionWord.toLowerCase()} ${voucher.voucherNumber}?`,
      [
        { text: 'Back', style: 'cancel' },
        {
          text: actionWord,
          style: mode === 'cancel' ? 'destructive' : 'default',
          onPress: async () => {
            setProcessingVoucherId(voucher._id);
            try {
              if (mode === 'post') {
                await accountingService.postVoucher(voucher._id);
                Alert.alert('Posted', `${voucher.voucherNumber} posted to ledger.`);
              } else {
                await accountingService.cancelVoucher(voucher._id);
                Alert.alert(
                  'Updated',
                  voucher.status === 'posted'
                    ? `${voucher.voucherNumber} reversed.`
                    : `${voucher.voucherNumber} cancelled.`
                );
              }
              loadAll();
            } catch (err) {
              Alert.alert(
                'Action Failed',
                err?.response?.data?.message || err.message || 'Could not update voucher.'
              );
            } finally {
              setProcessingVoucherId('');
            }
          },
        },
      ]
    );
  };

  const handleShareStatement = async () => {
    let lines = [];
    if (activeTab === 'trial') {
      lines = [
        `*TRIAL BALANCE* (${trialBalance.balanced ? 'Balanced' : 'Out of Balance'})`,
        endDate ? `As of: ${endDate}` : '',
        ...(trialBalance.rows || [])
          .filter((r) => r.debit > 0 || r.credit > 0)
          .slice(0, 30)
          .map((r) => `${r.code} ${r.name}: Dr ${formatINR(r.debit)} | Cr ${formatINR(r.credit)}`),
        `\nTotal Debit: ${formatINR(trialBalance.totalDebit)}`,
        `Total Credit: ${formatINR(trialBalance.totalCredit)}`,
      ];
    } else if (activeTab === 'profit') {
      lines = [
        '*PROFIT & LOSS STATEMENT*',
        startDate || endDate ? `Period: ${startDate || '...'} to ${endDate || '...'}` : '',
        '\n*Income:*',
        ...(profitLoss.income || []).map((r) => `• ${r.code} ${r.name}: ${formatINR(r.amount)}`),
        `Total Income: ${formatINR(profitLoss.totalIncome)}`,
        '\n*Expenses:*',
        ...(profitLoss.expenses || []).map((r) => `• ${r.code} ${r.name}: ${formatINR(r.amount)}`),
        `Total Expenses: ${formatINR(profitLoss.totalExpenses)}`,
        `\n*Net Profit / Loss: ${formatINR(profitLoss.netProfit)}*`,
      ];
    } else if (activeTab === 'balance') {
      lines = [
        `*BALANCE SHEET* (${balanceSheet.balanced ? 'Balanced' : 'Mismatch'})`,
        endDate ? `As of: ${endDate}` : '',
        `\nTotal Assets: ${formatINR(balanceSheet.totalAssets)}`,
        `Total Liabilities: ${formatINR(balanceSheet.totalLiabilities)}`,
        `Total Equity: ${formatINR(balanceSheet.totalEquity)}`,
      ];
    } else {
      lines = [
        '*CHART OF ACCOUNTS SUMMARY*',
        `Total Accounts: ${accounts.length}`,
        `Total Vouchers: ${vouchers.length}`,
        `Ledger Entries: ${ledger.length}`,
      ];
    }
    try {
      await Share.share({ message: lines.filter(Boolean).join('\n') });
    } catch (_) {}
  };

  const selectedLedgerAccount = useMemo(
    () => accounts.find((a) => a._id === ledgerAccountId) || null,
    [accounts, ledgerAccountId]
  );

  // ================= SUB-VIEW 1: ADD / EDIT ACCOUNT FORM =================
  if (viewMode === 'accountForm') {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => setViewMode('main')}>
            <Ionicons name="arrow-back" size={20} color={COLORS.text} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>CHART OF ACCOUNTS</Text>
            <Text style={styles.headerTitle}>
              {editingAccount ? 'Edit Ledger Account' : 'Create Ledger Account'}
            </Text>
          </View>
        </View>

        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Account Classification</Text>
              <View style={styles.twoCol}>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>Account Code *</Text>
                  <TextInput
                    style={[styles.input, { fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' }]}
                    value={accCode}
                    onChangeText={(t) => setAccCode(t.toUpperCase())}
                    placeholder="e.g. 5005"
                    placeholderTextColor={COLORS.muted}
                  />
                  {!!accErrors.accCode && <Text style={styles.errText}>{accErrors.accCode}</Text>}
                </View>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>Sub Type</Text>
                  <TextInput
                    style={styles.input}
                    value={accSubType}
                    onChangeText={setAccSubType}
                    placeholder="e.g. bank, rent"
                    placeholderTextColor={COLORS.muted}
                  />
                </View>
              </View>

              <Text style={styles.label}>Account Name *</Text>
              <TextInput
                style={styles.input}
                value={accName}
                onChangeText={setAccName}
                placeholder="e.g. Office Rent & Utilities"
                placeholderTextColor={COLORS.muted}
              />
              {!!accErrors.accName && <Text style={styles.errText}>{accErrors.accName}</Text>}

              <Text style={styles.label}>Account Group / Type</Text>
              <View style={styles.pillGrid}>
                {ACCOUNT_TYPES.map((t) => {
                  const active = accType === t.key;
                  return (
                    <TouchableOpacity
                      key={t.key}
                      style={[styles.gridPill, active && styles.gridPillActive]}
                      onPress={() => setAccType(t.key)}
                    >
                      <Text style={[styles.gridPillTxt, active && styles.gridPillTxtActive]}>
                        {t.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Opening Balance &amp; Controls</Text>
              <View style={styles.twoCol}>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>Opening Balance (₹)</Text>
                  <TextInput
                    style={styles.input}
                    value={accOpeningBal}
                    onChangeText={setAccOpeningBal}
                    keyboardType="decimal-pad"
                    placeholder="0.00"
                    placeholderTextColor={COLORS.muted}
                  />
                  {!!accErrors.accOpeningBal && (
                    <Text style={styles.errText}>{accErrors.accOpeningBal}</Text>
                  )}
                </View>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>Balance Side</Text>
                  <View style={styles.segmentedRow}>
                    {['debit', 'credit'].map((side) => {
                      const active = accOpeningSide === side;
                      return (
                        <TouchableOpacity
                          key={side}
                          style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                          onPress={() => setAccOpeningSide(side)}
                        >
                          <Text style={[styles.segmentTxt, active && styles.segmentTxtActive]}>
                            {side === 'debit' ? 'Debit' : 'Credit'}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              </View>

              <Text style={styles.label}>Status</Text>
              <View style={styles.segmentedRow}>
                {['active', 'inactive'].map((st) => {
                  const active = accStatus === st;
                  return (
                    <TouchableOpacity
                      key={st}
                      style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                      onPress={() => setAccStatus(st)}
                    >
                      <Text style={[styles.segmentTxt, active && styles.segmentTxtActive]}>
                        {st === 'active' ? 'Active' : 'Inactive'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchTitle}>Allow Manual Journal Entries</Text>
                  <Text style={styles.switchSub}>
                    Allow selecting this ledger in manual vouchers
                  </Text>
                </View>
                <Switch
                  value={accAllowManual}
                  onValueChange={setAccAllowManual}
                  trackColor={{ false: '#CBD5E1', true: COLORS.brand }}
                />
              </View>

              <Text style={styles.label}>Description / Notes</Text>
              <TextInput
                style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
                value={accDesc}
                onChangeText={setAccDesc}
                multiline
                placeholder="Optional account usage note"
                placeholderTextColor={COLORS.muted}
              />
            </View>

            <View style={{ height: 100 }} />
          </ScrollView>

          <View style={styles.stickyBar}>
            <TouchableOpacity style={styles.cancelBarBtn} onPress={() => setViewMode('main')}>
              <Text style={styles.cancelBarTxt}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveBarBtn, savingAccount && { opacity: 0.7 }]}
              onPress={handleSaveAccount}
              disabled={savingAccount}
            >
              {savingAccount ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.saveBarTxt}>
                  {editingAccount ? 'Update Account' : 'Create Account'}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ================= SUB-VIEW 2: DOUBLE-ENTRY VOUCHER COMPOSER =================
  if (viewMode === 'voucherForm') {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => setViewMode('main')}>
            <Ionicons name="arrow-back" size={20} color={COLORS.text} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>DOUBLE-ENTRY VOUCHER</Text>
            <Text style={styles.headerTitle}>New Journal Voucher</Text>
          </View>
          <View
            style={[
              styles.balanceBadge,
              {
                backgroundColor: voucherTotals.balanced ? COLORS.brandSoft : COLORS.redSoft,
              },
            ]}
          >
            <Text
              style={[
                styles.balanceBadgeTxt,
                { color: voucherTotals.balanced ? COLORS.brand : COLORS.red },
              ]}
            >
              {voucherTotals.balanced ? 'Balanced' : `Diff ${formatINR(voucherTotals.diff)}`}
            </Text>
          </View>
        </View>

        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>1. Voucher Header</Text>
              <View style={styles.twoCol}>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>Voucher Date *</Text>
                  <TextInput
                    style={styles.input}
                    value={vDate}
                    onChangeText={setVDate}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={COLORS.muted}
                  />
                  {!!vErrors.vDate && <Text style={styles.errText}>{vErrors.vDate}</Text>}
                </View>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>Reference No.</Text>
                  <TextInput
                    style={styles.input}
                    value={vRef}
                    onChangeText={setVRef}
                    placeholder="Ref / Bill / Chq"
                    placeholderTextColor={COLORS.muted}
                  />
                </View>
              </View>

              <Text style={styles.label}>Voucher Type</Text>
              <View style={styles.pillGrid}>
                {VOUCHER_TYPES.map((vt) => {
                  const active = vType === vt;
                  return (
                    <TouchableOpacity
                      key={vt}
                      style={[styles.gridPill, active && styles.gridPillActive]}
                      onPress={() => setVType(vt)}
                    >
                      <Text style={[styles.gridPillTxt, active && styles.gridPillTxtActive]}>
                        {vt.charAt(0).toUpperCase() + vt.slice(1)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.label}>Initial Status</Text>
              <View style={styles.segmentedRow}>
                {[
                  { key: 'draft', label: 'Save as Draft' },
                  { key: 'posted', label: 'Post Immediately' },
                ].map((opt) => {
                  const active = vStatus === opt.key;
                  return (
                    <TouchableOpacity
                      key={opt.key}
                      style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                      onPress={() => setVStatus(opt.key)}
                    >
                      <Text style={[styles.segmentTxt, active && styles.segmentTxtActive]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={styles.card}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>2. Accounting Lines ({vLines.length})</Text>
                <TouchableOpacity
                  style={styles.addLineBtn}
                  onPress={() => setVLines((prev) => [...prev, emptyVoucherLine()])}
                >
                  <Ionicons name="add" size={15} color="#FFFFFF" />
                  <Text style={styles.addLineBtnTxt}>Add Line</Text>
                </TouchableOpacity>
              </View>

              {!!vErrors.lines && <Text style={styles.errText}>{vErrors.lines}</Text>}

              {vLines.map((line, index) => {
                const chosenAcc = accounts.find((a) => a._id === line.account);
                const pickerOpen = activeLineAccPicker === index;
                return (
                  <View key={index} style={styles.voucherLineCard}>
                    <View style={styles.lineTopRow}>
                      <Text style={styles.lineIdxTitle}>Line {index + 1}</Text>
                      {vLines.length > 2 && (
                        <TouchableOpacity
                          style={styles.trashBtn}
                          onPress={() => {
                            setVLines((prev) => prev.filter((_, idx) => idx !== index));
                            setActiveLineAccPicker(-1);
                          }}
                        >
                          <Ionicons name="trash-outline" size={15} color={COLORS.red} />
                        </TouchableOpacity>
                      )}
                    </View>

                    <TouchableOpacity
                      style={styles.selectBox}
                      onPress={() => setActiveLineAccPicker(pickerOpen ? -1 : index)}
                    >
                      <Text style={styles.selectVal} numberOfLines={1}>
                        {chosenAcc ? `${chosenAcc.code} • ${chosenAcc.name}` : 'Select ledger account *'}
                      </Text>
                      <Ionicons
                        name={pickerOpen ? 'chevron-up' : 'chevron-down'}
                        size={16}
                        color={COLORS.muted}
                      />
                    </TouchableOpacity>

                    {pickerOpen && (
                      <View style={styles.dropdownList}>
                        {activeAccountsForVoucher.map((acc) => {
                          const selected = line.account === acc._id;
                          return (
                            <TouchableOpacity
                              key={acc._id}
                              style={[styles.dropdownRow, selected && styles.dropdownRowActive]}
                              onPress={() => {
                                updateVoucherLine(index, 'account', acc._id);
                                setActiveLineAccPicker(-1);
                              }}
                            >
                              <View style={{ flex: 1 }}>
                                <Text style={styles.dropdownText}>
                                  {acc.code} • {acc.name}
                                </Text>
                                <Text style={styles.dropdownSub}>{acc.type.toUpperCase()}</Text>
                              </View>
                              {selected && <Ionicons name="checkmark" size={16} color={COLORS.brand} />}
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    )}

                    <View style={styles.twoCol}>
                      <View style={styles.colHalf}>
                        <Text style={styles.miniLbl}>Debit (₹)</Text>
                        <TextInput
                          style={styles.miniInput}
                          value={line.debit}
                          onChangeText={(v) => updateVoucherLine(index, 'debit', v)}
                          keyboardType="decimal-pad"
                          placeholder="0.00"
                          placeholderTextColor={COLORS.muted}
                        />
                      </View>
                      <View style={styles.colHalf}>
                        <Text style={styles.miniLbl}>Credit (₹)</Text>
                        <TextInput
                          style={styles.miniInput}
                          value={line.credit}
                          onChangeText={(v) => updateVoucherLine(index, 'credit', v)}
                          keyboardType="decimal-pad"
                          placeholder="0.00"
                          placeholderTextColor={COLORS.muted}
                        />
                      </View>
                    </View>

                    <TextInput
                      style={[styles.miniInput, { marginTop: 6 }]}
                      value={line.description}
                      onChangeText={(v) => updateVoucherLine(index, 'description', v)}
                      placeholder="Line memo / particulars"
                      placeholderTextColor={COLORS.muted}
                    />
                  </View>
                );
              })}

              <View style={styles.totalsSummaryBox}>
                <View style={styles.colHalf}>
                  <Text style={styles.sumLbl}>Total Debit</Text>
                  <Text style={styles.sumBigVal}>{formatINR(voucherTotals.debit)}</Text>
                </View>
                <View style={styles.colHalf}>
                  <Text style={styles.sumLbl}>Total Credit</Text>
                  <Text
                    style={[
                      styles.sumBigVal,
                      { color: voucherTotals.balanced ? COLORS.brand : COLORS.red },
                    ]}
                  >
                    {formatINR(voucherTotals.credit)}
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>3. Narration</Text>
              <TextInput
                style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
                value={vNarration}
                onChangeText={setVNarration}
                multiline
                placeholder="Voucher explanation or audit remark..."
                placeholderTextColor={COLORS.muted}
              />
            </View>

            <View style={{ height: 100 }} />
          </ScrollView>

          <View style={styles.stickyBar}>
            <TouchableOpacity style={styles.cancelBarBtn} onPress={() => setViewMode('main')}>
              <Text style={styles.cancelBarTxt}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveBarBtn, savingVoucher && { opacity: 0.7 }]}
              onPress={handleSaveVoucher}
              disabled={savingVoucher}
            >
              {savingVoucher ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.saveBarTxt}>
                  {vStatus === 'posted' ? 'Save & Post Voucher' : 'Save Draft Voucher'}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ================= MAIN ACCOUNTING WORKSPACE (6 TABS) =================
  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>FINANCE &amp; DOUBLE-ENTRY BOOKS</Text>
          <Text style={styles.headerTitle}>Accounting &amp; Statements</Text>
        </View>
        <TouchableOpacity style={styles.iconActionBtn} onPress={handleShareStatement}>
          <Ionicons name="share-social-outline" size={18} color={COLORS.brand} />
        </TouchableOpacity>
        {activeTab === 'accounts' && (
          <TouchableOpacity style={styles.headerPrimaryBtn} onPress={() => openAccountForm(null)}>
            <Ionicons name="add" size={16} color="#FFFFFF" />
            <Text style={styles.headerPrimaryBtnTxt}>Account</Text>
          </TouchableOpacity>
        )}
        {activeTab === 'vouchers' && (
          <TouchableOpacity style={styles.headerPrimaryBtn} onPress={openVoucherForm}>
            <Ionicons name="add" size={16} color="#FFFFFF" />
            <Text style={styles.headerPrimaryBtnTxt}>Voucher</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Horizontal 6-Tab Strip matching Web Accounting */}
      <View style={styles.tabBarWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabBarScroll}
        >
          {TABS.map((t) => {
            const active = activeTab === t.key;
            return (
              <TouchableOpacity
                key={t.key}
                style={[styles.tabPill, active && styles.tabPillActive]}
                onPress={() => setActiveTab(t.key)}
              >
                <Ionicons
                  name={t.icon}
                  size={15}
                  color={active ? '#FFFFFF' : COLORS.secondary}
                />
                <Text style={[styles.tabPillTxt, active && styles.tabPillTxtActive]}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={COLORS.brand} />
          <Text style={styles.loaderText}>Loading Chart of Accounts &amp; Statements...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brand} />}
          showsVerticalScrollIndicator={false}
        >
          {!!apiError && (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle-outline" size={18} color={COLORS.red} />
              <Text style={styles.errorBannerTxt}>{apiError}</Text>
              <TouchableOpacity onPress={onRefresh}>
                <Text style={styles.retryLink}>Retry</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* TAB 1: CHART OF ACCOUNTS */}
          {activeTab === 'accounts' && (
            <>
              <View style={styles.kpiRow}>
                <View style={styles.kpiCard}>
                  <Text style={styles.kpiLabel}>Total Ledgers</Text>
                  <Text style={styles.kpiVal}>{accounts.length}</Text>
                </View>
                <View style={styles.kpiCard}>
                  <Text style={styles.kpiLabel}>Active</Text>
                  <Text style={[styles.kpiVal, { color: COLORS.brand }]}>
                    {accounts.filter((a) => a.status === 'active').length}
                  </Text>
                </View>
                <TouchableOpacity style={styles.kpiActionCard} onPress={() => openAccountForm(null)}>
                  <Ionicons name="add-circle" size={20} color="#FFFFFF" />
                  <Text style={styles.kpiActionTxt}>Add Account</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.searchBox}>
                <Ionicons name="search-outline" size={17} color={COLORS.muted} />
                <TextInput
                  style={styles.searchInput}
                  value={accountSearch}
                  onChangeText={setAccountSearch}
                  placeholder="Search account code or name..."
                  placeholderTextColor={COLORS.muted}
                />
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterChipsRow}>
                {[{ key: '', label: 'All Types' }, ...ACCOUNT_TYPES].map((t) => {
                  const active = accountTypeFilter === t.key;
                  return (
                    <TouchableOpacity
                      key={t.key || 'all'}
                      style={[styles.filterChip, active && styles.filterChipActive]}
                      onPress={() => setAccountTypeFilter(t.key)}
                    >
                      <Text style={[styles.filterChipTxt, active && styles.filterChipTxtActive]}>
                        {t.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {filteredAccounts.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="list-outline" size={34} color={COLORS.muted} />
                  <Text style={styles.emptyTitle}>No accounts match</Text>
                  <Text style={styles.emptySub}>Try clearing filters or create a new ledger account.</Text>
                </View>
              ) : (
                filteredAccounts.map((acc) => {
                  const tMeta = typeStyleFor(acc.type);
                  return (
                    <TouchableOpacity
                      key={acc._id}
                      style={styles.rowCard}
                      activeOpacity={0.85}
                      onPress={() => openAccountForm(acc)}
                    >
                      <View style={styles.codeBadge}>
                        <Text style={styles.codeBadgeTxt}>{acc.code}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle} numberOfLines={1}>{acc.name}</Text>
                        <View style={styles.metaRow}>
                          <View style={[styles.typeTag, { backgroundColor: tMeta.bg }]}>
                            <Text style={[styles.typeTagTxt, { color: tMeta.color }]}>
                              {tMeta.label}
                            </Text>
                          </View>
                          {!!acc.subType && (
                            <Text style={styles.subTypeTxt}>{acc.subType}</Text>
                          )}
                        </View>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={styles.amountTxt}>{formatINR(acc.openingBalance || 0)}</Text>
                        <Text style={styles.sideTxt}>
                          {acc.openingBalanceType === 'credit' ? 'Cr' : 'Dr'} • {acc.status}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </>
          )}

          {/* TAB 2: JOURNAL VOUCHERS */}
          {activeTab === 'vouchers' && (
            <>
              <View style={styles.kpiRow}>
                <View style={styles.kpiCard}>
                  <Text style={styles.kpiLabel}>Vouchers</Text>
                  <Text style={styles.kpiVal}>{vouchers.length}</Text>
                </View>
                <View style={styles.kpiCard}>
                  <Text style={styles.kpiLabel}>Draft</Text>
                  <Text style={[styles.kpiVal, { color: COLORS.amber }]}>
                    {vouchers.filter((v) => v.status === 'draft').length}
                  </Text>
                </View>
                <TouchableOpacity style={styles.kpiActionCard} onPress={openVoucherForm}>
                  <Ionicons name="add-circle" size={20} color="#FFFFFF" />
                  <Text style={styles.kpiActionTxt}>New Voucher</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.searchBox}>
                <Ionicons name="search-outline" size={17} color={COLORS.muted} />
                <TextInput
                  style={styles.searchInput}
                  value={voucherSearch}
                  onChangeText={setVoucherSearch}
                  placeholder="Search JV#, reference or narration..."
                  placeholderTextColor={COLORS.muted}
                />
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterChipsRow}>
                {[
                  { key: '', label: 'All Statuses' },
                  { key: 'draft', label: 'Draft' },
                  { key: 'posted', label: 'Posted' },
                  { key: 'cancelled', label: 'Cancelled' },
                ].map((s) => {
                  const active = voucherStatusFilter === s.key;
                  return (
                    <TouchableOpacity
                      key={s.key || 'all'}
                      style={[styles.filterChip, active && styles.filterChipActive]}
                      onPress={() => setVoucherStatusFilter(s.key)}
                    >
                      <Text style={[styles.filterChipTxt, active && styles.filterChipTxtActive]}>
                        {s.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {filteredVouchers.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="document-text-outline" size={34} color={COLORS.muted} />
                  <Text style={styles.emptyTitle}>No vouchers recorded</Text>
                  <Text style={styles.emptySub}>Create a balanced double-entry journal, payment, or receipt voucher.</Text>
                </View>
              ) : (
                filteredVouchers.map((v) => {
                  const st = statusStyleFor(v.status);
                  const totalDr = (v.lines || []).reduce((s, l) => s + Number(l.debit || 0), 0);
                  const busy = processingVoucherId === v._id;
                  return (
                    <View key={v._id} style={styles.voucherCard}>
                      <View style={styles.voucherHead}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.voucherNum}>{v.voucherNumber}</Text>
                          <Text style={styles.voucherMeta}>
                            {formatDate(v.voucherDate)} • {String(v.voucherType || 'journal').toUpperCase()}
                            {v.referenceNumber ? ` • Ref: ${v.referenceNumber}` : ''}
                          </Text>
                        </View>
                        <View style={[styles.typeTag, { backgroundColor: st.bg }]}>
                          <Text style={[styles.typeTagTxt, { color: st.color }]}>
                            {st.label.toUpperCase()}
                          </Text>
                        </View>
                      </View>

                      {!!v.narration && <Text style={styles.narrationTxt}>{v.narration}</Text>}

                      <View style={styles.voucherLinesBox}>
                        {(v.lines || []).slice(0, 4).map((ln, idx) => (
                          <View key={idx} style={styles.vLinePreviewRow}>
                            <Text style={styles.vLineAcc} numberOfLines={1}>
                              {ln.account?.code ? `${ln.account.code} ` : ''}
                              {ln.account?.name || 'Account'}
                            </Text>
                            <Text style={styles.vLineAmt}>
                              {Number(ln.debit) > 0
                                ? `Dr ${formatINR(ln.debit)}`
                                : `Cr ${formatINR(ln.credit)}`}
                            </Text>
                          </View>
                        ))}
                      </View>

                      <View style={styles.voucherFooter}>
                        <Text style={styles.voucherTotal}>Total: {formatINR(totalDr)}</Text>
                        <View style={styles.voucherActions}>
                          {v.status === 'draft' && (
                            <TouchableOpacity
                              style={styles.postBtn}
                              disabled={busy}
                              onPress={() => handleConfirmVoucherAction('post', v)}
                            >
                              <Text style={styles.postBtnTxt}>{busy ? '...' : 'Post'}</Text>
                            </TouchableOpacity>
                          )}
                          {v.status !== 'cancelled' && (
                            <TouchableOpacity
                              style={styles.reverseBtn}
                              disabled={busy}
                              onPress={() => handleConfirmVoucherAction('cancel', v)}
                            >
                              <Text style={styles.reverseBtnTxt}>
                                {v.status === 'posted' ? 'Reverse' : 'Cancel'}
                              </Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                    </View>
                  );
                })
              )}
            </>
          )}

          {/* TAB 3: GENERAL LEDGER */}
          {activeTab === 'ledger' && (
            <>
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Filter General Ledger</Text>
                <TouchableOpacity
                  style={styles.selectBox}
                  onPress={() => setLedgerPickerOpen((v) => !v)}
                >
                  <Text style={styles.selectVal} numberOfLines={1}>
                    {selectedLedgerAccount
                      ? `${selectedLedgerAccount.code} • ${selectedLedgerAccount.name}`
                      : 'All Ledger Accounts'}
                  </Text>
                  <Ionicons
                    name={ledgerPickerOpen ? 'chevron-up' : 'chevron-down'}
                    size={16}
                    color={COLORS.muted}
                  />
                </TouchableOpacity>

                {ledgerPickerOpen && (
                  <View style={styles.dropdownList}>
                    <TouchableOpacity
                      style={[styles.dropdownRow, !ledgerAccountId && styles.dropdownRowActive]}
                      onPress={() => {
                        setLedgerAccountId('');
                        setLedgerPickerOpen(false);
                      }}
                    >
                      <Text style={styles.dropdownText}>All Ledger Accounts</Text>
                    </TouchableOpacity>
                    {accounts.map((acc) => {
                      const active = ledgerAccountId === acc._id;
                      return (
                        <TouchableOpacity
                          key={acc._id}
                          style={[styles.dropdownRow, active && styles.dropdownRowActive]}
                          onPress={() => {
                            setLedgerAccountId(acc._id);
                            setLedgerPickerOpen(false);
                          }}
                        >
                          <Text style={styles.dropdownText}>
                            {acc.code} • {acc.name}
                          </Text>
                          {active && <Ionicons name="checkmark" size={16} color={COLORS.brand} />}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}

                <View style={styles.twoCol}>
                  <View style={styles.colHalf}>
                    <Text style={styles.label}>From (YYYY-MM-DD)</Text>
                    <TextInput
                      style={styles.input}
                      value={startDate}
                      onChangeText={setStartDate}
                      placeholder="2026-04-01"
                      placeholderTextColor={COLORS.muted}
                    />
                  </View>
                  <View style={styles.colHalf}>
                    <Text style={styles.label}>To (YYYY-MM-DD)</Text>
                    <TextInput
                      style={styles.input}
                      value={endDate}
                      onChangeText={setEndDate}
                      placeholder={todayIso()}
                      placeholderTextColor={COLORS.muted}
                    />
                  </View>
                </View>
              </View>

              {ledger.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="book-outline" size={34} color={COLORS.muted} />
                  <Text style={styles.emptyTitle}>No posted ledger entries</Text>
                  <Text style={styles.emptySub}>Post a journal voucher to inspect running balances.</Text>
                </View>
              ) : (
                ledger.map((entry) => (
                  <View key={entry._id} style={styles.rowCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle} numberOfLines={1}>
                        {entry.account?.code ? `${entry.account.code} • ` : ''}
                        {entry.account?.name || 'Ledger Account'}
                      </Text>
                      <Text style={styles.rowSub}>
                        {formatDate(entry.voucherDate)} • {entry.voucherNumber || 'JV'}
                        {entry.description ? ` • ${entry.description}` : ''}
                      </Text>
                      <Text style={styles.runningTxt}>
                        Running Balance: {formatINR(entry.runningBalance || 0)}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      {Number(entry.debit || 0) > 0 ? (
                        <>
                          <Text style={[styles.amountTxt, { color: COLORS.brand }]}>
                            {formatINR(entry.debit)}
                          </Text>
                          <Text style={styles.sideTxt}>Debit</Text>
                        </>
                      ) : (
                        <>
                          <Text style={[styles.amountTxt, { color: COLORS.red }]}>
                            {formatINR(entry.credit)}
                          </Text>
                          <Text style={styles.sideTxt}>Credit</Text>
                        </>
                      )}
                    </View>
                  </View>
                ))
              )}
            </>
          )}

          {/* TAB 4: TRIAL BALANCE */}
          {activeTab === 'trial' && (
            <>
              <View style={styles.heroCard}>
                <View style={styles.heroTop}>
                  <Text style={styles.heroEyebrow}>TRIAL BALANCE SUMMARY</Text>
                  <View
                    style={[
                      styles.balanceBadge,
                      {
                        backgroundColor: trialBalance.balanced
                          ? 'rgba(255,255,255,0.2)'
                          : COLORS.redSoft,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.balanceBadgeTxt,
                        { color: trialBalance.balanced ? '#FFFFFF' : COLORS.red },
                      ]}
                    >
                      {trialBalance.balanced ? 'Balanced' : 'Out of Balance'}
                    </Text>
                  </View>
                </View>
                <View style={styles.heroTotalsRow}>
                  <View style={styles.colHalf}>
                    <Text style={styles.heroSubLbl}>Total Debit</Text>
                    <Text style={styles.heroAmt}>{formatINR(trialBalance.totalDebit)}</Text>
                  </View>
                  <View style={styles.colHalf}>
                    <Text style={styles.heroSubLbl}>Total Credit</Text>
                    <Text style={styles.heroAmt}>{formatINR(trialBalance.totalCredit)}</Text>
                  </View>
                </View>
              </View>

              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Account Balances</Text>
                {(trialBalance.rows || []).length === 0 ? (
                  <Text style={styles.emptySub}>No trial balance accounts found.</Text>
                ) : (
                  (trialBalance.rows || []).map((row, idx) => (
                    <View
                      key={row.accountId || idx}
                      style={[
                        styles.stmtRow,
                        idx === trialBalance.rows.length - 1 && { borderBottomWidth: 0 },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.stmtName}>{row.name}</Text>
                        <Text style={styles.stmtCode}>
                          {row.code} • {String(row.type || '').toUpperCase()}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={styles.stmtVal}>
                          {Number(row.debit) > 0
                            ? `Dr ${formatINR(row.debit)}`
                            : Number(row.credit) > 0
                            ? `Cr ${formatINR(row.credit)}`
                            : '₹0.00'}
                        </Text>
                      </View>
                    </View>
                  ))
                )}
              </View>
            </>
          )}

          {/* TAB 5: PROFIT & LOSS STATEMENT */}
          {activeTab === 'profit' && (
            <>
              <View
                style={[
                  styles.heroCard,
                  {
                    backgroundColor:
                      Number(profitLoss.netProfit || 0) >= 0 ? COLORS.brandDark : '#7F1D1D',
                  },
                ]}
              >
                <Text style={styles.heroEyebrow}>NET PROFIT / LOSS</Text>
                <Text style={styles.heroBigAmt}>{formatINR(profitLoss.netProfit || 0)}</Text>
                <View style={styles.heroTotalsRow}>
                  <View style={styles.colHalf}>
                    <Text style={styles.heroSubLbl}>Total Income</Text>
                    <Text style={styles.heroAmt}>{formatINR(profitLoss.totalIncome || 0)}</Text>
                  </View>
                  <View style={styles.colHalf}>
                    <Text style={styles.heroSubLbl}>Total Expenses</Text>
                    <Text style={styles.heroAmt}>{formatINR(profitLoss.totalExpenses || 0)}</Text>
                  </View>
                </View>
              </View>

              <View style={styles.card}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>Income</Text>
                  <Text style={[styles.sectionTotal, { color: COLORS.brand }]}>
                    {formatINR(profitLoss.totalIncome || 0)}
                  </Text>
                </View>
                {(profitLoss.income || []).length === 0 ? (
                  <Text style={styles.emptySub}>No posted income entries in this period.</Text>
                ) : (
                  (profitLoss.income || []).map((row, idx) => (
                    <View
                      key={row.code || idx}
                      style={[
                        styles.stmtRow,
                        idx === profitLoss.income.length - 1 && { borderBottomWidth: 0 },
                      ]}
                    >
                      <Text style={styles.stmtName}>
                        {row.code} • {row.name}
                      </Text>
                      <Text style={styles.stmtVal}>{formatINR(row.amount)}</Text>
                    </View>
                  ))
                )}
              </View>

              <View style={styles.card}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>Expenses</Text>
                  <Text style={[styles.sectionTotal, { color: COLORS.red }]}>
                    {formatINR(profitLoss.totalExpenses || 0)}
                  </Text>
                </View>
                {(profitLoss.expenses || []).length === 0 ? (
                  <Text style={styles.emptySub}>No posted expense entries in this period.</Text>
                ) : (
                  (profitLoss.expenses || []).map((row, idx) => (
                    <View
                      key={row.code || idx}
                      style={[
                        styles.stmtRow,
                        idx === profitLoss.expenses.length - 1 && { borderBottomWidth: 0 },
                      ]}
                    >
                      <Text style={styles.stmtName}>
                        {row.code} • {row.name}
                      </Text>
                      <Text style={styles.stmtVal}>{formatINR(row.amount)}</Text>
                    </View>
                  ))
                )}
              </View>
            </>
          )}

          {/* TAB 6: BALANCE SHEET */}
          {activeTab === 'balance' && (
            <>
              <View style={styles.heroCard}>
                <View style={styles.heroTop}>
                  <Text style={styles.heroEyebrow}>BALANCE SHEET POSITION</Text>
                  <View
                    style={[
                      styles.balanceBadge,
                      {
                        backgroundColor: balanceSheet.balanced
                          ? 'rgba(255,255,255,0.2)'
                          : COLORS.redSoft,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.balanceBadgeTxt,
                        { color: balanceSheet.balanced ? '#FFFFFF' : COLORS.red },
                      ]}
                    >
                      {balanceSheet.balanced ? 'Balanced' : 'Unbalanced'}
                    </Text>
                  </View>
                </View>
                <View style={styles.heroTotalsRow}>
                  <View style={styles.colThird}>
                    <Text style={styles.heroSubLbl}>Assets</Text>
                    <Text style={styles.heroAmtSmall}>{formatINR(balanceSheet.totalAssets)}</Text>
                  </View>
                  <View style={styles.colThird}>
                    <Text style={styles.heroSubLbl}>Liabilities</Text>
                    <Text style={styles.heroAmtSmall}>{formatINR(balanceSheet.totalLiabilities)}</Text>
                  </View>
                  <View style={styles.colThird}>
                    <Text style={styles.heroSubLbl}>Equity</Text>
                    <Text style={styles.heroAmtSmall}>{formatINR(balanceSheet.totalEquity)}</Text>
                  </View>
                </View>
              </View>

              {[
                {
                  title: 'Assets',
                  rows: balanceSheet.assets || [],
                  total: balanceSheet.totalAssets || 0,
                  color: COLORS.brand,
                },
                {
                  title: 'Liabilities',
                  rows: balanceSheet.liabilities || [],
                  total: balanceSheet.totalLiabilities || 0,
                  color: COLORS.red,
                },
                {
                  title: 'Owner Equity',
                  rows: balanceSheet.equity || [],
                  total: balanceSheet.totalEquity || 0,
                  color: COLORS.indigo,
                },
              ].map((section) => (
                <View key={section.title} style={styles.card}>
                  <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionTitle}>{section.title}</Text>
                    <Text style={[styles.sectionTotal, { color: section.color }]}>
                      {formatINR(section.total)}
                    </Text>
                  </View>
                  {section.rows.length === 0 ? (
                    <Text style={styles.emptySub}>No active accounts in {section.title}.</Text>
                  ) : (
                    section.rows.map((row, idx) => (
                      <View
                        key={row.code || idx}
                        style={[
                          styles.stmtRow,
                          idx === section.rows.length - 1 && { borderBottomWidth: 0 },
                        ]}
                      >
                        <Text style={styles.stmtName}>
                          {row.code} • {row.name}
                        </Text>
                        <Text style={styles.stmtVal}>{formatINR(row.amount)}</Text>
                      </View>
                    ))
                  )}
                </View>
              ))}
            </>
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
    backgroundColor: COLORS.surface,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 10,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { fontSize: 10, fontWeight: '800', color: COLORS.brand, letterSpacing: 0.8 },
  headerTitle: { fontSize: 17.5, fontWeight: '900', color: COLORS.text },
  iconActionBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: COLORS.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.brandDark,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 11,
  },
  headerPrimaryBtnTxt: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  tabBarWrap: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  tabBarScroll: { paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tabPillActive: { backgroundColor: COLORS.brandDark, borderColor: COLORS.brandDark },
  tabPillTxt: { fontSize: 12.5, fontWeight: '700', color: COLORS.secondary },
  tabPillTxtActive: { color: '#FFFFFF' },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: COLORS.muted },
  scroll: { flex: 1 },
  content: { padding: 14, gap: 12 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.redSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorBannerTxt: { flex: 1, fontSize: 12, color: COLORS.red, fontWeight: '600' },
  retryLink: { fontSize: 12, fontWeight: '800', color: COLORS.brandDark },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  kpiLabel: { fontSize: 11, fontWeight: '700', color: COLORS.muted },
  kpiVal: { fontSize: 19, fontWeight: '900', color: COLORS.text, marginTop: 2 },
  kpiActionCard: {
    flex: 1,
    backgroundColor: COLORS.brandDark,
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  kpiActionTxt: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 13.5, color: COLORS.text },
  filterChipsRow: { gap: 8, paddingVertical: 2 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipActive: { backgroundColor: COLORS.brandDark, borderColor: COLORS.brandDark },
  filterChipTxt: { fontSize: 12, fontWeight: '700', color: COLORS.secondary },
  filterChipTxtActive: { color: '#FFFFFF' },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  sectionTitle: { fontSize: 14.5, fontWeight: '900', color: COLORS.text },
  sectionTotal: { fontSize: 14.5, fontWeight: '900' },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 15,
    padding: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  codeBadge: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  codeBadgeTxt: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.text,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  rowTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  rowSub: { fontSize: 11.5, color: COLORS.muted, marginTop: 2 },
  runningTxt: { fontSize: 11.5, fontWeight: '700', color: COLORS.brand, marginTop: 3 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  typeTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  typeTagTxt: { fontSize: 10.5, fontWeight: '800' },
  subTypeTxt: { fontSize: 11, color: COLORS.muted },
  amountTxt: { fontSize: 13.5, fontWeight: '900', color: COLORS.text },
  sideTxt: { fontSize: 11, color: COLORS.muted, marginTop: 2 },
  voucherCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  voucherHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  voucherNum: {
    fontSize: 14.5,
    fontWeight: '900',
    color: COLORS.text,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  voucherMeta: { fontSize: 11.5, color: COLORS.muted, marginTop: 2 },
  narrationTxt: { fontSize: 12.5, color: COLORS.secondary },
  voucherLinesBox: {
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 10,
    padding: 10,
    gap: 5,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  vLinePreviewRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  vLineAcc: { flex: 1, fontSize: 12, fontWeight: '600', color: COLORS.text },
  vLineAmt: { fontSize: 12, fontWeight: '800', color: COLORS.brandDark },
  voucherFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  voucherTotal: { fontSize: 13.5, fontWeight: '900', color: COLORS.text },
  voucherActions: { flexDirection: 'row', gap: 8 },
  postBtn: {
    backgroundColor: COLORS.brandSoft,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9,
  },
  postBtnTxt: { fontSize: 12, fontWeight: '800', color: COLORS.brand },
  reverseBtn: {
    backgroundColor: COLORS.redSoft,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9,
  },
  reverseBtnTxt: { fontSize: 12, fontWeight: '800', color: COLORS.red },
  heroCard: {
    backgroundColor: COLORS.brandDark,
    borderRadius: 18,
    padding: 16,
    gap: 10,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#A7F3D0', letterSpacing: 0.7 },
  heroBigAmt: { fontSize: 26, fontWeight: '900', color: '#FFFFFF' },
  heroTotalsRow: { flexDirection: 'row', gap: 10 },
  heroSubLbl: { fontSize: 11, color: '#D1FAE5' },
  heroAmt: { fontSize: 17, fontWeight: '900', color: '#FFFFFF', marginTop: 2 },
  heroAmtSmall: { fontSize: 14, fontWeight: '900', color: '#FFFFFF', marginTop: 2 },
  balanceBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  balanceBadgeTxt: { fontSize: 11, fontWeight: '800' },
  stmtRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 10,
  },
  stmtName: { flex: 1, fontSize: 13, fontWeight: '700', color: COLORS.text },
  stmtCode: { fontSize: 11, color: COLORS.muted, marginTop: 2 },
  stmtVal: { fontSize: 13.5, fontWeight: '800', color: COLORS.brandDark },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyTitle: { fontSize: 14.5, fontWeight: '800', color: COLORS.text },
  emptySub: { fontSize: 12, color: COLORS.muted, textAlign: 'center' },
  twoCol: { flexDirection: 'row', gap: 10 },
  colHalf: { flex: 1 },
  colThird: { flex: 1 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.secondary, marginTop: 10, marginBottom: 5 },
  input: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: COLORS.text,
  },
  pillGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  gridPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  gridPillActive: { backgroundColor: COLORS.brandDark, borderColor: COLORS.brandDark },
  gridPillTxt: { fontSize: 12, fontWeight: '700', color: COLORS.secondary },
  gridPillTxtActive: { color: '#FFFFFF' },
  segmentedRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.bg,
    borderRadius: 11,
    padding: 3,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  segmentBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  segmentBtnActive: { backgroundColor: COLORS.brandDark },
  segmentTxt: { fontSize: 12, fontWeight: '700', color: COLORS.secondary },
  segmentTxtActive: { color: '#FFFFFF' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingVertical: 8,
    gap: 10,
  },
  switchTitle: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  switchSub: { fontSize: 11, color: COLORS.muted, marginTop: 2 },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginTop: 4,
  },
  selectVal: { flex: 1, fontSize: 13, fontWeight: '700', color: COLORS.text, paddingRight: 6 },
  dropdownList: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    overflow: 'hidden',
  },
  dropdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  dropdownRowActive: { backgroundColor: COLORS.brandSoft },
  dropdownText: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  dropdownSub: { fontSize: 11, color: COLORS.muted, marginTop: 1 },
  addLineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.brandDark,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
  },
  addLineBtnTxt: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  voucherLineCard: {
    marginTop: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  lineTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  lineIdxTitle: { fontSize: 12.5, fontWeight: '800', color: COLORS.text },
  trashBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: COLORS.redSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniLbl: { fontSize: 11, fontWeight: '700', color: COLORS.muted, marginTop: 4, marginBottom: 3 },
  miniInput: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: COLORS.text,
  },
  totalsSummaryBox: {
    flexDirection: 'row',
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.brandSoft,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    gap: 10,
  },
  sumLbl: { fontSize: 11.5, fontWeight: '700', color: COLORS.secondary },
  sumBigVal: { fontSize: 16, fontWeight: '900', color: COLORS.brandDark, marginTop: 2 },
  stickyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 10,
  },
  cancelBarBtn: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  cancelBarTxt: { fontSize: 13.5, fontWeight: '800', color: COLORS.secondary },
  saveBarBtn: {
    flex: 1,
    backgroundColor: COLORS.brandDark,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBarTxt: { fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' },
  errText: { fontSize: 11.5, color: COLORS.red, marginTop: 4 },
});
