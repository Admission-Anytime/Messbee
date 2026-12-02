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
import { tenantSettingsService, automationService } from '../../services/api';
import { validateForm } from '../../utils/validation';

const DEFAULT_FALLBACK_MSG =
  "Sorry, I didn't quite catch that. A team member will assist you shortly!";

export default function FallbackMessageSettingsScreen({ navigation, route }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [textMessage, setTextMessage] = useState(DEFAULT_FALLBACK_MSG);
  const [selectedFlow, setSelectedFlow] = useState(null);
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
      const fb = settings?.fallbackMessage || {};
      setEnabled(!!fb.enabled);
      if (fb.textMessage) setTextMessage(fb.textMessage);
      if (fb.automationId && Array.isArray(flows)) {
        const found = flows.find((f) => f._id === fb.automationId) || null;
        setSelectedFlow(found || { _id: fb.automationId, name: fb.automationName || 'Linked Flow' });
      }
    } catch (err) {
      console.warn('FallbackMessage load error:', err.message);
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

  const handleSave = async () => {
    const { isValid, firstError } = validateForm({
      textMessage: { value: textMessage, required: true, minLength: 2, label: 'Fallback Message' },
    });
    if (!isValid) {
      Alert.alert('Validation Error', firstError);
      return;
    }

    setSaving(true);
    try {
      await tenantSettingsService.updateSettings({
        fallbackMessage: {
          enabled,
          textMessage: textMessage.trim(),
          automationId: selectedFlow?._id || null,
          automationName: selectedFlow?.name || null,
        },
      });
      showToast('Fallback Message settings saved');
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err?.response?.data?.message || err?.message || 'Unable to save fallback settings.'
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
          <Text style={styles.headerTitle}>Fallback Message</Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            Sent when no keyword or flow matches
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
          {/* Enable Card */}
          <View style={styles.toggleCard}>
            <View style={styles.iconBox}>
              <Ionicons name="help-circle-outline" size={20} color="#7C3AED" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.toggleTitle}>Enable Fallback Message</Text>
              <Text style={styles.toggleSub}>
                Reply automatically when incoming messages don't match any trigger.
              </Text>
            </View>
            <Switch
              value={enabled}
              onValueChange={setEnabled}
              trackColor={{ false: '#CBD5E1', true: '#86EFAC' }}
              thumbColor={enabled ? '#00875A' : '#FFFFFF'}
            />
          </View>

          {!enabled && (
            <View style={styles.warnBanner}>
              <Ionicons name="information-circle" size={18} color="#B45309" />
              <Text style={styles.warnText}>
                Fallback Message is disabled. Unmatched messages will go directly to Inbox.
              </Text>
            </View>
          )}

          {/* Default Fallback Text */}
          <Text style={styles.sectionTitle}>Default Fallback Text</Text>
          <View style={styles.card}>
            <TextInput
              style={styles.textArea}
              value={textMessage}
              onChangeText={setTextMessage}
              placeholder="Enter fallback message..."
              placeholderTextColor="#94A3B8"
              multiline
              maxLength={1024}
              textAlignVertical="top"
            />
            <View style={styles.waBox}>
              <Text style={styles.waHeaderText}>WhatsApp Preview</Text>
              <View style={styles.waBubble}>
                <Text style={styles.waBubbleText}>{textMessage || DEFAULT_FALLBACK_MSG}</Text>
              </View>
            </View>
          </View>

          {/* Optional Chatbot Flow */}
          <Text style={styles.sectionTitle}>Or Trigger a Fallback Flow (Optional)</Text>
          <View style={styles.card}>
            {selectedFlow ? (
              <View style={styles.linkedBox}>
                <Text style={styles.linkedName}>{selectedFlow.name}</Text>
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <TouchableOpacity
                    onPress={() =>
                      navigation.navigate('SelectChatbotFlow', {
                        selectedFlowId: selectedFlow._id,
                        returnTo: 'FallbackMessageSettings',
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
                    returnTo: 'FallbackMessageSettings',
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
    marginBottom: 14,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#F3E8FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  toggleSub: { fontSize: 11.5, color: '#64748B', marginTop: 2 },
  warnBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  warnText: { fontSize: 12, color: '#92400E', flex: 1 },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginBottom: 8 },
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
  },
  textArea: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    minHeight: 96,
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
