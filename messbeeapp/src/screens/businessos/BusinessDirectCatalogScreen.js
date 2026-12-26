import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  authService,
  businessOsService,
  commerceService,
  tenantSettingsService,
} from '../../services/api';

const TOKENS = {
  forest: '#0f3d2e',
  ink: '#172a23',
  muted: '#50645a',
  surface: '#f6f8f7',
  line: '#e1e9e4',
  white: '#ffffff',
  mintSoft: '#e8f3ee',
};

const formatINR = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

export default function BusinessDirectCatalogScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [businessName, setBusinessName] = useState('MessBee Storefront');
  const [products, setProducts] = useState([]);

  const loadCatalog = useCallback(async () => {
    try {
      const [catalogRes, settings, user] = await Promise.all([
        businessOsService.getDirectCatalog('all').catch(() => null),
        tenantSettingsService.getSettings().catch(() => null),
        authService.getCurrentUser().catch(() => null),
      ]);
      const prods = Array.isArray(catalogRes?.products)
        ? catalogRes.products
        : await commerceService.getProducts().catch(() => []);
      setProducts(Array.isArray(prods) ? prods : []);
      setBusinessName(
        catalogRes?.businessName ||
          settings?.businessName ||
          user?.companyName ||
          user?.name ||
          'MessBee Storefront'
      );
    } catch (err) {
      console.warn('BusinessDirectCatalog load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadCatalog();
  }, [loadCatalog]);

  const handleShare = async () => {
    const lines = products.slice(0, 15).map((p, i) => {
      const retail = formatINR(p.price ?? p.sellingPrice ?? 0);
      return `${i + 1}. ${p.name} — ${retail}`;
    });
    try {
      await Share.share({
        message: `*${businessName}* — Direct Catalog\n\n${lines.join('\n')}`,
      });
    } catch (err) {
      console.warn('Share catalog error:', err.message);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backLink} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={16} color={TOKENS.forest} />
          <Text style={styles.backLinkText}>MessBee workspace</Text>
        </TouchableOpacity>
        <View style={styles.headRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>MESSBEE DIRECT CATALOG</Text>
            <Text style={styles.title}>{businessName}</Text>
            <Text style={styles.sub}>All locations · Live storefront and price list</Text>
          </View>
          <TouchableOpacity style={styles.shareBtn} onPress={handleShare}>
            <Ionicons name="share-social-outline" size={17} color={TOKENS.forest} />
          </TouchableOpacity>
        </View>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={TOKENS.forest} />
          <Text style={styles.loaderText}>Loading direct catalog...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={TOKENS.forest} />}
          showsVerticalScrollIndicator={false}
        >
          {products.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="pricetags-outline" size={38} color={TOKENS.muted} />
              <Text style={styles.emptyTitle}>Catalog is empty</Text>
              <Text style={styles.emptySub}>Add products to publish your zero-commission storefront.</Text>
            </View>
          ) : (
            products.map((p) => {
              const retail = Number(p.price ?? p.sellingPrice ?? 0);
              const wholesale = Number(p.wholesalePrice ?? retail);
              return (
                <TouchableOpacity
                  key={p._id || p.id}
                  style={styles.card}
                  onPress={() => navigation.navigate('ProductDetails', { productId: p._id || p.id, product: p })}
                >
                  <View style={styles.iconBox}>
                    <Ionicons name="cube-outline" size={18} color={TOKENS.forest} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.prodName} numberOfLines={1}>{p.name}</Text>
                    <Text style={styles.prodPrice}>
                      {formatINR(retail)} retail · {formatINR(wholesale)} wholesale
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={TOKENS.muted} />
                </TouchableOpacity>
              );
            })
          )}
          <View style={{ height: 32 }} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: TOKENS.surface },
  header: {
    backgroundColor: TOKENS.white,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
  },
  backLink: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 8 },
  backLinkText: { fontSize: 12.5, fontWeight: '700', color: TOKENS.forest },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  eyebrow: { fontSize: 10, fontWeight: '800', color: TOKENS.forest, letterSpacing: 0.8 },
  title: { fontSize: 20, fontWeight: '900', color: TOKENS.ink, marginTop: 2 },
  sub: { fontSize: 12, color: TOKENS.muted, marginTop: 2 },
  shareBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: TOKENS.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: TOKENS.muted },
  scroll: { flex: 1 },
  content: { padding: 16, gap: 10 },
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
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: TOKENS.line,
    gap: 12,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: TOKENS.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prodName: { fontSize: 14, fontWeight: '800', color: TOKENS.ink },
  prodPrice: { fontSize: 12, color: TOKENS.muted, marginTop: 2 },
});
