import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Switch,
  Modal,
  Platform,
  Alert,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { devApiService } from '../../services/api';
import { isValidUrl } from '../../utils/validation';
import QuickBottomBar from '../../components/QuickBottomBar';

const PERMISSION_LEVELS = [
  { id: 'Read-only', label: 'Read-only', helper: 'View data without making changes' },
  { id: 'Read & Write', label: 'Read & Write', helper: 'Send messages, manage contacts & campaigns' },
  { id: 'Full Access', label: 'Full Access', helper: 'Complete administrative access to workspace APIs' },
];

const DEFAULT_EVENTS = [
  {
    id: 'messages',
    label: 'Messages Received',
    desc: 'Triggered when a new message arrives.',
    enabled: true,
    icon: 'chatbubble-ellipses-outline',
    color: '#00875A',
    bg: '#EDF9F2',
  },
  {
    id: 'status',
    label: 'Status Updates',
    desc: 'Delivery, read, and delivery fail reports.',
    enabled: true,
    icon: 'checkmark-done-outline',
    color: '#2563EB',
    bg: '#EFF6FF',
  },
  {
    id: 'alerts',
    label: 'System Alerts',
    desc: 'Critical errors and account notifications.',
    enabled: false,
    icon: 'warning-outline',
    color: '#D97706',
    bg: '#FEF3C7',
  },
];

