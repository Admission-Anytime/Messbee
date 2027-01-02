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
import { supplierService, commerceService, purchaseService } from '../../services/api';
import InventoryMenuModal from './InventoryMenuModal';

const fmtInr = (n) =>
  `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function CreatePurchaseBillScreen({ navigation, route }) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);

  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);

  const [selectedSupplier, setSelectedSupplier] = useState(null);
  const [billNumber, setBillNumber] = useState(`PB-${Date.now().toString().slice(-5)}`);
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState([]);

  const [showSupplierModal, setShowSupplierModal] = useState(false);
  const [showProductModal, setShowProductModal] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [supList, prodList] = await Promise.all([
        supplierService.getSuppliers().catch(() => []),
        commerceService.getProducts().catch(() => []),
      ]);
      setSuppliers(Array.isArray(supList) ? supList : []);
      setProducts(Array.isArray(prodList) ? prodList : []);
    } catch (err) {
      console.warn('CreatePurchaseBill load error:', err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const pre = route?.params?.prefillProduct;
    if (pre && (pre._id || pre.id)) {
      const pid = pre._id || pre.id;
      setItems((prev) => {
        if (prev.some((i) => i.productId === pid)) return prev;
        return [
          ...prev,
          {
            productId: pid,
            name: pre.name || 'Product',
            quantity: '10',
            unitCost: String(pre.purchasePrice ?? pre.costPrice ?? pre.price ?? 0),
            gstRate: String(pre.gstPercentage ?? 18),
          },
        ];
      });
    }
  }, [route?.params?.prefillProduct]);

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
        quantity: '1',
        unitCost: String(prod.purchasePrice ?? prod.costPrice ?? prod.price ?? 0),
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
    let subtotal = 0;
    let totalGst = 0;
    items.forEach((it) => {
      const qty = Math.max(0, Number(it.quantity || 0));
      const rate = Math.max(0, Number(it.unitCost || 0));
      const gst = Math.max(0, Number(it.gstRate || 0));
      const lineSub = qty * rate;
      subtotal += lineSub;
      totalGst += (lineSub * gst) / 100;
    });
    return { subtotal, totalGst, grandTotal: subtotal + totalGst };
  }, [items]);

  const handleCreateBill = async () => {
    if (!selectedSupplier?._id) {
      Alert.alert('Supplier Required', 'Please select a supplier for this purchase bill.');
      return;
    }
    if (!billNumber.trim()) {
      Alert.alert('Bill Number Required', 'Please enter a valid purchase bill number.');
      return;
    }
    if (items.length === 0) {
      Alert.alert('Products Required', 'Please add at least one product to the bill.');
      return;
    }
    const invalidQty = items.some((i) => !Number(i.quantity) || Number(i.quantity) <= 0);
    if (invalidQty) {
      Alert.alert('Invalid Quantity', 'Every item must have quantity greater than 0.');
      return;
    }
    const invalidPricing = items.some(
      (i) =>
        Number.isNaN(Number(i.unitCost)) ||
        Number(i.unitCost) < 0 ||
        Number.isNaN(Number(i.gstRate)) ||
        Number(i.gstRate) < 0 ||
        Number(i.gstRate) > 100
    );
    if (invalidPricing) {
      Alert.alert('Invalid Pricing', 'Unit cost must be >= 0 and GST % must be between 0 and 100.');
      return;
    }

    setSaving(true);
    try {
      await purchaseService.createPurchase({
        supplier: selectedSupplier._id,
        invoiceNumber: billNumber.trim(),
        notes: notes.trim(),
        products: items.map((i) => {
          const qty = Number(i.quantity);
          const price = Number(i.unitCost || 0);
          const gstPct = Number(i.gstRate || 0);
          const lineSub = qty * price;
          return {
            product: i.productId,
            quantity: qty,
            purchasePrice: price,
            gst: gstPct,
            total: lineSub + (lineSub * gstPct) / 100,
          };
        }),
        grandTotal: totals.grandTotal,
      });
      Alert.alert('Purchase Bill Created', 'Stock levels and purchase ledger updated.', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err?.response?.data?.message || err?.message || 'Unable to create purchase bill.'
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
          <Text style={styles.headerTitle}>Create Purchase Bill</Text>
          <Text style={styles.headerSub}>Record supplier stock & GST input</Text>
        </View>
        <TouchableOpacity onPress={() => setMenuVisible(true)} style={styles.iconBtn}>
          <Ionicons name="menu-outline" size={22} color="#0F172A" />
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#00B67A" style={{ marginTop: 60 }} />
      ) : (
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {/* Select Supplier */}
          <Text style={styles.sectionTitle}>Select Supplier *</Text>
          <TouchableOpacity
            style={styles.selectorCard}
            onPress={() => setShowSupplierModal(true)}
          >
            <View style={styles.selectorIcon}>
              <Ionicons name="business-outline" size={18} color="#00875A" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.selectorTitle}>
                {selectedSupplier ? (selectedSupplier.companyName || selectedSupplier.contactPerson || selectedSupplier.name) : 'Choose a supplier'}
              </Text>
              <Text style={styles.selectorSub}>
                {selectedSupplier
                  ? `${selectedSupplier.mobile || selectedSupplier.phone || ''} ${selectedSupplier.gstNumber || selectedSupplier.gstin ? `• GSTIN: ${selectedSupplier.gstNumber || selectedSupplier.gstin}` : ''}`
                  : 'Tap to select supplier from directory'}
              </Text>
            </View>
            <Ionicons name="chevron-down" size={18} color="#64748B" />
          </TouchableOpacity>

          <Text style={styles.fieldLabel}>Bill Reference Number</Text>
          <TextInput
            style={styles.input}
            value={billNumber}
            onChangeText={setBillNumber}
            placeholder="PB-1001"
          />

          {/* Add Products */}
          <View style={styles.itemsHeader}>
            <Text style={styles.sectionTitle}>Bill Items ({items.length})</Text>
            <TouchableOpacity style={styles.addBtn} onPress={() => setShowProductModal(true)}>
              <Ionicons name="add" size={16} color="#FFFFFF" />
              <Text style={styles.addBtnText}>Add Product</Text>
            </TouchableOpacity>
          </View>

          {items.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="cube-outline" size={30} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No products added yet</Text>
              <Text style={styles.emptySub}>Tap "+ Add Product" to add items to this bill.</Text>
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
                    <Text style={styles.miniLabel}>Unit Cost (₹)</Text>
                    <TextInput
                      style={styles.miniInput}
                      value={it.unitCost}
                      onChangeText={(v) => updateItemField(it.productId, 'unitCost', v)}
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

          {/* Notes */}
          <Text style={[styles.fieldLabel, { marginTop: 10 }]}>Notes (Optional)</Text>
          <TextInput
            style={[styles.input, { minHeight: 70, textAlignVertical: 'top', paddingTop: 10 }]}
            value={notes}
            onChangeText={setNotes}
            multiline
            placeholder="Delivery or payment terms..."
            placeholderTextColor="#94A3B8"
          />

          {/* Summary Card */}
          <View style={styles.summaryCard}>
            <View style={styles.sumRow}>
              <Text style={styles.sumKey}>Subtotal</Text>
              <Text style={styles.sumVal}>{fmtInr(totals.subtotal)}</Text>
            </View>
            <View style={styles.sumRow}>
              <Text style={styles.sumKey}>Input GST</Text>
              <Text style={styles.sumVal}>{fmtInr(totals.totalGst)}</Text>
            </View>
            <View style={styles.sumDivider} />
            <View style={styles.sumRow}>
              <Text style={styles.sumTotalKey}>Grand Total</Text>
              <Text style={styles.sumTotalVal}>{fmtInr(totals.grandTotal)}</Text>
            </View>
          </View>
        </ScrollView>
      )}

      {/* Sticky Footer */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.submitBtn, saving && { opacity: 0.7 }]}
          onPress={handleCreateBill}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.submitBtnText}>Create Purchase Bill</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Supplier Picker Modal */}
      <Modal visible={showSupplierModal} transparent animationType="slide" onRequestClose={() => setShowSupplierModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Select Supplier</Text>
              <TouchableOpacity onPress={() => setShowSupplierModal(false)}>
                <Ionicons name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 360 }}>
              {suppliers.length === 0 ? (
                <Text style={styles.emptySub}>No suppliers found. Add one in Supplier Management.</Text>
              ) : (
                suppliers.map((s) => (
                  <TouchableOpacity
                    key={s._id}
                    style={styles.pickRow}
                    onPress={() => {
                      setSelectedSupplier(s);
                      setShowSupplierModal(false);
                    }}
                  >
                    <Text style={styles.pickName}>{s.companyName || s.contactPerson || s.name}</Text>
                    <Text style={styles.pickSub}>{s.mobile || s.phone || s.email || 'Supplier'}</Text>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Product Picker Modal */}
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
                <Text style={styles.emptySub}>No products found. Add products in Catalog first.</Text>
              ) : (
                products.map((p) => (
                  <TouchableOpacity
                    key={p._id}
                    style={styles.pickRow}
                    onPress={() => handleAddProduct(p)}
                  >
                    <Text style={styles.pickName}>{p.name}</Text>
                    <Text style={styles.pickSub}>
                      Cost: {fmtInr(p.purchasePrice ?? p.costPrice ?? p.price)} • Stock: {p.currentStock ?? p.stock ?? 0}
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
        activeRoute="CreatePurchaseBill"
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
