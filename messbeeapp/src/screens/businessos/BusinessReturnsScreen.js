import React, { useCallback, useMemo, useState } from 'react';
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
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import {
  businessOsService,
  commerceService,
  customerService,
  salesService,
  salesWorkflowService,
} from '../../services/api';
import { validateForm } from '../../utils/validation';

const TOKENS = {
  forest: '#0F3D2E',
  brand: '#135D3E',
  ink: '#0F172A',
  secondary: '#475569',
  muted: '#64748B',
  surface: '#F4F7F5',
  line: '#DCE6E0',
  white: '#FFFFFF',
  mintSoft: '#E6F4ED',
  amber: '#B45309',
  amberSoft: '#FEF3C7',
  red: '#DC2626',
  redSoft: '#FEE2E2',
};

const formatINR = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

export default function BusinessReturnsScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('pending'); // 'pending' | 'resolved' | 'create'
  const [search, setSearch] = useState('');

  const [returns, setReturns] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [sales, setSales] = useState([]);
  const [resolvingId, setResolvingId] = useState('');

  // Create return form state
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [selectedSale, setSelectedSale] = useState(null);
  const [qty, setQty] = useState('1');
  const [refundPrice, setRefundPrice] = useState('');
  const [reason, setReason] = useState('Damaged packaging / customer exchange');
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [rets, custs, prods, sls] = await Promise.all([
        salesWorkflowService.getReturns().catch(() => []),
        customerService.getCustomers('', 1, 50),
        commerceService.getProducts(),
        salesService.getSales('', 1, 40),
      ]);
      const custArr = Array.isArray(custs) ? custs : [];
      const prodArr = Array.isArray(prods) ? prods : [];
      setReturns(Array.isArray(rets) ? rets : []);
      setCustomers(custArr);
      setProducts(prodArr);
      setSales(Array.isArray(sls) ? sls : []);
      if (custArr.length > 0 && !selectedCustomer) setSelectedCustomer(custArr[0]);
      if (prodArr.length > 0 && !selectedProduct) {
        setSelectedProduct(prodArr[0]);
        setRefundPrice(String(prodArr[0].sellingPrice ?? prodArr[0].price ?? 0));
      }
    } catch (err) {
      Alert.alert('Load Error', err?.message || 'Could not load sales returns.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedCustomer, selectedProduct]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [loadData]);

  const pendingReturns = useMemo(
    () => returns.filter((r) => String(r.status || 'draft').toLowerCase() === 'draft'),
    [returns]
  );

  const resolvedReturns = useMemo(
    () => returns.filter((r) => String(r.status || '').toLowerCase() !== 'draft'),
    [returns]
  );

  const visibleList = useMemo(() => {
    const base = activeTab === 'resolved' ? resolvedReturns : pendingReturns;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter((r) => {
      const text = [r.returnNumber, r.customer?.customerName, r.reason, r.status]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return text.includes(q);
    });
  }, [activeTab, pendingReturns, resolvedReturns, search]);

  const handleResolveReturn = async (ret) => {
    if (!ret?._id || resolvingId) return;
    setResolvingId(ret._id);
    try {
      await businessOsService.resolveReturn(ret._id);
      Alert.alert('Return Resolved', `${ret.returnNumber || 'Return'} restocked & settled.`);
      loadData();
    } catch (err) {
      Alert.alert('Resolve Failed', err?.response?.data?.message || err.message || 'Could not resolve return.');
    } finally {
      setResolvingId('');
    }
  };

  const handleCreateReturn = async () => {
    const { isValid, errors: fErr } = validateForm({
      qty: { value: qty, required: true, number: true, min: 1, label: 'Return Quantity' },
      refundPrice: { value: refundPrice, required: true, number: true, min: 0, label: 'Unit Credit Price' },
      reason: { value: reason, required: true, minLength: 3, label: 'Return Reason' },
    });
    if (!selectedCustomer?._id) fErr.customer = 'Select a customer.';
    if (!selectedProduct?._id) fErr.product = 'Select a product.';
    setErrors(fErr);
    if (!isValid || Object.keys(fErr).length > 0 || submitting) return;

    const qNum = Math.round(Number(qty));
    const rate = Number(refundPrice);
    const total = Math.round((qNum * rate + Number.EPSILON) * 100) / 100;

    setSubmitting(true);
    try {
      await salesWorkflowService.createReturn({
        customer: selectedCustomer._id,
        ...(selectedSale?._id ? { salesInvoice: selectedSale._id } : {}),
        reason: reason.trim(),
        items: [
          {
            product: selectedProduct._id,
            quantity: qNum,
            sellingPrice: rate,
            total,
          },
        ],
        grandTotal: total,
      });
      Alert.alert('Return Created', 'Sales return saved and queued for inspection/restock.');
      setQty('1');
      setActiveTab('pending');
      loadData();
    } catch (err) {
      Alert.alert('Create Failed', err?.response?.data?.message || err.message || 'Could not create return.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={TOKENS.ink} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>RETURNS &amp; CREDIT NOTES</Text>
          <Text style={styles.title}>Returns &amp; Exchange</Text>
        </View>
        <TouchableOpacity
          style={styles.newTopBtn}
          onPress={() => setActiveTab(activeTab === 'create' ? 'pending' : 'create')}
        >
          <Ionicons name={activeTab === 'create' ? 'list-outline' : 'add'} size={16} color={TOKENS.white} />
          <Text style={styles.newTopBtnTxt}>{activeTab === 'create' ? 'Queue' : 'New Return'}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.tabBar}>
        {[
          { key: 'pending', label: `Pending (${pendingReturns.length})` },
          { key: 'resolved', label: `Resolved (${resolvedReturns.length})` },
          { key: 'create', label: '+ Create Return' },
        ].map((t) => (
          <TouchableOpacity
            key={t.key}
            style={[styles.tabPill, activeTab === t.key && styles.tabPillActive]}
            onPress={() => setActiveTab(t.key)}
          >
            <Text style={[styles.tabText, activeTab === t.key && styles.tabTextActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={TOKENS.forest} />
          <Text style={styles.loaderText}>Loading sales returns...</Text>
        </View>
      ) : activeTab === 'create' ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Log Customer Return / Exchange</Text>

            <Text style={styles.inputLbl}>Customer *</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {customers.slice(0, 20).map((c) => {
                const active = selectedCustomer?._id === c._id;
                return (
                  <TouchableOpacity
                    key={c._id}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setSelectedCustomer(c)}
                  >
                    <Text style={[styles.chipTxt, active && styles.chipTxtActive]}>
                      {c.customerName || c.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            {!!errors.customer && <Text style={styles.errText}>{errors.customer}</Text>}

            <Text style={styles.inputLbl}>Related Invoice (Optional)</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              <TouchableOpacity
                style={[styles.chip, !selectedSale && styles.chipActive]}
                onPress={() => setSelectedSale(null)}
              >
                <Text style={[styles.chipTxt, !selectedSale && styles.chipTxtActive]}>No Ref Invoice</Text>
              </TouchableOpacity>
              {sales.slice(0, 15).map((s) => {
                const active = selectedSale?._id === s._id;
                return (
                  <TouchableOpacity
                    key={s._id}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setSelectedSale(s)}
                  >
                    <Text style={[styles.chipTxt, active && styles.chipTxtActive]}>
                      {s.invoiceNumber}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={styles.inputLbl}>Returned Product *</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {products.slice(0, 25).map((p) => {
                const active = selectedProduct?._id === p._id;
                return (
                  <TouchableOpacity
                    key={p._id}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => {
                      setSelectedProduct(p);
                      setRefundPrice(String(p.sellingPrice ?? p.price ?? 0));
                    }}
                  >
                    <Text style={[styles.chipTxt, active && styles.chipTxtActive]}>{p.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            {!!errors.product && <Text style={styles.errText}>{errors.product}</Text>}

            <View style={styles.twoCol}>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLbl}>Quantity *</Text>
                <TextInput
                  style={styles.input}
                  value={qty}
                  onChangeText={setQty}
                  keyboardType="numeric"
                  placeholder="1"
                />
                {!!errors.qty && <Text style={styles.errText}>{errors.qty}</Text>}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLbl}>Unit Credit (₹) *</Text>
                <TextInput
                  style={styles.input}
                  value={refundPrice}
                  onChangeText={setRefundPrice}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                />
                {!!errors.refundPrice && <Text style={styles.errText}>{errors.refundPrice}</Text>}
              </View>
            </View>

            <Text style={styles.inputLbl}>Reason for Return / Exchange *</Text>
            <TextInput
              style={styles.input}
              value={reason}
              onChangeText={setReason}
              placeholder="Damaged box / wrong SKU / expired batch"
            />
            {!!errors.reason && <Text style={styles.errText}>{errors.reason}</Text>}

            <TouchableOpacity
              style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
              onPress={handleCreateReturn}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator size="small" color={TOKENS.white} />
              ) : (
                <Text style={styles.submitBtnTxt}>
                  Post Credit Return ({formatINR(Number(qty || 0) * Number(refundPrice || 0))})
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={TOKENS.forest} />}
        >
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={16} color={TOKENS.muted} />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Search return #, customer, or reason..."
              placeholderTextColor={TOKENS.muted}
            />
          </View>

          {visibleList.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="refresh-circle-outline" size={40} color={TOKENS.muted} />
              <Text style={styles.emptyTitle}>
                {activeTab === 'pending' ? 'No pending return cases' : 'No resolved returns yet'}
              </Text>
              <Text style={styles.emptySub}>
                Create a sales return credit note when a customer sends stock back.
              </Text>
            </View>
          ) : (
            visibleList.map((r, idx) => {
              const isPending = String(r.status || 'draft').toLowerCase() === 'draft';
              return (
                <View key={r._id || idx} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.retCode}>
                        {r.returnNumber || `RT-${idx + 1}`} · {r.customer?.customerName || 'Customer'}
                      </Text>
                      <Text style={styles.retMeta}>{r.reason || 'Customer Return / Exchange'}</Text>
                    </View>
                    <Text style={styles.retAmt}>{formatINR(r.grandTotal || 0)}</Text>
                  </View>

                  <View style={styles.rowBetween}>
                    <View
                      style={[
                        styles.statusBadge,
                        { backgroundColor: isPending ? TOKENS.amberSoft : TOKENS.mintSoft },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusTxt,
                          { color: isPending ? TOKENS.amber : TOKENS.forest },
                        ]}
                      >
                        {isPending ? 'PENDING INSPECTION' : String(r.status || 'RESOLVED').toUpperCase()}
                      </Text>
                    </View>

                    {isPending && (
                      <TouchableOpacity
                        style={styles.resolveBtn}
                        onPress={() => handleResolveReturn(r)}
                        disabled={resolvingId === r._id}
                      >
                        {resolvingId === r._id ? (
                          <ActivityIndicator size="small" color={TOKENS.white} />
                        ) : (
                          <Text style={styles.resolveBtnTxt}>Restock &amp; Resolve</Text>
                        )}
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: TOKENS.white,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: TOKENS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { fontSize: 10, fontWeight: '800', color: TOKENS.brand, letterSpacing: 0.7 },
  title: { fontSize: 18, fontWeight: '900', color: TOKENS.ink },
  newTopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: TOKENS.forest,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
  },
  newTopBtnTxt: { fontSize: 12, fontWeight: '800', color: TOKENS.white },
  tabBar: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: TOKENS.white,
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
  },
  tabPill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    alignItems: 'center',
  },
  tabPillActive: { backgroundColor: TOKENS.forest, borderColor: TOKENS.forest },
  tabText: { fontSize: 11.5, fontWeight: '700', color: TOKENS.ink },
  tabTextActive: { color: TOKENS.white },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: TOKENS.muted },
  scroll: { flex: 1 },
  content: { padding: 14, gap: 10 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: TOKENS.white,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 11,
    paddingHorizontal: 12,
    height: 40,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13, color: TOKENS.ink },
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
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: TOKENS.line,
    gap: 10,
  },
  sectionTitle: { fontSize: 15, fontWeight: '900', color: TOKENS.ink },
  inputLbl: { fontSize: 12, fontWeight: '700', color: TOKENS.secondary, marginTop: 4 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: TOKENS.line,
    backgroundColor: TOKENS.surface,
  },
  chipActive: { backgroundColor: TOKENS.forest, borderColor: TOKENS.forest },
  chipTxt: { fontSize: 12, fontWeight: '700', color: TOKENS.ink },
  chipTxtActive: { color: TOKENS.white },
  twoCol: { flexDirection: 'row', gap: 10 },
  input: {
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: TOKENS.ink,
  },
  errText: { fontSize: 11.5, color: TOKENS.red },
  submitBtn: {
    backgroundColor: TOKENS.forest,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 8,
  },
  submitBtnTxt: { fontSize: 13.5, fontWeight: '800', color: TOKENS.white },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  retCode: { fontSize: 14, fontWeight: '800', color: TOKENS.ink },
  retMeta: { fontSize: 12, color: TOKENS.muted, marginTop: 2 },
  retAmt: { fontSize: 15, fontWeight: '900', color: TOKENS.ink },
  statusBadge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  statusTxt: { fontSize: 10.5, fontWeight: '800' },
  resolveBtn: {
    backgroundColor: TOKENS.forest,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  resolveBtnTxt: { fontSize: 12, fontWeight: '800', color: TOKENS.white },
});
