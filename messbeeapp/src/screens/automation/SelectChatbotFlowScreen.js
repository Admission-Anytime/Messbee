import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { automationService } from '../../services/api';

export default function SelectChatbotFlowScreen({ navigation, route }) {
  const initialSelectedId = route?.params?.selectedFlowId || null;
  const [flows, setFlows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFlow, setSelectedFlow] = useState(null);

  useEffect(() => {
    let mounted = true;
    automationService
      .getAutomations()
      .then((list) => {
        if (!mounted) return;
        const arr = Array.isArray(list) ? list : [];
        setFlows(arr);
        if (initialSelectedId) {
          const found = arr.find((f) => f._id === initialSelectedId) || null;
          setSelectedFlow(found);
        }
      })
      .catch(() => {
        if (mounted) setFlows([]);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [initialSelectedId]);

  const filteredFlows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return flows;
    return flows.filter(
      (f) =>
        String(f.name || '').toLowerCase().includes(q) ||
        String(f.description || '').toLowerCase().includes(q)
    );
  }, [flows, searchQuery]);

  const handleConfirm = () => {
    if (!selectedFlow) return;
    navigation.navigate({
      name: route?.params?.returnTo || 'WelcomeMessageSettings',
      params: { pickedFlow: selectedFlow },
      merge: true,
    });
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
          <Text style={styles.headerTitle}>Select Chatbot Flow</Text>
          <Text style={styles.headerSub}>Choose a flow to trigger for new contacts</Text>
        </View>
      </View>

      {/* Search & Count */}
      <View style={styles.searchSection}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={17} color="#94A3B8" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search chatbot flows..."
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={17} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>
        <View style={styles.countRow}>
          <Text style={styles.countText}>AVAILABLE FLOWS</Text>
          <Text style={styles.countBadge}>{filteredFlows.length} active flows</Text>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#00B67A" style={{ marginTop: 50 }} />
      ) : (
        <ScrollView contentContainerStyle={styles.listBody} showsVerticalScrollIndicator={false}>
          {filteredFlows.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="git-branch-outline" size={34} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No chatbot flows found</Text>
              <Text style={styles.emptySub}>
                Create an automation flow first in the Flow Builder to link it here.
              </Text>
            </View>
          ) : (
            filteredFlows.map((flow) => {
              const isSelected = selectedFlow?._id === flow._id;
              const nodeCount = Array.isArray(flow.nodes) ? flow.nodes.length : 0;
              const triggerText =
                Array.isArray(flow.triggers) && flow.triggers.length > 0
                  ? flow.triggers.map((t) => t.value || t.type).join(', ')
                  : `${nodeCount} steps`;

              return (
                <TouchableOpacity
                  key={flow._id}
                  style={[styles.flowCard, isSelected && styles.flowCardSelected]}
                  onPress={() => setSelectedFlow(flow)}
                  activeOpacity={0.85}
                >
                  <View style={styles.flowTopRow}>
                    <View style={[styles.flowIconBox, isSelected && styles.flowIconBoxSelected]}>
                      <Ionicons
                        name="git-branch-outline"
                        size={18}
                        color={isSelected ? '#00875A' : '#7C3AED'}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.flowName} numberOfLines={1}>{flow.name}</Text>
                      <Text style={styles.flowSub} numberOfLines={1}>
                        {flow.description || `Trigger: ${triggerText}`}
                      </Text>
                    </View>
                    {isSelected ? (
                      <Ionicons name="checkmark-circle" size={22} color="#00B67A" />
                    ) : (
                      <View style={styles.radioEmpty} />
                    )}
                  </View>

                  <View style={styles.flowBottomRow}>
                    <Text style={styles.flowMeta}>
                      {nodeCount} node{nodeCount === 1 ? '' : 's'}
                    </Text>
                    <View style={styles.flowBtnGroup}>
                      <TouchableOpacity
                        style={[styles.selectChipBtn, isSelected && styles.selectChipBtnActive]}
                        onPress={() => setSelectedFlow(flow)}
                      >
                        <Text style={[styles.selectChipText, isSelected && styles.selectChipTextActive]}>
                          {isSelected ? 'Selected ✓' : 'Select'}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.previewLinkBtn}
                        onPress={() => navigation.navigate('WelcomeFlowPreview', { flow })}
                      >
                        <Ionicons name="eye-outline" size={14} color="#00875A" />
                        <Text style={styles.previewLinkText}>Preview</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>
      )}

      {/* Sticky Bottom Select Flow CTA */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.selectBtn, !selectedFlow && styles.selectBtnDisabled]}
          onPress={handleConfirm}
          disabled={!selectedFlow}
          activeOpacity={0.85}
        >
          <Text style={styles.selectBtnText}>Select Flow</Text>
        </TouchableOpacity>
      </View>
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
  searchSection: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13.5, color: '#0F172A' },
  countRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 4,
  },
  countText: { fontSize: 11, fontWeight: '800', color: '#94A3B8', letterSpacing: 0.5 },
  countBadge: { fontSize: 11.5, fontWeight: '700', color: '#00875A' },
  listBody: { padding: 16, paddingBottom: 100 },
  emptyBox: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A', marginTop: 10 },
  emptySub: { fontSize: 12.5, color: '#64748B', textAlign: 'center', marginTop: 4, lineHeight: 18 },
  flowCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  flowCardSelected: {
    borderColor: '#00B67A',
    backgroundColor: '#F7FCF9',
    borderWidth: 1.5,
  },
  flowTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flowIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#F3E8FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  flowIconBoxSelected: { backgroundColor: '#EDF9F2' },
  flowName: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  flowSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  radioEmpty: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
  },
  flowBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  flowMeta: { fontSize: 11.5, fontWeight: '600', color: '#64748B' },
  flowBtnGroup: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  selectChipBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#F1F5F9',
  },
  selectChipBtnActive: { backgroundColor: '#DCFCE7' },
  selectChipText: { fontSize: 11.5, fontWeight: '700', color: '#475569' },
  selectChipTextActive: { color: '#15803D' },
  previewLinkBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  previewLinkText: { fontSize: 12, fontWeight: '700', color: '#00875A' },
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
  selectBtn: {
    backgroundColor: '#00B67A',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  selectBtnDisabled: { backgroundColor: '#CBD5E1' },
  selectBtnText: { fontSize: 14.5, fontWeight: '700', color: '#FFFFFF' },
});
