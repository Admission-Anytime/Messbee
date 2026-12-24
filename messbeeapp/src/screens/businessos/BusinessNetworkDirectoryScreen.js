import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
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
  categoryService,
  customerService,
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
  red: '#DC2626',
};

export default function BusinessNetworkDirectoryScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('categories'); // 'categories' | 'add_party'
  const [categories, setCategories] = useState([]);

  // Category modal
  const [catModalVisible, setCatModalVisible] = useState(false);
  const [editingCat, setEditingCat] = useState(null);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catErrors, setCatErrors] = useState({});
  const [savingCat, setSavingCat] = useState(false);

  // Add Customer / Supplier form
  const [partyRole, setPartyRole] = useState('customer'); // 'customer' | 'supplier'
  const [partyName, setPartyName] = useState('');
  const [partyPhone, setPartyPhone] = useState('');
  const [partyEmail, setPartyEmail] = useState('');
  const [partyGstin, setPartyGstin] = useState('');
  const [partyAddress, setPartyAddress] = useState('');
  const [partyErrors, setPartyErrors] = useState({});
  const [savingParty, setSavingParty] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const cats = await categoryService.getCategories();
      setCategories(Array.isArray(cats) ? cats : []);
    } catch (err) {
      console.warn('BusinessNetworkDirectory load error:', err.message);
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

  const openCatModal = (cat = null) => {
    setEditingCat(cat);
    setCatName(cat?.name || '');
    setCatDesc(cat?.description || '');
    setCatErrors({});
    setCatModalVisible(true);
  };

  const handleSaveCategory = async () => {
    const { isValid, errors } = validateForm({
      catName: { value: catName, required: true, minLength: 2, label: 'Category Name' },
    });
    setCatErrors(errors);
    if (!isValid) return;

    setSavingCat(true);
    try {
      const payload = { name: catName.trim(), description: catDesc.trim() };
      if (editingCat) {
        await categoryService.updateCategory(editingCat._id || editingCat.id, payload);
      } else {
        await categoryService.createCategory(payload);
      }
      setCatModalVisible(false);
      loadData();
    } catch (err) {
      Alert.alert('Save Failed', err?.response?.data?.message || err.message || 'Unable to save category.');
    } finally {
      setSavingCat(false);
    }
  };

  const handleDeleteCategory = (cat) => {
    Alert.alert('Delete Category', `Remove "${cat.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await categoryService.deleteCategory(cat._id || cat.id);
            loadData();
          } catch (err) {
            Alert.alert('Delete Failed', err?.response?.data?.message || err.message);
          }
        },
      },
    ]);
  };

  const handleCreateParty = async () => {
    const { isValid, errors } = validateForm({
      partyName: { value: partyName, required: true, minLength: 2, label: 'Party Name' },
      partyPhone: { value: partyPhone, required: true, phone: true, label: 'Phone Number' },
      partyEmail: { value: partyEmail, email: true, label: 'Email Address' },
    });
    setPartyErrors(errors);
    if (!isValid) return;

    setSavingParty(true);
    try {
      const displayName = partyName.trim();
      const mobile = partyPhone.trim();
      const gstNumber = partyGstin.trim().toUpperCase();
      const payload =
        partyRole === 'customer'
          ? {
              customerName: displayName,
              mobile,
              email: partyEmail.trim(),
              gstNumber,
              address: partyAddress.trim(),
            }
          : {
              companyName: displayName,
              contactPerson: displayName,
              mobile,
              email: partyEmail.trim(),
              gstNumber,
              address: partyAddress.trim(),
            };
      const created =
        partyRole === 'customer'
          ? await customerService.createCustomer(payload)
          : await supplierService.createSupplier(payload);
      const normalizedParty = {
        ...(created || payload),
        name: created?.customerName || created?.companyName || created?.name || displayName,
        phone: created?.mobile || created?.phone || mobile,
        gstin: created?.gstNumber || created?.gstin || gstNumber,
      };

      Alert.alert(
        'Saved',
        `${partyRole === 'customer' ? 'Customer' : 'Supplier'} "${displayName}" added.`,
        [
          {
            text: 'View Ledger',
            onPress: () =>
              navigation.navigate('BusinessPartyDetail', {
                partyType: partyRole,
                partyId: created?._id || created?.id,
                partyData: normalizedParty,
              }),
          },
          { text: 'OK' },
        ]
      );
      setPartyName('');
      setPartyPhone('');
      setPartyEmail('');
      setPartyGstin('');
      setPartyAddress('');
    } catch (err) {
      Alert.alert('Save Failed', err?.response?.data?.message || err.message || 'Could not save party.');
    } finally {
      setSavingParty(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerEyebrow}>NETWORK MASTERS</Text>
          <Text style={styles.headerTitle}>Categories & Quick Onboarding</Text>
        </View>
        {activeTab === 'categories' && (
          <TouchableOpacity style={styles.addBtn} onPress={() => openCatModal(null)}>
            <Ionicons name="add" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={COLORS.brand} />
          <Text style={styles.loaderText}>Loading directory masters...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brand} />}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.segmentWrap}>
            <TouchableOpacity
              style={[styles.segmentBtn, activeTab === 'categories' && styles.segmentBtnActive]}
              onPress={() => setActiveTab('categories')}
            >
              <Text style={[styles.segmentText, activeTab === 'categories' && styles.segmentTextActive]}>
                Categories ({categories.length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.segmentBtn, activeTab === 'add_party' && styles.segmentBtnActive]}
              onPress={() => setActiveTab('add_party')}
            >
              <Text style={[styles.segmentText, activeTab === 'add_party' && styles.segmentTextActive]}>
                Add Customer / Supplier
              </Text>
            </TouchableOpacity>
          </View>

          {activeTab === 'categories' ? (
            categories.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="folder-open-outline" size={34} color={COLORS.textMuted} />
                <Text style={styles.emptyTitle}>No Product Categories</Text>
                <Text style={styles.emptySub}>Tap + above to create your first inventory category.</Text>
              </View>
            ) : (
              categories.map((cat) => (
                <View key={cat._id || cat.id} style={styles.catCard}>
                  <View style={styles.catIcon}>
                    <Ionicons name="pricetags-outline" size={18} color={COLORS.brand} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.catName}>{cat.name}</Text>
                    {!!cat.description && <Text style={styles.catDesc}>{cat.description}</Text>}
                  </View>
                  <TouchableOpacity style={styles.iconBtn} onPress={() => openCatModal(cat)}>
                    <Ionicons name="create-outline" size={16} color={COLORS.brand} />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.iconBtn} onPress={() => handleDeleteCategory(cat)}>
                    <Ionicons name="trash-outline" size={16} color={COLORS.red} />
                  </TouchableOpacity>
                </View>
              ))
            )
          ) : (
            <View style={styles.formCard}>
              <Text style={styles.formTitle}>Onboard Trade Partner</Text>
              <View style={styles.roleRow}>
                {['customer', 'supplier'].map((r) => (
                  <TouchableOpacity
                    key={r}
                    style={[styles.roleChip, partyRole === r && styles.roleChipActive]}
                    onPress={() => setPartyRole(r)}
                  >
                    <Text style={[styles.roleText, partyRole === r && styles.roleTextActive]}>
                      {r === 'customer' ? 'Customer' : 'Supplier / Vendor'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Business / Contact Name *</Text>
              <TextInput style={styles.input} value={partyName} onChangeText={setPartyName} placeholder="e.g. Sharma Traders" />
              {!!partyErrors.partyName && <Text style={styles.errText}>{partyErrors.partyName}</Text>}

              <Text style={styles.inputLabel}>Phone Number *</Text>
              <TextInput style={styles.input} value={partyPhone} onChangeText={setPartyPhone} keyboardType="phone-pad" placeholder="10-digit mobile" />
              {!!partyErrors.partyPhone && <Text style={styles.errText}>{partyErrors.partyPhone}</Text>}

              <Text style={styles.inputLabel}>Email</Text>
              <TextInput style={styles.input} value={partyEmail} onChangeText={setPartyEmail} keyboardType="email-address" autoCapitalize="none" placeholder="billing@company.com" />
              {!!partyErrors.partyEmail && <Text style={styles.errText}>{partyErrors.partyEmail}</Text>}

              <Text style={styles.inputLabel}>GSTIN</Text>
              <TextInput style={styles.input} value={partyGstin} onChangeText={setPartyGstin} autoCapitalize="characters" placeholder="Optional 15-char GSTIN" />

              <Text style={styles.inputLabel}>Address</Text>
              <TextInput style={styles.input} value={partyAddress} onChangeText={setPartyAddress} placeholder="City, State" />

              <TouchableOpacity
                style={[styles.submitBtn, savingParty && { opacity: 0.7 }]}
                onPress={handleCreateParty}
                disabled={savingParty}
              >
                {savingParty ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.submitBtnText}>
                    Create {partyRole === 'customer' ? 'Customer' : 'Supplier'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          )}

          <View style={{ height: 32 }} />
        </ScrollView>
      )}

      {/* Category Modal */}
      <Modal visible={catModalVisible} transparent animationType="slide" onRequestClose={() => setCatModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{editingCat ? 'Edit Category' : 'New Category'}</Text>
              <TouchableOpacity onPress={() => setCatModalVisible(false)}>
                <Ionicons name="close" size={22} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Category Name *</Text>
            <TextInput style={styles.input} value={catName} onChangeText={setCatName} placeholder="e.g. Electronics" />
            {!!catErrors.catName && <Text style={styles.errText}>{catErrors.catName}</Text>}

            <Text style={styles.inputLabel}>Description</Text>
            <TextInput style={styles.input} value={catDesc} onChangeText={setCatDesc} placeholder="Optional category note" />

            <TouchableOpacity
              style={[styles.submitBtn, savingCat && { opacity: 0.7 }]}
              onPress={handleSaveCategory}
              disabled={savingCat}
            >
              {savingCat ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.submitBtnText}>Save Category</Text>}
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
  headerTitle: { fontSize: 16.5, fontWeight: '800', color: COLORS.text },
  addBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: COLORS.textMuted },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, gap: 14 },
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
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  emptySub: { fontSize: 12.5, color: COLORS.textMuted, textAlign: 'center' },
  catCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  catIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catName: { fontSize: 14.5, fontWeight: '700', color: COLORS.text },
  catDesc: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  formTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginBottom: 10 },
  roleRow: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  roleChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
  },
  roleChipActive: { backgroundColor: COLORS.brandSoft, borderColor: COLORS.brand },
  roleText: { fontSize: 12.5, fontWeight: '700', color: COLORS.textSecondary },
  roleTextActive: { color: COLORS.brandDark },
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
});
