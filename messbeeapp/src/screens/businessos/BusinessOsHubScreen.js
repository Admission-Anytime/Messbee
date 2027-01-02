import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import {
  authService,
  commerceService,
  customerService,
  inventoryService,
  notificationService,
  purchaseService,
  reportsService,
  salesService,
  supplierService,
  tenantSettingsService,
  warehouseService,
} from '../../services/api';
import { validateForm } from '../../utils/validation';
import BusinessHomeTab from './BusinessHomeTab';
import BusinessBillsTab from './BusinessBillsTab';
import BusinessProductsTab from './BusinessProductsTab';
import BusinessNetworkTab from './BusinessNetworkTab';

export default function BusinessOsHubScreen({ navigation }) {
  const [activeTab, setActiveTab] = useState('home'); // 'home' | 'bills' | 'products' | 'network'
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [userInitials, setUserInitials] = useState('MB');
  const [unreadCount, setUnreadCount] = useState(0);
  const [warehouses, setWarehouses] = useState([]);
  const [selectedBranch, setSelectedBranch] = useState(null);
  const [products, setProducts] = useState([]);
  const [sales, setSales] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [lowStock, setLowStock] = useState([]);
  const [outOfStock, setOutOfStock] = useState([]);
  const [dashboardStats, setDashboardStats] = useState(null);
  const [businessSettings, setBusinessSettings] = useState({});
  const [networkProfile, setNetworkProfile] = useState({});

  const [branchModalVisible, setBranchModalVisible] = useState(false);
  const [quickAddVisible, setQuickAddVisible] = useState(false);
  const [createBranchVisible, setCreateBranchVisible] = useState(false);
  const [newBranchName, setNewBranchName] = useState('');
  const [newBranchCode, setNewBranchCode] = useState('');
  const [newBranchAddress, setNewBranchAddress] = useState('');
  const [savingBranch, setSavingBranch] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [
        user,
        whList,
        prodList,
        salesList,
        purchList,
        suppList,
        custList,
        lowList,
        outList,
        statsRes,
        settingsRes,
        notifList,
      ] = await Promise.all([
        authService.getCurrentUser().catch(() => null),
        warehouseService.getWarehouses(),
        commerceService.getProducts().catch(() => []),
        salesService.getSales('', 1, 50).catch(() => []),
        purchaseService.getPurchases(1, 50).catch(() => []),
        supplierService.getSuppliers('', 1, 50).catch(() => []),
        customerService.getCustomers('', 1, 50).catch(() => []),
        inventoryService.getLowStockAlerts(),
        inventoryService.getOutOfStock(),
        reportsService.getDashboardStats().catch(() => null),
        tenantSettingsService.getSettings(),
        notificationService.getNotifications().catch(() => []),
      ]);

      if (user?.name) {
        const parts = String(user.name).trim().split(/\s+/);
        const initials = parts.length >= 2
          ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
          : parts[0].slice(0, 2).toUpperCase();
        setUserInitials(initials || 'MB');
      }
      const unread = Array.isArray(notifList) ? notifList.filter((n) => !n.read && !n.isRead).length : 0;
      setUnreadCount(unread);
      setWarehouses(Array.isArray(whList) ? whList : []);
      setProducts(Array.isArray(prodList) ? prodList : []);
      setSales(Array.isArray(salesList) ? salesList : []);
      setPurchases(Array.isArray(purchList) ? purchList : []);
      setSuppliers(Array.isArray(suppList) ? suppList : []);
      setCustomers(Array.isArray(custList) ? custList : []);
      setLowStock(Array.isArray(lowList) ? lowList : []);
      setOutOfStock(Array.isArray(outList) ? outList : []);
      setDashboardStats(statsRes);
      setBusinessSettings(settingsRes?.billing || {});
      setNetworkProfile(settingsRes?.businessNetwork || {});
    } catch (err) {
      console.warn('BusinessOsHub loadAll error:', err?.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const onRefresh = () => {
    setRefreshing(true);
    loadAll();
  };

  const handleCreateBranch = async () => {
    const { isValid, firstError } = validateForm({
      name: { value: newBranchName, required: true, minLength: 2, label: 'Branch Name' },
      code: { value: newBranchCode, required: true, minLength: 2, label: 'Branch Code' },
    });
    if (!isValid) {
      Alert.alert('Validation Error', firstError);
      return;
    }
    setSavingBranch(true);
    try {
      const created = await warehouseService.createWarehouse({
        name: newBranchName.trim(),
        code: newBranchCode.trim().toUpperCase(),
        type: 'branch',
        address: newBranchAddress.trim(),
        status: 'active',
      });
      setWarehouses((prev) => [created, ...prev]);
      setCreateBranchVisible(false);
      setNewBranchName('');
      setNewBranchCode('');
      setNewBranchAddress('');
      Alert.alert('Branch Created', `"${created.name}" added to your MessBee Network.`);
    } catch (err) {
      Alert.alert('Create Failed', err?.response?.data?.message || err?.message || 'Unable to create branch.');
    } finally {
      setSavingBranch(false);
    }
  };

  const totalBillsCount = sales.length + purchases.length;

  if (createBranchVisible) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <StatusBar style="dark" />
        <View style={styles.header}>
          <TouchableOpacity style={styles.brandRow} onPress={() => setCreateBranchVisible(false)}>
            <Ionicons name="arrow-back" size={20} color="#0F172A" />
            <Text style={styles.sheetTitle}>Add New Branch / Godown</Text>
          </TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16 }}>
          <View style={styles.dialogCard}>
            <TextInput
              style={styles.dialogInput}
              value={newBranchName}
              onChangeText={setNewBranchName}
              placeholder="Branch Name (e.g. Delhi Store) *"
              placeholderTextColor="#94A3B8"
            />
            <TextInput
              style={styles.dialogInput}
              value={newBranchCode}
              onChangeText={setNewBranchCode}
              autoCapitalize="characters"
              placeholder="Branch Code (e.g. DEL-01) *"
              placeholderTextColor="#94A3B8"
            />
            <TextInput
              style={styles.dialogInput}
              value={newBranchAddress}
              onChangeText={setNewBranchAddress}
              placeholder="Address (Optional)"
              placeholderTextColor="#94A3B8"
            />
            <View style={styles.dialogActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setCreateBranchVisible(false)} disabled={savingBranch}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.createBtn} onPress={handleCreateBranch} disabled={savingBranch}>
                <Text style={styles.createBtnText}>{savingBranch ? 'Saving...' : 'Create Branch'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (branchModalVisible) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <StatusBar style="dark" />
        <View style={styles.header}>
          <View style={styles.headerTopRow}>
            <TouchableOpacity style={styles.brandRow} onPress={() => setBranchModalVisible(false)}>
              <Ionicons name="arrow-back" size={20} color="#0F172A" />
              <Text style={styles.sheetTitle}>Select Branch / Warehouse</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => { setBranchModalVisible(false); setCreateBranchVisible(true); }}>
              <Text style={styles.sheetAction}>+ Add Branch</Text>
            </TouchableOpacity>
          </View>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16 }}>
          <TouchableOpacity
            style={[styles.branchOption, !selectedBranch && styles.branchOptionActive]}
            onPress={() => { setSelectedBranch(null); setBranchModalVisible(false); }}
          >
            <Text style={styles.branchOptTitle}>All Branches ({warehouses.length})</Text>
            {!selectedBranch && <Ionicons name="checkmark-circle" size={18} color="#10B981" />}
          </TouchableOpacity>
          {warehouses.map((w) => (
            <TouchableOpacity
              key={w._id}
              style={[styles.branchOption, selectedBranch?._id === w._id && styles.branchOptionActive]}
              onPress={() => { setSelectedBranch(w); setBranchModalVisible(false); }}
            >
              <View>
                <Text style={styles.branchOptTitle}>{w.name}</Text>
                <Text style={styles.branchOptSub}>{w.code} · {w.type}</Text>
              </View>
              {selectedBranch?._id === w._id && <Ionicons name="checkmark-circle" size={18} color="#10B981" />}
            </TouchableOpacity>
          ))}
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (quickAddVisible) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <StatusBar style="dark" />
        <View style={styles.header}>
          <TouchableOpacity style={styles.brandRow} onPress={() => setQuickAddVisible(false)}>
            <Ionicons name="arrow-back" size={20} color="#0F172A" />
            <Text style={styles.sheetTitle}>Quick Create</Text>
          </TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16 }}>
          {[
            { title: 'Create Sales Invoice', sub: 'Generate GST bill for customer', icon: 'receipt-outline', route: 'BusinessQuickBilling' },
            { title: 'Create Purchase Bill', sub: 'Record inward supplier stock', icon: 'cart-outline', route: 'CreatePurchaseBill' },
            { title: 'Add New Product', sub: 'Add item to Inventory Master', icon: 'cube-outline', route: 'BusinessProductForm' },
            { title: 'Adjust Stock', sub: 'Update warehouse stock levels', icon: 'construct-outline', route: 'StockAdjustment' },
          ].map((item) => (
            <TouchableOpacity
              key={item.route}
              style={styles.quickRow}
              onPress={() => { setQuickAddVisible(false); navigation.navigate(item.route); }}
            >
              <View style={styles.quickIconBox}>
                <Ionicons name={item.icon} size={20} color="#059669" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.quickTitle}>{item.title}</Text>
                <Text style={styles.quickSub}>{item.sub}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
            </TouchableOpacity>
          ))}
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar style="dark" />

      {/* Top Header Bar (Matches Figma) */}
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <TouchableOpacity style={styles.brandRow} onPress={() => navigation.goBack()} activeOpacity={0.8}>
            <View style={styles.brandIcon}>
              <Ionicons name="cube" size={18} color="#FFFFFF" />
            </View>
            <Text style={styles.brandText}>MessBee</Text>
          </TouchableOpacity>

          <View style={styles.headerActions}>
            <TouchableOpacity style={styles.iconCircle} onPress={() => setActiveTab('products')}>
              <Ionicons name="search-outline" size={18} color="#334155" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconCircle} onPress={() => navigation.navigate('Notifications')}>
              <Ionicons name="notifications-outline" size={18} color="#334155" />
              {unreadCount > 0 && (
                <View style={styles.notifBadge}>
                  <Text style={styles.notifBadgeText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
                </View>
              )}
            </TouchableOpacity>
            <TouchableOpacity style={styles.avatarCircle} onPress={() => navigation.navigate('Profile')}>
              <Text style={styles.avatarText}>{userInitials}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Branch Selector Pill + Live Indicator */}
        <TouchableOpacity
          style={styles.branchPill}
          onPress={() => setBranchModalVisible(true)}
          activeOpacity={0.8}
        >
          <Ionicons name="storefront-outline" size={15} color="#064E3B" />
          <Text style={styles.branchPillText}>
            {selectedBranch ? selectedBranch.name : `All Branches (${warehouses.length})`}
          </Text>
          <Ionicons name="chevron-down" size={14} color="#475569" />
          <View style={styles.liveTag}>
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>Live</Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* Main Body */}
      {loading ? (
        <View style={styles.loaderBox}>
          <ActivityIndicator size="large" color="#10B981" />
          <Text style={styles.loaderText}>Syncing MessBee Business OS...</Text>
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          {activeTab === 'home' && (
            <BusinessHomeTab
              navigation={navigation}
              refreshing={refreshing}
              onRefresh={onRefresh}
              dashboardStats={dashboardStats}
              salesCount={sales.length}
              purchasesCount={purchases.length}
              productsCount={products.length}
              lowStockCount={lowStock.length}
              outOfStockCount={outOfStock.length}
              warehousesCount={warehouses.length}
              networkProfile={networkProfile}
              businessSettings={businessSettings}
              selectedBranch={selectedBranch}
              onOpenNetwork={() => setActiveTab('network')}
              onOpenCreateBranch={() => setCreateBranchVisible(true)}
            />
          )}
          {activeTab === 'bills' && (
            <BusinessBillsTab
              navigation={navigation}
              sales={sales}
              purchases={purchases}
              refreshing={refreshing}
              onRefresh={onRefresh}
            />
          )}
          {activeTab === 'products' && (
            <BusinessProductsTab
              navigation={navigation}
              products={products}
              refreshing={refreshing}
              onRefresh={onRefresh}
            />
          )}
          {activeTab === 'network' && (
            <BusinessNetworkTab
              networkProfile={networkProfile}
              onNetworkSaved={setNetworkProfile}
              warehouses={warehouses}
              suppliers={suppliers}
              customers={customers}
              refreshing={refreshing}
              onRefresh={onRefresh}
              onOpenCreateBranch={() => setCreateBranchVisible(true)}
            />
          )}
        </View>
      )}

      {/* Floating 5-Tab Bottom Navigation Bar (Matches Figma) */}
      <View style={styles.bottomBar}>
        <TouchableOpacity style={styles.tabItem} onPress={() => setActiveTab('home')}>
          <Ionicons name={activeTab === 'home' ? 'home' : 'home-outline'} size={21} color={activeTab === 'home' ? '#0B3B28' : '#64748B'} />
          <Text style={[styles.tabLabel, activeTab === 'home' && styles.tabLabelActive]}>Home</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.tabItem} onPress={() => setActiveTab('bills')}>
          <View>
            <Ionicons name={activeTab === 'bills' ? 'receipt' : 'receipt-outline'} size={21} color={activeTab === 'bills' ? '#0B3B28' : '#64748B'} />
            {totalBillsCount > 0 && (
              <View style={styles.tabCountBadge}>
                <Text style={styles.tabCountText}>{totalBillsCount > 99 ? '99+' : totalBillsCount}</Text>
              </View>
            )}
          </View>
          <Text style={[styles.tabLabel, activeTab === 'bills' && styles.tabLabelActive]}>Bills</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.centerFab} onPress={() => setQuickAddVisible(true)} activeOpacity={0.85}>
          <Ionicons name="add" size={26} color="#FFFFFF" />
        </TouchableOpacity>

        <TouchableOpacity style={styles.tabItem} onPress={() => setActiveTab('products')}>
          <Ionicons name={activeTab === 'products' ? 'cube' : 'cube-outline'} size={21} color={activeTab === 'products' ? '#0B3B28' : '#64748B'} />
          <Text style={[styles.tabLabel, activeTab === 'products' && styles.tabLabelActive]}>Products</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.tabItem} onPress={() => setActiveTab('network')}>
          <Ionicons name="swap-horizontal-outline" size={21} color={activeTab === 'network' ? '#0B3B28' : '#64748B'} />
          <Text style={[styles.tabLabel, activeTab === 'network' && styles.tabLabelActive]}>Network</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'android' ? 8 : 4,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 10,
  },
  headerTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: '#0B3B28', alignItems: 'center', justifyContent: 'center' },
  brandText: { fontSize: 19, fontWeight: '800', color: '#0F172A' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconCircle: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  notifBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    backgroundColor: '#EF4444',
    borderRadius: 999,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifBadgeText: { fontSize: 9.5, fontWeight: '800', color: '#FFFFFF' },
  avatarCircle: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#D1FAE5', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#10B981' },
  avatarText: { fontSize: 12, fontWeight: '800', color: '#065F46' },
  branchPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  branchPillText: { fontSize: 12, fontWeight: '700', color: '#0F172A' },
  liveTag: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 4, paddingLeft: 6, borderLeftWidth: 1, borderLeftColor: '#CBD5E1' },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#10B981' },
  liveText: { fontSize: 11, fontWeight: '700', color: '#059669' },
  loaderBox: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  bottomBar: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: Platform.OS === 'ios' ? 20 : 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    height: 66,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 8,
  },
  tabItem: { alignItems: 'center', justifyContent: 'center', flex: 1 },
  tabLabel: { fontSize: 10.5, fontWeight: '700', color: '#64748B', marginTop: 3 },
  tabLabelActive: { color: '#0B3B28' },
  tabCountBadge: {
    position: 'absolute',
    top: -5,
    right: -10,
    backgroundColor: '#F59E0B',
    borderRadius: 999,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabCountText: { fontSize: 9, fontWeight: '800', color: '#0F172A' },
  centerFab: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#0B3B28',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -22,
    shadowColor: '#0B3B28',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 32 },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  sheetTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  sheetAction: { fontSize: 13, fontWeight: '700', color: '#059669' },
  branchOption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, borderRadius: 12, marginBottom: 6, backgroundColor: '#F8FAFC' },
  branchOptionActive: { backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0' },
  branchOptTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  branchOptSub: { fontSize: 11.5, color: '#64748B', marginTop: 2 },
  quickRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  quickIconBox: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#ECFDF5', alignItems: 'center', justifyContent: 'center' },
  quickTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  quickSub: { fontSize: 12, color: '#64748B', marginTop: 1 },
  centerOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  dialogCard: { width: '100%', backgroundColor: '#FFFFFF', borderRadius: 20, padding: 20, gap: 12 },
  dialogInput: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 13.5, color: '#0F172A' },
  dialogActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 6 },
  cancelBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, backgroundColor: '#F1F5F9' },
  cancelBtnText: { fontSize: 13, fontWeight: '700', color: '#475569' },
  createBtn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10, backgroundColor: '#0B3B28' },
  createBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
});
