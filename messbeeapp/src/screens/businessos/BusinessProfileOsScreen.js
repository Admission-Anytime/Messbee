import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
  authService,
  reportsService,
  teamService,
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
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

export default function BusinessProfileOsScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState('profile'); // 'profile' | 'bank' | 'team'

  const [user, setUser] = useState(null);
  const [team, setTeam] = useState([]);
  const [stats, setStats] = useState(null);

  // Editable Business Profile fields
  const [businessName, setBusinessName] = useState('');
  const [gstin, setGstin] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');

  // Editable Bank / UPI fields
  const [upiId, setUpiId] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [errors, setErrors] = useState({});

  const loadProfile = useCallback(async () => {
    try {
      const [settings, storedUser, users, dash] = await Promise.all([
        tenantSettingsService.getSettings(),
        authService.getCurrentUser(),
        teamService.getUsers(),
        reportsService.getDashboardStats(),
      ]);

      setUser(storedUser || null);
      setTeam(Array.isArray(users) ? users : []);
      setStats(dash || null);

      setBusinessName(settings?.businessName || storedUser?.companyName || storedUser?.name || '');
      setGstin(settings?.gstin || settings?.gstNumber || '');
      setPhone(settings?.phone || storedUser?.phone || '');
      setEmail(settings?.email || storedUser?.email || '');
      setAddress(settings?.address || '');

      const bank = settings?.bankDetails || {};
      setUpiId(bank.upiId || settings?.upiId || '');
      setBankName(bank.bankName || '');
      setAccountNumber(bank.accountNumber || '');
      setIfscCode(bank.ifscCode || '');
    } catch (err) {
      console.warn('BusinessProfileOs load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadProfile();
  }, [loadProfile]);

  const handleSaveProfile = async () => {
    const { isValid, errors: formErrors } = validateForm({
      businessName: { value: businessName, required: true, minLength: 2, label: 'Business Name' },
      phone: { value: phone, phone: true, label: 'Phone Number' },
      email: { value: email, email: true, label: 'Email Address' },
    });
    setErrors(formErrors);
    if (!isValid) return;

    setSaving(true);
    try {
      await tenantSettingsService.updateSettings({
        businessName: businessName.trim(),
        gstin: gstin.trim().toUpperCase(),
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        bankDetails: {
          upiId: upiId.trim(),
          bankName: bankName.trim(),
          accountNumber: accountNumber.trim(),
          ifscCode: ifscCode.trim().toUpperCase(),
        },
      });
      Alert.alert('Saved', 'Business profile and billing details updated.');
    } catch (err) {
      Alert.alert('Update Failed', err?.response?.data?.message || err.message || 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  };

  const initials = String(businessName || user?.name || 'MB')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0].toUpperCase())
    .join('');

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerEyebrow}>BUSINESS OS PROFILE</Text>
          <Text style={styles.headerTitle} numberOfLines={1}>Identity, Bank & Team</Text>
        </View>
        <TouchableOpacity
          style={styles.netBtn}
          onPress={() => navigation.navigate('BusinessNetworkProfile')}
        >
          <Ionicons name="globe-outline" size={16} color={COLORS.brand} />
          <Text style={styles.netBtnText}>Network</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={COLORS.brand} />
          <Text style={styles.loaderText}>Loading business profile...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brand} />}
          showsVerticalScrollIndicator={false}
        >
          {/* Hero Card */}
          <View style={styles.heroCard}>
            <View style={styles.heroTop}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initials || 'MB'}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.heroName}>{businessName || 'My Business'}</Text>
                <Text style={styles.heroSub}>{email || phone || 'Verified MessBee Workspace'}</Text>
                {!!gstin && <Text style={styles.heroGstin}>GSTIN: {gstin}</Text>}
              </View>
            </View>
            <View style={styles.heroStats}>
              <View style={styles.heroStat}>
                <Text style={styles.heroStatVal}>{formatCurrency(stats?.monthlySales)}</Text>
                <Text style={styles.heroStatLbl}>Monthly Sales</Text>
              </View>
              <View style={styles.heroDivider} />
              <View style={styles.heroStat}>
                <Text style={styles.heroStatVal}>{team.length}</Text>
                <Text style={styles.heroStatLbl}>Team Members</Text>
              </View>
            </View>
          </View>

          {/* Quick Module Links */}
          <View style={styles.quickRow}>
            <TouchableOpacity style={styles.quickTile} onPress={() => navigation.navigate('BusinessLedger')}>
              <Ionicons name="wallet-outline" size={18} color={COLORS.brand} />
              <Text style={styles.quickText}>Ledger</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.quickTile} onPress={() => navigation.navigate('BusinessSalesPipeline')}>
              <Ionicons name="trending-up-outline" size={18} color={COLORS.brand} />
              <Text style={styles.quickText}>Sales</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.quickTile} onPress={() => navigation.navigate('BusinessPurchaseWorkflow')}>
              <Ionicons name="cart-outline" size={18} color={COLORS.brand} />
              <Text style={styles.quickText}>Purchases</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.quickRow}>
            <TouchableOpacity style={styles.quickTile} onPress={() => navigation.navigate('BusinessStockTransfers')}>
              <Ionicons name="swap-horizontal-outline" size={18} color={COLORS.brand} />
              <Text style={styles.quickText}>Transfers</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.quickTile} onPress={() => navigation.navigate('BusinessTaxCompliance')}>
              <Ionicons name="calculator-outline" size={18} color={COLORS.brand} />
              <Text style={styles.quickText}>GST & Tax</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.quickTile} onPress={() => navigation.navigate('BusinessSearch')}>
              <Ionicons name="search-outline" size={18} color={COLORS.brand} />
              <Text style={styles.quickText}>Search</Text>
            </TouchableOpacity>
          </View>

          {/* Tabs */}
          <View style={styles.segmentWrap}>
            {[
              { key: 'profile', label: 'Business Info' },
              { key: 'bank', label: 'Bank & UPI' },
              { key: 'team', label: `Team (${team.length})` },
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

          {activeTab === 'profile' && (
            <View style={styles.card}>
              <Text style={styles.inputLabel}>Business / Legal Name *</Text>
              <TextInput style={styles.input} value={businessName} onChangeText={setBusinessName} placeholder="Enter business name" />
              {!!errors.businessName && <Text style={styles.errText}>{errors.businessName}</Text>}

              <Text style={styles.inputLabel}>GSTIN</Text>
              <TextInput style={styles.input} value={gstin} onChangeText={setGstin} autoCapitalize="characters" placeholder="15-character GSTIN" />

              <Text style={styles.inputLabel}>Business Phone</Text>
              <TextInput style={styles.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="10-digit mobile" />
              {!!errors.phone && <Text style={styles.errText}>{errors.phone}</Text>}

              <Text style={styles.inputLabel}>Business Email</Text>
              <TextInput style={styles.input} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="billing@company.com" />
              {!!errors.email && <Text style={styles.errText}>{errors.email}</Text>}

              <Text style={styles.inputLabel}>Registered Address</Text>
              <TextInput style={styles.input} value={address} onChangeText={setAddress} placeholder="Full street address, city, state" />

              <TouchableOpacity
                style={[styles.saveBtn, saving && { opacity: 0.7 }]}
                onPress={handleSaveProfile}
                disabled={saving}
              >
                {saving ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.saveBtnText}>Save Business Profile</Text>}
              </TouchableOpacity>
            </View>
          )}

          {activeTab === 'bank' && (
            <View style={styles.card}>
              <Text style={styles.inputLabel}>UPI ID (for Invoices & QR)</Text>
              <TextInput style={styles.input} value={upiId} onChangeText={setUpiId} autoCapitalize="none" placeholder="business@upi" />

              <Text style={styles.inputLabel}>Bank Name</Text>
              <TextInput style={styles.input} value={bankName} onChangeText={setBankName} placeholder="e.g. HDFC Bank" />

              <Text style={styles.inputLabel}>Account Number</Text>
              <TextInput style={styles.input} value={accountNumber} onChangeText={setAccountNumber} keyboardType="numeric" placeholder="Account number" />

              <Text style={styles.inputLabel}>IFSC Code</Text>
              <TextInput style={styles.input} value={ifscCode} onChangeText={setIfscCode} autoCapitalize="characters" placeholder="e.g. HDFC0001234" />

              <TouchableOpacity
                style={[styles.saveBtn, saving && { opacity: 0.7 }]}
                onPress={handleSaveProfile}
                disabled={saving}
              >
                {saving ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.saveBtnText}>Save Bank & UPI Details</Text>}
              </TouchableOpacity>
            </View>
          )}

          {activeTab === 'team' && (
            <View style={styles.card}>
              {team.length === 0 ? (
                <Text style={styles.emptyText}>No team members found in this workspace.</Text>
              ) : (
                team.map((m, idx) => (
                  <View
                    key={m._id || idx}
                    style={[styles.teamRow, idx === team.length - 1 && { borderBottomWidth: 0 }]}
                  >
                    <View style={styles.teamAvatar}>
                      <Text style={styles.teamAvatarText}>
                        {String(m.name || m.email || 'U').slice(0, 2).toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.teamName}>{m.name || 'Team Member'}</Text>
                      <Text style={styles.teamMeta}>{m.email || m.phone || '—'}</Text>
                    </View>
                    <View style={styles.roleBadge}>
                      <Text style={styles.roleBadgeText}>{String(m.role || 'staff').toUpperCase()}</Text>
                    </View>
                  </View>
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
  headerTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  netBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.brandSoft,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
  },
  netBtnText: { fontSize: 12, fontWeight: '800', color: COLORS.brandDark },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: COLORS.textMuted },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, gap: 14 },
  heroCard: { backgroundColor: COLORS.brandDark, borderRadius: 20, padding: 18 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 17, fontWeight: '900', color: '#FFFFFF' },
  heroName: { fontSize: 18, fontWeight: '900', color: '#FFFFFF' },
  heroSub: { fontSize: 12.5, color: '#D1FAE5', marginTop: 2 },
  heroGstin: { fontSize: 11, fontWeight: '700', color: '#A7F3D0', marginTop: 3 },
  heroStats: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
  },
  heroStat: { flex: 1, alignItems: 'center' },
  heroDivider: { width: 1, height: 24, backgroundColor: 'rgba(255,255,255,0.16)' },
  heroStatVal: { fontSize: 16, fontWeight: '900', color: '#FFFFFF' },
  heroStatLbl: { fontSize: 11, color: '#A7F3D0', marginTop: 2 },
  quickRow: { flexDirection: 'row', gap: 10 },
  quickTile: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  quickText: { fontSize: 11.5, fontWeight: '700', color: COLORS.text, textAlign: 'center' },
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
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  inputLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, marginBottom: 5, marginTop: 8 },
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
  saveBtn: {
    backgroundColor: COLORS.brand,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 18,
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  emptyText: { fontSize: 13, color: COLORS.textMuted, textAlign: 'center', paddingVertical: 20 },
  teamRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 10,
  },
  teamAvatar: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  teamAvatarText: { fontSize: 13, fontWeight: '800', color: COLORS.brandDark },
  teamName: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  teamMeta: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
  roleBadge: { backgroundColor: COLORS.surfaceMuted, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  roleBadgeText: { fontSize: 10.5, fontWeight: '800', color: COLORS.textSecondary },
});
