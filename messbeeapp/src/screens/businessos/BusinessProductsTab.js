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

export default function BusinessProductsTab({
  navigation,
  products,
  refreshing,
  onRefresh,
}) {
  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState('all'); // 'all' | 'in' | 'low' | 'out'

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const qty = Number(p.currentStock || 0);
      const min = Number(p.minimumStock || 0);
      if (stockFilter === 'in' && qty <= 0) return false;
      if (stockFilter === 'low' && !(qty > 0 && qty <= min)) return false;
      if (stockFilter === 'out' && qty > 0) return false;
      if (!q) return true;
      return `${p.name || ''} ${p.sku || ''} ${p.barcode || ''}`.toLowerCase().includes(q);
    });
  }, [products, search, stockFilter]);

  return (
    <View style={styles.container}>
      <View style={styles.topSection}>
        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={16} color="#94A3B8" />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Search product name, SKU or barcode..."
              placeholderTextColor="#94A3B8"
            />
          </View>
          <TouchableOpacity
            style={[styles.addBtn, { backgroundColor: '#0F172A' }]}
            onPress={() => navigation.navigate('BusinessStockAudit')}
          >
            <Ionicons name="clipboard-outline" size={16} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Audit</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.addBtn} onPress={() => navigation.navigate('AddProduct')}>
            <Ionicons name="add" size={18} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Add</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.filterRow}>
          {[
            ['all', 'All'],
            ['in', 'In Stock'],
            ['low', 'Low Stock'],
            ['out', 'Out of Stock'],
          ].map(([key, label]) => (
            <TouchableOpacity
              key={key}
              style={[styles.filterPill, stockFilter === key && styles.filterPillActive]}
              onPress={() => setStockFilter(key)}
            >
              <Text style={[styles.filterText, stockFilter === key && styles.filterTextActive]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item, idx) => String(item._id || idx)}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#10B981']} />}
        renderItem={({ item }) => {
          const qty = Number(item.currentStock || 0);
          const min = Number(item.minimumStock || 0);
          const isOut = qty <= 0;
          const isLow = qty > 0 && qty <= min;

          return (
            <TouchableOpacity
              style={styles.card}
              onPress={() => navigation.navigate('ProductDetails', { product: item })}
              activeOpacity={0.8}
            >
              <View style={styles.cardTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
                  <Text style={styles.sku}>SKU: {item.sku || '—'}{item.barcode ? ` · ${item.barcode}` : ''}</Text>
                </View>
                <View style={[styles.stockBadge, isOut ? styles.badgeRed : isLow ? styles.badgeAmber : styles.badgeGreen]}>
                  <Text style={[styles.stockBadgeText, isOut ? styles.textRed : isLow ? styles.textAmber : styles.textGreen]}>
                    {qty} {item.unit || 'pcs'}
                  </Text>
                </View>
              </View>

              <View style={styles.priceRow}>
                <Text style={styles.priceItem}>
                  Purchase: <Text style={styles.priceVal}>₹{Number(item.purchasePrice || 0).toLocaleString('en-IN')}</Text>
                </Text>
                <Text style={styles.priceItem}>
                  Selling: <Text style={[styles.priceVal, { color: '#059669' }]}>₹{Number(item.sellingPrice || 0).toLocaleString('en-IN')}</Text>
                </Text>
              </View>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="cube-outline" size={40} color="#CBD5E1" />
            <Text style={styles.emptyTitle}>No Products Found</Text>
            <Text style={styles.emptySub}>Tap + Add to create your first inventory item.</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  topSection: { padding: 14, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E2E8F0', gap: 10 },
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
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#10B981', paddingHorizontal: 14, height: 40, borderRadius: 12 },
  addBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  filterRow: { flexDirection: 'row', gap: 8 },
  filterPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: '#F1F5F9' },
  filterPillActive: { backgroundColor: '#0B3B28' },
  filterText: { fontSize: 11.5, fontWeight: '700', color: '#475569' },
  filterTextActive: { color: '#FFFFFF' },
  listContent: { padding: 14, paddingBottom: 110, gap: 10 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#E2E8F0' },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  name: { fontSize: 14.5, fontWeight: '800', color: '#0F172A' },
  sku: { fontSize: 11.5, color: '#64748B', marginTop: 2, fontWeight: '500' },
  stockBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeGreen: { backgroundColor: '#ECFDF5' },
  badgeAmber: { backgroundColor: '#FEF3C7' },
  badgeRed: { backgroundColor: '#FEE2E2' },
  stockBadgeText: { fontSize: 11.5, fontWeight: '800' },
  textGreen: { color: '#059669' },
  textAmber: { color: '#B45309' },
  textRed: { color: '#DC2626' },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  priceItem: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  priceVal: { fontWeight: '800', color: '#0F172A' },
  emptyBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 48, gap: 6 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#334155', marginTop: 6 },
  emptySub: { fontSize: 12.5, color: '#94A3B8' },
});
