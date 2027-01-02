import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  authService,
  categoryService,
  commerceService,
  tenantSettingsService,
} from '../../services/api';
import { validateForm } from '../../utils/validation';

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
  red: '#DC2626',
};

const formatCurrency = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

export default function BusinessCatalogShareScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [businessName, setBusinessName] = useState('MessBee Store');
  const [networkId, setNetworkId] = useState('');

  const [selectedCategory, setSelectedCategory] = useState('all');
  const [inStockOnly, setInStockOnly] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState({});
  const [customIntro, setCustomIntro] = useState('Check out our live product catalog with direct zero-commission ordering:');
  const [formErrors, setFormErrors] = useState({});

  const loadData = useCallback(async () => {
    try {
      const [prods, cats, settings, user] = await Promise.all([
        commerceService.getProducts(),
        categoryService.getCategories(),
        tenantSettingsService.getSettings(),
        authService.getCurrentUser().catch(() => null),
      ]);
      setProducts(Array.isArray(prods) ? prods : []);
      setCategories(Array.isArray(cats) ? cats : []);
      const handle = settings?.businessNetwork?.networkId || settings?.businessNetwork?.handle || '';
      setNetworkId(handle);
      const bName = settings?.businessName || user?.companyName || user?.name || 'MessBee Store';
      setBusinessName(bName);
    } catch (err) {
      console.warn('BusinessCatalogShare load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [loadData]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const stock = Number(p.currentStock ?? p.stock ?? 0);
      if (inStockOnly && stock <= 0) return false;
      if (selectedCategory !== 'all') {
        const catId = p.categoryId?._id || p.categoryId || p.category;
        if (String(catId) !== String(selectedCategory)) return false;
      }
      if (!q) return true;
      return (
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.sku || '').toLowerCase().includes(q)
      );
    });
  }, [products, inStockOnly, selectedCategory, search]);

  const toggleProduct = (id) => {
    setSelectedIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const selectedList = useMemo(
    () => products.filter((p) => selectedIds[p._id || p.id]),
    [products, selectedIds]
  );

  const selectedTotalValue = useMemo(
    () => selectedList.reduce((acc, p) => acc + Number(p.price ?? p.sellingPrice ?? 0), 0),
    [selectedList]
  );

  const storeLink = networkId
    ? `https://messbee.com/store/${encodeURIComponent(networkId)}`
    : 'https://messbee.com/store';

  const handleShareCatalog = async () => {
    const { isValid, errors } = validateForm({
      customIntro: {
        value: customIntro,
        required: true,
        minLength: 5,
        label: 'Share Message',
      },
    });
    setFormErrors(errors);
    if (!isValid) return;

    const listToShare = selectedList.length > 0 ? selectedList : filteredProducts.slice(0, 15);
    if (listToShare.length === 0) {
      Alert.alert('No Products', 'Select or filter at least one product to share.');
      return;
    }

    const lines = listToShare.map((p, idx) => {
      const price = formatCurrency(p.price ?? p.sellingPrice ?? 0);
      const stock = Number(p.currentStock ?? p.stock ?? 0);
      return `${idx + 1}. ${p.name} — ${price}${stock > 0 ? ` (${stock} in stock)` : ' (Out of stock)'}`;
    });

    const message = [
      `*${businessName}*`,
      customIntro.trim(),
      `\n${lines.join('\n')}`,
      `\nDirect Store Link: ${storeLink}`,
      networkId ? `MessBee Network ID: @${networkId}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await Share.share({ message });
    } catch (err) {
      console.warn('Share catalog error:', err.message);
    }
  };

  const handleSelectAllVisible = () => {
    const next = { ...selectedIds };
    const allSelected = filteredProducts.every((p) => next[p._id || p.id]);
    filteredProducts.forEach((p) => {
      next[p._id || p.id] = !allSelected;
    });
    setSelectedIds(next);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerEyebrow}>DIRECT CATALOG SHARE</Text>
          <Text style={styles.headerTitle} numberOfLines={1}>Storefront & Quote Builder</Text>
        </View>
        <TouchableOpacity style={styles.shareTopBtn} onPress={handleShareCatalog}>
          <Ionicons name="share-social-outline" size={16} color="#FFFFFF" />
          <Text style={styles.shareTopText}>Share</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={COLORS.brand} />
          <Text style={styles.loaderText}>Preparing live catalog...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brand} />}
          showsVerticalScrollIndicator={false}
        >
          {/* Store Link Hero */}
          <View style={styles.heroCard}>
            <Text style={styles.heroEyebrow}>ZERO-COMMISSION STORE LINK</Text>
            <Text style={styles.heroTitle}>{businessName}</Text>
            <View style={styles.linkPill}>
              <Ionicons name="link-outline" size={16} color={COLORS.brandDark} />
              <Text style={styles.linkText} numberOfLines={1}>{storeLink}</Text>
            </View>
            <View style={styles.heroStats}>
              <Text style={styles.heroStatText}>
                {products.length} Total Products • {selectedList.length} Selected ({formatCurrency(selectedTotalValue)})
              </Text>
            </View>
          </View>

          {/* Custom Intro Message */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Broadcast / WhatsApp Intro Message</Text>
            <TextInput
              style={styles.textArea}
              value={customIntro}
              onChangeText={setCustomIntro}
              multiline
              numberOfLines={3}
              placeholder="Write your catalog greeting..."
              placeholderTextColor={COLORS.textMuted}
            />
            {!!formErrors.customIntro && <Text style={styles.errText}>{formErrors.customIntro}</Text>}

            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Show In-Stock Products Only</Text>
              <Switch
                value={inStockOnly}
                onValueChange={setInStockOnly}
                trackColor={{ false: '#CBD5E1', true: COLORS.brandSoft }}
                thumbColor={inStockOnly ? COLORS.brand : '#94A3B8'}
              />
            </View>
          </View>

          {/* Search & Category Filter */}
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={18} color={COLORS.textMuted} />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Search products to include..."
              placeholderTextColor={COLORS.textMuted}
            />
            <TouchableOpacity onPress={handleSelectAllVisible}>
              <Text style={styles.selectAllText}>Toggle All</Text>
            </TouchableOpacity>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <TouchableOpacity
              style={[styles.catPill, selectedCategory === 'all' && styles.catPillActive]}
              onPress={() => setSelectedCategory('all')}
            >
              <Text style={[styles.catText, selectedCategory === 'all' && styles.catTextActive]}>
                All Categories
              </Text>
            </TouchableOpacity>
            {categories.map((c) => {
              const id = c._id || c.id;
              const active = String(selectedCategory) === String(id);
              return (
                <TouchableOpacity
                  key={id}
                  style={[styles.catPill, active && styles.catPillActive]}
                  onPress={() => setSelectedCategory(id)}
                >
                  <Text style={[styles.catText, active && styles.catTextActive]}>{c.name}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Product Picker */}
          {filteredProducts.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="pricetags-outline" size={34} color={COLORS.textMuted} />
              <Text style={styles.emptyTitle}>No matching products</Text>
              <Text style={styles.emptySub}>Adjust your stock or category filter to pick items.</Text>
            </View>
          ) : (
            filteredProducts.map((p) => {
              const id = p._id || p.id;
              const checked = !!selectedIds[id];
              return (
                <View key={id} style={[styles.prodCard, checked && styles.prodCardSelected]}>
                  <TouchableOpacity style={styles.checkWrap} onPress={() => toggleProduct(id)}>
                    <Ionicons
                      name={checked ? 'checkbox' : 'square-outline'}
                      size={22}
                      color={checked ? COLORS.brand : COLORS.textMuted}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={{ flex: 1 }}
                    onPress={() => navigation.navigate('ProductDetails', { productId: id, product: p })}
                  >
                    <Text style={styles.prodName} numberOfLines={1}>{p.name}</Text>
                    <Text style={styles.prodMeta}>
                      {formatCurrency(p.price ?? p.sellingPrice ?? 0)} • Stock: {Number(p.currentStock ?? p.stock ?? 0)}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.detailIconBtn}
                    onPress={() => navigation.navigate('ProductDetails', { productId: id, product: p })}
                  >
                    <Ionicons name="open-outline" size={16} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                </View>
              );
            })
          )}

          <TouchableOpacity style={styles.primaryShareBtn} onPress={handleShareCatalog}>
            <Ionicons name="logo-whatsapp" size={18} color="#FFFFFF" />
            <Text style={styles.primaryShareText}>
              Share {selectedList.length > 0 ? `${selectedList.length} Selected Items` : 'Live Catalog'}
            </Text>
          </TouchableOpacity>

          <View style={{ height: 32 }} />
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
    paddingVertical: 12,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 12,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerEyebrow: { fontSize: 10, fontWeight: '800', color: COLORS.brand, letterSpacing: 0.8 },
  headerTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  shareTopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.brand,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  shareTopText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: COLORS.textMuted },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, gap: 14 },
  heroCard: { backgroundColor: COLORS.brandDark, borderRadius: 20, padding: 18 },
  heroEyebrow: { fontSize: 10, fontWeight: '800', color: '#A7F3D0', letterSpacing: 0.8 },
  heroTitle: { fontSize: 20, fontWeight: '900', color: '#FFFFFF', marginTop: 4, marginBottom: 12 },
  linkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#E5F3EC',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  linkText: { flex: 1, fontSize: 13, fontWeight: '700', color: COLORS.brandDark },
  heroStats: { marginTop: 12 },
  heroStatText: { fontSize: 12, color: '#D1FAE5', fontWeight: '600' },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardTitle: { fontSize: 13.5, fontWeight: '800', color: COLORS.text, marginBottom: 8 },
  textArea: {
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 10,
    fontSize: 13.5,
    color: COLORS.text,
    minHeight: 72,
    textAlignVertical: 'top',
  },
  errText: { fontSize: 11.5, color: COLORS.red, marginTop: 4 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  switchLabel: { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13.5, color: COLORS.text, padding: 0 },
  selectAllText: { fontSize: 12, fontWeight: '800', color: COLORS.brand },
  catPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
  },
  catPillActive: { backgroundColor: COLORS.brandSoft, borderColor: COLORS.brand },
  catText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  catTextActive: { color: COLORS.brandDark },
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
  prodCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  prodCardSelected: { borderColor: COLORS.brand, backgroundColor: '#F3FAF6' },
  checkWrap: { padding: 2 },
  prodName: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  prodMeta: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  detailIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryShareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.brand,
    borderRadius: 16,
    paddingVertical: 15,
  },
  primaryShareText: { fontSize: 14.5, fontWeight: '800', color: '#FFFFFF' },
});
