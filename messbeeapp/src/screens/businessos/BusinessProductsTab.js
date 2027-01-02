import React, { useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { commerceService, inventoryService } from '../../services/api';

const TOKENS = {
  forest: '#0f3d2e',
  ink: '#172a23',
  muted: '#50645a',
  surface: '#f6f8f7',
  line: '#e1e9e4',
  white: '#ffffff',
  mintSoft: '#e8f3ee',
  amberBg: '#fef7e6',
  amberText: '#b45309',
  redBg: '#fef2f2',
  redText: '#dc2626',
};

const formatINR = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

export default function BusinessProductsTab({
  refreshing,
  onRefresh,
  selectedBranch,
  products,
  initialFilter = 'all',
  initialBulkEdit = false,
  onBackHome,
  onOpenAddProduct,
  onOpenTransferStock,
  onOpenEditProduct,
  onOpenProductDetails,
  onToggleProductActive,
}) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState(initialFilter); // 'all' | 'in' | 'low' | 'out'
  const [bulkMode, setBulkMode] = useState(initialBulkEdit);
  const [draftEdits, setDraftEdits] = useState({});
  const [savingBulk, setSavingBulk] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(15);

  const counts = useMemo(() => {
    let inStock = 0;
    let low = 0;
    let out = 0;
    products.forEach((p) => {
      const qty = Number(p.stock ?? p.currentStock ?? 0);
      const min = Number(p.lowStockThreshold ?? p.minimumStock ?? 5);
      if (qty <= 0) out += 1;
      else if (qty <= min) low += 1;
      else inStock += 1;
    });
    return { all: products.length, inStock, low, out };
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const qty = Number(p.stock ?? p.currentStock ?? 0);
      const min = Number(p.lowStockThreshold ?? p.minimumStock ?? 5);
      if (filter === 'in' && qty <= 0) return false;
      if (filter === 'low' && (qty <= 0 || qty > min)) return false;
      if (filter === 'out' && qty > 0) return false;
      if (!q) return true;
      return (
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.sku || '').toLowerCase().includes(q) ||
        String(p.barcode || '').toLowerCase().includes(q)
      );
    });
  }, [filter, products, search]);

  const changedIds = useMemo(() => Object.keys(draftEdits), [draftEdits]);

  const updateDraft = (id, field, value) => {
    setDraftEdits((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || {}), [field]: value },
    }));
  };

  const handleSaveBulk = async () => {
    if (changedIds.length === 0) return;
    setSavingBulk(true);
    try {
      for (const id of changedIds) {
        const d = draftEdits[id];
        const prodUpdate = {};
        if (d.price !== undefined) {
          prodUpdate.price = Number(d.price);
          prodUpdate.sellingPrice = Number(d.price);
        }
        if (d.wholesalePrice !== undefined) prodUpdate.wholesalePrice = Number(d.wholesalePrice);
        if (d.isActive !== undefined) {
          prodUpdate.isActive = d.isActive;
          prodUpdate.status = d.isActive ? 'active' : 'inactive';
        }
        if (Object.keys(prodUpdate).length > 0) {
          await commerceService.updateProduct(id, prodUpdate);
        }
        if (d.stock !== undefined) {
          await inventoryService.adjustStock(id, Number(d.stock), 'Bulk rate & stock edit');
        }
      }
      setDraftEdits({});
      setBulkMode(false);
      Alert.alert('Saved', 'Bulk rate & stock updates saved.');
      onRefresh();
    } catch (err) {
      Alert.alert('Save Failed', err?.response?.data?.message || err.message || 'Unable to save bulk edits.');
    } finally {
      setSavingBulk(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBlock}>
        <TouchableOpacity style={styles.backLink} onPress={onBackHome}>
          <Ionicons name="chevron-back" size={16} color={TOKENS.forest} />
          <Text style={styles.backLinkText}>Back to Home</Text>
        </TouchableOpacity>
        <Text style={styles.title}>{bulkMode ? 'Bulk edit rates & stock' : 'Products'}</Text>
        <Text style={styles.sub}>
          {products.length} SKUs · {selectedBranch ? selectedBranch.name : 'All Branches'}
        </Text>

        {bulkMode ? (
          <View style={styles.bulkBar}>
            <Text style={styles.bulkCount}>{changedIds.length} product(s) with unsaved changes</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity
                style={styles.outlineBtn}
                onPress={() => {
                  setDraftEdits({});
                  setBulkMode(false);
                }}
              >
                <Text style={styles.outlineBtnText}>Cancel edits</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, (changedIds.length === 0 || savingBulk) && { opacity: 0.5 }]}
                disabled={changedIds.length === 0 || savingBulk}
                onPress={handleSaveBulk}
              >
                <Text style={styles.primaryBtnText}>{savingBulk ? 'Saving...' : 'Save changes'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <>
            <View style={styles.actionRow}>
              <TouchableOpacity style={styles.primaryBtn} onPress={onOpenAddProduct}>
                <Ionicons name="add" size={15} color={TOKENS.white} />
                <Text style={styles.primaryBtnText}>Add Product / SKU</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.outlineBtn} onPress={onOpenTransferStock}>
                <Text style={styles.outlineBtnText}>Transfer stock</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.outlineBtn} onPress={() => setBulkMode(true)}>
                <Text style={styles.outlineBtnText}>Update Rates</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.searchBox}>
              <Ionicons name="search-outline" size={16} color={TOKENS.muted} />
              <TextInput
                style={styles.searchInput}
                value={search}
                onChangeText={setSearch}
                placeholder="Search by product, batch or barcode"
                placeholderTextColor={TOKENS.muted}
              />
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
              {[
                { key: 'all', label: `All products · ${counts.all}` },
                { key: 'in', label: `In Stock · ${counts.inStock}` },
                { key: 'low', label: `Low Stock · ${counts.low}` },
                { key: 'out', label: `Out of Stock · ${counts.out}` },
              ].map((f) => {
                const active = filter === f.key;
                return (
                  <TouchableOpacity
                    key={f.key}
                    style={[styles.pill, active && styles.pillActive]}
                    onPress={() => setFilter(f.key)}
                  >
                    <Text style={[styles.pillText, active && styles.pillTextActive]}>{f.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </>
        )}
      </View>

      <FlatList
        data={filtered.slice(0, visibleLimit)}
        keyExtractor={(item, idx) => String(item._id || item.id || idx)}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={TOKENS.forest} />}
        ListFooterComponent={
          filtered.length > visibleLimit ? (
            <TouchableOpacity
              style={{
                backgroundColor: TOKENS.white,
                borderWidth: 1,
                borderColor: TOKENS.line,
                borderRadius: 12,
                paddingVertical: 12,
                alignItems: 'center',
                marginTop: 6,
              }}
              onPress={() => setVisibleLimit((prev) => prev + 15)}
            >
              <Text style={{ fontSize: 13, fontWeight: '800', color: TOKENS.forest }}>
                Show more products ({filtered.length - visibleLimit} remaining)
              </Text>
            </TouchableOpacity>
          ) : null
        }
        renderItem={({ item }) => {
          const id = item._id || item.id;
          const qty = Number(item.stock ?? item.currentStock ?? 0);
          const min = Number(item.lowStockThreshold ?? item.minimumStock ?? 5);
          const price = Number(item.price ?? item.sellingPrice ?? 0);
          const isLow = qty > 0 && qty <= min;
          const isOut = qty <= 0;
          const isActive = item.status !== 'inactive' && item.isActive !== false;

          if (bulkMode) {
            const draft = draftEdits[id] || {};
            const wholesale = Number(item.wholesalePrice ?? price);
            const draftActive = draft.isActive !== undefined ? draft.isActive : isActive;
            return (
              <View style={styles.card}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[styles.prodName, { flex: 1 }]} numberOfLines={1}>{item.name}</Text>
                  <TouchableOpacity
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}
                    onPress={() => updateDraft(id, 'isActive', !draftActive)}
                  >
                    <Ionicons
                      name={draftActive ? 'checkbox' : 'square-outline'}
                      size={18}
                      color={draftActive ? TOKENS.forest : TOKENS.muted}
                    />
                    <Text style={{ fontSize: 11.5, fontWeight: '700', color: TOKENS.ink }}>Active</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.bulkInputs}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.bulkLbl}>Retail MRP (₹)</Text>
                    <TextInput
                      style={styles.bulkInput}
                      value={draft.price !== undefined ? String(draft.price) : String(price)}
                      onChangeText={(v) => updateDraft(id, 'price', v)}
                      keyboardType="decimal-pad"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.bulkLbl}>Wholesale (₹)</Text>
                    <TextInput
                      style={styles.bulkInput}
                      value={draft.wholesalePrice !== undefined ? String(draft.wholesalePrice) : String(wholesale)}
                      onChangeText={(v) => updateDraft(id, 'wholesalePrice', v)}
                      keyboardType="decimal-pad"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.bulkLbl}>Stock Units</Text>
                    <TextInput
                      style={styles.bulkInput}
                      value={draft.stock !== undefined ? String(draft.stock) : String(qty)}
                      onChangeText={(v) => updateDraft(id, 'stock', v)}
                      keyboardType="numeric"
                    />
                  </View>
                </View>
              </View>
            );
          }

          return (
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <View style={styles.prodIcon}>
                  <Ionicons name="pricetag-outline" size={18} color={TOKENS.forest} />
                </View>
                <TouchableOpacity
                  style={{ flex: 1 }}
                  onPress={() => onOpenProductDetails && onOpenProductDetails(item)}
                >
                  <Text style={styles.prodName} numberOfLines={1}>{item.name}</Text>
                  <Text style={styles.prodMeta}>
                    {formatINR(price)} · {item.sku ? `SKU ${item.sku}` : 'Standard'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.editBtn} onPress={() => onOpenEditProduct(item)}>
                  <Text style={styles.editBtnText}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={{ padding: 6, borderRadius: 8, backgroundColor: TOKENS.redBg }}
                  onPress={() =>
                    Alert.alert('Delete Product?', `Remove "${item.name}" from catalog?`, [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Delete',
                        style: 'destructive',
                        onPress: async () => {
                          try {
                            await commerceService.deleteProduct(id);
                            onRefresh();
                          } catch (err) {
                            Alert.alert('Delete Failed', err?.response?.data?.message || err.message);
                          }
                        },
                      },
                    ])
                  }
                >
                  <Ionicons name="trash-outline" size={14} color={TOKENS.redText} />
                </TouchableOpacity>
                <Switch
                  value={isActive}
                  onValueChange={(v) => onToggleProductActive(item, v)}
                  trackColor={{ false: '#cbd5e1', true: TOKENS.mintSoft }}
                  thumbColor={isActive ? TOKENS.forest : '#94a3b8'}
                />
              </View>
              <View style={styles.stockRow}>
                <View
                  style={[
                    styles.stockPill,
                    isOut ? styles.pillOut : isLow ? styles.pillLow : styles.pillOk,
                  ]}
                >
                  <Text
                    style={[
                      styles.stockPillText,
                      isOut ? styles.textOut : isLow ? styles.textLow : styles.textOk,
                    ]}
                  >
                    {selectedBranch ? selectedBranch.name : 'Stock'}: {qty} {item.unit || 'units'}
                  </Text>
                </View>
              </View>
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="pricetag-outline" size={38} color={TOKENS.muted} />
            <Text style={styles.emptyTitle}>No products found</Text>
            <Text style={styles.emptySub}>Tap + Add Product / SKU above to create your first product.</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: TOKENS.surface },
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
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: TOKENS.forest,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  primaryBtnText: { fontSize: 12, fontWeight: '800', color: TOKENS.white },
  outlineBtn: {
    borderWidth: 1,
    borderColor: TOKENS.line,
    backgroundColor: TOKENS.surface,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 10,
  },
  outlineBtnText: { fontSize: 12, fontWeight: '700', color: TOKENS.ink },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 10,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13.5, color: TOKENS.ink, padding: 0 },
  pill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    marginRight: 8,
  },
  pillActive: { backgroundColor: TOKENS.forest, borderColor: TOKENS.forest },
  pillText: { fontSize: 12, fontWeight: '700', color: TOKENS.ink },
  pillTextActive: { color: TOKENS.white },
  bulkBar: { marginTop: 10, gap: 8 },
  bulkCount: { fontSize: 12, fontWeight: '700', color: TOKENS.muted },
  listContent: { padding: 16, paddingBottom: 110, gap: 10 },
  card: {
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: TOKENS.line,
    gap: 10,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  prodIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: TOKENS.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prodName: { fontSize: 14, fontWeight: '800', color: TOKENS.ink },
  prodMeta: { fontSize: 12, color: TOKENS.muted, marginTop: 2 },
  editBtn: {
    borderWidth: 1,
    borderColor: TOKENS.line,
    backgroundColor: TOKENS.surface,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  editBtnText: { fontSize: 11.5, fontWeight: '700', color: TOKENS.ink },
  stockRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  stockPill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  pillOk: { backgroundColor: TOKENS.mintSoft },
  pillLow: { backgroundColor: TOKENS.amberBg },
  pillOut: { backgroundColor: TOKENS.redBg },
  stockPillText: { fontSize: 11.5, fontWeight: '700' },
  textOk: { color: TOKENS.forest },
  textLow: { color: TOKENS.amberText },
  textOut: { color: TOKENS.redText },
  bulkInputs: { flexDirection: 'row', gap: 10 },
  bulkLbl: { fontSize: 11, fontWeight: '700', color: TOKENS.muted, marginBottom: 4 },
  bulkInput: {
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13.5,
    color: TOKENS.ink,
  },
  emptyBox: {
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: TOKENS.line,
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: TOKENS.ink },
  emptySub: { fontSize: 12.5, color: TOKENS.muted, textAlign: 'center' },
});
