import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  automationService,
  customerService,
  tenantSettingsService,
} from '../../services/api';

const TOKENS = {
  forest: '#0f3d2e',
  ink: '#172a23',
  muted: '#50645a',
  surface: '#f6f8f7',
  line: '#e1e9e4',
  white: '#ffffff',
  mintSoft: '#e8f3ee',
};

export default function BusinessAutomationFeedbackScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('followups'); // 'followups' | 'flows' | 'activity'

  const [customers, setCustomers] = useState([]);
  const [automations, setAutomations] = useState([]);
  const [activity, setActivity] = useState([]);
  const [doneMap, setDoneMap] = useState({});

  const loadData = useCallback(async () => {
    try {
      const [custs, autos, act] = await Promise.all([
        customerService.getCustomers('', 1, 30),
        automationService.getAutomations(),
        tenantSettingsService.getAutomationActivity(),
      ]);
      setCustomers(Array.isArray(custs) ? custs : []);
      setAutomations(Array.isArray(autos) ? autos : []);
      setActivity(Array.isArray(act) ? act : []);
    } catch (err) {
      console.warn('BusinessAutomationFeedback load error:', err.message);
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

  const toggleDone = (id) => {
    setDoneMap((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backLink} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={16} color={TOKENS.forest} />
          <Text style={styles.backLinkText}>Back to Business OS</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Automation &amp; Feedback</Text>
        <Text style={styles.sub}>Pending customer follow-ups, flows &amp; activity</Text>

        <View style={styles.tabsRow}>
          {[
            { key: 'followups', label: `Follow-ups (${customers.length})` },
            { key: 'flows', label: `Flows (${automations.length})` },
            { key: 'activity', label: `Activity (${activity.length})` },
          ].map((t) => (
            <TouchableOpacity
              key={t.key}
              style={[styles.tabPill, activeTab === t.key && styles.tabPillActive]}
              onPress={() => setActiveTab(t.key)}
            >
              <Text style={[styles.tabText, activeTab === t.key && styles.tabTextActive]}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={TOKENS.forest} />
          <Text style={styles.loaderText}>Loading automation &amp; follow-ups...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={TOKENS.forest} />}
          showsVerticalScrollIndicator={false}
        >
          {activeTab === 'followups' && (
            <View style={styles.card}>
              {customers.length === 0 ? (
                <Text style={styles.emptyText}>No pending customer follow-ups.</Text>
              ) : (
                customers.map((c, idx) => {
                  const id = c._id || idx;
                  const checked = !!doneMap[id];
                  return (
                    <TouchableOpacity key={id} style={styles.row} onPress={() => toggleDone(id)}>
                      <Ionicons
                        name={checked ? 'checkbox' : 'square-outline'}
                        size={20}
                        color={checked ? TOKENS.forest : TOKENS.muted}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.rowTitle, checked && { textDecorationLine: 'line-through' }]}>
                          {c.customerName || c.name || 'Customer'}
                        </Text>
                        <Text style={styles.rowSub}>{c.mobile || c.phone || 'Follow-up pending'}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </View>
          )}

          {activeTab === 'flows' && (
            <View style={styles.card}>
              {automations.length === 0 ? (
                <Text style={styles.emptyText}>No automation flows configured yet.</Text>
              ) : (
                automations.map((a, idx) => (
                  <View key={a._id || idx} style={styles.row}>
                    <View style={styles.iconBox}>
                      <Ionicons name="flash-outline" size={16} color={TOKENS.forest} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{a.name || a.title || 'Automation Flow'}</Text>
                      <Text style={styles.rowSub}>{a.trigger || a.status || 'Active'}</Text>
                    </View>
                  </View>
                ))
              )}
            </View>
          )}

          {activeTab === 'activity' && (
            <View style={styles.card}>
              {activity.length === 0 ? (
                <Text style={styles.emptyText}>No recent automation activity logs.</Text>
              ) : (
                activity.map((act, idx) => (
                  <View key={act._id || idx} style={styles.row}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{act.title || act.event || 'Automation Run'}</Text>
                      <Text style={styles.rowSub}>{act.message || act.status || 'Completed'}</Text>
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
  title: { fontSize: 21, fontWeight: '900', color: TOKENS.ink },
  sub: { fontSize: 12, color: TOKENS.muted, marginTop: 2 },
  tabsRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  tabPill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    alignItems: 'center',
  },
  tabPillActive: { backgroundColor: TOKENS.forest, borderColor: TOKENS.forest },
  tabText: { fontSize: 11.5, fontWeight: '700', color: TOKENS.ink },
  tabTextActive: { color: TOKENS.white },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: TOKENS.muted },
  scroll: { flex: 1 },
  content: { padding: 16 },
  card: {
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: TOKENS.line,
  },
  emptyText: { fontSize: 13, color: TOKENS.muted, textAlign: 'center', paddingVertical: 20 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
    gap: 10,
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: TOKENS.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontSize: 13.5, fontWeight: '700', color: TOKENS.ink },
  rowSub: { fontSize: 11.5, color: TOKENS.muted, marginTop: 2 },
});
