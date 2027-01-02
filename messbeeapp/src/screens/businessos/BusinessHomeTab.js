import React, { useMemo, useRef } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const TOKENS = {
  forest: '#0f3d2e',
  forestDeep: '#09291f',
  ink: '#172a23',
  muted: '#50645a',
  surface: '#f6f8f7',
  line: '#e1e9e4',
  white: '#ffffff',
  mint: '#c5e8b7',
  mintBtn: '#d9f0cb',
  mintSoft: '#e8f3ee',
  gold: '#f3c969',
  amberBg: '#fef7e6',
  amberText: '#b45309',
  blueBg: '#eef4ff',
  blueText: '#2563eb',
  redBg: '#fef2f2',
  redText: '#dc2626',
};

const formatINR = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

const BUSINESS_APPS_9 = [
  { key: 'quick_bill', label: 'Quick Billing', icon: 'receipt-outline', bg: '#e8f3ee', color: '#0f3d2e' },
  { key: 'orders', label: 'Orders', icon: 'cube-outline', bg: '#eef4ff', color: '#2563eb' },
  { key: 'logistics', label: 'Logistics', icon: 'car-outline', bg: '#ecfeff', color: '#0f766e' },
  { key: 'payments', label: 'Payments', icon: 'wallet-outline', bg: '#fef7e6', color: '#b45309' },
  { key: 'returns', label: 'Returns', icon: 'refresh-outline', bg: '#fef2f2', color: '#dc2626' },
  { key: 'branches', label: 'Branches', icon: 'git-branch-outline', bg: '#f5f3ff', color: '#6d28d9' },
  { key: 'broadcast', label: 'Broadcast', icon: 'megaphone-outline', bg: '#fff7ed', color: '#c2410c' },
  { key: 'automation', label: 'Automation', icon: 'flash-outline', bg: '#ecfeff', color: '#0e7490' },
  { key: 'analytics', label: 'Analytics', icon: 'bar-chart-outline', bg: '#eef4ff', color: '#1d4ed8' },
];

const INDUSTRIES = [
  {
    key: 'manufacturer',
    title: 'Manufacturer & Factory',
    sub: 'Batch tracking, raw material alerts & B2B dispatch',
    icon: 'construct-outline',
    tool: 'Stock & Branch Transfer',
  },
  {
    key: 'distributor',
    title: 'Distributor & Wholesaler',
    sub: 'Tiered pricing, bulk orders & Khata collections',
    icon: 'layers-outline',
    tool: 'Quick Billing & POS',
  },
  {
    key: 'kirana',
    title: 'Kirana & Supermarket',
    sub: 'Barcode billing, low-stock alerts & UPI checkout',
    icon: 'cart-outline',
    tool: 'Quick Billing & POS',
  },
  {
    key: 'restaurant',
    title: 'Restaurant & Cloud Kitchen',
    sub: 'Fast order queue, daily stock & WhatsApp catalog',
    icon: 'restaurant-outline',
    tool: 'Order Processing',
  },
  {
    key: 'pharmacy',
    title: 'Pharmacy, Boutique, Gym & Clinic',
    sub: 'Expiry batches, customer follow-ups & receipts',
    icon: 'medkit-outline',
    tool: 'Automation & Feedback',
  },
];

