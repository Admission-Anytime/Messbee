import React from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const TOKENS = {
  forest: '#0f3d2e',
  ink: '#172a23',
  muted: '#50645a',
  surface: '#f6f8f7',
  line: '#e1e9e4',
  white: '#ffffff',
};

const MORE_APPS = [
  { key: 'quick_bill', label: 'Quick Billing & POS', sub: 'Fast retail, wholesale & GST billing', icon: 'receipt-outline', bg: '#e8f3ee', color: '#0f3d2e' },
  { key: 'orders', label: 'Order Processing', sub: 'Retail & Bulk/B2B orders', icon: 'cube-outline', bg: '#eef4ff', color: '#2563eb' },
  { key: 'logistics', label: 'Delivery & Logistics', sub: 'Orders ready for dispatch or pickup', icon: 'car-outline', bg: '#ecfeff', color: '#0f766e' },
  { key: 'payments', label: 'Payments & Khata', sub: 'Cash, UPI & B2B ledger records', icon: 'wallet-outline', bg: '#fef7e6', color: '#b45309' },
  { key: 'returns', label: 'Returns & Exchange', sub: 'Review & resolve return cases', icon: 'refresh-outline', bg: '#fef2f2', color: '#dc2626' },
  { key: 'branches', label: 'Branch & Team Control', sub: 'Switch location & transfer stock', icon: 'git-branch-outline', bg: '#f5f3ff', color: '#6d28d9' },
  { key: 'broadcast', label: 'Smart Broadcast', sub: 'Draft broadcast & share catalog', icon: 'megaphone-outline', bg: '#fff7ed', color: '#c2410c' },
  { key: 'automation', label: 'Automation & Feedback', sub: 'Pending customer follow-ups', icon: 'flash-outline', bg: '#ecfeff', color: '#0e7490' },
  { key: 'analytics', label: 'Business Analytics', sub: 'Payment mix & sales by location', icon: 'bar-chart-outline', bg: '#eef4ff', color: '#1d4ed8' },
  { key: 'customers', label: 'Active Network & Customers', sub: 'Contacts & pending follow-ups', icon: 'people-outline', bg: '#e8f3ee', color: '#0f3d2e' },
  { key: 'network_workspace', label: 'MessBee Network (+ Create ID)', sub: 'GRN verification, FY ledger & B2B orders', icon: 'swap-horizontal-outline', bg: '#e8f3ee', color: '#0f3d2e' },
  { key: 'purchase_workflow', label: 'Purchase & Restock Queue', sub: 'Supplier bills & low-stock restocking', icon: 'cart-outline', bg: '#fef7e6', color: '#b45309' },
  { key: 'procurement', label: 'PO, GRN & Vendor Payables', sub: 'Purchase orders, GRN receiving, payments & returns', icon: 'briefcase-outline', bg: '#e8f3ee', color: '#0f3d2e' },
  { key: 'stock_audit', label: 'Stock Audit & Alerts', sub: 'Physical counts, low & out-of-stock', icon: 'clipboard-outline', bg: '#fef2f2', color: '#dc2626' },
  { key: 'stock_count', label: 'Stock Counts & Cycle Audit', sub: 'Create warehouse counts & post variances', icon: 'checkmark-done-outline', bg: '#ecfdf5', color: '#059669' },
  { key: 'stock_transfers', label: 'Stock Transfers & Batches', sub: 'Inter-branch movement & expiry watch', icon: 'repeat-outline', bg: '#f5f3ff', color: '#6d28d9' },
  { key: 'batch_management', label: 'Batch & Expiry Management', sub: 'Create batches, adjust qty & expiry alerts', icon: 'layers-outline', bg: '#fff7ed', color: '#c2410c' },
  { key: 'gst_tax', label: 'GST & Tax Compliance', sub: 'Output GST, Input ITC & net payable', icon: 'calculator-outline', bg: '#eef4ff', color: '#1d4ed8' },
  { key: 'accounting', label: 'Double-Entry Accounting', sub: 'Chart of accounts, vouchers, P&L & balance sheet', icon: 'book-outline', bg: '#e8f3ee', color: '#0f3d2e' },
  { key: 'sales_pipeline', label: 'Sales Orders, Deliveries & Receipts', sub: 'SO approvals, delivery challans, returns & receipts', icon: 'trending-up-outline', bg: '#e8f3ee', color: '#0f3d2e' },
  { key: 'create_invoice', label: 'Create Sales Invoice', sub: 'Multi-item tax invoice with stock deduction', icon: 'document-outline', bg: '#eef4ff', color: '#2563eb' },
  { key: 'create_purchase', label: 'Create Purchase Bill', sub: 'Supplier stock intake & GST input bill', icon: 'document-text-outline', bg: '#fef7e6', color: '#b45309' },
  { key: 'stock_fields', label: 'Stock Fields & Units Master', sub: 'Custom SKU attributes, sections & unit codes', icon: 'options-outline', bg: '#f5f3ff', color: '#6d28d9' },
  { key: 'inventory_report', label: 'Inventory Valuation Report', sub: 'Cost vs selling value, branch & expiry breakdown', icon: 'pie-chart-outline', bg: '#ecfdf5', color: '#059669' },
  { key: 'gst_report', label: 'GST & ITC Summary Report', sub: 'CGST/SGST tax statement across bills', icon: 'receipt-outline', bg: '#eef4ff', color: '#1d4ed8' },
  { key: 'suppliers', label: 'Suppliers & Purchases', sub: 'Vendor directory & purchase history', icon: 'business-outline', bg: '#fff7ed', color: '#c2410c' },
  { key: 'categories_customers', label: 'Categories & Customers', sub: 'Product category & customer CRM directory', icon: 'people-circle-outline', bg: '#ecfeff', color: '#0f766e' },
  { key: 'billing_settings', label: 'Billing & Invoice Settings', sub: 'Invoice prefix, terms & tax preferences', icon: 'settings-outline', bg: '#f1f5f9', color: '#475569' },
  { key: 'business_profile', label: 'Business Profile & Bank/UPI', sub: 'GSTIN, UPI ID & settlement bank details', icon: 'person-circle-outline', bg: '#e8f3ee', color: '#0f3d2e' },
  { key: 'catalog_builder', label: 'Catalog & Quote Builder', sub: 'Pick SKUs & share direct storefront link', icon: 'pricetags-outline', bg: '#e8f3ee', color: '#0f3d2e' },
  { key: 'network_masters', label: 'Categories & Partner Masters', sub: 'Manage categories & onboard partners', icon: 'folder-open-outline', bg: '#ecfeff', color: '#0f766e' },
];

