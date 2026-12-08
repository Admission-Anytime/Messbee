import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Alert,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import {
  analyticsService,
  authService,
  billingService,
  campaignService,
} from '../../services/api';
import { validateForm } from '../../utils/validation';
import QuickBottomBar from '../../components/QuickBottomBar';

// Official rates aligned with server/config/pricingConfig.js
const DOMESTIC_RATES = {
  MARKETING: 0.85,
  UTILITY: 0.40,
  AUTHENTICATION: 0.22,
  SERVICE: 0.35,
};

const COUNTRY_RATES = [
  { code: '+91', country: 'India (Domestic)', multiplier: 1.0, flag: '🇮🇳' },
  { code: '+1', country: 'USA / Canada', multiplier: 1.8, flag: '🇺🇸' },
  { code: '+44', country: 'United Kingdom', multiplier: 4.2, flag: '🇬🇧' },
  { code: '+971', country: 'United Arab Emirates', multiplier: 3.8, flag: '🇦🇪' },
  { code: '+65', country: 'Singapore', multiplier: 2.5, flag: '🇸🇬' },
  { code: '+61', country: 'Australia', multiplier: 3.0, flag: '🇦🇺' },
  { code: '+966', country: 'Saudi Arabia', multiplier: 3.5, flag: '🇸🇦' },
  { code: 'INTL', country: 'Other International', multiplier: 3.0, flag: '🌍' },
];

const CATEGORY_META = [
  {
    key: 'MARKETING',
    label: 'Marketing',
    desc: 'Promotions, offers & product announcements',
    icon: 'megaphone-outline',
    color: '#00875A',
    bg: '#EDF9F2',
  },
  {
    key: 'UTILITY',
    label: 'Utility',
    desc: 'Order updates, invoices & account alerts',
    icon: 'receipt-outline',
    color: '#3B82F6',
    bg: '#EFF6FF',
  },
  {
    key: 'AUTHENTICATION',
    label: 'Authentication',
    desc: 'OTP codes, login & security verification',
    icon: 'shield-checkmark-outline',
    color: '#7C3AED',
    bg: '#F3E8FF',
  },
  {
    key: 'SERVICE',
    label: 'Service',
    desc: 'Customer-initiated 24h support window',
    icon: 'chatbubble-ellipses-outline',
    color: '#D97706',
    bg: '#FEF3C7',
  },
];

const DATE_OPTIONS = [
  { id: '7d', label: 'Last 7 Days', days: 7 },
  { id: '14d', label: 'Last 14 Days', days: 14 },
  { id: '30d', label: 'Last 30 Days', days: 30 },
  { id: '60d', label: 'Last 60 Days', days: 60 },
  { id: '90d', label: 'Last 90 Days', days: 90 },
  { id: 'month', label: 'This Month', days: null, thisMonth: true },
  { id: 'year', label: 'This Year', days: null, thisYear: true },
];

const VOLUME_PRESETS = ['500', '1000', '5000', '10000'];
const FREE_SERVICE_QUOTA = 1000;
const LOW_BALANCE_THRESHOLD = 200;
const GST_RATE = 0.18;

const safeNum = (val, fallback = 0) => {
  const n = Number(val);
  return Number.isNaN(n) || !Number.isFinite(n) ? fallback : n;
};

