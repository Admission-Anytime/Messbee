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
  customerService,
  inventoryService,
  purchaseService,
  salesService,
  supplierService,
  teamService,
  tenantSettingsService,
} from '../../services/api';
import { validateForm } from '../../utils/validation';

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

export default function BusinessNetworkWorkspaceScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [networkId, setNetworkId] = useState('');
  const [tagline, setTagline] = useState('');
  const [customers, setCustomers] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [sales, setSales] = useState([]);
  const [team, setTeam] = useState([]);
  const [verifiedGrnIds, setVerifiedGrnIds] = useState({});

  // Create ID Modal
  const [idModal, setIdModal] = useState(false);
  const [draftId, setDraftId] = useState('');
  const [draftTagline, setDraftTagline] = useState('');
  const [idErrors, setIdErrors] = useState({});
  const [savingId, setSavingId] = useState(false);

  // Active Sub-Screen Modal: 'partners' | 'grn' | 'team' | 'b2b' | 'whatsapp' | null
  const [subView, setSubView] = useState(null);
  const [partnerSearch, setPartnerSearch] = useState('');

  // Quick Add Partner ID inside Client & Partner IDs
  const [newPartnerName, setNewPartnerName] = useState('');
  const [newPartnerPhone, setNewPartnerPhone] = useState('');
  const [newPartnerRole, setNewPartnerRole] = useState('customer');
  const [partnerErrors, setPartnerErrors] = useState({});
  const [savingPartner, setSavingPartner] = useState(false);

  const loadWorkspace = useCallback(async () => {
    try {
      const [settings, custs, sups, purs, sls, users] = await Promise.all([
        tenantSettingsService.getSettings(),
        customerService.getCustomers('', 1, 40),
        supplierService.getSuppliers(''),
        purchaseService.getPurchases(1, 30),
        salesService.getSales('', 1, 30),
        teamService.getUsers(),
      ]);

      const net = settings?.businessNetwork || {};
      setNetworkId(net.networkId || net.handle || '');
      setTagline(net.tagline || '');
      setCustomers(Array.isArray(custs) ? custs : []);
      setSuppliers(Array.isArray(sups) ? sups : []);
      setPurchases(Array.isArray(purs) ? purs : []);
      setSales(Array.isArray(sls) ? sls : []);
      setTeam(Array.isArray(users) ? users : []);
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

  const awaitingVerification = useMemo(
    () => purchases.filter((p) => !verifiedGrnIds[p._id || p.id]),
    [purchases, verifiedGrnIds]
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
      await tenantSettingsService.updateSettings({
        businessNetwork: {
          networkId: cleanId,
          tagline: draftTagline.trim(),
        },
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

  const handleVerifyGrn = async (purchase) => {
    const pid = purchase._id || purchase.id;
    try {
      const items = Array.isArray(purchase.products)
        ? purchase.products
        : Array.isArray(purchase.items)
        ? purchase.items
        : [];
      for (const it of items) {
        const prodId = it.productId?._id || it.productId;
        if (prodId && it.quantity) {
          await inventoryService.adjustStock(
            prodId,
            Number(it.quantity),
            `GRN Verified: ${purchase.billNumber || purchase.invoiceNumber || 'Purchase'}`
          );
        }
      }
      setVerifiedGrnIds((prev) => ({ ...prev, [pid]: true }));
      Alert.alert('GRN Verified', `${purchase.billNumber || 'Purchase'} matched to stock.`);
    } catch (err) {
      Alert.alert('Verification Failed', err?.response?.data?.message || err.message || 'Could not verify GRN.');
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
      const payload = {
        name: newPartnerName.trim(),
        phone: newPartnerPhone.trim(),
      };
      if (newPartnerRole === 'customer') {
        await customerService.createCustomer(payload);
      } else {
        await supplierService.createSupplier(payload);
      }
      setNewPartnerName('');
      setNewPartnerPhone('');
      Alert.alert('ID Created', `${payload.name} added to Client & Partner IDs.`);
      loadWorkspace();
    } catch (err) {
      Alert.alert('Failed', err?.response?.data?.message || err.message || 'Could not create partner ID.');
    } finally {
      setSavingPartner(false);
    }
  };

  const handleShareWhatsappBill = async (sale) => {
    const party = sale.customerName || sale.customer?.customerName || 'Customer';
    const inv = sale.invoiceNumber || 'Invoice';
    const amt = formatINR(sale.grandTotal ?? sale.totalAmount ?? 0);
    const link = `https://messbee.com/store/${encodeURIComponent(networkId || 'catalog')}`;
    try {
      await Share.share({
        message: `*MessBee Bill Summary*\nInvoice: ${inv}\nCustomer: ${party}\nTotal: ${amt}\n\nRe-order directly with Zero Commission:\n${link}`,
      });
    } catch (err) {
      console.warn('Share WhatsApp bill error:', err.message);
    }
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

  const MENU_CARDS = [
    {
      key: 'partners',
      title: 'Client & Partner IDs',
      sub: 'Create and find mobile IDs for partners and retail customers.',
      icon: 'card-outline',
      bg: TOKENS.mintSoft,
      color: TOKENS.forest,
      onPress: () => setSubView('partners'),
    },
    {
      key: 'grn',
      title: 'Incoming Purchases / GRN',
      sub: 'Match synced invoices to stock received.',
      icon: 'cube-outline',
      bg: TOKENS.amberPillBg,
      color: TOKENS.amberPillText,
      onPress: () => setSubView('grn'),
    },
    {
      key: 'ledger',
      title: 'Date-wise / FY Ledger',
      sub: 'Review purchases, margins and rewards.',
      icon: 'calendar-outline',
      bg: TOKENS.blueBg,
      color: TOKENS.blueText,
      onPress: () => navigation.navigate('BusinessLedger'),
    },
    {
      key: 'team',
      title: 'Team & Permissions',
      sub: 'Set role-based access for your team.',
      icon: 'shield-checkmark-outline',
      bg: TOKENS.purpleBg,
      color: TOKENS.purpleText,
      onPress: () => setSubView('team'),
    },
    {
      key: 'b2b',
      title: 'B2B Network Orders',
      sub: "Order from a supplier or fulfill a buyer's request.",
      icon: 'swap-horizontal-outline',
      bg: TOKENS.mintSoft,
      color: TOKENS.forest,
      highlight: true,
      onPress: () => setSubView('b2b'),
    },
    {
      key: 'whatsapp',
      title: 'WhatsApp Bills & Re-order',
      sub: 'Share a bill summary and a direct re-order link.',
      icon: 'chatbubble-ellipses-outline',
      bg: TOKENS.mintSoft,
      color: TOKENS.forest,
      onPress: () => setSubView('whatsapp'),
    },
  ];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backLink} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={16} color={TOKENS.forest} />
          <Text style={styles.backLinkText}>Back to Home</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Network workspace</Text>
        <Text style={styles.sub}>
          Connect accounts, sync sales into incoming purchases, and manage your trade network.
        </Text>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={TOKENS.forest} />
          <Text style={styles.loaderText}>Loading Network workspace...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={TOKENS.forest} />}
          showsVerticalScrollIndicator={false}
        >
          {/* Main Mint Network Container (Matches Screenshots) */}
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
              <Text style={styles.createIdText}>
                {networkId ? `@${networkId}` : 'Create ID'}
              </Text>
            </TouchableOpacity>

            <Text style={styles.networkDesc}>
              Connect accounts, turn sales into incoming purchases, and verify stock on arrival.
            </Text>

            <View style={styles.flowWrap}>
              <Text style={styles.flowText}>Sale bill  →  Auto-purchase  →  Physical verification</Text>
            </View>

            <TouchableOpacity style={styles.awaitingPill} onPress={() => setSubView('grn')}>
              <Text style={styles.awaitingText}>{awaitingVerification.length} awaiting verification</Text>
              <Ionicons name="chevron-forward" size={14} color={TOKENS.amberPillText} />
            </TouchableOpacity>

            {/* 6 Network Sub-Screen Cards */}
            <View style={styles.cardsStack}>
              {MENU_CARDS.map((card) => (
                <TouchableOpacity
                  key={card.key}
                  style={[styles.menuCard, card.highlight && styles.menuCardHighlight]}
                  activeOpacity={0.82}
                  onPress={card.onPress}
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
      )}

      {/* Create / Edit Network ID Modal */}
      <Modal visible={idModal} transparent animationType="slide" onRequestClose={() => setIdModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>{networkId ? 'Update MessBee Network ID' : 'Create MessBee Network ID'}</Text>
              <TouchableOpacity onPress={() => setIdModal(false)}>
                <Ionicons name="close" size={22} color={TOKENS.ink} />
              </TouchableOpacity>
            </View>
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
        </View>
      </Modal>

      {/* Sub-Views Modal (Partners, GRN, Team, B2B Orders, WhatsApp Bills) */}
      <Modal visible={!!subView} transparent animationType="slide" onRequestClose={() => setSubView(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>
                {subView === 'partners'
                  ? 'Client & Partner IDs'
                  : subView === 'grn'
                  ? 'Incoming Purchases / GRN'
                  : subView === 'team'
                  ? 'Team & Permissions'
                  : subView === 'b2b'
                  ? 'B2B Network Orders'
                  : 'WhatsApp Bills & Re-order'}
              </Text>
              <TouchableOpacity onPress={() => setSubView(null)}>
                <Ionicons name="close" size={22} color={TOKENS.ink} />
              </TouchableOpacity>
            </View>

            {subView === 'partners' && (
              <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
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
              </ScrollView>
            )}

            {subView === 'grn' && (
              <ScrollView style={{ maxHeight: 400 }} showsVerticalScrollIndicator={false}>
                {purchases.length === 0 ? (
                  <Text style={styles.emptyText}>No incoming purchase invoices found.</Text>
                ) : (
                  purchases.map((p, idx) => {
                    const pid = p._id || p.id || idx;
                    const verified = !!verifiedGrnIds[pid];
                    return (
                      <View key={pid} style={styles.listRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.listTitle}>{p.billNumber || p.invoiceNumber || `PUR-${idx + 1}`}</Text>
                          <Text style={styles.listSub}>
                            {p.supplierName || p.supplier?.companyName || 'Supplier'} · {formatINR(p.grandTotal ?? p.totalAmount ?? 0)}
                          </Text>
                        </View>
                        {verified ? (
                          <View style={styles.tagPill}>
                            <Text style={styles.tagText}>Verified</Text>
                          </View>
                        ) : (
                          <TouchableOpacity style={styles.verifyBtn} onPress={() => handleVerifyGrn(p)}>
                            <Text style={styles.verifyBtnText}>Verify GRN</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    );
                  })
                )}
              </ScrollView>
            )}

            {subView === 'team' && (
              <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
                {team.length === 0 ? (
                  <Text style={styles.emptyText}>No team members found in this workspace.</Text>
                ) : (
                  team.map((m, idx) => (
                    <View key={m._id || idx} style={styles.listRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.listTitle}>{m.name || 'Team Member'}</Text>
                        <Text style={styles.listSub}>{m.email || m.phone || '—'}</Text>
                      </View>
                      <View style={styles.tagPill}>
                        <Text style={styles.tagText}>{String(m.role || 'staff').toUpperCase()}</Text>
                      </View>
                    </View>
                  ))
                )}
              </ScrollView>
            )}

            {subView === 'b2b' && (
              <View>
                <Text style={styles.modalSub}>Order directly from a supplier or fulfill a buyer&apos;s invoice request.</Text>
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={() => {
                    setSubView(null);
                    navigation.navigate('CreatePurchaseBill');
                  }}
                >
                  <Text style={styles.primaryBtnText}>Order from Supplier (Purchase Bill)</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.outlineBtn, { marginTop: 10 }]}
                  onPress={() => {
                    setSubView(null);
                    navigation.navigate('CreateSalesInvoice');
                  }}
                >
                  <Text style={styles.outlineBtnText}>Fulfill Buyer Request (Sales Invoice)</Text>
                </TouchableOpacity>
              </View>
            )}

            {subView === 'whatsapp' && (
              <ScrollView style={{ maxHeight: 400 }} showsVerticalScrollIndicator={false}>
                {sales.length === 0 ? (
                  <Text style={styles.emptyText}>No sales invoices available to share yet.</Text>
                ) : (
                  sales.slice(0, 15).map((s, idx) => (
                    <View key={s._id || idx} style={styles.listRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.listTitle}>{s.invoiceNumber || `INV-${idx + 1}`}</Text>
                        <Text style={styles.listSub}>
                          {s.customerName || s.customer?.customerName || 'Customer'} · {formatINR(s.grandTotal ?? s.totalAmount ?? 0)}
                        </Text>
                      </View>
                      <TouchableOpacity style={styles.verifyBtn} onPress={() => handleShareWhatsappBill(s)}>
                        <Text style={styles.verifyBtnText}>Share</Text>
                      </TouchableOpacity>
                    </View>
                  ))
                )}
              </ScrollView>
            )}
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
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: TOKENS.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 28,
    maxHeight: '88%',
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
  emptyText: { fontSize: 13, color: TOKENS.muted, textAlign: 'center', paddingVertical: 20 },
});
