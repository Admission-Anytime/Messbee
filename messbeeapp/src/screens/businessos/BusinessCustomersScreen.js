import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { businessOsService, customerService, salesService } from '../../services/api';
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
  amberSoft: '#FEF3C7',
  amber: '#B45309',
  red: '#DC2626',
};

const formatINR = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

export default function BusinessCustomersScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [customers, setCustomers] = useState([]);
  const [sales, setSales] = useState([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all'); // 'all' | 'followup' | 'due'
  const [completedIds, setCompletedIds] = useState({});

  // Full-screen Add Customer form (Zero Modal!)
  const [addMode, setAddMode] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [gstinInput, setGstinInput] = useState('');
  const [addressInput, setAddressInput] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const loadCustomers = useCallback(async () => {
    try {
      const [list, sls] = await Promise.all([
        customerService.getCustomers('', 1, 80),
        salesService.getSales('', 1, 80),
      ]);
      const arr = Array.isArray(list) ? list : [];
      setCustomers(arr);
      setSales(Array.isArray(sls) ? sls : []);
      const doneMap = {};
      arr.forEach((c) => {
        if (c.followUpCompletedAt) doneMap[c._id || c.id] = true;
      });
      setCompletedIds(doneMap);
    } catch (err) {
      console.warn('BusinessCustomers load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadCustomers();
    }, [loadCustomers])
  );

  const dueByCustomerId = useMemo(() => {
    const map = {};
    sales.forEach((s) => {
      const cid = String(s.customer?._id || s.customer || '');
      if (!cid) return;
      const grand = Number(s.grandTotal ?? s.totalAmount ?? 0);
      const paid = Number(
        s.paidAmount ?? (String(s.paymentStatus || '').toLowerCase() === 'paid' ? grand : 0)
      );
      const due = Math.max(0, grand - paid);
      if (!map[cid]) map[cid] = { due: 0, orders: 0 };
      map[cid].due += due;
      map[cid].orders += 1;
    });
    return map;
  }, [sales]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      const id = c._id || c.id;
      const stats = dueByCustomerId[String(id)] || { due: 0, orders: 0 };
      if (filter === 'followup' && completedIds[id]) return false;
      if (filter === 'due' && stats.due <= 0) return false;
      if (!q) return true;
      return (
        String(c.customerName || c.name || '').toLowerCase().includes(q) ||
        String(c.mobile || c.phone || '').toLowerCase().includes(q) ||
        String(c.gstNumber || '').toLowerCase().includes(q)
      );
    });
  }, [completedIds, customers, dueByCustomerId, filter, search]);

  const toggleFollowUp = async (id) => {
    const prevVal = Boolean(completedIds[id]);
    setCompletedIds((prev) => ({ ...prev, [id]: !prevVal }));
    try {
      await businessOsService.toggleFollowUp(id);
    } catch (err) {
      setCompletedIds((prev) => ({ ...prev, [id]: prevVal }));
      Alert.alert('Sync Failed', err?.response?.data?.message || err.message);
    }
  };

  const handleSaveCustomer = async () => {
    const { isValid, errors: fErr } = validateForm({
      nameInput: { value: nameInput, required: true, minLength: 2, label: 'Customer Name' },
      phoneInput: { value: phoneInput, required: true, phone: true, label: 'Mobile Number' },
    });
    setErrors(fErr);
    if (!isValid || saving) return;

    setSaving(true);
    try {
      await customerService.createCustomer({
        customerName: nameInput.trim(),
        mobile: phoneInput.trim(),
        gstNumber: gstinInput.trim().toUpperCase(),
        address: addressInput.trim(),
      });
      setAddMode(false);
      setNameInput('');
      setPhoneInput('');
      setGstinInput('');
      setAddressInput('');
      loadCustomers();
    } catch (err) {
      Alert.alert('Save Failed', err?.response?.data?.message || err.message || 'Could not add customer.');
    } finally {
      setSaving(false);
    }
  };

  if (addMode) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backLink} onPress={() => setAddMode(false)}>
            <Ionicons name="arrow-back" size={16} color={TOKENS.forest} />
            <Text style={styles.backLinkText}>Back to Customers</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Add New Customer</Text>
        </View>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.formCard}>
            <Text style={styles.inputLbl}>Customer / Business Name *</Text>
            <TextInput style={styles.input} value={nameInput} onChangeText={setNameInput} placeholder="e.g. Gupta Traders" />
            {!!errors.nameInput && <Text style={styles.errText}>{errors.nameInput}</Text>}

            <Text style={styles.inputLbl}>WhatsApp / Mobile *</Text>
            <TextInput style={styles.input} value={phoneInput} onChangeText={setPhoneInput} keyboardType="phone-pad" placeholder="10-digit mobile" />
            {!!errors.phoneInput && <Text style={styles.errText}>{errors.phoneInput}</Text>}

            <Text style={styles.inputLbl}>GSTIN (Optional)</Text>
            <TextInput style={styles.input} value={gstinInput} onChangeText={setGstinInput} autoCapitalize="characters" placeholder="29ABCDE1234F1Z5" />

            <Text style={styles.inputLbl}>City / Address</Text>
            <TextInput style={styles.input} value={addressInput} onChangeText={setAddressInput} placeholder="Market / Area / City" />

            <TouchableOpacity style={styles.submitBtn} onPress={handleSaveCustomer} disabled={saving}>
              {saving ? (
                <ActivityIndicator size="small" color={TOKENS.white} />
              ) : (
                <Text style={styles.submitBtnTxt}>Save Customer</Text>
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
            <Text style={styles.title}>Customers &amp; CRM</Text>
            <Text style={styles.sub}>{customers.length} active accounts</Text>
          </View>
          <TouchableOpacity style={styles.addBtn} onPress={() => setAddMode(true)}>
            <Ionicons name="add" size={16} color={TOKENS.white} />
            <Text style={styles.addBtnTxt}>Add Party</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={16} color={TOKENS.muted} />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Search customer name, mobile, GSTIN..."
            placeholderTextColor={TOKENS.muted}
          />
        </View>

        <View style={styles.filterRow}>
          {[
            { key: 'all', label: `All (${customers.length})` },
            { key: 'followup', label: 'Pending Follow-up' },
            { key: 'due', label: 'Has Due Balance' },
          ].map((f) => (
            <TouchableOpacity
              key={f.key}
              style={[styles.pill, filter === f.key && styles.pillActive]}
              onPress={() => setFilter(f.key)}
            >
              <Text style={[styles.pillTxt, filter === f.key && styles.pillTxtActive]}>{f.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={TOKENS.forest} />
          <Text style={styles.loaderText}>Loading customers...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadCustomers(); }} tintColor={TOKENS.forest} />}
          showsVerticalScrollIndicator={false}
        >
          {filteredCustomers.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="people-outline" size={38} color={TOKENS.muted} />
              <Text style={styles.emptyTitle}>No customers match</Text>
              <Text style={styles.emptySub}>Add a customer or change your filter.</Text>
            </View>
          ) : (
            filteredCustomers.map((c) => {
              const id = c._id || c.id;
              const name = c.customerName || c.name || 'Customer';
              const phone = String(c.mobile || c.phone || '').trim();
              const hasPhone = phone && phone !== '0000000000';
              const stats = dueByCustomerId[String(id)] || { due: 0, orders: 0 };
              const done = Boolean(completedIds[id]);
              const initials = name
                .split(' ')
                .filter(Boolean)
                .slice(0, 2)
                .map((x) => x[0].toUpperCase())
                .join('');
              return (
                <TouchableOpacity
                  key={id}
                  style={styles.custCard}
                  activeOpacity={0.85}
                  onPress={() =>
                    navigation.navigate('BusinessPartyDetail', {
                      partyType: 'customer',
                      partyId: id,
                      partyData: { ...c, name, phone },
                    })
                  }
                >
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{initials || 'CU'}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.custName} numberOfLines={1}>{name}</Text>
                    <Text style={styles.custSub}>
                      {hasPhone ? phone : 'No mobile'} · {stats.orders} bill(s)
                    </Text>
                    {stats.due > 0 && (
                      <View style={styles.duePill}>
                        <Text style={styles.duePillTxt}>Due: {formatINR(stats.due)}</Text>
                      </View>
                    )}
                  </View>
                  <View style={styles.rowActions}>
                    <TouchableOpacity style={styles.miniBtn} onPress={() => toggleFollowUp(id)}>
                      <Ionicons
                        name={done ? 'checkmark-done' : 'checkbox-outline'}
                        size={16}
                        color={done ? TOKENS.forest : TOKENS.muted}
                      />
                    </TouchableOpacity>
                    {hasPhone && (
                      <TouchableOpacity
                        style={styles.miniBtn}
                        onPress={() => Linking.openURL(`tel:${phone}`).catch(() => {})}
                      >
                        <Ionicons name="call-outline" size={16} color={TOKENS.forest} />
                      </TouchableOpacity>
                    )}
                  </View>
                </TouchableOpacity>
              );
            })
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
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 21, fontWeight: '900', color: TOKENS.ink },
  sub: { fontSize: 12, color: TOKENS.muted, marginTop: 2 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: TOKENS.forest,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
  },
  addBtnTxt: { fontSize: 12, fontWeight: '800', color: TOKENS.white },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 11,
    paddingHorizontal: 11,
    height: 39,
    marginTop: 10,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13, color: TOKENS.ink, padding: 0 },
  filterRow: { flexDirection: 'row', gap: 7, marginTop: 10 },
  pill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
  },
  pillActive: { backgroundColor: TOKENS.forest, borderColor: TOKENS.forest },
  pillTxt: { fontSize: 11.5, fontWeight: '700', color: TOKENS.ink },
  pillTxtActive: { color: TOKENS.white },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: TOKENS.muted },
  scroll: { flex: 1 },
  content: { padding: 14, gap: 10 },
  formCard: {
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: TOKENS.line,
    gap: 6,
  },
  inputLbl: { fontSize: 12, fontWeight: '700', color: TOKENS.ink, marginTop: 6 },
  input: {
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: TOKENS.ink,
  },
  errText: { fontSize: 11.5, color: TOKENS.red },
  submitBtn: {
    backgroundColor: TOKENS.forest,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 12,
  },
  submitBtnTxt: { fontSize: 14, fontWeight: '800', color: TOKENS.white },
  emptyBox: {
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: TOKENS.line,
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: TOKENS.ink },
  emptySub: { fontSize: 12.5, color: TOKENS.muted, textAlign: 'center' },
  custCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: TOKENS.line,
    gap: 12,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: TOKENS.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 14, fontWeight: '900', color: TOKENS.forest },
  custName: { fontSize: 14.5, fontWeight: '800', color: TOKENS.ink },
  custSub: { fontSize: 12, color: TOKENS.muted, marginTop: 2 },
  duePill: {
    alignSelf: 'flex-start',
    backgroundColor: TOKENS.amberSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 4,
  },
  duePillTxt: { fontSize: 10.5, fontWeight: '800', color: TOKENS.amber },
  rowActions: { flexDirection: 'row', gap: 6 },
  miniBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: TOKENS.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