const fmtInr = (val, decimals = 2) =>
  `₹${safeNum(val, 0).toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;

const getDateRange = (option) => {
  const today = new Date();
  const fmt = (d) => d.toISOString().split('T')[0];
  if (option.thisMonth) {
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    return { startDate: fmt(start), endDate: fmt(today) };
  }
  if (option.thisYear) {
    const start = new Date(today.getFullYear(), 0, 1);
    return { startDate: fmt(start), endDate: fmt(today) };
  }
  const start = new Date();
  start.setDate(start.getDate() - (option.days || 30));
  return { startDate: fmt(start), endDate: fmt(today) };
};

export default function WhatsAppPricingScreen({ navigation }) {
  const [selectedRange, setSelectedRange] = useState(DATE_OPTIONS[2]);
  const [showDateModal, setShowDateModal] = useState(false);
  const [showCountryModal, setShowCountryModal] = useState(false);
  const [activeTab, setActiveTab] = useState('OVERVIEW'); // 'OVERVIEW' | 'CALCULATOR' | 'RATES' | 'HISTORY'

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Live Backend Data
  const [userProfile, setUserProfile] = useState(null);
  const [convAnalytics, setConvAnalytics] = useState(null);
  const [campAnalytics, setCampAnalytics] = useState(null);
  const [campaigns, setCampaigns] = useState([]);
  const [transactions, setTransactions] = useState([]);

  // Calculator State
  const [calcCountry, setCalcCountry] = useState(COUNTRY_RATES[0]);
  const [calcCategory, setCalcCategory] = useState('MARKETING');
  const [calcVolume, setCalcVolume] = useState('1000');
  const [includeGst, setIncludeGst] = useState(true);
  const [calcError, setCalcError] = useState('');

  // Rate Card Search
  const [rateSearch, setRateSearch] = useState('');
  const [txnFilter, setTxnFilter] = useState('ALL'); // 'ALL' | 'DEBIT' | 'CREDIT'

  const loadData = useCallback(
    async (range = selectedRange) => {
      try {
        const { startDate, endDate } = getDateRange(range);
        const [user, conv, campStat, campList, txns] = await Promise.all([
          authService.getCurrentUser().catch(() => null),
          analyticsService.getConversationAnalytics({ startDate, endDate }).catch(() => null),
          analyticsService.getCampaignAnalytics({ startDate, endDate }).catch(() => null),
          campaignService.getCampaigns().catch(() => []),
          billingService.getTransactions().catch(() => []),
        ]);

        if (user) setUserProfile(user);
        setConvAnalytics(conv);
        setCampAnalytics(campStat);
        setCampaigns(Array.isArray(campList) ? campList : []);
        setTransactions(Array.isArray(txns) ? txns : []);
      } catch (err) {
        console.warn('WhatsAppPricing load error:', err.message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [selectedRange]
  );

  useEffect(() => {
    loadData(selectedRange);
  }, [loadData, selectedRange]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData(selectedRange);
  };

  // ── Live Pricing & Spend Summary ──────────────────────────────────────────
  const isFreeQr = userProfile?.whatsappChannelType === 'free_qr';
  const walletBalance = safeNum(userProfile?.credits ?? userProfile?.walletBalance, 0);
  const isLowBalance = !isFreeQr && walletBalance < LOW_BALANCE_THRESHOLD;

  const customRates = useMemo(() => {
    const cp = userProfile?.customPricing;
    if (!cp || cp.enabled === false) return DOMESTIC_RATES;
    const r = cp.rates || cp;
    return {
      MARKETING: safeNum(r.marketing ?? r.MARKETING, DOMESTIC_RATES.MARKETING),
      UTILITY: safeNum(r.utility ?? r.UTILITY, DOMESTIC_RATES.UTILITY),
      AUTHENTICATION: safeNum(r.authentication ?? r.AUTHENTICATION, DOMESTIC_RATES.AUTHENTICATION),
      SERVICE: safeNum(r.service ?? r.SERVICE, DOMESTIC_RATES.SERVICE),
    };
  }, [userProfile]);

  const spendStats = useMemo(() => {
    const byCat = convAnalytics?.byCategory || convAnalytics?.categories || {};
    const mktCount = safeNum(byCat.MARKETING?.count ?? byCat.marketing?.count ?? campAnalytics?.totalSent, 0);
    const utlCount = safeNum(byCat.UTILITY?.count ?? byCat.utility?.count, 0);
    const authCount = safeNum(byCat.AUTHENTICATION?.count ?? byCat.authentication?.count, 0);
    const svcCount = safeNum(byCat.SERVICE?.count ?? byCat.service?.count ?? convAnalytics?.serviceCount, 0);

    const mktSpend = isFreeQr ? 0 : safeNum(byCat.MARKETING?.cost ?? mktCount * customRates.MARKETING, 0);
    const utlSpend = isFreeQr ? 0 : safeNum(byCat.UTILITY?.cost ?? utlCount * customRates.UTILITY, 0);
    const authSpend = isFreeQr ? 0 : safeNum(byCat.AUTHENTICATION?.cost ?? authCount * customRates.AUTHENTICATION, 0);
    const chargeableSvc = Math.max(0, svcCount - FREE_SERVICE_QUOTA);
    const svcSpend = isFreeQr ? 0 : safeNum(byCat.SERVICE?.cost ?? chargeableSvc * customRates.SERVICE, 0);

    const totalConv = mktCount + utlCount + authCount + svcCount;
    const totalSpend = mktSpend + utlSpend + authSpend + svcSpend;
    const avgCost = totalConv > 0 ? totalSpend / totalConv : 0;
    const freeUsed = Math.min(FREE_SERVICE_QUOTA, svcCount);
    const freeRemaining = Math.max(0, FREE_SERVICE_QUOTA - freeUsed);
    const freePct = Math.round((freeUsed / FREE_SERVICE_QUOTA) * 100);

    return {
      mktCount,
      utlCount,
      authCount,
      svcCount,
      mktSpend,
      utlSpend,
      authSpend,
      svcSpend,
      totalConv,
      totalSpend,
      avgCost,
      freeUsed,
      freeRemaining,
      freePct,
    };
  }, [convAnalytics, campAnalytics, isFreeQr, customRates]);

  // ── Calculator Computation ────────────────────────────────────────────────
  const calcResult = useMemo(() => {
    const vol = parseInt(String(calcVolume || '0').replace(/\D/g, ''), 10) || 0;
    const baseRate = customRates[calcCategory] ?? DOMESTIC_RATES.MARKETING;
    const effectiveRate = Number((baseRate * calcCountry.multiplier).toFixed(3));
    const subtotal = isFreeQr ? 0 : vol * effectiveRate;
    const gstAmount = includeGst && !isFreeQr ? subtotal * GST_RATE : 0;
    const totalWithGst = subtotal + gstAmount;
    const sufficient = isFreeQr || walletBalance >= totalWithGst;
    const shortfall = sufficient ? 0 : Math.max(0, totalWithGst - walletBalance);

    return {
      vol,
      baseRate,
      effectiveRate,
      subtotal,
      gstAmount,
      totalWithGst,
      sufficient,
      shortfall,
    };
  }, [calcVolume, calcCategory, calcCountry, customRates, includeGst, isFreeQr, walletBalance]);

  const handleValidateCalculator = () => {
    const { isValid, firstError } = validateForm({
      volume: {
        value: calcVolume,
        required: true,
        numeric: true,
        label: 'Message Volume',
      },
    });
    if (!isValid) {
      setCalcError(firstError);
      Alert.alert('Validation Error', firstError);
      return;
    }
    if (calcResult.vol <= 0) {
      setCalcError('Volume must be greater than 0.');
      Alert.alert('Validation Error', 'Message volume must be greater than 0.');
      return;
    }
    setCalcError('');
    Alert.alert(
      'Cost Estimate Ready',
      `Category: ${calcCategory}\nCountry: ${calcCountry.country} (${calcCountry.code})\nVolume: ${calcResult.vol.toLocaleString()} messages\nUnit Rate: ${fmtInr(calcResult.effectiveRate, 3)}\nEstimated Total: ${fmtInr(calcResult.totalWithGst)}`
    );
  };

  // ── Filtered Rate Card & Transactions ─────────────────────────────────────
  const filteredCountryRates = useMemo(() => {
    const q = rateSearch.trim().toLowerCase();
    if (!q) return COUNTRY_RATES;
    return COUNTRY_RATES.filter(
      (c) =>
        c.country.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q)
    );
  }, [rateSearch]);

  const filteredTransactions = useMemo(() => {
    if (txnFilter === 'ALL') return transactions;
    return transactions.filter((t) => {
      const amt = safeNum(t.amount, 0);
      if (txnFilter === 'CREDIT') return amt >= 0 || String(t.type || '').toLowerCase() === 'credit';
      return amt < 0 || String(t.type || '').toLowerCase() === 'debit';
    });
  }, [transactions, txnFilter]);

  const handleExportSummary = () => {
    Alert.alert(
      'WhatsApp Pricing Summary',
      `Channel: ${isFreeQr ? 'Free WhatsApp Web QR' : 'Meta Cloud API'}\nPeriod: ${selectedRange.label}\nWallet Balance: ${fmtInr(walletBalance)}\nTotal Spend: ${fmtInr(spendStats.totalSpend)}\nFree Service Used: ${spendStats.freeUsed}/${FREE_SERVICE_QUOTA}`
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>WhatsApp Pricing</Text>
          <Text style={styles.headerSub}>Conversation rates, spend & calculator</Text>
        </View>
        <TouchableOpacity style={styles.headerIconBtn} onPress={handleExportSummary}>
          <Ionicons name="share-outline" size={19} color="#334155" />
        </TouchableOpacity>
      </View>

      {/* Filter Toolbar */}
      <View style={styles.filterBar}>
        <TouchableOpacity style={styles.rangePill} onPress={() => setShowDateModal(true)}>
          <Ionicons name="calendar-outline" size={14} color="#00875A" />
          <Text style={styles.rangePillText}>{selectedRange.label}</Text>
          <Ionicons name="chevron-down" size={14} color="#00875A" />
        </TouchableOpacity>

        <View style={[styles.channelBadge, isFreeQr && styles.channelBadgeFree]}>
          <Ionicons
            name={isFreeQr ? 'qr-code-outline' : 'logo-whatsapp'}
            size={13}
            color={isFreeQr ? '#00875A' : '#2563EB'}
          />
          <Text style={[styles.channelBadgeText, isFreeQr && { color: '#00875A' }]}>
            {isFreeQr ? 'Free QR (₹0/msg)' : 'Meta Cloud API'}
          </Text>
        </View>
      </View>

      {/* Sub-navigation Tabs */}
      <View style={styles.tabsBar}>
        {[
          { id: 'OVERVIEW', label: 'Overview' },
          { id: 'CALCULATOR', label: 'Calculator' },
          { id: 'RATES', label: 'Rate Card' },
          { id: 'HISTORY', label: 'Billing' },
        ].map((t) => (
          <TouchableOpacity
            key={t.id}
            style={[styles.tabBtn, activeTab === t.id && styles.tabBtnActive]}
            onPress={() => setActiveTab(t.id)}
          >
            <Text style={[styles.tabText, activeTab === t.id && styles.tabTextActive]}>
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color="#00B67A" />
          <Text style={styles.loadingText}>Loading live pricing & wallet data...</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#00B67A']} />
          }
        >
          {/* ================= TAB 1: OVERVIEW ================= */}
          {activeTab === 'OVERVIEW' && (
            <>
              {/* Emerald Wallet & Spend Hero Card */}
              <View style={styles.heroCard}>
                <View style={styles.heroTopRow}>
                  <View style={styles.heroBadge}>
                    <Ionicons name="wallet-outline" size={13} color="#00875A" />
                    <Text style={styles.heroBadgeText}>WCC WALLET & SPEND</Text>
                  </View>
                  {!isFreeQr && (
                    <TouchableOpacity
                      style={styles.topUpPill}
                      onPress={() => navigation.navigate('BillingInvoices')}
                    >
                      <Text style={styles.topUpPillText}>+ Top Up</Text>
                    </TouchableOpacity>
                  )}
                </View>

                <Text style={styles.heroBalanceVal}>
                  {isFreeQr ? '₹0.00' : fmtInr(walletBalance)}
                </Text>
                <Text style={styles.heroBalanceSub}>
                  {isFreeQr
                    ? 'Free WhatsApp Web QR Channel — Zero Meta conversation charges'
                    : 'Available WCC Balance for Meta Cloud API conversations'}
                </Text>

                <View style={styles.heroMetricsRow}>
                  <View style={styles.heroMetricItem}>
                    <Text style={styles.heroMetricVal}>{fmtInr(spendStats.totalSpend)}</Text>
                    <Text style={styles.heroMetricLabel}>Period Spend</Text>
                  </View>
                  <View style={styles.heroMetricDivider} />
                  <View style={styles.heroMetricItem}>
                    <Text style={styles.heroMetricVal}>
                      {spendStats.freeUsed}/{FREE_SERVICE_QUOTA}
                    </Text>
                    <Text style={styles.heroMetricLabel}>Free Service</Text>
                  </View>
                  <View style={styles.heroMetricDivider} />
                  <View style={styles.heroMetricItem}>
                    <Text style={styles.heroMetricVal}>{fmtInr(spendStats.avgCost)}</Text>
                    <Text style={styles.heroMetricLabel}>Avg / Conv</Text>
                  </View>
                </View>
              </View>

              {/* Low Balance Warning */}
              {isLowBalance && (
                <View style={styles.lowBalanceBanner}>
                  <Ionicons name="warning-outline" size={18} color="#B45309" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lowBalanceTitle}>Low WCC Balance Alert</Text>
                    <Text style={styles.lowBalanceSub}>
                      Balance is below ₹{LOW_BALANCE_THRESHOLD}. Recharge to avoid paused campaigns.
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.rechargeBtn}
                    onPress={() => navigation.navigate('BillingInvoices')}
                  >
                    <Text style={styles.rechargeBtnText}>Recharge</Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* 4 Category Spend KPI Cards */}
              <Text style={styles.sectionTitle}>Spend by Conversation Category</Text>
              <View style={styles.kpiGrid}>
                {CATEGORY_META.map((cat) => {
                  const count =
                    cat.key === 'MARKETING'
                      ? spendStats.mktCount
                      : cat.key === 'UTILITY'
                      ? spendStats.utlCount
                      : cat.key === 'AUTHENTICATION'
                      ? spendStats.authCount
                      : spendStats.svcCount;
                  const spend =
                    cat.key === 'MARKETING'
                      ? spendStats.mktSpend
                      : cat.key === 'UTILITY'
                      ? spendStats.utlSpend
                      : cat.key === 'AUTHENTICATION'
                      ? spendStats.authSpend
                      : spendStats.svcSpend;
                  const rate = isFreeQr ? 0 : customRates[cat.key];

                  return (
                    <View key={cat.key} style={styles.kpiCard}>
                      <View style={styles.kpiTopRow}>
                        <View style={[styles.kpiIconBox, { backgroundColor: cat.bg }]}>
                          <Ionicons name={cat.icon} size={17} color={cat.color} />
                        </View>
                        <Text style={styles.kpiRateTag}>{fmtInr(rate)}/msg</Text>
                      </View>
                      <Text style={styles.kpiLabel}>{cat.label}</Text>
                      <Text style={styles.kpiValue}>{fmtInr(spend)}</Text>
                      <Text style={styles.kpiSub}>{count.toLocaleString()} conversations</Text>
                    </View>
                  );
                })}
              </View>

              {/* Free Tier Service Quota Card */}
              <Text style={styles.sectionTitle}>Monthly Free Service Conversations</Text>
              <View style={styles.card}>
                <View style={styles.quotaTop}>
                  <Text style={styles.quotaTitle}>
                    {spendStats.freeRemaining.toLocaleString()} free sessions remaining
                  </Text>
                  <Text style={styles.quotaPct}>{spendStats.freePct}% used</Text>
                </View>
                <View style={styles.quotaTrack}>
                  <View
                    style={[
                      styles.quotaFill,
                      { width: `${Math.min(100, Math.max(3, spendStats.freePct))}%` },
                    ]}
                  />
                </View>
                <Text style={styles.quotaHelp}>
                  Meta grants 1,000 free customer-initiated Service conversations per month per WABA.
                </Text>
              </View>

              {/* Category Share Breakdown */}
              <Text style={styles.sectionTitle}>Cost Distribution</Text>
              <View style={styles.card}>
                {CATEGORY_META.map((cat) => {
                  const spend =
                    cat.key === 'MARKETING'
                      ? spendStats.mktSpend
                      : cat.key === 'UTILITY'
                      ? spendStats.utlSpend
                      : cat.key === 'AUTHENTICATION'
                      ? spendStats.authSpend
                      : spendStats.svcSpend;
                  const sharePct =
                    spendStats.totalSpend > 0
                      ? Math.round((spend / spendStats.totalSpend) * 100)
                      : 0;
                  return (
                    <View key={cat.key} style={styles.distRow}>
                      <View style={styles.distHeader}>
                        <Text style={styles.distLabel}>{cat.label}</Text>
                        <Text style={styles.distVal}>
                          {fmtInr(spend)} ({sharePct}%)
                        </Text>
                      </View>
                      <View style={styles.distTrack}>
                        <View
                          style={[
                            styles.distFill,
                            {
                              width: `${Math.max(sharePct > 0 ? 4 : 0, sharePct)}%`,
                              backgroundColor: cat.color,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>

              {/* Free QR vs Meta WABA Comparison */}
              <Text style={styles.sectionTitle}>Channel Pricing Comparison</Text>
              <View style={styles.compareCard}>
                <View style={styles.compareCol}>
                  <View style={styles.compareBadgeFree}>
                    <Text style={styles.compareBadgeFreeText}>Free QR Hub</Text>
                  </View>
                  <Text style={styles.comparePrice}>₹0.00 / msg</Text>
                  <Text style={styles.compareDesc}>
                    Connected via WhatsApp Web QR. No per-message Meta fee or wallet credits needed.
                  </Text>
                </View>
                <View style={styles.compareDivider} />
                <View style={styles.compareCol}>
                  <View style={styles.compareBadgeMeta}>
                    <Text style={styles.compareBadgeMetaText}>Meta Cloud API</Text>
                  </View>
                  <Text style={styles.comparePrice}>From ₹0.22 / msg</Text>
                  <Text style={styles.compareDesc}>
                    Official WABA with verified green tick, interactive templates & high-volume scale.
                  </Text>
                </View>
              </View>
            </>
          )}

          {/* ================= TAB 2: CALCULATOR ================= */}
          {activeTab === 'CALCULATOR' && (
            <>
              <Text style={styles.sectionTitle}>Campaign Cost & GST Estimator</Text>
              <View style={styles.card}>
                <Text style={styles.fieldLabel}>Destination Country</Text>
                <TouchableOpacity
                  style={styles.dropdownBtn}
                  onPress={() => setShowCountryModal(true)}
                >
                  <Text style={styles.dropdownText}>
                    {calcCountry.flag}  {calcCountry.country} ({calcCountry.code})
                  </Text>
                  <Ionicons name="chevron-down" size={16} color="#64748B" />
                </TouchableOpacity>

                <Text style={[styles.fieldLabel, { marginTop: 14 }]}>Conversation Category</Text>
                <View style={styles.catChipGrid}>
                  {CATEGORY_META.map((cat) => {
                    const active = calcCategory === cat.key;
                    return (
                      <TouchableOpacity
                        key={cat.key}
                        style={[styles.catChip, active && styles.catChipActive]}
                        onPress={() => setCalcCategory(cat.key)}
                      >
                        <Ionicons
                          name={cat.icon}
                          size={15}
                          color={active ? '#00875A' : '#64748B'}
                        />
                        <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                          {cat.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={[styles.fieldLabel, { marginTop: 14 }]}>Message Volume *</Text>
                <TextInput
                  style={[styles.input, calcError ? styles.inputError : null]}
                  value={calcVolume}
                  onChangeText={(t) => {
                    setCalcVolume(t);
                    if (calcError) setCalcError('');
                  }}
                  keyboardType="numeric"
                  placeholder="Enter number of recipients (e.g. 1000)"
                  placeholderTextColor="#94A3B8"
                />
                {calcError ? <Text style={styles.errorText}>{calcError}</Text> : null}

                <View style={styles.presetRow}>
                  {VOLUME_PRESETS.map((p) => (
                    <TouchableOpacity
                      key={p}
                      style={[styles.presetChip, calcVolume === p && styles.presetChipActive]}
                      onPress={() => {
                        setCalcVolume(p);
                        setCalcError('');
                      }}
                    >
                      <Text
                        style={[
                          styles.presetChipText,
                          calcVolume === p && styles.presetChipTextActive,
                        ]}
                      >
                        {Number(p).toLocaleString()}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <TouchableOpacity
                  style={styles.gstRow}
                  onPress={() => setIncludeGst((v) => !v)}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={includeGst ? 'checkbox' : 'square-outline'}
                    size={20}
                    color={includeGst ? '#00B67A' : '#94A3B8'}
                  />
                  <Text style={styles.gstLabel}>Include 18% GST (wallet top-up tax)</Text>
                </TouchableOpacity>
              </View>

              {/* Estimate Breakdown Card */}
              <View style={styles.estimateCard}>
                <Text style={styles.estimateTitle}>Estimated Cost Breakdown</Text>
                <View style={styles.estimateRow}>
                  <Text style={styles.estimateKey}>Domestic Base Rate</Text>
                  <Text style={styles.estimateVal}>{fmtInr(calcResult.baseRate)}</Text>
                </View>
                <View style={styles.estimateRow}>
                  <Text style={styles.estimateKey}>Country Multiplier</Text>
                  <Text style={styles.estimateVal}>{calcCountry.multiplier}×</Text>
                </View>
                <View style={styles.estimateRow}>
                  <Text style={styles.estimateKey}>Effective Unit Rate</Text>
                  <Text style={styles.estimateVal}>
                    {isFreeQr ? '₹0.00 (Free QR)' : fmtInr(calcResult.effectiveRate, 3)}
                  </Text>
                </View>
                <View style={styles.estimateRow}>
                  <Text style={styles.estimateKey}>
                    Subtotal ({calcResult.vol.toLocaleString()} msgs)
                  </Text>
                  <Text style={styles.estimateVal}>{fmtInr(calcResult.subtotal)}</Text>
                </View>
                {includeGst && (
                  <View style={styles.estimateRow}>
                    <Text style={styles.estimateKey}>GST (18%)</Text>
                    <Text style={styles.estimateVal}>{fmtInr(calcResult.gstAmount)}</Text>
                  </View>
                )}
                <View style={styles.estimateDivider} />
                <View style={styles.estimateRow}>
                  <Text style={styles.estimateTotalLabel}>Total Estimated Cost</Text>
                  <Text style={styles.estimateTotalVal}>{fmtInr(calcResult.totalWithGst)}</Text>
                </View>

                <View
                  style={[
                    styles.sufficiencyBanner,
                    calcResult.sufficient ? styles.suffOk : styles.suffWarn,
                  ]}
                >
                  <Ionicons
                    name={calcResult.sufficient ? 'checkmark-circle' : 'alert-circle'}
                    size={16}
                    color={calcResult.sufficient ? '#15803D' : '#B45309'}
                  />
                  <Text
                    style={[
                      styles.suffText,
                      { color: calcResult.sufficient ? '#15803D' : '#B45309' },
                    ]}
                  >
                    {isFreeQr
                      ? 'Free QR channel active — ₹0.00 wallet credits required.'
                      : calcResult.sufficient
                      ? `Wallet balance (${fmtInr(walletBalance)}) is sufficient for this campaign.`
                      : `Shortfall of ${fmtInr(calcResult.shortfall)}. Top up wallet before launching.`}
                  </Text>
                </View>

                <TouchableOpacity style={styles.calcBtn} onPress={handleValidateCalculator}>
                  <Ionicons name="calculator-outline" size={17} color="#FFFFFF" />
                  <Text style={styles.calcBtnText}>Verify Estimate</Text>
                </TouchableOpacity>
              </View>
            </>
          )}

          {/* ================= TAB 3: RATE CARD ================= */}
          {activeTab === 'RATES' && (
            <>
              <View style={styles.searchBox}>
                <Ionicons name="search-outline" size={17} color="#94A3B8" />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search country or dial code (e.g. India, +971)..."
                  placeholderTextColor="#94A3B8"
                  value={rateSearch}
                  onChangeText={setRateSearch}
                />
                {rateSearch.length > 0 && (
                  <TouchableOpacity onPress={() => setRateSearch('')}>
                    <Ionicons name="close-circle" size={17} color="#94A3B8" />
                  </TouchableOpacity>
                )}
              </View>

              <Text style={styles.sectionTitle}>
                Official Meta Rate Card ({filteredCountryRates.length} regions)
              </Text>

              {filteredCountryRates.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="globe-outline" size={32} color="#94A3B8" />
                  <Text style={styles.emptyTitle}>No matching regions</Text>
                  <Text style={styles.emptySub}>Try searching another country name or code.</Text>
                </View>
              ) : (
                filteredCountryRates.map((item) => (
                  <View key={item.code} style={styles.rateCard}>
                    <View style={styles.rateCardTop}>
                      <Text style={styles.rateCountry}>
                        {item.flag}  {item.country}
                      </Text>
                      <View style={styles.codePill}>
                        <Text style={styles.codePillText}>{item.code}</Text>
                      </View>
                    </View>
                    <View style={styles.rateGrid}>
                      <View style={styles.rateCell}>
                        <Text style={styles.rateCellLabel}>Marketing</Text>
                        <Text style={styles.rateCellVal}>
                          {fmtInr(customRates.MARKETING * item.multiplier)}
                        </Text>
                      </View>
                      <View style={styles.rateCell}>
                        <Text style={styles.rateCellLabel}>Utility</Text>
                        <Text style={styles.rateCellVal}>
                          {fmtInr(customRates.UTILITY * item.multiplier)}
                        </Text>
                      </View>
                      <View style={styles.rateCell}>
                        <Text style={styles.rateCellLabel}>Auth</Text>
                        <Text style={styles.rateCellVal}>
                          {fmtInr(customRates.AUTHENTICATION * item.multiplier)}
                        </Text>
                      </View>
                      <View style={styles.rateCell}>
                        <Text style={styles.rateCellLabel}>Service</Text>
                        <Text style={styles.rateCellVal}>
                          {fmtInr(customRates.SERVICE * item.multiplier)}
                        </Text>
                      </View>
                    </View>
                  </View>
                ))
              )}
            </>
          )}

          {/* ================= TAB 4: BILLING & CAMPAIGN COST HISTORY ================= */}
          {activeTab === 'HISTORY' && (
            <>
              <View style={styles.txnFilterRow}>
                {['ALL', 'DEBIT', 'CREDIT'].map((f) => (
                  <TouchableOpacity
                    key={f}
                    style={[styles.txnFilterChip, txnFilter === f && styles.txnFilterChipActive]}
                    onPress={() => setTxnFilter(f)}
                  >
                    <Text
                      style={[
                        styles.txnFilterText,
                        txnFilter === f && styles.txnFilterTextActive,
                      ]}
                    >
                      {f === 'ALL' ? 'All' : f === 'DEBIT' ? 'Deductions' : 'Top-Ups'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.sectionTitle}>
                Recent Wallet Transactions ({filteredTransactions.length})
              </Text>
              {filteredTransactions.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="receipt-outline" size={32} color="#94A3B8" />
                  <Text style={styles.emptyTitle}>No transactions found</Text>
                  <Text style={styles.emptySub}>
                    Wallet recharges and campaign deductions will appear here.
                  </Text>
                </View>
              ) : (
                filteredTransactions.slice(0, 15).map((txn, idx) => {
                  const amt = safeNum(txn.amount, 0);
                  const isCredit = amt >= 0;
                  return (
                    <View key={txn._id || idx} style={styles.txnCard}>
                      <View
                        style={[
                          styles.txnIcon,
                          { backgroundColor: isCredit ? '#EDF9F2' : '#FEF2F2' },
                        ]}
                      >
                        <Ionicons
                          name={isCredit ? 'arrow-down' : 'arrow-up'}
                          size={16}
                          color={isCredit ? '#00875A' : '#EF4444'}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.txnDesc} numberOfLines={1}>
                          {txn.desc || txn.description || 'Wallet Transaction'}
                        </Text>
                        <Text style={styles.txnDate}>
                          {txn.createdAt
                            ? new Date(txn.createdAt).toLocaleString()
                            : txn.status || 'Completed'}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.txnAmount,
                          { color: isCredit ? '#00875A' : '#EF4444' },
                        ]}
                      >
                        {isCredit ? `+${fmtInr(amt)}` : fmtInr(amt)}
                      </Text>
                    </View>
                  );
                })
              )}

              <Text style={[styles.sectionTitle, { marginTop: 18 }]}>
                Campaign Cost Breakdown ({campaigns.length})
              </Text>
              {campaigns.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="megaphone-outline" size={30} color="#94A3B8" />
                  <Text style={styles.emptyTitle}>No campaigns yet</Text>
                  <Text style={styles.emptySub}>
                    Launch a campaign to see per-campaign cost and delivery totals.
                  </Text>
                </View>
              ) : (
                campaigns.slice(0, 8).map((c, idx) => {
                  const targeted = safeNum(
                    c.stats?.totalTargeted ?? c.targetAudience?.length,
                    0
                  );
                  const est =
                    c.channelType === 'FREE_QR' ? 0 : targeted * customRates.MARKETING;
                  return (
                    <View key={c._id || idx} style={styles.txnCard}>
                      <View style={[styles.txnIcon, { backgroundColor: '#EFF6FF' }]}>
                        <Ionicons name="megaphone-outline" size={16} color="#3B82F6" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.txnDesc} numberOfLines={1}>
                          {c.name || 'Campaign'}
                        </Text>
                        <Text style={styles.txnDate}>
                          {c.channelType || 'WHATSAPP'} • {targeted} contacts
                        </Text>
                      </View>
                      <Text style={styles.txnAmount}>{fmtInr(est)}</Text>
                    </View>
                  );
                })
              )}
            </>
          )}
        </ScrollView>
      )}

      {/* Date Range Modal */}
      <Modal
        visible={showDateModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDateModal(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowDateModal(false)}
        >
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Select Date Range</Text>
            {DATE_OPTIONS.map((opt) => {
              const active = selectedRange.id === opt.id;
              return (
                <TouchableOpacity
                  key={opt.id}
                  style={[styles.sheetRow, active && styles.sheetRowActive]}
                  onPress={() => {
                    setSelectedRange(opt);
                    setShowDateModal(false);
                  }}
                >
                  <Text style={[styles.sheetRowText, active && styles.sheetRowTextActive]}>
                    {opt.label}
                  </Text>
                  {active && <Ionicons name="checkmark" size={18} color="#00B67A" />}
                </TouchableOpacity>
              );
            })}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Country Picker Modal */}
      <Modal
        visible={showCountryModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCountryModal(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowCountryModal(false)}
        >
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Select Destination Country</Text>
            {COUNTRY_RATES.map((c) => {
              const active = calcCountry.code === c.code;
              return (
                <TouchableOpacity
                  key={c.code}
                  style={[styles.sheetRow, active && styles.sheetRowActive]}
                  onPress={() => {
                    setCalcCountry(c);
                    setShowCountryModal(false);
                  }}
                >
                  <Text style={[styles.sheetRowText, active && styles.sheetRowTextActive]}>
                    {c.flag}  {c.country} ({c.code}) — {c.multiplier}×
                  </Text>
                  {active && <Ionicons name="checkmark" size={18} color="#00B67A" />}
                </TouchableOpacity>
              );
            })}
          </View>
        </TouchableOpacity>
      </Modal>

      <QuickBottomBar navigation={navigation} activeTab="Home" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    paddingTop: Platform.OS === 'android' ? 4 : 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  headerSub: { fontSize: 11.5, color: '#64748B', marginTop: 1 },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  rangePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EDF9F2',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  rangePillText: { fontSize: 12, fontWeight: '700', color: '#00875A' },
  channelBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  channelBadgeFree: { backgroundColor: '#EDF9F2' },
  channelBadgeText: { fontSize: 11.5, fontWeight: '700', color: '#2563EB' },
  tabsBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  tabBtnActive: {
    backgroundColor: '#EDF9F2',
    borderWidth: 1,
    borderColor: '#00B67A',
  },
  tabText: { fontSize: 12, fontWeight: '600', color: '#64748B' },
  tabTextActive: { color: '#00875A', fontWeight: '700' },
  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10 },
  loadingText: { fontSize: 13, color: '#64748B' },
  body: { padding: 16, paddingBottom: 100 },
  heroCard: {
    backgroundColor: '#00875A',
    borderRadius: 18,
    padding: 18,
    marginBottom: 16,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  heroBadgeText: { fontSize: 10, fontWeight: '800', color: '#00875A' },
  topUpPill: {
    backgroundColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  topUpPillText: { fontSize: 11.5, fontWeight: '700', color: '#FFFFFF' },
  heroBalanceVal: { fontSize: 30, fontWeight: '900', color: '#FFFFFF' },
  heroBalanceSub: { fontSize: 12, color: '#DCFCE7', marginTop: 3, lineHeight: 17 },
  heroMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.2)',
  },
  heroMetricItem: { flex: 1, alignItems: 'center' },
  heroMetricVal: { fontSize: 14.5, fontWeight: '800', color: '#FFFFFF' },
  heroMetricLabel: { fontSize: 10.5, color: '#BBF7D0', marginTop: 2 },
  heroMetricDivider: { width: 1, height: 26, backgroundColor: 'rgba(255,255,255,0.2)' },
  lowBalanceBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 14,
    padding: 12,
    marginBottom: 16,
  },
  lowBalanceTitle: { fontSize: 12.5, fontWeight: '700', color: '#92400E' },
  lowBalanceSub: { fontSize: 11, color: '#B45309', marginTop: 1 },
  rechargeBtn: {
    backgroundColor: '#D97706',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  rechargeBtnText: { fontSize: 11.5, fontWeight: '700', color: '#FFFFFF' },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A', marginBottom: 10 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 18 },
  kpiCard: {
    width: '48.4%',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 13,
  },
  kpiTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  kpiIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiRateTag: { fontSize: 10.5, fontWeight: '700', color: '#64748B' },
  kpiLabel: { fontSize: 11.5, fontWeight: '600', color: '#64748B' },
  kpiValue: { fontSize: 18, fontWeight: '800', color: '#0F172A', marginTop: 2 },
  kpiSub: { fontSize: 10.5, color: '#94A3B8', marginTop: 2 },
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 14,
    marginBottom: 18,
  },
  quotaTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  quotaTitle: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  quotaPct: { fontSize: 12, fontWeight: '700', color: '#00875A' },
  quotaTrack: { height: 8, backgroundColor: '#F1F5F9', borderRadius: 4, overflow: 'hidden' },
  quotaFill: { height: '100%', backgroundColor: '#00B67A', borderRadius: 4 },
  quotaHelp: { fontSize: 11.5, color: '#64748B', marginTop: 8, lineHeight: 16 },
  distRow: { marginBottom: 12 },
  distHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  distLabel: { fontSize: 12.5, fontWeight: '600', color: '#334155' },
  distVal: { fontSize: 12, fontWeight: '700', color: '#0F172A' },
  distTrack: { height: 7, backgroundColor: '#F1F5F9', borderRadius: 4, overflow: 'hidden' },
  distFill: { height: '100%', borderRadius: 4 },
  compareCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 14,
    marginBottom: 18,
  },
  compareCol: { flex: 1, paddingHorizontal: 4 },
  compareDivider: { width: 1, backgroundColor: '#E2E8F0', marginHorizontal: 10 },
  compareBadgeFree: {
    alignSelf: 'flex-start',
    backgroundColor: '#EDF9F2',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 6,
  },
  compareBadgeFreeText: { fontSize: 10.5, fontWeight: '700', color: '#00875A' },
  compareBadgeMeta: {
    alignSelf: 'flex-start',
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 6,
  },
  compareBadgeMetaText: { fontSize: 10.5, fontWeight: '700', color: '#2563EB' },
  comparePrice: { fontSize: 14.5, fontWeight: '800', color: '#0F172A', marginBottom: 4 },
  compareDesc: { fontSize: 11.5, color: '#64748B', lineHeight: 16 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 6 },
  dropdownBtn: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  dropdownText: { fontSize: 13.5, fontWeight: '600', color: '#0F172A' },
  catChipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catChip: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 10,
  },
  catChipActive: { backgroundColor: '#EDF9F2', borderColor: '#00B67A' },
  catChipText: { fontSize: 12.5, fontWeight: '600', color: '#475569' },
  catChipTextActive: { color: '#00875A', fontWeight: '700' },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
  },
  inputError: { borderColor: '#EF4444' },
  errorText: { fontSize: 11.5, color: '#EF4444', marginTop: 4 },
  presetRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  presetChip: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    paddingVertical: 7,
    borderRadius: 8,
    alignItems: 'center',
  },
  presetChipActive: { backgroundColor: '#EDF9F2', borderWidth: 1, borderColor: '#00B67A' },
  presetChipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  presetChipTextActive: { color: '#00875A', fontWeight: '700' },
  gstRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
  gstLabel: { fontSize: 12.5, fontWeight: '600', color: '#334155' },
  estimateCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
  },
  estimateTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A', marginBottom: 12 },
  estimateRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  estimateKey: { fontSize: 12.5, color: '#64748B' },
  estimateVal: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  estimateDivider: { height: 1, backgroundColor: '#F1F5F9', marginVertical: 10 },
  estimateTotalLabel: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  estimateTotalVal: { fontSize: 18, fontWeight: '900', color: '#00875A' },
  sufficiencyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    marginTop: 12,
    marginBottom: 14,
  },
  suffOk: { backgroundColor: '#DCFCE7' },
  suffWarn: { backgroundColor: '#FEF3C7' },
  suffText: { fontSize: 12, fontWeight: '600', flex: 1 },
  calcBtn: {
    backgroundColor: '#00B67A',
    borderRadius: 12,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  calcBtnText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    gap: 8,
    marginBottom: 14,
  },
  searchInput: { flex: 1, fontSize: 13, color: '#0F172A' },
  rateCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  rateCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  rateCountry: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  codePill: { backgroundColor: '#F1F5F9', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  codePillText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  rateGrid: { flexDirection: 'row', justifyContent: 'space-between' },
  rateCell: { flex: 1 },
  rateCellLabel: { fontSize: 10.5, color: '#94A3B8' },
  rateCellVal: { fontSize: 12.5, fontWeight: '700', color: '#0F172A', marginTop: 2 },
  txnFilterRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  txnFilterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  txnFilterChipActive: { backgroundColor: '#EDF9F2', borderColor: '#00B67A' },
  txnFilterText: { fontSize: 12, fontWeight: '600', color: '#64748B' },
  txnFilterTextActive: { color: '#00875A', fontWeight: '700' },
  txnCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    gap: 10,
  },
  txnIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txnDesc: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  txnDate: { fontSize: 11, color: '#64748B', marginTop: 2 },
  txnAmount: { fontSize: 13.5, fontWeight: '800', color: '#0F172A' },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 26,
    alignItems: 'center',
  },
  emptyTitle: { fontSize: 14.5, fontWeight: '700', color: '#0F172A', marginTop: 8 },
  emptySub: { fontSize: 12, color: '#64748B', textAlign: 'center', marginTop: 4 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 34,
  },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A', marginBottom: 10 },
  sheetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  sheetRowActive: { backgroundColor: '#F7FCF9', borderRadius: 8, paddingHorizontal: 8 },
  sheetRowText: { fontSize: 13.5, color: '#334155' },
  sheetRowTextActive: { fontWeight: '700', color: '#00875A' },
});
