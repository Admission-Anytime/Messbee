import React, { useCallback, useState } from 'react';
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
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { warehouseService } from '../../services/api';
import { validateForm } from '../../utils/validation';

const TOKENS = {
  forest: '#0F3D2E',
  brand: '#135D3E',
  ink: '#0F172A',
  secondary: '#475569',
  muted: '#64748B',
  surface: '#F4F7F5',
  line: '#DCE6E0',
  white: '#FFFFFF',
  mintSoft: '#E6F4ED',
  red: '#DC2626',
};

export default function BusinessBranchesScreen({ navigation, route }) {
  const activeBranchId = route?.params?.activeBranchId || null;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [warehouses, setWarehouses] = useState([]);
  const [createMode, setCreateMode] = useState(false);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [type, setType] = useState('branch');
  const [address, setAddress] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const loadBranches = useCallback(async () => {
    try {
      const list = await warehouseService.getWarehouses();
      setWarehouses(Array.isArray(list) ? list : []);
    } catch (err) {
      Alert.alert('Load Error', err?.message || 'Could not load branches.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadBranches();
    }, [loadBranches])
  );

  const selectBranchAndReturn = (branchId) => {
    navigation.navigate({
      name: 'BusinessOsShell',
      params: { selectedBranchId: branchId || 'all' },
      merge: true,
    });
  };

  const handleCreateBranch = async () => {
    const { isValid, errors: fErr } = validateForm({
      name: { value: name, required: true, minLength: 2, label: 'Branch Name' },
      code: { value: code, required: true, minLength: 2, label: 'Branch Code' },
    });
    setErrors(fErr);
    if (!isValid || saving) return;

    setSaving(true);
    try {
      await warehouseService.createWarehouse({
        name: name.trim(),
        code: code.trim().toUpperCase(),
        type,
        address: address.trim(),
      });
      Alert.alert('Branch Created', `${name.trim()} added to Business OS.`);
      setCreateMode(false);
      setName('');
      setCode('');
      setAddress('');
      loadBranches();
    } catch (err) {
      Alert.alert('Failed', err?.response?.data?.message || err.message || 'Could not create branch.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => (createMode ? setCreateMode(false) : navigation.goBack())}
        >
          <Ionicons name="arrow-back" size={20} color={TOKENS.ink} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>BRANCH &amp; GODOWN CONTROL</Text>
          <Text style={styles.title}>{createMode ? 'New Branch / Unit' : 'Switch Branch'}</Text>
        </View>
        {!createMode && (
          <TouchableOpacity style={styles.addBtn} onPress={() => setCreateMode(true)}>
            <Ionicons name="add" size={16} color={TOKENS.white} />
            <Text style={styles.addBtnTxt}>New Branch</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={TOKENS.forest} />
          <Text style={styles.loaderText}>Loading locations...</Text>
        </View>
      ) : createMode ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Text style={styles.inputLbl}>Branch / Warehouse Name *</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="e.g. Rohini Distribution Hub"
              placeholderTextColor={TOKENS.muted}
            />
            {!!errors.name && <Text style={styles.errText}>{errors.name}</Text>}

            <Text style={styles.inputLbl}>Code *</Text>
            <TextInput
              style={styles.input}
              value={code}
              onChangeText={setCode}
              autoCapitalize="characters"
              placeholder="e.g. ROH01"
              placeholderTextColor={TOKENS.muted}
            />
            {!!errors.code && <Text style={styles.errText}>{errors.code}</Text>}

            <Text style={styles.inputLbl}>Unit Type</Text>
            <View style={styles.chipRow}>
              {['main', 'branch', 'godown', 'store'].map((tp) => (
                <TouchableOpacity
                  key={tp}
                  style={[styles.chip, type === tp && styles.chipActive]}
                  onPress={() => setType(tp)}
                >
                  <Text style={[styles.chipTxt, type === tp && styles.chipTxtActive]}>
                    {tp.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.inputLbl}>Address</Text>
            <TextInput
              style={styles.input}
              value={address}
              onChangeText={setAddress}
              placeholder="Area, city, pincode"
              placeholderTextColor={TOKENS.muted}
            />

            <TouchableOpacity
              style={[styles.submitBtn, saving && { opacity: 0.7 }]}
              onPress={handleCreateBranch}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator size="small" color={TOKENS.white} />
              ) : (
                <Text style={styles.submitBtnTxt}>Save Branch</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadBranches(); }} />
          }
        >
          <TouchableOpacity
            style={[styles.branchCard, !activeBranchId && styles.branchCardActive]}
            onPress={() => selectBranchAndReturn('all')}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.branchTitle}>All Branches ({warehouses.length})</Text>
              <Text style={styles.branchSub}>Consolidated inventory, orders &amp; pulse across locations</Text>
            </View>
            {!activeBranchId && <Ionicons name="checkmark-circle" size={20} color={TOKENS.forest} />}
          </TouchableOpacity>

          {warehouses.map((w) => {
            const active = activeBranchId && String(activeBranchId) === String(w._id);
            return (
              <View key={w._id} style={[styles.branchCard, active && styles.branchCardActive]}>
                <TouchableOpacity style={{ flex: 1 }} onPress={() => selectBranchAndReturn(w._id)}>
                  <Text style={styles.branchTitle}>{w.name}</Text>
                  <Text style={styles.branchSub}>
                    {(w.type || 'branch').toUpperCase()} · {w.code || 'LIVE'}
                    {w.address ? ` · ${w.address}` : ''}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.stockBtn}
                  onPress={() =>
                    navigation.navigate('BusinessBranchDetail', {
                      warehouseId: w._id,
                      warehouseData: w,
                    })
                  }
                >
                  <Text style={styles.stockBtnTxt}>Stock</Text>
                </TouchableOpacity>
              </View>
            );
          })}

          <View style={styles.quickNavRow}>
            <TouchableOpacity
              style={styles.quickNavBtn}
              onPress={() => navigation.navigate('BusinessStockTransfers')}
            >
              <Ionicons name="swap-horizontal-outline" size={16} color={TOKENS.forest} />
              <Text style={styles.quickNavTxt}>Stock Transfers</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.quickNavBtn}
              onPress={() => navigation.navigate('BusinessProfileOs')}
            >
              <Ionicons name="people-outline" size={16} color={TOKENS.forest} />
              <Text style={styles.quickNavTxt}>Business Profile</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: TOKENS.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: TOKENS.white,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: TOKENS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { fontSize: 10, fontWeight: '800', color: TOKENS.brand, letterSpacing: 0.7 },
  title: { fontSize: 18, fontWeight: '900', color: TOKENS.ink },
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
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: TOKENS.muted },
  scroll: { flex: 1 },
  content: { padding: 14, gap: 10 },
  card: {
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: TOKENS.line,
    gap: 8,
  },
  inputLbl: { fontSize: 12, fontWeight: '700', color: TOKENS.secondary, marginTop: 4 },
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
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
  },
  chipActive: { backgroundColor: TOKENS.forest, borderColor: TOKENS.forest },
  chipTxt: { fontSize: 11.5, fontWeight: '800', color: TOKENS.ink },
  chipTxtActive: { color: TOKENS.white },
  submitBtn: {
    backgroundColor: TOKENS.forest,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 10,
  },
  submitBtnTxt: { fontSize: 14, fontWeight: '800', color: TOKENS.white },
  branchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: TOKENS.line,
    gap: 10,
  },
  branchCardActive: { borderColor: TOKENS.forest, backgroundColor: TOKENS.mintSoft },
  branchTitle: { fontSize: 14.5, fontWeight: '800', color: TOKENS.ink },
  branchSub: { fontSize: 12, color: TOKENS.muted, marginTop: 2 },
  stockBtn: {
    backgroundColor: TOKENS.white,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  stockBtnTxt: { fontSize: 12, fontWeight: '800', color: TOKENS.forest },
  quickNavRow: { flexDirection: 'row', gap: 10, marginTop: 6 },
  quickNavBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: TOKENS.white,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 12,
    paddingVertical: 12,
  },
  quickNavTxt: { fontSize: 12.5, fontWeight: '800', color: TOKENS.forest },
});
