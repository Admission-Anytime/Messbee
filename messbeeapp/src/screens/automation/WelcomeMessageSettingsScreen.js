import React, { useState, useEffect } from 'react';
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
import { tenantSettingsService } from '../../services/api';
import { validateForm } from '../../utils/validation';

const DEFAULT_MSG = 'Welcome! How can we help you today?';

export default function WelcomeMessageSettingsScreen({ navigation, route }) {
  const initialConfig = route?.params?.welcomeConfig || {};
  const initialFlow = route?.params?.linkedFlow || null;

  const [enabled, setEnabled] = useState(!!initialConfig.enabled);
  const [textMessage, setTextMessage] = useState(initialConfig.textMessage || DEFAULT_MSG);
  const [selectedFlow, setSelectedFlow] = useState(
    initialFlow ||
      (initialConfig.automationId
        ? { _id: initialConfig.automationId, name: initialConfig.automationName || 'Linked Flow' }
        : null)
  );
  const [saving, setSaving] = useState(false);
  const [showRemoveModal, setShowRemoveModal] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  useEffect(() => {
    if (route?.params?.pickedFlow) {
      setSelectedFlow(route.params.pickedFlow);
      showToast('Chatbot flow selected');
    }
  }, [route?.params?.pickedFlow]);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2400);
  };

  const appendVar = (token) => {
    setTextMessage((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${token}`);
  };

  const handleSave = async () => {
    const { isValid, firstError } = validateForm({
      textMessage: { value: textMessage, required: true, minLength: 2, label: 'Welcome Message' },
    });
    if (!isValid) {
      Alert.alert('Validation Error', firstError);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        welcomeMessage: {
          enabled,
          textMessage: textMessage.trim(),
          automationId: selectedFlow?._id || null,
          automationName: selectedFlow?.name || null,
        },
      };
      await tenantSettingsService.updateSettings(payload);
      showToast('Welcome Message changes saved');
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err?.response?.data?.message || err?.message || 'Unable to save welcome message settings.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveFlow = () => {
    setSelectedFlow(null);
    setShowRemoveModal(false);
    showToast('Chatbot flow removed');
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />

      {/* Header with Save Changes */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Welcome Message</Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            Greet new customers the instant they message you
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
            <Text style={styles.saveHeaderBtnText}>Save Changes</Text>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {/* Enable Toggle Card */}
        <View style={styles.toggleCard}>
          <View style={styles.toggleIconBox}>
            <Ionicons name="chatbubble-ellipses-outline" size={18} color="#00875A" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.toggleTitle}>Enable Welcome Message</Text>
            <Text style={styles.toggleSub}>
              Automatically greet new contacts on their first message.
            </Text>
          </View>
          <Switch
            value={enabled}
            onValueChange={setEnabled}
            trackColor={{ false: '#CBD5E1', true: '#86EFAC' }}
            thumbColor={enabled ? '#00875A' : '#FFFFFF'}
          />
        </View>

        {/* Disabled Warning Banner */}
        {!enabled && (
          <View style={styles.warnBanner}>
            <Ionicons name="information-circle" size={18} color="#B45309" />
            <View style={{ flex: 1 }}>
              <Text style={styles.warnTitle}>Welcome Message is disabled</Text>
              <Text style={styles.warnSub}>
                Turn it on above to send this greeting automatically to new contacts.
              </Text>
            </View>
          </View>
        )}

        {/* Default Welcome Text Section */}
        <Text style={styles.sectionTitle}>Default Welcome Text</Text>
        <View style={styles.card}>
          <Text style={styles.cardHelp}>
            Sent instantly to new customers or greeting keywords if no custom flow is linked.
          </Text>
          <Text style={styles.fieldLabel}>Message</Text>
          <TextInput
            style={styles.textArea}
            value={textMessage}
            onChangeText={setTextMessage}
            placeholder="Welcome! How can we help you today?"
            placeholderTextColor="#94A3B8"
            maxLength={1024}
            multiline
            textAlignVertical="top"
          />

          <View style={styles.varRow}>
            <View style={styles.varChips}>
              <TouchableOpacity style={styles.varChip} onPress={() => appendVar('{{name}}')}>
                <Text style={styles.varChipText}>+ First Name</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.varChip} onPress={() => appendVar('{{time}}')}>
                <Text style={styles.varChipText}>+ Time</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.charCount}>{textMessage.length}/1024</Text>
          </View>

          {/* Live WhatsApp Preview */}
          <View style={styles.waBox}>
            <View style={styles.waHeader}>
              <Ionicons name="chatbubble" size={13} color="#00875A" />
              <Text style={styles.waHeaderText}>MessBee</Text>
            </View>
            <View style={styles.waBubble}>
              <Text style={styles.waBubbleText}>{textMessage || DEFAULT_MSG}</Text>
              <Text style={styles.waTime}>10:42 AM ✓✓</Text>
            </View>
          </View>
        </View>

        {/* Or Choose a Chatbot Flow (Optional) */}
        <Text style={styles.sectionTitle}>Or Choose a Chatbot Flow (Optional)</Text>
        <View style={styles.card}>
          <Text style={styles.cardHelp}>
            If selected, this chatbot flow will execute instead of the default text message.
          </Text>

          {selectedFlow ? (
            <View style={styles.linkedFlowBox}>
              <View style={styles.linkedFlowTop}>
                <View style={styles.linkedIcon}>
                  <Ionicons name="git-branch-outline" size={18} color="#00875A" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.linkedTag}>SELECTED CHATBOT FLOW</Text>
                  <Text style={styles.linkedName}>{selectedFlow.name}</Text>
                </View>
              </View>

              <View style={styles.linkedActions}>
                <TouchableOpacity
                  style={styles.linkedActionBtn}
                  onPress={() =>
                    navigation.navigate('SelectChatbotFlow', {
                      selectedFlowId: selectedFlow._id,
                      returnTo: 'WelcomeMessageSettings',
                    })
                  }
                >
                  <Ionicons name="swap-horizontal-outline" size={14} color="#334155" />
                  <Text style={styles.linkedActionText}>Switch Flow</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.linkedActionBtn}
                  onPress={() =>
                    navigation.navigate('WelcomeFlowPreview', {
                      flow: selectedFlow,
                      welcomeConfig: { enabled, textMessage },
                    })
                  }
                >
                  <Ionicons name="eye-outline" size={14} color="#00875A" />
                  <Text style={[styles.linkedActionText, { color: '#00875A' }]}>Preview</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.linkedActionBtn}
                  onPress={() => setShowRemoveModal(true)}
                >
                  <Ionicons name="trash-outline" size={14} color="#EF4444" />
                  <Text style={[styles.linkedActionText, { color: '#EF4444' }]}>Remove</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View>
              <View style={styles.noneFlowBox}>
                <View style={styles.noneIcon}>
                  <Ionicons name="chatbubble-outline" size={16} color="#64748B" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.linkedTag}>SELECTED CHATBOT FLOW</Text>
                  <Text style={styles.noneText}>None (Using Default Text Above)</Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.selectFlowBtn}
                onPress={() =>
                  navigation.navigate('SelectChatbotFlow', {
                    selectedFlowId: null,
                    returnTo: 'WelcomeMessageSettings',
                  })
                }
              >
                <Ionicons name="search-outline" size={16} color="#334155" />
                <Text style={styles.selectFlowBtnText}>Select Flow</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Remove Chatbot Flow Confirmation Modal */}
      <Modal
        visible={showRemoveModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowRemoveModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Remove chatbot flow?</Text>
              <TouchableOpacity onPress={() => setShowRemoveModal(false)}>
                <Ionicons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalDesc}>
              The default welcome text message will be used instead when new contacts message you.
            </Text>
            <View style={styles.modalBtns}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setShowRemoveModal(false)}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.removeBtn} onPress={handleRemoveFlow}>
                <Text style={styles.removeBtnText}>Remove flow</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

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
  saveHeaderBtn: {
    backgroundColor: '#00B67A',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  saveHeaderBtnText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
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
  toggleIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#EDF9F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  toggleSub: { fontSize: 11.5, color: '#64748B', marginTop: 2 },
  warnBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  warnTitle: { fontSize: 12.5, fontWeight: '700', color: '#92400E' },
  warnSub: { fontSize: 11.5, color: '#B45309', marginTop: 2 },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginBottom: 8 },
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 14,
    marginBottom: 18,
  },
  cardHelp: { fontSize: 12, color: '#64748B', marginBottom: 10, lineHeight: 17 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 6 },
  textArea: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    minHeight: 96,
    fontSize: 13.5,
    color: '#0F172A',
  },
  varRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 12,
  },
  varChips: { flexDirection: 'row', gap: 8 },
  varChip: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  varChipText: { fontSize: 11, fontWeight: '700', color: '#334155' },
  charCount: { fontSize: 11, color: '#94A3B8' },
  waBox: {
    backgroundColor: '#E7F5EC',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 14,
    padding: 12,
  },
  waHeader: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 8 },
  waHeaderText: { fontSize: 12, fontWeight: '700', color: '#00875A' },
  waBubble: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 10,
    alignSelf: 'flex-start',
    maxWidth: '90%',
  },
  waBubbleText: { fontSize: 13, color: '#0F172A', lineHeight: 18 },
  waTime: { fontSize: 10, color: '#94A3B8', textAlign: 'right', marginTop: 4 },
  noneFlowBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  noneIcon: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkedTag: { fontSize: 10, fontWeight: '800', color: '#94A3B8', letterSpacing: 0.5 },
  noneText: { fontSize: 13, fontWeight: '600', color: '#475569', marginTop: 2 },
  selectFlowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingVertical: 11,
    backgroundColor: '#FFFFFF',
  },
  selectFlowBtnText: { fontSize: 13, fontWeight: '700', color: '#334155' },
  linkedFlowBox: {
    backgroundColor: '#EDF9F2',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    padding: 12,
  },
  linkedFlowTop: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  linkedIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkedName: { fontSize: 14, fontWeight: '700', color: '#0F172A', marginTop: 2 },
  linkedActions: { flexDirection: 'row', justifyContent: 'space-around', borderTopWidth: 1, borderTopColor: '#BBF7D0', paddingTop: 10 },
  linkedActionBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  linkedActionText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  modalTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  modalDesc: { fontSize: 13, color: '#64748B', lineHeight: 19, marginBottom: 16 },
  modalBtns: { flexDirection: 'row', gap: 10 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  cancelBtnText: { fontSize: 13, fontWeight: '700', color: '#334155' },
  removeBtn: {
    flex: 1.2,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#EF4444',
    alignItems: 'center',
  },
  removeBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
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