export default function BusinessHomeTab({
  refreshing,
  onRefresh,
  selectedBranch,
  warehousesCount,
  products,
  sales,
  purchases,
  dashboardStats,
  networkId,
  onOpenNetworkWorkspace,
  onSwitchTab,
  onOpenShareCatalog,
  onOpenQuickBill,
  onOpenAddProduct,
  onOpenTransferStock,
  onOpenBulkEdit,
  onOpenEditProduct,
  onOpenProductDetails,
  onToggleProductActive,
  onOpenAppTile,
  onOpenIndustry,
  onOpenAiPartner,
}) {
  const todayLabel = useMemo(() => {
    return new Date().toLocaleDateString('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
  }, []);

  const totalSalesAmt = useMemo(() => {
    if (dashboardStats?.monthlySales !== undefined) return Number(dashboardStats.monthlySales || 0);
    return sales.reduce((acc, s) => acc + Number(s.grandTotal ?? s.totalAmount ?? 0), 0);
  }, [dashboardStats, sales]);

  const lowStockCount = useMemo(
    () =>
      products.filter((p) => {
        const qty = Number(p.stock ?? p.currentStock ?? 0);
        const min = Number(p.lowStockThreshold ?? p.minimumStock ?? 5);
        return qty > 0 && qty <= min;
      }).length,
    [products]
  );

  const pendingCount = useMemo(
    () =>
      sales.filter((s) => {
        const st = String(s.paymentStatus || '').toLowerCase();
        return st === 'unpaid' || st === 'pending' || st === 'partial' || st === 'partially_paid';
      }).length,
    [sales]
  );

  const skuPreview = useMemo(() => products.slice(0, 8), [products]);
  const industryScrollRef = useRef(null);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={TOKENS.forest} />}
      showsVerticalScrollIndicator={false}
    >
      {/* 1. Hero Banner Card */}
      <View style={styles.heroCard}>
        <View style={styles.heroPill}>
          <View style={styles.heroPillDot} />
          <Text style={styles.heroPillText}>INDIA&apos;S DIGITAL BUSINESS OPERATING SYSTEM</Text>
        </View>

        <Text style={styles.heroTitleWhite}>Own Your Business.</Text>
        <Text style={styles.heroTitleWhite}>Own Your Customers.</Text>
        <Text style={styles.heroTitleMint}>Own Your Future.</Text>

        <Text style={styles.heroSub}>
          Broadcast Smarter. Automate Faster. Grow Without Limits.{' '}
          <Text style={styles.heroSubGold}>Zero Commission.</Text>
        </Text>

        <TouchableOpacity style={styles.heroCta} onPress={onOpenShareCatalog} activeOpacity={0.85}>
          <Ionicons name="link-outline" size={16} color={TOKENS.forest} />
          <Text style={styles.heroCtaText}>Share Direct Catalog / Store Link</Text>
          <Ionicons name="arrow-forward" size={15} color={TOKENS.forest} />
        </TouchableOpacity>
      </View>

      {/* 1B. MessBee Network (+ Create ID) Card */}
      <TouchableOpacity
        style={{
          backgroundColor: '#eef6f1',
          borderRadius: 18,
          padding: 15,
          borderWidth: 1,
          borderColor: '#d7e8de',
        }}
        activeOpacity={0.85}
        onPress={onOpenNetworkWorkspace}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
            <View style={{ width: 38, height: 38, borderRadius: 11, backgroundColor: TOKENS.forest, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="swap-horizontal" size={18} color={TOKENS.white} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 9.5, fontWeight: '800', color: TOKENS.muted, letterSpacing: 0.7 }}>NETWORK &amp; BUSINESS OS</Text>
              <Text style={{ fontSize: 16, fontWeight: '900', color: TOKENS.ink }}>MessBee Network</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#f59e0b', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 }}>
            <Ionicons name={networkId ? 'checkmark-circle' : 'add'} size={15} color={TOKENS.ink} />
            <Text style={{ fontSize: 12.5, fontWeight: '800', color: TOKENS.ink }}>
              {networkId ? `@${networkId}` : 'Create ID'}
            </Text>
          </View>
        </View>
        <Text style={{ fontSize: 12, color: TOKENS.muted, marginTop: 8, lineHeight: 17 }}>
          Connect accounts, turn sales into incoming purchases, and verify stock on arrival.
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
          <Text style={{ fontSize: 11, fontWeight: '800', color: TOKENS.ink }}>
            Sale bill → Auto-purchase → Verification
          </Text>
          <View style={{ backgroundColor: '#fef3c7', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 }}>
            <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#92400e' }}>
              {purchases.filter((p) => String(p.status || '').toLowerCase() !== 'verified').length} awaiting &gt;
            </Text>
          </View>
        </View>
      </TouchableOpacity>

      {/* 2. Today's Live Business Pulse */}
      <View style={styles.pulseHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionTitle}>Today&apos;s Live Business Pulse</Text>
          <Text style={styles.sectionSub}>
            {selectedBranch ? selectedBranch.name : `All Branches (${warehousesCount})`} · Live workspace
          </Text>
        </View>
        <View style={styles.datePill}>
          <Ionicons name="calendar-outline" size={13} color={TOKENS.muted} />
          <Text style={styles.datePillText}>{todayLabel}</Text>
        </View>
      </View>

      <View style={styles.kpiGrid}>
        <TouchableOpacity
          style={styles.kpiCard}
          activeOpacity={0.82}
          onPress={() => onOpenAppTile('analytics')}
        >
          <View style={styles.kpiTop}>
            <View style={[styles.kpiIconBox, { backgroundColor: TOKENS.mintSoft }]}>
              <Ionicons name="trending-up-outline" size={17} color={TOKENS.forest} />
            </View>
            <Ionicons name="arrow-up-outline" size={14} color={TOKENS.muted} style={{ transform: [{ rotate: '45deg' }] }} />
          </View>
          <Text style={styles.kpiVal}>{formatINR(totalSalesAmt)}</Text>
          <Text style={styles.kpiLabel}>Total Sales</Text>
          <Text style={styles.kpiFoot}>Cash + UPI + B2B</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.kpiCard}
          activeOpacity={0.82}
          onPress={() => onSwitchTab('orders')}
        >
          <View style={styles.kpiTop}>
            <View style={[styles.kpiIconBox, { backgroundColor: TOKENS.blueBg }]}>
              <Ionicons name="cube-outline" size={17} color={TOKENS.blueText} />
            </View>
            <Ionicons name="arrow-up-outline" size={14} color={TOKENS.muted} style={{ transform: [{ rotate: '45deg' }] }} />
          </View>
          <Text style={styles.kpiVal}>{sales.length + purchases.length}</Text>
          <Text style={styles.kpiLabel}>Active Orders</Text>
          <Text style={styles.kpiFoot}>{sales.length} Sales · {purchases.length} Purchases</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.kpiCard}
          activeOpacity={0.82}
          onPress={() => onSwitchTab('products', { initialFilter: 'low' })}
        >
          <View style={styles.kpiTop}>
            <View style={[styles.kpiIconBox, { backgroundColor: TOKENS.amberBg }]}>
              <Ionicons name="alert-circle-outline" size={17} color={TOKENS.amberText} />
            </View>
            <Ionicons name="arrow-up-outline" size={14} color={TOKENS.muted} style={{ transform: [{ rotate: '45deg' }] }} />
          </View>
          <Text style={[styles.kpiVal, { color: TOKENS.amberText }]}>{lowStockCount} Items</Text>
          <Text style={styles.kpiLabel}>Low Stock / Material</Text>
          <Text style={styles.kpiFoot}>Review stock levels</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.kpiCard}
          activeOpacity={0.82}
          onPress={() => onOpenAppTile('returns')}
        >
          <View style={styles.kpiTop}>
            <View style={[styles.kpiIconBox, { backgroundColor: TOKENS.redBg }]}>
              <Ionicons name="refresh-circle-outline" size={17} color={TOKENS.redText} />
            </View>
            <Ionicons name="arrow-up-outline" size={14} color={TOKENS.muted} style={{ transform: [{ rotate: '45deg' }] }} />
          </View>
          <Text style={[styles.kpiVal, pendingCount > 0 && { color: TOKENS.redText }]}>{pendingCount}</Text>
          <Text style={styles.kpiLabel}>Pending / Action</Text>
          <Text style={[styles.kpiFoot, pendingCount > 0 && { color: TOKENS.redText }]}>
            {pendingCount > 0 ? 'Action required' : 'All settled'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* 3. Products, Stock & Branch Inventory (Inventory Command Center) */}
      <View style={styles.cmdCard}>
        <View style={styles.cmdHead}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cmdEyebrow}>INVENTORY COMMAND CENTER</Text>
            <View style={styles.cmdTitleRow}>
              <Text style={styles.cmdTitle}>Products &amp; Stock</Text>
              <View style={styles.skuCountPill}>
                <Text style={styles.skuCountText}>• {products.length} SKUs</Text>
              </View>
            </View>
          </View>
          <TouchableOpacity onPress={() => onSwitchTab('products')}>
            <Text style={styles.manageAllLink}>Manage All →</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.cmdBtnRow}>
          <TouchableOpacity style={styles.cmdPrimaryBtn} onPress={onOpenAddProduct}>
            <Ionicons name="add" size={15} color={TOKENS.white} />
            <Text style={styles.cmdPrimaryText}>Add Product / SKU</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.cmdOutlineBtn} onPress={onOpenTransferStock}>
            <Text style={styles.cmdOutlineText}>Transfer Stock</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.cmdOutlineBtn} onPress={onOpenBulkEdit}>
            <Text style={styles.cmdOutlineText}>Update Rates</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.skuControlsLbl}>SKU CONTROLS</Text>
        {skuPreview.length === 0 ? (
          <View style={styles.emptySkuBox}>
            <Text style={styles.emptySkuText}>No products yet. Tap + Add Product / SKU to begin.</Text>
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
            {skuPreview.map((p) => {
              const qty = Number(p.stock ?? p.currentStock ?? 0);
              const price = Number(p.price ?? p.sellingPrice ?? 0);
              const isActive = p.status !== 'inactive' && p.isActive !== false;
              return (
                <View key={p._id || p.id} style={styles.skuCard}>
                  <TouchableOpacity onPress={() => onOpenProductDetails && onOpenProductDetails(p)}>
                    <Text style={styles.skuName} numberOfLines={1}>{p.name}</Text>
                    <Text style={styles.skuMeta} numberOfLines={1}>
                      {formatINR(price)} · {p.sku ? `SKU ${p.sku}` : 'Standard'}
                    </Text>
                  </TouchableOpacity>
                  <View style={styles.branchStockPill}>
                    <Text style={styles.branchStockText}>
                      {selectedBranch ? selectedBranch.name : 'Stock'}: {qty}
                    </Text>
                  </View>
                  <View style={styles.skuFoot}>
                    <TouchableOpacity style={styles.editSkuBtn} onPress={() => onOpenEditProduct(p)}>
                      <Text style={styles.editSkuText}>Edit</Text>
                    </TouchableOpacity>
                    <Switch
                      value={isActive}
                      onValueChange={(val) => onToggleProductActive(p, val)}
                      trackColor={{ false: '#cbd5e1', true: TOKENS.mintSoft }}
                      thumbColor={isActive ? TOKENS.forest : '#94a3b8'}
                    />
                  </View>
                </View>
              );
            })}
          </ScrollView>
        )}
      </View>

      {/* 4. Run Your Entire Business (3x3 Grid) */}
      <View style={styles.sectionBlock}>
        <Text style={styles.sectionTitle}>Run Your Entire Business</Text>
        <Text style={styles.sectionSub}>From single shop to multi-branch manufacturing. Self-managed.</Text>
        <View style={styles.appsGrid}>
          {BUSINESS_APPS_9.map((app) => (
            <TouchableOpacity
              key={app.key}
              style={styles.appTile}
              activeOpacity={0.82}
              onPress={() => onOpenAppTile(app.key)}
            >
              <View style={[styles.appIconBox, { backgroundColor: app.bg }]}>
                <Ionicons name={app.icon} size={20} color={app.color} />
              </View>
              <Text style={styles.appTileLabel} numberOfLines={1}>{app.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* 5. Built for Every Independent Business */}
      <View style={styles.sectionBlock}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionTitle}>Built for Every Independent Business</Text>
            <Text style={styles.sectionSub}>Find the right tools for the way you work.</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <TouchableOpacity
              style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: TOKENS.line, backgroundColor: TOKENS.white, alignItems: 'center', justifyContent: 'center' }}
              onPress={() => industryScrollRef.current?.scrollTo({ x: 0, animated: true })}
            >
              <Ionicons name="chevron-back" size={14} color={TOKENS.ink} />
            </TouchableOpacity>
            <TouchableOpacity
              style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: TOKENS.line, backgroundColor: TOKENS.white, alignItems: 'center', justifyContent: 'center' }}
              onPress={() => industryScrollRef.current?.scrollToEnd({ animated: true })}
            >
              <Ionicons name="chevron-forward" size={14} color={TOKENS.ink} />
            </TouchableOpacity>
          </View>
        </View>
        <ScrollView ref={industryScrollRef} horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
          {INDUSTRIES.map((ind) => (
            <TouchableOpacity
              key={ind.key}
              style={styles.industryCard}
              activeOpacity={0.85}
              onPress={() => onOpenIndustry(ind)}
            >
              <View style={styles.industryTop}>
                <View style={styles.industryIcon}>
                  <Ionicons name={ind.icon} size={18} color={TOKENS.forest} />
                </View>
                <Ionicons name="arrow-up-outline" size={14} color={TOKENS.mint} style={{ transform: [{ rotate: '45deg' }] }} />
              </View>
              <Text style={styles.industryTitle}>{ind.title}</Text>
              <Text style={styles.industrySub} numberOfLines={2}>{ind.sub}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* 6. MessBee AI Business Partner */}
      <View style={styles.aiCard}>
        <View style={styles.aiBadge}>
          <Ionicons name="sparkles" size={13} color={TOKENS.gold} />
          <Text style={styles.aiBadgeText}>MESSBEE AI BUSINESS PARTNER</Text>
        </View>
        <Text style={styles.aiTitle}>Your 24/7 Digital Manager</Text>
        <Text style={styles.aiDesc}>
          Ask for branch comparisons, low-stock alerts, broadcast drafts, or daily revenue insights.
        </Text>
        <TouchableOpacity style={styles.aiBtn} onPress={() => onOpenAiPartner('')} activeOpacity={0.85}>
          <Text style={styles.aiBtnText}>Ask AI ✨</Text>
        </TouchableOpacity>
      </View>

      <View style={{ height: 105 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: TOKENS.surface },
  content: { padding: 16, gap: 16 },
  heroCard: {
    backgroundColor: TOKENS.forest,
    borderRadius: 22,
    padding: 20,
  },
  heroPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginBottom: 14,
  },
  heroPillDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: TOKENS.gold },
  heroPillText: { fontSize: 9.5, fontWeight: '800', color: '#E2EFE7', letterSpacing: 0.7 },
  heroTitleWhite: { fontSize: 23, fontWeight: '900', color: TOKENS.white, lineHeight: 29 },
  heroTitleMint: { fontSize: 23, fontWeight: '900', color: TOKENS.mint, lineHeight: 29, marginBottom: 8 },
  heroSub: { fontSize: 12.5, color: '#D7E7DE', lineHeight: 18, marginBottom: 16 },
  heroSubGold: { color: TOKENS.gold, fontWeight: '800' },
  heroCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: TOKENS.mintBtn,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  heroCtaText: { fontSize: 13, fontWeight: '800', color: TOKENS.forest },
  pulseHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: TOKENS.ink },
  sectionSub: { fontSize: 12, color: TOKENS.muted, marginTop: 2 },
  datePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: TOKENS.white,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  datePillText: { fontSize: 11, fontWeight: '700', color: TOKENS.ink },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '48.4%',
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: TOKENS.line,
  },
  kpiTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  kpiIconBox: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  kpiVal: { fontSize: 18, fontWeight: '900', color: TOKENS.ink },
  kpiLabel: { fontSize: 12, fontWeight: '700', color: TOKENS.ink, marginTop: 2 },
  kpiFoot: { fontSize: 11, color: TOKENS.muted, marginTop: 2 },
  cmdCard: {
    backgroundColor: TOKENS.white,
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: TOKENS.line,
  },
  cmdHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  cmdEyebrow: { fontSize: 10, fontWeight: '800', color: TOKENS.muted, letterSpacing: 0.7 },
  cmdTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 3 },
  cmdTitle: { fontSize: 15.5, fontWeight: '800', color: TOKENS.ink },
  skuCountPill: { backgroundColor: TOKENS.mintSoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  skuCountText: { fontSize: 11, fontWeight: '800', color: TOKENS.forest },
  manageAllLink: { fontSize: 12.5, fontWeight: '800', color: TOKENS.forest, marginTop: 6 },
  cmdBtnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  cmdPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: TOKENS.forest,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  cmdPrimaryText: { fontSize: 12, fontWeight: '800', color: TOKENS.white },
  cmdOutlineBtn: {
    borderWidth: 1,
    borderColor: TOKENS.line,
    backgroundColor: TOKENS.surface,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 10,
  },
  cmdOutlineText: { fontSize: 12, fontWeight: '700', color: TOKENS.ink },
  skuControlsLbl: { fontSize: 10, fontWeight: '800', color: TOKENS.muted, letterSpacing: 0.7, marginTop: 14 },
  emptySkuBox: { paddingVertical: 18, alignItems: 'center' },
  emptySkuText: { fontSize: 12.5, color: TOKENS.muted },
  skuCard: {
    width: 190,
    backgroundColor: TOKENS.surface,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: TOKENS.line,
    marginRight: 10,
  },
  skuName: { fontSize: 13.5, fontWeight: '800', color: TOKENS.ink },
  skuMeta: { fontSize: 11.5, color: TOKENS.muted, marginTop: 3 },
  branchStockPill: {
    alignSelf: 'flex-start',
    backgroundColor: TOKENS.mintSoft,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    marginTop: 8,
  },
  branchStockText: { fontSize: 11, fontWeight: '700', color: TOKENS.forest },
  skuFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
  editSkuBtn: {
    backgroundColor: TOKENS.white,
    borderWidth: 1,
    borderColor: TOKENS.line,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  editSkuText: { fontSize: 11.5, fontWeight: '700', color: TOKENS.ink },
  sectionBlock: { gap: 4 },
  appsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 },
  appTile: {
    width: '31.2%',
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: TOKENS.line,
    gap: 8,
  },
  appIconBox: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  appTileLabel: { fontSize: 11.5, fontWeight: '700', color: TOKENS.ink, textAlign: 'center' },
  industryCard: {
    width: 215,
    backgroundColor: TOKENS.forestDeep,
    borderRadius: 18,
    padding: 14,
    marginRight: 10,
  },
  industryTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  industryIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: TOKENS.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  industryTitle: { fontSize: 14, fontWeight: '800', color: TOKENS.white },
  industrySub: { fontSize: 11.5, color: '#B7D3C5', marginTop: 4, lineHeight: 16 },
  aiCard: { backgroundColor: TOKENS.forest, borderRadius: 20, padding: 18 },
  aiBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  aiBadgeText: { fontSize: 10, fontWeight: '800', color: TOKENS.gold, letterSpacing: 0.7 },
  aiTitle: { fontSize: 18, fontWeight: '900', color: TOKENS.white },
  aiDesc: { fontSize: 12.5, color: '#D7E7DE', marginTop: 5, lineHeight: 18, marginBottom: 14 },
  aiBtn: {
    alignSelf: 'flex-start',
    backgroundColor: TOKENS.mintBtn,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  aiBtnText: { fontSize: 13, fontWeight: '800', color: TOKENS.forest },
});
