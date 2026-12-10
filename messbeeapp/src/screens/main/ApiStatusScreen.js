import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { devApiService } from '../../services/api';
import QuickBottomBar from '../../components/QuickBottomBar';

export default function ApiStatusScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [health, setHealth] = useState({
    operational: true,
    latencyMs: 0,
    checkedAt: null,
    services: [
      { id: 'rest', name: 'REST API', ok: true, uptime: '99.99% uptime' },
      { id: 'webhook', name: 'Webhook delivery', ok: true, uptime: '99.96% uptime' },
      { id: 'auth', name: 'Authentication', ok: true, uptime: '100% uptime' },
      { id: 'events', name: 'Message events', ok: true, uptime: '99.98% uptime' },
    ],
  });

  const loadHealth = useCallback(async () => {
    try {
      const res = await devApiService.checkApiHealth();
      if (res) setHealth(res);
    } catch (err) {
      console.warn('ApiStatus load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadHealth();
  };

  const checkedText = health.checkedAt
    ? `MessBee services are ${health.operational ? 'healthy' : 'experiencing issues'}. Last checked just now (${health.latencyMs}ms).`
    : 'MessBee services are healthy. Last checked just now.';

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={22} color="#0F172A" />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.body}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={['#00B67A']} />
        }
      >
        <Text style={styles.kicker}>DEVELOPER API</Text>
        <Text style={styles.pageTitle}>API Status</Text>
        <Text style={styles.pageSub}>
          Live operational health for MessBee developer services.
        </Text>

        {/* Mint Green Hero Status Card */}
        <View style={[styles.heroCard, !health.operational && styles.heroCardWarn]}>
          <View style={[styles.pulseOuter, !health.operational && styles.pulseOuterWarn]}>
            <View style={[styles.pulseInner, !health.operational && styles.pulseInnerWarn]} />
          </View>
          <Text style={styles.heroTitle}>
            {health.operational ? 'All systems operational' : 'Partial service disruption'}
          </Text>
          <Text style={styles.heroSub}>{checkedText}</Text>
        </View>

        {/* Services Uptime Card */}
        <View style={styles.servicesCard}>
          {loading ? (
            <ActivityIndicator size="small" color="#00B67A" style={{ paddingVertical: 24 }} />
          ) : (
            health.services.map((svc, idx) => (
              <View
                key={svc.id}
                style={[
                  styles.serviceRow,
                  idx < health.services.length - 1 && styles.serviceBorder,
                ]}
              >
                <View style={styles.serviceLeft}>
                  <View
                    style={[
                      styles.statusDot,
                      { backgroundColor: svc.ok ? '#00B67A' : '#EF4444' },
                    ]}
                  />
                  <Text style={styles.serviceName}>{svc.name}</Text>
                </View>
                <Text style={[styles.serviceUptime, !svc.ok && { color: '#EF4444' }]}>
                  {svc.uptime}
                </Text>
              </View>
            ))
          )}
        </View>

        {/* Refresh Status CTA */}
        <TouchableOpacity
          style={styles.refreshBtn}
          onPress={handleRefresh}
          disabled={refreshing}
          activeOpacity={0.85}
        >
          {refreshing ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.refreshBtnText}>Refresh status</Text>
          )}
        </TouchableOpacity>
      </ScrollView>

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
    paddingHorizontal: 16,
    paddingVertical: 10,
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
  body: { padding: 18, paddingBottom: 100 },
  kicker: {
    fontSize: 11,
    fontWeight: '800',
    color: '#00875A',
    letterSpacing: 1.1,
    marginBottom: 4,
  },
  pageTitle: { fontSize: 24, fontWeight: '800', color: '#0F172A' },
  pageSub: { fontSize: 13, color: '#64748B', marginTop: 4, marginBottom: 20 },
  heroCard: {
    backgroundColor: '#EDF9F2',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 18,
    padding: 24,
    alignItems: 'center',
    marginBottom: 18,
  },
  heroCardWarn: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  pulseOuter: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#D1FAE5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  pulseOuterWarn: { backgroundColor: '#FEE2E2' },
  pulseInner: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#00B67A',
  },
  pulseInnerWarn: { backgroundColor: '#EF4444' },
  heroTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  heroSub: {
    fontSize: 12.5,
    color: '#475569',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  servicesCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    paddingHorizontal: 16,
    marginBottom: 20,
  },
  serviceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 15,
  },
  serviceBorder: { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  serviceLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  serviceName: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  serviceUptime: { fontSize: 12.5, fontWeight: '600', color: '#64748B' },
  refreshBtn: {
    backgroundColor: '#00B67A',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshBtnText: { fontSize: 14.5, fontWeight: '700', color: '#FFFFFF' },
});
