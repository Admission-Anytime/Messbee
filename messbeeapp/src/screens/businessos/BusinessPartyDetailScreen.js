import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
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
  purchaseService,
  supplierService,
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
  blue: '#1D4ED8',
  blueSoft: '#DBEAFE',
  red: '#DC2626',
  redSoft: '#FEE2E2',
};

const formatCurrency = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0.00';
  return `₹${num.toLocaleString('en-IN', {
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

export default function BusinessPartyDetailScreen({ navigation, route }) {
  const { partyType = 'customer', partyId, partyData: initialParty } = route.params || {};
  const isCustomer = partyType === 'customer';

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [party, setParty] = useState(initialParty || null);
  const [bills, setBills] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [activeTab, setActiveTab] = useState('bills'); // 'bills' | 'ledger' | 'profile'

  // Edit party modal
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editGstin, setEditGstin] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editErrors, setEditErrors] = useState({});
  const [savingEdit, setSavingEdit] = useState(false);

  const resolvedId = party?._id || party?.id || partyId;

  const loadPartyData = useCallback(async () => {
    try {
      const [allTxns, partyBills] = await Promise.all([
        billingService.getTransactions(),
        isCustomer && resolvedId
          ? customerService.getCustomerSales(resolvedId)
          : purchaseService.getPurchases(1, 50),
      ]);

      const filteredBills = Array.isArray(partyBills)
        ? isCustomer
          ? partyBills
          : partyBills.filter((p) => {
              const sid = p.supplierId?._id || p.supplierId;
              return resolvedId ? sid === resolvedId : p.supplierName === party?.name;
            })
        : [];

      const filteredTxns = Array.isArray(allTxns)
        ? allTxns.filter((t) => {
            const desc = String(t.desc || t.description || '').toLowerCase();
            const pName = String(party?.name || party?.customerName || party?.companyName || '').toLowerCase();
            return (pName && desc.includes(pName)) || (resolvedId && t.referenceId === resolvedId);
          })
        : [];

      setBills(filteredBills);
      setTransactions(filteredTxns);
    } catch (err) {
      console.warn('BusinessPartyDetail load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isCustomer, party?.name, resolvedId]);

  useEffect(() => {
    loadPartyData();
  }, [loadPartyData]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadPartyData();
  }, [loadPartyData]);

  const metrics = useMemo(() => {
    let totalVolume = 0;
    let totalPaid = 0;
    bills.forEach((b) => {
      const amt = Number(b.grandTotal ?? b.totalAmount ?? b.amount ?? 0);
      totalVolume += amt;
      const paid = Number(
        b.paidAmount ?? (String(b.paymentStatus || '').toLowerCase() === 'paid' ? amt : 0)
      );
      totalPaid += paid;
    });
    return {
      billCount: bills.length,
      totalVolume,
      totalPaid,
      outstanding: Math.max(0, totalVolume - totalPaid),
    };
  }, [bills]);

  const handleCall = () => {
    if (!party?.phone) {
      Alert.alert('No Phone Number', 'Phone number is not saved for this party.');
      return;
    }
    Linking.openURL(`tel:${party.phone}`).catch(() => {});
  };

  const handleShareStatement = async () => {
    const lines = bills.slice(0, 15).map((b, idx) => {
      const num = b.invoiceNumber || b.billNumber || `#${idx + 1}`;
      const amt = formatCurrency(b.grandTotal ?? b.totalAmount ?? b.amount ?? 0);
      return `${num} (${formatDate(b.invoiceDate || b.purchaseDate || b.createdAt)}): ${amt}`;
    });
    const text = [
      `STATEMENT OF ACCOUNT — ${party?.name || 'Party'}`,
      `Role: ${isCustomer ? 'Customer' : 'Supplier'}`,
      `Total Bills: ${metrics.billCount}`,
      `Total Volume: ${formatCurrency(metrics.totalVolume)}`,
      `Outstanding Balance: ${formatCurrency(metrics.outstanding)}`,
      lines.length ? `\nRecent Documents:\n${lines.join('\n')}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await Share.share({ message: text });
    } catch (err) {
      console.warn('Share statement error:', err.message);
    }
  };

  const openEditModal = () => {
    setEditName(party?.name || party?.customerName || party?.companyName || '');
    setEditPhone(party?.phone || party?.mobile || '');
    setEditEmail(party?.email || '');
    setEditGstin(party?.gstin || party?.gstNumber || '');
    setEditAddress(party?.address || '');
    setEditErrors({});
    setEditModalVisible(true);
  };

  const handleSaveEdit = async () => {
    const { isValid, errors } = validateForm({
      editName: { value: editName, required: true, minLength: 2, label: 'Party Name' },
      editPhone: { value: editPhone, phone: true, label: 'Phone Number' },
      editEmail: { value: editEmail, email: true, label: 'Email Address' },
    });
    setEditErrors(errors);
    if (!isValid) return;

    if (!resolvedId) {
      Alert.alert('Cannot Update', 'Party ID is missing for this record.');
      return;
    }

    setSavingEdit(true);
    try {
      const displayName = editName.trim();
      const mobile = editPhone.trim();
      const gstNumber = editGstin.trim().toUpperCase();
      const payload = isCustomer
        ? {
            customerName: displayName,
            mobile,
            email: editEmail.trim(),
            gstNumber,
            address: editAddress.trim(),
          }
        : {
            companyName: displayName,
            contactPerson: displayName,
            mobile,
            email: editEmail.trim(),
            gstNumber,
            address: editAddress.trim(),
          };
      const updated = isCustomer
        ? await customerService.updateCustomer(resolvedId, payload)
        : await supplierService.updateSupplier(resolvedId, payload);
      setParty((prev) => ({
        ...(prev || {}),
        ...(updated || payload),
        name: updated?.customerName || updated?.companyName || updated?.name || displayName,
        phone: updated?.mobile || updated?.phone || mobile,
        gstin: updated?.gstNumber || updated?.gstin || gstNumber,
      }));
      setEditModalVisible(false);
      Alert.alert('Updated', `${displayName} details saved.`);
    } catch (err) {
      Alert.alert('Save Failed', err?.response?.data?.message || err.message || 'Could not update party.');
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerEyebrow}>{isCustomer ? 'CUSTOMER LEDGER' : 'SUPPLIER LEDGER'}</Text>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {party?.name || party?.companyName || 'Party Details'}
          </Text>
        </View>
        {!!resolvedId && (
          <TouchableOpacity style={styles.editBtn} onPress={openEditModal}>
            <Ionicons name="create-outline" size={18} color={COLORS.brand} />
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={COLORS.brand} />
          <Text style={styles.loaderText}>Loading ledger & history...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brand} />}
          showsVerticalScrollIndicator={false}
        >
          {/* Party Hero */}
          <View style={styles.heroCard}>
            <View style={styles.heroTop}>
              <View style={styles.heroAvatar}>
                <Text style={styles.heroAvatarText}>
                  {String(party?.name || 'P').slice(0, 2).toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.heroName}>{party?.name || party?.companyName || 'Party'}</Text>
                <Text style={styles.heroSub}>
                  {party?.phone || party?.email || 'No contact info'}
                </Text>
                {!!party?.gstin && <Text style={styles.heroGstin}>GSTIN: {party.gstin}</Text>}
              </View>
            </View>

            <View style={styles.kpiRow}>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiVal}>{metrics.billCount}</Text>
                <Text style={styles.kpiLbl}>{isCustomer ? 'Invoices' : 'Bills'}</Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiVal}>{formatCurrency(metrics.totalVolume)}</Text>
                <Text style={styles.kpiLbl}>Total Volume</Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={[styles.kpiVal, metrics.outstanding > 0 && { color: '#FDE68A' }]}>
                  {formatCurrency(metrics.outstanding)}
                </Text>
                <Text style={styles.kpiLbl}>Due</Text>
              </View>
            </View>
          </View>

          {/* Quick Actions */}
          <View style={styles.actionRow}>
            <TouchableOpacity style={styles.actionTile} onPress={handleCall}>
              <Ionicons name="call-outline" size={18} color={COLORS.brand} />
              <Text style={styles.actionText}>Call</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionTile} onPress={handleShareStatement}>
              <Ionicons name="share-outline" size={18} color={COLORS.blue} />
              <Text style={styles.actionText}>Statement</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionTile}
              onPress={() =>
                navigation.navigate(isCustomer ? 'CreateSalesInvoice' : 'CreatePurchaseBill')
              }
            >
              <Ionicons name="add-circle-outline" size={18} color={COLORS.amber} />
              <Text style={styles.actionText}>{isCustomer ? 'New Invoice' : 'New Bill'}</Text>
            </TouchableOpacity>
          </View>

          {/* Segmented Tabs */}
          <View style={styles.segmentWrap}>
            {[
              { key: 'bills', label: `Bills (${bills.length})` },
              { key: 'ledger', label: `Ledger (${transactions.length})` },
              { key: 'profile', label: 'Details' },
            ].map((t) => (
              <TouchableOpacity
                key={t.key}
                style={[styles.segmentBtn, activeTab === t.key && styles.segmentBtnActive]}
                onPress={() => setActiveTab(t.key)}
              >
                <Text style={[styles.segmentText, activeTab === t.key && styles.segmentTextActive]}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {activeTab === 'bills' && (
            <View style={styles.listCard}>
              {bills.length === 0 ? (
                <Text style={styles.emptyText}>
                  No {isCustomer ? 'sales invoices' : 'purchase bills'} recorded yet.
                </Text>
              ) : (
                bills.map((b, idx) => {
                  const id = b._id || b.id;
                  const num = b.invoiceNumber || b.billNumber || `#${idx + 1}`;
                  const amt = Number(b.grandTotal ?? b.totalAmount ?? b.amount ?? 0);
                  return (
                    <TouchableOpacity
                      key={id || idx}
                      style={[styles.billRow, idx === bills.length - 1 && { borderBottomWidth: 0 }]}
                      onPress={() =>
                        navigation.navigate('BusinessBillDetail', {
                          billType: isCustomer ? 'sale' : 'purchase',
                          billId: id,
                          billData: b,
                        })
                      }
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.billNum}>{num}</Text>
                        <Text style={styles.billMeta}>
                          {formatDate(b.invoiceDate || b.purchaseDate || b.createdAt)} •{' '}
                          {b.paymentStatus || b.status || 'Recorded'}
                        </Text>
                      </View>
                      <Text style={styles.billAmt}>{formatCurrency(amt)}</Text>
                      <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
                    </TouchableOpacity>
                  );
                })
              )}
            </View>
          )}

          {activeTab === 'ledger' && (
            <View style={styles.listCard}>
              {transactions.length === 0 ? (
                <Text style={styles.emptyText}>No matching payment ledger entries found.</Text>
              ) : (
                transactions.map((tx, idx) => (
                  <View
                    key={tx._id || idx}
                    style={[styles.billRow, idx === transactions.length - 1 && { borderBottomWidth: 0 }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.billNum}>{tx.desc || tx.description || 'Transaction'}</Text>
                      <Text style={styles.billMeta}>
                        {formatDate(tx.date || tx.createdAt)} • {tx.paymentMode || 'Payment'}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.billAmt,
                        { color: tx.type === 'credit' ? COLORS.brand : COLORS.red },
                      ]}
                    >
                      {tx.type === 'credit' ? '+' : '-'}
                      {formatCurrency(tx.amount)}
                    </Text>
                  </View>
                ))
              )}
            </View>
          )}

          {activeTab === 'profile' && (
            <View style={styles.listCard}>
              <View style={styles.detailRow}>
                <Text style={styles.detailLbl}>Name</Text>
                <Text style={styles.detailVal}>{party?.name || party?.customerName || party?.companyName || '—'}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailLbl}>Phone</Text>
                <Text style={styles.detailVal}>{party?.phone || party?.mobile || '—'}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailLbl}>Email</Text>
                <Text style={styles.detailVal}>{party?.email || '—'}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailLbl}>GSTIN</Text>
                <Text style={styles.detailVal}>{party?.gstin || party?.gstNumber || '—'}</Text>
              </View>
              <View style={[styles.detailRow, { borderBottomWidth: 0 }]}>
                <Text style={styles.detailLbl}>Address</Text>
                <Text style={[styles.detailVal, { maxWidth: '62%', textAlign: 'right' }]}>
                  {party?.address || '—'}
                </Text>
              </View>
            </View>
          )}

          <View style={{ height: 32 }} />
        </ScrollView>
      )}

      {/* Edit Party Modal */}
      <Modal visible={editModalVisible} transparent animationType="slide" onRequestClose={() => setEditModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit {isCustomer ? 'Customer' : 'Supplier'}</Text>
              <TouchableOpacity onPress={() => setEditModalVisible(false)}>
                <Ionicons name="close" size={22} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Name *</Text>
            <TextInput style={styles.input} value={editName} onChangeText={setEditName} placeholder="Full or business name" />
            {!!editErrors.editName && <Text style={styles.errText}>{editErrors.editName}</Text>}

            <Text style={styles.inputLabel}>Phone</Text>
            <TextInput style={styles.input} value={editPhone} onChangeText={setEditPhone} keyboardType="phone-pad" placeholder="10-digit phone" />
            {!!editErrors.editPhone && <Text style={styles.errText}>{editErrors.editPhone}</Text>}

            <Text style={styles.inputLabel}>Email</Text>
            <TextInput style={styles.input} value={editEmail} onChangeText={setEditEmail} keyboardType="email-address" autoCapitalize="none" placeholder="email@domain.com" />
            {!!editErrors.editEmail && <Text style={styles.errText}>{editErrors.editEmail}</Text>}

            <Text style={styles.inputLabel}>GSTIN</Text>
            <TextInput style={styles.input} value={editGstin} onChangeText={setEditGstin} autoCapitalize="characters" placeholder="Optional GSTIN" />

            <Text style={styles.inputLabel}>Address</Text>
            <TextInput style={styles.input} value={editAddress} onChangeText={setEditAddress} placeholder="City / street address" />

            <TouchableOpacity
              style={[styles.submitBtn, savingEdit && { opacity: 0.7 }]}
              onPress={handleSaveEdit}
              disabled={savingEdit}
            >
              {savingEdit ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.submitBtnText}>Save Changes</Text>}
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
  editBtn: {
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
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  heroAvatar: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroAvatarText: { fontSize: 16, fontWeight: '900', color: '#FFFFFF' },
  heroName: { fontSize: 18, fontWeight: '900', color: '#FFFFFF' },
  heroSub: { fontSize: 12.5, color: '#D1FAE5', marginTop: 2 },
  heroGstin: { fontSize: 11, fontWeight: '700', color: '#A7F3D0', marginTop: 3 },
  kpiRow: { flexDirection: 'row', gap: 8 },
  kpiBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
  },
  kpiVal: { fontSize: 14, fontWeight: '900', color: '#FFFFFF' },
  kpiLbl: { fontSize: 10.5, color: '#A7F3D0', marginTop: 2 },
  actionRow: { flexDirection: 'row', gap: 10 },
  actionTile: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  actionText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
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
  billRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 8,
  },
  billNum: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  billMeta: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
  billAmt: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  detailLbl: { fontSize: 13, color: COLORS.textSecondary, fontWeight: '600' },
  detailVal: { fontSize: 13.5, color: COLORS.text, fontWeight: '700' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 28,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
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
