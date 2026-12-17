import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  RefreshControl,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { tenantSettingsService } from '../../services/api';
import { validateForm } from '../../utils/validation';

export default function BusinessNetworkTab({
  networkProfile,
  onNetworkSaved,
  warehouses,
  suppliers,
  customers,
  refreshing,
  onRefresh,
  onOpenCreateBranch,
}) {
  const [editingId, setEditingId] = useState(false);
  const [networkId, setNetworkId] = useState(networkProfile?.networkId || '');
  const [businessTagline, setBusinessTagline] = useState(networkProfile?.tagline || '');
  const [saving, setSaving] = useState(false);
  const [directoryTab, setDirectoryTab] = useState('branches'); // 'branches' | 'suppliers' | 'customers'

  useEffect(() => {
    setNetworkId(networkProfile?.networkId || '');
    setBusinessTagline(networkProfile?.tagline || '');
  }, [networkProfile]);

  const handleSaveNetworkId = async () => {
    const cleanId = networkId.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '');
    const { isValid, firstError } = validateForm({
      networkId: { value: cleanId, required: true, minLength: 3, label: 'MessBee Network ID' },
    });
    if (!isValid) {
      Alert.alert('Validation Error', firstError);
      return;
    }

    setSaving(true);
    try {
      const payload = { networkId: cleanId, tagline: businessTagline.trim(), active: true };
      await tenantSettingsService.updateSettings({ businessNetwork: payload });
      onNetworkSaved(payload);
      setEditingId(false);
      Alert.alert('Network ID Saved', `Your MessBee Network ID "@${cleanId}" is now live.`);
    } catch (err) {
      Alert.alert('Save Failed', err?.response?.data?.message || err?.message || 'Unable to save Network ID.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#10B981']} />}
    >
      {/* MessBee Network Identity Card */}
      <View style={styles.identityCard}>
        <View style={styles.identityTop}>
          <View style={styles.identityIcon}>
            <Ionicons name="swap-horizontal" size={22} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>NETWORK &amp; BUSINESS OS</Text>
            <Text style={styles.title}>
              {networkProfile?.networkId ? `@${networkProfile.networkId}` : 'MessBee Network ID'}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.editBtn}
            onPress={() => setEditingId((v) => !v)}
          >
            <Text style={styles.editBtnText}>{editingId ? 'Close' : networkProfile?.networkId ? 'Edit' : '+ Create ID'}</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.desc}>
          Connect supplier &amp; buyer accounts, turn sales invoices into incoming purchase bills, and verify stock on arrival.
        </Text>

        {editingId && (
          <View style={styles.formBox}>
            <Text style={styles.fieldLabel}>Network Handle / Business ID *</Text>
            <TextInput
              style={styles.input}
              value={networkId}
              onChangeText={setNetworkId}
              autoCapitalize="none"
              placeholder="e.g. aayush-traders"
              placeholderTextColor="#94A3B8"
            />
            <Text style={styles.fieldLabel}>Business Tagline (Optional)</Text>
            <TextInput
              style={styles.input}
              value={businessTagline}
              onChangeText={setBusinessTagline}
              placeholder="e.g. Wholesale Electronics & Appliances"
              placeholderTextColor="#94A3B8"
            />
            <TouchableOpacity
              style={[styles.saveBtn, saving && { opacity: 0.6 }]}
              onPress={handleSaveNetworkId}
              disabled={saving}
            >
              <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Save Network ID'}</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Network Directory Switcher */}
      <View style={styles.dirTabs}>
        {[
          ['branches', `Branches (${warehouses.length})`],
          ['suppliers', `Suppliers (${suppliers.length})`],
          ['customers', `Customers (${customers.length})`],
        ].map(([k, lbl]) => (
          <TouchableOpacity
            key={k}
            style={[styles.dirTab, directoryTab === k && styles.dirTabActive]}
            onPress={() => setDirectoryTab(k)}
          >
            <Text style={[styles.dirTabText, directoryTab === k && styles.dirTabTextActive]}>{lbl}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {directoryTab === 'branches' && (
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Connected Warehouses / Branches</Text>
            <TouchableOpacity onPress={onOpenCreateBranch}>
              <Text style={styles.linkText}>+ Add Branch</Text>
            </TouchableOpacity>
          </View>
          {warehouses.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>No active warehouses/branches found.</Text>
            </View>
          ) : (
            warehouses.map((w) => (
              <TouchableOpacity
                key={w._id}
                style={styles.rowCard}
                activeOpacity={0.82}
                onPress={() =>
                  navigation.navigate('BusinessBranchDetail', {
                    warehouseId: w._id,
                    warehouseData: w,
                  })
                }
              >
                <View style={styles.rowLeft}>
                  <View style={[styles.dotBadge, { backgroundColor: '#ECFDF5' }]}>
                    <Ionicons name="storefront-outline" size={18} color="#059669" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>{w.name}</Text>
                    <Text style={styles.rowSub}>
                      {w.code} · {String(w.type || 'main').toUpperCase()}{w.isPrimary ? ' · Primary' : ''}
                    </Text>
                    {!!w.address && <Text style={styles.rowAddr} numberOfLines={1}>{w.address}</Text>}
                  </View>
                </View>
                <View style={styles.livePill}>
                  <View style={styles.liveDot} />
                  <Text style={styles.liveText}>Live</Text>
                </View>
              </TouchableOpacity>
            ))
          )}
        </View>
      )}

      {directoryTab === 'suppliers' && (
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Supplier Network</Text>
            <TouchableOpacity onPress={() => navigation.navigate('BusinessNetworkDirectory')}>
              <Text style={styles.linkText}>+ Add / Masters</Text>
            </TouchableOpacity>
          </View>
          {suppliers.length === 0 ? (
            <View style={styles.emptyCard}><Text style={styles.emptyText}>No suppliers added yet.</Text></View>
          ) : (
            suppliers.map((s) => (
              <TouchableOpacity
                key={s._id}
                style={styles.rowCard}
                activeOpacity={0.82}
                onPress={() =>
                  navigation.navigate('BusinessPartyDetail', {
                    partyType: 'supplier',
                    partyId: s._id,
                    partyData: {
                      ...s,
                      name: s.companyName || s.name,
                      phone: s.mobile || s.phone,
                      gstin: s.gstNumber || s.gstin,
                    },
                  })
                }
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{s.companyName}</Text>
                  <Text style={styles.rowSub}>{s.mobile || 'No mobile'}{s.gstNumber ? ` · GSTIN: ${s.gstNumber}` : ''}</Text>
                </View>
                {!!s.mobile && (
                  <TouchableOpacity
                    style={styles.callBtn}
                    onPress={() => Linking.openURL(`tel:${s.mobile}`)}
                  >
                    <Ionicons name="call-outline" size={16} color="#059669" />
                  </TouchableOpacity>
                )}
              </TouchableOpacity>
            ))
          )}
        </View>
      )}

      {directoryTab === 'customers' && (
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Customer Network</Text>
            <TouchableOpacity onPress={() => navigation.navigate('BusinessNetworkDirectory')}>
              <Text style={styles.linkText}>+ Add / Masters</Text>
            </TouchableOpacity>
          </View>
          {customers.length === 0 ? (
            <View style={styles.emptyCard}><Text style={styles.emptyText}>No customers added yet.</Text></View>
          ) : (
            customers.map((c) => (
              <TouchableOpacity
                key={c._id}
                style={styles.rowCard}
                activeOpacity={0.82}
                onPress={() =>
                  navigation.navigate('BusinessPartyDetail', {
                    partyType: 'customer',
                    partyId: c._id,
                    partyData: {
                      ...c,
                      name: c.customerName || c.name,
                      phone: c.mobile || c.phone,
                    },
                  })
                }
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{c.customerName}</Text>
                  <Text style={styles.rowSub}>{c.mobile || 'No mobile'}{c.city ? ` · ${c.city}` : ''}</Text>
                </View>
                {!!c.mobile && (
                  <TouchableOpacity
                    style={styles.callBtn}
                    onPress={() => Linking.openURL(`tel:${c.mobile}`)}
                  >
                    <Ionicons name="call-outline" size={16} color="#059669" />
                  </TouchableOpacity>
                )}
              </TouchableOpacity>
            ))
          )}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { padding: 14, paddingBottom: 110, gap: 14 },
  identityCard: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 16, borderWidth: 1, borderColor: '#E2E8F0' },
  identityTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  identityIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: '#047857', alignItems: 'center', justifyContent: 'center' },
  eyebrow: { fontSize: 10, fontWeight: '700', color: '#64748B', letterSpacing: 0.6 },
  title: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  editBtn: { backgroundColor: '#F59E0B', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10 },
  editBtnText: { fontSize: 12, fontWeight: '800', color: '#0F172A' },
  desc: { fontSize: 12.5, color: '#475569', marginTop: 10, lineHeight: 18 },
  formBox: { marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#F1F5F9', gap: 8 },
  fieldLabel: { fontSize: 11.5, fontWeight: '700', color: '#334155' },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5,
    color: '#0F172A',
  },
  saveBtn: { backgroundColor: '#0B3B28', borderRadius: 10, paddingVertical: 11, alignItems: 'center', marginTop: 4 },
  saveBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  dirTabs: { flexDirection: 'row', backgroundColor: '#E2E8F0', borderRadius: 12, padding: 4, gap: 4 },
  dirTab: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
  dirTabActive: { backgroundColor: '#FFFFFF' },
  dirTabText: { fontSize: 11.5, fontWeight: '700', color: '#475569' },
  dirTabTextActive: { color: '#0B3B28' },
  section: { gap: 10 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 14.5, fontWeight: '800', color: '#0F172A' },
  linkText: { fontSize: 12.5, fontWeight: '700', color: '#059669' },
  rowCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  dotBadge: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  rowSub: { fontSize: 11.5, color: '#64748B', marginTop: 2, fontWeight: '600' },
  rowAddr: { fontSize: 11, color: '#94A3B8', marginTop: 2 },
  livePill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#ECFDF5', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#10B981' },
  liveText: { fontSize: 11, fontWeight: '700', color: '#059669' },
  callBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: '#ECFDF5', alignItems: 'center', justifyContent: 'center' },
  emptyCard: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 24, alignItems: 'center', borderWidth: 1, borderColor: '#E2E8F0' },
  emptyText: { fontSize: 13, color: '#94A3B8', fontWeight: '600' },
});
