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
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import {
  authService,
  billingService,
  teamService,
} from '../../services/api';
import { validateForm } from '../../utils/validation';

const COLORS = {
  bg: '#F4F7F5',
  surface: '#FFFFFF',
  surfaceMuted: '#F8FAF8',
  border: '#E2EAE5',
  forest: '#0F3D2E',
  brand: '#135D3E',
  brandAccent: '#10B981',
  brandSoft: '#E6F4ED',
  ink: '#0F172A',
  secondary: '#475569',
  muted: '#64748B',
  amber: '#D97706',
  amberSoft: '#FEF3C7',
  blue: '#1D4ED8',
  blueSoft: '#DBEAFE',
  indigo: '#4338CA',
  indigoSoft: '#E0E7FF',
  red: '#DC2626',
  redSoft: '#FEE2E2',
};

const TABS = [
  { key: 'overview', label: 'Active Plan', icon: 'shield-checkmark-outline' },
  { key: 'plans', label: 'Plans & Upgrade', icon: 'ribbon-outline' },
  { key: 'wcc', label: 'WCC Credits', icon: 'wallet-outline' },
  { key: 'history', label: 'Payments', icon: 'receipt-outline' },
  { key: 'statement', label: 'Statement', icon: 'document-text-outline' },
  { key: 'tax', label: 'Billing & Tax', icon: 'business-outline' },
];

const PLANS = [
  {
    id: 'free',
    name: 'Free Starter',
    badge: 'Starter',
    monthlyPrice: 0,
    tagline: 'Essential QR & starter CRM workspace',
    contacts: '500 Contacts',
    agents: '1 Agent',
    campaigns: '1 Campaign',
    chatbots: '1 Bot (3 nodes)',
    features: [
      'Free QR WhatsApp Web Link',
      'Up to 500 Contacts & 5 Labels',
      '5 Quick Replies & 5 Custom Fields',
      'Template Gallery Access',
      '1 Month Chat Backup',
    ],
  },
  {
    id: 'basic',
    name: 'Growth Basic',
    badge: 'Popular',
    monthlyPrice: 899,
    tagline: 'Official Meta Cloud API for growing SMBs',
    contacts: 'Unlimited Contacts',
    agents: '5 Agents',
    campaigns: 'Unlimited Campaigns',
    chatbots: '3 Bots (20 nodes)',
    features: [
      'Official WhatsApp Cloud API',
      'Unlimited Contacts & Campaigns',
      'Schedule & Duplicate Campaigns',
      'Template Analytics & Advanced Filters',
      '1 App Integration & 6 Months Backup',
    ],
  },
  {
    id: 'growth',
    name: 'Growth Pro',
    badge: 'Recommended',
    monthlyPrice: 1299,
    tagline: 'Automation, Developer APIs & CSV workflows',
    contacts: 'Unlimited Contacts',
    agents: '5 Agents',
    campaigns: 'Unlimited Campaigns',
    chatbots: '25 Bots (50 nodes)',
    features: [
      'Everything in Growth Basic',
      '25 Automated Chatbot Flows',
      'Developer REST API (240 req/min)',
      'Export Contacts & Campaign Results',
      '2 App Integrations & 12 Months Backup',
    ],
  },
  {
    id: 'professional',
    name: 'Business Scale',
    badge: 'Scale',
    monthlyPrice: 2500,
    tagline: 'Full Commerce, Webhooks & Multi-number OS',
    contacts: 'Unlimited Contacts',
    agents: '15+ Agents',
    campaigns: 'Unlimited Campaigns',
    chatbots: 'Unlimited Bots',
    features: [
      'Full Business OS & Commerce Hub',
      'Custom Webhooks & Retargeting',
      'Round-Robin Team Auto-Assignment',
      'Multiple WhatsApp Numbers Support',
      'Priority Support & Full API Suite',
    ],
  },
  {
    id: 'enterprise',
    name: 'Enterprise Custom',
    badge: 'Custom',
    monthlyPrice: null,
    tagline: 'Dedicated throughput, SLA & white-glove onboarding',
    contacts: 'Unlimited Contacts',
    agents: 'Unlimited Team',
    campaigns: 'High TPS Queue',
    chatbots: 'Custom AI Agents',
    features: [
      'Custom Per-Conversation WCC Rates',
      'Dedicated Account Manager & SLA',
      'Custom ERP / CRM Webhooks Setup',
      'Multi-Branch Organization Governance',
      'Custom GST Invoicing & PO Terms',
    ],
  },
];

const BILLING_CYCLES = [
  { key: 'monthly', label: 'Monthly', months: 1, discountPct: 0 },
  { key: 'quarterly', label: 'Quarterly', months: 3, discountPct: 0 },
  { key: 'yearly', label: 'Yearly', months: 12, discountPct: 0 },
];

const WCC_PRESETS = [1000, 2500, 5000, 10000, 25000];

const COUNTRIES = [
  'India',
  'United States',
  'United Kingdom',
  'Canada',
  'Australia',
  'Germany',
  'France',
  'Singapore',
  'UAE',
  'Other',
];

const TAX_TYPES = [
  'GST (Goods and Services Tax)',
  'VAT (Value Added Tax)',
  'HST (Harmonized Sales Tax)',
  'SST (Sales and Service Tax)',
  'Corporate Tax ID',
  'EIN (Employer Identification Number)',
  'Other',
];

const ENTERPRISE_COMPANY_SIZES = ['1-10', '11-50', '51-200', '201-500', '500+'];
const ENTERPRISE_VOLUMES = [
  '10,000 - 50,000 / mo',
  '50,000 - 250,000 / mo',
  '250,000 - 1M / mo',
  '1M+ / mo',
];
const ENTERPRISE_AGENTS = [
  '1-10 Agents',
  '11-25 Agents',
  '26-50 Agents',
  '50+ Agents',
];
const ENTERPRISE_FEATURES = [
  'Dedicated Account Manager',
  'Custom API / Webhooks',
  'Multi-Branch Business OS',
  'High-Throughput Broadcasts',
  'Custom WCC Rate Card',
  'AI Chatbot Flow Onboarding',
];

const STATUS_FILTERS = ['All', 'Paid', 'Processing', 'Failed'];
const STATEMENT_FILTERS = ['All', 'Credits', 'Debits'];

const WCC_RATE_GUIDE = [
  { category: 'Marketing', rate: '₹0.78', desc: 'Promotions, offers, re-engagement broadcasts' },
  { category: 'Utility', rate: '₹0.12', desc: 'Order updates, bills, payment alerts' },
  { category: 'Authentication', rate: '₹0.12', desc: 'OTP & login verification codes' },
  { category: 'Service (User-Initiated)', rate: 'Free', desc: '24-hour customer care replies (within tier)' },
];

const moneyRound = (val) => Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;

const formatINR = (val, decimals = 2) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return decimals === 0 ? '₹0' : '₹0.00';
  const sign = num < 0 ? '-' : '';
  return `${sign}₹${Math.abs(num).toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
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

const formatDateTime = (dateStr) => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const isValidIsoDate = (s) => {
  if (!s || !String(s).trim()) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s).trim())) return false;
  const d = new Date(`${String(s).trim()}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime());
};

const normalizeStatus = (status) => {
  const s = String(status || 'Paid').trim();
  const low = s.toLowerCase();
  if (low === 'paid' || low === 'success' || low === 'captured') {
    return { label: 'Paid', bg: COLORS.brandSoft, color: COLORS.brand };
  }
  if (low === 'failed' || low === 'error' || low === 'cancelled') {
    return { label: 'Failed', bg: COLORS.redSoft, color: COLORS.red };
  }
  return { label: s || 'Processing', bg: COLORS.amberSoft, color: COLORS.amber };
};

const classifyTxnDirection = (txn) => {
  if (txn?.type === 'credit') return 'credit';
  if (txn?.type === 'debit') return 'debit';
  const desc = String(txn?.desc || txn?.description || '').toLowerCase();
  if (
    desc.includes('top-up') ||
    desc.includes('topup') ||
    desc.includes('credit_topup') ||
    desc.includes('recharge') ||
    desc.includes('refund')
  ) {
    return 'credit';
  }
  return 'debit';
};

