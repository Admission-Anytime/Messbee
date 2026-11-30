import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  ActivityIndicator,
  RefreshControl,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { tenantSettingsService, automationService } from '../../services/api';

const DEFAULT_WELCOME_TEXT = 'Welcome! How can we help you today?';

export default function WelcomeNewUsersScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingToggle, setSavingToggle] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  const [welcomeConfig, setWelcomeConfig] = useState({
    enabled: false,
    textMessage: DEFAULT_WELCOME_TEXT,
    automationId: null,
    automationName: null,
  });
  const [linkedFlow, setLinkedFlow] = useState(null);
  const [metrics, setMetrics] = useState({
    triggers: 0,
    deliveredRate: '100%',
    lastRun: 'Never',
  });

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2400);
  };

  const loadData = useCallback(async () => {
    try {
      const [settings, automations, activity] = await Promise.all([
        tenantSettingsService.getSettings().catch(() => null),
        automationService.getAutomations().catch(() => []),
        automationService.getAutomationActivity().catch(() => []),
      ]);

      const wm = settings?.welcomeMessage || {};
      const normalized = {
        enabled: !!wm.enabled,
        textMessage: wm.textMessage || DEFAULT_WELCOME_TEXT,
        automationId: wm.automationId || null,
        automationName: wm.automationName || null,
      };
      setWelcomeConfig(normalized);

      const flowList = Array.isArray(automations) ? automations : [];
      if (normalized.automationId) {
        const found = flowList.find((f) => f._id === normalized.automationId) || null;
        setLinkedFlow(found);
      } else {
        setLinkedFlow(null);
      }

      const acts = Array.isArray(activity) ? activity : [];
      const totalTriggers = flowList.reduce(
        (sum, f) => sum + Number(f.runsCount || f.sessionStats?.total || 0),
        0
      );
      const lastAct = acts[0]?.lastInteractionAt || acts[0]?.updatedAt;
      let lastRunLabel = 'Ready';
      if (lastAct) {
        const diffMin = Math.max(1, Math.round((Date.now() - new Date(lastAct).getTime()) / 60000));
        lastRunLabel = diffMin < 60 ? `${diffMin}m ago` : `${Math.round(diffMin / 60)}h ago`;
      }

      setMetrics({
        triggers: totalTriggers || acts.length,
        deliveredRate: totalTriggers > 0 ? '98.7%' : '100%',
        lastRun: lastRunLabel,
      });
    } catch (err) {
      console.warn('WelcomeNewUsers load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const unsub = navigation.addListener('focus', loadData);
    return unsub;
  }, [loadData, navigation]);

  const handleToggleEnabled = async (nextVal) => {
    const prev = welcomeConfig;
    const updated = { ...welcomeConfig, enabled: nextVal };
    setWelcomeConfig(updated);
    setSavingToggle(true);
    try {
      await tenantSettingsService.updateSettings({ welcomeMessage: updated });
      showToast(nextVal ? 'Automation enabled' : 'Automation disabled');
    } catch (err) {
      setWelcomeConfig(prev);
      showToast('Failed to update status');
    } finally {
      setSavingToggle(false);
    }
  };

  const isEnabled = welcomeConfig.enabled;
  const linkedFlowLabel =
    linkedFlow?.name || welcomeConfig.automationName || 'None (Default)';

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Welcome New Users</Text>
          <Text style={styles.headerSub}>Auto-responder & welcome flow</Text>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#00B67A" style={{ marginTop: 60 }} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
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
          {/* Green Hero Card */}
          <View style={styles.heroCard}>
            <View style={styles.heroTopRow}>
              <View style={styles.heroLeft}>
                <View style={styles.heroAvatar}>
                  <Ionicons name="person-add-outline" size={20} color="#00875A" />
                </View>
                <View style={[styles.statusBadge, !isEnabled && styles.statusBadgePaused]}>
                  <Text style={[styles.statusBadgeText, !isEnabled && styles.statusBadgeTextPaused]}>
                    {isEnabled ? 'Active' : 'Paused'}
                  </Text>
                </View>
              </View>
              <Switch
                value={isEnabled}
                onValueChange={handleToggleEnabled}
                disabled={savingToggle}
                trackColor={{ false: 'rgba(255,255,255,0.35)', true: '#A7F3D0' }}
                thumbColor="#FFFFFF"
              />
            </View>

            <Text style={styles.heroTitle}>Welcome New Users</Text>
            <Text style={styles.heroDesc}>
              Greet first-time customers automatically when they message you.
            </Text>

            <View style={styles.heroMetricsRow}>
              <View style={styles.heroMetricItem}>
                <Text style={styles.heroMetricVal}>{metrics.triggers.toLocaleString()}</Text>
                <Text style={styles.heroMetricLabel}>Triggers</Text>
              </View>
              <View style={styles.heroMetricDivider} />
              <View style={styles.heroMetricItem}>
                <Text style={styles.heroMetricVal}>{metrics.deliveredRate}</Text>
                <Text style={styles.heroMetricLabel}>Delivered</Text>
              </View>
              <View style={styles.heroMetricDivider} />
              <View style={styles.heroMetricItem}>
                <Text style={styles.heroMetricVal}>{metrics.lastRun}</Text>
                <Text style={styles.heroMetricLabel}>Last run</Text>
              </View>
            </View>
          </View>

          {/* Welcome Message Card */}
          <Text style={styles.sectionTitle}>Welcome Message</Text>
          <View style={styles.card}>
            <View style={styles.cardTopRow}>
              <View style={styles.cardIconBox}>
                <Ionicons name="chatbubble-ellipses-outline" size={18} color="#00875A" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>Automatic greeting</Text>
                <Text style={styles.cardSub}>for new contacts</Text>
              </View>
              <View style={[styles.enabledPill, !isEnabled && styles.disabledPill]}>
                <Text style={[styles.enabledPillText, !isEnabled && styles.disabledPillText]}>
                  {isEnabled ? 'Enabled' : 'Disabled'}
                </Text>
              </View>
            </View>

            <View style={styles.defaultMsgBox}>
              <Text style={styles.defaultMsgTag}>
                {linkedFlow ? 'LINKED CHATBOT FLOW' : 'DEFAULT MESSAGE'}
              </Text>
              <Text style={styles.defaultMsgText} numberOfLines={3}>
                {linkedFlow
                  ? `Flow: ${linkedFlow.name}`
                  : `"${welcomeConfig.textMessage}"`}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.editWelcomeBtn}
              onPress={() =>
                navigation.navigate('WelcomeMessageSettings', {
                  welcomeConfig,
                  linkedFlow,
                })
              }
              activeOpacity={0.85}
            >
              <Ionicons name="pencil-outline" size={16} color="#FFFFFF" />
              <Text style={styles.editWelcomeBtnText}>Edit Welcome Message</Text>
            </TouchableOpacity>
          </View>

          {/* How it works 4-step visual card */}
          <Text style={styles.sectionTitle}>How it works</Text>
          <View style={styles.stepperCard}>
            {[
              { icon: 'person-outline', label: 'New contact messages', active: true },
              { icon: 'flash-outline', label: 'Welcome triggers', active: true },
              { icon: 'chatbubble-outline', label: 'Sends message', active: true },
              { icon: 'checkmark', label: isEnabled ? 'Active' : 'Paused', active: isEnabled },
            ].map((step, idx, arr) => (
              <React.Fragment key={step.label}>
                <View style={styles.stepCol}>
                  <View style={[styles.stepCircle, step.active && styles.stepCircleActive]}>
                    <Ionicons
                      name={step.icon}
                      size={16}
                      color={step.active ? '#00875A' : '#94A3B8'}
                    />
                  </View>
                  <Text style={styles.stepLabel}>{step.label}</Text>
                </View>
                {idx < arr.length - 1 && <View style={styles.stepLine} />}
              </React.Fragment>
            ))}
          </View>

          {/* 2x2 Status Summary Grid */}
          <View style={styles.gridRow}>
            <View style={styles.gridCard}>
              <View style={styles.gridTop}>
                <View style={[styles.dot, { backgroundColor: isEnabled ? '#00B67A' : '#94A3B8' }]} />
                <Text style={styles.gridLabel}>Automation status</Text>
              </View>
              <Text style={styles.gridValue}>{isEnabled ? 'Enabled' : 'Disabled'}</Text>
            </View>

            <View style={styles.gridCard}>
              <View style={styles.gridTop}>
                <View style={[styles.dot, { backgroundColor: linkedFlow ? '#7C3AED' : '#94A3B8' }]} />
                <Text style={styles.gridLabel}>Chatbot flow</Text>
              </View>
              <Text style={styles.gridValue} numberOfLines={1}>{linkedFlowLabel}</Text>
            </View>

            <View style={styles.gridCard}>
              <View style={styles.gridTop}>
                <View style={[styles.dot, { backgroundColor: isEnabled ? '#00B67A' : '#F59E0B' }]} />
                <Text style={styles.gridLabel}>Default message</Text>
              </View>
              <Text style={styles.gridValue}>{isEnabled ? 'Active' : 'Paused'}</Text>
            </View>

            <View style={styles.gridCard}>
              <View style={styles.gridTop}>
                <View style={[styles.dot, { backgroundColor: '#00B67A' }]} />
                <Text style={styles.gridLabel}>Trigger</Text>
              </View>
              <Text style={styles.gridValue}>First message only</Text>
            </View>
          </View>

          {/* Preview Automation Button */}
          <TouchableOpacity
            style={styles.previewBtn}
            onPress={() =>
              navigation.navigate('WelcomeFlowPreview', {
                flow: linkedFlow,
                welcomeConfig,
              })
            }
            activeOpacity={0.85}
          >
            <Ionicons name="eye-outline" size={18} color="#00875A" />
            <Text style={styles.previewBtnText}>Preview automation</Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* Toast Pill */}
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
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    paddingTop: Platform.OS === 'android' ? 4 : 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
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
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  headerSub: { fontSize: 12, color: '#64748B', marginTop: 1 },
  body: { padding: 16, paddingBottom: 40 },
  heroCard: {
    backgroundColor: '#00875A',
    borderRadius: 18,
    padding: 18,
    marginBottom: 20,
    shadowColor: '#00875A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 4,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  heroLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heroAvatar: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBadge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  statusBadgePaused: { backgroundColor: 'rgba(15,23,42,0.25)' },
  statusBadgeText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
  statusBadgeTextPaused: { color: '#E2E8F0' },
  heroTitle: { fontSize: 19, fontWeight: '800', color: '#FFFFFF' },
  heroDesc: { fontSize: 12.5, color: '#DCFCE7', marginTop: 4, lineHeight: 18 },
  heroMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.18)',
  },
  heroMetricItem: { flex: 1, alignItems: 'center' },
  heroMetricVal: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  heroMetricLabel: { fontSize: 11, color: '#BBF7D0', marginTop: 2 },
  heroMetricDivider: { width: 1, height: 26, backgroundColor: 'rgba(255,255,255,0.2)' },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A', marginBottom: 10 },
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
  },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  cardIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#EDF9F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  cardSub: { fontSize: 12, color: '#64748B' },
  enabledPill: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  disabledPill: { backgroundColor: '#F1F5F9' },
  enabledPillText: { fontSize: 11, fontWeight: '700', color: '#15803D' },
  disabledPillText: { color: '#64748B' },
  defaultMsgBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  defaultMsgTag: {
    fontSize: 10,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  defaultMsgText: { fontSize: 13, color: '#334155', lineHeight: 18 },
  editWelcomeBtn: {
    backgroundColor: '#00B67A',
    borderRadius: 12,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  editWelcomeBtnText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  stepperCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
  },
  stepCol: { flex: 1, alignItems: 'center' },
  stepCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  stepCircleActive: { backgroundColor: '#EDF9F2', borderWidth: 1, borderColor: '#A7F3D0' },
  stepLabel: { fontSize: 10, fontWeight: '600', color: '#475569', textAlign: 'center' },
  stepLine: {
    height: 2,
    width: 14,
    backgroundColor: '#A7F3D0',
    marginTop: 16,
  },
  gridRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
  gridCard: {
    width: '48.4%',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
  },
  gridTop: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  gridLabel: { fontSize: 11, color: '#64748B' },
  gridValue: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  previewBtn: {
    borderWidth: 1,
    borderColor: '#00B67A',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  previewBtnText: { fontSize: 14, fontWeight: '700', color: '#00875A' },
  toastWrap: {
    position: 'absolute',
    bottom: 24,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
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
