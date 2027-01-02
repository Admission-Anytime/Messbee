import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
  businessOsService,
  commerceService,
  customerService,
  purchaseService,
  salesService,
  supplierService,
  teamService,
  tenantSettingsService,
} from '../../services/api';
import { validateForm } from '../../utils/validation';
import { sendBillImageInFullChat } from '../../utils/billShare';

const TOKENS = {
  forest: '#0f3d2e',
  ink: '#172a23',
  muted: '#50645a',
  surface: '#f6f8f7',
  line: '#e1e9e4',
  white: '#ffffff',
  cardMintBg: '#eef6f1',
  cardMintBorder: '#d7e8de',
  amberBg: '#f59e0b',
  amberPillBg: '#fef3c7',
  amberPillText: '#92400e',
  mintSoft: '#e8f3ee',
  blueBg: '#eef4ff',
  blueText: '#2563eb',
  purpleBg: '#f5f3ff',
  purpleText: '#6d28d9',
  red: '#dc2626',
};

const formatINR = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

const formatDate = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return String(d);
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const NETWORK_TABS = [
  {
    key: 'partners',
    title: 'Client & Partner IDs',
    sub: 'Create and find mobile IDs for partners and retail customers.',
    icon: 'card-outline',
    bg: TOKENS.mintSoft,
    color: TOKENS.forest,
  },
  {
    key: 'grn',
    title: 'Incoming Purchases / GRN',
    sub: 'Match synced invoices to stock received.',
    icon: 'cube-outline',
    bg: TOKENS.amberPillBg,
    color: TOKENS.amberPillText,
  },
  {
    key: 'ledger',
    title: 'Date-wise / FY Ledger',
    sub: 'Review purchases, margins and rewards.',
    icon: 'calendar-outline',
    bg: TOKENS.blueBg,
    color: TOKENS.blueText,
  },
  {
    key: 'team',
    title: 'Team & Permissions',
    sub: 'Set role-based access for your team.',
    icon: 'shield-checkmark-outline',
    bg: TOKENS.purpleBg,
    color: TOKENS.purpleText,
  },
  {
    key: 'b2b',
    title: 'B2B Network Orders',
    sub: "Order from a supplier or fulfill a buyer's request.",
    icon: 'swap-horizontal-outline',
    bg: TOKENS.mintSoft,
    color: TOKENS.forest,
    highlight: true,
  },
  {
    key: 'whatsapp',
    title: 'WhatsApp Bills & Re-order',
    sub: 'Share a bill summary and a direct re-order link.',
    icon: 'chatbubble-ellipses-outline',
    bg: TOKENS.mintSoft,
    color: TOKENS.forest,
  },
];

export default function BusinessNetworkWorkspaceScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [networkId, setNetworkId] = useState('');
  const [tagline, setTagline] = useState('');
  const [businessName, setBusinessName] = useState('My Business');
  const [customers, setCustomers] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [sales, setSales] = useState([]);
  const [team, setTeam] = useState([]);

  // Active sub-screen: null (Network Home) | 'partners' | 'grn' | 'ledger' | 'team' | 'b2b' | 'whatsapp'
  const [activeView, setActiveView] = useState(null);
  const [grnFilter, setGrnFilter] = useState('awaiting'); // 'awaiting' | 'verified'
  const [verifyTarget, setVerifyTarget] = useState(null);
  const [verifying, setVerifying] = useState(false);

  // Create ID Modal
  const [idModal, setIdModal] = useState(false);
  const [draftId, setDraftId] = useState('');
  const [draftTagline, setDraftTagline] = useState('');
  const [idErrors, setIdErrors] = useState({});
  const [savingId, setSavingId] = useState(false);

  // Client & Partner IDs state
  const [partnerSearch, setPartnerSearch] = useState('');
  const [newPartnerName, setNewPartnerName] = useState('');
  const [newPartnerPhone, setNewPartnerPhone] = useState('');
  const [newPartnerRole, setNewPartnerRole] = useState('customer');
  const [partnerErrors, setPartnerErrors] = useState({});
  const [savingPartner, setSavingPartner] = useState(false);

  // Date-wise / FY Ledger filters
  const [ledgerParty, setLedgerParty] = useState('all');
  const [ledgerFy, setLedgerFy] = useState('FY 2026-27');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Team & Permissions state
  const [previewUserId, setPreviewUserId] = useState('owner');
  const [addMemberModal, setAddMemberModal] = useState(false);
  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberPassword, setMemberPassword] = useState('');
  const [memberRole, setMemberRole] = useState('AGENT');
  const [memberErrors, setMemberErrors] = useState({});
  const [savingMember, setSavingMember] = useState(false);
  const [permTarget, setPermTarget] = useState(null);
  const [permList, setPermList] = useState([]);
  const [savingPerm, setSavingPerm] = useState(false);
  const [b2bTab, setB2bTab] = useState('inbox'); // 'inbox' | 'buyer'
  const [b2bInbox, setB2bInbox] = useState([]);
  const [b2bBuyerOrders, setB2bBuyerOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [b2bModal, setB2bModal] = useState(false);
  const [b2bDirection, setB2bDirection] = useState('outbound');
  const [b2bSupplier, setB2bSupplier] = useState(null);
  const [b2bProduct, setB2bProduct] = useState(null);
  const [b2bQty, setB2bQty] = useState('5');
  const [b2bErrors, setB2bErrors] = useState({});
  const [savingB2b, setSavingB2b] = useState(false);

  const loadWorkspace = useCallback(async () => {
    try {
      const [settings, custs, sups, purs, sls, users, prods, b2b] = await Promise.all([
        tenantSettingsService.getSettings(),
        customerService.getCustomers('', 1, 50),
        supplierService.getSuppliers(''),
        purchaseService.getPurchases(1, 30),
        salesService.getSales('', 1, 30),
        teamService.getUsers(),
        commerceService.getProducts(),
        businessOsService.getB2bOrders(),
      ]);

      const net = settings?.businessNetwork || {};
      setNetworkId(net.networkId || net.handle || '');
      setTagline(net.tagline || '');
      setBusinessName(settings?.businessName || settings?.billing?.companyName || 'My Business');
      setCustomers(Array.isArray(custs) ? custs : []);
      setSuppliers(Array.isArray(sups) ? sups : []);
      setPurchases(Array.isArray(purs) ? purs : []);
      setSales(Array.isArray(sls) ? sls : []);
      setTeam(Array.isArray(users) ? users : []);
      setProducts(Array.isArray(prods) ? prods : []);
      setB2bInbox(Array.isArray(b2b?.supplierInbox) ? b2b.supplierInbox : []);
      setB2bBuyerOrders(Array.isArray(b2b?.buyerOrders) ? b2b.buyerOrders : []);
    } catch (err) {
      console.warn('BusinessNetworkWorkspace load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadWorkspace();
  }, [loadWorkspace]);

  const awaitingGrn = useMemo(
    () => purchases.filter((p) => String(p.status || '').toLowerCase() !== 'verified'),
    [purchases]
  );

  const verifiedGrn = useMemo(
    () => purchases.filter((p) => String(p.status || '').toLowerCase() === 'verified'),
    [purchases]
  );

  const openCreateIdModal = () => {
    setDraftId(networkId);
    setDraftTagline(tagline);
    setIdErrors({});
    setIdModal(true);
  };

  const handleSaveNetworkId = async () => {
    const { isValid, errors } = validateForm({
      draftId: {
        value: draftId,
        required: true,
        minLength: 3,
        shortcut: true,
        label: 'MessBee Network ID',
      },
    });
    setIdErrors(errors);
    if (!isValid) return;

    setSavingId(true);
    try {
      const cleanId = draftId.trim().replace(/^@/, '').toLowerCase();
      await businessOsService.upsertNetworkId({
        networkId: cleanId,
        tagline: draftTagline.trim(),
      });
      setNetworkId(cleanId);
      setTagline(draftTagline.trim());
      setIdModal(false);
      Alert.alert('Network ID Saved', `Your MessBee Network ID is now @${cleanId}`);
    } catch (err) {
      Alert.alert('Save Failed', err?.response?.data?.message || err.message || 'Could not save Network ID.');
    } finally {
      setSavingId(false);
    }
  };

  const handleConfirmPhysicalVerify = async () => {
    if (!verifyTarget) return;
    const pid = verifyTarget._id || verifyTarget.id;
    setVerifying(true);
    try {
      await businessOsService.verifyPurchaseGrn(pid);
      setVerifyTarget(null);
      Alert.alert('Physical Stock Verified', `${verifyTarget.billNumber || 'GRN'} stock added to inventory.`);
      loadWorkspace();
    } catch (err) {
      Alert.alert('Verification Failed', err?.response?.data?.message || err.message || 'Could not verify GRN.');
    } finally {
      setVerifying(false);
    }
  };

  const handleCreatePartner = async () => {
    const { isValid, errors } = validateForm({
      newPartnerName: { value: newPartnerName, required: true, minLength: 2, label: 'Name' },
      newPartnerPhone: { value: newPartnerPhone, required: true, phone: true, label: 'Mobile Number' },
    });
    setPartnerErrors(errors);
    if (!isValid) return;

    setSavingPartner(true);
    try {
      if (newPartnerRole === 'customer') {
        await customerService.createCustomer({
          customerName: newPartnerName.trim(),
          mobile: newPartnerPhone.trim(),
        });
      } else {
        await supplierService.createSupplier({
          companyName: newPartnerName.trim(),
          contactPerson: newPartnerName.trim(),
          mobile: newPartnerPhone.trim(),
        });
      }
      setNewPartnerName('');
      setNewPartnerPhone('');
      Alert.alert('ID Created', `${newPartnerName.trim()} added to Client & Partner IDs.`);
      loadWorkspace();
    } catch (err) {
      Alert.alert('Failed', err?.response?.data?.message || err.message || 'Could not create partner ID.');
    } finally {
      setSavingPartner(false);
    }
  };

  const handleShareWhatsappBill = async (sale) => {
    const party = sale.customerName || sale.customer?.customerName || 'Customer';
    const inv = sale.invoiceNumber || sale.billNumber || 'Invoice';
    const billId = sale._id || sale.id;
    const isSale = !String(inv).toUpperCase().startsWith('PUR');
    await sendBillImageInFullChat(billId, sale, {
      isSale,
      docNumber: inv,
      partyName: party,
      partyPhone: sale.customer?.mobile || sale.customerPhone || sale.supplier?.mobile || '',
      items: sale.products || sale.items || [],
      grandTotal: Number(sale.grandTotal ?? sale.totalAmount ?? 0),
      paidAmount: Number(sale.paidAmount ?? 0),
      navigation,
    });
  };

  const filteredPartners = useMemo(() => {
    const q = partnerSearch.trim().toLowerCase();
    const all = [
      ...customers.map((c) => ({
        id: `c-${c._id || c.id}`,
        name: c.customerName || c.name || 'Customer',
        phone: c.mobile || c.phone || 'No mobile',
        role: 'Customer',
      })),
      ...suppliers.map((s) => ({
        id: `s-${s._id || s.id}`,
        name: s.companyName || s.name || 'Supplier',
        phone: s.mobile || s.phone || 'No mobile',
        role: 'Partner / Supplier',
      })),
    ];
    if (!q) return all;
    return all.filter((p) => p.name.toLowerCase().includes(q) || p.phone.toLowerCase().includes(q));
  }, [customers, partnerSearch, suppliers]);

  const activeMeta = useMemo(
    () => NETWORK_TABS.find((t) => t.key === activeView) || null,
    [activeView]
  );

  const ledgerData = useMemo(() => {
    const combined = [
      ...sales.map((s, idx) => ({
        id: s._id || `s-${idx}`,
        code: s.invoiceNumber || `INV-${idx + 1}`,
        party: s.customer?.customerName || s.customerName || 'Walk-in Customer',
        mode: s.paymentMode || (s.paymentStatus === 'unpaid' ? 'Khata / B2B' : 'UPI'),
        amount: Number(s.grandTotal ?? s.totalAmount ?? 0),
        date: s.salesDate || s.createdAt,
        itemsCount: Array.isArray(s.products) ? s.products.length : 1,
        firstItem: s.products?.[0]?.product?.name || s.products?.[0]?.productName || 'Order items',
        raw: s,
      })),
      ...purchases.map((p, idx) => ({
        id: p._id || `p-${idx}`,
        code: p.billNumber || p.invoiceNumber || `PUR-${idx + 1}`,
        party: p.supplier?.companyName || p.supplierName || 'Supplier',
        mode: p.paymentMode || 'B2B',
        amount: Number(p.grandTotal ?? p.totalAmount ?? 0),
        date: p.purchaseDate || p.createdAt,
        itemsCount: Array.isArray(p.products) ? p.products.length : 1,
        firstItem: p.products?.[0]?.productName || 'Purchase items',
        raw: p,
      })),
    ];

    const fromMs = fromDate.trim() ? new Date(fromDate.trim()).getTime() : null;
    const toMs = toDate.trim() ? new Date(toDate.trim()).getTime() + 86400000 : null;

    const filtered = combined.filter((row) => {
      if (ledgerParty !== 'all' && row.party !== ledgerParty) return false;
      const dMs = row.date ? new Date(row.date).getTime() : null;
      if (fromMs && !Number.isNaN(fromMs) && dMs && dMs < fromMs) return false;
      if (toMs && !Number.isNaN(toMs) && dMs && dMs > toMs) return false;
      if (ledgerFy === 'FY 2026-27' && dMs) {
        const dt = new Date(dMs);
        if (dt < new Date('2026-04-01') || dt > new Date('2027-03-31')) return false;
      } else if (ledgerFy === 'FY 2025-26' && dMs) {
        const dt = new Date(dMs);
        if (dt < new Date('2025-04-01') || dt > new Date('2026-03-31')) return false;
      }
      return true;
    });

    const totalAmount = filtered.reduce((a, r) => a + r.amount, 0);
    const estProfit = Math.round(totalAmount * 0.1);
    const marginPct = totalAmount > 0 ? ((estProfit / totalAmount) * 100).toFixed(1) : '0.0';

    const partyStats = {};
    filtered.forEach((r) => {
      if (!partyStats[r.party]) partyStats[r.party] = { count: 0, total: 0 };
      partyStats[r.party].count += 1;
      partyStats[r.party].total += r.amount;
    });
    const eligibleParties = Object.entries(partyStats)
      .filter(([, st]) => st.count >= 2 && st.total >= 1500)
      .map(([name]) => name);

    const groupsMap = {};
    filtered
      .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0))
      .forEach((r) => {
        const lbl = formatDate(r.date);
        if (!groupsMap[lbl]) groupsMap[lbl] = [];
        groupsMap[lbl].push({ ...r, estProfit: Math.round(r.amount * 0.1) });
      });

    const partyOptions = Array.from(new Set(combined.map((r) => r.party)));

    return {
      totalAmount,
      billCount: filtered.length,
      estProfit,
      marginPct,
      eligibleParties,
      groupedByDate: Object.entries(groupsMap),
      partyOptions,
    };
  }, [fromDate, ledgerFy, ledgerParty, purchases, sales, toDate]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backLink}
          onPress={() => {
            if (verifyTarget) setVerifyTarget(null);
            else if (idModal) setIdModal(false);
            else if (addMemberModal) setAddMemberModal(false);
            else if (permTarget) setPermTarget(null);
            else if (b2bModal) setB2bModal(false);
            else if (activeView) setActiveView(null);
            else navigation.goBack();
          }}
        >
          <Ionicons name="chevron-back" size={16} color={TOKENS.forest} />
          <Text style={styles.backLinkText}>
            {verifyTarget || idModal || addMemberModal || permTarget || b2bModal
              ? 'Back'
              : activeView
              ? 'Back to Network'
              : 'Back to Home'}
          </Text>
        </TouchableOpacity>
        <Text style={styles.title}>
          {verifyTarget
            ? 'Physical Stock Verify'
            : idModal
            ? networkId
              ? 'Update Network ID'
              : 'Create Network ID'
            : addMemberModal
            ? 'Add Team Member'
            : permTarget
            ? `Permissions · ${permTarget.name}`
            : b2bModal
            ? 'Place B2B Order'
            : activeMeta
            ? activeMeta.title
            : 'Network workspace'}
        </Text>
        <Text style={styles.sub}>
          {activeMeta
            ? `${activeMeta.sub} · Live workspace`
            : 'Connect accounts, sync sales into incoming purchases, and manage your trade network.'}
        </Text>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={TOKENS.forest} />
          <Text style={styles.loaderText}>Loading Network workspace...</Text>
        </View>
      ) : verifyTarget ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
          <View style={styles.sectionCard}>
            <Text style={styles.modalTitle}>Confirm Physical GRN Receipt</Text>
            <Text style={styles.modalSub}>
              Confirm physical receipt for{' '}
              {verifyTarget?.billNumber || verifyTarget?.invoiceNumber || 'GRN'} to add stock into your
              inventory.
            </Text>
            <TouchableOpacity
              style={[styles.primaryBtn, verifying && { opacity: 0.7 }]}
              onPress={handleConfirmPhysicalVerify}
              disabled={verifying}
            >
              <Text style={styles.primaryBtnText}>
                {verifying ? 'Verifying...' : 'Confirm Physical Count & Add Stock'}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : idModal ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.sectionCard}>
            <Text style={styles.inputLbl}>Business Handle / ID *</Text>
            <TextInput
              style={styles.input}
              value={draftId}
              onChangeText={setDraftId}
              autoCapitalize="none"
              placeholder="e.g. sharma-traders"
            />
            {!!idErrors.draftId && <Text style={styles.errText}>{idErrors.draftId}</Text>}

            <Text style={styles.inputLbl}>Business Tagline (Optional)</Text>
            <TextInput
              style={styles.input}
              value={draftTagline}
              onChangeText={setDraftTagline}
              placeholder="Wholesale & Retail Supply"
            />

            <TouchableOpacity
              style={[styles.primaryBtn, savingId && { opacity: 0.7 }]}
              onPress={handleSaveNetworkId}
              disabled={savingId}
            >
              <Text style={styles.primaryBtnText}>{savingId ? 'Saving...' : 'Save Network ID'}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : addMemberModal ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.sectionCard}>
            <Text style={styles.inputLbl}>Full Name *</Text>
            <TextInput style={styles.input} value={memberName} onChangeText={setMemberName} placeholder="e.g. Priya Mehta" />
            {!!memberErrors.memberName && <Text style={styles.errText}>{memberErrors.memberName}</Text>}

            <Text style={styles.inputLbl}>Email Address *</Text>
            <TextInput
              style={styles.input}
              value={memberEmail}
              onChangeText={setMemberEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="priya@company.com"
            />
            {!!memberErrors.memberEmail && <Text style={styles.errText}>{memberErrors.memberEmail}</Text>}

            <Text style={styles.inputLbl}>Password *</Text>
            <TextInput
              style={styles.input}
              value={memberPassword}
              onChangeText={setMemberPassword}
              secureTextEntry
              placeholder="Min 6 characters"
            />
            {!!memberErrors.memberPassword && <Text style={styles.errText}>{memberErrors.memberPassword}</Text>}

            <Text style={styles.inputLbl}>Role</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
              {['AGENT', 'MANAGER', 'ADMIN'].map((r) => (
                <TouchableOpacity
                  key={r}
                  style={[styles.roleChip, memberRole === r && styles.roleChipActive]}
                  onPress={() => setMemberRole(r)}
                >
                  <Text style={[styles.roleChipText, memberRole === r && styles.roleChipTextActive]}>{r}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity
              style={[styles.primaryBtn, savingMember && { opacity: 0.7 }]}
              disabled={savingMember}
              onPress={async () => {
                const { isValid, errors } = validateForm({
                  memberName: { value: memberName, required: true, minLength: 2, label: 'Name' },
                  memberEmail: { value: memberEmail, required: true, email: true, label: 'Email' },
                  memberPassword: { value: memberPassword, required: true, minLength: 6, label: 'Password' },
                });
                setMemberErrors(errors);
                if (!isValid) return;
                setSavingMember(true);
                try {
                  await teamService.createUser({
                    name: memberName.trim(),
                    email: memberEmail.trim(),
                    password: memberPassword,
                    role: memberRole,
                  });
                  setAddMemberModal(false);
                  Alert.alert('Added', `${memberName.trim()} added to team directory.`);
                  loadWorkspace();
                } catch (err) {
                  Alert.alert('Failed', err?.response?.data?.message || err.message || 'Could not add team member.');
                } finally {
                  setSavingMember(false);
                }
              }}
            >
              <Text style={styles.primaryBtnText}>{savingMember ? 'Adding...' : 'Add Member'}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : permTarget ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
          <View style={styles.sectionCard}>
            {[
              'Create bills',
              'Approve stock transfers',
              'Verify incoming stock',
              'Manage products',
              'View FY ledger',
            ].map((perm) => {
              const active = permList.includes(perm);
              return (
                <TouchableOpacity
                  key={perm}
                  style={styles.listRow}
                  onPress={() =>
                    setPermList((prev) =>
                      prev.includes(perm) ? prev.filter((x) => x !== perm) : [...prev, perm]
                    )
                  }
                >
                  <Ionicons
                    name={active ? 'checkbox' : 'square-outline'}
                    size={20}
                    color={active ? TOKENS.forest : TOKENS.muted}
                  />
                  <Text style={[styles.listTitle, { flex: 1 }]}>{perm}</Text>
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity
              style={[styles.primaryBtn, savingPerm && { opacity: 0.7 }]}
              disabled={savingPerm}
              onPress={async () => {
                setSavingPerm(true);
                try {
                  await teamService.updateUser(permTarget._id, { permissions: permList });
                  setPermTarget(null);
                  Alert.alert('Saved', 'Permissions updated.');
                  loadWorkspace();
                } catch (err) {
                  Alert.alert('Failed', err?.response?.data?.message || err.message || 'Could not update permissions.');
                } finally {
                  setSavingPerm(false);
                }
              }}
            >
              <Text style={styles.primaryBtnText}>{savingPerm ? 'Saving...' : 'Save Permissions'}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : b2bModal ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.sectionCard}>
            <Text style={styles.inputLbl}>Order Type</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
              {[
                { key: 'outbound', label: 'Buyer PO (To Supplier)' },
                { key: 'inbound', label: 'Supplier Inbox Request' },
              ].map((d) => (
                <TouchableOpacity
                  key={d.key}
                  style={[styles.roleChip, b2bDirection === d.key && styles.roleChipActive]}
                  onPress={() => setB2bDirection(d.key)}
                >
                  <Text style={[styles.roleChipText, b2bDirection === d.key && styles.roleChipTextActive]}>
                    {d.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.inputLbl}>Supplier / Partner</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 4 }}>
              {suppliers.map((sup) => {
                const active = (b2bSupplier?._id || b2bSupplier?.id) === (sup._id || sup.id);
                return (
                  <TouchableOpacity
                    key={sup._id || sup.id}
                    style={[styles.fyChip, active && styles.fyChipActive]}
                    onPress={() => setB2bSupplier(sup)}
                  >
                    <Text style={[styles.fyChipText, active && styles.fyChipTextActive]}>
                      {sup.companyName || sup.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={styles.inputLbl}>Select Product SKU *</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 4 }}>
              {products.slice(0, 15).map((p) => {
                const active = (b2bProduct?._id || b2bProduct?.id) === (p._id || p.id);
                return (
                  <TouchableOpacity
                    key={p._id || p.id}
                    style={[styles.fyChip, active && styles.fyChipActive]}
                    onPress={() => setB2bProduct(p)}
                  >
                    <Text style={[styles.fyChipText, active && styles.fyChipTextActive]}>{p.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            {!!b2bErrors.product && <Text style={styles.errText}>{b2bErrors.product}</Text>}

            <Text style={styles.inputLbl}>Quantity *</Text>
            <TextInput style={styles.input} value={b2bQty} onChangeText={setB2bQty} keyboardType="numeric" />
            {!!b2bErrors.b2bQty && <Text style={styles.errText}>{b2bErrors.b2bQty}</Text>}

            <TouchableOpacity
              style={[styles.primaryBtn, savingB2b && { opacity: 0.7 }]}
              disabled={savingB2b}
              onPress={async () => {
                const { isValid, errors } = validateForm({
                  b2bQty: { value: b2bQty, required: true, number: true, min: 1, label: 'Quantity' },
                });
                if (!b2bProduct) {
                  setB2bErrors({ ...errors, product: 'Select a product SKU.' });
                  return;
                }
                setB2bErrors(errors);
                if (!isValid) return;
                setSavingB2b(true);
                try {
                  await businessOsService.createB2bOrder({
                    direction: b2bDirection,
                    supplierId: b2bSupplier?._id || b2bSupplier?.id,
                    supplierName: b2bSupplier?.companyName || b2bSupplier?.name || businessName,
                    productId: b2bProduct._id || b2bProduct.id,
                    productName: b2bProduct.name,
                    quantity: Number(b2bQty),
                  });
                  setB2bModal(false);
                  Alert.alert('Order Placed', 'B2B Network Order saved.');
                  loadWorkspace();
                } catch (err) {
                  Alert.alert('Failed', err?.response?.data?.message || err.message || 'Could not place B2B order.');
                } finally {
                  setSavingB2b(false);
                }
              }}
            >
              <Text style={styles.primaryBtnText}>{savingB2b ? 'Placing...' : 'Submit B2B Order'}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : !activeView ? (
        /* NETWORK HOME */
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={TOKENS.forest} />}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.networkContainer}>
            <View style={styles.networkHeadRow}>
              <View style={styles.networkIconBox}>
                <Ionicons name="swap-horizontal" size={20} color={TOKENS.white} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.networkEyebrow}>NETWORK &amp; BUSINESS OS</Text>
                <Text style={styles.networkTitle}>MessBee Network</Text>
              </View>
            </View>

            <TouchableOpacity style={styles.createIdBtn} onPress={openCreateIdModal} activeOpacity={0.85}>
              <Ionicons name={networkId ? 'checkmark-circle' : 'add'} size={16} color={TOKENS.ink} />
              <Text style={styles.createIdText}>{networkId ? `@${networkId}` : 'Create ID'}</Text>
            </TouchableOpacity>

            <Text style={styles.networkDesc}>
              Connect accounts, turn sales into incoming purchases, and verify stock on arrival.
            </Text>

            <View style={styles.flowWrap}>
              <Text style={styles.flowText}>Sale bill  →  Auto-purchase  →  Physical verification</Text>
            </View>

            <TouchableOpacity style={styles.awaitingPill} onPress={() => setActiveView('grn')}>
              <Text style={styles.awaitingText}>{awaitingGrn.length} awaiting verification</Text>
              <Ionicons name="chevron-forward" size={14} color={TOKENS.amberPillText} />
            </TouchableOpacity>

            <View style={styles.cardsStack}>
              {NETWORK_TABS.map((card) => (
                <TouchableOpacity
                  key={card.key}
                  style={[styles.menuCard, card.highlight && styles.menuCardHighlight]}
                  activeOpacity={0.82}
                  onPress={() => setActiveView(card.key)}
                >
                  <View style={[styles.menuIconBox, { backgroundColor: card.bg }]}>
                    <Ionicons name={card.icon} size={18} color={card.color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.menuTitle}>{card.title}</Text>
                    <Text style={styles.menuSub}>{card.sub}</Text>
                  </View>
                  <View style={card.highlight ? styles.chevCircle : null}>
                    <Ionicons name="chevron-forward" size={16} color={card.highlight ? TOKENS.forest : TOKENS.muted} />
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          <View style={{ height: 32 }} />
        </ScrollView>
      ) : (
        /* NESTED SUB-SCREEN WITH 6-PILL SWITCHER (Matches Screenshots) */
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={TOKENS.forest} />}
          showsVerticalScrollIndicator={false}
        >
          {/* 6 Switcher Pills */}
          <View style={styles.switcherStack}>
            {NETWORK_TABS.map((t) => {
              const active = activeView === t.key;
              return (
                <TouchableOpacity
                  key={t.key}
                  style={[styles.switcherPill, active && styles.switcherPillActive]}
                  onPress={() => setActiveView(t.key)}
                >
                  <Ionicons name={t.icon} size={16} color={active ? TOKENS.white : TOKENS.forest} />
                  <Text style={[styles.switcherText, active && styles.switcherTextActive]}>{t.title}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* 1. Incoming Purchases / GRN */}
          {activeView === 'grn' && (
            <View style={{ gap: 12, marginTop: 14 }}>
              <View style={styles.queueCard}>
                <Text style={styles.queueTitle}>Goods receipt queue</Text>
                <Text style={styles.queueSub}>
                  Synced bills stay out of buyer stock until the physical count is confirmed.
                </Text>
                <View style={styles.queueTabs}>
                  <TouchableOpacity
                    style={[styles.queueTab, grnFilter === 'awaiting' && styles.queueTabActive]}
                    onPress={() => setGrnFilter('awaiting')}
                  >
                    <Text style={[styles.queueTabText, grnFilter === 'awaiting' && styles.queueTabTextActive]}>
                      Awaiting verification · {awaitingGrn.length}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.queueTab, grnFilter === 'verified' && styles.queueTabActive]}
                    onPress={() => setGrnFilter('verified')}
                  >
                    <Text style={[styles.queueTabText, grnFilter === 'verified' && styles.queueTabTextActive]}>
                      Verified · {verifiedGrn.length}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {(grnFilter === 'awaiting' ? awaitingGrn : verifiedGrn).length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyText}>
                    {grnFilter === 'awaiting' ? 'No bills awaiting physical verification.' : 'No verified GRN bills yet.'}
                  </Text>
                </View>
              ) : (
                (grnFilter === 'awaiting' ? awaitingGrn : verifiedGrn).map((p, idx) => {
                  const isVerified = String(p.status || '').toLowerCase() === 'verified';
                  const items = Array.isArray(p.products) ? p.products : Array.isArray(p.items) ? p.items : [];
                  return (
                    <View key={p._id || idx} style={styles.grnCard}>
                      <View style={styles.grnTopRow}>
                        <View style={[styles.grnBadge, isVerified && { backgroundColor: TOKENS.mintSoft }]}>
                          <Text style={[styles.grnBadgeText, isVerified && { color: TOKENS.forest }]}>
                            {isVerified ? 'Verified' : 'Awaiting physical count'}
                          </Text>
                        </View>
                        <Text style={styles.grnDate}>{formatDate(p.purchaseDate || p.createdAt)}</Text>
                      </View>

                      <Text style={styles.grnCode}>{p.billNumber || p.invoiceNumber || `GRN-${idx + 1}`}</Text>
                      <Text style={styles.grnRoute}>
                        {p.supplierName || p.supplier?.companyName || 'Supplier'} → {businessName}
                      </Text>

                      <View style={styles.grnItemsBox}>
                        {items.length === 0 ? (
                          <Text style={styles.grnItemLine}>Total Bill · {formatINR(p.grandTotal ?? p.totalAmount ?? 0)}</Text>
                        ) : (
                          items.map((it, iIdx) => (
                            <Text key={iIdx} style={styles.grnItemLine}>
                              {it.productName || it.product?.name || `Item ${iIdx + 1}`} · {Number(it.quantity || 0)} billed
                            </Text>
                          ))
                        )}
                      </View>

                      {!isVerified && (
                        <TouchableOpacity
                          style={styles.verifyMainBtn}
                          onPress={() => setVerifyTarget(p)}
                        >
                          <Ionicons name="scan-outline" size={16} color={TOKENS.white} />
                          <Text style={styles.verifyMainBtnText}>Physical Stock Verify</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  );
                })
              )}
            </View>
          )}

          {/* 2. Client & Partner IDs */}
          {activeView === 'partners' && (
            <View style={styles.sectionCard}>
              <TextInput
                style={styles.input}
                value={partnerSearch}
                onChangeText={setPartnerSearch}
                placeholder="Find partner or customer by name or mobile..."
              />
              <View style={styles.quickForm}>
                <Text style={styles.quickFormTitle}>+ Create Mobile ID</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                  {['customer', 'supplier'].map((r) => (
                    <TouchableOpacity
                      key={r}
                      style={[styles.roleChip, newPartnerRole === r && styles.roleChipActive]}
                      onPress={() => setNewPartnerRole(r)}
                    >
                      <Text style={[styles.roleChipText, newPartnerRole === r && styles.roleChipTextActive]}>
                        {r === 'customer' ? 'Retail Customer' : 'Partner / Supplier'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TextInput style={styles.input} value={newPartnerName} onChangeText={setNewPartnerName} placeholder="Full or business name *" />
                {!!partnerErrors.newPartnerName && <Text style={styles.errText}>{partnerErrors.newPartnerName}</Text>}
                <TextInput style={[styles.input, { marginTop: 8 }]} value={newPartnerPhone} onChangeText={setNewPartnerPhone} keyboardType="phone-pad" placeholder="10-digit mobile number *" />
                {!!partnerErrors.newPartnerPhone && <Text style={styles.errText}>{partnerErrors.newPartnerPhone}</Text>}
                <TouchableOpacity style={styles.primaryBtn} onPress={handleCreatePartner} disabled={savingPartner}>
                  <Text style={styles.primaryBtnText}>{savingPartner ? 'Creating...' : 'Create Mobile ID'}</Text>
                </TouchableOpacity>
              </View>

              {filteredPartners.map((p) => (
                <View key={p.id} style={styles.listRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.listTitle}>{p.name}</Text>
                    <Text style={styles.listSub}>{p.phone}</Text>
                  </View>
                  <View style={styles.tagPill}>
                    <Text style={styles.tagText}>{p.role}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          {/* 3. Date-wise / FY Ledger (Matches Screenshots) */}
          {activeView === 'ledger' && (
            <View style={{ gap: 12, marginTop: 14 }}>
              <View style={styles.sectionCard}>
                <Text style={styles.inputLbl}>Customer / partner</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 4 }}>
                  <TouchableOpacity
                    style={[styles.fyChip, ledgerParty === 'all' && styles.fyChipActive]}
                    onPress={() => setLedgerParty('all')}
                  >
                    <Text style={[styles.fyChipText, ledgerParty === 'all' && styles.fyChipTextActive]}>
                      All accounts
                    </Text>
                  </TouchableOpacity>
                  {ledgerData.partyOptions.map((party) => (
                    <TouchableOpacity
                      key={party}
                      style={[styles.fyChip, ledgerParty === party && styles.fyChipActive]}
                      onPress={() => setLedgerParty(party)}
                    >
                      <Text style={[styles.fyChipText, ledgerParty === party && styles.fyChipTextActive]}>
                        {party}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                <Text style={styles.inputLbl}>Financial year</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                  {['FY 2026-27', 'FY 2025-26', 'All FY'].map((fy) => (
                    <TouchableOpacity
                      key={fy}
                      style={[styles.fyChip, ledgerFy === fy && styles.fyChipActive]}
                      onPress={() => setLedgerFy(fy)}
                    >
                      <Text style={[styles.fyChipText, ledgerFy === fy && styles.fyChipTextActive]}>{fy}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLbl}>From date</Text>
                    <TextInput
                      style={styles.input}
                      value={fromDate}
                      onChangeText={setFromDate}
                      placeholder="YYYY-MM-DD"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLbl}>To date</Text>
                    <TextInput
                      style={styles.input}
                      value={toDate}
                      onChangeText={setToDate}
                      placeholder="YYYY-MM-DD"
                    />
                  </View>
                </View>
              </View>

              {/* 3 Summary Cards */}
              <View style={styles.sectionCard}>
                <Text style={styles.ledgerLbl}>Total purchases / volume</Text>
                <Text style={{ fontSize: 22, fontWeight: '900', color: TOKENS.ink, marginTop: 3 }}>
                  {formatINR(ledgerData.totalAmount)}
                </Text>
                <Text style={styles.listSub}>{ledgerData.billCount} bills in this period</Text>
              </View>

              <View style={styles.sectionCard}>
                <Text style={styles.ledgerLbl}>Estimated gross profit</Text>
                <Text style={{ fontSize: 22, fontWeight: '900', color: TOKENS.forest, marginTop: 3 }}>
                  {formatINR(ledgerData.estProfit)}
                </Text>
                <Text style={styles.listSub}>
                  {ledgerData.marginPct}% margin before GST · distributor rate as cost estimate
                </Text>
              </View>

              <View style={styles.sectionCard}>
                <Text style={styles.ledgerLbl}>Incentive / gift eligibility</Text>
                <Text style={{ fontSize: 22, fontWeight: '900', color: TOKENS.ink, marginTop: 3 }}>
                  {ledgerData.eligibleParties.length} eligible
                </Text>
                <Text style={styles.listSub}>
                  At least 2 purchases and ₹1,500 in the selected period.
                </Text>
              </View>

              {ledgerData.eligibleParties.length > 0 && (
                <View style={{ backgroundColor: TOKENS.amberPillBg, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#fde68a' }}>
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: TOKENS.amberPillText }}>
                    Eligible for a reward: {ledgerData.eligibleParties.join(', ')}
                  </Text>
                </View>
              )}

              {/* Date-wise purchase history */}
              <View style={styles.sectionCard}>
                <Text style={[styles.queueTitle, { marginBottom: 10 }]}>Date-wise purchase history</Text>
                {ledgerData.groupedByDate.length === 0 ? (
                  <Text style={styles.emptyText}>No bills found for the selected filter.</Text>
                ) : (
                  ledgerData.groupedByDate.map(([dateLbl, bills]) => (
                    <View key={dateLbl} style={{ marginBottom: 12 }}>
                      <Text style={{ fontSize: 12, fontWeight: '800', color: TOKENS.muted, marginBottom: 6 }}>
                        {dateLbl}
                      </Text>
                      {bills.map((b) => (
                        <View
                          key={b.id}
                          style={{
                            backgroundColor: TOKENS.surface,
                            borderRadius: 14,
                            padding: 12,
                            borderWidth: 1,
                            borderColor: TOKENS.line,
                            marginBottom: 8,
                          }}
                        >
                          <Text style={{ fontSize: 13.5, fontWeight: '800', color: TOKENS.ink }}>
                            {b.code} · {b.party}
                          </Text>
                          <Text style={{ fontSize: 11.5, color: TOKENS.muted, marginTop: 2 }}>
                            {b.firstItem} × {b.itemsCount} · {b.mode} · {formatINR(b.estProfit)} est. profit
                          </Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
                            <Text style={{ fontSize: 15, fontWeight: '900', color: TOKENS.ink }}>
                              {formatINR(b.amount)}
                            </Text>
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                              <TouchableOpacity
                                style={{
                                  borderWidth: 1,
                                  borderColor: TOKENS.line,
                                  backgroundColor: TOKENS.white,
                                  borderRadius: 10,
                                  paddingHorizontal: 10,
                                  paddingVertical: 6,
                                }}
                                onPress={() =>
                                  navigation.navigate('BusinessBillDetail', {
                                    billType: String(b.id).startsWith('p-') ? 'purchase' : 'sale',
                                    billId: b.raw?._id || b.raw?.id,
                                    billData: b.raw,
                                  })
                                }
                              >
                                <Text style={{ fontSize: 12, fontWeight: '800', color: TOKENS.forest }}>PDF / View</Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={{
                                  borderWidth: 1,
                                  borderColor: TOKENS.line,
                                  backgroundColor: TOKENS.white,
                                  borderRadius: 10,
                                  paddingHorizontal: 12,
                                  paddingVertical: 6,
                                }}
                                onPress={() => handleShareWhatsappBill(b.raw)}
                              >
                                <Text style={{ fontSize: 12, fontWeight: '800', color: TOKENS.ink }}>Share bill</Text>
                              </TouchableOpacity>
                            </View>
                          </View>
                        </View>
                      ))}
                    </View>
                  ))
                )}
              </View>

              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => navigation.navigate('BusinessLedger')}
              >
                <Text style={styles.primaryBtnText}>Open Full Cashbook Ledger</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* 4. Team & Permissions (Matches Screenshots) */}
          {activeView === 'team' && (
            <View style={{ gap: 12, marginTop: 14 }}>
              <View style={styles.sectionCard}>
                <Text style={styles.queueTitle}>Role preview</Text>
                <Text style={styles.queueSub}>
                  Preview what a team member can do. This changes controls in the current session.
                </Text>
                <Text style={styles.inputLbl}>View workspace as</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }}>
                  <TouchableOpacity
                    style={[styles.fyChip, previewUserId === 'owner' && styles.fyChipActive]}
                    onPress={() => setPreviewUserId('owner')}
                  >
                    <Text style={[styles.fyChipText, previewUserId === 'owner' && styles.fyChipTextActive]}>
                      Owner
                    </Text>
                  </TouchableOpacity>
                  {team.map((m, idx) => {
                    const uid = m._id || `m-${idx}`;
                    const active = previewUserId === uid;
                    return (
                      <TouchableOpacity
                        key={uid}
                        style={[styles.fyChip, active && styles.fyChipActive]}
                        onPress={() => setPreviewUserId(uid)}
                      >
                        <Text style={[styles.fyChipText, active && styles.fyChipTextActive]}>
                          {m.name || 'Member'} · {m.role || 'Staff'}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
                {previewUserId !== 'owner' && (() => {
                  const previewMember = team.find((m, idx) => (m._id || `m-${idx}`) === previewUserId);
                  if (!previewMember) return null;
                  const effectivePerms =
                    Array.isArray(previewMember.permissions) && previewMember.permissions.length > 0
                      ? previewMember.permissions
                      : previewMember.role === 'ADMIN' || previewMember.role === 'admin'
                      ? ['Create bills', 'Approve stock transfers', 'Verify incoming stock']
                      : ['Create bills'];
                  return (
                    <View style={{ marginTop: 12, backgroundColor: TOKENS.mintSoft, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#bbf7d0' }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={{ fontSize: 12.5, fontWeight: '800', color: TOKENS.forest }}>
                          Previewing as {previewMember.name} ({previewMember.role || 'Staff'})
                        </Text>
                        <TouchableOpacity onPress={() => setPreviewUserId('owner')}>
                          <Text style={{ fontSize: 11.5, fontWeight: '800', color: TOKENS.forest }}>Reset</Text>
                        </TouchableOpacity>
                      </View>
                      <Text style={{ fontSize: 11.5, color: TOKENS.ink, marginTop: 4 }}>
                        Allowed controls: {effectivePerms.join(' • ')}
                      </Text>
                    </View>
                  );
                })()}
              </View>

              <View style={styles.sectionCard}>
                <Text style={styles.queueTitle}>Team directory · {team.length} members</Text>
                <TouchableOpacity
                  style={[styles.primaryBtn, { alignSelf: 'flex-start', paddingHorizontal: 14 }]}
                  onPress={() => {
                    setMemberName('');
                    setMemberEmail('');
                    setMemberPassword('');
                    setMemberRole('AGENT');
                    setMemberErrors({});
                    setAddMemberModal(true);
                  }}
                >
                  <Text style={styles.primaryBtnText}>+ Add Team Member</Text>
                </TouchableOpacity>

                <View style={{ marginTop: 12, gap: 10 }}>
                  {team.length === 0 ? (
                    <Text style={styles.emptyText}>No team members found in this workspace.</Text>
                  ) : (
                    team.map((m, idx) => {
                      const perms = Array.isArray(m.permissions) && m.permissions.length > 0
                        ? m.permissions
                        : m.role === 'admin'
                        ? ['Create bills', 'Approve stock transfers', 'Verify incoming stock']
                        : ['Create bills'];
                      return (
                        <View
                          key={m._id || idx}
                          style={{
                            backgroundColor: TOKENS.surface,
                            borderRadius: 14,
                            padding: 13,
                            borderWidth: 1,
                            borderColor: TOKENS.line,
                          }}
                        >
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.listTitle}>{m.name || 'Team Member'}</Text>
                              <Text style={styles.listSub}>{m.role || 'Billing Operator'}</Text>
                            </View>
                            <TouchableOpacity
                              style={{
                                borderWidth: 1,
                                borderColor: TOKENS.line,
                                backgroundColor: TOKENS.white,
                                borderRadius: 10,
                                paddingHorizontal: 11,
                                paddingVertical: 6,
                              }}
                              onPress={() => {
                                setPermTarget(m);
                                setPermList(perms);
                              }}
                            >
                              <Text style={{ fontSize: 12, fontWeight: '800', color: TOKENS.ink }}>Edit permissions</Text>
                            </TouchableOpacity>
                          </View>
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                            {perms.map((p) => (
                              <View key={p} style={styles.tagPill}>
                                <Text style={styles.tagText}>{p}</Text>
                              </View>
                            ))}
                          </View>
                        </View>
                      );
                    })
                  )}
                </View>
              </View>
            </View>
          )}

          {/* 5. B2B Network Orders (Matches Screenshots) */}
          {activeView === 'b2b' && (
            <View style={{ gap: 12, marginTop: 14 }}>
              <View style={styles.sectionCard}>
                <Text style={styles.queueTitle}>Connected B2B orders</Text>
                <Text style={styles.queueSub}>
                  Place an order as a buyer, then switch to Supplier inbox to fulfill it.
                </Text>
                <TouchableOpacity
                  style={[styles.primaryBtn, { alignSelf: 'flex-start', paddingHorizontal: 16 }]}
                  onPress={() => {
                    setB2bDirection(b2bTab === 'inbox' ? 'inbound' : 'outbound');
                    setB2bSupplier(suppliers[0] || null);
                    setB2bProduct(products[0] || null);
                    setB2bQty('5');
                    setB2bErrors({});
                    setB2bModal(true);
                  }}
                >
                  <Text style={styles.primaryBtnText}>+ Place B2B order</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.queueTabs}>
                <TouchableOpacity
                  style={[styles.queueTab, b2bTab === 'inbox' && styles.queueTabActive]}
                  onPress={() => setB2bTab('inbox')}
                >
                  <Text style={[styles.queueTabText, b2bTab === 'inbox' && styles.queueTabTextActive]}>
                    Supplier inbox ({b2bInbox.length})
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.queueTab, b2bTab === 'buyer' && styles.queueTabActive]}
                  onPress={() => setB2bTab('buyer')}
                >
                  <Text style={[styles.queueTabText, b2bTab === 'buyer' && styles.queueTabTextActive]}>
                    Buyer orders ({b2bBuyerOrders.length})
                  </Text>
                </TouchableOpacity>
              </View>

              {(b2bTab === 'inbox' ? b2bInbox : b2bBuyerOrders).length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyText}>
                    {b2bTab === 'inbox'
                      ? 'No incoming buyer B2B orders yet. Tap + Place B2B order to create one.'
                      : 'No buyer purchase orders placed yet. Tap + Place B2B order to request stock.'}
                  </Text>
                </View>
              ) : (
                (b2bTab === 'inbox' ? b2bInbox : b2bBuyerOrders).map((ord, idx) => {
                  const isInbox = b2bTab === 'inbox';
                  const code = ord.orderNumber || `PO-${idx + 1}`;
                  const firstItem = ord.items?.[0]?.productName || 'B2B Order Items';
                  const qty = Number(ord.items?.[0]?.quantity ?? 1);
                  const isDone = ord.status === 'fulfilled';

                  return (
                    <View key={ord._id || idx} style={styles.grnCard}>
                      <View style={styles.grnTopRow}>
                        <Text style={styles.grnCode}>{code}</Text>
                        <View style={[styles.grnBadge, isDone && { backgroundColor: TOKENS.mintSoft }]}>
                          <Text style={[styles.grnBadgeText, isDone && { color: TOKENS.forest }]}>
                            {isDone ? 'Fulfilled' : 'Awaiting supplier'}
                          </Text>
                        </View>
                      </View>

                      <Text style={styles.grnRoute}>
                        {ord.buyerName} → {ord.supplierName} · {formatDate(ord.createdAt)}
                      </Text>

                      <Text style={[styles.grnItemLine, { marginTop: 8 }]}>
                        {firstItem} × {qty} ({formatINR(ord.grandTotal || 0)})
                      </Text>

                      {!isDone && (
                        <TouchableOpacity
                          style={[styles.primaryBtn, { alignSelf: 'flex-start', paddingHorizontal: 14, marginTop: 12 }]}
                          onPress={async () => {
                            if (isInbox) {
                              try {
                                await businessOsService.fulfillB2bOrder(ord._id);
                                Alert.alert('Fulfilled', `${code} marked fulfilled.`);
                                loadWorkspace();
                              } catch (err) {
                                Alert.alert('Failed', err?.response?.data?.message || err.message);
                              }
                            } else {
                              navigation.navigate('CreatePurchaseBill');
                            }
                          }}
                        >
                          <Text style={styles.primaryBtnText}>
                            {isInbox ? 'Fulfill & issue bill' : 'Convert to Purchase Bill'}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  );
                })
              )}
            </View>
          )}

          {/* 6. WhatsApp Bills & Re-order (Matches Screenshot) */}
          {activeView === 'whatsapp' && (
            <View style={{ gap: 12, marginTop: 14 }}>
              <View style={styles.sectionCard}>
                <Text style={styles.queueTitle}>Retail bills ready to share</Text>
                <Text style={styles.queueSub}>
                  Send a bill summary and a re-order link. Build a new retail bill by selecting a customer&apos;s mobile ID in Quick Billing.
                </Text>

                {sales.length === 0 ? (
                  <View style={{ marginTop: 12 }}>
                    <Text style={[styles.listSub, { marginBottom: 12 }]}>
                      No retail bills for this branch scope.
                    </Text>
                    <TouchableOpacity
                      style={[styles.primaryBtn, { alignSelf: 'flex-start', paddingHorizontal: 16 }]}
                      onPress={() => navigation.navigate('BusinessQuickBilling')}
                    >
                      <Text style={styles.primaryBtnText}>Open Quick Billing</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={{ marginTop: 10 }}>
                    {sales.slice(0, 15).map((s, idx) => (
                      <View key={s._id || idx} style={styles.listRow}>
                        <TouchableOpacity
                          style={{ flex: 1 }}
                          onPress={() =>
                            navigation.navigate('BusinessBillDetail', {
                              billType: 'sale',
                              billId: s._id || s.id,
                              billData: s,
                            })
                          }
                        >
                          <Text style={styles.listTitle}>{s.invoiceNumber || `INV-${idx + 1}`}</Text>
                          <Text style={styles.listSub}>
                            {s.customer?.customerName || s.customerName || 'Customer'} · {formatINR(s.grandTotal ?? s.totalAmount ?? 0)}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.verifyBtn, { backgroundColor: TOKENS.mintSoft, marginRight: 6 }]}
                          onPress={() =>
                            navigation.navigate('BusinessBillDetail', {
                              billType: 'sale',
                              billId: s._id || s.id,
                              billData: s,
                            })
                          }
                        >
                          <Text style={[styles.verifyBtnText, { color: TOKENS.forest }]}>PDF / IMG</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.verifyBtn} onPress={() => handleShareWhatsappBill(s)}>
                          <Text style={styles.verifyBtnText}>Share</Text>
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            </View>
          )}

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
  title: { fontSize: 22, fontWeight: '900', color: TOKENS.ink },
  sub: { fontSize: 12, color: TOKENS.muted, marginTop: 2, lineHeight: 17 },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: TOKENS.muted },
  scroll: { flex: 1 },
  content: { padding: 16 },
  networkContainer: {
    backgroundColor: TOKENS.cardMintBg,
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: TOKENS.cardMintBorder,
  },
  networkHeadRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  networkIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: TOKENS.forest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  networkEyebrow: { fontSize: 10, fontWeight: '800', color: TOKENS.muted, letterSpacing: 0.7 },
  networkTitle: { fontSize: 18, fontWeight: '900', color: TOKENS.ink },
  createIdBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: TOKENS.amberBg,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
    marginTop: 12,
  },
  createIdText: { fontSize: 13.5, fontWeight: '800', color: TOKENS.ink },
  networkDesc: { fontSize: 12.5, color: TOKENS.muted, marginTop: 10, lineHeight: 18 },
  flowWrap: { marginTop: 12 },
  flowText: { fontSize: 12, fontWeight: '800', color: TOKENS.ink },
  awaitingPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: TOKENS.amberPillBg,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginTop: 10,
  },
  awaitingText: { fontSize: 12, fontWeight: '800', color: TOKENS.amberPillText },
  cardsStack: { marginTop: 14, gap: 10 },
  menuCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: TOKENS.line,
    gap: 12,
  },
  menuCardHighlight: { borderColor: '#86efac', backgroundColor: '#f7fcf9' },
  menuIconBox: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  menuTitle: { fontSize: 14, fontWeight: '800', color: TOKENS.ink },
  menuSub: { fontSize: 11.5, color: TOKENS.muted, marginTop: 2, lineHeight: 16 },
  chevCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: TOKENS.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switcherStack: { gap: 8 },
  switcherPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: TOKENS.white,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: TOKENS.line,
  },
  switcherPillActive: { backgroundColor: TOKENS.forest, borderColor: TOKENS.forest },
  switcherText: { fontSize: 13.5, fontWeight: '800', color: TOKENS.ink },
  switcherTextActive: { color: TOKENS.white },
  queueCard: {
    backgroundColor: TOKENS.white,
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: TOKENS.line,
  },
  queueTitle: { fontSize: 16, fontWeight: '900', color: TOKENS.ink },
  queueSub: { fontSize: 12, color: TOKENS.muted, marginTop: 3, lineHeight: 17 },
  queueTabs: { flexDirection: 'row', gap: 8, marginTop: 12 },
  queueTab: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: TOKENS.line,
    backgroundColor: TOKENS.white,
  },
  queueTabActive: { backgroundColor: TOKENS.forest, borderColor: TOKENS.forest },
  queueTabText: { fontSize: 12, fontWeight: '800', color: TOKENS.ink },
  queueTabTextActive: { color: TOKENS.white },
  grnCard: {
    backgroundColor: TOKENS.white,
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: TOKENS.line,
  },
  grnTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  grnBadge: { backgroundColor: TOKENS.amberPillBg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  grnBadgeText: { fontSize: 11, fontWeight: '800', color: TOKENS.amberPillText },
  grnDate: { fontSize: 11.5, color: TOKENS.muted, fontWeight: '600' },
  grnCode: { fontSize: 15.5, fontWeight: '900', color: TOKENS.ink },
  grnRoute: { fontSize: 12, color: TOKENS.muted, marginTop: 2 },
  grnItemsBox: {
    backgroundColor: TOKENS.surface,
    borderRadius: 12,
    padding: 10,
    marginTop: 10,
    gap: 4,
  },
  grnItemLine: { fontSize: 12.5, fontWeight: '700', color: TOKENS.ink },
  verifyMainBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: TOKENS.forest,
    borderRadius: 12,
    paddingVertical: 11,
    marginTop: 12,
  },
  verifyMainBtnText: { fontSize: 13, fontWeight: '800', color: TOKENS.white },
  sectionCard: {
    backgroundColor: TOKENS.white,
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: TOKENS.line,
    marginTop: 14,
  },
  emptyCard: {
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: TOKENS.line,
  },
  emptyText: { fontSize: 13, color: TOKENS.muted, textAlign: 'center', paddingVertical: 12 },
  ledgerGrid: { flexDirection: 'row', gap: 8, marginTop: 12 },
  ledgerBox: {
    flex: 1,
    backgroundColor: TOKENS.surface,
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
  },
  ledgerLbl: { fontSize: 11, color: TOKENS.muted },
  ledgerVal: { fontSize: 13.5, fontWeight: '900', color: TOKENS.ink, marginTop: 2 },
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
  modalSub: { fontSize: 12.5, color: TOKENS.muted, marginBottom: 12 },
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
  primaryBtn: {
    backgroundColor: TOKENS.forest,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 12,
  },
  primaryBtnText: { fontSize: 13.5, fontWeight: '800', color: TOKENS.white },
  outlineBtn: {
    borderWidth: 1,
    borderColor: TOKENS.line,
    backgroundColor: TOKENS.surface,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  outlineBtnText: { fontSize: 13.5, fontWeight: '800', color: TOKENS.ink },
  quickForm: {
    backgroundColor: TOKENS.surface,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: TOKENS.line,
    marginVertical: 10,
  },
  quickFormTitle: { fontSize: 13, fontWeight: '800', color: TOKENS.ink, marginBottom: 8 },
  roleChip: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: TOKENS.line,
    backgroundColor: TOKENS.white,
    alignItems: 'center',
  },
  roleChipActive: { backgroundColor: TOKENS.forest, borderColor: TOKENS.forest },
  roleChipText: { fontSize: 11.5, fontWeight: '700', color: TOKENS.ink },
  roleChipTextActive: { color: TOKENS.white },
  fyChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: TOKENS.line,
    backgroundColor: TOKENS.surface,
    marginRight: 6,
  },
  fyChipActive: { backgroundColor: TOKENS.forest, borderColor: TOKENS.forest },
  fyChipText: { fontSize: 12, fontWeight: '700', color: TOKENS.ink },
  fyChipTextActive: { color: TOKENS.white },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
    gap: 10,
  },
  listTitle: { fontSize: 13.5, fontWeight: '700', color: TOKENS.ink },
  listSub: { fontSize: 11.5, color: TOKENS.muted, marginTop: 2 },
  tagPill: { backgroundColor: TOKENS.mintSoft, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  tagText: { fontSize: 11, fontWeight: '800', color: TOKENS.forest },
  verifyBtn: { backgroundColor: TOKENS.forest, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 9 },
  verifyBtnText: { fontSize: 11.5, fontWeight: '800', color: TOKENS.white },
});
