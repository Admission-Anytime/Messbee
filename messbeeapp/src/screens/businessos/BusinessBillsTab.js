import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export default function BusinessBillsTab({
  navigation,
  sales,
  purchases,
  refreshing,
  onRefresh,
}) {
  const [billType, setBillType] = useState('sales'); // 'sales' | 'purchases'
  const [search, setSearch] = useState('');

  const list = useMemo(() => {
    const raw = billType === 'sales' ? sales : purchases;
    const q = search.trim().toLowerCase();
    if (!q) return raw;
    return raw.filter((item) => {
      const party = billType === 'sales' ? item.customer?.customerName : item.supplier?.companyName;
      return `${item.invoiceNumber || ''} ${party || ''}`.toLowerCase().includes(q);
    });
  }, [billType, sales, purchases, search]);

  const totalAmount = useMemo(
    () => list.reduce((sum, item) => sum + Number(item.grandTotal || 0), 0),
    [list]
  );

  return (
    <View style={styles.container}>
      {/* Segmented Switch */}
      <View style={styles.topSection}>
        <View style={styles.segmentWrap}>
          <TouchableOpacity
            style={[styles.segmentBtn, billType === 'sales' && styles.segmentActive]}
            onPress={() => setBillType('sales')}
          >
            <Text style={[styles.segmentText, billType === 'sales' && styles.segmentTextActive]}>
              Sales Invoices ({sales.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.segmentBtn, billType === 'purchases' && styles.segmentActive]}
            onPress={() => setBillType('purchases')}
          >
            <Text style={[styles.segmentText, billType === 'purchases' && styles.segmentTextActive]}>
              Purchase Bills ({purchases.length})
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={16} color="#94A3B8" />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder={billType === 'sales' ? 'Search invoice # or customer...' : 'Search bill # or supplier...'}
              placeholderTextColor="#94A3B8"
            />
          </View>
          <TouchableOpacity
            style={styles.newBtn}
            onPress={() => navigation.navigate(billType === 'sales' ? 'CreateSalesInvoice' : 'CreatePurchaseBill')}
          >
            <Ionicons name="add" size={18} color="#FFFFFF" />
            <Text style={styles.newBtnText}>New</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.summaryStrip}>
          <Text style={styles.summaryText}>
            Showing <Text style={styles.bold}>{list.length}</Text> {billType === 'sales' ? 'invoices' : 'bills'}
          </Text>
          <Text style={styles.summaryVal}>
            Total: ₹{totalAmount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </Text>
        </View>
      </View>

      <FlatList
        data={list}
        keyExtractor={(item, idx) => String(item._id || idx)}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#10B981']} />}
        renderItem={({ item }) => {
          const partyName =
            billType === 'sales'
              ? item.customer?.customerName || 'Walk-in Customer'
              : item.supplier?.companyName || 'Supplier';
          const dateVal = item.salesDate || item.purchaseDate || item.createdAt;
          const dateLabel = dateVal ? new Date(dateVal).toLocaleDateString() : '—';
          const status = (item.paymentStatus || 'posted').replace('_', ' ').toUpperCase();

          return (
            <TouchableOpacity
              style={styles.card}
              activeOpacity={0.82}
              onPress={() =>
                navigation.navigate('BusinessBillDetail', {
                  billType: billType === 'sales' ? 'sale' : 'purchase',
                  billId: item._id,
                  billData: item,
                })
              }
            >
              <View style={styles.cardTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.invNo}>{item.invoiceNumber || 'BILL'}</Text>
                  <Text style={styles.partyName}>{partyName}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.amount}>₹{Number(item.grandTotal || 0).toLocaleString('en-IN')}</Text>
                  <View style={[styles.badge, item.paymentStatus === 'unpaid' ? styles.badgeWarn : styles.badgeOk]}>
                    <Text style={[styles.badgeText, item.paymentStatus === 'unpaid' ? styles.badgeTextWarn : styles.badgeTextOk]}>
                      {status}
                    </Text>
                  </View>
                </View>
              </View>
              <View style={styles.cardMeta}>
                <Text style={styles.metaText}>{dateLabel}</Text>
                <Text style={styles.metaText}>{(item.products || []).length} item(s)</Text>
              </View>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="receipt-outline" size={40} color="#CBD5E1" />
            <Text style={styles.emptyTitle}>No {billType === 'sales' ? 'Sales Invoices' : 'Purchase Bills'} Found</Text>
            <Text style={styles.emptySub}>Tap + New above to create your first entry.</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  topSection: { padding: 14, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E2E8F0', gap: 10 },
  segmentWrap: { flexDirection: 'row', backgroundColor: '#F1F5F9', borderRadius: 12, padding: 4 },
  segmentBtn: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
  segmentActive: { backgroundColor: '#0B3B28' },
  segmentText: { fontSize: 12.5, fontWeight: '700', color: '#475569' },
  segmentTextActive: { color: '#FFFFFF' },
  searchRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 40,
  },
  searchInput: { flex: 1, fontSize: 13, color: '#0F172A' },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#10B981',
    paddingHorizontal: 14,
    height: 40,
    borderRadius: 12,
  },
  newBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  summaryStrip: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryText: { fontSize: 12, color: '#64748B' },
  bold: { fontWeight: '700', color: '#0F172A' },
  summaryVal: { fontSize: 12.5, fontWeight: '800', color: '#059669' },
  listContent: { padding: 14, paddingBottom: 110, gap: 10 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#E2E8F0' },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  invNo: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  partyName: { fontSize: 12.5, color: '#475569', marginTop: 2, fontWeight: '600' },
  amount: { fontSize: 15, fontWeight: '800', color: '#059669' },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, marginTop: 4 },
  badgeOk: { backgroundColor: '#ECFDF5' },
  badgeWarn: { backgroundColor: '#FEF3C7' },
  badgeText: { fontSize: 10, fontWeight: '700' },
  badgeTextOk: { color: '#059669' },
  badgeTextWarn: { color: '#B45309' },
  cardMeta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  metaText: { fontSize: 11.5, color: '#94A3B8', fontWeight: '600' },
  emptyBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 48, gap: 6 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#334155', marginTop: 6 },
  emptySub: { fontSize: 12.5, color: '#94A3B8' },
});