function QuotaProgressCard({ title, used = 0, limit = 0, icon, unit = '', activeFlag }) {
  const isUnlimited =
    limit === -1 ||
    String(limit).toLowerCase() === 'unlimited';
  const numericUsed = Number(used || 0);
  const numericLimit = Number(limit || 0);
  const pct = isUnlimited
    ? 18
    : numericLimit > 0
    ? Math.min(100, Math.round((numericUsed / numericLimit) * 100))
    : 0;
  const isNear = !isUnlimited && numericLimit > 0 && pct >= 85;
  const barColor = isNear ? COLORS.amber : COLORS.brand;

  return (
    <View style={styles.quotaCard}>
      <View style={styles.quotaTop}>
        <View style={styles.quotaIconWrap}>
          <Ionicons name={icon} size={17} color={COLORS.brand} />
        </View>
        {activeFlag !== undefined ? (
          <View
            style={[
              styles.capPill,
              { backgroundColor: activeFlag ? COLORS.brandSoft : COLORS.surfaceMuted },
            ]}
          >
            <Text
              style={[
                styles.capPillTxt,
                { color: activeFlag ? COLORS.brand : COLORS.muted },
              ]}
            >
              {activeFlag ? 'Enabled' : 'Locked'}
            </Text>
          </View>
        ) : (
          <Text style={[styles.quotaCount, isNear && { color: COLORS.amber }]}>
            {numericUsed}
            {unit}{' '}
            <Text style={styles.quotaMax}>
              / {isUnlimited ? 'Unlimited' : `${numericLimit}${unit}`}
            </Text>
          </Text>
        )}
      </View>
      <Text style={styles.quotaTitle}>{title}</Text>
      {activeFlag === undefined && (
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${pct}%`, backgroundColor: barColor }]} />
        </View>
      )}
    </View>
  );
}

export default function PlanBillingCenterScreen({ navigation, route }) {
  const initialTab = route?.params?.initialTab || 'overview';
  const [activeTab, setActiveTab] = useState(
    TABS.some((t) => t.key === initialTab) ? initialTab : 'overview'
  );
  const [subView, setSubView] = useState('main'); // 'main' | 'checkout' | 'invoice' | 'billingForm' | 'taxForm' | 'salesForm'

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');

  // Live backend state
  const [profile, setProfile] = useState(null);
  const [limits, setLimits] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [inquiries, setInquiries] = useState([]);

  // Upgrade & Checkout state
  const [billingCycle, setBillingCycle] = useState('monthly'); // 'monthly' | 'quarterly' | 'yearly'
  const [checkoutPlan, setCheckoutPlan] = useState(null);
  const [checkoutOrder, setCheckoutOrder] = useState(null);
  const [switchingPlan, setSwitchingPlan] = useState(false);
  const [creatingOrder, setCreatingOrder] = useState(false);

  // WCC Credits Wallet state
  const [wccPreset, setWccPreset] = useState(5000);
  const [wccCustom, setWccCustom] = useState('');
  const [wccErrors, setWccErrors] = useState({});
  const [creatingWccOrder, setCreatingWccOrder] = useState(false);
  const [pendingWccOrder, setPendingWccOrder] = useState(null);
  const [checkingOrderStatus, setCheckingOrderStatus] = useState(false);

  // Payment History & Financial Statement filters
  const [txnSearch, setTxnSearch] = useState('');
  const [txnStatusFilter, setTxnStatusFilter] = useState('All');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [statementFilter, setStatementFilter] = useState('All');
  const [lookupOrderId, setLookupOrderId] = useState('');
  const [lookupErr, setLookupErr] = useState('');

  // Selected Invoice View state
  const [selectedTxn, setSelectedTxn] = useState(null);

  // Billing Address Form state
  const [bBusinessName, setBBusinessName] = useState('');
  const [bBillingName, setBBillingName] = useState('');
  const [bAddress, setBAddress] = useState('');
  const [bCity, setBCity] = useState('');
  const [bState, setBState] = useState('');
  const [bZip, setBZip] = useState('');
  const [bCountry, setBCountry] = useState('India');
  const [bCountryOpen, setBCountryOpen] = useState(false);
  const [bPhone, setBPhone] = useState('');
  const [bEmail, setBEmail] = useState('');
  const [bErrors, setBErrors] = useState({});
  const [savingBilling, setSavingBilling] = useState(false);

  // Tax Information Form state
  const [tTaxType, setTTaxType] = useState('GST (Goods and Services Tax)');
  const [tTaxTypeOpen, setTTaxTypeOpen] = useState(false);
  const [tTaxId, setTTaxId] = useState('');
  const [tGst, setTGst] = useState('');
  const [tRegAddress, setTRegAddress] = useState('');
  const [tCity, setTCity] = useState('');
  const [tState, setTState] = useState('');
  const [tZip, setTZip] = useState('');
  const [tErrors, setTErrors] = useState({});
  const [savingTax, setSavingTax] = useState(false);

  // Enterprise Contact Sales Form state
  const [sFullName, setSFullName] = useState('');
  const [sEmail, setSEmail] = useState('');
  const [sPhone, setSPhone] = useState('');
  const [sCompany, setSCompany] = useState('');
  const [sCompanySize, setSCompanySize] = useState('11-50');
  const [sVolume, setSVolume] = useState('50,000 - 250,000 / mo');
  const [sAgents, setSAgents] = useState('11-25 Agents');
  const [sFeatures, setSFeatures] = useState(['Dedicated Account Manager']);
  const [sMessage, setSMessage] = useState('');
  const [sErrors, setSErrors] = useState({});
  const [sendingSales, setSendingSales] = useState(false);

  const hydrateFormsFromProfile = useCallback((p) => {
    if (!p) return;
    setBBusinessName(p.businessName || p.company || p.name || '');
    setBBillingName(p.billingName || p.businessName || p.name || '');
    setBAddress(p.billingAddress || p.address || '');
    setBCity(p.billingCity || p.city || '');
    setBState(p.billingState || p.state || '');
    setBZip(p.billingZipcode || p.zipcode || '');
    setBCountry(p.billingCountry || p.country || 'India');
    setBPhone(p.mobileNumber || p.phone || '');
    setBEmail(p.emailId || p.email || '');

    setTTaxType(p.taxType || 'GST (Goods and Services Tax)');
    setTTaxId(p.billingTaxId || p.gst || '');
    setTGst(p.gst || p.billingTaxId || '');
    setTRegAddress(p.billingAddress || p.address || '');
    setTCity(p.billingCity || p.city || '');
    setTState(p.billingState || p.state || '');
    setTZip(p.billingZipcode || p.zipcode || '');

    setSFullName((prev) => prev || p.name || '');
    setSEmail((prev) => prev || p.email || '');
    setSPhone((prev) => prev || p.phone || '');
    setSCompany((prev) => prev || p.businessName || p.company || '');
  }, []);

  const loadWorkspace = useCallback(async () => {
    setLoadError('');
    try {
      const [prof, lim, txns, salesInq] = await Promise.all([
        authService.getUserProfile().catch(() => authService.getCurrentUser()),
        teamService.getAccountLimits(),
        billingService.getTransactions(),
        teamService.getSalesInquiries(),
      ]);
      setProfile(prof || null);
      hydrateFormsFromProfile(prof);
      setLimits(lim || null);
      setTransactions(Array.isArray(txns) ? txns : []);
      setInquiries(Array.isArray(salesInq) ? salesInq : []);
    } catch (err) {
      setLoadError(err?.response?.data?.message || err.message || 'Unable to load billing workspace.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [hydrateFormsFromProfile]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadWorkspace();
  }, [loadWorkspace]);

  // Derived Plan & Expiry metrics
  const planInfo = useMemo(() => {
    const rawPlan = String(profile?.subscriptionPlan || 'free').toLowerCase();
    const matched = PLANS.find((p) => p.id === rawPlan) || PLANS[0];
    const credits = Number(profile?.credits ?? 0);
    let daysRemaining = 0;
    let totalDays = 30;
    let expiryDisplay = 'Lifetime Free Tier';
    let progressPct = 100;

    if (profile?.subscriptionEndDate && rawPlan !== 'free') {
      const end = new Date(profile.subscriptionEndDate);
      if (!Number.isNaN(end.getTime())) {
        daysRemaining = Math.max(0, Math.ceil((end.getTime() - Date.now()) / (1000 * 60 * 60 * 24)));
        totalDays = daysRemaining > 90 ? 365 : daysRemaining > 31 ? 90 : 30;
        progressPct = Math.min(100, Math.max(4, Math.round((daysRemaining / totalDays) * 100)));
        expiryDisplay = formatDateTime(end);
      }
    }

    return {
      planId: rawPlan,
      planName: matched.name,
      isFree: rawPlan === 'free',
      credits: Number.isFinite(credits) ? credits : 0,
      daysRemaining,
      expiryDisplay,
      progressPct,
    };
  }, [profile]);

  // Derived Payment KPIs & Filtered Lists
  const paymentMetrics = useMemo(() => {
    let totalSpent = 0;
    let paidCount = 0;
    let processingCount = 0;
    let lastRenewal = null;

    transactions.forEach((t) => {
      const norm = normalizeStatus(t.status).label;
      if (norm === 'Paid') {
        totalSpent += Number(t.amount || 0);
        paidCount += 1;
        if (!lastRenewal && String(t.desc || t.description || '').toLowerCase().includes('plan')) {
          lastRenewal = t;
        }
      } else if (norm === 'Processing') {
        processingCount += 1;
      }
    });

    return {
      totalSpent,
      paidCount,
      processingCount,
      lastRenewalAmt: lastRenewal ? Number(lastRenewal.amount || 0) : 0,
      lastRenewalDate: lastRenewal ? formatDate(lastRenewal.date || lastRenewal.createdAt) : '—',
    };
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    const q = txnSearch.trim().toLowerCase();
    const startOk = startDate.trim() && isValidIsoDate(startDate) ? new Date(`${startDate.trim()}T00:00:00.000Z`) : null;
    const endOk = endDate.trim() && isValidIsoDate(endDate) ? new Date(`${endDate.trim()}T23:59:59.999Z`) : null;

    return transactions.filter((t) => {
      const stLabel = normalizeStatus(t.status).label;
      if (txnStatusFilter !== 'All' && stLabel !== txnStatusFilter) return false;

      if (startOk || endOk) {
        const dt = new Date(t.date || t.createdAt);
        if (Number.isNaN(dt.getTime())) return false;
        if (startOk && dt < startOk) return false;
        if (endOk && dt > endOk) return false;
      }

      if (!q) return true;
      const tid = String(t.transactionId || t._id || '').toLowerCase();
      const desc = String(t.desc || t.description || '').toLowerCase();
      const mode = String(t.paymentMode || t.metadata?.paymentMethod || '').toLowerCase();
      return tid.includes(q) || desc.includes(q) || mode.includes(q);
    });
  }, [endDate, startDate, transactions, txnSearch, txnStatusFilter]);

  const statementSummary = useMemo(() => {
    let totalCredited = 0;
    let totalDebited = 0;
    const rows = transactions.map((t) => {
      const dir = classifyTxnDirection(t);
      const amt = Number(t.amount || 0);
      if (dir === 'credit') totalCredited += amt;
      else totalDebited += amt;
      return { ...t, direction: dir };
    });

    const filtered = rows.filter((r) => {
      if (statementFilter === 'Credits') return r.direction === 'credit';
      if (statementFilter === 'Debits') return r.direction === 'debit';
      return true;
    });

    return {
      totalCredited,
      totalDebited,
      netFlow: totalCredited - totalDebited,
      rows: filtered,
    };
  }, [statementFilter, transactions]);

  // Checkout calculation for chosen plan & cycle
  const checkoutNumbers = useMemo(() => {
    if (!checkoutPlan || !checkoutPlan.monthlyPrice) {
      return { months: 1, subtotal: 0, gst: 0, total: 0 };
    }
    const cycleObj = BILLING_CYCLES.find((c) => c.key === billingCycle) || BILLING_CYCLES[0];
    const subtotal = moneyRound(checkoutPlan.monthlyPrice * cycleObj.months);
    const gst = moneyRound(subtotal * 0.18);
    const total = moneyRound(subtotal + gst);
    return { months: cycleObj.months, subtotal, gst, total };
  }, [billingCycle, checkoutPlan]);

  // WCC top-up calculation
  const wccAmountNum = useMemo(() => {
    if (wccCustom.trim()) {
      const n = Number(wccCustom);
      return Number.isFinite(n) ? n : 0;
    }
    return wccPreset;
  }, [wccCustom, wccPreset]);

  const wccSummary = useMemo(() => {
    const base = Math.max(0, wccAmountNum);
    const gst = moneyRound(base * 0.18);
    const total = moneyRound(base + gst);
    return { base, gst, total };
  }, [wccAmountNum]);

  // ================= ACTIONS =================
  const handleSelectPlan = (plan) => {
    if (plan.id === planInfo.planId) return;
    if (plan.id === 'enterprise') {
      setSubView('salesForm');
      return;
    }
    setCheckoutPlan(plan);
    setCheckoutOrder(null);
    setSubView('checkout');
  };

  const handleDirectPlanSwitch = async () => {
    if (!checkoutPlan) return;
    setSwitchingPlan(true);
    try {
      const cycleObj = BILLING_CYCLES.find((c) => c.key === billingCycle) || BILLING_CYCLES[0];
      const endDate = new Date();
      endDate.setDate(endDate.getDate() + cycleObj.months * 30);

      await teamService.updateSubscription({
        subscriptionPlan: checkoutPlan.id,
        subscriptionEndDate: endDate.toISOString(),
      });
      Alert.alert(
        'Subscription Updated',
        `Your workspace is now on the ${checkoutPlan.name} plan.`
      );
      setSubView('main');
      setActiveTab('overview');
      loadWorkspace();
    } catch (err) {
      Alert.alert(
        'Plan Switch Failed',
        err?.response?.data?.message || err.message || 'Could not update subscription.'
      );
    } finally {
      setSwitchingPlan(false);
    }
  };

  const handleCreateSubscriptionOrder = async () => {
    if (!checkoutPlan || checkoutPlan.monthlyPrice === 0) {
      return handleDirectPlanSwitch();
    }
    setCreatingOrder(true);
    try {
      const res = await billingService.createRazorpayOrder({
        scenario: 'subscription',
        amount: checkoutNumbers.total,
        planType: checkoutPlan.id,
        billingCycle,
      });
      setCheckoutOrder({
        orderId: res?.orderId || res?.order?.id,
        transactionId: res?.transactionId,
        amount: res?.amount || checkoutNumbers.total,
      });
      Alert.alert(
        'Payment Order Created',
        `Razorpay Order ${res?.orderId || res?.order?.id || ''} (${res?.transactionId || ''}) initialized for ${formatINR(checkoutNumbers.total)}. Use Check Status once payment clears.`
      );
      loadWorkspace();
    } catch (err) {
      Alert.alert(
        'Order Failed',
        err?.response?.data?.message || err.message || 'Could not initiate Razorpay order.'
      );
    } finally {
      setCreatingOrder(false);
    }
  };

  const handleCreateWccTopupOrder = async () => {
    const valStr = wccCustom.trim() || String(wccPreset);
    const { isValid, errors } = validateForm({
      wccAmount: {
        value: valStr,
        required: true,
        number: true,
        min: 100,
        max: 500000,
        label: 'Recharge Amount',
      },
    });
    setWccErrors(errors);
    if (!isValid) return;

    setCreatingWccOrder(true);
    try {
      const res = await billingService.createRazorpayOrder({
        scenario: 'credit_topup',
        amount: wccSummary.total,
        topupAmount: wccSummary.base,
      });
      const orderInfo = {
        orderId: res?.orderId || res?.order?.id,
        transactionId: res?.transactionId,
        amount: res?.amount || wccSummary.total,
        baseCredits: wccSummary.base,
      };
      setPendingWccOrder(orderInfo);
      Alert.alert(
        'Top-up Order Created',
        `Order ${orderInfo.orderId || ''} created for ${formatINR(wccSummary.total)} (adds ${formatINR(wccSummary.base)} WCC credits upon payment capture).`
      );
      loadWorkspace();
    } catch (err) {
      Alert.alert(
        'Top-up Failed',
        err?.response?.data?.message || err.message || 'Could not initiate WCC recharge order.'
      );
    } finally {
      setCreatingWccOrder(false);
    }
  };

  const handleCheckOrderStatus = async (orderId) => {
    if (!orderId) return;
    setCheckingOrderStatus(true);
    try {
      const details = await billingService.getOrderStatus(orderId);
      const st = details?.status || details?.orderStatus || 'created';
      Alert.alert(
        'Order Status',
        `Order: ${orderId}\nStatus: ${String(st).toUpperCase()}\nAmount: ${formatINR(
          details?.amount ? Number(details.amount) / 100 : 0
        )}`
      );
      loadWorkspace();
    } catch (err) {
      Alert.alert(
        'Status Check Failed',
        err?.response?.data?.message || err.message || 'Unable to verify order status.'
      );
    } finally {
      setCheckingOrderStatus(false);
    }
  };

  const handleSaveBillingAddress = async () => {
    const { isValid, errors } = validateForm({
      bBusinessName: { value: bBusinessName, required: true, minLength: 2, label: 'Business Name' },
      bAddress: { value: bAddress, required: true, minLength: 5, label: 'Street Address' },
      bCity: { value: bCity, required: true, minLength: 2, label: 'City' },
      bState: { value: bState, required: true, minLength: 2, label: 'State' },
      bZip: { value: bZip, required: true, minLength: 4, label: 'Postal Code' },
      bPhone: { value: bPhone, phone: true, label: 'Billing Phone' },
      bEmail: { value: bEmail, email: true, label: 'Billing Email' },
    });
    setBErrors(errors);
    if (!isValid) return;

    setSavingBilling(true);
    try {
      const updated = await authService.updateUserProfile({
        businessName: bBusinessName.trim(),
        billingName: bBillingName.trim() || bBusinessName.trim(),
        billingAddress: bAddress.trim(),
        billingCity: bCity.trim(),
        billingState: bState.trim(),
        billingZipcode: bZip.trim(),
        billingCountry: bCountry.trim() || 'India',
        mobileNumber: bPhone.trim(),
        emailId: bEmail.trim(),
      });
      if (updated) {
        setProfile(updated);
        hydrateFormsFromProfile(updated);
      }
      Alert.alert('Saved', 'Billing address saved to your MessBee account.');
      setSubView('main');
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err?.response?.data?.message || err.message || 'Failed to save billing address.'
      );
    } finally {
      setSavingBilling(false);
    }
  };

  const handleSaveTaxInfo = async () => {
    const normalizedTaxId = tTaxId.trim().toUpperCase();
    const isGstSelected = String(tTaxType).toLowerCase().includes('gst');
    const { isValid, errors } = validateForm({
      tTaxId: {
        value: normalizedTaxId,
        required: true,
        custom: (val) => {
          if (isGstSelected && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(val)) {
            return 'Enter valid 15-character GSTIN (e.g. 29ABCDE1234F1Z5).';
          }
          if (val.length < 5) return 'Tax ID must be at least 5 characters.';
          return null;
        },
        label: 'Tax ID / GSTIN',
      },
      tRegAddress: { value: tRegAddress, required: true, minLength: 5, label: 'Registered Address' },
      tCity: { value: tCity, required: true, minLength: 2, label: 'City' },
      tState: { value: tState, required: true, minLength: 2, label: 'State' },
      tZip: { value: tZip, required: true, minLength: 4, label: 'Postal Code' },
    });
    setTErrors(errors);
    if (!isValid) return;

    setSavingTax(true);
    try {
      const updated = await authService.updateUserProfile({
        taxType: tTaxType,
        billingTaxId: normalizedTaxId,
        gst: normalizedTaxId || tGst.trim().toUpperCase(),
        billingAddress: tRegAddress.trim(),
        billingCity: tCity.trim(),
        billingState: tState.trim(),
        billingZipcode: tZip.trim(),
      });
      if (updated) {
        setProfile(updated);
        hydrateFormsFromProfile(updated);
      }
      Alert.alert('Tax Info Saved', 'Your GST / Tax registration details have been updated.');
      setSubView('main');
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err?.response?.data?.message || err.message || 'Failed to save tax information.'
      );
    } finally {
      setSavingTax(false);
    }
  };

  const handleSubmitContactSales = async () => {
    const { isValid, errors } = validateForm({
      sFullName: { value: sFullName, required: true, minLength: 2, label: 'Full Name' },
      sEmail: { value: sEmail, required: true, email: true, label: 'Work Email' },
      sPhone: { value: sPhone, required: true, phone: true, label: 'Phone / WhatsApp' },
      sCompany: { value: sCompany, required: true, minLength: 2, label: 'Company Name' },
    });
    setSErrors(errors);
    if (!isValid) return;

    setSendingSales(true);
    try {
      const res = await teamService.contactSales({
        fullName: sFullName.trim(),
        email: sEmail.trim().toLowerCase(),
        phone: sPhone.trim(),
        company: sCompany.trim(),
        companySize: sCompanySize,
        messageVolume: sVolume,
        agentsNeeded: sAgents,
        selectedFeatures: sFeatures,
        message: sMessage.trim(),
      });
      Alert.alert(
        'Inquiry Submitted',
        `Enterprise request ${res?.inquiryId || ''} registered. Our team will reach out shortly.`
      );
      setSMessage('');
      setSubView('main');
      loadWorkspace();
    } catch (err) {
      Alert.alert(
        'Submission Failed',
        err?.response?.data?.message || err.message || 'Could not submit inquiry.'
      );
    } finally {
      setSendingSales(false);
    }
  };

  const toggleEnterpriseFeature = (feat) => {
    setSFeatures((prev) =>
      prev.includes(feat) ? prev.filter((f) => f !== feat) : [...prev, feat]
    );
  };

  const openInvoiceForTxn = (txn) => {
    setSelectedTxn(txn);
    setSubView('invoice');
  };

  const handleShareInvoice = async (txn) => {
    if (!txn) return;
    const total = Number(txn.amount || 0);
    const subtotal = moneyRound(total / 1.18);
    const gstAmt = moneyRound(total - subtotal);
    const invNo = txn.transactionId || txn._id || 'TXN';
    const msg = [
      `*MESSBEE TAX INVOICE: ${invNo}*`,
      `Date: ${formatDate(txn.date || txn.createdAt)}`,
      `From: MessBee Solutions Pvt Ltd (GSTIN: 29ABCDE1234F1Z5)`,
      `Bill To: ${profile?.billingName || profile?.businessName || profile?.name || 'Customer'}`,
      profile?.billingTaxId ? `Customer Tax ID: ${profile.billingTaxId}` : '',
      `\nDescription: ${txn.desc || txn.description || 'Platform Charge'}`,
      `Subtotal: ${formatINR(subtotal)}`,
      `GST (18%): ${formatINR(gstAmt)}`,
      `*Total Amount: ${formatINR(total)}*`,
      `Status: ${normalizeStatus(txn.status).label}`,
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await Share.share({ title: `Invoice ${invNo}`, message: msg });
    } catch (_) {}
  };

  const handleExportStatement = async () => {
    if (statementSummary.rows.length === 0) {
      Alert.alert('Nothing to Export', 'No transactions match this statement filter.');
      return;
    }
    const lines = [
      `*MESSBEE FINANCIAL STATEMENT (${statementFilter})*`,
      `Wallet Credits Balance: ${formatINR(planInfo.credits)}`,
      `Total Credits: ${formatINR(statementSummary.totalCredited)}`,
      `Total Debits: ${formatINR(statementSummary.totalDebited)}`,
      `\nRecent Entries:`,
      ...statementSummary.rows.slice(0, 30).map((r) => {
        const sign = r.direction === 'credit' ? '+' : '-';
        return `${formatDate(r.date || r.createdAt)} | ${r.transactionId || r._id} | ${r.desc || 'Transaction'} | ${sign}${formatINR(r.amount)}`;
      }),
    ];
    try {
      await Share.share({ title: 'MessBee Financial Statement', message: lines.join('\n') });
    } catch (_) {}
  };

  // ================= SUB-VIEW 1: PLAN CHECKOUT SCREEN =================
  if (subView === 'checkout' && checkoutPlan) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <StatusBar style="dark" />
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => setSubView('main')}>
            <Ionicons name="arrow-back" size={20} color={COLORS.ink} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>PLAN CHECKOUT</Text>
            <Text style={styles.headerTitle}>{checkoutPlan.name}</Text>
          </View>
        </View>

        <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.heroCard}>
            <Text style={styles.heroEyebrow}>SELECTED SUBSCRIPTION</Text>
            <Text style={styles.heroPlanTitle}>{checkoutPlan.name}</Text>
            <Text style={styles.heroSub}>{checkoutPlan.tagline}</Text>
            <View style={styles.heroChips}>
              <View style={styles.heroChip}>
                <Text style={styles.heroChipTxt}>{checkoutPlan.contacts}</Text>
              </View>
              <View style={styles.heroChip}>
                <Text style={styles.heroChipTxt}>{checkoutPlan.agents}</Text>
              </View>
              <View style={styles.heroChip}>
                <Text style={styles.heroChipTxt}>{checkoutPlan.chatbots}</Text>
              </View>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>1. Billing Cycle</Text>
            <View style={styles.segmentedRow}>
              {BILLING_CYCLES.map((c) => {
                const active = billingCycle === c.key;
                return (
                  <TouchableOpacity
                    key={c.key}
                    style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                    onPress={() => setBillingCycle(c.key)}
                  >
                    <Text style={[styles.segmentTxt, active && styles.segmentTxtActive]}>{c.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.sectionTitleMargin}>2. Included Capabilities</Text>
            <View style={styles.featureList}>
              {checkoutPlan.features.map((feat, idx) => (
                <View key={idx} style={styles.featureItem}>
                  <Ionicons name="checkmark-circle" size={17} color={COLORS.brand} />
                  <Text style={styles.featureTxt}>{feat}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>3. Order &amp; Tax Breakdown</Text>
            <View style={styles.sumRow}>
              <Text style={styles.sumLbl}>
                Plan Charge ({checkoutNumbers.months} mo)
              </Text>
              <Text style={styles.sumVal}>{formatINR(checkoutNumbers.subtotal)}</Text>
            </View>
            <View style={styles.sumRow}>
              <Text style={styles.sumLbl}>GST (18%)</Text>
              <Text style={styles.sumVal}>{formatINR(checkoutNumbers.gst)}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.sumRow}>
              <Text style={styles.grandLbl}>Total Payable</Text>
              <Text style={styles.grandVal}>{formatINR(checkoutNumbers.total)}</Text>
            </View>

            <View style={styles.billToPreview}>
              <Text style={styles.billToEyebrow}>BILLING DETAILS ON INVOICE</Text>
              <Text style={styles.billToName}>
                {profile?.billingName || profile?.businessName || profile?.name || 'Business Account'}
              </Text>
              <Text style={styles.billToAddr}>
                {profile?.billingAddress || 'No billing address set yet'}
                {profile?.billingCity ? `, ${profile.billingCity}` : ''}
                {profile?.billingState ? `, ${profile.billingState}` : ''}
              </Text>
              {!!(profile?.billingTaxId || profile?.gst) && (
                <Text style={styles.billToTax}>GSTIN / Tax ID: {profile.billingTaxId || profile.gst}</Text>
              )}
              <TouchableOpacity onPress={() => setSubView('billingForm')}>
                <Text style={styles.inlineLink}>Edit Billing Address / GSTIN</Text>
              </TouchableOpacity>
            </View>
          </View>

          {checkoutOrder && (
            <View style={styles.pendingOrderCard}>
              <Text style={styles.pendingOrderTitle}>Payment Order Initiated</Text>
              <Text style={styles.pendingOrderSub}>
                Order ID: {checkoutOrder.orderId} • Ref: {checkoutOrder.transactionId}
              </Text>
              <TouchableOpacity
                style={styles.statusCheckBtn}
                onPress={() => handleCheckOrderStatus(checkoutOrder.orderId)}
                disabled={checkingOrderStatus}
              >
                <Text style={styles.statusCheckTxt}>
                  {checkingOrderStatus ? 'Checking...' : 'Check Razorpay Order Status'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.card}>
            {checkoutPlan.monthlyPrice > 0 && (
              <TouchableOpacity
                style={[styles.primaryBtn, creatingOrder && { opacity: 0.7 }]}
                onPress={handleCreateSubscriptionOrder}
                disabled={creatingOrder || switchingPlan}
              >
                {creatingOrder ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <>
                    <Ionicons name="card-outline" size={18} color="#FFFFFF" />
                    <Text style={styles.primaryBtnTxt}>
                      Proceed to Pay {formatINR(checkoutNumbers.total)}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[
                checkoutPlan.monthlyPrice === 0 ? styles.primaryBtn : styles.secondaryOutlineBtn,
                switchingPlan && { opacity: 0.7 },
              ]}
              onPress={handleDirectPlanSwitch}
              disabled={switchingPlan || creatingOrder}
            >
              {switchingPlan ? (
                <ActivityIndicator
                  color={checkoutPlan.monthlyPrice === 0 ? '#FFFFFF' : COLORS.forest}
                  size="small"
                />
              ) : (
                <Text
                  style={
                    checkoutPlan.monthlyPrice === 0
                      ? styles.primaryBtnTxt
                      : styles.secondaryOutlineTxt
                  }
                >
                  {checkoutPlan.monthlyPrice === 0
                    ? 'Switch to Free Plan'
                    : 'Activate Subscription Directly'}
                </Text>
              )}
            </TouchableOpacity>
          </View>
          <View style={{ height: 32 }} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ================= SUB-VIEW 2: GST INVOICE VIEW =================
  if (subView === 'invoice' && selectedTxn) {
    const totalAmt = Number(selectedTxn.amount || 0);
    const subtotalAmt = moneyRound(totalAmt / 1.18);
    const gstAmt = moneyRound(totalAmt - subtotalAmt);
    const invNumber = selectedTxn.transactionId || selectedTxn._id || 'TXN';
    const stMeta = normalizeStatus(selectedTxn.status);

    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <StatusBar style="dark" />
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => setSubView('main')}>
            <Ionicons name="arrow-back" size={20} color={COLORS.ink} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>TAX INVOICE RECEIPT</Text>
            <Text style={styles.headerTitle} numberOfLines={1}>{invNumber}</Text>
          </View>
          <TouchableOpacity style={styles.iconBtn} onPress={() => handleShareInvoice(selectedTxn)}>
            <Ionicons name="share-social-outline" size={18} color={COLORS.brand} />
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.invoicePaper}>
            <View style={styles.invAccentBar} />
            <View style={styles.invHeaderRow}>
              <View>
                <View style={styles.invBrandRow}>
                  <View style={styles.invLogoCircle}>
                    <Text style={styles.invLogoTxt}>M</Text>
                  </View>
                  <Text style={styles.invBrandName}>MessBee</Text>
                </View>
                <Text style={styles.invCompanySub}>SOLUTIONS PVT LTD</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.invWord}>INVOICE</Text>
                <View style={[styles.statusBadge, { backgroundColor: stMeta.bg, marginTop: 4 }]}>
                  <Text style={[styles.statusBadgeTxt, { color: stMeta.color }]}>
                    {stMeta.label.toUpperCase()}
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.invMetaGrid}>
              <View style={styles.colHalf}>
                <Text style={styles.invMetaLbl}>Invoice Number</Text>
                <Text style={styles.invMetaVal}>{invNumber}</Text>
              </View>
              <View style={styles.colHalf}>
                <Text style={styles.invMetaLbl}>Invoice Date</Text>
                <Text style={styles.invMetaVal}>{formatDate(selectedTxn.date || selectedTxn.createdAt)}</Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.twoCol}>
              <View style={styles.colHalf}>
                <Text style={styles.invPartyEyebrow}>FROM</Text>
                <Text style={styles.invPartyName}>MessBee Solutions Pvt Ltd</Text>
                <Text style={styles.invPartyAddr}>
                  123 Tech Park, Whitefield, Bangalore, Karnataka 560066
                </Text>
                <Text style={styles.invPartyTax}>GSTIN: 29ABCDE1234F1Z5</Text>
              </View>
              <View style={styles.colHalf}>
                <Text style={styles.invPartyEyebrow}>BILL TO</Text>
                <Text style={styles.invPartyName}>
                  {profile?.billingName || profile?.businessName || profile?.name || 'Customer'}
                </Text>
                <Text style={styles.invPartyAddr}>
                  {profile?.billingAddress || profile?.address || 'Registered Account'}
                  {profile?.billingCity ? `, ${profile.billingCity}` : ''}
                </Text>
                <Text style={styles.invPartyTax}>
                  GSTIN: {profile?.billingTaxId || profile?.gst || 'N/A'}
                </Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.invItemBox}>
              <Text style={styles.invItemTitle}>{selectedTxn.desc || selectedTxn.description || 'Platform Charge'}</Text>
              <Text style={styles.invItemSub}>
                Mode: {selectedTxn.paymentMode || selectedTxn.metadata?.paymentMethod || 'Razorpay / Online'}
              </Text>
            </View>

            <View style={styles.sumRow}>
              <Text style={styles.sumLbl}>Taxable Subtotal (Excl. 18% GST)</Text>
              <Text style={styles.sumVal}>{formatINR(subtotalAmt)}</Text>
            </View>
            <View style={styles.sumRow}>
              <Text style={styles.sumLbl}>IGST / CGST+SGST (18%)</Text>
              <Text style={styles.sumVal}>{formatINR(gstAmt)}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.sumRow}>
              <Text style={styles.grandLbl}>Total Invoice Amount</Text>
              <Text style={styles.grandVal}>{formatINR(totalAmt)}</Text>
            </View>

            <View style={styles.invFooterNote}>
              <Text style={styles.invFooterTxt}>
                Electronically generated tax invoice via MessBee Business OS. Reference {invNumber}.
              </Text>
            </View>
          </View>

          {!!selectedTxn.razorpayOrderId && (
            <TouchableOpacity
              style={styles.secondaryOutlineBtn}
              onPress={() => handleCheckOrderStatus(selectedTxn.razorpayOrderId)}
              disabled={checkingOrderStatus}
            >
              <Text style={styles.secondaryOutlineTxt}>
                {checkingOrderStatus ? 'Verifying Order...' : 'Verify Live Razorpay Order Status'}
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity style={styles.primaryBtn} onPress={() => handleShareInvoice(selectedTxn)}>
            <Ionicons name="share-social-outline" size={18} color="#FFFFFF" />
            <Text style={styles.primaryBtnTxt}>Share / Export Tax Invoice</Text>
          </TouchableOpacity>
          <View style={{ height: 32 }} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ================= SUB-VIEW 3: EDIT BILLING ADDRESS =================
  if (subView === 'billingForm') {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <StatusBar style="dark" />
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => setSubView('main')}>
            <Ionicons name="arrow-back" size={20} color={COLORS.ink} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>ACCOUNT INVOICING PROFILE</Text>
            <Text style={styles.headerTitle}>Billing Address</Text>
          </View>
        </View>

        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Company &amp; Billing Contact</Text>

              <Text style={styles.label}>Business / Legal Entity Name *</Text>
              <TextInput
                style={styles.input}
                value={bBusinessName}
                onChangeText={setBBusinessName}
                placeholder="e.g. MessBee Retail Pvt Ltd"
                placeholderTextColor={COLORS.muted}
              />
              {!!bErrors.bBusinessName && <Text style={styles.errText}>{bErrors.bBusinessName}</Text>}

              <Text style={styles.label}>Billing Contact / Attention Name</Text>
              <TextInput
                style={styles.input}
                value={bBillingName}
                onChangeText={setBBillingName}
                placeholder="Accounts Department / Full Name"
                placeholderTextColor={COLORS.muted}
              />

              <View style={styles.twoCol}>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>Billing Phone</Text>
                  <TextInput
                    style={styles.input}
                    value={bPhone}
                    onChangeText={setBPhone}
                    keyboardType="phone-pad"
                    placeholder="10-digit phone"
                    placeholderTextColor={COLORS.muted}
                  />
                  {!!bErrors.bPhone && <Text style={styles.errText}>{bErrors.bPhone}</Text>}
                </View>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>Billing Email</Text>
                  <TextInput
                    style={styles.input}
                    value={bEmail}
                    onChangeText={setBEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    placeholder="accounts@company.com"
                    placeholderTextColor={COLORS.muted}
                  />
                  {!!bErrors.bEmail && <Text style={styles.errText}>{bErrors.bEmail}</Text>}
                </View>
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Street &amp; Regional Details</Text>

              <Text style={styles.label}>Street Address *</Text>
              <TextInput
                style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
                value={bAddress}
                onChangeText={setBAddress}
                multiline
                placeholder="Building, floor, street, industrial park..."
                placeholderTextColor={COLORS.muted}
              />
              {!!bErrors.bAddress && <Text style={styles.errText}>{bErrors.bAddress}</Text>}

              <View style={styles.twoCol}>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>City *</Text>
                  <TextInput
                    style={styles.input}
                    value={bCity}
                    onChangeText={setBCity}
                    placeholder="City"
                    placeholderTextColor={COLORS.muted}
                  />
                  {!!bErrors.bCity && <Text style={styles.errText}>{bErrors.bCity}</Text>}
                </View>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>State / Province *</Text>
                  <TextInput
                    style={styles.input}
                    value={bState}
                    onChangeText={setBState}
                    placeholder="State"
                    placeholderTextColor={COLORS.muted}
                  />
                  {!!bErrors.bState && <Text style={styles.errText}>{bErrors.bState}</Text>}
                </View>
              </View>

              <View style={styles.twoCol}>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>PIN / Postal Code *</Text>
                  <TextInput
                    style={styles.input}
                    value={bZip}
                    onChangeText={setBZip}
                    keyboardType="default"
                    placeholder="e.g. 560066"
                    placeholderTextColor={COLORS.muted}
                  />
                  {!!bErrors.bZip && <Text style={styles.errText}>{bErrors.bZip}</Text>}
                </View>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>Country</Text>
                  <TouchableOpacity style={styles.selectBox} onPress={() => setBCountryOpen((v) => !v)}>
                    <Text style={styles.selectVal} numberOfLines={1}>{bCountry}</Text>
                    <Ionicons name={bCountryOpen ? 'chevron-up' : 'chevron-down'} size={16} color={COLORS.muted} />
                  </TouchableOpacity>
                </View>
              </View>

              {bCountryOpen && (
                <View style={styles.dropdownList}>
                  {COUNTRIES.map((ctry) => (
                    <TouchableOpacity
                      key={ctry}
                      style={[styles.dropdownRow, bCountry === ctry && styles.dropdownRowActive]}
                      onPress={() => {
                        setBCountry(ctry);
                        setBCountryOpen(false);
                      }}
                    >
                      <Text style={styles.dropdownText}>{ctry}</Text>
                      {bCountry === ctry && <Ionicons name="checkmark" size={16} color={COLORS.brand} />}
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
            <View style={{ height: 100 }} />
          </ScrollView>

          <View style={styles.stickyBar}>
            <TouchableOpacity style={styles.cancelBarBtn} onPress={() => setSubView('main')}>
              <Text style={styles.cancelBarTxt}>Discard</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveBarBtn, savingBilling && { opacity: 0.7 }]}
              onPress={handleSaveBillingAddress}
              disabled={savingBilling}
            >
              {savingBilling ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.saveBarTxt}>Save Billing Address</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ================= SUB-VIEW 4: TAX & GSTIN INFORMATION =================
  if (subView === 'taxForm') {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <StatusBar style="dark" />
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => setSubView('main')}>
            <Ionicons name="arrow-back" size={20} color={COLORS.ink} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>GST &amp; TAX COMPLIANCE</Text>
            <Text style={styles.headerTitle}>Tax Information</Text>
          </View>
        </View>

        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.infoNoteCard}>
              <Ionicons name="shield-checkmark" size={18} color={COLORS.brand} />
              <Text style={styles.infoNoteTxt}>
                Adding your GSTIN / Tax ID ensures input tax credit appears on all subscription &amp; WCC top-up invoices.
              </Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.label}>Tax Jurisdiction / Type</Text>
              <TouchableOpacity style={styles.selectBox} onPress={() => setTTaxTypeOpen((v) => !v)}>
                <Text style={styles.selectVal} numberOfLines={1}>{tTaxType}</Text>
                <Ionicons name={tTaxTypeOpen ? 'chevron-up' : 'chevron-down'} size={16} color={COLORS.muted} />
              </TouchableOpacity>

              {tTaxTypeOpen && (
                <View style={styles.dropdownList}>
                  {TAX_TYPES.map((tt) => (
                    <TouchableOpacity
                      key={tt}
                      style={[styles.dropdownRow, tTaxType === tt && styles.dropdownRowActive]}
                      onPress={() => {
                        setTTaxType(tt);
                        setTTaxTypeOpen(false);
                      }}
                    >
                      <Text style={styles.dropdownText}>{tt}</Text>
                      {tTaxType === tt && <Ionicons name="checkmark" size={16} color={COLORS.brand} />}
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              <Text style={styles.label}>Tax Registration Number / GSTIN *</Text>
              <TextInput
                style={styles.input}
                value={tTaxId}
                onChangeText={(txt) => setTTaxId(txt.toUpperCase())}
                autoCapitalize="characters"
                placeholder="e.g. 29ABCDE1234F1Z5"
                placeholderTextColor={COLORS.muted}
              />
              {!!tErrors.tTaxId && <Text style={styles.errText}>{tErrors.tTaxId}</Text>}

              <Text style={styles.label}>Registered Business Address *</Text>
              <TextInput
                style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
                value={tRegAddress}
                onChangeText={setTRegAddress}
                multiline
                placeholder="Registered office address"
                placeholderTextColor={COLORS.muted}
              />
              {!!tErrors.tRegAddress && <Text style={styles.errText}>{tErrors.tRegAddress}</Text>}

              <View style={styles.twoCol}>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>City *</Text>
                  <TextInput style={styles.input} value={tCity} onChangeText={setTCity} />
                  {!!tErrors.tCity && <Text style={styles.errText}>{tErrors.tCity}</Text>}
                </View>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>State *</Text>
                  <TextInput style={styles.input} value={tState} onChangeText={setTState} />
                  {!!tErrors.tState && <Text style={styles.errText}>{tErrors.tState}</Text>}
                </View>
              </View>

              <Text style={styles.label}>Postal Code *</Text>
              <TextInput style={styles.input} value={tZip} onChangeText={setTZip} />
              {!!tErrors.tZip && <Text style={styles.errText}>{tErrors.tZip}</Text>}
            </View>
            <View style={{ height: 100 }} />
          </ScrollView>

          <View style={styles.stickyBar}>
            <TouchableOpacity style={styles.cancelBarBtn} onPress={() => setSubView('main')}>
              <Text style={styles.cancelBarTxt}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveBarBtn, savingTax && { opacity: 0.7 }]}
              onPress={handleSaveTaxInfo}
              disabled={savingTax}
            >
              {savingTax ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.saveBarTxt}>Save Tax Information</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ================= SUB-VIEW 5: ENTERPRISE CONTACT SALES =================
  if (subView === 'salesForm') {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <StatusBar style="dark" />
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => setSubView('main')}>
            <Ionicons name="arrow-back" size={20} color={COLORS.ink} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>ENTERPRISE PLAN</Text>
            <Text style={styles.headerTitle}>Contact Sales</Text>
          </View>
        </View>

        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>1. Your Contact Information</Text>

              <Text style={styles.label}>Full Name *</Text>
              <TextInput
                style={styles.input}
                value={sFullName}
                onChangeText={setSFullName}
                placeholder="Your full name"
                placeholderTextColor={COLORS.muted}
              />
              {!!sErrors.sFullName && <Text style={styles.errText}>{sErrors.sFullName}</Text>}

              <Text style={styles.label}>Work Email *</Text>
              <TextInput
                style={styles.input}
                value={sEmail}
                onChangeText={setSEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="name@company.com"
                placeholderTextColor={COLORS.muted}
              />
              {!!sErrors.sEmail && <Text style={styles.errText}>{sErrors.sEmail}</Text>}

              <View style={styles.twoCol}>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>Phone / WhatsApp *</Text>
                  <TextInput
                    style={styles.input}
                    value={sPhone}
                    onChangeText={setSPhone}
                    keyboardType="phone-pad"
                    placeholder="10-digit mobile"
                    placeholderTextColor={COLORS.muted}
                  />
                  {!!sErrors.sPhone && <Text style={styles.errText}>{sErrors.sPhone}</Text>}
                </View>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>Company Name *</Text>
                  <TextInput
                    style={styles.input}
                    value={sCompany}
                    onChangeText={setSCompany}
                    placeholder="Business name"
                    placeholderTextColor={COLORS.muted}
                  />
                  {!!sErrors.sCompany && <Text style={styles.errText}>{sErrors.sCompany}</Text>}
                </View>
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>2. Organization Scale &amp; Requirements</Text>

              <Text style={styles.label}>Company Size</Text>
              <View style={styles.pillGrid}>
                {ENTERPRISE_COMPANY_SIZES.map((sz) => (
                  <TouchableOpacity
                    key={sz}
                    style={[styles.gridPill, sCompanySize === sz && styles.gridPillActive]}
                    onPress={() => setSCompanySize(sz)}
                  >
                    <Text style={[styles.gridPillTxt, sCompanySize === sz && styles.gridPillTxtActive]}>
                      {sz}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Monthly Message Volume</Text>
              <View style={styles.pillGrid}>
                {ENTERPRISE_VOLUMES.map((vol) => (
                  <TouchableOpacity
                    key={vol}
                    style={[styles.gridPill, sVolume === vol && styles.gridPillActive]}
                    onPress={() => setSVolume(vol)}
                  >
                    <Text style={[styles.gridPillTxt, sVolume === vol && styles.gridPillTxtActive]}>
                      {vol}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Team Agents Needed</Text>
              <View style={styles.pillGrid}>
                {ENTERPRISE_AGENTS.map((ag) => (
                  <TouchableOpacity
                    key={ag}
                    style={[styles.gridPill, sAgents === ag && styles.gridPillActive]}
                    onPress={() => setSAgents(ag)}
                  >
                    <Text style={[styles.gridPillTxt, sAgents === ag && styles.gridPillTxtActive]}>
                      {ag}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Required Features</Text>
              <View style={styles.pillGrid}>
                {ENTERPRISE_FEATURES.map((feat) => {
                  const selected = sFeatures.includes(feat);
                  return (
                    <TouchableOpacity
                      key={feat}
                      style={[styles.gridPill, selected && styles.gridPillActive]}
                      onPress={() => toggleEnterpriseFeature(feat)}
                    >
                      <Text style={[styles.gridPillTxt, selected && styles.gridPillTxtActive]}>
                        {feat}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.label}>Additional Notes</Text>
              <TextInput
                style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]}
                value={sMessage}
                onChangeText={setSMessage}
                multiline
                placeholder="Tell us about your ERP integration, branches, or launch timeline..."
                placeholderTextColor={COLORS.muted}
              />
            </View>
            <View style={{ height: 100 }} />
          </ScrollView>

          <View style={styles.stickyBar}>
            <TouchableOpacity style={styles.cancelBarBtn} onPress={() => setSubView('main')}>
              <Text style={styles.cancelBarTxt}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveBarBtn, sendingSales && { opacity: 0.7 }]}
              onPress={handleSubmitContactSales}
              disabled={sendingSales}
            >
              {sendingSales ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.saveBarTxt}>Submit Enterprise Request</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ================= MAIN 6-TAB WORKSPACE =================
  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={COLORS.ink} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>SUBSCRIPTION, CREDITS &amp; TAX</Text>
          <Text style={styles.headerTitle}>Plan &amp; Billing Center</Text>
        </View>
        <TouchableOpacity style={styles.headerPillBtn} onPress={() => setSubView('salesForm')}>
          <Ionicons name="chatbox-ellipses-outline" size={15} color={COLORS.brand} />
          <Text style={styles.headerPillTxt}>Sales</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.tabBarWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabBarScroll}>
          {TABS.map((t) => {
            const active = activeTab === t.key;
            return (
              <TouchableOpacity
                key={t.key}
                style={[styles.tabPill, active && styles.tabPillActive]}
                onPress={() => setActiveTab(t.key)}
              >
                <Ionicons name={t.icon} size={15} color={active ? '#FFFFFF' : COLORS.secondary} />
                <Text style={[styles.tabPillTxt, active && styles.tabPillTxtActive]}>{t.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={COLORS.forest} />
          <Text style={styles.loaderText}>Loading subscription, limits &amp; wallet...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.forest} />}
          showsVerticalScrollIndicator={false}
        >
          {!!loadError && (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle-outline" size={18} color={COLORS.red} />
              <Text style={styles.errorBannerTxt}>{loadError}</Text>
              <TouchableOpacity onPress={onRefresh}>
                <Text style={styles.retryTxt}>Retry</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* TAB 1: ACTIVE PLAN & RESOURCE LIMITS */}
          {activeTab === 'overview' && (
            <>
              <View style={styles.heroCard}>
                <View style={styles.heroTopRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.heroEyebrow}>ACTIVE SUBSCRIPTION</Text>
                    <Text style={styles.heroPlanTitle}>{planInfo.planName}</Text>
                    <Text style={styles.heroSub}>
                      {planInfo.isFree
                        ? 'Starter Tier • Upgrade anytime for Meta Cloud API & Automation'
                        : `Renews / Expires: ${planInfo.expiryDisplay}`}
                    </Text>
                  </View>
                  <View style={styles.walletChip}>
                    <Text style={styles.walletChipLbl}>WCC Wallet</Text>
                    <Text style={styles.walletChipVal}>{formatINR(planInfo.credits)}</Text>
                  </View>
                </View>

                {!planInfo.isFree && (
                  <View style={styles.expiryTrackWrap}>
                    <View style={styles.expiryLabels}>
                      <Text style={styles.expiryTxt}>{planInfo.daysRemaining} days left</Text>
                      <Text style={styles.expiryTxt}>{planInfo.progressPct}% cycle</Text>
                    </View>
                    <View style={styles.expiryTrack}>
                      <View style={[styles.expiryFill, { width: `${planInfo.progressPct}%` }]} />
                    </View>
                  </View>
                )}

                <View style={styles.heroActionRow}>
                  <TouchableOpacity
                    style={styles.heroBtnLight}
                    onPress={() => setActiveTab('plans')}
                  >
                    <Ionicons name="arrow-up-circle-outline" size={16} color={COLORS.forest} />
                    <Text style={styles.heroBtnLightTxt}>Upgrade Plan</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.heroBtnGlass}
                    onPress={() => setActiveTab('wcc')}
                  >
                    <Ionicons name="add-circle-outline" size={16} color="#FFFFFF" />
                    <Text style={styles.heroBtnGlassTxt}>Top-up WCC</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <Text style={styles.groupHeading}>Plan Quotas &amp; Live Usage</Text>
              <View style={styles.quotaGrid}>
                <QuotaProgressCard
                  title="Team Members"
                  icon="people-outline"
                  used={limits?.teamMembers?.used ?? 0}
                  limit={limits?.teamMembers?.limit ?? 1}
                />
                <QuotaProgressCard
                  title="Broadcast Campaigns"
                  icon="megaphone-outline"
                  used={limits?.activeFeatures?.campaigns?.used ?? 0}
                  limit={limits?.activeFeatures?.campaigns?.limit ?? 1}
                />
                <QuotaProgressCard
                  title="Automation Bots"
                  icon="git-network-outline"
                  used={limits?.activeFeatures?.chatbots?.used ?? 0}
                  limit={limits?.activeFeatures?.chatbots?.limit ?? 1}
                />
                <QuotaProgressCard
                  title="Custom Fields"
                  icon="list-outline"
                  used={limits?.customFields?.used ?? 0}
                  limit={limits?.customFields?.limit ?? 5}
                />
                <QuotaProgressCard
                  title="Quick Replies"
                  icon="flash-outline"
                  used={limits?.quickReplies?.used ?? 0}
                  limit={limits?.quickReplies?.limit ?? 5}
                />
                <QuotaProgressCard
                  title="WhatsApp Numbers"
                  icon="logo-whatsapp"
                  used={limits?.whatsappApiNumber?.used ?? 0}
                  limit={limits?.whatsappApiNumber?.limit ?? 1}
                />
              </View>

              <Text style={styles.groupHeading}>Enabled Platform Modules</Text>
              <View style={styles.quotaGrid}>
                <QuotaProgressCard
                  title="Developer REST API"
                  icon="code-slash-outline"
                  activeFlag={Boolean(limits?.developerTools?.apiAccess?.active)}
                />
                <QuotaProgressCard
                  title="Webhooks"
                  icon="link-outline"
                  activeFlag={Boolean(limits?.developerTools?.webhooks?.active)}
                />
                <QuotaProgressCard
                  title="Commerce Hub"
                  icon="cart-outline"
                  activeFlag={Boolean(limits?.commerceHub?.available)}
                />
                <QuotaProgressCard
                  title="Storage Usage"
                  icon="cloud-outline"
                  used={limits?.storage?.used ?? 0}
                  limit={limits?.storage?.limit ?? 100}
                  unit="%"
                />
              </View>

              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Billing &amp; Compliance Shortcuts</Text>
                {[
                  {
                    title: 'Billing Address',
                    sub: profile?.billingAddress
                      ? `${profile.billingAddress}${profile.billingCity ? `, ${profile.billingCity}` : ''}`
                      : 'Add your company billing address',
                    icon: 'location-outline',
                    onPress: () => setSubView('billingForm'),
                  },
                  {
                    title: 'GST / Tax Information',
                    sub: profile?.billingTaxId || profile?.gst || 'Add your 15-digit GSTIN or Tax ID',
                    icon: 'shield-checkmark-outline',
                    onPress: () => setSubView('taxForm'),
                  },
                  {
                    title: 'Download Invoices & History',
                    sub: `${paymentMetrics.paidCount} paid invoice(s) • Total ${formatINR(paymentMetrics.totalSpent)}`,
                    icon: 'receipt-outline',
                    onPress: () => setActiveTab('history'),
                  },
                ].map((item, idx) => (
                  <TouchableOpacity
                    key={item.title}
                    style={[styles.shortcutRow, idx === 2 && { borderBottomWidth: 0 }]}
                    onPress={item.onPress}
                  >
                    <View style={styles.shortcutIcon}>
                      <Ionicons name={item.icon} size={18} color={COLORS.brand} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.shortcutTitle}>{item.title}</Text>
                      <Text style={styles.shortcutSub} numberOfLines={1}>{item.sub}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}

          {/* TAB 2: PLANS & UPGRADE */}
          {activeTab === 'plans' && (
            <>
              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Choose Billing Cycle</Text>
                <View style={styles.segmentedRow}>
                  {BILLING_CYCLES.map((c) => {
                    const active = billingCycle === c.key;
                    return (
                      <TouchableOpacity
                        key={c.key}
                        style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                        onPress={() => setBillingCycle(c.key)}
                      >
                        <Text style={[styles.segmentTxt, active && styles.segmentTxtActive]}>{c.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {PLANS.map((plan) => {
                const isCurrent = plan.id === planInfo.planId;
                const cycleObj = BILLING_CYCLES.find((c) => c.key === billingCycle) || BILLING_CYCLES[0];
                const cyclePrice =
                  plan.monthlyPrice === null
                    ? 'Custom'
                    : plan.monthlyPrice === 0
                    ? '₹0'
                    : `${formatINR(plan.monthlyPrice * cycleObj.months, 0)}`;
                return (
                  <View
                    key={plan.id}
                    style={[styles.planCard, isCurrent && styles.planCardCurrent]}
                  >
                    <View style={styles.planHead}>
                      <View style={{ flex: 1 }}>
                        <View style={styles.planTitleRow}>
                          <Text style={styles.planName}>{plan.name}</Text>
                          <View style={[styles.planBadge, isCurrent && { backgroundColor: COLORS.forest }]}>
                            <Text style={[styles.planBadgeTxt, isCurrent && { color: '#FFFFFF' }]}>
                              {isCurrent ? 'ACTIVE' : plan.badge.toUpperCase()}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.planTagline}>{plan.tagline}</Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={styles.planPrice}>{cyclePrice}</Text>
                        {plan.monthlyPrice !== null && (
                          <Text style={styles.planCycleSub}>
                            {plan.monthlyPrice === 0
                              ? 'forever free'
                              : `/ ${cycleObj.label.toLowerCase()} + GST`}
                          </Text>
                        )}
                      </View>
                    </View>

                    <View style={styles.planSpecRow}>
                      <Text style={styles.planSpecChip}>{plan.contacts}</Text>
                      <Text style={styles.planSpecChip}>{plan.agents}</Text>
                      <Text style={styles.planSpecChip}>{plan.chatbots}</Text>
                    </View>

                    <View style={styles.featureList}>
                      {plan.features.map((f, idx) => (
                        <View key={idx} style={styles.featureItem}>
                          <Ionicons name="checkmark-circle" size={16} color={COLORS.brand} />
                          <Text style={styles.featureTxt}>{f}</Text>
                        </View>
                      ))}
                    </View>

                    <TouchableOpacity
                      style={[
                        isCurrent
                          ? styles.planBtnDisabled
                          : plan.id === 'enterprise'
                          ? styles.secondaryOutlineBtn
                          : styles.primaryBtn,
                      ]}
                      disabled={isCurrent}
                      onPress={() => handleSelectPlan(plan)}
                    >
                      <Text
                        style={
                          isCurrent
                            ? styles.planBtnDisabledTxt
                            : plan.id === 'enterprise'
                            ? styles.secondaryOutlineTxt
                            : styles.primaryBtnTxt
                        }
                      >
                        {isCurrent
                          ? 'Current Active Plan'
                          : plan.id === 'enterprise'
                          ? 'Contact Enterprise Sales'
                          : `Choose ${plan.name}`}
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })}

              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Plan Feature Matrix</Text>
                {[
                  ['Meta Cloud API', 'QR Only', 'Yes', 'Yes', 'Yes'],
                  ['Contacts Limit', '500', 'Unlim.', 'Unlim.', 'Unlim.'],
                  ['Team Agents', '1', '5', '5', '15+'],
                  ['Chatbot Flows', '1', '3', '25', 'Unlim.'],
                  ['REST API & Webhooks', 'No', 'No', '240/m', 'Full'],
                  ['Business OS & Commerce', 'No', 'No', 'Yes', 'Full'],
                ].map(([feat, c1, c2, c3, c4], idx) => (
                  <View
                    key={feat}
                    style={[styles.matrixRow, idx === 5 && { borderBottomWidth: 0 }]}
                  >
                    <Text style={styles.matrixFeat}>{feat}</Text>
                    <Text style={styles.matrixCell}>{c1}</Text>
                    <Text style={styles.matrixCell}>{c2}</Text>
                    <Text style={styles.matrixCell}>{c3}</Text>
                    <Text style={[styles.matrixCell, { color: COLORS.brand, fontWeight: '800' }]}>
                      {c4}
                    </Text>
                  </View>
                ))}
              </View>
            </>
          )}

          {/* TAB 3: WCC CREDITS & ADD-ONS */}
          {activeTab === 'wcc' && (
            <>
              <View style={styles.heroCard}>
                <Text style={styles.heroEyebrow}>CONVERSATION CREDITS WALLET</Text>
                <Text style={styles.heroBigAmt}>{formatINR(planInfo.credits)}</Text>
                <Text style={styles.heroSub}>
                  Used automatically for Meta Marketing, Utility &amp; Authentication WhatsApp conversations.
                </Text>
              </View>

              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Recharge WCC Balance</Text>
                <Text style={styles.label}>Select Preset Amount</Text>
                <View style={styles.pillGrid}>
                  {WCC_PRESETS.map((amt) => {
                    const active = !wccCustom.trim() && wccPreset === amt;
                    return (
                      <TouchableOpacity
                        key={amt}
                        style={[styles.gridPill, active && styles.gridPillActive]}
                        onPress={() => {
                          setWccCustom('');
                          setWccPreset(amt);
                          setWccErrors({});
                        }}
                      >
                        <Text style={[styles.gridPillTxt, active && styles.gridPillTxtActive]}>
                          {formatINR(amt, 0)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.label}>Or Enter Custom Credits Amount (Min ₹100)</Text>
                <TextInput
                  style={styles.input}
                  value={wccCustom}
                  onChangeText={setWccCustom}
                  keyboardType="numeric"
                  placeholder="e.g. 7500"
                  placeholderTextColor={COLORS.muted}
                />
                {!!wccErrors.wccAmount && <Text style={styles.errText}>{wccErrors.wccAmount}</Text>}

                <View style={styles.summaryBox}>
                  <View style={styles.sumRow}>
                    <Text style={styles.sumLbl}>Wallet Credits Added</Text>
                    <Text style={styles.sumVal}>{formatINR(wccSummary.base)}</Text>
                  </View>
                  <View style={styles.sumRow}>
                    <Text style={styles.sumLbl}>GST (18%)</Text>
                    <Text style={styles.sumVal}>{formatINR(wccSummary.gst)}</Text>
                  </View>
                  <View style={styles.sumRow}>
                    <Text style={styles.grandLbl}>Total Payable</Text>
                    <Text style={styles.grandVal}>{formatINR(wccSummary.total)}</Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.primaryBtn, { marginTop: 12 }, creatingWccOrder && { opacity: 0.7 }]}
                  onPress={handleCreateWccTopupOrder}
                  disabled={creatingWccOrder}
                >
                  {creatingWccOrder ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <>
                      <Ionicons name="flash-outline" size={18} color="#FFFFFF" />
                      <Text style={styles.primaryBtnTxt}>
                        Create Recharge Order ({formatINR(wccSummary.total)})
                      </Text>
                    </>
                  )}
                </TouchableOpacity>

                {pendingWccOrder && (
                  <View style={[styles.pendingOrderCard, { marginTop: 12 }]}>
                    <Text style={styles.pendingOrderTitle}>
                      Latest Top-up Order: {pendingWccOrder.orderId}
                    </Text>
                    <Text style={styles.pendingOrderSub}>
                      Ref: {pendingWccOrder.transactionId} • Credits: {formatINR(pendingWccOrder.baseCredits)}
                    </Text>
                    <TouchableOpacity
                      style={styles.statusCheckBtn}
                      onPress={() => handleCheckOrderStatus(pendingWccOrder.orderId)}
                      disabled={checkingOrderStatus}
                    >
                      <Text style={styles.statusCheckTxt}>
                        {checkingOrderStatus ? 'Checking...' : 'Check Payment Status'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>

              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Standard WCC Conversation Rates</Text>
                {WCC_RATE_GUIDE.map((item, idx) => (
                  <View
                    key={item.category}
                    style={[
                      styles.rateRow,
                      idx === WCC_RATE_GUIDE.length - 1 && { borderBottomWidth: 0 },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rateCat}>{item.category}</Text>
                      <Text style={styles.rateDesc}>{item.desc}</Text>
                    </View>
                    <Text style={styles.rateVal}>{item.rate}</Text>
                  </View>
                ))}
              </View>
            </>
          )}

          {/* TAB 4: PAYMENT HISTORY & TAX INVOICES */}
          {activeTab === 'history' && (
            <>
              <View style={styles.kpiRow}>
                <View style={styles.kpiCard}>
                  <Text style={styles.kpiLbl}>Total Paid</Text>
                  <Text style={[styles.kpiVal, { color: COLORS.brand }]}>
                    {formatINR(paymentMetrics.totalSpent, 0)}
                  </Text>
                </View>
                <View style={styles.kpiCard}>
                  <Text style={styles.kpiLbl}>Last Plan Renewal</Text>
                  <Text style={styles.kpiVal}>
                    {paymentMetrics.lastRenewalAmt > 0
                      ? formatINR(paymentMetrics.lastRenewalAmt, 0)
                      : '—'}
                  </Text>
                  <Text style={styles.kpiSub}>{paymentMetrics.lastRenewalDate}</Text>
                </View>
              </View>

              <View style={styles.searchBox}>
                <Ionicons name="search-outline" size={17} color={COLORS.muted} />
                <TextInput
                  style={styles.searchInput}
                  value={txnSearch}
                  onChangeText={setTxnSearch}
                  placeholder="Search TXN ID, description or payment mode..."
                  placeholderTextColor={COLORS.muted}
                />
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterChipsRow}>
                {STATUS_FILTERS.map((st) => {
                  const active = txnStatusFilter === st;
                  return (
                    <TouchableOpacity
                      key={st}
                      style={[styles.filterChip, active && styles.filterChipActive]}
                      onPress={() => setTxnStatusFilter(st)}
                    >
                      <Text style={[styles.filterChipTxt, active && styles.filterChipTxtActive]}>
                        {st}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <View style={styles.card}>
                <Text style={styles.miniSectionLbl}>Date Filter (Optional YYYY-MM-DD)</Text>
                <View style={styles.twoCol}>
                  <View style={styles.colHalf}>
                    <TextInput
                      style={styles.input}
                      value={startDate}
                      onChangeText={setStartDate}
                      placeholder="From: 2026-01-01"
                      placeholderTextColor={COLORS.muted}
                    />
                  </View>
                  <View style={styles.colHalf}>
                    <TextInput
                      style={styles.input}
                      value={endDate}
                      onChangeText={setEndDate}
                      placeholder="To: 2026-12-31"
                      placeholderTextColor={COLORS.muted}
                    />
                  </View>
                </View>
              </View>

              {filteredTransactions.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="receipt-outline" size={34} color={COLORS.muted} />
                  <Text style={styles.emptyTitle}>No payment transactions found</Text>
                  <Text style={styles.emptySub}>
                    Subscription renewals, WCC top-ups, and invoices appear here.
                  </Text>
                </View>
              ) : (
                filteredTransactions.map((txn, idx) => {
                  const st = normalizeStatus(txn.status);
                  return (
                    <TouchableOpacity
                      key={txn._id || txn.transactionId || idx}
                      style={styles.txnCard}
                      activeOpacity={0.85}
                      onPress={() => openInvoiceForTxn(txn)}
                    >
                      <View style={styles.txnHead}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.txnId}>{txn.transactionId || String(txn._id).slice(-8)}</Text>
                          <Text style={styles.txnDate}>{formatDateTime(txn.date || txn.createdAt)}</Text>
                        </View>
                        <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                          <Text style={[styles.statusBadgeTxt, { color: st.color }]}>{st.label}</Text>
                        </View>
                      </View>
                      <Text style={styles.txnDesc} numberOfLines={2}>
                        {txn.desc || txn.description || 'Billing Transaction'}
                      </Text>
                      <View style={styles.txnFooter}>
                        <Text style={styles.txnAmount}>{formatINR(txn.amount)}</Text>
                        <View style={styles.viewInvoicePill}>
                          <Ionicons name="document-text-outline" size={14} color={COLORS.brand} />
                          <Text style={styles.viewInvoiceTxt}>View Invoice</Text>
                        </View>
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}

              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Verify Razorpay Order Status</Text>
                <Text style={styles.shortcutSub}>
                  Check live capture status for any Razorpay order ID (e.g. order_...)
                </Text>
                <View style={styles.lookupRow}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    value={lookupOrderId}
                    onChangeText={(t) => {
                      setLookupOrderId(t);
                      setLookupErr('');
                    }}
                    placeholder="order_XXXXXXXXXXXXXX"
                    placeholderTextColor={COLORS.muted}
                  />
                  <TouchableOpacity
                    style={styles.lookupBtn}
                    disabled={checkingOrderStatus}
                    onPress={() => {
                      const trimmed = lookupOrderId.trim();
                      if (!trimmed || trimmed.length < 6) {
                        setLookupErr('Enter a valid Razorpay Order ID.');
                        return;
                      }
                      handleCheckOrderStatus(trimmed);
                    }}
                  >
                    {checkingOrderStatus ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <Text style={styles.lookupBtnTxt}>Verify</Text>
                    )}
                  </TouchableOpacity>
                </View>
                {!!lookupErr && <Text style={styles.errText}>{lookupErr}</Text>}
              </View>
            </>
          )}

          {/* TAB 5: FINANCIAL STATEMENT */}
          {activeTab === 'statement' && (
            <>
              <View style={styles.kpiRow}>
                <View style={styles.kpiCard}>
                  <Text style={styles.kpiLbl}>Total Credits</Text>
                  <Text style={[styles.kpiVal, { color: COLORS.brand }]}>
                    {formatINR(statementSummary.totalCredited, 0)}
                  </Text>
                </View>
                <View style={styles.kpiCard}>
                  <Text style={styles.kpiLbl}>Total Debits</Text>
                  <Text style={[styles.kpiVal, { color: COLORS.red }]}>
                    {formatINR(statementSummary.totalDebited, 0)}
                  </Text>
                </View>
              </View>

              <View style={styles.statementBar}>
                <View style={styles.segmentedRowFlex}>
                  {STATEMENT_FILTERS.map((sf) => {
                    const active = statementFilter === sf;
                    return (
                      <TouchableOpacity
                        key={sf}
                        style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                        onPress={() => setStatementFilter(sf)}
                      >
                        <Text style={[styles.segmentTxt, active && styles.segmentTxtActive]}>
                          {sf}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <TouchableOpacity style={styles.exportStmtBtn} onPress={handleExportStatement}>
                  <Ionicons name="share-outline" size={16} color={COLORS.brand} />
                  <Text style={styles.exportStmtTxt}>Export</Text>
                </TouchableOpacity>
              </View>

              {statementSummary.rows.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="document-text-outline" size={34} color={COLORS.muted} />
                  <Text style={styles.emptyTitle}>No ledger entries yet</Text>
                  <Text style={styles.emptySub}>Credit top-ups and platform charges appear here.</Text>
                </View>
              ) : (
                statementSummary.rows.map((entry, idx) => {
                  const isCr = entry.direction === 'credit';
                  return (
                    <TouchableOpacity
                      key={entry._id || entry.transactionId || idx}
                      style={styles.stmtEntryCard}
                      onPress={() => openInvoiceForTxn(entry)}
                    >
                      <View
                        style={[
                          styles.stmtIconBox,
                          { backgroundColor: isCr ? COLORS.brandSoft : COLORS.redSoft },
                        ]}
                      >
                        <Ionicons
                          name={isCr ? 'arrow-down-outline' : 'arrow-up-outline'}
                          size={16}
                          color={isCr ? COLORS.brand : COLORS.red}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.stmtTitle} numberOfLines={1}>
                          {entry.desc || entry.description || 'Transaction'}
                        </Text>
                        <Text style={styles.stmtMeta}>
                          {formatDate(entry.date || entry.createdAt)} • {entry.transactionId || 'REF'}
                        </Text>
                      </View>
                      <Text style={[styles.stmtAmt, { color: isCr ? COLORS.brand : COLORS.red }]}>
                        {isCr ? '+' : '-'}{formatINR(entry.amount)}
                      </Text>
                    </TouchableOpacity>
                  );
                })
              )}
            </>
          )}

          {/* TAB 6: BILLING ADDRESS, GST TAX & ENTERPRISE INQUIRIES */}
          {activeTab === 'tax' && (
            <>
              <View style={styles.card}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>Billing Address</Text>
                  <TouchableOpacity
                    style={styles.editChip}
                    onPress={() => setSubView('billingForm')}
                  >
                    <Ionicons name="create-outline" size={14} color={COLORS.brand} />
                    <Text style={styles.editChipTxt}>Edit</Text>
                  </TouchableOpacity>
                </View>
                {[
                  ['Business Name', profile?.businessName || profile?.company || profile?.name || '—'],
                  ['Attention To', profile?.billingName || '—'],
                  ['Address', profile?.billingAddress || profile?.address || 'Not set'],
                  [
                    'City / State / PIN',
                    [profile?.billingCity || profile?.city, profile?.billingState || profile?.state, profile?.billingZipcode || profile?.zipcode]
                      .filter(Boolean)
                      .join(', ') || '—',
                  ],
                  ['Country', profile?.billingCountry || profile?.country || 'India'],
                  ['Email / Phone', [profile?.emailId || profile?.email, profile?.mobileNumber || profile?.phone].filter(Boolean).join(' • ') || '—'],
                ].map(([k, v], idx) => (
                  <View key={k} style={[styles.detailRow, idx === 5 && { borderBottomWidth: 0 }]}>
                    <Text style={styles.detailLbl}>{k}</Text>
                    <Text style={styles.detailVal} numberOfLines={2}>{v}</Text>
                  </View>
                ))}
              </View>

              <View style={styles.card}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>GST &amp; Tax Registration</Text>
                  <TouchableOpacity
                    style={styles.editChip}
                    onPress={() => setSubView('taxForm')}
                  >
                    <Ionicons name="create-outline" size={14} color={COLORS.brand} />
                    <Text style={styles.editChipTxt}>Edit</Text>
                  </TouchableOpacity>
                </View>
                {[
                  ['Tax Type', profile?.taxType || 'GST (Goods and Services Tax)'],
                  ['Tax ID / GSTIN', profile?.billingTaxId || profile?.gst || 'Not configured'],
                  ['Registered Office', profile?.billingAddress || profile?.address || '—'],
                ].map(([k, v], idx) => (
                  <View key={k} style={[styles.detailRow, idx === 2 && { borderBottomWidth: 0 }]}>
                    <Text style={styles.detailLbl}>{k}</Text>
                    <Text style={styles.detailVal} numberOfLines={2}>{v}</Text>
                  </View>
                ))}
              </View>

              <View style={styles.card}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>Enterprise Sales Requests ({inquiries.length})</Text>
                  <TouchableOpacity
                    style={styles.editChip}
                    onPress={() => setSubView('salesForm')}
                  >
                    <Ionicons name="add" size={14} color={COLORS.brand} />
                    <Text style={styles.editChipTxt}>New Inquiry</Text>
                  </TouchableOpacity>
                </View>
                {inquiries.length === 0 ? (
                  <Text style={styles.emptySub}>
                    No enterprise inquiries submitted yet. Tap &quot;New Inquiry&quot; for custom SLA pricing.
                  </Text>
                ) : (
                  inquiries.slice(0, 10).map((inq, idx) => (
                    <View
                      key={inq._id || inq.inquiryId || idx}
                      style={[
                        styles.inqRow,
                        idx === Math.min(inquiries.length, 10) - 1 && { borderBottomWidth: 0 },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inqTitle}>
                          {inq.inquiryId || 'INQ'} • {inq.company || inq.fullName}
                        </Text>
                        <Text style={styles.inqSub}>
                          {inq.messageVolume || 'Custom'} • {inq.agentsNeeded || ''} • {formatDate(inq.createdAt)}
                        </Text>
                      </View>
                      <View style={[styles.statusBadge, { backgroundColor: COLORS.blueSoft }]}>
                        <Text style={[styles.statusBadgeTxt, { color: COLORS.blue }]}>
                          {String(inq.status || 'new').toUpperCase()}
                        </Text>
                      </View>
                    </View>
                  ))
                )}
              </View>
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
  headerTitle: { fontSize: 17.5, fontWeight: '900', color: COLORS.ink },
  headerPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.brandSoft,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 11,
  },
  headerPillTxt: { fontSize: 12, fontWeight: '800', color: COLORS.brand },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: COLORS.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBarWrap: { backgroundColor: COLORS.surface, borderBottomWidth: 1, borderBottomColor: COLORS.border },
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
  tabPillActive: { backgroundColor: COLORS.forest, borderColor: COLORS.forest },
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
  retryTxt: { fontSize: 12, fontWeight: '800', color: COLORS.forest },
  heroCard: {
    backgroundColor: COLORS.forest,
    borderRadius: 18,
    padding: 16,
    gap: 10,
  },
  heroTopRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  heroEyebrow: { fontSize: 10.5, fontWeight: '800', color: '#A7F3D0', letterSpacing: 0.7 },
  heroPlanTitle: { fontSize: 22, fontWeight: '900', color: '#FFFFFF', marginTop: 2 },
  heroSub: { fontSize: 12, color: '#D1FAE5', marginTop: 3, lineHeight: 17 },
  heroBigAmt: { fontSize: 30, fontWeight: '900', color: '#FFFFFF' },
  walletChip: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: 'flex-end',
  },
  walletChipLbl: { fontSize: 10.5, fontWeight: '700', color: '#A7F3D0' },
  walletChipVal: { fontSize: 15.5, fontWeight: '900', color: '#FFFFFF', marginTop: 2 },
  heroChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  heroChip: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  heroChipTxt: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
  expiryTrackWrap: { gap: 5, marginTop: 2 },
  expiryLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  expiryTxt: { fontSize: 11.5, color: '#D1FAE5', fontWeight: '700' },
  expiryTrack: {
    height: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.2)',
    overflow: 'hidden',
  },
  expiryFill: { height: '100%', backgroundColor: '#34D399', borderRadius: 999 },
  heroActionRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  heroBtnLight: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    paddingVertical: 10,
    borderRadius: 11,
  },
  heroBtnLightTxt: { fontSize: 13, fontWeight: '800', color: COLORS.forest },
  heroBtnGlass: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingVertical: 10,
    borderRadius: 11,
  },
  heroBtnGlassTxt: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
  groupHeading: { fontSize: 13, fontWeight: '900', color: COLORS.secondary, marginTop: 4 },
  quotaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  quotaCard: {
    width: '48%',
    backgroundColor: COLORS.surface,
    borderRadius: 15,
    padding: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  quotaTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  quotaIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quotaCount: { fontSize: 13.5, fontWeight: '900', color: COLORS.ink },
  quotaMax: { fontSize: 11, fontWeight: '600', color: COLORS.muted },
  quotaTitle: { fontSize: 12.5, fontWeight: '700', color: COLORS.secondary },
  progressTrack: { height: 6, borderRadius: 999, backgroundColor: COLORS.bg, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  capPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  capPillTxt: { fontSize: 11, fontWeight: '800' },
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
    marginBottom: 4,
  },
  sectionTitle: { fontSize: 14.5, fontWeight: '900', color: COLORS.ink, marginBottom: 4 },
  sectionTitleMargin: { fontSize: 14.5, fontWeight: '900', color: COLORS.ink, marginTop: 14, marginBottom: 6 },
  miniSectionLbl: { fontSize: 11.5, fontWeight: '800', color: COLORS.muted, marginBottom: 6 },
  shortcutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  shortcutIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortcutTitle: { fontSize: 13.5, fontWeight: '800', color: COLORS.ink },
  shortcutSub: { fontSize: 11.5, color: COLORS.muted, marginTop: 1 },
  segmentedRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.bg,
    borderRadius: 11,
    padding: 3,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  segmentedRowFlex: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 11,
    padding: 3,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  segmentBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  segmentBtnActive: { backgroundColor: COLORS.forest },
  segmentTxt: { fontSize: 12, fontWeight: '700', color: COLORS.secondary },
  segmentTxtActive: { color: '#FFFFFF' },
  planCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  planCardCurrent: { borderColor: COLORS.brand, borderWidth: 2, backgroundColor: '#F6FCF8' },
  planHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  planTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  planName: { fontSize: 16.5, fontWeight: '900', color: COLORS.ink },
  planBadge: {
    backgroundColor: COLORS.brandSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  planBadgeTxt: { fontSize: 10, fontWeight: '800', color: COLORS.brand },
  planTagline: { fontSize: 12, color: COLORS.muted, marginTop: 3 },
  planPrice: { fontSize: 19, fontWeight: '900', color: COLORS.brand },
  planCycleSub: { fontSize: 10.5, color: COLORS.muted },
  planSpecRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  planSpecChip: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.secondary,
    backgroundColor: COLORS.bg,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  featureList: { gap: 6 },
  featureItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  featureTxt: { flex: 1, fontSize: 12.5, color: COLORS.secondary },
  planBtnDisabled: {
    backgroundColor: COLORS.brandSoft,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  planBtnDisabledTxt: { fontSize: 13.5, fontWeight: '800', color: COLORS.brand },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.forest,
    paddingVertical: 13,
    borderRadius: 12,
  },
  primaryBtnTxt: { fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' },
  secondaryOutlineBtn: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 12,
    borderRadius: 12,
  },
  secondaryOutlineTxt: { fontSize: 13.5, fontWeight: '800', color: COLORS.forest },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.secondary, marginTop: 10, marginBottom: 5 },
  input: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: COLORS.ink,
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
  gridPillActive: { backgroundColor: COLORS.forest, borderColor: COLORS.forest },
  gridPillTxt: { fontSize: 12, fontWeight: '700', color: COLORS.secondary },
  gridPillTxtActive: { color: '#FFFFFF' },
  summaryBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.brandSoft,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    gap: 4,
  },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  sumLbl: { fontSize: 12.5, color: COLORS.secondary },
  sumVal: { fontSize: 12.5, fontWeight: '700', color: COLORS.ink },
  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: 8 },
  grandLbl: { fontSize: 14.5, fontWeight: '900', color: COLORS.forest },
  grandVal: { fontSize: 16.5, fontWeight: '900', color: COLORS.forest },
  pendingOrderCard: {
    backgroundColor: COLORS.amberSoft,
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: '#FDE68A',
    gap: 6,
  },
  pendingOrderTitle: { fontSize: 13.5, fontWeight: '800', color: COLORS.ink },
  pendingOrderSub: { fontSize: 12, color: COLORS.amber },
  statusCheckBtn: {
    marginTop: 4,
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  statusCheckTxt: { fontSize: 12.5, fontWeight: '800', color: COLORS.amber },
  rateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 10,
  },
  rateCat: { fontSize: 13.5, fontWeight: '800', color: COLORS.ink },
  rateDesc: { fontSize: 11.5, color: COLORS.muted, marginTop: 2 },
  rateVal: { fontSize: 14, fontWeight: '900', color: COLORS.brand },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  kpiLbl: { fontSize: 11, fontWeight: '700', color: COLORS.muted },
  kpiVal: { fontSize: 18, fontWeight: '900', color: COLORS.ink, marginTop: 2 },
  kpiSub: { fontSize: 11, color: COLORS.muted, marginTop: 2 },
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
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 13.5, color: COLORS.ink },
  filterChipsRow: { gap: 8, paddingVertical: 2 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipActive: { backgroundColor: COLORS.forest, borderColor: COLORS.forest },
  filterChipTxt: { fontSize: 12, fontWeight: '700', color: COLORS.secondary },
  filterChipTxtActive: { color: '#FFFFFF' },
  twoCol: { flexDirection: 'row', gap: 10 },
  colHalf: { flex: 1 },
  txnCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  txnHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  txnId: {
    fontSize: 13.5,
    fontWeight: '900',
    color: COLORS.ink,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  txnDate: { fontSize: 11.5, color: COLORS.muted, marginTop: 1 },
  txnDesc: { fontSize: 13, fontWeight: '600', color: COLORS.secondary },
  txnFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  txnAmount: { fontSize: 16, fontWeight: '900', color: COLORS.ink },
  viewInvoicePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.brandSoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
  },
  viewInvoiceTxt: { fontSize: 12, fontWeight: '800', color: COLORS.brand },
  statusBadge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  statusBadgeTxt: { fontSize: 10.5, fontWeight: '800' },
  statementBar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  exportStmtBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.brandSoft,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 11,
  },
  exportStmtTxt: { fontSize: 12, fontWeight: '800', color: COLORS.brand },
  stmtEntryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 15,
    padding: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  stmtIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stmtTitle: { fontSize: 13.5, fontWeight: '800', color: COLORS.ink },
  stmtMeta: { fontSize: 11.5, color: COLORS.muted, marginTop: 2 },
  stmtAmt: { fontSize: 14.5, fontWeight: '900' },
  editChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.brandSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9,
  },
  editChipTxt: { fontSize: 12, fontWeight: '800', color: COLORS.brand },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 12,
  },
  detailLbl: { fontSize: 12.5, color: COLORS.muted },
  detailVal: { flex: 1, textAlign: 'right', fontSize: 13, fontWeight: '700', color: COLORS.ink },
  inqRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 10,
  },
  inqTitle: { fontSize: 13.5, fontWeight: '800', color: COLORS.ink },
  inqSub: { fontSize: 11.5, color: COLORS.muted, marginTop: 2 },
  billToPreview: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 3,
  },
  billToEyebrow: { fontSize: 10, fontWeight: '800', color: COLORS.muted, letterSpacing: 0.6 },
  billToName: { fontSize: 14, fontWeight: '800', color: COLORS.ink },
  billToAddr: { fontSize: 12, color: COLORS.secondary },
  billToTax: { fontSize: 12, fontWeight: '700', color: COLORS.brand },
  inlineLink: { fontSize: 12.5, fontWeight: '800', color: COLORS.brand, marginTop: 4 },
  invoicePaper: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  invAccentBar: { height: 5, backgroundColor: COLORS.brandAccent, marginHorizontal: -16, marginTop: -16, marginBottom: 14 },
  invHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  invBrandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  invLogoCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.brandAccent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  invLogoTxt: { color: '#FFFFFF', fontSize: 13, fontWeight: '900' },
  invBrandName: { fontSize: 17, fontWeight: '900', color: COLORS.ink },
  invCompanySub: { fontSize: 10, fontWeight: '700', color: COLORS.muted, letterSpacing: 1.1, marginTop: 2 },
  invWord: { fontSize: 22, fontWeight: '900', color: COLORS.brand },
  invMetaGrid: { flexDirection: 'row', gap: 10, marginTop: 14 },
  invMetaLbl: { fontSize: 11, color: COLORS.muted },
  invMetaVal: { fontSize: 13, fontWeight: '800', color: COLORS.ink, marginTop: 2 },
  invPartyEyebrow: { fontSize: 10, fontWeight: '800', color: COLORS.muted, letterSpacing: 0.7 },
  invPartyName: { fontSize: 13.5, fontWeight: '800', color: COLORS.ink, marginTop: 3 },
  invPartyAddr: { fontSize: 11.5, color: COLORS.secondary, marginTop: 2, lineHeight: 16 },
  invPartyTax: { fontSize: 11.5, fontWeight: '700', color: COLORS.brand, marginTop: 4 },
  invItemBox: {
    backgroundColor: COLORS.surfaceMuted,
    padding: 12,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 8,
  },
  invItemTitle: { fontSize: 13.5, fontWeight: '800', color: COLORS.ink },
  invItemSub: { fontSize: 11.5, color: COLORS.muted, marginTop: 3 },
  invFooterNote: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: COLORS.border },
  invFooterTxt: { fontSize: 11, color: COLORS.muted, textAlign: 'center' },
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
  },
  selectVal: { flex: 1, fontSize: 13.5, fontWeight: '700', color: COLORS.ink, paddingRight: 6 },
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
  dropdownText: { fontSize: 13, fontWeight: '700', color: COLORS.ink },
  infoNoteCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.brandSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  infoNoteTxt: { flex: 1, fontSize: 12, color: COLORS.forest, fontWeight: '600', lineHeight: 17 },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyTitle: { fontSize: 14.5, fontWeight: '800', color: COLORS.ink },
  emptySub: { fontSize: 12, color: COLORS.muted, textAlign: 'center' },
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
    backgroundColor: COLORS.forest,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBarTxt: { fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' },
  errText: { fontSize: 11.5, color: COLORS.red, marginTop: 4 },
  matrixRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 4,
  },
  matrixFeat: { flex: 1.8, fontSize: 11.5, fontWeight: '700', color: COLORS.ink },
  matrixCell: { flex: 0.8, fontSize: 11, fontWeight: '600', color: COLORS.secondary, textAlign: 'right' },
  lookupRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  lookupBtn: {
    backgroundColor: COLORS.forest,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lookupBtnTxt: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
});