export default function BusinessMoreTab({
  refreshing,
  onRefresh,
  onBackHome,
  onOpenAppTile,
}) {
  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={TOKENS.forest} />}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.topBlock}>
        <TouchableOpacity style={styles.backLink} onPress={onBackHome}>
          <Ionicons name="chevron-back" size={16} color={TOKENS.forest} />
          <Text style={styles.backLinkText}>Back to Home</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Business Apps</Text>
        <Text style={styles.sub}>Explore your business operating tools.</Text>
      </View>

      <View style={styles.list}>
        {MORE_APPS.map((app) => (
          <TouchableOpacity
            key={app.key}
            style={styles.appRow}
            activeOpacity={0.82}
            onPress={() => onOpenAppTile(app.key)}
          >
            <View style={[styles.iconBox, { backgroundColor: app.bg }]}>
              <Ionicons name={app.icon} size={20} color={app.color} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.appTitle}>{app.label}</Text>
              <Text style={styles.appSub}>{app.sub}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={TOKENS.muted} />
          </TouchableOpacity>
        ))}
      </View>

      <View style={{ height: 105 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: TOKENS.surface },
  content: { paddingBottom: 20 },
  topBlock: {
    backgroundColor: TOKENS.white,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
  },
  backLink: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 6 },
  backLinkText: { fontSize: 12.5, fontWeight: '700', color: TOKENS.forest },
  title: { fontSize: 21, fontWeight: '900', color: TOKENS.ink },
  sub: { fontSize: 12, color: TOKENS.muted, marginTop: 2 },
  list: { padding: 16, gap: 10 },
  appRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: TOKENS.line,
    gap: 12,
  },
  iconBox: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  appTitle: { fontSize: 14.5, fontWeight: '800', color: TOKENS.ink },
  appSub: { fontSize: 12, color: TOKENS.muted, marginTop: 2 },
});
