import React, { useCallback, useEffect, useState } from 'react';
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
  authService,
  billingService,
  customerService,
  supplierService,
  tenantSettingsService,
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
};

const formatCurrency = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0.00';
  return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export default function BusinessNetworkProfileScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('feed'); // 'feed' | 'partners'

  const [businessName, setBusinessName] = useState('MessBee Business');
  const [networkId, setNetworkId] = useState('');
  const [tagline, setTagline] = useState('');
  const [city, setCity] = useState('');
  const [transactions, setTransactions] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [suppliers, setSuppliers] = useState([]);

  // Edit Network ID modal
  const [editModal, setEditModal] = useState(false);
  const [draftId, setDraftId] = useState('');
  const [draftTagline, setDraftTagline] = useState('');
  const [draftCity, setDraftCity] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [settings, user, txns, custs, sups] = await Promise.all([
        tenantSettingsService.getSettings(),
        authService.getCurrentUser(),
        billingService.getTransactions(),
        customerService.getCustomers('', 1, 30),
        supplierService.getSuppliers(''),
      ]);

      setBusinessName(settings?.businessName || user?.companyName || user?.name || 'MessBee Business');
      const net = settings?.businessNetwork || {};
      setNetworkId(net.networkId || net.handle || '');
      setTagline(net.tagline || '');
      setCity(net.city || '');
      setTransactions(Array.isArray(txns) ? txns : []);
      setCustomers(Array.isArray(custs) ? custs : []);
      setSuppliers(Array.isArray(sups) ? sups : []);
    } catch (err) {
      console.warn('BusinessNetworkProfile load error:', err.message);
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

  const storeUrl = networkId
    ? `https://messbee.com/store/${encodeURIComponent(networkId)}`
    : 'https://messbee.com/store';

  const handleShareNetworkCard = async () => {
    const msg = [
      `Connect with *${businessName}* on MessBee Network!`,
      networkId ? `Network ID: @${networkId}` : '',
      tagline ? tagline : '',
      city ? `Location: ${city}` : '',
      `Direct Catalog: ${storeUrl}`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await Share.share({ message: msg });
    } catch (err) {
      console.warn('Share network card error:', err.message);
    }
  };

  const openEdit = () => {
    setDraftId(networkId);
    setDraftTagline(tagline);
    setDraftCity(city);
    setErrors({});
    setEditModal(true);
  };

  const handleSaveNetwork = async () => {
    const { isValid, errors: formErrors } = validateForm({
      draftId: {
        value: draftId,
        required: true,
        minLength: 3,
        shortcut: true,
        label: 'Network ID',
      },
    });
    setErrors(formErrors);
    if (!isValid) return;

    setSaving(true);
    try {
      const cleanId = draftId.trim().replace(/^@/, '').toLowerCase();
      await tenantSettingsService.updateSettings({
        businessNetwork: {
          networkId: cleanId,
          tagline: draftTagline.trim(),
          city: draftCity.trim(),
        },
      });
      setNetworkId(cleanId);
      setTagline(draftTagline.trim());
      setCity(draftCity.trim());
      setEditModal(false);
      Alert.alert('Network Profile Updated', `Your MessBee ID is now @${cleanId}`);
    } catch (err) {
      Alert.alert('Update Failed', err?.response?.data?.message || err.message || 'Could not update network profile.');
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
          <Text style={styles.headerEyebrow}>MESSBEE NETWORK</Text>
          <Text style={styles.headerTitle} numberOfLines={1}>Network Profile & Trade Feed</Text>
        </View>
        <TouchableOpacity style={styles.editBtn} onPress={openEdit}>
          <Ionicons name="create-outline" size={18} color={COLORS.brand} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={COLORS.brand} />
          <Text style={styles.loaderText}>Loading network profile...</Text>
        </View>
      ) : editModal ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={{ backgroundColor: COLORS.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: COLORS.border }}>
            <Text style={styles.modalTitle}>MessBee Network ID</Text>
            <Text style={styles.inputLabel}>Network Handle *</Text>
            <TextInput
              style={styles.input}
              value={draftId}
              onChangeText={setDraftId}
              autoCapitalize="none"
              placeholder="e.g. aayush-traders"
            />
            {!!errors.draftId && <Text style={styles.errText}>{errors.draftId}</Text>}

            <Text style={styles.inputLabel}>Tagline</Text>
            <TextInput
              style={styles.input}
              value={draftTagline}
              onChangeText={setDraftTagline}
              placeholder="Wholesale & Retail Supply"
            />

            <Text style={styles.inputLabel}>City</Text>
            <TextInput
              style={styles.input}
              value={draftCity}
              onChangeText={setDraftCity}
              placeholder="e.g. Delhi"
            />

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <TouchableOpacity
                style={[styles.submitBtn, { flex: 1, marginTop: 0, backgroundColor: '#64748B' }]}
                onPress={() => setEditModal(false)}
              >
                <Text style={styles.submitBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.submitBtn, { flex: 1.5, marginTop: 0 }, saving && { opacity: 0.7 }]}
                onPress={handleSaveNetwork}
                disabled={saving}
              >
                {saving ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.submitBtnText}>Save Profile</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brand} />}
          showsVerticalScrollIndicator={false}
        >
          {/* Network Identity Card */}
          <View style={styles.heroCard}>
            <View style={styles.heroBadge}>
              <Ionicons name="swap-horizontal" size={14} color="#A7F3D0" />
              <Text style={styles.heroBadgeText}>VERIFIED BUSINESS NETWORK</Text>
            </View>
            <Text style={styles.heroName}>{businessName}</Text>
            <Text style={styles.heroHandle}>
              {networkId ? `@${networkId}` : 'No Network ID set yet — tap Edit'}
            </Text>
            {!!tagline && <Text style={styles.heroTag}>{tagline}</Text>}

            <View style={styles.heroActions}>
              <TouchableOpacity style={styles.heroShareBtn} onPress={handleShareNetworkCard}>
                <Ionicons name="share-social-outline" size={16} color={COLORS.brandDark} />
                <Text style={styles.heroShareText}>Share Network Card</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.heroEditBtn} onPress={openEdit}>
                <Text style={styles.heroEditText}>{networkId ? 'Edit ID' : '+ Create ID'}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Quick Trade Actions */}
          <View style={styles.actionRow}>
            <TouchableOpacity style={styles.actionTile} onPress={() => navigation.navigate('BusinessSalesPipeline')}>
              <Ionicons name="receipt-outline" size={18} color={COLORS.brand} />
              <Text style={styles.actionText}>Sales</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionTile} onPress={() => navigation.navigate('BusinessPurchaseWorkflow')}>
              <Ionicons name="document-text-outline" size={18} color={COLORS.brand} />
              <Text style={styles.actionText}>Purchases</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionTile} onPress={() => navigation.navigate('BusinessLedger')}>
              <Ionicons name="wallet-outline" size={18} color={COLORS.brand} />
              <Text style={styles.actionText}>Ledger</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionTile} onPress={() => navigation.navigate('BusinessProfileOs')}>
              <Ionicons name="person-circle-outline" size={18} color={COLORS.brand} />
              <Text style={styles.actionText}>Profile</Text>
            </TouchableOpacity>
          </View>

          {/* Tabs */}
          <View style={styles.segmentWrap}>
            <TouchableOpacity
              style={[styles.segmentBtn, activeTab === 'feed' && styles.segmentBtnActive]}
              onPress={() => setActiveTab('feed')}
            >
              <Text style={[styles.segmentText, activeTab === 'feed' && styles.segmentTextActive]}>
                Trade Ledger ({transactions.length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.segmentBtn, activeTab === 'partners' && styles.segmentBtnActive]}
              onPress={() => setActiveTab('partners')}
            >
              <Text style={[styles.segmentText, activeTab === 'partners' && styles.segmentTextActive]}>
                Partners ({customers.length + suppliers.length})
              </Text>
            </TouchableOpacity>
          </View>

          {activeTab === 'feed' ? (
            <View style={styles.card}>
              {transactions.length === 0 ? (
                <Text style={styles.emptyText}>No network payment transactions recorded yet.</Text>
              ) : (
                transactions.slice(0, 25).map((tx, idx) => (
                  <View
                    key={tx._id || idx}
                    style={[styles.txRow, idx === Math.min(transactions.length, 25) - 1 && { borderBottomWidth: 0 }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.txTitle}>{tx.description || 'Trade Transaction'}</Text>
                      <Text style={styles.txMeta}>
                        {tx.paymentMode || 'Payment'} • {tx.referenceNumber || 'Recorded'}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.txAmt,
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
          ) : (
            <View style={styles.card}>
              {customers.length === 0 && suppliers.length === 0 ? (
                <Text style={styles.emptyText}>No customers or suppliers added yet.</Text>
              ) : (
                [
                  ...suppliers.map((s) => ({
                    id: `sup-${s._id}`,
                    name: s.companyName || s.name || 'Supplier',
                    sub: s.mobile || s.gstNumber || 'Supplier',
                    role: 'Supplier',
                    route: 'SuppliersPurchases',
                  })),
                  ...customers.map((c) => ({
                    id: `cust-${c._id}`,
                    name: c.customerName || c.name || 'Customer',
                    sub: c.mobile || c.city || 'Customer',
                    role: 'Customer',
                    route: 'CategoriesCustomers',
                  })),
                ]
                  .slice(0, 30)
                  .map((p, idx, arr) => (
                    <TouchableOpacity
                      key={p.id}
                      style={[styles.txRow, idx === arr.length - 1 && { borderBottomWidth: 0 }]}
                      onPress={() => navigation.navigate(p.route)}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.txTitle}>{p.name}</Text>
                        <Text style={styles.txMeta}>{p.sub}</Text>
                      </View>
                      <View style={styles.rolePill}>
                        <Text style={styles.rolePillText}>{p.role}</Text>
                      </View>
                    </TouchableOpacity>
                  ))
              )}
            </View>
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
  headerTitle: { fontSize: 16.5, fontWeight: '800', color: COLORS.text },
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
  heroBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  heroBadgeText: { fontSize: 10, fontWeight: '800', color: '#A7F3D0', letterSpacing: 0.7 },
  heroName: { fontSize: 20, fontWeight: '900', color: '#FFFFFF' },
  heroHandle: { fontSize: 14, fontWeight: '700', color: '#D1FAE5', marginTop: 3 },
  heroTag: { fontSize: 12.5, color: '#A7F3D0', marginTop: 4 },
  heroActions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  heroShareBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#E5F3EC',
    borderRadius: 12,
    paddingVertical: 11,
  },
  heroShareText: { fontSize: 13, fontWeight: '800', color: COLORS.brandDark },
  heroEditBtn: {
    backgroundColor: '#F59E0B',
    borderRadius: 12,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  heroEditText: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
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
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyText: { fontSize: 13, color: COLORS.textMuted, textAlign: 'center', paddingVertical: 20 },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 10,
  },
  txTitle: { fontSize: 13.5, fontWeight: '700', color: COLORS.text },
  txMeta: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
  txAmt: { fontSize: 14, fontWeight: '800' },
  rolePill: { backgroundColor: COLORS.brandSoft, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  rolePillText: { fontSize: 11, fontWeight: '800', color: COLORS.brandDark },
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
