import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { customerService, commerceService, salesService } from '../../services/api';
import InventoryMenuModal from './InventoryMenuModal';

const fmtInr = (n) =>
  `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function CreateSalesInvoiceScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);

  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);

  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [invoiceNumber, setInvoiceNumber] = useState(`INV-${Date.now().toString().slice(-5)}`);
  const [discountAmount, setDiscountAmount] = useState('0');
  const [items, setItems] = useState([]);

  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [showProductModal, setShowProductModal] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [custList, prodList] = await Promise.all([
        customerService.getCustomers().catch(() => []),
        commerceService.getProducts().catch(() => []),
      ]);
      setCustomers(Array.isArray(custList) ? custList : []);
      setProducts(Array.isArray(prodList) ? prodList : []);
    } catch (err) {
      console.warn('CreateSalesInvoice load error:', err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddProduct = (prod) => {
    setShowProductModal(false);
    const existing = items.find((i) => i.productId === prod._id);
    if (existing) {
      setItems((prev) =>
        prev.map((i) =>
          i.productId === prod._id ? { ...i, quantity: String(Number(i.quantity || 1) + 1) } : i
        )
      );
      return;
    }
    setItems((prev) => [
      ...prev,
      {
        productId: prod._id,
        name: prod.name || 'Product',
        availableStock: Number(prod.currentStock ?? prod.stock ?? 0),
        quantity: '1',
        unitPrice: String(prod.sellingPrice ?? prod.price ?? 0),
        gstRate: String(prod.gstPercentage ?? 18),
      },
    ]);
  };

  const updateItemField = (productId, field, value) => {
    setItems((prev) =>
      prev.map((i) => (i.productId === productId ? { ...i, [field]: value } : i))
    );
  };

  const removeItem = (productId) => {
    setItems((prev) => prev.filter((i) => i.productId !== productId));
  };

  const totals = useMemo(() => {
    const rawSub = items.reduce(
      (sum, it) => sum + Math.max(0, Number(it.quantity || 0)) * Math.max(0, Number(it.unitPrice || 0)),
      0
    );
    const reqDiscount = Math.min(rawSub, Math.max(0, Number(discountAmount || 0)));
    let remainingDisc = reqDiscount;
    let subtotal = 0;
    let totalGst = 0;
    let grandTotal = 0;

    const linePayloads = items.map((it, idx) => {
      const qty = Math.max(0, Number(it.quantity || 0));
      const rate = Math.max(0, Number(it.unitPrice || 0));
      const gst = Math.max(0, Number(it.gstRate || 0));
      const gross = qty * rate;
      let lineDisc = 0;
      if (rawSub > 0 && reqDiscount > 0) {
        lineDisc =
          idx === items.length - 1
            ? Math.min(gross, Math.round((remainingDisc + Number.EPSILON) * 100) / 100)
            : Math.min(gross, Math.round(((reqDiscount * (gross / rawSub)) + Number.EPSILON) * 100) / 100);
        remainingDisc = Math.max(0, remainingDisc - lineDisc);
      }
      const net = Math.max(0, gross - lineDisc);
      const tax = (net * gst) / 100;
      const lineTotal = Math.round((net + tax + Number.EPSILON) * 100) / 100;
      subtotal += gross;
      totalGst += tax;
      grandTotal = Math.round((grandTotal + lineTotal + Number.EPSILON) * 100) / 100;
      return {
        product: it.productId,
        quantity: qty,
        sellingPrice: rate,
        discount: lineDisc,
        gst,
        total: lineTotal,
      };
    });

    return {
      subtotal: Math.round((subtotal + Number.EPSILON) * 100) / 100,
      totalGst: Math.round((totalGst + Number.EPSILON) * 100) / 100,
      discount: Math.round((reqDiscount + Number.EPSILON) * 100) / 100,
      grandTotal,
      linePayloads,
    };
  }, [items, discountAmount]);

  const handleCreateInvoice = async () => {
    if (!selectedCustomer?._id) {
      Alert.alert('Customer Required', 'Please select a customer for this sales invoice.');
      return;
    }
    if (!invoiceNumber.trim()) {
      Alert.alert('Invoice Number Required', 'Please enter a valid invoice number.');
      return;
    }
    if (items.length === 0) {
      Alert.alert('Products Required', 'Please add at least one product to the invoice.');
      return;
    }
    const invalidQty = items.some((i) => !Number(i.quantity) || Number(i.quantity) <= 0);
    if (invalidQty) {
      Alert.alert('Invalid Quantity', 'Every item must have quantity greater than 0.');
      return;
    }
    const outOfStockItem = items.find(
      (i) => i.availableStock !== undefined && Number(i.quantity) > i.availableStock
    );
    if (outOfStockItem) {
      Alert.alert(
        'Insufficient Stock',
        `${outOfStockItem.name} only has ${outOfStockItem.availableStock} unit(s) in stock.`
      );
      return;
    }
    const invalidPricing = items.some(
      (i) =>
        Number.isNaN(Number(i.unitPrice)) ||
        Number(i.unitPrice) < 0 ||
        Number.isNaN(Number(i.gstRate)) ||
        Number(i.gstRate) < 0 ||
        Number(i.gstRate) > 100
    );
    if (invalidPricing) {
      Alert.alert('Invalid Pricing', 'Unit price must be >= 0 and GST % must be between 0 and 100.');
      return;
    }

    setSaving(true);
    try {
      await salesService.createSale({
        customer: selectedCustomer._id,
        invoiceNumber: invoiceNumber.trim(),
        products: totals.linePayloads,
        grandTotal: totals.grandTotal,
      });
      Alert.alert('Sales Invoice Created', 'Invoice saved and inventory updated.', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err?.response?.data?.message || err?.message || 'Unable to create sales invoice.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn}>
          <Ionicons name="chevron-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Create Sales Invoice</Text>
          <Text style={styles.headerSub}>Generate GST invoice for customer</Text>
        </View>
        <TouchableOpacity onPress={() => setMenuVisible(true)} style={styles.iconBtn}>
          <Ionicons name="menu-outline" size={22} color="#0F172A" />
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#00B67A" style={{ marginTop: 60 }} />
      ) : (
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Text style={styles.sectionTitle}>Select Customer *</Text>
          <TouchableOpacity
            style={styles.selectorCard}
            onPress={() => setShowCustomerModal(true)}
          >
            <View style={styles.selectorIcon}>
              <Ionicons name="person-outline" size={18} color="#00875A" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.selectorTitle}>
                {selectedCustomer ? (selectedCustomer.customerName || selectedCustomer.name) : 'Choose a customer'}
              </Text>
              <Text style={styles.selectorSub}>
                {selectedCustomer
                  ? `${selectedCustomer.mobile || selectedCustomer.phone || ''} ${selectedCustomer.gstNumber || selectedCustomer.gstin ? `• GSTIN: ${selectedCustomer.gstNumber || selectedCustomer.gstin}` : ''}`
                  : 'Tap to select customer'}
              </Text>
            </View>
            <Ionicons name="chevron-down" size={18} color="#64748B" />
          </TouchableOpacity>

          <Text style={styles.fieldLabel}>Invoice Number</Text>
          <TextInput
            style={styles.input}
            value={invoiceNumber}
            onChangeText={setInvoiceNumber}
            placeholder="INV-1001"
          />

          <View style={styles.itemsHeader}>
            <Text style={styles.sectionTitle}>Invoice Items ({items.length})</Text>
            <TouchableOpacity style={styles.addBtn} onPress={() => setShowProductModal(true)}>
              <Ionicons name="add" size={16} color="#FFFFFF" />
              <Text style={styles.addBtnText}>Add Product</Text>
            </TouchableOpacity>
          </View>

          {items.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="receipt-outline" size={30} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No products added yet</Text>
              <Text style={styles.emptySub}>Tap "+ Add Product" to add items to this invoice.</Text>
            </View>
          ) : (
            items.map((it) => (
              <View key={it.productId} style={styles.itemCard}>
                <View style={styles.itemTop}>
                  <Text style={styles.itemName}>{it.name}</Text>
                  <TouchableOpacity onPress={() => removeItem(it.productId)}>
                    <Ionicons name="trash-outline" size={17} color="#EF4444" />
                  </TouchableOpacity>
                </View>
                <View style={styles.itemInputsRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.miniLabel}>Qty</Text>
                    <TextInput
                      style={styles.miniInput}
                      value={it.quantity}
                      onChangeText={(v) => updateItemField(it.productId, 'quantity', v)}
                      keyboardType="numeric"
                    />
                  </View>
                  <View style={{ flex: 1.2 }}>
                    <Text style={styles.miniLabel}>Price (₹)</Text>
                    <TextInput
                      style={styles.miniInput}
                      value={it.unitPrice}
                      onChangeText={(v) => updateItemField(it.productId, 'unitPrice', v)}
                      keyboardType="numeric"
                    />
                  </View>
                  <View style={{ flex: 0.9 }}>
                    <Text style={styles.miniLabel}>GST %</Text>
                    <TextInput
                      style={styles.miniInput}
                      value={it.gstRate}
                      onChangeText={(v) => updateItemField(it.productId, 'gstRate', v)}
                      keyboardType="numeric"
                    />
                  </View>
                </View>
              </View>
            ))
          )}

          <Text style={[styles.fieldLabel, { marginTop: 10 }]}>Discount (₹)</Text>
          <TextInput
            style={styles.input}
            value={discountAmount}
            onChangeText={setDiscountAmount}
            keyboardType="numeric"
            placeholder="0"
          />

          <View style={styles.summaryCard}>
            <View style={styles.sumRow}>
              <Text style={styles.sumKey}>Subtotal</Text>
              <Text style={styles.sumVal}>{fmtInr(totals.subtotal)}</Text>
            </View>
            <View style={styles.sumRow}>
              <Text style={styles.sumKey}>Output GST</Text>
              <Text style={styles.sumVal}>{fmtInr(totals.totalGst)}</Text>
            </View>
            {totals.discount > 0 && (
              <View style={styles.sumRow}>
                <Text style={styles.sumKey}>Discount</Text>
                <Text style={[styles.sumVal, { color: '#EF4444' }]}>-{fmtInr(totals.discount)}</Text>
              </View>
            )}
            <View style={styles.sumDivider} />
            <View style={styles.sumRow}>
              <Text style={styles.sumTotalKey}>Grand Total</Text>
              <Text style={styles.sumTotalVal}>{fmtInr(totals.grandTotal)}</Text>
            </View>
          </View>
        </ScrollView>
      )}

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.submitBtn, saving && { opacity: 0.7 }]}
          onPress={handleCreateInvoice}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.submitBtnText}>Create Sales Invoice</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Customer Modal */}
      <Modal visible={showCustomerModal} transparent animationType="slide" onRequestClose={() => setShowCustomerModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Select Customer</Text>
              <TouchableOpacity onPress={() => setShowCustomerModal(false)}>
                <Ionicons name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 360 }}>
              {customers.length === 0 ? (
                <Text style={styles.emptySub}>No customers found. Add one in Customer Management.</Text>
              ) : (
                customers.map((c) => (
                  <TouchableOpacity
                    key={c._id}
                    style={styles.pickRow}
                    onPress={() => {
                      setSelectedCustomer(c);
                      setShowCustomerModal(false);
                    }}
                  >
                    <Text style={styles.pickName}>{c.customerName || c.name}</Text>
                    <Text style={styles.pickSub}>{c.mobile || c.phone || c.email || 'Customer'}</Text>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Product Modal */}
      <Modal visible={showProductModal} transparent animationType="slide" onRequestClose={() => setShowProductModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Add Product</Text>
              <TouchableOpacity onPress={() => setShowProductModal(false)}>
                <Ionicons name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 360 }}>
              {products.length === 0 ? (
                <Text style={styles.emptySub}>No products found.</Text>
              ) : (
                products.map((p) => (
                  <TouchableOpacity
                    key={p._id}
                    style={styles.pickRow}
                    onPress={() => handleAddProduct(p)}
                  >
                    <Text style={styles.pickName}>{p.name}</Text>
                    <Text style={styles.pickSub}>
                      Price: {fmtInr(p.sellingPrice ?? p.price)} • Stock: {p.currentStock ?? p.stock ?? 0}
                    </Text>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <InventoryMenuModal
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        navigation={navigation}
        activeRoute="CreateSalesInvoice"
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
  body: { padding: 16, paddingBottom: 110 },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginBottom: 8 },
  selectorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 13,
    marginBottom: 14,
  },
  selectorIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#EDF9F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectorTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  selectorSub: { fontSize: 11.5, color: '#64748B', marginTop: 2 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 6 },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: '#0F172A',
    marginBottom: 14,
  },
  itemsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#00B67A',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
  },
  addBtnText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  emptyBox: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    marginBottom: 14,
  },
  emptyTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A', marginTop: 8 },
  emptySub: { fontSize: 12, color: '#64748B', textAlign: 'center', marginTop: 4 },
  itemCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  itemTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  itemName: { fontSize: 13.5, fontWeight: '700', color: '#0F172A' },
  itemInputsRow: { flexDirection: 'row', gap: 8 },
  miniLabel: { fontSize: 10.5, fontWeight: '600', color: '#64748B', marginBottom: 4 },
  miniInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
    color: '#0F172A',
  },
  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 14,
    marginTop: 6,
  },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  sumKey: { fontSize: 12.5, color: '#64748B' },
  sumVal: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  sumDivider: { height: 1, backgroundColor: '#F1F5F9', marginVertical: 8 },
  sumTotalKey: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  sumTotalVal: { fontSize: 17, fontWeight: '900', color: '#00875A' },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 14,
    paddingBottom: Platform.OS === 'ios' ? 26 : 14,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  submitBtn: { backgroundColor: '#00B67A', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  submitBtnText: { fontSize: 14.5, fontWeight: '700', color: '#FFFFFF' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 32 },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  pickRow: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  pickName: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  pickSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
});
