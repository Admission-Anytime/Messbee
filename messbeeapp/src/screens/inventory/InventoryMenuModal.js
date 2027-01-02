import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const INVENTORY_MENU_ITEMS = [
  { key: 'BusinessOsShell', label: 'MessBee Business OS', icon: 'apps-outline', route: 'BusinessOsShell' },
  { key: 'BusinessNetworkWorkspace', label: 'MessBee Network (+ Create ID)', icon: 'swap-horizontal-outline', route: 'BusinessNetworkWorkspace' },
  { key: 'BusinessQuickBilling', label: 'Quick Billing & POS', icon: 'receipt-outline', route: 'BusinessQuickBilling' },
  { key: 'BusinessOsHub', label: 'Business OS Hub', icon: 'grid-outline', route: 'BusinessOsHub' },
  { key: 'Inventory', label: 'Inventory Dashboard', icon: 'cube-outline', route: 'Inventory' },
  { key: 'CategoriesCustomers', label: 'Category Management', icon: 'pricetags-outline', route: 'CategoriesCustomers' },
  { key: 'CommerceCatalog', label: 'Product Management', icon: 'cart-outline', route: 'CommerceCatalog' },
  { key: 'SuppliersPurchases', label: 'Supplier Management', icon: 'business-outline', route: 'SuppliersPurchases' },
  { key: 'CreatePurchaseBill', label: 'Create Purchase Bill', icon: 'document-text-outline', route: 'CreatePurchaseBill' },
  { key: 'CategoriesCustomers2', label: 'Customer Management', icon: 'people-outline', route: 'CategoriesCustomers' },
  { key: 'CreateSalesInvoice', label: 'Create Sales Invoice', icon: 'receipt-outline', route: 'CreateSalesInvoice' },
  { key: 'InventoryReport', label: 'Inventory Report', icon: 'bar-chart-outline', route: 'InventoryReport' },
  { key: 'GstReport', label: 'GST Report', icon: 'calculator-outline', route: 'GstReport' },
  { key: 'BillingSettings', label: 'Billing & Invoice Settings', icon: 'settings-outline', route: 'BillingSettings' },
  { key: 'BusinessProfileOs', label: 'Business OS Profile & Bank', icon: 'person-circle-outline', route: 'BusinessProfileOs' },
  { key: 'BusinessNetworkProfile', label: 'MessBee Network & Trade Feed', icon: 'globe-outline', route: 'BusinessNetworkProfile' },
  { key: 'BusinessSearch', label: 'Global Business Search', icon: 'search-outline', route: 'BusinessSearch' },
  { key: 'BusinessLedger', label: 'Business Payment Ledger', icon: 'wallet-outline', route: 'BusinessLedger' },
  { key: 'BusinessSalesPipeline', label: 'Sales & Receivables', icon: 'trending-up-outline', route: 'BusinessSalesPipeline' },
  { key: 'BusinessPurchaseWorkflow', label: 'Purchase & Restock Queue', icon: 'cart-outline', route: 'BusinessPurchaseWorkflow' },
  { key: 'BusinessStockTransfers', label: 'Stock Transfers & Batches', icon: 'swap-horizontal-outline', route: 'BusinessStockTransfers' },
  { key: 'StockCount', label: 'Stock Counts & Cycles', icon: 'clipboard-outline', route: 'StockCount' },
  { key: 'BatchManagement', label: 'Batch & Expiry Management', icon: 'layers-outline', route: 'BatchManagement' },
  { key: 'StockFields', label: 'Stock Fields & Units Master', icon: 'options-outline', route: 'StockFields' },
  { key: 'BusinessTaxCompliance', label: 'GST & Tax Compliance', icon: 'shield-checkmark-outline', route: 'BusinessTaxCompliance' },
  { key: 'BusinessLogistics', label: 'Delivery & Logistics', icon: 'car-outline', route: 'BusinessLogistics' },
  { key: 'BusinessPaymentsKhata', label: 'Payments & Khata', icon: 'wallet-outline', route: 'BusinessPaymentsKhata' },
  { key: 'BusinessAutomationFeedback', label: 'Automation & Follow-ups', icon: 'flash-outline', route: 'BusinessAutomationFeedback' },
];

export default function InventoryMenuModal({ visible, onClose, navigation, activeRoute = 'Inventory' }) {
  const handleSelect = (item) => {
    onClose();
    if (item.route && item.route !== activeRoute) {
      navigation.navigate(item.route);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.drawer}>
          <View style={styles.drawerHeader}>
            <View style={styles.brandRow}>
              <View style={styles.brandBadge}>
                <Ionicons name="cube" size={16} color="#FFFFFF" />
              </View>
              <View>
                <Text style={styles.brandName}>MessBee</Text>
                <Text style={styles.brandSub}>Inventory & Billing</Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color="#64748B" />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
            {INVENTORY_MENU_ITEMS.map((item) => {
              const isActive = item.route === activeRoute && item.key !== 'CategoriesCustomers2';
              return (
                <TouchableOpacity
                  key={item.key}
                  style={[styles.menuRow, isActive && styles.menuRowActive]}
                  onPress={() => handleSelect(item)}
                  activeOpacity={0.8}
                >
                  <Ionicons
                    name={item.icon}
                    size={18}
                    color={isActive ? '#00875A' : '#64748B'}
                  />
                  <Text style={[styles.menuText, isActive && styles.menuTextActive]}>
                    {item.label}
                  </Text>
                  <Ionicons name="chevron-forward" size={14} color="#CBD5E1" />
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
        <TouchableOpacity style={styles.backdropTouch} activeOpacity={1} onPress={onClose} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(15,23,42,0.45)',
  },
  drawer: {
    width: '78%',
    maxWidth: 310,
    backgroundColor: '#FFFFFF',
    paddingTop: Platform.OS === 'ios' ? 54 : 36,
    paddingBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 4, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 10,
  },
  backdropTouch: { flex: 1 },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#00B67A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  brandSub: { fontSize: 11, color: '#64748B' },
  closeBtn: { padding: 4 },
  list: { padding: 12, gap: 4 },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  menuRowActive: { backgroundColor: '#EDF9F2' },
  menuText: { flex: 1, fontSize: 13.5, fontWeight: '600', color: '#334155' },
  menuTextActive: { color: '#00875A', fontWeight: '700' },
});
