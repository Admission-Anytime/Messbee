import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
  commerceService,
  customerService,
  salesService,
  warehouseService,
} from '../../services/api';
import { validateForm } from '../../utils/validation';

const TOKENS = {
  forest: '#0f3d2e',
  ink: '#172a23',
  muted: '#50645a',
  surface: '#f6f8f7',
  line: '#e1e9e4',
  white: '#ffffff',
  mintSoft: '#e8f3ee',
  red: '#dc2626',
};

const formatINR = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

export default function BusinessQuickBillingScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [customers, setCustomers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);

  const [partySearch, setPartySearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [location, setLocation] = useState('Main Warehouse');
  const [skuSearch, setSkuSearch] = useState('');
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [qty, setQty] = useState('1');
  const [priceTier, setPriceTier] = useState('Retail MRP');
  const [gstRate, setGstRate] = useState('0');
  const [paymentMode, setPaymentMode] = useState('Cash');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [custs, whs, prods] = await Promise.all([
        customerService.getCustomers('', 1, 50),
        warehouseService.getWarehouses(),
        commerceService.getProducts(),
      ]);
      const custList = Array.isArray(custs) ? custs : [];
      const whList = Array.isArray(whs) ? whs : [];
      const prodList = Array.isArray(prods) ? prods : [];
      setCustomers(custList);
      setWarehouses(whList);
      setProducts(prodList);
      if (whList.length > 0) setLocation(whList[0].name);
      if (prodList.length > 0) setSelectedProduct((prev) => prev || prodList[0]);
    } catch (err) {
      console.warn('BusinessQuickBilling load error:', err.message);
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

  const filteredCustomers = useMemo(() => {
    const q = partySearch.trim().replace(/^@/, '').toLowerCase();
    if (!q) return customers.slice(0, 12);
    return customers
      .filter((c) => {
        const name = String(c.customerName || c.name || '').toLowerCase();
        const mob = String(c.mobile || c.phone || '').toLowerCase();
        return name.includes(q) || mob.includes(q);
      })
      .slice(0, 12);
  }, [customers, partySearch]);

  const filteredProducts = useMemo(() => {
    const q = skuSearch.trim().toLowerCase();
    if (!q) return products.slice(0, 15);
    return products
      .filter(
        (p) =>
          String(p.name || '').toLowerCase().includes(q) ||
          String(p.sku || '').toLowerCase().includes(q) ||
          String(p.barcode || '').toLowerCase().includes(q)
      )
      .slice(0, 15);
  }, [products, skuSearch]);

  const unitPrice = useMemo(() => {
    if (!selectedProduct) return 0;
    if (priceTier === 'Wholesale') {
      return Number(selectedProduct.wholesalePrice ?? selectedProduct.price ?? selectedProduct.sellingPrice ?? 0);
    }
    if (priceTier === 'Distributor') {
      return Number(selectedProduct.distributorPrice ?? selectedProduct.wholesalePrice ?? selectedProduct.price ?? 0);
    }
    return Number(selectedProduct.price ?? selectedProduct.sellingPrice ?? 0);
  }, [priceTier, selectedProduct]);

  const billTotal = useMemo(() => {
    const q = Math.max(0, Number(qty || 0));
    const g = Number(gstRate || 0);
    return unitPrice * q * (1 + g / 100);
  }, [gstRate, qty, unitPrice]);

  const handleCreateBill = async () => {
    const { isValid, errors: formErrors } = validateForm({
      qty: { value: qty, required: true, number: true, min: 1, label: 'Quantity' },
    });
    if (!selectedProduct) {
      setErrors({ ...formErrors, product: 'Select a product SKU.' });
      return;
    }
    setErrors(formErrors);
    if (!isValid) return;

    setSaving(true);
    try {
      await salesService.createSale({
        customerId: selectedCustomer?._id || selectedCustomer?.id || undefined,
        customerName: selectedCustomer ? selectedCustomer.customerName || selectedCustomer.name : 'Walk-in Customer',
        warehouseName: location,
        paymentMode,
        paymentStatus: paymentMode === 'Khata / B2B' ? 'unpaid' : 'paid',
        grandTotal: Number(billTotal.toFixed(2)),
        items: [
          {
            productId: selectedProduct._id || selectedProduct.id,
            productName: selectedProduct.name,
            quantity: Number(qty),
            unitPrice,
            gstRate: Number(gstRate || 0),
            total: Number(billTotal.toFixed(2)),
          },
        ],
      });
      Alert.alert('Bill Created', `Bill for ${formatINR(billTotal)} saved.`, [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (err) {
      Alert.alert('Billing Failed', err?.response?.data?.message || err.message || 'Unable to create bill.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={20} color={TOKENS.ink} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Quick Billing &amp; POS</Text>
          <Text style={styles.sub}>
            Use a mobile ID to fill in billing details and link the sale to the customer&apos;s ledger.
          </Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={TOKENS.forest} />
          <Text style={styles.loaderText}>Loading billing catalog...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={TOKENS.forest} />}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.card}>
            <Text style={styles.label}>Find by mobile number, MessBee ID or name</Text>
            <TextInput
              style={styles.input}
              value={partySearch}
              onChangeText={setPartySearch}
              placeholder="e.g. 9876543210@messbee"
              placeholderTextColor={TOKENS.muted}
            />

            <Text style={styles.label}>Bill to</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 4 }}>
              <TouchableOpacity
                style={[styles.chip, !selectedCustomer && styles.chipActive]}
                onPress={() => setSelectedCustomer(null)}
              >
                <Text style={[styles.chipText, !selectedCustomer && styles.chipTextActive]}>
                  Walk-in / no linked ID
                </Text>
              </TouchableOpacity>
              {filteredCustomers.map((c) => {
                const cid = c._id || c.id;
                const active = (selectedCustomer?._id || selectedCustomer?.id) === cid;
                const lbl = `${c.customerName || c.name || 'Customer'}${c.mobile ? ` · ${c.mobile}` : ''}`;
                return (
                  <TouchableOpacity
                    key={cid}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setSelectedCustomer(c)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{lbl}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={styles.label}>Billing location</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 4 }}>
              {(warehouses.length > 0 ? warehouses.map((w) => w.name) : ['Main Warehouse']).map((loc) => (
                <TouchableOpacity
                  key={loc}
                  style={[styles.chip, location === loc && styles.chipActive]}
                  onPress={() => setLocation(loc)}
                >
                  <Text style={[styles.chipText, location === loc && styles.chipTextActive]}>{loc}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={styles.label}>Find SKU</Text>
            <TextInput
              style={styles.input}
              value={skuSearch}
              onChangeText={setSkuSearch}
              placeholder="Search by product or batch"
              placeholderTextColor={TOKENS.muted}
            />

            <Text style={styles.label}>SKU</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 4 }}>
              {filteredProducts.map((p) => {
                const active = (selectedProduct?._id || selectedProduct?.id) === (p._id || p.id);
                const avail = Number(p.stock ?? p.currentStock ?? 0);
                return (
                  <TouchableOpacity
                    key={p._id || p.id}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setSelectedProduct(p)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {p.name} · {avail} available
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            {!!errors.product && <Text style={styles.errText}>{errors.product}</Text>}

            <Text style={styles.label}>Quantity</Text>
            <TextInput style={styles.input} value={qty} onChangeText={setQty} keyboardType="numeric" />
            {!!errors.qty && <Text style={styles.errText}>{errors.qty}</Text>}

            <Text style={styles.label}>Price tier</Text>
            <View style={styles.chipRow}>
              {['Retail MRP', 'Wholesale', 'Distributor'].map((t) => (
                <TouchableOpacity
                  key={t}
                  style={[styles.chip, priceTier === t && styles.chipActive]}
                  onPress={() => setPriceTier(t)}
                >
                  <Text style={[styles.chipText, priceTier === t && styles.chipTextActive]}>{t}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>GST</Text>
            <View style={styles.chipRow}>
              {['0', '5', '12', '18', '28'].map((g) => (
                <TouchableOpacity
                  key={g}
                  style={[styles.chip, gstRate === g && styles.chipActive]}
                  onPress={() => setGstRate(g)}
                >
                  <Text style={[styles.chipText, gstRate === g && styles.chipTextActive]}>
                    {g === '0' ? 'No GST' : `${g}%`}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Payment record</Text>
            <View style={styles.chipRow}>
              {['Cash', 'UPI', 'Khata / B2B'].map((m) => (
                <TouchableOpacity
                  key={m}
                  style={[styles.chip, paymentMode === m && styles.chipActive]}
                  onPress={() => setPaymentMode(m)}
                >
                  <Text style={[styles.chipText, paymentMode === m && styles.chipTextActive]}>{m}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.totalBox}>
              <Text style={styles.totalText}>Bill total: {formatINR(billTotal)}</Text>
            </View>

            <TouchableOpacity
              style={[styles.submitBtn, saving && { opacity: 0.7 }]}
              onPress={handleCreateBill}
              disabled={saving}
            >
              <Text style={styles.submitBtnText}>{saving ? 'Creating...' : 'Create bill'}</Text>
            </TouchableOpacity>
          </View>
          <View style={{ height: 32 }} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: TOKENS.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: TOKENS.white,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
    gap: 12,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: TOKENS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  title: { fontSize: 19, fontWeight: '900', color: TOKENS.ink },
  sub: { fontSize: 12, color: TOKENS.muted, marginTop: 3, lineHeight: 17 },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: TOKENS.muted },
  scroll: { flex: 1 },
  content: { padding: 16 },
  card: {
    backgroundColor: TOKENS.white,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: TOKENS.line,
  },
  label: { fontSize: 12.5, fontWeight: '800', color: TOKENS.ink, marginTop: 10, marginBottom: 5 },
  input: {
    backgroundColor: TOKENS.white,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: TOKENS.ink,
  },
  errText: { fontSize: 11.5, color: TOKENS.red, marginTop: 3 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: TOKENS.line,
    backgroundColor: TOKENS.surface,
    marginRight: 6,
  },
  chipActive: { backgroundColor: TOKENS.forest, borderColor: TOKENS.forest },
  chipText: { fontSize: 12, fontWeight: '700', color: TOKENS.ink },
  chipTextActive: { color: TOKENS.white },
  totalBox: {
    backgroundColor: TOKENS.surface,
    borderRadius: 12,
    padding: 14,
    marginTop: 16,
    borderWidth: 1,
    borderColor: TOKENS.line,
  },
  totalText: { fontSize: 15.5, fontWeight: '900', color: TOKENS.ink },
  submitBtn: {
    backgroundColor: TOKENS.forest,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 12,
  },
  submitBtnText: { fontSize: 14, fontWeight: '800', color: TOKENS.white },
});
