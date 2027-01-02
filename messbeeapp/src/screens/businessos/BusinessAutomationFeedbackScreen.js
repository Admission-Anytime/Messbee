import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import {
  automationService,
  businessOsService,
  customerService,
  tenantSettingsService,
} from '../../services/api';

const TOKENS = {
  forest: '#0F3D2E',
  brand: '#135D3E',
  ink: '#0F172A',
  muted: '#64748B',
  surface: '#F4F7F5',
  line: '#DCE6E0',
  white: '#FFFFFF',
  mintSoft: '#E6F4ED',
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
        customerService.getCustomers('', 1, 50),
        automationService.getAutomations(),
        tenantSettingsService.getAutomationActivity(),
      ]);
      const custArr = Array.isArray(custs) ? custs : [];
      const syncedDone = {};
      custArr.forEach((c) => {
        if (c.followUpCompletedAt) syncedDone[c._id || c.id] = true;
      });
      setDoneMap(syncedDone);
      setCustomers(custArr);
      setAutomations(Array.isArray(autos) ? autos : []);
      setActivity(Array.isArray(act) ? act : []);
    } catch (err) {
      console.warn('BusinessAutomationFeedback load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [loadData]);

  const toggleDone = async (id) => {
    if (!id) return;
    const prevVal = Boolean(doneMap[id]);
    setDoneMap((prev) => ({ ...prev, [id]: !prevVal }));
    try {
      await businessOsService.toggleFollowUp(id);
    } catch (err) {
      setDoneMap((prev) => ({ ...prev, [id]: prevVal }));
      Alert.alert(
        'Sync Failed',
        err?.response?.data?.message || err.message || 'Could not update follow-up status.'
      );
    }
  };

  const pendingCount = customers.filter((c) => !doneMap[c._id || c.id]).length;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backLink} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={16} color={TOKENS.forest} />
          <Text style={styles.backLinkText}>Back to Business OS</Text>
        </TouchableOpacity>
        <View style={styles.headRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Automation &amp; Follow-ups</Text>
            <Text style={styles.sub}>
              {pendingCount} pending customer follow-up(s) · {automations.length} live flows
            </Text>
          </View>
          <TouchableOpacity
            style={styles.flowBtn}
            onPress={() => navigation.navigate('AutomationDashboard')}
          >
            <Ionicons name="flash-outline" size={14} color={TOKENS.white} />
            <Text style={styles.flowBtnTxt}>Flows</Text>
          </TouchableOpacity>
        </View>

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
                <Text style={styles.emptyText}>No customers for follow-ups yet.</Text>
              ) : (
                customers.map((c, idx) => {
                  const id = c._id || c.id;
                  const checked = !!doneMap[id];
                  const phone = String(c.mobile || c.phone || '').trim();
                  const hasPhone = phone && phone !== '0000000000';
                  return (
                    <View
                      key={id || idx}
                      style={[styles.row, idx === customers.length - 1 && { borderBottomWidth: 0 }]}
                    >
                      <TouchableOpacity onPress={() => toggleDone(id)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                        <Ionicons
                          name={checked ? 'checkbox' : 'square-outline'}
                          size={22}
                          color={checked ? TOKENS.forest : TOKENS.muted}
                        />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={{ flex: 1 }}
                        onPress={() =>
                          navigation.navigate('BusinessPartyDetail', {
                            partyType: 'customer',
                            partyId: id,
                            partyData: {
                              ...c,
                              name: c.customerName || c.name,
                              phone,
                            },
                          })
                        }
                      >
                        <Text
                          style={[
                            styles.rowTitle,
                            checked && { textDecorationLine: 'line-through', color: TOKENS.muted },
                          ]}
                        >
                          {c.customerName || c.name || 'Customer'}
                        </Text>
                        <Text style={styles.rowSub}>
                          {hasPhone ? phone : 'No phone'} {checked ? '• Completed' : '• Tap to open ledger'}
                        </Text>
                      </TouchableOpacity>
                      {hasPhone && (
                        <>
                          <TouchableOpacity
                            style={styles.miniAction}
                            onPress={() => Linking.openURL(`tel:${phone}`).catch(() => {})}
                          >
                            <Ionicons name="call-outline" size={15} color={TOKENS.forest} />
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.miniAction}
                            onPress={() => {
                              const digits = phone.replace(/\D/g, '');
                              const waNum = digits.length === 10 ? `91${digits}` : digits;
                              Linking.openURL(
                                `whatsapp://send?phone=${waNum}&text=${encodeURIComponent(
                                  `Hello ${c.customerName || c.name || ''}, checking in regarding your recent order with us.`
                                )}`
                              ).catch(() => {});
                            }}
                          >
                            <Ionicons name="logo-whatsapp" size={15} color="#16A34A" />
                          </TouchableOpacity>
                        </>
                      )}
                    </View>
                  );
                })
              )}
            </View>
          )}

          {activeTab === 'flows' && (
            <View style={{ gap: 10 }}>
              <TouchableOpacity
                style={styles.createFlowBtn}
                onPress={() => navigation.navigate('CreateAutomation')}
              >
                <Ionicons name="add-circle-outline" size={18} color={TOKENS.white} />
                <Text style={styles.createFlowTxt}>Build New Automation Flow</Text>
              </TouchableOpacity>
              <View style={styles.card}>
                {automations.length === 0 ? (
                  <Text style={styles.emptyText}>No automation flows configured yet.</Text>
                ) : (
                  automations.map((a, idx) => (
                    <TouchableOpacity
                      key={a._id || idx}
                      style={[styles.row, idx === automations.length - 1 && { borderBottomWidth: 0 }]}
                      onPress={() => navigation.navigate('AutomationDashboard')}
                    >
                      <View style={styles.iconBox}>
                        <Ionicons name="flash-outline" size={16} color={TOKENS.forest} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>{a.name || a.title || 'Automation Flow'}</Text>
                        <Text style={styles.rowSub}>{a.trigger || a.status || 'Active'}</Text>
                      </View>
                      <Ionicons name="chevron-forward" size={16} color={TOKENS.muted} />
                    </TouchableOpacity>
                  ))
                )}
              </View>
            </View>
          )}

          {activeTab === 'activity' && (
            <View style={styles.card}>
              {activity.length === 0 ? (
                <Text style={styles.emptyText}>No recent automation activity logs.</Text>
              ) : (
                activity.map((act, idx) => (
                  <View
                    key={act._id || idx}
                    style={[styles.row, idx === activity.length - 1 && { borderBottomWidth: 0 }]}
                  >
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
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 20, fontWeight: '900', color: TOKENS.ink },
  sub: { fontSize: 12, color: TOKENS.muted, marginTop: 2 },
  flowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: TOKENS.forest,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
  },
  flowBtnTxt: { fontSize: 12, fontWeight: '800', color: TOKENS.white },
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
  content: { padding: 14 },
  createFlowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: TOKENS.forest,
    borderRadius: 12,
    paddingVertical: 12,
  },
  createFlowTxt: { fontSize: 13, fontWeight: '800', color: TOKENS.white },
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
  miniAction: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: TOKENS.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
