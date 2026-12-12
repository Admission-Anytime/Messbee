import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Switch,
  Alert,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { tenantSettingsService } from '../../services/api';
import { validateForm, isValidPhone } from '../../utils/validation';
import InventoryMenuModal from './InventoryMenuModal';

export default function BillingSettingsScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);

  const [companyName, setCompanyName] = useState('');
  const [gstin, setGstin] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');

  const [invoicePrefix, setInvoicePrefix] = useState('INV-');
  const [nextInvoiceNumber, setNextInvoiceNumber] = useState('1001');
  const [defaultGstPct, setDefaultGstPct] = useState('18');

  const [autoGenerateInvoice, setAutoGenerateInvoice] = useState(true);
  const [includeGstBreakdown, setIncludeGstBreakdown] = useState(true);
  const [lowStockAlert, setLowStockAlert] = useState(true);
  const [termsText, setTermsText] = useState('Payment due within 15 days. Goods once sold will not be taken back.');

  const loadSettings = useCallback(async () => {
    try {
      const settings = await tenantSettingsService.getSettings();
      const b = settings?.billing || {};
      if (b.companyName) setCompanyName(b.companyName);
      if (b.gstin) setGstin(b.gstin);
      if (b.address) setAddress(b.address);
      if (b.phone) setPhone(b.phone);
      if (b.invoicePrefix) setInvoicePrefix(b.invoicePrefix);
      if (b.nextInvoiceNumber !== undefined) setNextInvoiceNumber(String(b.nextInvoiceNumber));
      if (b.defaultGstPct !== undefined) setDefaultGstPct(String(b.defaultGstPct));
      if (b.autoGenerateInvoice !== undefined) setAutoGenerateInvoice(!!b.autoGenerateInvoice);
      if (b.includeGstBreakdown !== undefined) setIncludeGstBreakdown(!!b.includeGstBreakdown);
      if (b.lowStockAlert !== undefined) setLowStockAlert(!!b.lowStockAlert);
      if (b.termsText) setTermsText(b.termsText);
    } catch (err) {
      console.warn('BillingSettings load error:', err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSave = async () => {
    const { isValid, firstError } = validateForm({
      companyName: { value: companyName, required: true, minLength: 2, label: 'Business Name' },
      nextInvoiceNumber: { value: nextInvoiceNumber, required: true, number: true, min: 1, label: 'Next Invoice Number' },
      defaultGstPct: { value: defaultGstPct, required: true, number: true, min: 0, max: 100, label: 'Default GST %' },
    });
    if (!isValid) {
      Alert.alert('Validation Error', firstError);
      return;
    }
    if (phone.trim() && !isValidPhone(phone.trim())) {
      Alert.alert('Validation Error', 'Please enter a valid business phone number.');
      return;
    }
    if (gstin.trim() && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(gstin.trim().toUpperCase())) {
      Alert.alert('Validation Error', 'Please enter a valid 15-character GSTIN.');
      return;
    }

    setSaving(true);
    try {
      await tenantSettingsService.updateSettings({
        billing: {
          companyName: companyName.trim(),
          gstin: gstin.trim().toUpperCase(),
          address: address.trim(),
          phone: phone.trim(),
          invoicePrefix: invoicePrefix.trim() || 'INV-',
          nextInvoiceNumber: Number(nextInvoiceNumber),
          defaultGstPct: Number(defaultGstPct),
          autoGenerateInvoice,
          includeGstBreakdown,
          lowStockAlert,
          termsText: termsText.trim(),
        },
      });
      Alert.alert('Saved', 'Billing & Invoice settings saved successfully.');
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err?.response?.data?.message || err?.message || 'Could not save billing settings.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn}>
          <Ionicons name="chevron-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Billing & Invoice Settings</Text>
          <Text style={styles.headerSub}>Tax, GSTIN & invoice preferences</Text>
        </View>
        <TouchableOpacity onPress={() => setMenuVisible(true)} style={styles.iconBtn}>
          <Ionicons name="menu-outline" size={22} color="#0F172A" />
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#00B67A" style={{ marginTop: 60 }} />
      ) : (
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Text style={styles.sectionTitle}>Business Details</Text>
          <View style={styles.card}>
            <Text style={styles.fieldLabel}>Business / Legal Name *</Text>
            <TextInput
              style={styles.input}
              value={companyName}
              onChangeText={setCompanyName}
              placeholder="MessBee Enterprises"
              placeholderTextColor="#94A3B8"
            />
            <Text style={styles.fieldLabel}>GSTIN (Optional)</Text>
            <TextInput
              style={styles.input}
              value={gstin}
              onChangeText={setGstin}
              autoCapitalize="characters"
              placeholder="29ABCDE1234F1Z5"
              placeholderTextColor="#94A3B8"
            />
            <Text style={styles.fieldLabel}>Billing Phone</Text>
            <TextInput
              style={styles.input}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              placeholder="+91 98765 43210"
              placeholderTextColor="#94A3B8"
            />
            <Text style={styles.fieldLabel}>Business Address</Text>
            <TextInput
              style={[styles.input, { minHeight: 68, textAlignVertical: 'top', paddingTop: 10, marginBottom: 0 }]}
              value={address}
              onChangeText={setAddress}
              multiline
              placeholder="Street, City, State, PIN"
              placeholderTextColor="#94A3B8"
            />
          </View>

          <Text style={styles.sectionTitle}>Invoice Numbering & Tax</Text>
          <View style={styles.card}>
            <View style={styles.twoCol}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Prefix</Text>
                <TextInput style={styles.input} value={invoicePrefix} onChangeText={setInvoicePrefix} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Next Number *</Text>
                <TextInput
                  style={styles.input}
                  value={nextInvoiceNumber}
                  onChangeText={setNextInvoiceNumber}
                  keyboardType="numeric"
                />
              </View>
            </View>
            <Text style={styles.fieldLabel}>Default GST % *</Text>
            <TextInput
              style={[styles.input, { marginBottom: 0 }]}
              value={defaultGstPct}
              onChangeText={setDefaultGstPct}
              keyboardType="numeric"
            />
          </View>

          <Text style={styles.sectionTitle}>Automation & Alerts</Text>
          <View style={styles.card}>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Auto-generate invoice on sale</Text>
              <Switch
                value={autoGenerateInvoice}
                onValueChange={setAutoGenerateInvoice}
                trackColor={{ false: '#CBD5E1', true: '#86EFAC' }}
                thumbColor={autoGenerateInvoice ? '#00B67A' : '#FFFFFF'}
              />
            </View>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Show CGST/SGST breakdown</Text>
              <Switch
                value={includeGstBreakdown}
                onValueChange={setIncludeGstBreakdown}
                trackColor={{ false: '#CBD5E1', true: '#86EFAC' }}
                thumbColor={includeGstBreakdown ? '#00B67A' : '#FFFFFF'}
              />
            </View>
            <View style={[styles.switchRow, { borderBottomWidth: 0 }]}>
              <Text style={styles.switchLabel}>Low stock alert notifications</Text>
              <Switch
                value={lowStockAlert}
                onValueChange={setLowStockAlert}
                trackColor={{ false: '#CBD5E1', true: '#86EFAC' }}
                thumbColor={lowStockAlert ? '#00B67A' : '#FFFFFF'}
              />
            </View>
          </View>

          <Text style={styles.sectionTitle}>Terms & Payment</Text>
          <View style={styles.card}>
            <TextInput
              style={[styles.input, { minHeight: 80, textAlignVertical: 'top', paddingTop: 10, marginBottom: 0 }]}
              value={termsText}
              onChangeText={setTermsText}
              multiline
            />
          </View>
        </ScrollView>
      )}

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.saveBtn, saving && { opacity: 0.7 }]}
          onPress={handleSave}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.saveBtnText}>Save Settings</Text>
          )}
        </TouchableOpacity>
      </View>

      <InventoryMenuModal
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        navigation={navigation}
        activeRoute="BillingSettings"
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC', paddingTop: Platform.OS === 'android' ? 4 : 0 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 10,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  headerSub: { fontSize: 11.5, color: '#64748B', marginTop: 1 },
  body: { padding: 16, paddingBottom: 110 },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginBottom: 8 },
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
  },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 6 },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: '#0F172A',
    marginBottom: 12,
  },
  twoCol: { flexDirection: 'row', gap: 10 },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  switchLabel: { fontSize: 13, fontWeight: '600', color: '#0F172A', flex: 1 },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 14,
    paddingBottom: Platform.OS === 'ios' ? 26 : 14,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  saveBtn: { backgroundColor: '#00B67A', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  saveBtnText: { fontSize: 14.5, fontWeight: '700', color: '#FFFFFF' },
});