export default function ApiManagementScreen({ navigation }) {
  const [apiKeys, setApiKeys] = useState([]);
  const [revealedKeyIds, setRevealedKeyIds] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Webhook Configuration
  const [callbackUrl, setCallbackUrl] = useState('');
  const [verifyToken, setVerifyToken] = useState('');
  const [initialWebhook, setInitialWebhook] = useState({ callbackUrl: '', verifyToken: '' });
  const [webhookSavedBadge, setWebhookSavedBadge] = useState(false);
  const [savingWebhook, setSavingWebhook] = useState(false);

  // Event Subscriptions
  const [events, setEvents] = useState(DEFAULT_EVENTS);
  const [savingEvents, setSavingEvents] = useState(false);

  // Generate New API Key Modal
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyPermission, setNewKeyPermission] = useState(PERMISSION_LEVELS[0]);
  const [showPermDropdown, setShowPermDropdown] = useState(false);
  const [keyNameError, setKeyNameError] = useState('');
  const [generating, setGenerating] = useState(false);
  const [createdRawKey, setCreatedRawKey] = useState(null);

  const [toastMsg, setToastMsg] = useState('');

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2500);
  };

  const loadDevData = useCallback(async () => {
    try {
      const [keys, wh] = await Promise.all([
        devApiService.getApiKeys().catch(() => []),
        devApiService.getWebhookConfig().catch(() => null),
      ]);

      setApiKeys(Array.isArray(keys) ? keys : []);

      if (wh) {
        const cb = wh.callbackUrl || wh.url || '';
        const vt = wh.verifyToken || '';
        setCallbackUrl(cb);
        setVerifyToken(vt);
        setInitialWebhook({ callbackUrl: cb, verifyToken: vt });
        if (cb) setWebhookSavedBadge(true);

        if (Array.isArray(wh.events) && wh.events.length > 0) {
          setEvents(
            DEFAULT_EVENTS.map((def) => {
              const matched = wh.events.find((e) => e.id === def.id);
              return matched ? { ...def, enabled: !!matched.enabled } : def;
            })
          );
        }
      }
    } catch (err) {
      console.warn('ApiManagement loadDevData error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDevData();
  }, [loadDevData]);

  const onRefresh = () => {
    setRefreshing(true);
    loadDevData();
  };

  const handleCopy = async (text, label = 'Value') => {
    if (!text) return;
    try {
      if (Clipboard?.setStringAsync) {
        await Clipboard.setStringAsync(String(text));
      }
      showToast(`${label} copied`);
    } catch {
      Alert.alert(label, String(text));
    }
  };

  const handleOpenKeyModal = () => {
    setNewKeyName('');
    setNewKeyPermission(PERMISSION_LEVELS[0]);
    setKeyNameError('');
    setShowPermDropdown(false);
    setShowKeyModal(true);
  };

  const handleGenerateKey = async () => {
    if (!newKeyName.trim()) {
      setKeyNameError('Key name is required');
      return;
    }
    setKeyNameError('');
    setGenerating(true);
    try {
      const created = await devApiService.createApiKey({
        name: newKeyName.trim(),
        permission: newKeyPermission.id,
      });
      setShowKeyModal(false);
      if (created?.rawKey) {
        setCreatedRawKey(created.rawKey);
      } else {
        showToast('New API key generated');
      }
      await loadDevData();
    } catch (err) {
      Alert.alert(
        'API Key Error',
        err?.response?.data?.message || err?.message || 'Failed to generate API key.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleDeleteKey = (keyItem) => {
    const keyId = keyItem._id || keyItem.id;
    Alert.alert(
      'Revoke API Key',
      `Revoke "${keyItem.name || 'API Key'}"? Applications using this key will immediately lose access.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Revoke',
          style: 'destructive',
          onPress: async () => {
            try {
              await devApiService.deleteApiKey(keyId);
              setApiKeys((prev) => prev.filter((k) => (k._id || k.id) !== keyId));
              showToast('API key revoked');
            } catch (err) {
              Alert.alert(
                'Revoke Failed',
                err?.response?.data?.message || err?.message || 'Could not revoke API key.'
              );
            }
          },
        },
      ]
    );
  };

  const handleSaveWebhook = async () => {
    if (!callbackUrl.trim()) {
      Alert.alert('Validation Error', 'Please enter a Callback URL.');
      return;
    }
    if (!isValidUrl(callbackUrl.trim())) {
      Alert.alert('Invalid URL', 'Callback URL must start with http:// or https://');
      return;
    }

    setSavingWebhook(true);
    try {
      await devApiService.saveWebhookConfig({
        callbackUrl: callbackUrl.trim(),
        verifyToken: verifyToken.trim(),
      });
      setInitialWebhook({ callbackUrl: callbackUrl.trim(), verifyToken: verifyToken.trim() });
      setWebhookSavedBadge(true);
      showToast('Webhook configuration saved');
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err?.response?.data?.message || err?.message || 'Could not save webhook configuration.'
      );
    } finally {
      setSavingWebhook(false);
    }
  };

  const handleCancelWebhook = () => {
    setCallbackUrl(initialWebhook.callbackUrl);
    setVerifyToken(initialWebhook.verifyToken);
    showToast('Changes discarded');
  };

  const handleToggleEvent = async (eventId) => {
    setEvents((prev) =>
      prev.map((ev) => (ev.id === eventId ? { ...ev, enabled: !ev.enabled } : ev))
    );
    try {
      await devApiService.toggleWebhookEvent(eventId);
    } catch (err) {
      setEvents((prev) =>
        prev.map((ev) => (ev.id === eventId ? { ...ev, enabled: !ev.enabled } : ev))
      );
      Alert.alert(
        'Update Failed',
        err?.response?.data?.message || err?.message || 'Could not update event subscription.'
      );
    }
  };

  const handleSaveEvents = async () => {
    setSavingEvents(true);
    try {
      await devApiService.saveWebhookConfig({
        callbackUrl: callbackUrl.trim(),
        verifyToken: verifyToken.trim(),
      });
      showToast('Event subscriptions saved');
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err?.response?.data?.message || err?.message || 'Could not save event subscriptions.'
      );
    } finally {
      setSavingEvents(false);
    }
  };

  const formatCreatedDate = (dt) => {
    if (!dt) return 'Recently';
    const d = new Date(dt);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />

      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <View style={styles.brandRow}>
          <View style={styles.brandDot}>
            <Ionicons name="chatbubble" size={11} color="#FFFFFF" />
          </View>
          <Text style={styles.brandText}>MessBee</Text>
        </View>
        <View style={{ width: 36 }} />
      </View>

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color="#00B67A" />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#00B67A']} />
          }
        >
          <View style={styles.topHeroTint}>
            <Text style={styles.kicker}>DEVELOPER API</Text>
            <Text style={styles.pageTitle}>API Access & Webhooks</Text>
            <Text style={styles.pageSub}>
              Manage your authentication keys and real-time event notifications.
            </Text>

            {/* API Status Banner */}
            <TouchableOpacity
              style={styles.statusBanner}
              onPress={() => navigation.navigate('ApiStatus')}
              activeOpacity={0.85}
            >
              <View style={{ flex: 1 }}>
                <View style={styles.statusLabelRow}>
                  <View style={styles.greenDot} />
                  <Text style={styles.statusKicker}>API STATUS</Text>
                </View>
                <Text style={styles.statusTitle}>All systems active</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#00875A" />
            </TouchableOpacity>
          </View>

          {/* One-time Raw Key Banner (if newly created) */}
          {createdRawKey && (
            <View style={styles.rawKeyBanner}>
              <View style={styles.rawKeyHeader}>
                <Ionicons name="shield-checkmark" size={18} color="#00875A" />
                <Text style={styles.rawKeyTitle}>Copy Your New API Key Now</Text>
                <TouchableOpacity onPress={() => setCreatedRawKey(null)}>
                  <Ionicons name="close" size={18} color="#64748B" />
                </TouchableOpacity>
              </View>
              <Text style={styles.rawKeyValue} selectable>
                {createdRawKey}
              </Text>
              <TouchableOpacity
                style={styles.rawKeyCopyBtn}
                onPress={() => handleCopy(createdRawKey, 'New API Key')}
              >
                <Ionicons name="copy-outline" size={14} color="#FFFFFF" />
                <Text style={styles.rawKeyCopyText}>Copy API Key</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* ================= API KEYS CARD ================= */}
          <View style={styles.sectionCard}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardIconGreen}>
                <Ionicons name="key-outline" size={18} color="#00875A" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>API Keys</Text>
                <Text style={styles.cardSub}>
                  Authentication keys for accessing the MessBee REST API.
                </Text>
              </View>
            </View>

            {apiKeys.length === 0 ? (
              <View style={styles.emptyKeysBox}>
                <Text style={styles.emptyKeysText}>
                  No API keys yet. Generate a key to integrate with MessBee.
                </Text>
              </View>
            ) : (
              apiKeys.map((k, idx) => {
                const keyId = k._id || k.id || String(idx);
                const revealed = !!revealedKeyIds[keyId];
                const masked = k.maskedKey || k.key || 'mb_••••••••••••9x7k';
                const isActive = String(k.status || 'Active').toLowerCase() !== 'revoked';

                return (
                  <View key={keyId} style={styles.keyItemCard}>
                    <View style={styles.keyItemTop}>
                      <View style={styles.keyMiniIcon}>
                        <Ionicons name="key-outline" size={15} color="#00875A" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.keyName}>{k.name || `API Key #${idx + 1}`}</Text>
                        <Text style={styles.keyMask}>
                          {revealed ? k.rawKey || masked : masked}
                        </Text>
                        <Text style={styles.keyMeta}>
                          Created {formatCreatedDate(k.createdAt)} • {k.permission || 'Read-only'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.keyItemBottom}>
                      <View style={styles.activePill}>
                        <View style={styles.activeDot} />
                        <Text style={styles.activePillText}>
                          {isActive ? 'Active' : 'Revoked'}
                        </Text>
                      </View>
                      <View style={styles.keyActions}>
                        <TouchableOpacity
                          style={styles.keyActionIcon}
                          onPress={() =>
                            setRevealedKeyIds((prev) => ({ ...prev, [keyId]: !prev[keyId] }))
                          }
                        >
                          <Ionicons
                            name={revealed ? 'eye-off-outline' : 'eye-outline'}
                            size={17}
                            color="#64748B"
                          />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.keyActionIcon}
                          onPress={() => handleCopy(masked, 'API Key')}
                        >
                          <Ionicons name="copy-outline" size={16} color="#64748B" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.keyActionIcon}
                          onPress={() => handleDeleteKey(k)}
                        >
                          <Ionicons name="trash-outline" size={16} color="#EF4444" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                );
              })
            )}

            <TouchableOpacity
              style={styles.generateOutlineBtn}
              onPress={handleOpenKeyModal}
              activeOpacity={0.85}
            >
              <Ionicons name="add" size={18} color="#0F172A" />
              <Text style={styles.generateOutlineText}>Generate New Key</Text>
            </TouchableOpacity>
          </View>

          {/* ================= WEBHOOK CONFIGURATION CARD ================= */}
          <View style={styles.sectionCard}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardIconBlue}>
                <Ionicons name="link-outline" size={18} color="#2563EB" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>Webhook Configuration</Text>
                <Text style={styles.cardSub}>
                  Receive real-time event notifications at your endpoint.
                </Text>
              </View>
              {webhookSavedBadge && (
                <View style={styles.savedBadge}>
                  <Ionicons name="checkmark" size={12} color="#15803D" />
                  <Text style={styles.savedBadgeText}>Saved</Text>
                </View>
              )}
            </View>

            <Text style={styles.fieldLabel}>Callback URL</Text>
            <TextInput
              style={styles.input}
              value={callbackUrl}
              onChangeText={(v) => {
                setCallbackUrl(v);
                setWebhookSavedBadge(false);
              }}
              placeholder="https://api.acme.com/messbee/events"
              placeholderTextColor="#94A3B8"
              autoCapitalize="none"
              keyboardType="url"
            />

            <Text style={[styles.fieldLabel, { marginTop: 12 }]}>Verify Token</Text>
            <View style={styles.tokenRow}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={verifyToken}
                onChangeText={(v) => {
                  setVerifyToken(v);
                  setWebhookSavedBadge(false);
                }}
                placeholder="whsec_your_verify_token"
                placeholderTextColor="#94A3B8"
                autoCapitalize="none"
              />
              <TouchableOpacity
                style={styles.copyTokenBtn}
                onPress={() => handleCopy(verifyToken, 'Verify Token')}
              >
                <Ionicons name="copy-outline" size={17} color="#475569" />
              </TouchableOpacity>
            </View>

            <View style={styles.whBtnRow}>
              <TouchableOpacity
                style={[styles.saveConfigBtn, savingWebhook && { opacity: 0.7 }]}
                onPress={handleSaveWebhook}
                disabled={savingWebhook}
              >
                {savingWebhook ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                    <Text style={styles.saveConfigText}>Save Configuration</Text>
                  </>
                )}
              </TouchableOpacity>
              <TouchableOpacity style={styles.cancelWhBtn} onPress={handleCancelWebhook}>
                <Text style={styles.cancelWhText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* ================= EVENT SUBSCRIPTIONS CARD ================= */}
          <View style={styles.sectionCard}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardIconPurple}>
                <Ionicons name="pulse-outline" size={18} color="#7C3AED" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>Event Subscriptions</Text>
                <Text style={styles.cardSub}>
                  Choose which events MessBee sends to your callback.
                </Text>
              </View>
            </View>

            {events.map((ev, idx) => (
              <View
                key={ev.id}
                style={[styles.eventRow, idx < events.length - 1 && styles.eventBorder]}
              >
                <View style={[styles.eventIconBox, { backgroundColor: ev.bg }]}>
                  <Ionicons name={ev.icon} size={17} color={ev.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.eventLabel}>{ev.label}</Text>
                  <Text style={styles.eventDesc}>{ev.desc}</Text>
                </View>
                <Switch
                  value={ev.enabled}
                  onValueChange={() => handleToggleEvent(ev.id)}
                  trackColor={{ false: '#CBD5E1', true: '#86EFAC' }}
                  thumbColor={ev.enabled ? '#00B67A' : '#FFFFFF'}
                />
              </View>
            ))}

            <Text style={styles.eventsSavedHint}>All subscription changes are saved</Text>
            <TouchableOpacity
              style={[styles.saveEventsBtn, savingEvents && { opacity: 0.7 }]}
              onPress={handleSaveEvents}
              disabled={savingEvents}
            >
              {savingEvents ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.saveEventsText}>Save Changes</Text>
              )}
            </TouchableOpacity>
          </View>

          {/* ================= DEVELOPER SECURITY TIP CARD ================= */}
          <View style={styles.tipCard}>
            <View style={styles.tipIconCircle}>
              <Ionicons name="information" size={18} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.tipTitle}>Developer Security Tip</Text>
              <Text style={styles.tipDesc}>
                Never share your secret API keys in public places. Use environment variables to
                store them securely. If you suspect a key is compromised, revoke it immediately and
                generate a new one.
              </Text>
              <TouchableOpacity
                style={styles.learnMoreRow}
                onPress={() => navigation.navigate('HelpSupport')}
              >
                <Text style={styles.learnMoreText}>Learn More</Text>
                <Ionicons name="chevron-forward" size={14} color="#00875A" />
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      )}

      {/* ================= GENERATE NEW API KEY MODAL ================= */}
      <Modal
        visible={showKeyModal}
        transparent
        animationType="slide"
        onRequestClose={() => !generating && setShowKeyModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalTopRow}>
              <View style={styles.cardIconGreen}>
                <Ionicons name="key-outline" size={18} color="#00875A" />
              </View>
              <TouchableOpacity
                onPress={() => !generating && setShowKeyModal(false)}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalTitle}>Generate New API Key</Text>
            <Text style={styles.modalSub}>
              Create a secure API key to connect your applications with MessBee.
            </Text>

            <Text style={styles.fieldLabel}>Key Name *</Text>
            <TextInput
              style={[styles.input, keyNameError ? styles.inputError : null]}
              value={newKeyName}
              onChangeText={(v) => {
                setNewKeyName(v);
                if (keyNameError) setKeyNameError('');
              }}
              placeholder="e.g., Development Key"
              placeholderTextColor="#94A3B8"
            />
            {keyNameError ? (
              <View style={styles.errorRow}>
                <Ionicons name="warning-outline" size={13} color="#EF4444" />
                <Text style={styles.errorText}>{keyNameError}</Text>
              </View>
            ) : null}

            <Text style={[styles.fieldLabel, { marginTop: 14 }]}>Permission Level</Text>
            <TouchableOpacity
              style={styles.dropdownBtn}
              onPress={() => setShowPermDropdown((v) => !v)}
            >
              <Text style={styles.dropdownText}>{newKeyPermission.label}</Text>
              <Ionicons
                name={showPermDropdown ? 'chevron-up' : 'chevron-down'}
                size={16}
                color="#64748B"
              />
            </TouchableOpacity>
            <Text style={styles.permHelper}>{newKeyPermission.helper}</Text>

            {showPermDropdown && (
              <View style={styles.permMenu}>
                {PERMISSION_LEVELS.map((p) => (
                  <TouchableOpacity
                    key={p.id}
                    style={[
                      styles.permOption,
                      newKeyPermission.id === p.id && styles.permOptionActive,
                    ]}
                    onPress={() => {
                      setNewKeyPermission(p);
                      setShowPermDropdown(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.permOptionTitle,
                        newKeyPermission.id === p.id && { color: '#00875A' },
                      ]}
                    >
                      {p.label}
                    </Text>
                    <Text style={styles.permOptionDesc}>{p.helper}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <View style={styles.securityNoteBox}>
              <Ionicons name="shield-checkmark-outline" size={17} color="#00875A" />
              <View style={{ flex: 1 }}>
                <Text style={styles.securityNoteTitle}>Security Note</Text>
                <Text style={styles.securityNoteDesc}>
                  Your API key will be shown only once. Please copy and store it securely.
                </Text>
              </View>
            </View>

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setShowKeyModal(false)}
                disabled={generating}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalCreateBtn, generating && { opacity: 0.7 }]}
                onPress={handleGenerateKey}
                disabled={generating}
              >
                {generating ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="key-outline" size={15} color="#FFFFFF" />
                    <Text style={styles.modalCreateText}>Generate New Key</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {toastMsg ? (
        <View style={styles.toastWrap}>
          <View style={styles.toastPill}>
            <Ionicons name="checkmark-circle" size={16} color="#00B67A" />
            <Text style={styles.toastText}>{toastMsg}</Text>
          </View>
        </View>
      ) : null}

      <QuickBottomBar navigation={navigation} activeTab="More" />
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
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  brandDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#00B67A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: { fontSize: 15, fontWeight: '800', color: '#00875A' },
  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  body: { padding: 16, paddingBottom: 110 },
  topHeroTint: {
    backgroundColor: '#ECFDF5',
    borderRadius: 18,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#D1FAE5',
  },
  eventsSavedHint: {
    fontSize: 11,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 10,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '800',
    color: '#00875A',
    letterSpacing: 1.1,
    marginBottom: 4,
  },
  pageTitle: { fontSize: 23, fontWeight: '800', color: '#0F172A' },
  pageSub: { fontSize: 12.5, color: '#64748B', marginTop: 4, marginBottom: 16, lineHeight: 18 },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EDF9F2',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
  },
  statusLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  greenDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#00B67A' },
  statusKicker: { fontSize: 10, fontWeight: '800', color: '#00875A', letterSpacing: 0.6 },
  statusTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A', marginTop: 2 },
  rawKeyBanner: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#00B67A',
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
  },
  rawKeyHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  rawKeyTitle: { flex: 1, fontSize: 13.5, fontWeight: '800', color: '#064E3B' },
  rawKeyValue: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 10,
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 10,
  },
  rawKeyCopyBtn: {
    backgroundColor: '#00B67A',
    borderRadius: 8,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  rawKeyCopyText: { fontSize: 12.5, fontWeight: '700', color: '#FFFFFF' },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 14 },
  cardIconGreen: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#EDF9F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardIconBlue: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardIconPurple: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#F3E8FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  cardSub: { fontSize: 12, color: '#64748B', marginTop: 2, lineHeight: 16 },
  savedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  savedBadgeText: { fontSize: 11, fontWeight: '700', color: '#15803D' },
  emptyKeysBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
  },
  emptyKeysText: { fontSize: 12.5, color: '#64748B', textAlign: 'center' },
  keyItemCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  keyItemTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  keyMiniIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#EDF9F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyName: { fontSize: 13.5, fontWeight: '700', color: '#0F172A' },
  keyMask: { fontSize: 12, color: '#334155', marginTop: 2 },
  keyMeta: { fontSize: 10.5, color: '#94A3B8', marginTop: 3 },
  keyItemBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  activePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  activeDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#16A34A' },
  activePillText: { fontSize: 11, fontWeight: '700', color: '#15803D' },
  keyActions: { flexDirection: 'row', gap: 8 },
  keyActionIcon: { padding: 4 },
  generateOutlineBtn: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    marginTop: 4,
  },
  generateOutlineText: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 6 },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#0F172A',
  },
  inputError: { borderColor: '#EF4444' },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 5 },
  errorText: { fontSize: 11.5, color: '#EF4444', fontWeight: '600' },
  tokenRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  copyTokenBtn: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  whBtnRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  saveConfigBtn: {
    flex: 1.5,
    backgroundColor: '#00B67A',
    borderRadius: 10,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  saveConfigText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  cancelWhBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  cancelWhText: { fontSize: 13, fontWeight: '700', color: '#334155' },
  eventRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  eventBorder: { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  eventIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eventLabel: { fontSize: 13.5, fontWeight: '700', color: '#0F172A' },
  eventDesc: { fontSize: 11.5, color: '#64748B', marginTop: 1 },
  saveEventsBtn: {
    backgroundColor: '#00B67A',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 12,
  },
  saveEventsText: { fontSize: 13.5, fontWeight: '700', color: '#FFFFFF' },
  tipCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: '#EDF9F2',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 16,
    padding: 16,
  },
  tipIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#00B67A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginBottom: 4 },
  tipDesc: { fontSize: 12, color: '#334155', lineHeight: 17 },
  learnMoreRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 8 },
  learnMoreText: { fontSize: 12.5, fontWeight: '700', color: '#00875A' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 34 : 22,
  },
  modalTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalCloseBtn: { padding: 4 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  modalSub: { fontSize: 12.5, color: '#64748B', marginTop: 4, marginBottom: 16, lineHeight: 18 },
  dropdownBtn: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  dropdownText: { fontSize: 13.5, fontWeight: '600', color: '#0F172A' },
  permHelper: { fontSize: 11.5, color: '#64748B', marginTop: 5 },
  permMenu: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    marginTop: 8,
    overflow: 'hidden',
  },
  permOption: { padding: 10, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  permOptionActive: { backgroundColor: '#EDF9F2' },
  permOptionTitle: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  permOptionDesc: { fontSize: 11, color: '#64748B', marginTop: 1 },
  securityNoteBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#EDF9F2',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 12,
    padding: 12,
    marginTop: 16,
    marginBottom: 18,
  },
  securityNoteTitle: { fontSize: 12.5, fontWeight: '700', color: '#064E3B' },
  securityNoteDesc: { fontSize: 11.5, color: '#047857', marginTop: 2, lineHeight: 16 },
  modalBtnRow: { flexDirection: 'row', gap: 10 },
  modalCancelBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: { fontSize: 13.5, fontWeight: '700', color: '#334155' },
  modalCreateBtn: {
    flex: 1.4,
    backgroundColor: '#00B67A',
    borderRadius: 10,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  modalCreateText: { fontSize: 13.5, fontWeight: '700', color: '#FFFFFF' },
  toastWrap: { position: 'absolute', bottom: 84, left: 0, right: 0, alignItems: 'center' },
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
