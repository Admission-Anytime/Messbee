import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { getNodeVisualMeta, getNodeSummary } from './automationHelpers';

export default function WelcomeFlowPreviewScreen({ navigation, route }) {
  const { flow, welcomeConfig } = route?.params || {};
  const isCustomFlow = !!flow && Array.isArray(flow.nodes) && flow.nodes.length > 0;

  const title = isCustomFlow ? flow.name : 'Default Welcome Message';
  const isActive = isCustomFlow
    ? flow.isActive !== false
    : !!welcomeConfig?.enabled;

  const messageNodes = isCustomFlow
    ? flow.nodes.filter((n) => n.type === 'messageNode' || n.type === 'interactiveNode')
    : [];

  const steps = isCustomFlow
    ? flow.nodes.map((n, idx) => ({
        id: n.id || String(idx),
        title: n.data?.label || `Step ${idx + 1}`,
        subtitle: getNodeSummary(n),
        meta: getNodeVisualMeta(n),
      }))
    : [
        {
          id: 'step_1',
          title: 'Trigger: New Contact',
          subtitle: 'First incoming WhatsApp message from contact',
          meta: { icon: 'flash-outline', color: '#00B67A', bg: '#EDF9F2' },
        },
        {
          id: 'step_2',
          title: 'Send Welcome Message',
          subtitle: welcomeConfig?.textMessage || 'Welcome! How can we help you today?',
          meta: { icon: 'chatbubble-ellipses-outline', color: '#3B82F6', bg: '#EFF6FF' },
        },
      ];

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Flow Preview</Text>
          <Text style={styles.headerSub}>Preview how new contacts experience this flow</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {/* Top Flow Summary Card */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryIconBox}>
            <Ionicons name="git-branch-outline" size={20} color="#00875A" />
          </View>
          <View style={{ flex: 1 }}>
            <View style={[styles.statusBadge, !isActive && styles.statusBadgeDraft]}>
              <Text style={[styles.statusText, !isActive && styles.statusTextDraft]}>
                {isActive ? 'Active' : 'Paused'}
              </Text>
            </View>
            <Text style={styles.flowTitle}>{title}</Text>
          </View>
        </View>

        {/* Conversation Preview */}
        <Text style={styles.sectionTitle}>Conversation preview</Text>
        <View style={styles.chatCanvas}>
          <View style={styles.todayPill}>
            <Text style={styles.todayText}>Today, 10:42 AM • New Conversation</Text>
          </View>

          {/* Customer Incoming Bubble */}
          <View style={styles.customerBubble}>
            <Text style={styles.bubbleText}>Hi! I would like to know more about your services.</Text>
            <Text style={styles.bubbleTime}>10:42 AM</Text>
          </View>

          {/* Bot Replies */}
          {isCustomFlow && messageNodes.length > 0 ? (
            messageNodes.map((mNode) => (
              <View key={mNode.id} style={{ alignItems: 'flex-start', marginBottom: 8 }}>
                <View style={styles.botBubble}>
                  <Text style={styles.bubbleText}>
                    {mNode.data?.text || 'Automated reply message'}
                  </Text>
                  <Text style={styles.bubbleTime}>10:42 AM ✓✓</Text>
                </View>
                {Array.isArray(mNode.data?.buttons) && mNode.data.buttons.length > 0 && (
                  <View style={styles.replyBtnsWrap}>
                    {mNode.data.buttons.map((b, i) => (
                      <View key={b.id || i} style={styles.replyBtn}>
                        <Text style={styles.replyBtnText}>{b.title}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            ))
          ) : (
            <View style={styles.botBubble}>
              <Text style={styles.bubbleText}>
                {welcomeConfig?.textMessage || 'Welcome! How can we help you today?'}
              </Text>
              <Text style={styles.bubbleTime}>10:42 AM ✓✓</Text>
            </View>
          )}
        </View>

        {/* Flow Steps */}
        <Text style={styles.sectionTitle}>Flow steps</Text>
        <View style={styles.stepsCard}>
          {steps.map((s, idx) => (
            <View
              key={s.id}
              style={[styles.stepRow, idx < steps.length - 1 && styles.stepBorder]}
            >
              <View style={[styles.stepIcon, { backgroundColor: s.meta.bg }]}>
                <Ionicons name={s.meta.icon} size={17} color={s.meta.color} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.stepTitle}>{s.title}</Text>
                <Text style={styles.stepSub} numberOfLines={2}>{s.subtitle}</Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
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
  headerTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  headerSub: { fontSize: 11.5, color: '#64748B', marginTop: 1 },
  body: { padding: 16, paddingBottom: 40 },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 14,
    marginBottom: 20,
  },
  summaryIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#EDF9F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    marginBottom: 4,
  },
  statusBadgeDraft: { backgroundColor: '#F1F5F9' },
  statusText: { fontSize: 10.5, fontWeight: '700', color: '#15803D' },
  statusTextDraft: { color: '#64748B' },
  flowTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginBottom: 8 },
  chatCanvas: {
    backgroundColor: '#E7F5EC',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 16,
    padding: 14,
    marginBottom: 20,
    gap: 10,
  },
  todayPill: {
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 4,
  },
  todayText: { fontSize: 10.5, fontWeight: '600', color: '#64748B' },
  customerBubble: {
    alignSelf: 'flex-end',
    backgroundColor: '#DCFCE7',
    borderRadius: 12,
    padding: 10,
    maxWidth: '82%',
  },
  botBubble: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 10,
    maxWidth: '85%',
  },
  bubbleText: { fontSize: 13, color: '#0F172A', lineHeight: 18 },
  bubbleTime: { fontSize: 10, color: '#94A3B8', textAlign: 'right', marginTop: 3 },
  replyBtnsWrap: { marginTop: 5, gap: 4, width: '78%' },
  replyBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  replyBtnText: { fontSize: 12, fontWeight: '700', color: '#0284C7' },
  stepsCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 14,
  },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  stepBorder: { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  stepIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepTitle: { fontSize: 13.5, fontWeight: '700', color: '#0F172A' },
  stepSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
});
