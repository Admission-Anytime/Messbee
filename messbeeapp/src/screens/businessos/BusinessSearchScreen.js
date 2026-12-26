import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  businessOsService,
  commerceService,
  customerService,
  purchaseService,
  salesService,
  supplierService,
} from '../../services/api';

const COLORS = {
  bg: '#F4F7F5',
  surface: '#FFFFFF',
  surfaceMuted: '#F8FAF8',
  border: '#E4ECE7',
  brandDark: '#0C3B2A',
  brand: '#135D3E',
  brandSoft: '#E5F3EC',
  text: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
};

const formatCurrency = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

export default function BusinessSearchScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState('all'); // 'all' | 'products' | 'sales' | 'purchases' | 'parties'

  const [products, setProducts] = useState([]);
  const [sales, setSales] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [suppliers, setSuppliers] = useState([]);

  const loadAll = useCallback(async (searchText = '') => {
    try {
      const ws = await businessOsService.searchWorkspace(searchText);
      if (ws) {
        setProducts(Array.isArray(ws.products) ? ws.products : []);
        setSales(Array.isArray(ws.sales) ? ws.sales : []);
        setPurchases(Array.isArray(ws.purchases) ? ws.purchases : []);
        setCustomers(Array.isArray(ws.customers) ? ws.customers : []);
        setSuppliers(Array.isArray(ws.suppliers) ? ws.suppliers : []);
        return;
      }
      const [prods, sls, purs, custs, sups] = await Promise.all([
        commerceService.getProducts(),
        salesService.getSales('', 1, 30),
        purchaseService.getPurchases(1, 30),
        customerService.getCustomers('', 1, 40),
        supplierService.getSuppliers(''),
      ]);
      setProducts(Array.isArray(prods) ? prods : []);
      setSales(Array.isArray(sls) ? sls : []);
      setPurchases(Array.isArray(purs) ? purs : []);
      setCustomers(Array.isArray(custs) ? custs : []);
      setSuppliers(Array.isArray(sups) ? sups : []);
    } catch (err) {
      console.warn('BusinessSearch load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadAll(query);
    }, query ? 250 : 0);
    return () => clearTimeout(timer);
  }, [loadAll, query]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadAll(query);
  }, [loadAll, query]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = [];

    if (scope === 'all' || scope === 'products') {
      products.forEach((p) => {
        const title = p.name || 'Product';
        const sub = `SKU: ${p.sku || '—'} • Stock: ${Number(p.stock ?? p.currentStock ?? 0)}`;
        if (!q || title.toLowerCase().includes(q) || sub.toLowerCase().includes(q)) {
          list.push({
            id: `prod-${p._id || p.id}`,
            type: 'Product',
            icon: 'cube-outline',
            title,
            sub,
            right: formatCurrency(p.price ?? p.sellingPrice ?? 0),
            onPress: () => navigation.navigate('ProductDetails', { productId: p._id || p.id, product: p }),
          });
        }
      });
    }

    if (scope === 'all' || scope === 'sales') {
      sales.forEach((s) => {
        const title = s.invoiceNumber || 'Sales Invoice';
        const party = s.customerName || s.customer?.customerName || 'Walk-in Customer';
        if (!q || title.toLowerCase().includes(q) || party.toLowerCase().includes(q)) {
          list.push({
            id: `sale-${s._id || s.id}`,
            type: 'Sale',
            icon: 'receipt-outline',
            title,
            sub: party,
            right: formatCurrency(s.grandTotal ?? s.totalAmount ?? 0),
            onPress: () => navigation.navigate('BillingInvoices'),
          });
        }
      });
    }

    if (scope === 'all' || scope === 'purchases') {
      purchases.forEach((p) => {
        const title = p.billNumber || p.invoiceNumber || 'Purchase Bill';
        const party = p.supplierName || p.supplier?.companyName || 'Supplier';
        if (!q || title.toLowerCase().includes(q) || party.toLowerCase().includes(q)) {
          list.push({
            id: `pur-${p._id || p.id}`,
            type: 'Purchase',
            icon: 'document-text-outline',
            title,
            sub: party,
            right: formatCurrency(p.grandTotal ?? p.totalAmount ?? 0),
            onPress: () => navigation.navigate('SuppliersPurchases'),
          });
        }
      });
    }

    if (scope === 'all' || scope === 'parties') {
      customers.forEach((c) => {
        const title = c.customerName || c.name || 'Customer';
        const sub = c.mobile || c.phone || c.email || 'Customer';
        if (!q || title.toLowerCase().includes(q) || sub.toLowerCase().includes(q)) {
          list.push({
            id: `cust-${c._id || c.id}`,
            type: 'Customer',
            icon: 'person-outline',
            title,
            sub,
            right: 'Customer',
            onPress: () => navigation.navigate('CategoriesCustomers'),
          });
        }
      });

      suppliers.forEach((s) => {
        const title = s.companyName || s.name || 'Supplier';
        const sub = s.mobile || s.phone || s.gstNumber || 'Supplier';
        if (!q || title.toLowerCase().includes(q) || sub.toLowerCase().includes(q)) {
          list.push({
            id: `sup-${s._id || s.id}`,
            type: 'Supplier',
            icon: 'business-outline',
            title,
            sub,
            right: 'Supplier',
            onPress: () => navigation.navigate('SuppliersPurchases'),
          });
        }
      });
    }

    return list.slice(0, 60);
  }, [customers, navigation, products, purchases, query, sales, scope, suppliers]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={18} color={COLORS.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            autoFocus
            placeholder="Search products, invoices, bills, parties..."
            placeholderTextColor={COLORS.textMuted}
          />
          {!!query && (
            <TouchableOpacity onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <View style={styles.scopeBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {[
            { key: 'all', label: 'All' },
            { key: 'products', label: `Products (${products.length})` },
            { key: 'sales', label: `Sales (${sales.length})` },
            { key: 'purchases', label: `Purchases (${purchases.length})` },
            { key: 'parties', label: `Parties (${customers.length + suppliers.length})` },
          ].map((s) => (
            <TouchableOpacity
              key={s.key}
              style={[styles.scopePill, scope === s.key && styles.scopePillActive]}
              onPress={() => setScope(s.key)}
            >
              <Text style={[styles.scopeText, scope === s.key && styles.scopeTextActive]}>{s.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={COLORS.brand} />
          <Text style={styles.loaderText}>Indexing live business records...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brand} />}
          showsVerticalScrollIndicator={false}
        >
          {results.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="search-outline" size={36} color={COLORS.textMuted} />
              <Text style={styles.emptyTitle}>No matching records</Text>
              <Text style={styles.emptySub}>Try another keyword or switch search scope.</Text>
            </View>
          ) : (
            results.map((r) => (
              <TouchableOpacity key={r.id} style={styles.rowCard} onPress={r.onPress} activeOpacity={0.82}>
                <View style={styles.rowIcon}>
                  <Ionicons name={r.icon} size={18} color={COLORS.brand} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{r.title}</Text>
                  <Text style={styles.rowSub} numberOfLines={1}>{r.sub}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.rowRight}>{r.right}</Text>
                  <Text style={styles.rowType}>{r.type}</Text>
                </View>
              </TouchableOpacity>
            ))
          )}
          <View style={{ height: 30 }} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 10,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14, color: COLORS.text, padding: 0 },
  scopeBar: {
    backgroundColor: COLORS.surface,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  scopePill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
  },
  scopePillActive: { backgroundColor: COLORS.brandSoft, borderColor: COLORS.brand },
  scopeText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  scopeTextActive: { color: COLORS.brandDark },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: COLORS.textMuted },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, gap: 10 },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: COLORS.text },
  emptySub: { fontSize: 12.5, color: COLORS.textMuted, textAlign: 'center' },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  rowSub: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
  rowRight: { fontSize: 13, fontWeight: '800', color: COLORS.text },
  rowType: { fontSize: 10.5, fontWeight: '700', color: COLORS.brand, marginTop: 2 },
});
