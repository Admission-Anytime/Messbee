import React, { useState, useEffect, useCallback, useMemo } from 'react';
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
import { salesService, purchaseService, reportsService } from '../../services/api';
import InventoryMenuModal from './InventoryMenuModal';

const fmtInr = (n) =>
  `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function GstReportScreen({ navigation }) {
  const [activeTab, setActiveTab] = useState('SALES'); // 'SALES' | 'PURCHASE'
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);

  const [salesList, setSalesList] = useState([]);
  const [purchasesList, setPurchasesList] = useState([]);
  const [salesReport, setSalesReport] = useState(null);
  const [purchaseReport, setPurchaseReport] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [sales, purchases, sRep, pRep] = await Promise.all([
        salesService.getSales('', 1, 50).catch(() => []),
        purchaseService.getPurchases(1, 50).catch(() => []),
        reportsService.getSalesReport().catch(() => null),
        reportsService.getPurchaseReport().catch(() => null),
      ]);
      setSalesList(Array.isArray(sales) ? sales : []);
      setPurchasesList(Array.isArray(purchases) ? purchases : []);
      setSalesReport(sRep);
      setPurchaseReport(pRep);
    } catch (err) {
      console.warn('GstReport load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const currentList = activeTab === 'SALES' ? salesList : purchasesList;

  const gstTotals = useMemo(() => {
    let taxable = 0;
    let totalGst = 0;

    currentList.forEach((doc) => {
      const total = Number(doc.grandTotal ?? doc.totalAmount ?? 0);
      let tax = Number(doc.taxAmount ?? doc.gstAmount ?? 0);
      if (tax === 0 && Array.isArray(doc.products)) {
        tax = doc.products.reduce((s, p) => {
          const qty = Number(p.quantity || 0);
          const price = Number(p.sellingPrice ?? p.purchasePrice ?? 0);
          const gstPct = Number(p.gst || 0);
          return s + (qty * price * gstPct) / 100;
        }, 0);
      }
      const sub = Number(doc.subtotal ?? Math.max(0, total - tax));
      taxable += Math.max(0, sub);
      totalGst += Math.max(0, tax);
    });

    if (totalGst === 0 && activeTab === 'SALES' && salesReport?.totalTax) {
      totalGst = Number(salesReport.totalTax);
    }
    if (totalGst === 0 && activeTab === 'PURCHASE' && purchaseReport?.totalTax) {
      totalGst = Number(purchaseReport.totalTax);
    }

    const cgst = totalGst / 2;
    const sgst = totalGst / 2;
    return { taxable, totalGst, cgst, sgst };
  }, [currentList, activeTab, salesReport, purchaseReport]);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn}>
          <Ionicons name="chevron-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>GST Report</Text>
          <Text style={styles.headerSub}>Output & Input tax summary</Text>
        </View>
        <TouchableOpacity onPress={() => setMenuVisible(true)} style={styles.iconBtn}>
          <Ionicons name="menu-outline" size={22} color="#0F172A" />
        </TouchableOpacity>
      </View>

      {/* Sales GST / Purchase GST Switch */}
      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'SALES' && styles.tabBtnActive]}
          onPress={() => setActiveTab('SALES')}
        >
          <Text style={[styles.tabText, activeTab === 'SALES' && styles.tabTextActive]}>
            Sales GST (Output)
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'PURCHASE' && styles.tabBtnActive]}
          onPress={() => setActiveTab('PURCHASE')}
        >
          <Text style={[styles.tabText, activeTab === 'PURCHASE' && styles.tabTextActive]}>
            Purchase GST (Input)
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#00B67A" style={{ marginTop: 60 }} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.body}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadData();
              }}
              colors={['#00B67A']}
            />
          }
        >
          {/* Dark Green Total GST Card */}
          <View style={styles.darkHeroCard}>
            <Text style={styles.heroLabel}>
              {activeTab === 'SALES' ? 'TOTAL OUTPUT GST' : 'TOTAL INPUT GST'}
            </Text>
            <Text style={styles.heroValue}>{fmtInr(gstTotals.totalGst)}</Text>
            <Text style={styles.heroSub}>
              Taxable Value: {fmtInr(gstTotals.taxable)} • {currentList.length} records
            </Text>
          </View>

          {/* CGST / SGST Split */}
          <View style={styles.splitRow}>
            <View style={styles.splitCard}>
              <Text style={styles.splitLabel}>CGST (50%)</Text>
              <Text style={styles.splitVal}>{fmtInr(gstTotals.cgst)}</Text>
            </View>
            <View style={styles.splitCard}>
              <Text style={styles.splitLabel}>SGST (50%)</Text>
              <Text style={styles.splitVal}>{fmtInr(gstTotals.sgst)}</Text>
            </View>
          </View>

          <Text style={styles.sectionTitle}>
            {activeTab === 'SALES' ? 'Output GST by Invoice' : 'Input GST by Purchase Bill'}
          </Text>

          {currentList.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="calculator-outline" size={32} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No GST records found</Text>
              <Text style={styles.emptySub}>
                Create a {activeTab === 'SALES' ? 'sales invoice' : 'purchase bill'} to track GST.
              </Text>
            </View>
          ) : (
            currentList.map((doc, idx) => {
              const total = Number(doc.grandTotal ?? doc.totalAmount ?? 0);
              let tax = Number(doc.taxAmount ?? doc.gstAmount ?? 0);
              if (tax === 0 && Array.isArray(doc.products)) {
                tax = doc.products.reduce((s, p) => {
                  const qty = Number(p.quantity || 0);
                  const price = Number(p.sellingPrice ?? p.purchasePrice ?? 0);
                  const gstPct = Number(p.gst || 0);
                  return s + (qty * price * gstPct) / 100;
                }, 0);
              }
              return (
                <View key={doc._id || idx} style={styles.rowCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>
                      {doc.invoiceNumber || doc.billNumber || `#${idx + 1}`}
                    </Text>
                    <Text style={styles.rowSub}>
                      {doc.customer?.customerName ||
                        doc.customer?.name ||
                        doc.supplier?.companyName ||
                        doc.supplier?.name ||
                        'Party'}{' '}
                      • Total: {fmtInr(total)}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.gstAmt}>{fmtInr(tax)}</Text>
                    <Text style={styles.gstTag}>GST</Text>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      )}

      <InventoryMenuModal
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        navigation={navigation}
        activeRoute="GstReport"
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC', paddingTop: Platform.OS === 'android' ? 4 : 0 },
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
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  headerSub: { fontSize: 11.5, color: '#64748B', marginTop: 1 },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  tabBtn: { flex: 1, paddingVertical: 9, borderRadius: 10, backgroundColor: '#F1F5F9', alignItems: 'center' },
  tabBtnActive: { backgroundColor: '#EDF9F2', borderWidth: 1, borderColor: '#00B67A' },
  tabText: { fontSize: 12, fontWeight: '600', color: '#64748B' },
  tabTextActive: { color: '#00875A', fontWeight: '700' },
  body: { padding: 16, paddingBottom: 40 },
  darkHeroCard: { backgroundColor: '#064E3B', borderRadius: 18, padding: 18, marginBottom: 14 },
  heroLabel: { fontSize: 10.5, fontWeight: '800', color: '#A7F3D0', letterSpacing: 0.7 },
  heroValue: { fontSize: 28, fontWeight: '900', color: '#FFFFFF', marginTop: 4 },
  heroSub: { fontSize: 12, color: '#D1FAE5', marginTop: 4 },
  splitRow: { flexDirection: 'row', gap: 10, marginBottom: 18 },
  splitCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 14,
  },
  splitLabel: { fontSize: 11.5, color: '#64748B', fontWeight: '600' },
  splitVal: { fontSize: 17, fontWeight: '800', color: '#0F172A', marginTop: 4 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A', marginBottom: 10 },
  emptyBox: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 26,
    alignItems: 'center',
  },
  emptyTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A', marginTop: 8 },
  emptySub: { fontSize: 12, color: '#64748B', textAlign: 'center', marginTop: 4 },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 13,
    marginBottom: 8,
  },
  rowTitle: { fontSize: 13.5, fontWeight: '700', color: '#0F172A' },
  rowSub: { fontSize: 11.5, color: '#64748B', marginTop: 2 },
  gstAmt: { fontSize: 14, fontWeight: '800', color: '#00875A' },
  gstTag: { fontSize: 10, fontWeight: '700', color: '#94A3B8' },
});
