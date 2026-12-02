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
  RefreshControl,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { tenantSettingsService, automationService } from '../../services/api';

export default function AutomationGlobalSettingsScreen({ navigation }) {
  const [activeTab, setActiveTab] = useState('RULES'); // 'RULES' | 'ACTIVITY'
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  // Delivery Rules
  const [quietHoursEnabled, setQuietHoursEnabled] = useState(false);
  const [quietStart, setQuietStart] = useState('22:00');
  const [quietEnd, setQuietEnd] = useState('08:00');
  const [maxPerDay, setMaxPerDay] = useState('5');

  // Spam Protection
  const [spamEnabled, setSpamEnabled] = useState(false);
  const [cooldownMinutes, setCooldownMinutes] = useState('10');
  const [blocklistText, setBlocklistText] = useState('');

  // CRM Sync
  const [crmSyncEnabled, setCrmSyncEnabled] = useState(true);
  const [defaultLeadStage, setDefaultLeadStage] = useState('NEW');

  // Live Activity Logs
  const [activities, setActivities] = useState([]);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2400);
  };

  const loadData = useCallback(async () => {
    try {
      const [settings, logs] = await Promise.all([
        tenantSettingsService.getSettings().catch(() => null),
        automationService.getAutomationActivity().catch(() => []),
      ]);

      const dr = settings?.deliveryRules || {};
      setQuietHoursEnabled(!!dr.quietHoursEnabled);
      if (dr.quietHoursStart) setQuietStart(dr.quietHoursStart);
      if (dr.quietHoursEnd) setQuietEnd(dr.quietHoursEnd);
      if (dr.maxMessagesPerDay !== undefined) setMaxPerDay(String(dr.maxMessagesPerDay));

      const sp = settings?.spamProtection || {};
      setSpamEnabled(!!sp.enabled);
      if (sp.cooldownMinutes !== undefined) setCooldownMinutes(String(sp.cooldownMinutes));
      if (Array.isArray(sp.blocklist)) setBlocklistText(sp.blocklist.join(', '));

      const crm = settings?.crmSync || {};
      setCrmSyncEnabled(crm.enabled !== false);
      if (crm.defaultStage) setDefaultLeadStage(crm.defaultStage);

      setActivities(Array.isArray(logs) ? logs : []);
    } catch (err) {
      console.warn('AutomationGlobalSettings load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveRules = async () => {
    const parsedMax = Number(maxPerDay);
    const parsedCool = Number(cooldownMinutes);
    if (Number.isNaN(parsedMax) || parsedMax < 1) {
      Alert.alert('Validation Error', 'Max messages per day must be at least 1.');
      return;
    }
    if (Number.isNaN(parsedCool) || parsedCool < 0) {
      Alert.alert('Validation Error', 'Cooldown minutes must be 0 or greater.');
      return;
    }

    const blocklist = blocklistText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      await tenantSettingsService.updateSettings({
        deliveryRules: {
          quietHoursEnabled,
          quietHoursStart: quietStart.trim() || '22:00',
          quietHoursEnd: quietEnd.trim() || '08:00',
          maxMessagesPerDay: parsedMax,
        },
        spamProtection: {
          enabled: spamEnabled,
          cooldownMinutes: parsedCool,
          blocklist,
        },
        crmSync: {
          enabled: crmSyncEnabled,
          defaultStage: defaultLeadStage.trim() || 'NEW',
        },
      });
      showToast('Automation rules saved');
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err?.response?.data?.message || err?.message || 'Unable to save automation rules.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Rules & Activity</Text>
          <Text style={styles.headerSub}>Delivery rules, spam protection & logs</Text>
        </View>
        {activeTab === 'RULES' && (
          <TouchableOpacity
            style={[styles.saveBtn, saving && { opacity: 0.7 }]}
            onPress={handleSaveRules}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.saveBtnText}>Save</Text>
            )}
          </TouchableOpacity>
        )}
      </View>

      {/* Tabs */}
      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'RULES' && styles.tabBtnActive]}
          onPress={() => setActiveTab('RULES')}
        >
          <Text style={[styles.tabText, activeTab === 'RULES' && styles.tabTextActive]}>
            Global Rules
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'ACTIVITY' && styles.tabBtnActive]}
          onPress={() => setActiveTab('ACTIVITY')}
        >
          <Text style={[styles.tabText, activeTab === 'ACTIVITY' && styles.tabTextActive]}>
            Activity Logs ({activities.length})
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#00B67A" style={{ marginTop: 60 }} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.body}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadData();
              }}
              colors={['#00B67A']}
            />
          }
        >
          {activeTab === 'RULES' ? (
            <>
              {/* Delivery Rules */}
              <Text style={styles.sectionTitle}>Delivery Rules</Text>
              <View style={styles.card}>
                <View style={styles.switchRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>Quiet Hours</Text>
                    <Text style={styles.rowSub}>Pause automated replies during night hours</Text>
                  </View>
                  <Switch
                    value={quietHoursEnabled}
                    onValueChange={setQuietHoursEnabled}
                    trackColor={{ false: '#CBD5E1', true: '#86EFAC' }}
                    thumbColor={quietHoursEnabled ? '#00875A' : '#FFFFFF'}
                  />
                </View>

                {quietHoursEnabled && (
                  <View style={styles.twoCol}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Start (24h)</Text>
                      <TextInput
                        style={styles.input}
                        value={quietStart}
                        onChangeText={setQuietStart}
                        placeholder="22:00"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>End (24h)</Text>
                      <TextInput
                        style={styles.input}
                        value={quietEnd}
                        onChangeText={setQuietEnd}
                        placeholder="08:00"
                      />
                    </View>
                  </View>
                )}

                <Text style={[styles.fieldLabel, { marginTop: 10 }]}>Max Auto-Replies / Contact / Day</Text>
                <TextInput
                  style={styles.input}
                  value={maxPerDay}
                  onChangeText={setMaxPerDay}
                  keyboardType="numeric"
                  placeholder="5"
                />
              </View>

              {/* Spam Protection */}
              <Text style={styles.sectionTitle}>Spam Protection</Text>
              <View style={styles.card}>
                <View style={styles.switchRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>Enable Spam Protection</Text>
                    <Text style={styles.rowSub}>Prevent rapid re-triggering and block numbers</Text>
                  </View>
                  <Switch
                    value={spamEnabled}
                    onValueChange={setSpamEnabled}
                    trackColor={{ false: '#CBD5E1', true: '#86EFAC' }}
                    thumbColor={spamEnabled ? '#00875A' : '#FFFFFF'}
                  />
                </View>

                <Text style={[styles.fieldLabel, { marginTop: 10 }]}>Trigger Cooldown (Minutes)</Text>
                <TextInput
                  style={styles.input}
                  value={cooldownMinutes}
                  onChangeText={setCooldownMinutes}
                  keyboardType="numeric"
                  placeholder="10"
                />

                <Text style={[styles.fieldLabel, { marginTop: 10 }]}>Blocklist Numbers (comma-separated)</Text>
                <TextInput
                  style={[styles.input, { minHeight: 70, textAlignVertical: 'top', paddingTop: 10 }]}
                  value={blocklistText}
                  onChangeText={setBlocklistText}
                  multiline
                  placeholder="919876543210, 919123456789"
                  placeholderTextColor="#94A3B8"
                />
              </View>

              {/* CRM Sync */}
              <Text style={styles.sectionTitle}>CRM Sync</Text>
              <View style={styles.card}>
                <View style={styles.switchRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>Auto-Sync Contacts to CRM</Text>
                    <Text style={styles.rowSub}>Create or update lead stage on flow trigger</Text>
                  </View>
                  <Switch
                    value={crmSyncEnabled}
                    onValueChange={setCrmSyncEnabled}
                    trackColor={{ false: '#CBD5E1', true: '#86EFAC' }}
                    thumbColor={crmSyncEnabled ? '#00875A' : '#FFFFFF'}
                  />
                </View>

                <Text style={[styles.fieldLabel, { marginTop: 10 }]}>Default Lead Stage</Text>
                <TextInput
                  style={styles.input}
                  value={defaultLeadStage}
                  onChangeText={setDefaultLeadStage}
                  placeholder="NEW"
                />
              </View>
            </>
          ) : activities.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="pulse-outline" size={34} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No automation runs yet</Text>
              <Text style={styles.emptySub}>
                Live execution logs will appear here when contacts trigger your flows.
              </Text>
            </View>
          ) : (
            activities.map((act, idx) => (
              <View key={act._id || idx} style={styles.logCard}>
                <View style={styles.logTop}>
                  <Text style={styles.logTitle}>{act.activeFlowId?.name || 'Automation Flow'}</Text>
                  <View style={styles.logBadge}>
                    <Text style={styles.logBadgeText}>{act.status || 'COMPLETED'}</Text>
                  </View>
                </View>
                <Text style={styles.logSub}>Contact: {act.phone || 'Unknown'}</Text>
                <Text style={styles.logTime}>
                  {act.lastInteractionAt
                    ? new Date(act.lastInteractionAt).toLocaleString()
                    : 'Recent'}
                </Text>
              </View>
            ))
          )}
        </ScrollView>
      )}

      {toastMsg ? (
        <View style={styles.toastWrap}>
          <View style={styles.toastPill}>
            <Ionicons name="checkmark-circle" size={16} color="#00B67A" />
            <Text style={styles.toastText}>{toastMsg}</Text>
          </View>
        </View>
      ) : null}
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
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  headerSub: { fontSize: 11, color: '#64748B', marginTop: 1 },
  saveBtn: { backgroundColor: '#00B67A', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  saveBtnText: { fontSize: 12.5, fontWeight: '700', color: '#FFFFFF' },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingBottom: 10,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  tabBtn: { flex: 1, paddingVertical: 9, borderRadius: 10, backgroundColor: '#F1F5F9', alignItems: 'center' },
  tabBtnActive: { backgroundColor: '#EDF9F2', borderWidth: 1, borderColor: '#00B67A' },
  tabText: { fontSize: 12.5, fontWeight: '600', color: '#64748B' },
  tabTextActive: { color: '#00875A', fontWeight: '700' },
  body: { padding: 16, paddingBottom: 60 },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginBottom: 8 },
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
  },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowTitle: { fontSize: 13.5, fontWeight: '700', color: '#0F172A' },
  rowSub: { fontSize: 11.5, color: '#64748B', marginTop: 1 },
  twoCol: { flexDirection: 'row', gap: 10, marginTop: 10 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 6 },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: '#0F172A',
  },
  emptyBox: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A', marginTop: 10 },
  emptySub: { fontSize: 12, color: '#64748B', textAlign: 'center', marginTop: 4 },
  logCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  logTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  logTitle: { fontSize: 13.5, fontWeight: '700', color: '#0F172A' },
  logBadge: { backgroundColor: '#DCFCE7', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  logBadgeText: { fontSize: 10, fontWeight: '700', color: '#15803D' },
  logSub: { fontSize: 12, color: '#475569', marginTop: 4 },
  logTime: { fontSize: 11, color: '#94A3B8', marginTop: 2 },
  toastWrap: { position: 'absolute', bottom: 20, left: 0, right: 0, alignItems: 'center' },
  toastPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#0F172A',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 24,
  },
  toastText: { fontSize: 12.5, fontWeight: '700', color: '#FFFFFF' },
});
