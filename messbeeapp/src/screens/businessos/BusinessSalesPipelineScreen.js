import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  Share,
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
  customerFinanceService,
  customerService,
  salesService,
  salesWorkflowService,
  warehouseService,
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
  amber: '#D97706',
  amberSoft: '#FEF3C7',
  red: '#DC2626',
  redSoft: '#FEE2E2',
  blue: '#2563EB',
  blueSoft: '#EFF6FF',
};

const TABS = [
  { key: 'invoices', label: 'Invoices' },
  { key: 'orders', label: 'Orders (SO)' },
  { key: 'deliveries', label: 'Deliveries' },
  { key: 'returns', label: 'Returns' },
  { key: 'receipts', label: 'Receipts' },
];

const PAYMENT_METHODS = ['upi', 'cash', 'bank_transfer', 'card', 'cheque'];

const formatCurrency = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

const formatDate = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const todayIso = () => new Date().toISOString().slice(0, 10);

export default function BusinessSalesPipelineScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState('invoices');
  const [search, setSearch] = useState('');

  // Live datasets
  const [sales, setSales] = useState([]);
  const [orders, setOrders] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [returns, setReturns] = useState([]);
  const [outstanding, setOutstanding] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);

  // Receipt collection modal (backed by /customer-finance/receipts)
  const [receiptModalVisible, setReceiptModalVisible] = useState(false);
  const [recCustomerId, setRecCustomerId] = useState('');
  const [recSaleId, setRecSaleId] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recMethod, setRecMethod] = useState('upi');
  const [recRef, setRecRef] = useState('');
  const [recNote, setRecNote] = useState('');
  const [recCustOpen, setRecCustOpen] = useState(false);
  const [recErrors, setRecErrors] = useState({});
  const [savingReceipt, setSavingReceipt] = useState(false);

  // Create Sales Order modal
  const [soModalVisible, setSoModalVisible] = useState(false);
  const [soCustomerId, setSoCustomerId] = useState('');
  const [soWarehouseId, setSoWarehouseId] = useState('');
  const [soNotes, setSoNotes] = useState('');
  const [soItems, setSoItems] = useState([]); // [{ product, name, quantity, sellingPrice, gst }]
  const [soCustOpen, setSoCustOpen] = useState(false);
  const [soWhOpen, setSoWhOpen] = useState(false);
  const [soProdOpen, setSoProdOpen] = useState(false);
  const [soErrors, setSoErrors] = useState({});
  const [savingSo, setSavingSo] = useState(false);

  // Create Delivery Challan modal (against approved/partial SO)
  const [deliveryOrder, setDeliveryOrder] = useState(null);
  const [deliveryLines, setDeliveryLines] = useState([]); // [{ product, name, remaining, deliveredQuantity }]
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [savingDelivery, setSavingDelivery] = useState(false);

  // Create Sales Return modal
  const [returnModalVisible, setReturnModalVisible] = useState(false);
  const [retCustomerId, setRetCustomerId] = useState('');
  const [retWarehouseId, setRetWarehouseId] = useState('');
  const [retReason, setRetReason] = useState('');
  const [retItems, setRetItems] = useState([]);
  const [retCustOpen, setRetCustOpen] = useState(false);
  const [retWhOpen, setRetWhOpen] = useState(false);
  const [retProdOpen, setRetProdOpen] = useState(false);
  const [retErrors, setRetErrors] = useState({});
  const [savingReturn, setSavingReturn] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [
        sls,
        ords,
        dels,
        rets,
        outList,
        recList,
        custs,
        whs,
        prods,
      ] = await Promise.all([
        salesService.getSales('', 1, 50),
        salesWorkflowService.getOrders().catch(() => []),
        salesWorkflowService.getDeliveries().catch(() => []),
        salesWorkflowService.getReturns().catch(() => []),
        customerFinanceService.getOutstanding().catch(() => []),
        customerFinanceService.getReceipts().catch(() => []),
        customerService.getCustomers('', 1, 60),
        warehouseService.getWarehouses(),
        commerceService.getProducts(),
      ]);

      setSales(Array.isArray(sls) ? sls : []);
      setOrders(Array.isArray(ords) ? ords : []);
      setDeliveries(Array.isArray(dels) ? dels : []);
      setReturns(Array.isArray(rets) ? rets : []);
      setOutstanding(Array.isArray(outList) ? outList : []);
      setReceipts(Array.isArray(recList) ? recList : []);

      const cList = Array.isArray(custs) ? custs : [];
      const wList = Array.isArray(whs) ? whs : [];
      setCustomers(cList);
      setWarehouses(wList);
      setProducts(Array.isArray(prods) ? prods : []);

      if (!soCustomerId && cList.length > 0) setSoCustomerId(cList[0]._id || cList[0].id);
      if (!retCustomerId && cList.length > 0) setRetCustomerId(cList[0]._id || cList[0].id);
      if (wList.length > 0) {
        const primary = wList.find((w) => w.isPrimary) || wList[0];
        if (!soWarehouseId) setSoWarehouseId(primary._id || primary.id);
        if (!retWarehouseId) setRetWarehouseId(primary._id || primary.id);
      }
    } catch (err) {
      Alert.alert('Load Failed', err?.response?.data?.message || err.message || 'Could not load sales workflow.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [retCustomerId, retWarehouseId, soCustomerId, soWarehouseId]);

  useEffect(() => {
    loadData();
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadData();
  }, [loadData]);

  const metrics = useMemo(() => {
    let totalSales = 0;
    sales.forEach((s) => {
      totalSales += Number(s.grandTotal ?? s.totalAmount ?? 0);
    });
    const totalDue = outstanding.reduce((sum, row) => sum + Number(row.outstanding || 0), 0);
    return {
      totalSales,
      totalDue,
      openOrders: orders.filter((o) => ['draft', 'approved', 'partially_delivered'].includes(o.status)).length,
    };
  }, [orders, outstanding, sales]);

  const handleShareReminder = async (sale) => {
    const party = sale.customerName || sale.customer?.customerName || 'Customer';
    const amt = formatCurrency(sale.balanceAmount ?? sale.grandTotal ?? sale.totalAmount ?? 0);
    const inv = sale.invoiceNumber || 'Invoice';
    try {
      await Share.share({
        message: `Hi ${party}, gentle reminder for ${inv} (Balance due: ${amt}). Please let us know once settled. Thank you!`,
      });
    } catch (err) {
      console.warn('Share reminder error:', err.message);
    }
  };

  // --- Customer Receipt Modal ---
  const openCollectForSale = (sale) => {
    const cId = sale.customer?._id || sale.customer || '';
    const due = Math.max(0, Number(sale.balanceAmount ?? (Number(sale.grandTotal ?? 0) - Number(sale.paidAmount ?? 0))));
    setRecCustomerId(cId);
    setRecSaleId(sale._id || sale.id || '');
    setRecAmount(String(due || 0));
    setRecMethod('upi');
    setRecRef('');
    setRecNote(`Receipt against ${sale.invoiceNumber || 'Invoice'}`);
    setRecCustOpen(false);
    setRecErrors({});
    setReceiptModalVisible(true);
  };

  const openBlankReceipt = (custRow = null) => {
    setRecCustomerId(custRow?._id || customers[0]?._id || '');
    setRecSaleId('');
    setRecAmount(custRow?.outstanding ? String(custRow.outstanding) : '');
    setRecMethod('upi');
    setRecRef('');
    setRecNote(custRow?.customerName ? `Payment receipt from ${custRow.customerName}` : 'Customer payment receipt');
    setRecCustOpen(false);
    setRecErrors({});
    setReceiptModalVisible(true);
  };

  const handleCreateReceipt = async () => {
    const { isValid, errors } = validateForm({
      recAmount: { value: recAmount, required: true, number: true, min: 1, label: 'Receipt Amount' },
      recNote: { value: recNote, required: true, minLength: 3, label: 'Notes' },
    });
    const nextErr = { ...errors };
    if (!recCustomerId) nextErr.customer = 'Select a customer.';
    setRecErrors(nextErr);
    if (!isValid || Object.keys(nextErr).length > 0) return;

    setSavingReceipt(true);
    try {
      const payload = {
        customer: recCustomerId,
        amount: Number(recAmount),
        receiptDate: todayIso(),
        paymentMethod: recMethod,
        referenceNumber: recRef.trim(),
        notes: recNote.trim(),
      };
      if (recSaleId) {
        payload.allocations = [{ sales: recSaleId, amount: Number(recAmount) }];
      }
      await customerFinanceService.createReceipt(payload);
      setReceiptModalVisible(false);
      Alert.alert('Receipt Recorded', `${formatCurrency(recAmount)} allocated to customer ledger.`);
      loadData();
    } catch (err) {
      Alert.alert('Receipt Failed', err?.response?.data?.message || err.message || 'Unable to record receipt.');
    } finally {
      setSavingReceipt(false);
    }
  };

  // --- Sales Order Actions ---
  const addOrderLine = (prod) => {
    const pid = prod._id || prod.id;
    if (soItems.some((it) => it.product === pid)) {
      setSoProdOpen(false);
      return;
    }
    setSoItems((prev) => [
      ...prev,
      {
        product: pid,
        name: prod.name,
        quantity: '1',
        sellingPrice: String(Number(prod.sellingPrice ?? prod.price ?? 0)),
        gst: String(Number(prod.gstPercentage ?? 0)),
      },
    ]);
    setSoProdOpen(false);
  };

  const handleCreateSalesOrder = async () => {
    const nextErr = {};
    if (!soCustomerId) nextErr.customer = 'Select a customer.';
    if (!soWarehouseId) nextErr.warehouse = 'Select a warehouse.';
    if (soItems.length === 0) nextErr.items = 'Add at least one line item.';
    else if (soItems.some((it) => !Number.isInteger(Number(it.quantity)) || Number(it.quantity) <= 0)) {
      nextErr.items = 'Each item quantity must be a positive whole number.';
    }
    setSoErrors(nextErr);
    if (Object.keys(nextErr).length > 0) return;

    setSavingSo(true);
    try {
      await salesWorkflowService.createOrder({
        customer: soCustomerId,
        warehouse: soWarehouseId,
        orderDate: todayIso(),
        notes: soNotes.trim(),
        status: 'draft',
        items: soItems.map((it) => ({
          product: it.product,
          quantity: Number(it.quantity),
          sellingPrice: Number(it.sellingPrice || 0),
          discount: 0,
          gst: Number(it.gst || 0),
        })),
      });
      setSoModalVisible(false);
      setSoItems([]);
      setSoNotes('');
      Alert.alert('Sales Order Created', 'Sales order saved in draft mode.');
      loadData();
    } catch (err) {
      Alert.alert('Order Failed', err?.response?.data?.message || err.message || 'Could not create sales order.');
    } finally {
      setSavingSo(false);
    }
  };

  const handleApproveOrder = async (order) => {
    try {
      await salesWorkflowService.approveOrder(order._id);
      Alert.alert('Approved', `${order.orderNumber} is approved for delivery.`);
      loadData();
    } catch (err) {
      Alert.alert('Approve Failed', err?.response?.data?.message || err.message || 'Unable to approve order.');
    }
  };

  const handleCancelOrder = (order) => {
    Alert.alert('Cancel Sales Order?', `Cancel ${order.orderNumber}?`, [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Cancel Order',
        style: 'destructive',
        onPress: async () => {
          try {
            await salesWorkflowService.cancelOrder(order._id);
            loadData();
          } catch (err) {
            Alert.alert('Cancel Failed', err?.response?.data?.message || err.message || 'Unable to cancel order.');
          }
        },
      },
    ]);
  };

  const openDeliverOrder = (order) => {
    const lines = (order.items || [])
      .map((it) => {
        const remaining = Math.max(0, Number(it.quantity || 0) - Number(it.deliveredQuantity || 0));
        return {
          product: it.product?._id || it.product,
          name: it.product?.name || 'SKU',
          remaining,
          deliveredQuantity: String(remaining),
        };
      })
      .filter((l) => l.remaining > 0);
    if (lines.length === 0) {
      Alert.alert('Fully Delivered', 'All items on this order are already delivered.');
      return;
    }
    setDeliveryOrder(order);
    setDeliveryLines(lines);
    setDeliveryNotes(`Challan for ${order.orderNumber}`);
  };

  const handleCreateDelivery = async () => {
    if (!deliveryOrder) return;
    const validLines = deliveryLines
      .map((l) => ({ product: l.product, deliveredQuantity: Number(l.deliveredQuantity), remaining: l.remaining }))
      .filter((l) => Number.isInteger(l.deliveredQuantity) && l.deliveredQuantity > 0);
    if (validLines.length === 0) {
      Alert.alert('Invalid Quantities', 'Enter at least one positive whole quantity to deliver.');
      return;
    }
    if (validLines.some((l) => l.deliveredQuantity > l.remaining)) {
      Alert.alert('Exceeds Order', 'Delivered quantity cannot exceed remaining order quantity.');
      return;
    }

    setSavingDelivery(true);
    try {
      await salesWorkflowService.createDelivery({
        salesOrder: deliveryOrder._id,
        challanDate: todayIso(),
        notes: deliveryNotes.trim(),
        items: validLines.map((l) => ({ product: l.product, deliveredQuantity: l.deliveredQuantity })),
      });
      setDeliveryOrder(null);
      Alert.alert('Delivery Posted', 'Delivery challan posted and warehouse stock updated.');
      loadData();
    } catch (err) {
      Alert.alert('Delivery Failed', err?.response?.data?.message || err.message || 'Could not post delivery.');
    } finally {
      setSavingDelivery(false);
    }
  };

  // --- Sales Return Actions ---
  const addReturnLine = (prod) => {
    const pid = prod._id || prod.id;
    if (retItems.some((it) => it.product === pid)) {
      setRetProdOpen(false);
      return;
    }
    setRetItems((prev) => [
      ...prev,
      {
        product: pid,
        name: prod.name,
        quantity: '1',
        sellingPrice: String(Number(prod.sellingPrice ?? prod.price ?? 0)),
        gst: String(Number(prod.gstPercentage ?? 0)),
      },
    ]);
    setRetProdOpen(false);
  };

  const handleCreateReturn = async () => {
    const { isValid, errors } = validateForm({
      retReason: { value: retReason, required: true, minLength: 3, label: 'Return Reason' },
    });
    const nextErr = { ...errors };
    if (!retCustomerId) nextErr.customer = 'Select a customer.';
    if (!retWarehouseId) nextErr.warehouse = 'Select a warehouse.';
    if (retItems.length === 0) nextErr.items = 'Add at least one returned product.';
    else if (retItems.some((it) => !Number.isInteger(Number(it.quantity)) || Number(it.quantity) <= 0)) {
      nextErr.items = 'Return quantities must be positive whole numbers.';
    }
    setRetErrors(nextErr);
    if (!isValid || Object.keys(nextErr).length > 0) return;

    setSavingReturn(true);
    try {
      await salesWorkflowService.createReturn({
        customer: retCustomerId,
        warehouse: retWarehouseId,
        returnDate: todayIso(),
        reason: retReason.trim(),
        items: retItems.map((it) => ({
          product: it.product,
          quantity: Number(it.quantity),
          sellingPrice: Number(it.sellingPrice || 0),
          gst: Number(it.gst || 0),
        })),
      });
      setReturnModalVisible(false);
      setRetItems([]);
      setRetReason('');
      Alert.alert('Return Recorded', 'Sales return posted and stock restored.');
      loadData();
    } catch (err) {
      Alert.alert('Return Failed', err?.response?.data?.message || err.message || 'Could not record sales return.');
    } finally {
      setSavingReturn(false);
    }
  };

  const handleResolveDraftReturn = async (ret) => {
    try {
      await businessOsService.resolveReturn(ret._id);
      loadData();
    } catch (err) {
      Alert.alert('Resolve Failed', err?.response?.data?.message || err.message || 'Unable to resolve return.');
    }
  };

  const q = search.trim().toLowerCase();
  const filteredSales = useMemo(
    () =>
      sales.filter((s) => {
        if (!q) return true;
        return [s.invoiceNumber, s.customer?.customerName, s.customerName]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q);
      }),
    [q, sales]
  );

  const filteredOrders = useMemo(
    () =>
      orders.filter((o) => {
        if (!q) return true;
        return [o.orderNumber, o.customer?.customerName, o.warehouse?.name, o.status]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q);
      }),
    [orders, q]
  );

  const filteredDeliveries = useMemo(
    () =>
      deliveries.filter((d) => {
        if (!q) return true;
        return [d.challanNumber, d.salesOrder?.orderNumber, d.customer?.customerName]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q);
      }),
    [deliveries, q]
  );

  const filteredReturns = useMemo(
    () =>
      returns.filter((r) => {
        if (!q) return true;
        return [r.returnNumber, r.customer?.customerName, r.reason]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q);
      }),
    [q, returns]
  );

  const headerCta = () => {
    if (activeTab === 'orders') {
      setSoErrors({});
      setSoModalVisible(true);
    } else if (activeTab === 'returns') {
      setRetErrors({});
      setReturnModalVisible(true);
    } else if (activeTab === 'receipts') {
      openBlankReceipt(null);
    } else {
      navigation.navigate('CreateSalesInvoice');
    }
  };

  const headerCtaLabel =
    activeTab === 'orders'
      ? 'Order'
      : activeTab === 'returns'
      ? 'Return'
      : activeTab === 'receipts'
      ? 'Receipt'
      : 'Invoice';

  const hasSubView = receiptModalVisible || soModalVisible || !!deliveryOrder || returnModalVisible;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => {
            if (receiptModalVisible) setReceiptModalVisible(false);
            else if (soModalVisible) setSoModalVisible(false);
            else if (deliveryOrder) setDeliveryOrder(null);
            else if (returnModalVisible) setReturnModalVisible(false);
            else navigation.goBack();
          }}
        >
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerEyebrow}>SALES WORKFLOW &amp; RECEIVABLES</Text>
          <Text style={styles.headerTitle}>
            {receiptModalVisible
              ? 'Record Customer Receipt'
              : soModalVisible
              ? 'New Sales Order'
              : deliveryOrder
              ? 'Create Delivery Challan'
              : returnModalVisible
              ? 'Record Sales Return'
              : 'Sales Pipeline'}
          </Text>
        </View>
        {!hasSubView && (
          <TouchableOpacity style={styles.newBtn} onPress={headerCta}>
            <Ionicons name="add" size={18} color="#FFFFFF" />
            <Text style={styles.newBtnText}>{headerCtaLabel}</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={COLORS.brand} />
          <Text style={styles.loaderText}>Loading sales orders, deliveries &amp; receipts...</Text>
        </View>
      ) : receiptModalVisible ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={{ backgroundColor: COLORS.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: COLORS.border }}>
            <Text style={styles.inputLabel}>Customer *</Text>
            <TouchableOpacity style={styles.pickerBtn} onPress={() => setRecCustOpen(!recCustOpen)}>
              <Text style={styles.pickerBtnText}>
                {customers.find((c) => (c._id || c.id) === recCustomerId)?.customerName || 'Select Customer'}
              </Text>
              <Ionicons name="chevron-down" size={16} color={COLORS.textMuted} />
            </TouchableOpacity>
            {recCustOpen && (
              <ScrollView style={styles.dropdownBox}>
                {customers.map((c) => (
                  <TouchableOpacity
                    key={c._id || c.id}
                    style={styles.dropdownItem}
                    onPress={() => {
                      setRecCustomerId(c._id || c.id);
                      setRecCustOpen(false);
                    }}
                  >
                    <Text style={styles.dropdownText}>{c.customerName} ({c.mobile})</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
            {!!recErrors.customer && <Text style={styles.errText}>{recErrors.customer}</Text>}

            <Text style={styles.inputLabel}>Amount (₹) *</Text>
            <TextInput style={styles.input} value={recAmount} onChangeText={setRecAmount} keyboardType="decimal-pad" />
            {!!recErrors.recAmount && <Text style={styles.errText}>{recErrors.recAmount}</Text>}

            <Text style={styles.inputLabel}>Payment Method</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
              {PAYMENT_METHODS.map((pm) => (
                <TouchableOpacity
                  key={pm}
                  style={[styles.modeChip, recMethod === pm && styles.modeChipActive]}
                  onPress={() => setRecMethod(pm)}
                >
                  <Text style={[styles.modeChipText, recMethod === pm && styles.modeChipTextActive]}>
                    {pm.replace('_', ' ').toUpperCase()}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={styles.inputLabel}>Reference / UTR</Text>
            <TextInput
              style={styles.input}
              value={recRef}
              onChangeText={setRecRef}
              placeholder="Optional transaction ref"
              placeholderTextColor={COLORS.textMuted}
            />

            <Text style={styles.inputLabel}>Notes *</Text>
            <TextInput style={styles.input} value={recNote} onChangeText={setRecNote} />
            {!!recErrors.recNote && <Text style={styles.errText}>{recErrors.recNote}</Text>}

            <TouchableOpacity
              style={[styles.submitBtn, savingReceipt && { opacity: 0.7 }]}
              onPress={handleCreateReceipt}
              disabled={savingReceipt}
            >
              {savingReceipt ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.submitBtnText}>Post Customer Receipt</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : soModalVisible ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={{ backgroundColor: COLORS.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: COLORS.border }}>
            <Text style={styles.inputLabel}>Customer *</Text>
            <TouchableOpacity style={styles.pickerBtn} onPress={() => setSoCustOpen(!soCustOpen)}>
              <Text style={styles.pickerBtnText}>
                {customers.find((c) => (c._id || c.id) === soCustomerId)?.customerName || 'Select Customer'}
              </Text>
              <Ionicons name="chevron-down" size={16} color={COLORS.textMuted} />
            </TouchableOpacity>
            {soCustOpen && (
              <View style={styles.dropdownBox}>
                {customers.slice(0, 20).map((c) => (
                  <TouchableOpacity
                    key={c._id || c.id}
                    style={styles.dropdownItem}
                    onPress={() => {
                      setSoCustomerId(c._id || c.id);
                      setSoCustOpen(false);
                    }}
                  >
                    <Text style={styles.dropdownText}>{c.customerName}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {!!soErrors.customer && <Text style={styles.errText}>{soErrors.customer}</Text>}

            <Text style={styles.inputLabel}>Warehouse *</Text>
            <TouchableOpacity style={styles.pickerBtn} onPress={() => setSoWhOpen(!soWhOpen)}>
              <Text style={styles.pickerBtnText}>
                {warehouses.find((w) => (w._id || w.id) === soWarehouseId)?.name || 'Select Warehouse'}
              </Text>
              <Ionicons name="chevron-down" size={16} color={COLORS.textMuted} />
            </TouchableOpacity>
            {soWhOpen && (
              <View style={styles.dropdownBox}>
                {warehouses.map((w) => (
                  <TouchableOpacity
                    key={w._id || w.id}
                    style={styles.dropdownItem}
                    onPress={() => {
                      setSoWarehouseId(w._id || w.id);
                      setSoWhOpen(false);
                    }}
                  >
                    <Text style={styles.dropdownText}>{w.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {!!soErrors.warehouse && <Text style={styles.errText}>{soErrors.warehouse}</Text>}

            <Text style={styles.inputLabel}>Line Items ({soItems.length}) *</Text>
            <TouchableOpacity style={styles.addSkuBtn} onPress={() => setSoProdOpen(!soProdOpen)}>
              <Ionicons name="add-circle-outline" size={16} color={COLORS.brand} />
              <Text style={styles.addSkuText}>Add Product SKU</Text>
            </TouchableOpacity>
            {soProdOpen && (
              <View style={styles.dropdownBox}>
                {products.slice(0, 25).map((p) => (
                  <TouchableOpacity key={p._id || p.id} style={styles.dropdownItem} onPress={() => addOrderLine(p)}>
                    <Text style={styles.dropdownText}>
                      {p.name} — ₹{Number(p.sellingPrice ?? p.price ?? 0)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {!!soErrors.items && <Text style={styles.errText}>{soErrors.items}</Text>}

            {soItems.map((it, idx) => (
              <View key={it.product} style={styles.lineItemRow}>
                <Text style={[styles.rowTitle, { flex: 1 }]} numberOfLines={1}>{it.name}</Text>
                <TextInput
                  style={styles.qtyMiniInput}
                  value={it.quantity}
                  keyboardType="number-pad"
                  onChangeText={(val) =>
                    setSoItems((prev) => prev.map((r, i) => (i === idx ? { ...r, quantity: val } : r)))
                  }
                />
                <TouchableOpacity
                  onPress={() => setSoItems((prev) => prev.filter((_, i) => i !== idx))}
                  style={{ marginLeft: 8 }}
                >
                  <Ionicons name="trash-outline" size={16} color={COLORS.red} />
                </TouchableOpacity>
              </View>
            ))}

            <Text style={styles.inputLabel}>Notes</Text>
            <TextInput
              style={styles.input}
              value={soNotes}
              onChangeText={setSoNotes}
              placeholder="Order notes..."
              placeholderTextColor={COLORS.textMuted}
            />

            <TouchableOpacity
              style={[styles.submitBtn, savingSo && { opacity: 0.7 }]}
              onPress={handleCreateSalesOrder}
              disabled={savingSo}
            >
              {savingSo ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.submitBtnText}>Create Sales Order</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : deliveryOrder ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={{ backgroundColor: COLORS.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: COLORS.border }}>
            <Text style={styles.modalSub}>{deliveryOrder.orderNumber}</Text>
            {deliveryLines.map((l, idx) => (
              <View key={l.product} style={styles.lineItemRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{l.name}</Text>
                  <Text style={styles.rowSub}>Remaining: {l.remaining}</Text>
                </View>
                <TextInput
                  style={styles.qtyMiniInput}
                  value={l.deliveredQuantity}
                  keyboardType="number-pad"
                  onChangeText={(val) =>
                    setDeliveryLines((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, deliveredQuantity: val } : r))
                    )
                  }
                />
              </View>
            ))}
            <Text style={styles.inputLabel}>Challan Notes</Text>
            <TextInput style={styles.input} value={deliveryNotes} onChangeText={setDeliveryNotes} />

            <TouchableOpacity
              style={[styles.submitBtn, savingDelivery && { opacity: 0.7 }]}
              onPress={handleCreateDelivery}
              disabled={savingDelivery}
            >
              {savingDelivery ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.submitBtnText}>Post Delivery Challan</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : returnModalVisible ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={{ backgroundColor: COLORS.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: COLORS.border }}>
            <Text style={styles.inputLabel}>Customer *</Text>
            <TouchableOpacity style={styles.pickerBtn} onPress={() => setRetCustOpen(!retCustOpen)}>
              <Text style={styles.pickerBtnText}>
                {customers.find((c) => (c._id || c.id) === retCustomerId)?.customerName || 'Select Customer'}
              </Text>
              <Ionicons name="chevron-down" size={16} color={COLORS.textMuted} />
            </TouchableOpacity>
            {retCustOpen && (
              <View style={styles.dropdownBox}>
                {customers.slice(0, 20).map((c) => (
                  <TouchableOpacity
                    key={c._id || c.id}
                    style={styles.dropdownItem}
                    onPress={() => {
                      setRetCustomerId(c._id || c.id);
                      setRetCustOpen(false);
                    }}
                  >
                    <Text style={styles.dropdownText}>{c.customerName}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <Text style={styles.inputLabel}>Receiving Warehouse *</Text>
            <TouchableOpacity style={styles.pickerBtn} onPress={() => setRetWhOpen(!retWhOpen)}>
              <Text style={styles.pickerBtnText}>
                {warehouses.find((w) => (w._id || w.id) === retWarehouseId)?.name || 'Select Warehouse'}
              </Text>
              <Ionicons name="chevron-down" size={16} color={COLORS.textMuted} />
            </TouchableOpacity>
            {retWhOpen && (
              <View style={styles.dropdownBox}>
                {warehouses.map((w) => (
                  <TouchableOpacity
                    key={w._id || w.id}
                    style={styles.dropdownItem}
                    onPress={() => {
                      setRetWarehouseId(w._id || w.id);
                      setRetWhOpen(false);
                    }}
                  >
                    <Text style={styles.dropdownText}>{w.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <Text style={styles.inputLabel}>Returned Items ({retItems.length}) *</Text>
            <TouchableOpacity style={styles.addSkuBtn} onPress={() => setRetProdOpen(!retProdOpen)}>
              <Ionicons name="add-circle-outline" size={16} color={COLORS.brand} />
              <Text style={styles.addSkuText}>Add Returned Product</Text>
            </TouchableOpacity>
            {retProdOpen && (
              <View style={styles.dropdownBox}>
                {products.slice(0, 25).map((p) => (
                  <TouchableOpacity key={p._id || p.id} style={styles.dropdownItem} onPress={() => addReturnLine(p)}>
                    <Text style={styles.dropdownText}>{p.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {!!retErrors.items && <Text style={styles.errText}>{retErrors.items}</Text>}

            {retItems.map((it, idx) => (
              <View key={it.product} style={styles.lineItemRow}>
                <Text style={[styles.rowTitle, { flex: 1 }]} numberOfLines={1}>{it.name}</Text>
                <TextInput
                  style={styles.qtyMiniInput}
                  value={it.quantity}
                  keyboardType="number-pad"
                  onChangeText={(val) =>
                    setRetItems((prev) => prev.map((r, i) => (i === idx ? { ...r, quantity: val } : r)))
                  }
                />
                <TouchableOpacity
                  onPress={() => setRetItems((prev) => prev.filter((_, i) => i !== idx))}
                  style={{ marginLeft: 8 }}
                >
                  <Ionicons name="trash-outline" size={16} color={COLORS.red} />
                </TouchableOpacity>
              </View>
            ))}

            <Text style={styles.inputLabel}>Return Reason *</Text>
            <TextInput
              style={styles.input}
              value={retReason}
              onChangeText={setRetReason}
              placeholder="e.g. Damaged packaging / exchange"
              placeholderTextColor={COLORS.textMuted}
            />
            {!!retErrors.retReason && <Text style={styles.errText}>{retErrors.retReason}</Text>}

            <TouchableOpacity
              style={[styles.submitBtn, savingReturn && { opacity: 0.7 }]}
              onPress={handleCreateReturn}
              disabled={savingReturn}
            >
              {savingReturn ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.submitBtnText}>Post Sales Return</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brand} />}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.heroCard}>
            <Text style={styles.heroEyebrow}>TOTAL BILLED REVENUE</Text>
            <Text style={styles.heroAmount}>{formatCurrency(metrics.totalSales)}</Text>
            <View style={styles.heroGrid}>
              <View style={styles.heroStat}>
                <Text style={styles.heroStatVal}>{metrics.openOrders}</Text>
                <Text style={styles.heroStatLbl}>Open SO</Text>
              </View>
              <View style={styles.heroDivider} />
              <View style={styles.heroStat}>
                <Text style={[styles.heroStatVal, metrics.totalDue > 0 && { color: '#FDE68A' }]}>
                  {formatCurrency(metrics.totalDue)}
                </Text>
                <Text style={styles.heroStatLbl}>Receivables</Text>
              </View>
              <View style={styles.heroDivider} />
              <View style={styles.heroStat}>
                <Text style={styles.heroStatVal}>{receipts.length}</Text>
                <Text style={styles.heroStatLbl}>Receipts</Text>
              </View>
            </View>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
            {TABS.map((t) => {
              const active = activeTab === t.key;
              return (
                <TouchableOpacity
                  key={t.key}
                  style={[styles.tabPill, active && styles.tabPillActive]}
                  onPress={() => setActiveTab(t.key)}
                >
                  <Text style={[styles.tabPillText, active && styles.tabPillTextActive]}>{t.label}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={18} color={COLORS.textMuted} />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Search number, customer, or status..."
              placeholderTextColor={COLORS.textMuted}
            />
          </View>

          {/* TAB 1: INVOICES */}
          {activeTab === 'invoices' &&
            (filteredSales.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="receipt-outline" size={34} color={COLORS.textMuted} />
                <Text style={styles.emptyTitle}>No sales invoices found</Text>
              </View>
            ) : (
              filteredSales.map((s, idx) => {
                const isPaid = ['paid', 'completed'].includes(String(s.paymentStatus || '').toLowerCase());
                const due = Math.max(0, Number(s.balanceAmount ?? (Number(s.grandTotal ?? 0) - Number(s.paidAmount ?? 0))));
                return (
                  <View key={s._id || idx} style={styles.rowCard}>
                    <TouchableOpacity
                      style={{ flex: 1 }}
                      onPress={() =>
                        navigation.navigate('BusinessBillDetail', {
                          billType: 'sale',
                          billId: s._id,
                          billData: s,
                        })
                      }
                    >
                      <Text style={styles.rowTitle}>{s.invoiceNumber || `INV-${idx + 1}`}</Text>
                      <Text style={styles.rowSub}>
                        {s.customer?.customerName || s.customerName || 'Walk-in Customer'} •{' '}
                        {formatCurrency(s.grandTotal ?? s.totalAmount ?? 0)}
                        {!isPaid && due > 0 ? ` (Due ${formatCurrency(due)})` : ''}
                      </Text>
                    </TouchableOpacity>
                    {!isPaid ? (
                      <View style={styles.actionPair}>
                        <TouchableOpacity style={styles.remindBtn} onPress={() => handleShareReminder(s)}>
                          <Ionicons name="share-outline" size={15} color={COLORS.amber} />
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.collectBtn} onPress={() => openCollectForSale(s)}>
                          <Text style={styles.collectText}>Collect</Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <View style={styles.paidBadge}>
                        <Text style={styles.paidText}>PAID</Text>
                      </View>
                    )}
                  </View>
                );
              })
            ))}

          {/* TAB 2: SALES ORDERS */}
          {activeTab === 'orders' &&
            (filteredOrders.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="document-text-outline" size={34} color={COLORS.textMuted} />
                <Text style={styles.emptyTitle}>No sales orders yet</Text>
                <Text style={styles.emptySub}>Tap + Order to create a customer sales order.</Text>
              </View>
            ) : (
              filteredOrders.map((ord, idx) => (
                <View key={ord._id || idx} style={styles.stackCard}>
                  <View style={styles.stackTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{ord.orderNumber}</Text>
                      <Text style={styles.rowSub}>
                        {ord.customer?.customerName || 'Customer'} • {ord.warehouse?.name || 'Warehouse'} •{' '}
                        {formatDate(ord.orderDate)}
                      </Text>
                    </View>
                    <Text style={styles.amountStrong}>{formatCurrency(ord.grandTotal)}</Text>
                  </View>
                  <View style={styles.stackActions}>
                    <View style={styles.statusChip}>
                      <Text style={styles.statusChipText}>{String(ord.status || 'draft').toUpperCase()}</Text>
                    </View>
                    <View style={styles.actionPair}>
                      {ord.status === 'draft' && (
                        <TouchableOpacity style={styles.collectBtn} onPress={() => handleApproveOrder(ord)}>
                          <Text style={styles.collectText}>Approve</Text>
                        </TouchableOpacity>
                      )}
                      {['approved', 'partially_delivered'].includes(ord.status) && (
                        <TouchableOpacity style={styles.collectBtn} onPress={() => openDeliverOrder(ord)}>
                          <Text style={styles.collectText}>Deliver</Text>
                        </TouchableOpacity>
                      )}
                      {['draft', 'approved'].includes(ord.status) && (
                        <TouchableOpacity style={styles.cancelMiniBtn} onPress={() => handleCancelOrder(ord)}>
                          <Text style={styles.cancelMiniText}>Cancel</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                </View>
              ))
            ))}

          {/* TAB 3: DELIVERIES */}
          {activeTab === 'deliveries' &&
            (filteredDeliveries.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="car-outline" size={34} color={COLORS.textMuted} />
                <Text style={styles.emptyTitle}>No delivery challans</Text>
                <Text style={styles.emptySub}>Approve a Sales Order and tap Deliver to issue a Delivery Challan.</Text>
              </View>
            ) : (
              filteredDeliveries.map((del, idx) => (
                <View key={del._id || idx} style={styles.stackCard}>
                  <View style={styles.stackTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{del.challanNumber}</Text>
                      <Text style={styles.rowSub}>
                        {del.salesOrder?.orderNumber ? `${del.salesOrder.orderNumber} • ` : ''}
                        {del.customer?.customerName || 'Customer'} • {formatDate(del.challanDate)}
                      </Text>
                    </View>
                    <View style={styles.paidBadge}>
                      <Text style={styles.paidText}>{(del.items || []).length} SKU</Text>
                    </View>
                  </View>
                </View>
              ))
            ))}

          {/* TAB 4: SALES RETURNS */}
          {activeTab === 'returns' &&
            (filteredReturns.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="return-down-back-outline" size={34} color={COLORS.textMuted} />
                <Text style={styles.emptyTitle}>No sales returns</Text>
                <Text style={styles.emptySub}>Tap + Return to record returned stock into warehouse.</Text>
              </View>
            ) : (
              filteredReturns.map((ret, idx) => (
                <View key={ret._id || idx} style={styles.stackCard}>
                  <View style={styles.stackTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{ret.returnNumber || `SR-${idx + 1}`}</Text>
                      <Text style={styles.rowSub}>
                        {ret.customer?.customerName || 'Customer'} • {ret.reason || 'Customer return'}
                      </Text>
                    </View>
                    <Text style={styles.amountStrong}>{formatCurrency(ret.grandTotal)}</Text>
                  </View>
                  <View style={styles.stackActions}>
                    <View style={styles.statusChip}>
                      <Text style={styles.statusChipText}>{String(ret.status || 'posted').toUpperCase()}</Text>
                    </View>
                    {ret.status === 'draft' && (
                      <TouchableOpacity style={styles.collectBtn} onPress={() => handleResolveDraftReturn(ret)}>
                        <Text style={styles.collectText}>Resolve</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              ))
            ))}

          {/* TAB 5: CUSTOMER RECEIPTS & OUTSTANDING */}
          {activeTab === 'receipts' && (
            <>
              <Text style={styles.sectionSubTitle}>Customer Outstanding</Text>
              {outstanding.filter((o) => Number(o.outstanding || 0) > 0).length === 0 ? (
                <View style={[styles.emptyCard, { marginBottom: 12 }]}>
                  <Text style={styles.emptySub}>All customer balances are settled.</Text>
                </View>
              ) : (
                outstanding
                  .filter((o) => Number(o.outstanding || 0) > 0)
                  .map((row) => (
                    <View key={row._id} style={styles.rowCard}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>{row.customerName}</Text>
                        <Text style={styles.rowSub}>
                          {row.mobile} • {row.unpaidCount} unpaid invoice(s)
                        </Text>
                      </View>
                      <TouchableOpacity style={styles.collectBtn} onPress={() => openBlankReceipt(row)}>
                        <Text style={styles.collectText}>Collect {formatCurrency(row.outstanding)}</Text>
                      </TouchableOpacity>
                    </View>
                  ))
              )}

              <Text style={[styles.sectionSubTitle, { marginTop: 10 }]}>Posted Customer Receipts</Text>
              {receipts.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptySub}>No customer receipts posted yet.</Text>
                </View>
              ) : (
                receipts.map((rec, idx) => (
                  <View key={rec._id || idx} style={styles.rowCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{rec.receiptNumber}</Text>
                      <Text style={styles.rowSub}>
                        {rec.customer?.customerName || 'Customer'} • {String(rec.paymentMethod || 'cash').toUpperCase()} •{' '}
                        {formatDate(rec.receiptDate)}
                      </Text>
                    </View>
                    <Text style={[styles.amountStrong, { color: COLORS.brand }]}>{formatCurrency(rec.amount)}</Text>
                  </View>
                ))
              )}
            </>
          )}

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
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.brand,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  newBtnText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: COLORS.textMuted },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, gap: 10 },
  heroCard: { backgroundColor: COLORS.brandDark, borderRadius: 20, padding: 18 },
  heroEyebrow: { fontSize: 10, fontWeight: '800', color: '#A7F3D0', letterSpacing: 0.8 },
  heroAmount: { fontSize: 28, fontWeight: '900', color: '#FFFFFF', marginTop: 4, marginBottom: 14 },
  heroGrid: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
  },
  heroStat: { flex: 1, alignItems: 'center' },
  heroDivider: { width: 1, height: 24, backgroundColor: 'rgba(255,255,255,0.16)' },
  heroStatVal: { fontSize: 15, fontWeight: '900', color: '#FFFFFF' },
  heroStatLbl: { fontSize: 10.5, color: '#A7F3D0', marginTop: 2 },
  tabsRow: { gap: 8, paddingVertical: 2 },
  tabPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tabPillActive: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  tabPillText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  tabPillTextActive: { color: '#FFFFFF' },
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
  sectionSubTitle: { fontSize: 13.5, fontWeight: '800', color: COLORS.text, marginTop: 4 },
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
    padding: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  stackCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  stackTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  stackActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  statusChip: { backgroundColor: COLORS.blueSoft, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  statusChipText: { fontSize: 10.5, fontWeight: '800', color: COLORS.blue },
  amountStrong: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  rowTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  rowSub: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
  actionPair: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  remindBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.amberSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  collectBtn: { backgroundColor: COLORS.brandSoft, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 10 },
  collectText: { fontSize: 11.5, fontWeight: '800', color: COLORS.brandDark },
  cancelMiniBtn: { backgroundColor: COLORS.redSoft, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10 },
  cancelMiniText: { fontSize: 11.5, fontWeight: '800', color: COLORS.red },
  paidBadge: { backgroundColor: COLORS.brandSoft, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  paidText: { fontSize: 10.5, fontWeight: '800', color: COLORS.brand },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 28,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  modalSub: { fontSize: 14, fontWeight: '700', color: COLORS.brand, marginBottom: 10 },
  inputLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, marginBottom: 5, marginTop: 8 },
  input: {
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.text,
  },
  pickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
  },
  pickerBtnText: { fontSize: 13.5, fontWeight: '600', color: COLORS.text },
  dropdownBox: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    marginTop: 4,
    maxHeight: 140,
  },
  dropdownItem: { paddingHorizontal: 12, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  dropdownText: { fontSize: 12.5, color: COLORS.text },
  modeChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
  },
  modeChipActive: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  modeChipText: { fontSize: 11.5, fontWeight: '700', color: COLORS.textSecondary },
  modeChipTextActive: { color: '#FFFFFF' },
  addSkuBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: COLORS.brandSoft,
    marginBottom: 8,
  },
  addSkuText: { fontSize: 12.5, fontWeight: '700', color: COLORS.brand },
  lineItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 6,
  },
  qtyMiniInput: {
    width: 60,
    height: 36,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    textAlign: 'center',
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.text,
  },
  errText: { fontSize: 11.5, color: COLORS.red, marginTop: 3 },
  submitBtn: {
    backgroundColor: COLORS.brand,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 16,
  },
  submitBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
