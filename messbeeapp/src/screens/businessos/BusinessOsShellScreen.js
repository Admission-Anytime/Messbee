import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import {
  authService,
  businessOsService,
  commerceService,
  notificationService,
  purchaseService,
  reportsService,
  salesService,
  tenantSettingsService,
  warehouseService,
} from '../../services/api';
import BusinessHomeTab from './BusinessHomeTab';
import BusinessOrdersTab from './BusinessOrdersTab';
import BusinessProductsTab from './BusinessProductsTab';
import BusinessMoreTab from './BusinessMoreTab';

const TOKENS = {
  forest: '#0f3d2e',
  ink: '#172a23',
  muted: '#50645a',
  surface: '#f6f8f7',
  line: '#e1e9e4',
  white: '#ffffff',
  mintSoft: '#e8f3ee',
  red: '#dc2626',
};

export default function BusinessOsShellScreen({ navigation, route }) {
  const [activeTab, setActiveTab] = useState('home'); // 'home' | 'orders' | 'products' | 'more'
  const [productsInitOpts, setProductsInitOpts] = useState({ filter: 'all', bulk: false });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [user, setUser] = useState(null);
  const [settings, setSettings] = useState(null);
  const [warehouses, setWarehouses] = useState([]);
  const [selectedBranch, setSelectedBranch] = useState(null);
  const [branchStockMap, setBranchStockMap] = useState({});
  const [products, setProducts] = useState([]);
  const [sales, setSales] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [dashboardStats, setDashboardStats] = useState(null);
  const [notifications, setNotifications] = useState([]);

  // Sync branch selection returned from BusinessBranches screen
  useEffect(() => {
    const incomingId = route?.params?.selectedBranchId;
    if (!incomingId) return;
    if (incomingId === 'all') {
      setSelectedBranch(null);
    } else {
      const match = warehouses.find((w) => String(w._id) === String(incomingId));
      if (match) setSelectedBranch(match);
    }
  }, [route?.params?.selectedBranchId, warehouses]);

  const loadWorkspace = useCallback(async () => {
    try {
      const branchId = selectedBranch?._id || selectedBranch?.id || null;
      const [u, s, whs, prods, sls, purs, dash, notifs, pulse, brStock] = await Promise.all([
        authService.getCurrentUser(),
        tenantSettingsService.getSettings(),
        warehouseService.getWarehouses(),
        commerceService.getProducts(),
        salesService.getSales('', 1, 60),
        purchaseService.getPurchases(1, 40),
        reportsService.getDashboardStats(),
        notificationService.getNotifications(),
        businessOsService.getPulse(branchId),
        branchId ? warehouseService.getWarehouseStock(branchId) : Promise.resolve(null),
      ]);
      setUser(u);
      setSettings(s);
      const whList = Array.isArray(whs) ? whs : [];
      setWarehouses(whList);
      setProducts(Array.isArray(prods) ? prods : []);
      setSales(Array.isArray(sls) ? sls : []);
      setPurchases(Array.isArray(purs) ? purs : []);
      if (Array.isArray(brStock)) {
        const stockMap = {};
        brStock.forEach((row) => {
          const pid = row.product?._id || row.product || row.productId?._id || row.productId;
          if (pid) stockMap[String(pid)] = Number(row.quantity ?? 0);
        });
        setBranchStockMap(stockMap);
      } else {
        setBranchStockMap({});
      }
      setDashboardStats(
        pulse
          ? {
              ...(dash || {}),
              monthlySales: pulse.totalSales ?? dash?.monthlySales,
            }
          : dash
      );
      setNotifications(Array.isArray(notifs) ? notifs : []);
    } catch (err) {
      console.warn('BusinessOsShell load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedBranch?._id, selectedBranch?.id]);

  const branchProducts = useMemo(() => {
    const branchId = selectedBranch?._id || selectedBranch?.id;
    if (!branchId) return products;
    return products.map((p) => {
      const pid = String(p._id || p.id);
      if (Object.prototype.hasOwnProperty.call(branchStockMap, pid)) {
        return { ...p, currentStock: branchStockMap[pid], stock: branchStockMap[pid] };
      }
      return p;
    });
  }, [branchStockMap, products, selectedBranch]);

  // Strict branch isolation: when a specific branch is selected, show only records belonging to that branch
  const branchSales = useMemo(() => {
    const branchId = selectedBranch?._id || selectedBranch?.id;
    if (!branchId) return sales;
    return sales.filter((s) => String(s.warehouse?._id || s.warehouse || '') === String(branchId));
  }, [sales, selectedBranch]);

  const branchPurchases = useMemo(() => {
    const branchId = selectedBranch?._id || selectedBranch?.id;
    if (!branchId) return purchases;
    return purchases.filter(
      (p) => String(p.warehouse?._id || p.warehouse || '') === String(branchId)
    );
  }, [purchases, selectedBranch]);

  useFocusEffect(
    useCallback(() => {
      loadWorkspace();
    }, [loadWorkspace])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadWorkspace();
  }, [loadWorkspace]);

  const businessName = settings?.businessName || user?.companyName || user?.name || 'MessBee Store';
  const userName = user?.name || 'Workspace Admin';
  const initials = String(userName)
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead && !n.read).length,
    [notifications]
  );

  const switchTab = (tab, opts = {}) => {
    if (tab === 'products') {
      setProductsInitOpts({
        filter: opts.initialFilter || 'all',
        bulk: !!opts.initialBulkEdit,
      });
    }
    setActiveTab(tab);
  };

  const openAddProduct = (prod = null) => {
    navigation.navigate('BusinessProductForm', { product: prod || null });
  };

  const handleToggleProductActive = async (prod, nextVal) => {
    try {
      await commerceService.updateProduct(prod._id || prod.id, {
        isActive: nextVal,
        status: nextVal ? 'active' : 'inactive',
      });
      loadWorkspace();
    } catch (err) {
      Alert.alert('Update Failed', err?.response?.data?.message || err.message);
    }
  };

  const handleOpenAppTile = (key) => {
    if (key === 'quick_bill') return navigation.navigate('BusinessQuickBilling');
    if (key === 'orders') return switchTab('orders');
    if (key === 'logistics') return navigation.navigate('BusinessLogistics');
    if (key === 'payments') return navigation.navigate('BusinessPaymentsKhata');
    if (key === 'returns') return navigation.navigate('BusinessReturns');
    if (key === 'branches') {
      return navigation.navigate('BusinessBranches', {
        activeBranchId: selectedBranch?._id || selectedBranch?.id || null,
      });
    }
    if (key === 'broadcast') return navigation.navigate('BroadcastCampaigns');
    if (key === 'automation') return navigation.navigate('BusinessAutomationFeedback');
    if (key === 'analytics') return navigation.navigate('BusinessAnalytics', { selectedBranch });
    if (key === 'customers') return navigation.navigate('BusinessCustomers');
    if (key === 'network_workspace') return navigation.navigate('BusinessNetworkWorkspace');
    if (key === 'purchase_workflow') return navigation.navigate('BusinessPurchaseWorkflow');
    if (key === 'procurement') return navigation.navigate('BusinessProcurement');
    if (key === 'stock_audit') return navigation.navigate('BusinessStockAudit');
    if (key === 'stock_count') return navigation.navigate('StockCount');
    if (key === 'stock_fields') return navigation.navigate('StockFields');
    if (key === 'sales_pipeline') return navigation.navigate('BusinessSalesPipeline');
    if (key === 'inventory_report') return navigation.navigate('InventoryReport');
    if (key === 'gst_report') return navigation.navigate('GstReport');
    if (key === 'create_invoice') return navigation.navigate('CreateSalesInvoice');
    if (key === 'create_purchase') return navigation.navigate('CreatePurchaseBill');
    if (key === 'suppliers') return navigation.navigate('SuppliersPurchases');
    if (key === 'categories_customers') return navigation.navigate('CategoriesCustomers');
    if (key === 'billing_settings') return navigation.navigate('BillingSettings');
    if (key === 'business_profile') return navigation.navigate('BusinessProfileOs');
    if (key === 'stock_transfers') return navigation.navigate('BusinessStockTransfers');
    if (key === 'batch_management') return navigation.navigate('BatchManagement');
    if (key === 'gst_tax') return navigation.navigate('BusinessTaxCompliance');
    if (key === 'accounting') return navigation.navigate('BusinessAccounting');
    if (key === 'catalog_builder') return navigation.navigate('BusinessCatalogShare');
    if (key === 'network_masters') return navigation.navigate('BusinessNetworkDirectory');
  };

  const handleOpenIndustry = (ind) => {
    const key = String(ind?.key || '');
    if (key === 'manufacturer') return navigation.navigate('BusinessStockTransfers');
    if (key === 'restaurant') return switchTab('orders');
    if (key === 'pharmacy') return navigation.navigate('BusinessAutomationFeedback');
    return navigation.navigate('BusinessQuickBilling');
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Persistent Top Header */}
      <View style={styles.header}>
        <View style={styles.headerRow1}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {navigation.canGoBack() && (
              <TouchableOpacity
                style={styles.iconCircle}
                onPress={() => navigation.goBack()}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="chevron-back" size={18} color={TOKENS.ink} />
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.brandWrap} onPress={() => switchTab('home')}>
              <View style={styles.logoBadge}>
                <Ionicons name="cube" size={16} color={TOKENS.white} />
              </View>
              <Text style={styles.brandText}>{businessName}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.headerIcons}>
            <TouchableOpacity
              style={styles.iconCircle}
              onPress={() => navigation.navigate('BusinessSearch')}
            >
              <Ionicons name="search-outline" size={18} color={TOKENS.ink} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.iconCircle}
              onPress={() => navigation.navigate('Notifications')}
            >
              <Ionicons name="notifications-outline" size={18} color={TOKENS.ink} />
              {unreadCount > 0 && (
                <View style={styles.notifBadge}>
                  <Text style={styles.notifBadgeText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
                </View>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.avatarCircle}
              onPress={() => navigation.navigate('BusinessProfileOs')}
            >
              <Text style={styles.avatarText}>{initials || 'AS'}</Text>
              <View style={styles.onlineDot} />
            </TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity
          style={styles.branchPill}
          onPress={() =>
            navigation.navigate('BusinessBranches', {
              activeBranchId: selectedBranch?._id || selectedBranch?.id || null,
            })
          }
        >
          <Ionicons name="storefront-outline" size={14} color={TOKENS.forest} />
          <Text style={styles.branchPillText}>
            {selectedBranch ? selectedBranch.name : `All Branches (${warehouses.length})`}
          </Text>
          <Ionicons name="chevron-down" size={14} color={TOKENS.muted} />
          <View style={styles.liveTag}>
            <View style={styles.liveDot} />
            <Text style={styles.liveTagText}>Live</Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* Tab Content */}
      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={TOKENS.forest} />
          <Text style={styles.loaderText}>Loading MessBee Business OS...</Text>
        </View>
      ) : activeTab === 'home' ? (
        <BusinessHomeTab
          refreshing={refreshing}
          onRefresh={onRefresh}
          selectedBranch={selectedBranch}
          warehousesCount={warehouses.length}
          products={branchProducts}
          sales={branchSales}
          purchases={branchPurchases}
          dashboardStats={dashboardStats}
          networkId={settings?.businessNetwork?.networkId || settings?.businessNetwork?.handle || ''}
          onOpenNetworkWorkspace={() => navigation.navigate('BusinessNetworkWorkspace')}
          onSwitchTab={switchTab}
          onOpenShareCatalog={() => navigation.navigate('BusinessCatalogShare')}
          onOpenQuickBill={() => navigation.navigate('BusinessQuickBilling')}
          onOpenAddProduct={() => openAddProduct(null)}
          onOpenTransferStock={() => navigation.navigate('BusinessStockTransfers')}
          onOpenBulkEdit={() => switchTab('products', { initialBulkEdit: true })}
          onOpenEditProduct={(p) => openAddProduct(p)}
          onOpenProductDetails={(p) =>
            navigation.navigate('ProductDetails', { productId: p._id || p.id, product: p })
          }
          onToggleProductActive={handleToggleProductActive}
          onOpenAppTile={handleOpenAppTile}
          onOpenIndustry={handleOpenIndustry}
          onOpenAiPartner={(preset) =>
            navigation.navigate('BusinessAnalytics', {
              selectedBranch,
              aiPreset: preset || '',
            })
          }
        />
      ) : activeTab === 'orders' ? (
        <BusinessOrdersTab
          navigation={navigation}
          refreshing={refreshing}
          onRefresh={onRefresh}
          selectedBranch={selectedBranch}
          sales={branchSales}
          purchases={branchPurchases}
          onBackHome={() => switchTab('home')}
        />
      ) : activeTab === 'products' ? (
        <BusinessProductsTab
          refreshing={refreshing}
          onRefresh={onRefresh}
          selectedBranch={selectedBranch}
          products={branchProducts}
          initialFilter={productsInitOpts.filter}
          initialBulkEdit={productsInitOpts.bulk}
          onBackHome={() => switchTab('home')}
          onOpenAddProduct={() => openAddProduct(null)}
          onOpenTransferStock={() => navigation.navigate('BusinessStockTransfers')}
          onOpenEditProduct={(p) => openAddProduct(p)}
          onOpenProductDetails={(p) =>
            navigation.navigate('ProductDetails', { productId: p._id || p.id, product: p })
          }
          onToggleProductActive={handleToggleProductActive}
        />
      ) : (
        <BusinessMoreTab
          refreshing={refreshing}
          onRefresh={onRefresh}
          onBackHome={() => switchTab('home')}
          onOpenAppTile={handleOpenAppTile}
        />
      )}

      {/* Persistent 5-item Bottom Navigation */}
      <View style={styles.bottomBar}>
        {[
          { key: 'home', label: 'Home', icon: 'home-outline', badge: 0 },
          {
            key: 'orders',
            label: 'Orders',
            icon: 'cube-outline',
            badge: branchSales.length + branchPurchases.length,
          },
        ].map((t) => {
          const active = activeTab === t.key;
          return (
            <TouchableOpacity key={t.key} style={styles.navItem} onPress={() => switchTab(t.key)}>
              {active && <View style={styles.activeTopLine} />}
              <View style={{ position: 'relative' }}>
                <Ionicons name={t.icon} size={20} color={active ? TOKENS.forest : TOKENS.muted} />
                {t.badge > 0 && (
                  <View
                    style={{
                      position: 'absolute',
                      top: -5,
                      right: -12,
                      backgroundColor: '#fef3c7',
                      borderRadius: 999,
                      paddingHorizontal: 5,
                      paddingVertical: 1,
                      borderWidth: 1,
                      borderColor: '#fde68a',
                    }}
                  >
                    <Text style={{ fontSize: 9, fontWeight: '900', color: '#92400e' }}>
                      {t.badge > 99 ? '99+' : t.badge}
                    </Text>
                  </View>
                )}
              </View>
              <Text style={[styles.navLbl, active && styles.navLblActive]}>{t.label}</Text>
            </TouchableOpacity>
          );
        })}

        <TouchableOpacity
          style={styles.fabWrap}
          onPress={() => navigation.navigate('BusinessQuickBilling')}
        >
          <View style={styles.fabBtn}>
            <Ionicons name="add" size={24} color={TOKENS.white} />
          </View>
          <Text style={styles.navLbl}>Quick Bill</Text>
        </TouchableOpacity>

        {[
          { key: 'products', label: 'Products', icon: 'pricetag-outline' },
          { key: 'more', label: 'More', icon: 'grid-outline' },
        ].map((t) => {
          const active = activeTab === t.key;
          return (
            <TouchableOpacity key={t.key} style={styles.navItem} onPress={() => switchTab(t.key)}>
              {active && <View style={styles.activeTopLine} />}
              <Ionicons name={t.icon} size={20} color={active ? TOKENS.forest : TOKENS.muted} />
              <Text style={[styles.navLbl, active && styles.navLblActive]}>{t.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: TOKENS.white },
  header: {
    backgroundColor: TOKENS.white,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
    gap: 10,
  },
  headerRow1: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: 185 },
  logoBadge: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: TOKENS.forest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: { fontSize: 17, fontWeight: '900', color: TOKENS.ink },
  headerIcons: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: TOKENS.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: TOKENS.red,
    borderRadius: 999,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  notifBadgeText: { fontSize: 9, fontWeight: '900', color: TOKENS.white },
  avatarCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: TOKENS.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 12.5, fontWeight: '900', color: TOKENS.forest },
  onlineDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#16a34a',
    borderWidth: 1.5,
    borderColor: TOKENS.white,
  },
  branchPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  branchPillText: { fontSize: 12.5, fontWeight: '800', color: TOKENS.ink },
  liveTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: TOKENS.white,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#16a34a' },
  liveTagText: { fontSize: 10.5, fontWeight: '800', color: TOKENS.forest },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: TOKENS.surface },
  loaderText: { fontSize: 13, color: TOKENS.muted },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    backgroundColor: TOKENS.white,
    borderTopWidth: 1,
    borderTopColor: TOKENS.line,
    paddingTop: 6,
    paddingBottom: 14,
  },
  navItem: { alignItems: 'center', justifyContent: 'center', flex: 1, paddingTop: 4, gap: 3 },
  activeTopLine: {
    position: 'absolute',
    top: -6,
    width: 28,
    height: 3,
    borderRadius: 2,
    backgroundColor: TOKENS.forest,
  },
  navLbl: { fontSize: 10.5, fontWeight: '700', color: TOKENS.muted },
  navLblActive: { color: TOKENS.forest, fontWeight: '800' },
  fabWrap: { alignItems: 'center', justifyContent: 'center', flex: 1, marginTop: -18, gap: 3 },
  fabBtn: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: TOKENS.forest,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
});
