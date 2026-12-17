import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Share,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const formatINR = (val) => `₹${Number(val || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

export default function BusinessHomeTab({
  navigation,
  refreshing,
  onRefresh,
  dashboardStats,
  salesCount,
  purchasesCount,
  productsCount,
  lowStockCount,
  outOfStockCount,
  warehousesCount,
  networkProfile,
  businessSettings,
  selectedBranch,
  onOpenNetwork,
  onOpenCreateBranch,
}) {
  const storeName = businessSettings?.companyName || 'MessBee Store';
  const catalogSlug = networkProfile?.networkId || storeName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const storeUrl = `https://tools.messbee.com/catalog/${catalogSlug || 'store'}`;

  const handleShareCatalog = async () => {
    try {
      await Share.share({
        message: `Check out ${storeName} digital catalog & order directly on MessBee:\n${storeUrl}`,
        title: `${storeName} Catalog`,
      });
    } catch (err) {
      Alert.alert('Share Failed', err?.message || 'Unable to share catalog link.');
    }
  };

  const quickActions = [
    { label: 'Inventory Master', icon: 'cube-outline', color: '#059669', bg: '#ECFDF5', route: 'Inventory' },
    { label: 'Sales Invoice', icon: 'receipt-outline', color: '#2563EB', bg: '#EFF6FF', route: 'CreateSalesInvoice' },
    { label: 'Purchase Bill', icon: 'cart-outline', color: '#7C3AED', bg: '#F5F3FF', route: 'CreatePurchaseBill' },
    { label: 'Stock Report', icon: 'bar-chart-outline', color: '#D97706', bg: '#FFFBEB', route: 'InventoryReport' },
    { label: 'GST Report', icon: 'document-text-outline', color: '#0D9488', bg: '#F0FDFA', route: 'GstReport' },
    { label: 'Billing Settings', icon: 'settings-outline', color: '#475569', bg: '#F1F5F9', route: 'BillingSettings' },
  ];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#10B981']} />}
    >
      {/* Hero Dark-Green Business OS Card (Matches Figma) */}
      <View style={styles.heroCard}>
        <View style={styles.heroBadge}>
          <View style={styles.heroDot} />
          <Text style={styles.heroBadgeText}>INDIA'S DIGITAL BUSINESS OPERATING SYSTEM</Text>
        </View>

        <Text style={styles.heroTitle}>
          Own Your Business.{'\n'}Own Your Customers.{'\n'}Own Your Future.
        </Text>

        <Text style={styles.heroSub}>
          Broadcast Smarter. Automate Faster. Grow Without Limits.{' '}
          <Text style={styles.heroBold}>Zero Commission.</Text>
        </Text>

        <TouchableOpacity style={styles.heroCta} onPress={() => navigation.navigate('BusinessCatalogShare')} activeOpacity={0.85}>
          <Ionicons name="link-outline" size={16} color="#064E3B" />
          <Text style={styles.heroCtaText}>Share Direct Catalog / Store Link</Text>
          <Ionicons name="arrow-forward" size={15} color="#064E3B" />
        </TouchableOpacity>

        {/* Bottom visual metric strip inside Hero */}
        <View style={styles.heroMetricsRow}>
          <View style={styles.heroMetricItem}>
            <Text style={styles.heroMetricVal}>{warehousesCount}</Text>
            <Text style={styles.heroMetricLbl}>Branches</Text>
          </View>
          <View style={styles.heroDivider} />
          <View style={styles.heroMetricItem}>
            <Text style={styles.heroMetricVal}>{productsCount}</Text>
            <Text style={styles.heroMetricLbl}>Products</Text>
          </View>
          <View style={styles.heroDivider} />
          <View style={styles.heroMetricItem}>
            <Text style={styles.heroMetricVal}>{salesCount + purchasesCount}</Text>
            <Text style={styles.heroMetricLbl}>Total Bills</Text>
          </View>
        </View>
      </View>

      {/* MessBee Network Card (Matches Figma) */}
      <View style={styles.networkCard}>
        <View style={styles.networkHeaderRow}>
          <View style={styles.networkLeft}>
            <View style={styles.networkIconBox}>
              <Ionicons name="swap-horizontal" size={20} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.networkEyebrow}>NETWORK &amp; BUSINESS OS</Text>
              <Text style={styles.networkTitle}>MessBee Network</Text>
            </View>
          </View>

          <TouchableOpacity style={styles.createIdBtn} onPress={onOpenNetwork} activeOpacity={0.85}>
            <Ionicons name={networkProfile?.networkId ? 'checkmark-circle' : 'add'} size={15} color="#0F172A" />
            <Text style={styles.createIdText}>
              {networkProfile?.networkId ? networkProfile.networkId : 'Create ID'}
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.networkDesc}>
          Connect accounts, turn sales into incoming purchases, and verify stock on arrival.
        </Text>
      </View>

      {/* Live Branch & Business Pulse KPIs */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>
          {selectedBranch ? `${selectedBranch.name} Pulse` : 'Business Pulse (Live)'}
        </Text>
        <TouchableOpacity onPress={onOpenCreateBranch}>
          <Text style={styles.sectionLink}>+ Add Branch</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.kpiGrid}>
        <TouchableOpacity
          style={[styles.kpiCard, { borderLeftColor: '#10B981' }]}
          activeOpacity={0.8}
          onPress={() => navigation.navigate('BusinessPulseAnalytics', { initialTab: 'revenue' })}
        >
          <Text style={styles.kpiLabel}>MONTHLY SALES</Text>
          <Text style={[styles.kpiValue, { color: '#059669' }]}>{formatINR(dashboardStats?.monthlySales)}</Text>
          <Text style={styles.kpiFoot}>{salesCount} invoices recorded</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.kpiCard, { borderLeftColor: '#3B82F6' }]}
          activeOpacity={0.8}
          onPress={() => navigation.navigate('BusinessPulseAnalytics', { initialTab: 'purchases' })}
        >
          <Text style={styles.kpiLabel}>MONTHLY PURCHASES</Text>
          <Text style={[styles.kpiValue, { color: '#2563EB' }]}>{formatINR(dashboardStats?.monthlyPurchases)}</Text>
          <Text style={styles.kpiFoot}>{purchasesCount} supplier bills</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.kpiCard, { borderLeftColor: '#0F172A' }]}
          activeOpacity={0.8}
          onPress={() => navigation.navigate('BusinessPulseAnalytics', { initialTab: 'revenue' })}
        >
          <Text style={styles.kpiLabel}>NET PROFIT</Text>
          <Text style={[styles.kpiValue, { color: '#0F172A' }]}>{formatINR(dashboardStats?.netProfit)}</Text>
          <Text style={styles.kpiFoot}>Live margin calculation</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.kpiCard, { borderLeftColor: outOfStockCount > 0 ? '#EF4444' : '#F59E0B' }]}
          activeOpacity={0.8}
          onPress={() => navigation.navigate('BusinessStockAudit')}
        >
          <Text style={styles.kpiLabel}>STOCK ALERTS</Text>
          <Text style={[styles.kpiValue, { color: outOfStockCount > 0 ? '#DC2626' : '#D97706' }]}>
            {lowStockCount + outOfStockCount}
          </Text>
          <Text style={styles.kpiFoot}>{lowStockCount} low · {outOfStockCount} out</Text>
        </TouchableOpacity>
      </View>

      {/* Quick Operations */}
      <Text style={[styles.sectionTitle, { marginTop: 18, marginBottom: 10 }]}>Quick Operations</Text>
      <View style={styles.actionsGrid}>
        {quickActions.map((act) => (
          <TouchableOpacity
            key={act.route}
            style={styles.actionTile}
            onPress={() => navigation.navigate(act.route)}
            activeOpacity={0.8}
          >
            <View style={[styles.actionIconWrap, { backgroundColor: act.bg }]}>
              <Ionicons name={act.icon} size={20} color={act.color} />
            </View>
            <Text style={styles.actionLabel} numberOfLines={2}>{act.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { padding: 16, paddingBottom: 110 },
  heroCard: {
    backgroundColor: '#0B3B28',
    borderRadius: 22,
    padding: 20,
    marginBottom: 14,
    shadowColor: '#064E3B',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 5,
  },
  heroBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginBottom: 14,
  },
  heroDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#FBBF24', marginRight: 6 },
  heroBadgeText: { fontSize: 10, fontWeight: '700', color: '#E2E8F0', letterSpacing: 0.6 },
  heroTitle: { fontSize: 25, fontWeight: '800', color: '#FFFFFF', lineHeight: 31, marginBottom: 10 },
  heroSub: { fontSize: 12.5, color: '#CBD5E1', lineHeight: 18, marginBottom: 16 },
  heroBold: { color: '#FFFFFF', fontWeight: '700' },
  heroCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#DCFCE7',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  heroCtaText: { fontSize: 13.5, fontWeight: '700', color: '#064E3B' },
  heroMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.14)',
  },
  heroMetricItem: { alignItems: 'center' },
  heroMetricVal: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  heroMetricLbl: { fontSize: 11, color: '#A7F3D0', fontWeight: '600', marginTop: 2 },
  heroDivider: { width: 1, height: 24, backgroundColor: 'rgba(255,255,255,0.18)' },
  networkCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 18,
  },
  networkHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  networkLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  networkIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#047857',
    alignItems: 'center',
    justifyContent: 'center',
  },
  networkEyebrow: { fontSize: 10, fontWeight: '700', color: '#64748B', letterSpacing: 0.7 },
  networkTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  createIdBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F59E0B',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  createIdText: { fontSize: 12, fontWeight: '800', color: '#0F172A' },
  networkDesc: { fontSize: 12.5, color: '#475569', marginTop: 10, lineHeight: 18 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  sectionLink: { fontSize: 12.5, fontWeight: '700', color: '#059669' },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '48.5%',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderLeftWidth: 4,
  },
  kpiLabel: { fontSize: 10, fontWeight: '700', color: '#64748B', letterSpacing: 0.5 },
  kpiValue: { fontSize: 19, fontWeight: '800', marginTop: 4 },
  kpiFoot: { fontSize: 11, color: '#94A3B8', marginTop: 4, fontWeight: '600' },
  actionsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  actionTile: {
    width: '31.5%',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  actionIconWrap: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  actionLabel: { fontSize: 11.5, fontWeight: '700', color: '#334155', textAlign: 'center' },
});
