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
  Alert,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { tenantSettingsService, automationService } from '../../services/api';
import { validateForm } from '../../utils/validation';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const TIMEZONES = ['Asia/Kolkata', 'UTC', 'America/New_York', 'Europe/London', 'Asia/Dubai'];
const DEFAULT_AWAY_MSG =
  "Thanks for reaching out! We're currently away and will get back to you as soon as possible.";

const buildDefaultHours = () => {
  const hrs = {};
  DAYS.forEach((day, idx) => {
    hrs[day] = {
      open: idx < 5,
      start: '09:00',
      end: '18:00',
    };
  });
  return hrs;
};

export default function AwayMessageSettingsScreen({ navigation, route }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [holidayMode, setHolidayMode] = useState(false);
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [textMessage, setTextMessage] = useState(DEFAULT_AWAY_MSG);
  const [workingHours, setWorkingHours] = useState(buildDefaultHours);
  const [selectedFlow, setSelectedFlow] = useState(null);
  const [showTzModal, setShowTzModal] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2400);
  };

  const loadSettings = useCallback(async () => {
    try {
      const [settings, flows] = await Promise.all([
        tenantSettingsService.getSettings().catch(() => null),
        automationService.getAutomations().catch(() => []),
      ]);
      const away = settings?.awayMessage || {};
      setEnabled(!!away.enabled);
      setHolidayMode(!!away.holidayMode);
      setTimezone(away.timezone || 'Asia/Kolkata');
      if (away.textMessage) setTextMessage(away.textMessage);
      if (away.workingHours && Object.keys(away.workingHours).length > 0) {
        setWorkingHours((prev) => ({ ...prev, ...away.workingHours }));
      }
      if (away.automationId && Array.isArray(flows)) {
        const found = flows.find((f) => f._id === away.automationId) || null;
        setSelectedFlow(found || { _id: away.automationId, name: away.automationName || 'Linked Flow' });
      }
    } catch (err) {
      console.warn('AwayMessage load error:', err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    if (route?.params?.pickedFlow) {
      setSelectedFlow(route.params.pickedFlow);
      showToast('Chatbot flow selected');
    }
  }, [route?.params?.pickedFlow]);

  const toggleDayOpen = (day) => {
    setWorkingHours((prev) => ({
      ...prev,
      [day]: { ...prev[day], open: !prev[day]?.open },
    }));
  };

  const updateDayTime = (day, field, val) => {
    setWorkingHours((prev) => ({
      ...prev,
      [day]: { ...prev[day], [field]: val },
    }));
  };

  const handleSave = async () => {
    const { isValid, firstError } = validateForm({
      textMessage: { value: textMessage, required: true, minLength: 2, label: 'Away Message' },
    });
    if (!isValid) {
      Alert.alert('Validation Error', firstError);
      return;
    }

    setSaving(true);
    try {
      await tenantSettingsService.updateSettings({
        awayMessage: {
          enabled,
          holidayMode,
          timezone,
          textMessage: textMessage.trim(),
          workingHours,
          automationId: selectedFlow?._id || null,
          automationName: selectedFlow?.name || null,
        },
      });
      showToast('Away Message settings saved');
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err?.response?.data?.message || err?.message || 'Unable to save away message settings.'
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
          <Text style={styles.headerTitle}>Away Message</Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            Auto-reply outside working hours or on holidays
          </Text>
        </View>
        <TouchableOpacity
          style={[styles.saveHeaderBtn, saving && { opacity: 0.7 }]}
          onPress={handleSave}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.saveHeaderBtnText}>Save</Text>
          )}
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#00B67A" style={{ marginTop: 60 }} />
      ) : (
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {/* Enable Away Message */}
          <View style={styles.toggleCard}>
            <View style={styles.iconBox}>
              <Ionicons name="moon-outline" size={18} color="#D97706" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.toggleTitle}>Enable Away Message</Text>
              <Text style={styles.toggleSub}>
                Automatically reply when your team is offline.
              </Text>
            </View>
            <Switch
              value={enabled}
              onValueChange={setEnabled}
              trackColor={{ false: '#CBD5E1', true: '#86EFAC' }}
              thumbColor={enabled ? '#00875A' : '#FFFFFF'}
            />
          </View>

          {/* Holiday Mode & Timezone */}
          <Text style={styles.sectionTitle}>Schedule & Holiday Mode</Text>
          <View style={styles.card}>
            <View style={styles.holidayRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.toggleTitle}>Holiday Mode</Text>
                <Text style={styles.toggleSub}>
                  Always send away message regardless of working hours
                </Text>
              </View>
              <Switch
                value={holidayMode}
                onValueChange={setHolidayMode}
                trackColor={{ false: '#CBD5E1', true: '#FCD34D' }}
                thumbColor={holidayMode ? '#D97706' : '#FFFFFF'}
              />
            </View>

            <Text style={styles.fieldLabel}>Timezone</Text>
            <TouchableOpacity style={styles.dropdownBtn} onPress={() => setShowTzModal(true)}>
              <Text style={styles.dropdownText}>{timezone}</Text>
              <Ionicons name="chevron-down" size={16} color="#64748B" />
            </TouchableOpacity>

            <Text style={[styles.fieldLabel, { marginTop: 12 }]}>Working Hours</Text>
            {DAYS.map((day) => {
              const cfg = workingHours[day] || { open: false, start: '09:00', end: '18:00' };
              return (
                <View key={day} style={styles.dayRow}>
                  <TouchableOpacity
                    style={styles.dayToggle}
                    onPress={() => toggleDayOpen(day)}
                  >
                    <Ionicons
                      name={cfg.open ? 'checkbox' : 'square-outline'}
                      size={18}
                      color={cfg.open ? '#00B67A' : '#94A3B8'}
                    />
                    <Text style={styles.dayName}>{day.slice(0, 3)}</Text>
                  </TouchableOpacity>
                  {cfg.open ? (
                    <View style={styles.timePair}>
                      <TextInput
                        style={styles.timeInput}
                        value={cfg.start}
                        onChangeText={(v) => updateDayTime(day, 'start', v)}
                        maxLength={5}
                      />
                      <Text style={styles.timeSep}>–</Text>
                      <TextInput
                        style={styles.timeInput}
                        value={cfg.end}
                        onChangeText={(v) => updateDayTime(day, 'end', v)}
                        maxLength={5}
                      />
                    </View>
                  ) : (
                    <Text style={styles.closedText}>Closed (Away active)</Text>
                  )}
                </View>
              );
            })}
          </View>

          {/* Default Away Text */}
          <Text style={styles.sectionTitle}>Default Away Message</Text>
          <View style={styles.card}>
            <TextInput
              style={styles.textArea}
              value={textMessage}
              onChangeText={setTextMessage}
              placeholder="Enter away message..."
              placeholderTextColor="#94A3B8"
              multiline
              maxLength={1024}
              textAlignVertical="top"
            />
            <View style={styles.waBox}>
              <Text style={styles.waHeaderText}>WhatsApp Preview</Text>
              <View style={styles.waBubble}>
                <Text style={styles.waBubbleText}>{textMessage || DEFAULT_AWAY_MSG}</Text>
              </View>
            </View>
          </View>

          {/* Optional Chatbot Flow */}
          <Text style={styles.sectionTitle}>Or Link a Chatbot Flow (Optional)</Text>
          <View style={styles.card}>
            {selectedFlow ? (
              <View style={styles.linkedBox}>
                <Text style={styles.linkedName}>{selectedFlow.name}</Text>
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <TouchableOpacity
                    onPress={() =>
                      navigation.navigate('SelectChatbotFlow', {
                        selectedFlowId: selectedFlow._id,
                        returnTo: 'AwayMessageSettings',
                      })
                    }
                  >
                    <Text style={styles.linkAction}>Switch</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setSelectedFlow(null)}>
                    <Text style={[styles.linkAction, { color: '#EF4444' }]}>Remove</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <TouchableOpacity
                style={styles.selectFlowBtn}
                onPress={() =>
                  navigation.navigate('SelectChatbotFlow', {
                    selectedFlowId: null,
                    returnTo: 'AwayMessageSettings',
                  })
                }
              >
                <Ionicons name="git-branch-outline" size={16} color="#334155" />
                <Text style={styles.selectFlowText}>Select Chatbot Flow</Text>
              </TouchableOpacity>
            )}
          </View>
        </ScrollView>
      )}

      {/* Timezone Modal */}
      <Modal visible={showTzModal} transparent animationType="fade" onRequestClose={() => setShowTzModal(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowTzModal(false)}>
          <View style={styles.tzSheet}>
            <Text style={styles.tzTitle}>Select Timezone</Text>
            {TIMEZONES.map((tz) => (
              <TouchableOpacity
                key={tz}
                style={styles.tzRow}
                onPress={() => {
                  setTimezone(tz);
                  setShowTzModal(false);
                }}
              >
                <Text style={[styles.tzText, timezone === tz && { color: '#00875A', fontWeight: '700' }]}>
                  {tz}
                </Text>
                {timezone === tz && <Ionicons name="checkmark" size={18} color="#00B67A" />}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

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
  saveHeaderBtn: { backgroundColor: '#00B67A', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  saveHeaderBtnText: { fontSize: 12.5, fontWeight: '700', color: '#FFFFFF' },
  body: { padding: 16, paddingBottom: 60 },
  toggleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 14,
    gap: 10,
    marginBottom: 16,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  toggleSub: { fontSize: 11.5, color: '#64748B', marginTop: 2 },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginBottom: 8 },
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
  },
  holidayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 12,
    marginBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 6 },
  dropdownBtn: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  dropdownText: { fontSize: 13, fontWeight: '600', color: '#0F172A' },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  dayToggle: { flexDirection: 'row', alignItems: 'center', gap: 8, width: 80 },
  dayName: { fontSize: 13, fontWeight: '600', color: '#0F172A' },
  timePair: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  timeInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: 12,
    color: '#0F172A',
    minWidth: 54,
    textAlign: 'center',
  },
  timeSep: { color: '#64748B', fontWeight: '700' },
  closedText: { fontSize: 12, color: '#94A3B8', fontStyle: 'italic' },
  textArea: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    minHeight: 90,
    fontSize: 13.5,
    color: '#0F172A',
    marginBottom: 10,
  },
  waBox: {
    backgroundColor: '#E7F5EC',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 12,
    padding: 10,
  },
  waHeaderText: { fontSize: 11, fontWeight: '700', color: '#00875A', marginBottom: 6 },
  waBubble: { backgroundColor: '#FFFFFF', borderRadius: 10, padding: 10 },
  waBubbleText: { fontSize: 12.5, color: '#0F172A', lineHeight: 18 },
  linkedBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  linkedName: { fontSize: 13.5, fontWeight: '700', color: '#0F172A' },
  linkAction: { fontSize: 12.5, fontWeight: '700', color: '#00875A' },
  selectFlowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingVertical: 11,
  },
  selectFlowText: { fontSize: 13, fontWeight: '700', color: '#334155' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' },
  tzSheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 32 },
  tzTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A', marginBottom: 10 },
  tzRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  tzText: { fontSize: 14, color: '#334155' },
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
