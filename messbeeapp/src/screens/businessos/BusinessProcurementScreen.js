import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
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
  commerceService,
  purchaseWorkflowService,
  supplierService,
  warehouseService,
} from '../../services/api';
import { validateForm } from '../../utils/validation';

const COLORS = {
  bg: '#F4F7F5',
  surface: '#FFFFFF',
  surfaceMuted: '#F8FAF8',
  border: '#E2EAE5',
  brandDark: '#0F3D2E',
  brand: '#135D3E',
  brandSoft: '#E6F4ED',
  text: '#0F172A',
  secondary: '#475569',
  muted: '#64748B',
  amber: '#B45309',
  amberSoft: '#FEF3C7',
  blue: '#1D4ED8',
  blueSoft: '#DBEAFE',
  red: '#DC2626',
  redSoft: '#FEE2E2',
};

const TABS = [
  { key: 'orders', label: 'Orders (PO)', icon: 'clipboard-outline' },
  { key: 'grn', label: 'Goods Receipts', icon: 'cube-outline' },
  { key: 'payments', label: 'Payments', icon: 'card-outline' },
  { key: 'outstanding', label: 'Payables', icon: 'wallet-outline' },
  { key: 'returns', label: 'Returns', icon: 'return-up-back-outline' },
];

const PO_STATUS_FILTERS = [
  { key: '', label: 'All' },
  { key: 'draft', label: 'Draft' },
  { key: 'approved', label: 'Approved' },
  { key: 'partially_received', label: 'Partial' },
  { key: 'received', label: 'Received' },
  { key: 'cancelled', label: 'Cancelled' },
];

const PAYMENT_METHODS = ['bank', 'upi', 'cash', 'cheque', 'card', 'other'];

const todayIso = () => new Date().toISOString().slice(0, 10);

const isValidIsoDate = (s) => {
  if (!s || !String(s).trim()) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s).trim())) return false;
  const d = new Date(`${String(s).trim()}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime());
};

const formatINR = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0.00';
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const formatDate = (dateStr) => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const statusBadgeMeta = (status) => {
  const s = String(status || '').toLowerCase();
  if (s === 'received' || s === 'posted') return { bg: COLORS.brandSoft, color: COLORS.brand, label: s.replace(/_/g, ' ') };
  if (s === 'approved') return { bg: COLORS.blueSoft, color: COLORS.blue, label: 'approved' };
  if (s === 'partially_received') return { bg: COLORS.amberSoft, color: COLORS.amber, label: 'partial grn' };
  if (s === 'cancelled') return { bg: COLORS.redSoft, color: COLORS.red, label: 'cancelled' };
  return { bg: COLORS.surfaceMuted, color: COLORS.secondary, label: s || 'draft' };
};

const emptyOrderLine = () => ({ product: '', quantity: '1', purchasePrice: '0', discount: '0', gst: '0' });

function DropdownSelector({ label, valueText, placeholder, isOpen, onToggle, items, selectedId, onSelect, renderSub, error }) {
  return (
    <View style={styles.fieldBlock}>
      <Text style={styles.label}>{label}</Text>
      <TouchableOpacity style={styles.selectBox} onPress={onToggle}>
        <Text style={[styles.selectVal, !valueText && { color: COLORS.muted }]} numberOfLines={1}>
          {valueText || placeholder}
        </Text>
        <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={17} color={COLORS.muted} />
      </TouchableOpacity>
      {isOpen && (
        <View style={styles.dropdownList}>
          {items.length === 0 ? (
            <Text style={styles.emptyDropdownTxt}>No records available</Text>
          ) : (
            items.map((item) => {
              const id = item._id || item.id;
              const active = selectedId === id;
              return (
                <TouchableOpacity
                  key={id}
                  style={[styles.dropdownRow, active && styles.dropdownRowActive]}
                  onPress={() => onSelect(item)}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.dropdownText} numberOfLines={1}>
                      {item.companyName || item.name || item.title}
                    </Text>
                    {!!renderSub && <Text style={styles.dropdownSub}>{renderSub(item)}</Text>}
                  </View>
                  {active && <Ionicons name="checkmark-circle" size={17} color={COLORS.brand} />}
                </TouchableOpacity>
              );
            })
          )}
        </View>
      )}
      {!!error && <Text style={styles.errText}>{error}</Text>}
    </View>
  );
}

export default function BusinessProcurementScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [apiError, setApiError] = useState('');
  const [activeTab, setActiveTab] = useState('orders'); // 'orders' | 'grn' | 'payments' | 'outstanding' | 'returns'
  const [viewMode, setViewMode] = useState('main'); // 'main' | 'orderForm' | 'grnForm' | 'paymentForm' | 'returnForm'

  // Live backend state
  const [orders, setOrders] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [supplierPayments, setSupplierPayments] = useState([]);
  const [outstanding, setOutstanding] = useState([]);
  const [purchaseReturns, setPurchaseReturns] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);

  // Filters & search
  const [searchQuery, setSearchQuery] = useState('');
  const [poStatusFilter, setPoStatusFilter] = useState('');
  const [actingOrderId, setActingOrderId] = useState('');

  // Form 1: New Purchase Order
  const [poSupplierId, setPoSupplierId] = useState('');
  const [poWarehouseId, setPoWarehouseId] = useState('');
  const [poExpectedDate, setPoExpectedDate] = useState('');
  const [poFreight, setPoFreight] = useState('0');
  const [poStatus, setPoStatus] = useState('draft');
  const [poNotes, setPoNotes] = useState('');
  const [poItems, setPoItems] = useState([emptyOrderLine()]);
  const [poSupOpen, setPoSupOpen] = useState(false);
  const [poWhOpen, setPoWhOpen] = useState(false);
  const [poLinePickerIdx, setPoLinePickerIdx] = useState(-1);
  const [poErrors, setPoErrors] = useState({});
  const [savingPo, setSavingPo] = useState(false);

  // Form 2: Receive Goods (GRN) from approved/partial PO
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [grnDate, setGrnDate] = useState(todayIso);
  const [grnNotes, setGrnNotes] = useState('');
  const [grnItems, setGrnItems] = useState([]);
  const [grnErrors, setGrnErrors] = useState({});
  const [savingGrn, setSavingGrn] = useState(false);

  // Form 3: Record Supplier Payment
  const [paySupplierId, setPaySupplierId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(todayIso);
  const [payMethod, setPayMethod] = useState('bank');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [paySupOpen, setPaySupOpen] = useState(false);
  const [payErrors, setPayErrors] = useState({});
  const [savingPay, setSavingPay] = useState(false);

  // Form 4: Create Purchase Return
  const [retSupplierId, setRetSupplierId] = useState('');
  const [retWarehouseId, setRetWarehouseId] = useState('');
  const [retReason, setRetReason] = useState('');
  const [retItems, setRetItems] = useState([emptyOrderLine()]);
  const [retSupOpen, setRetSupOpen] = useState(false);
  const [retWhOpen, setRetWhOpen] = useState(false);
  const [retLinePickerIdx, setRetLinePickerIdx] = useState(-1);
  const [retErrors, setRetErrors] = useState({});
  const [savingRet, setSavingRet] = useState(false);

  const loadAll = useCallback(async () => {
    setApiError('');
    try {
      const [ordRes, grnRes, supList, whList, prodList, outRes, payRes, retRes] = await Promise.all([
        purchaseWorkflowService.getPurchaseOrders(),
        purchaseWorkflowService.getGoodsReceipts(),
        supplierService.getSuppliers(''),
        warehouseService.getWarehouses(),
        commerceService.getProducts(),
        purchaseWorkflowService.getSupplierOutstanding(),
        purchaseWorkflowService.getSupplierPayments(),
        purchaseWorkflowService.getPurchaseReturns(),
      ]);
      setOrders(Array.isArray(ordRes) ? ordRes : []);
      setReceipts(Array.isArray(grnRes) ? grnRes : []);
      setSuppliers(Array.isArray(supList) ? supList : []);
      setWarehouses(Array.isArray(whList) ? whList : []);
      setProducts(Array.isArray(prodList) ? prodList : []);
      setOutstanding(Array.isArray(outRes) ? outRes : []);
      setSupplierPayments(Array.isArray(payRes) ? payRes : []);
      setPurchaseReturns(Array.isArray(retRes) ? retRes : []);
    } catch (err) {
      setApiError(err?.response?.data?.message || err.message || 'Failed to load procurement data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadAll();
  }, [loadAll]);

  const metrics = useMemo(() => {
    const pendingReceiving = orders.filter((o) =>
      ['approved', 'partially_received'].includes(o.status)
    ).length;
    const totalPayables = outstanding.reduce((sum, s) => sum + Number(s.outstanding || 0), 0);
    const totalPaid = supplierPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    return { pendingReceiving, totalPayables, totalPaid };
  }, [orders, outstanding, supplierPayments]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (poStatusFilter && o.status !== poStatusFilter) return false;
      if (!q) return true;
      return (
        String(o.orderNumber || '').toLowerCase().includes(q) ||
        String(o.supplier?.companyName || '').toLowerCase().includes(q) ||
        String(o.warehouse?.name || '').toLowerCase().includes(q)
      );
    });
  }, [orders, poStatusFilter, searchQuery]);

  const filteredReceipts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return receipts;
    return receipts.filter(
      (r) =>
        String(r.receiptNumber || '').toLowerCase().includes(q) ||
        String(r.purchaseOrder?.orderNumber || '').toLowerCase().includes(q) ||
        String(r.supplier?.companyName || '').toLowerCase().includes(q)
    );
  }, [receipts, searchQuery]);

  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return supplierPayments;
    return supplierPayments.filter(
      (p) =>
        String(p.paymentNumber || '').toLowerCase().includes(q) ||
        String(p.supplier?.companyName || '').toLowerCase().includes(q) ||
        String(p.referenceNumber || '').toLowerCase().includes(q)
    );
  }, [searchQuery, supplierPayments]);

  const filteredOutstanding = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = outstanding.filter((s) => Number(s.outstanding || 0) > 0 || !q);
    if (!q) return list;
    return list.filter(
      (s) =>
        String(s.companyName || '').toLowerCase().includes(q) ||
        String(s.contactPerson || '').toLowerCase().includes(q) ||
        String(s.mobile || '').toLowerCase().includes(q)
    );
  }, [outstanding, searchQuery]);

  const filteredReturns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return purchaseReturns;
    return purchaseReturns.filter(
      (r) =>
        String(r.returnNumber || '').toLowerCase().includes(q) ||
        String(r.supplier?.companyName || '').toLowerCase().includes(q) ||
        String(r.reason || '').toLowerCase().includes(q)
    );
  }, [purchaseReturns, searchQuery]);

  const activeWarehouses = useMemo(
    () => warehouses.filter((w) => w.status !== 'inactive'),
    [warehouses]
  );

  // ================= PO ORDER FORM HANDLERS =================
  const openOrderForm = () => {
    setPoSupplierId(suppliers[0]?._id || '');
    setPoWarehouseId(activeWarehouses[0]?._id || '');
    setPoExpectedDate('');
    setPoFreight('0');
    setPoStatus('draft');
    setPoNotes('');
    setPoItems([emptyOrderLine()]);
    setPoSupOpen(false);
    setPoWhOpen(false);
    setPoLinePickerIdx(-1);
    setPoErrors({});
    setViewMode('orderForm');
  };

  const selectPoProduct = (index, prod) => {
    const pid = prod._id || prod.id;
    setPoItems((prev) =>
      prev.map((it, idx) =>
        idx === index
          ? {
              ...it,
              product: pid,
              purchasePrice: String(prod.purchasePrice ?? 0),
              gst: String(prod.gstPercentage ?? 0),
            }
          : it
      )
    );
    setPoLinePickerIdx(-1);
  };

  const updatePoItem = (index, field, val) => {
    setPoItems((prev) => prev.map((it, idx) => (idx === index ? { ...it, [field]: val } : it)));
  };

  const poSummary = useMemo(() => {
    let linesTotal = 0;
    poItems.forEach((it) => {
      const qty = Math.max(0, Number(it.quantity || 0));
      const rate = Math.max(0, Number(it.purchasePrice || 0));
      const disc = Math.max(0, Number(it.discount || 0));
      const gst = Math.max(0, Number(it.gst || 0));
      const net = Math.max(0, rate * qty - disc);
      linesTotal += net + (net * gst) / 100;
    });
    const freight = Math.max(0, Number(poFreight || 0));
    return { linesTotal, freight, grandTotal: linesTotal + freight };
  }, [poFreight, poItems]);

  const handleSavePurchaseOrder = async () => {
    const nextErrors = {};
    if (!poSupplierId) nextErrors.supplier = 'Select a supplier.';
    if (!poWarehouseId) nextErrors.warehouse = 'Select receiving warehouse.';
    if (poExpectedDate.trim() && !isValidIsoDate(poExpectedDate)) {
      nextErrors.expectedDate = 'Use YYYY-MM-DD date format.';
    }
    const freightNum = Number(poFreight || 0);
    if (Number.isNaN(freightNum) || freightNum < 0) {
      nextErrors.freight = 'Freight must be a non-negative number.';
    }

    for (let i = 0; i < poItems.length; i += 1) {
      const it = poItems[i];
      const qty = Number(it.quantity);
      const price = Number(it.purchasePrice);
      const disc = Number(it.discount || 0);
      const gst = Number(it.gst || 0);
      if (!it.product) {
        nextErrors.items = `Item ${i + 1}: Choose a product.`;
        break;
      }
      if (!Number.isInteger(qty) || qty < 1) {
        nextErrors.items = `Item ${i + 1}: Quantity must be a whole number >= 1.`;
        break;
      }
      if (!Number.isFinite(price) || price < 0 || disc < 0 || gst < 0 || gst > 100) {
        nextErrors.items = `Item ${i + 1}: Check price, discount, and GST %.`;
        break;
      }
    }

    setPoErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSavingPo(true);
    try {
      await purchaseWorkflowService.createPurchaseOrder({
        supplier: poSupplierId,
        warehouse: poWarehouseId,
        orderDate: todayIso(),
        expectedDate: poExpectedDate.trim() || undefined,
        freight: freightNum,
        status: poStatus,
        notes: poNotes.trim(),
        items: poItems.map((it) => ({
          product: it.product,
          quantity: Math.round(Number(it.quantity)),
          purchasePrice: Number(it.purchasePrice || 0),
          discount: Number(it.discount || 0),
          gst: Number(it.gst || 0),
        })),
      });
      Alert.alert('Purchase Order Created', 'Purchase order saved successfully.');
      setViewMode('main');
      setActiveTab('orders');
      loadAll();
    } catch (err) {
      Alert.alert('Failed', err?.response?.data?.message || err.message || 'Could not create PO.');
    } finally {
      setSavingPo(false);
    }
  };

  // ================= APPROVE / CANCEL PO =================
  const handlePoAction = (mode, order) => {
    const label = mode === 'approve' ? 'Approve' : 'Cancel';
    Alert.alert(
      `${label} ${order.orderNumber}?`,
      mode === 'approve'
        ? `Approve ${order.orderNumber} so warehouse team can receive GRN?`
        : `Are you sure you want to cancel ${order.orderNumber}?`,
      [
        { text: 'Back', style: 'cancel' },
        {
          text: label,
          style: mode === 'cancel' ? 'destructive' : 'default',
          onPress: async () => {
            setActingOrderId(order._id);
            try {
              if (mode === 'approve') {
                await purchaseWorkflowService.approvePurchaseOrder(order._id);
                Alert.alert('Approved', `${order.orderNumber} is ready to receive goods.`);
              } else {
                await purchaseWorkflowService.cancelPurchaseOrder(order._id);
                Alert.alert('Cancelled', `${order.orderNumber} cancelled.`);
              }
              loadAll();
            } catch (err) {
              Alert.alert('Action Failed', err?.response?.data?.message || err.message);
            } finally {
              setActingOrderId('');
            }
          },
        },
      ]
    );
  };

  // ================= GRN RECEIVE FORM HANDLERS =================
  const openGrnForm = (order) => {
    const pendingLines = (order.items || [])
      .map((item) => {
        const prodId = item.product?._id || item.product;
        const remaining = Math.max(Number(item.quantity || 0) - Number(item.receivedQuantity || 0), 0);
        return {
          product: prodId,
          productName: item.product?.name || 'SKU',
          sku: item.product?.sku || '',
          remaining,
          receivedQuantity: String(remaining),
          batchNumber: '',
          expiryDate: '',
        };
      })
      .filter((x) => x.remaining > 0);

    if (pendingLines.length === 0) {
      Alert.alert('Already Received', 'All ordered quantities on this PO have been received.');
      return;
    }

    setSelectedOrder(order);
    setGrnItems(pendingLines);
    setGrnDate(todayIso());
    setGrnNotes('');
    setGrnErrors({});
    setViewMode('grnForm');
  };

  const updateGrnLine = (index, field, val) => {
    setGrnItems((prev) => prev.map((it, idx) => (idx === index ? { ...it, [field]: val } : it)));
  };

  const handleSaveGrn = async () => {
    if (!selectedOrder) return;
    const nextErrors = {};
    if (!isValidIsoDate(grnDate) || !grnDate.trim()) {
      nextErrors.receiptDate = 'Enter receipt date as YYYY-MM-DD.';
    }
    const itemsToPost = grnItems.filter((it) => Number(it.receivedQuantity || 0) > 0);
    if (itemsToPost.length === 0) {
      nextErrors.items = 'Enter positive received quantity for at least one item.';
    } else {
      for (const it of itemsToPost) {
        const qty = Number(it.receivedQuantity);
        if (!Number.isInteger(qty) || qty <= 0 || qty > it.remaining) {
          nextErrors.items = `${it.productName}: Qty must be integer between 1 and ${it.remaining}.`;
          break;
        }
        if (it.expiryDate.trim() && !isValidIsoDate(it.expiryDate)) {
          nextErrors.items = `${it.productName}: Expiry date must be YYYY-MM-DD.`;
          break;
        }
      }
    }

    setGrnErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSavingGrn(true);
    try {
      await purchaseWorkflowService.createGoodsReceipt({
        purchaseOrder: selectedOrder._id,
        receiptDate: grnDate.trim(),
        notes: grnNotes.trim(),
        items: itemsToPost.map((it) => ({
          product: it.product,
          receivedQuantity: Math.round(Number(it.receivedQuantity)),
          batchNumber: it.batchNumber.trim() || undefined,
          expiryDate: it.expiryDate.trim() || undefined,
        })),
      });
      Alert.alert('GRN Posted', `Stock received against ${selectedOrder.orderNumber}.`);
      setViewMode('main');
      setActiveTab('grn');
      loadAll();
    } catch (err) {
      Alert.alert('GRN Failed', err?.response?.data?.message || err.message || 'Could not post GRN.');
    } finally {
      setSavingGrn(false);
    }
  };

  // ================= SUPPLIER PAYMENT HANDLERS =================
  const openPaymentForm = (preSupplierId = '', preAmount = '') => {
    setPaySupplierId(preSupplierId || suppliers[0]?._id || '');
    setPayAmount(preAmount ? String(preAmount) : '');
    setPayDate(todayIso());
    setPayMethod('bank');
    setPayRef('');
    setPayNotes('');
    setPaySupOpen(false);
    setPayErrors({});
    setViewMode('paymentForm');
  };

  const handleSavePayment = async () => {
    const { isValid, errors } = validateForm({
      payAmount: { value: payAmount, required: true, number: true, min: 1, label: 'Payment Amount' },
      payDate: {
        value: payDate,
        required: true,
        custom: (v) => (isValidIsoDate(v) ? null : 'Use YYYY-MM-DD date format.'),
        label: 'Payment Date',
      },
    });
    const nextErrors = { ...errors };
    if (!paySupplierId) nextErrors.supplier = 'Select supplier.';
    setPayErrors(nextErrors);
    if (!isValid || Object.keys(nextErrors).length > 0) return;

    setSavingPay(true);
    try {
      await purchaseWorkflowService.createSupplierPayment({
        supplier: paySupplierId,
        amount: Number(payAmount),
        paymentDate: payDate.trim(),
        paymentMethod: payMethod,
        referenceNumber: payRef.trim(),
        notes: payNotes.trim(),
      });
      Alert.alert('Payment Posted', `${formatINR(payAmount)} recorded against supplier bills.`);
      setViewMode('main');
      setActiveTab('payments');
      loadAll();
    } catch (err) {
      Alert.alert('Payment Failed', err?.response?.data?.message || err.message || 'Could not post payment.');
    } finally {
      setSavingPay(false);
    }
  };

  // ================= PURCHASE RETURN HANDLERS =================
  const openReturnForm = () => {
    setRetSupplierId(suppliers[0]?._id || '');
    setRetWarehouseId(activeWarehouses[0]?._id || '');
    setRetReason('');
    setRetItems([emptyOrderLine()]);
    setRetSupOpen(false);
    setRetWhOpen(false);
    setRetLinePickerIdx(-1);
    setRetErrors({});
    setViewMode('returnForm');
  };

  const selectRetProduct = (index, prod) => {
    const pid = prod._id || prod.id;
    setRetItems((prev) =>
      prev.map((it, idx) =>
        idx === index
          ? {
              ...it,
              product: pid,
              purchasePrice: String(prod.purchasePrice ?? 0),
              gst: String(prod.gstPercentage ?? 0),
            }
          : it
      )
    );
    setRetLinePickerIdx(-1);
  };

  const updateRetItem = (index, field, val) => {
    setRetItems((prev) => prev.map((it, idx) => (idx === index ? { ...it, [field]: val } : it)));
  };

  const retTotal = useMemo(() => {
    return retItems.reduce((sum, it) => {
      const qty = Math.max(0, Number(it.quantity || 0));
      const price = Math.max(0, Number(it.purchasePrice || 0));
      const gst = Math.max(0, Number(it.gst || 0));
      const net = price * qty;
      return sum + net + (net * gst) / 100;
    }, 0);
  }, [retItems]);

  const handleSaveReturn = async () => {
    const nextErrors = {};
    if (!retSupplierId) nextErrors.supplier = 'Select supplier.';
    if (!retWarehouseId) nextErrors.warehouse = 'Select warehouse.';
    for (let i = 0; i < retItems.length; i += 1) {
      const it = retItems[i];
      const qty = Number(it.quantity);
      const price = Number(it.purchasePrice);
      const gst = Number(it.gst || 0);
      if (!it.product) {
        nextErrors.items = `Item ${i + 1}: Choose a product.`;
        break;
      }
      if (!Number.isInteger(qty) || qty < 1) {
        nextErrors.items = `Item ${i + 1}: Quantity must be whole number >= 1.`;
        break;
      }
      if (!Number.isFinite(price) || price < 0 || gst < 0 || gst > 100) {
        nextErrors.items = `Item ${i + 1}: Check purchase price & GST %.`;
        break;
      }
    }
    setRetErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSavingRet(true);
    try {
      await purchaseWorkflowService.createPurchaseReturn({
        supplier: retSupplierId,
        warehouse: retWarehouseId,
        returnDate: todayIso(),
        reason: retReason.trim(),
        items: retItems.map((it) => ({
          product: it.product,
          quantity: Math.round(Number(it.quantity)),
          purchasePrice: Number(it.purchasePrice || 0),
          gst: Number(it.gst || 0),
        })),
      });
      Alert.alert('Return Posted', 'Purchase return recorded and warehouse stock updated.');
      setViewMode('main');
      setActiveTab('returns');
      loadAll();
    } catch (err) {
      Alert.alert('Return Failed', err?.response?.data?.message || err.message || 'Could not post return.');
    } finally {
      setSavingRet(false);
    }
  };

  const handleSharePo = async (order) => {
    const itemsText = (order.items || [])
      .map((it, i) => `${i + 1}. ${it.product?.name || 'SKU'} × ${it.quantity} = ${formatINR(it.total)}`)
      .join('\n');
    const msg = [
      `*PURCHASE ORDER: ${order.orderNumber}*`,
      `Date: ${formatDate(order.orderDate)}`,
      `Supplier: ${order.supplier?.companyName || 'Supplier'}`,
      `Warehouse: ${order.warehouse?.name || 'Warehouse'}`,
      itemsText ? `\n*Items:*\n${itemsText}` : '',
      `\n*Grand Total: ${formatINR(order.grandTotal)}*`,
      `Status: ${String(order.status || '').toUpperCase()}`,
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await Share.share({ message: msg });
    } catch (_) {}
  };

  const selectedPoSupplier = suppliers.find((s) => s._id === poSupplierId);
  const selectedPoWarehouse = warehouses.find((w) => w._id === poWarehouseId);
  const selectedPaySupplier = suppliers.find((s) => s._id === paySupplierId);
  const selectedPayOut = outstanding.find((s) => s._id === paySupplierId);
  const selectedRetSupplier = suppliers.find((s) => s._id === retSupplierId);
  const selectedRetWarehouse = warehouses.find((w) => w._id === retWarehouseId);

  // ================= SUB-VIEW 1: NEW PURCHASE ORDER FORM =================
  if (viewMode === 'orderForm') {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => setViewMode('main')}>
            <Ionicons name="arrow-back" size={20} color={COLORS.text} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>PROCUREMENT WORKFLOW</Text>
            <Text style={styles.headerTitle}>New Purchase Order</Text>
          </View>
        </View>

        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>1. Vendor &amp; Receiving Warehouse</Text>
              <DropdownSelector
                label="Supplier *"
                valueText={selectedPoSupplier?.companyName}
                placeholder="Select supplier"
                isOpen={poSupOpen}
                onToggle={() => setPoSupOpen((v) => !v)}
                items={suppliers}
                selectedId={poSupplierId}
                onSelect={(s) => {
                  setPoSupplierId(s._id);
                  setPoSupOpen(false);
                }}
                renderSub={(s) => `${s.contactPerson || 'Contact'} • ${s.mobile || '—'}`}
                error={poErrors.supplier}
              />

              <DropdownSelector
                label="Receiving Warehouse *"
                valueText={selectedPoWarehouse?.name}
                placeholder="Select warehouse"
                isOpen={poWhOpen}
                onToggle={() => setPoWhOpen((v) => !v)}
                items={activeWarehouses}
                selectedId={poWarehouseId}
                onSelect={(w) => {
                  setPoWarehouseId(w._id);
                  setPoWhOpen(false);
                }}
                renderSub={(w) => w.code || w.city || 'Active branch'}
                error={poErrors.warehouse}
              />

              <View style={styles.twoCol}>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>Expected Date (YYYY-MM-DD)</Text>
                  <TextInput
                    style={styles.input}
                    value={poExpectedDate}
                    onChangeText={setPoExpectedDate}
                    placeholder={todayIso()}
                    placeholderTextColor={COLORS.muted}
                  />
                  {!!poErrors.expectedDate && <Text style={styles.errText}>{poErrors.expectedDate}</Text>}
                </View>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>Freight / Shipping (₹)</Text>
                  <TextInput
                    style={styles.input}
                    value={poFreight}
                    onChangeText={setPoFreight}
                    keyboardType="decimal-pad"
                    placeholder="0.00"
                    placeholderTextColor={COLORS.muted}
                  />
                  {!!poErrors.freight && <Text style={styles.errText}>{poErrors.freight}</Text>}
                </View>
              </View>

              <Text style={styles.label}>Initial PO Status</Text>
              <View style={styles.segmentedRow}>
                {[
                  { key: 'draft', label: 'Save as Draft' },
                  { key: 'approved', label: 'Approve Immediately' },
                ].map((opt) => {
                  const active = poStatus === opt.key;
                  return (
                    <TouchableOpacity
                      key={opt.key}
                      style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                      onPress={() => setPoStatus(opt.key)}
                    >
                      <Text style={[styles.segmentTxt, active && styles.segmentTxtActive]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={styles.card}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>2. Order Items ({poItems.length})</Text>
                <TouchableOpacity
                  style={styles.addLineBtn}
                  onPress={() => setPoItems((prev) => [...prev, emptyOrderLine()])}
                >
                  <Ionicons name="add" size={15} color="#FFFFFF" />
                  <Text style={styles.addLineBtnTxt}>Add Item</Text>
                </TouchableOpacity>
              </View>

              {!!poErrors.items && <Text style={styles.errText}>{poErrors.items}</Text>}

              {poItems.map((it, idx) => {
                const chosenProd = products.find((p) => (p._id || p.id) === it.product);
                const pickerOpen = poLinePickerIdx === idx;
                const lineNet = Math.max(0, Number(it.purchasePrice || 0) * Number(it.quantity || 0) - Number(it.discount || 0));
                const lineTotal = lineNet + (lineNet * Number(it.gst || 0)) / 100;
                return (
                  <View key={idx} style={styles.lineCard}>
                    <View style={styles.lineTopRow}>
                      <Text style={styles.lineIdxTitle}>Line {idx + 1}</Text>
                      {poItems.length > 1 && (
                        <TouchableOpacity
                          style={styles.trashBtn}
                          onPress={() => setPoItems((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <Ionicons name="trash-outline" size={15} color={COLORS.red} />
                        </TouchableOpacity>
                      )}
                    </View>

                    <TouchableOpacity
                      style={styles.selectBox}
                      onPress={() => setPoLinePickerIdx(pickerOpen ? -1 : idx)}
                    >
                      <Text style={styles.selectVal} numberOfLines={1}>
                        {chosenProd ? `${chosenProd.name} (${chosenProd.sku || 'SKU'})` : 'Select product *'}
                      </Text>
                      <Ionicons name={pickerOpen ? 'chevron-up' : 'chevron-down'} size={16} color={COLORS.muted} />
                    </TouchableOpacity>

                    {pickerOpen && (
                      <View style={styles.dropdownList}>
                        {products.slice(0, 30).map((p) => {
                          const pid = p._id || p.id;
                          return (
                            <TouchableOpacity
                              key={pid}
                              style={[styles.dropdownRow, it.product === pid && styles.dropdownRowActive]}
                              onPress={() => selectPoProduct(idx, p)}
                            >
                              <View style={{ flex: 1 }}>
                                <Text style={styles.dropdownText} numberOfLines={1}>{p.name}</Text>
                                <Text style={styles.dropdownSub}>
                                  SKU: {p.sku || '—'} • Cost: {formatINR(p.purchasePrice ?? 0)}
                                </Text>
                              </View>
                              {it.product === pid && <Ionicons name="checkmark" size={16} color={COLORS.brand} />}
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    )}

                    <View style={styles.fourCol}>
                      <View style={styles.colQuarter}>
                        <Text style={styles.miniLbl}>Qty *</Text>
                        <TextInput
                          style={styles.miniInput}
                          value={it.quantity}
                          onChangeText={(v) => updatePoItem(idx, 'quantity', v)}
                          keyboardType="number-pad"
                        />
                      </View>
                      <View style={styles.colQuarter}>
                        <Text style={styles.miniLbl}>Rate (₹)</Text>
                        <TextInput
                          style={styles.miniInput}
                          value={it.purchasePrice}
                          onChangeText={(v) => updatePoItem(idx, 'purchasePrice', v)}
                          keyboardType="decimal-pad"
                        />
                      </View>
                      <View style={styles.colQuarter}>
                        <Text style={styles.miniLbl}>Disc (₹)</Text>
                        <TextInput
                          style={styles.miniInput}
                          value={it.discount}
                          onChangeText={(v) => updatePoItem(idx, 'discount', v)}
                          keyboardType="decimal-pad"
                        />
                      </View>
                      <View style={styles.colQuarter}>
                        <Text style={styles.miniLbl}>GST %</Text>
                        <TextInput
                          style={styles.miniInput}
                          value={it.gst}
                          onChangeText={(v) => updatePoItem(idx, 'gst', v)}
                          keyboardType="decimal-pad"
                        />
                      </View>
                    </View>
                    <Text style={styles.lineSubtotal}>Line Total: {formatINR(lineTotal)}</Text>
                  </View>
                );
              })}

              <View style={styles.summaryBox}>
                <View style={styles.sumRow}>
                  <Text style={styles.sumLbl}>Items Total</Text>
                  <Text style={styles.sumVal}>{formatINR(poSummary.linesTotal)}</Text>
                </View>
                <View style={styles.sumRow}>
                  <Text style={styles.sumLbl}>Freight</Text>
                  <Text style={styles.sumVal}>{formatINR(poSummary.freight)}</Text>
                </View>
                <View style={styles.sumRow}>
                  <Text style={styles.grandLbl}>PO Grand Total</Text>
                  <Text style={styles.grandVal}>{formatINR(poSummary.grandTotal)}</Text>
                </View>
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>3. Order Notes</Text>
              <TextInput
                style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
                value={poNotes}
                onChangeText={setPoNotes}
                multiline
                placeholder="Delivery terms, supplier quote ref, or warehouse notes"
                placeholderTextColor={COLORS.muted}
              />
            </View>

            <View style={{ height: 100 }} />
          </ScrollView>

          <View style={styles.stickyBar}>
            <TouchableOpacity style={styles.cancelBarBtn} onPress={() => setViewMode('main')}>
              <Text style={styles.cancelBarTxt}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveBarBtn, savingPo && { opacity: 0.7 }]}
              onPress={handleSavePurchaseOrder}
              disabled={savingPo}
            >
              {savingPo ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.saveBarTxt}>Create Purchase Order</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ================= SUB-VIEW 2: RECEIVE GOODS (GRN) FORM =================
  if (viewMode === 'grnForm') {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => setViewMode('main')}>
            <Ionicons name="arrow-back" size={20} color={COLORS.text} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>GOODS RECEIPT (GRN)</Text>
            <Text style={styles.headerTitle}>Receive {selectedOrder?.orderNumber}</Text>
          </View>
        </View>

        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Order &amp; Receipt Details</Text>
              <Text style={styles.metaLine}>
                Supplier: {selectedOrder?.supplier?.companyName || 'Supplier'} • Warehouse:{' '}
                {selectedOrder?.warehouse?.name || 'Warehouse'}
              </Text>
              <Text style={styles.label}>Receipt Date (YYYY-MM-DD) *</Text>
              <TextInput
                style={styles.input}
                value={grnDate}
                onChangeText={setGrnDate}
                placeholder={todayIso()}
                placeholderTextColor={COLORS.muted}
              />
              {!!grnErrors.receiptDate && <Text style={styles.errText}>{grnErrors.receiptDate}</Text>}
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Items to Receive ({grnItems.length})</Text>
              {!!grnErrors.items && <Text style={styles.errText}>{grnErrors.items}</Text>}
              {grnItems.map((it, idx) => (
                <View key={it.product || idx} style={styles.lineCard}>
                  <Text style={styles.rowTitle}>{it.productName}</Text>
                  <Text style={styles.rowSub}>
                    SKU: {it.sku || '—'} • Pending qty: {it.remaining}
                  </Text>
                  <View style={styles.twoCol}>
                    <View style={styles.colHalf}>
                      <Text style={styles.miniLbl}>Received Qty *</Text>
                      <TextInput
                        style={styles.miniInput}
                        value={it.receivedQuantity}
                        onChangeText={(v) => updateGrnLine(idx, 'receivedQuantity', v)}
                        keyboardType="number-pad"
                      />
                    </View>
                    <View style={styles.colHalf}>
                      <Text style={styles.miniLbl}>Batch # (Optional)</Text>
                      <TextInput
                        style={styles.miniInput}
                        value={it.batchNumber}
                        onChangeText={(v) => updateGrnLine(idx, 'batchNumber', v)}
                        placeholder="e.g. B-201"
                        placeholderTextColor={COLORS.muted}
                      />
                    </View>
                  </View>
                  <Text style={styles.miniLbl}>Expiry Date (Optional YYYY-MM-DD)</Text>
                  <TextInput
                    style={styles.miniInput}
                    value={it.expiryDate}
                    onChangeText={(v) => updateGrnLine(idx, 'expiryDate', v)}
                    placeholder="2027-06-30"
                    placeholderTextColor={COLORS.muted}
                  />
                </View>
              ))}
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>GRN Inspection Notes</Text>
              <TextInput
                style={[styles.input, { minHeight: 70, textAlignVertical: 'top' }]}
                value={grnNotes}
                onChangeText={setGrnNotes}
                multiline
                placeholder="Damaged boxes, seal intact, transporter challan..."
                placeholderTextColor={COLORS.muted}
              />
            </View>
            <View style={{ height: 100 }} />
          </ScrollView>

          <View style={styles.stickyBar}>
            <TouchableOpacity style={styles.cancelBarBtn} onPress={() => setViewMode('main')}>
              <Text style={styles.cancelBarTxt}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveBarBtn, savingGrn && { opacity: 0.7 }]}
              onPress={handleSaveGrn}
              disabled={savingGrn}
            >
              {savingGrn ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.saveBarTxt}>Post GRN &amp; Add Stock</Text>}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ================= SUB-VIEW 3: RECORD SUPPLIER PAYMENT =================
  if (viewMode === 'paymentForm') {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => setViewMode('main')}>
            <Ionicons name="arrow-back" size={20} color={COLORS.text} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>VENDOR SETTLEMENT</Text>
            <Text style={styles.headerTitle}>Record Supplier Payment</Text>
          </View>
        </View>

        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.card}>
              <DropdownSelector
                label="Supplier *"
                valueText={selectedPaySupplier?.companyName}
                placeholder="Select supplier"
                isOpen={paySupOpen}
                onToggle={() => setPaySupOpen((v) => !v)}
                items={suppliers}
                selectedId={paySupplierId}
                onSelect={(s) => {
                  setPaySupplierId(s._id);
                  setPaySupOpen(false);
                }}
                renderSub={(s) => s.mobile || s.contactPerson || 'Supplier'}
                error={payErrors.supplier}
              />

              {!!selectedPayOut && (
                <View style={styles.hintBanner}>
                  <Text style={styles.hintBannerTxt}>
                    Pending Payable: {formatINR(selectedPayOut.outstanding || 0)} across{' '}
                    {selectedPayOut.unpaidCount || 0} bill(s)
                  </Text>
                </View>
              )}

              <View style={styles.twoCol}>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>Amount (₹) *</Text>
                  <TextInput
                    style={styles.input}
                    value={payAmount}
                    onChangeText={setPayAmount}
                    keyboardType="decimal-pad"
                    placeholder="0.00"
                    placeholderTextColor={COLORS.muted}
                  />
                  {!!payErrors.payAmount && <Text style={styles.errText}>{payErrors.payAmount}</Text>}
                </View>
                <View style={styles.colHalf}>
                  <Text style={styles.label}>Payment Date *</Text>
                  <TextInput
                    style={styles.input}
                    value={payDate}
                    onChangeText={setPayDate}
                    placeholder={todayIso()}
                    placeholderTextColor={COLORS.muted}
                  />
                  {!!payErrors.payDate && <Text style={styles.errText}>{payErrors.payDate}</Text>}
                </View>
              </View>

              <Text style={styles.label}>Payment Method</Text>
              <View style={styles.pillGrid}>
                {PAYMENT_METHODS.map((m) => {
                  const active = payMethod === m;
                  return (
                    <TouchableOpacity
                      key={m}
                      style={[styles.gridPill, active && styles.gridPillActive]}
                      onPress={() => setPayMethod(m)}
                    >
                      <Text style={[styles.gridPillTxt, active && styles.gridPillTxtActive]}>
                        {m.toUpperCase()}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.label}>UTR / Cheque Reference</Text>
              <TextInput
                style={styles.input}
                value={payRef}
                onChangeText={setPayRef}
                placeholder="Transaction / UTR / Cheque No."
                placeholderTextColor={COLORS.muted}
              />

              <Text style={styles.label}>Notes</Text>
              <TextInput
                style={[styles.input, { minHeight: 70, textAlignVertical: 'top' }]}
                value={payNotes}
                onChangeText={setPayNotes}
                multiline
                placeholder="Settlement details (auto-allocates FIFO to oldest unpaid bills)"
                placeholderTextColor={COLORS.muted}
              />
            </View>
            <View style={{ height: 100 }} />
          </ScrollView>

          <View style={styles.stickyBar}>
            <TouchableOpacity style={styles.cancelBarBtn} onPress={() => setViewMode('main')}>
              <Text style={styles.cancelBarTxt}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveBarBtn, savingPay && { opacity: 0.7 }]}
              onPress={handleSavePayment}
              disabled={savingPay}
            >
              {savingPay ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.saveBarTxt}>Post Payment</Text>}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ================= SUB-VIEW 4: CREATE PURCHASE RETURN =================
  if (viewMode === 'returnForm') {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => setViewMode('main')}>
            <Ionicons name="arrow-back" size={20} color={COLORS.text} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>DEBIT NOTE / RETURN</Text>
            <Text style={styles.headerTitle}>Create Purchase Return</Text>
          </View>
        </View>

        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.card}>
              <DropdownSelector
                label="Supplier *"
                valueText={selectedRetSupplier?.companyName}
                placeholder="Select supplier"
                isOpen={retSupOpen}
                onToggle={() => setRetSupOpen((v) => !v)}
                items={suppliers}
                selectedId={retSupplierId}
                onSelect={(s) => {
                  setRetSupplierId(s._id);
                  setRetSupOpen(false);
                }}
                renderSub={(s) => s.mobile || s.contactPerson || 'Supplier'}
                error={retErrors.supplier}
              />

              <DropdownSelector
                label="Source Warehouse *"
                valueText={selectedRetWarehouse?.name}
                placeholder="Select warehouse"
                isOpen={retWhOpen}
                onToggle={() => setRetWhOpen((v) => !v)}
                items={activeWarehouses}
                selectedId={retWarehouseId}
                onSelect={(w) => {
                  setRetWarehouseId(w._id);
                  setRetWhOpen(false);
                }}
                renderSub={(w) => w.code || 'Warehouse'}
                error={retErrors.warehouse}
              />
            </View>

            <View style={styles.card}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>Return Items ({retItems.length})</Text>
                <TouchableOpacity
                  style={styles.addLineBtn}
                  onPress={() => setRetItems((prev) => [...prev, emptyOrderLine()])}
                >
                  <Ionicons name="add" size={15} color="#FFFFFF" />
                  <Text style={styles.addLineBtnTxt}>Add Item</Text>
                </TouchableOpacity>
              </View>
              {!!retErrors.items && <Text style={styles.errText}>{retErrors.items}</Text>}

              {retItems.map((it, idx) => {
                const chosenProd = products.find((p) => (p._id || p.id) === it.product);
                const pickerOpen = retLinePickerIdx === idx;
                return (
                  <View key={idx} style={styles.lineCard}>
                    <View style={styles.lineTopRow}>
                      <Text style={styles.lineIdxTitle}>Return Line {idx + 1}</Text>
                      {retItems.length > 1 && (
                        <TouchableOpacity
                          style={styles.trashBtn}
                          onPress={() => setRetItems((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <Ionicons name="trash-outline" size={15} color={COLORS.red} />
                        </TouchableOpacity>
                      )}
                    </View>
                    <TouchableOpacity
                      style={styles.selectBox}
                      onPress={() => setRetLinePickerIdx(pickerOpen ? -1 : idx)}
                    >
                      <Text style={styles.selectVal} numberOfLines={1}>
                        {chosenProd ? `${chosenProd.name} (${chosenProd.sku || 'SKU'})` : 'Select product *'}
                      </Text>
                      <Ionicons name={pickerOpen ? 'chevron-up' : 'chevron-down'} size={16} color={COLORS.muted} />
                    </TouchableOpacity>
                    {pickerOpen && (
                      <View style={styles.dropdownList}>
                        {products.slice(0, 30).map((p) => {
                          const pid = p._id || p.id;
                          return (
                            <TouchableOpacity
                              key={pid}
                              style={[styles.dropdownRow, it.product === pid && styles.dropdownRowActive]}
                              onPress={() => selectRetProduct(idx, p)}
                            >
                              <Text style={styles.dropdownText} numberOfLines={1}>
                                {p.name} • Stock: {Number(p.currentStock ?? p.stock ?? 0)}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    )}
                    <View style={styles.threeCol}>
                      <View style={styles.colThird}>
                        <Text style={styles.miniLbl}>Qty *</Text>
                        <TextInput
                          style={styles.miniInput}
                          value={it.quantity}
                          onChangeText={(v) => updateRetItem(idx, 'quantity', v)}
                          keyboardType="number-pad"
                        />
                      </View>
                      <View style={styles.colThird}>
                        <Text style={styles.miniLbl}>Rate (₹)</Text>
                        <TextInput
                          style={styles.miniInput}
                          value={it.purchasePrice}
                          onChangeText={(v) => updateRetItem(idx, 'purchasePrice', v)}
                          keyboardType="decimal-pad"
                        />
                      </View>
                      <View style={styles.colThird}>
                        <Text style={styles.miniLbl}>GST %</Text>
                        <TextInput
                          style={styles.miniInput}
                          value={it.gst}
                          onChangeText={(v) => updateRetItem(idx, 'gst', v)}
                          keyboardType="decimal-pad"
                        />
                      </View>
                    </View>
                  </View>
                );
              })}

              <View style={styles.summaryBox}>
                <View style={styles.sumRow}>
                  <Text style={styles.grandLbl}>Return Value</Text>
                  <Text style={styles.grandVal}>{formatINR(retTotal)}</Text>
                </View>
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Reason for Return</Text>
              <TextInput
                style={[styles.input, { minHeight: 70, textAlignVertical: 'top' }]}
                value={retReason}
                onChangeText={setRetReason}
                multiline
                placeholder="Damaged stock, near-expiry, quality mismatch..."
                placeholderTextColor={COLORS.muted}
              />
            </View>
            <View style={{ height: 100 }} />
          </ScrollView>

          <View style={styles.stickyBar}>
            <TouchableOpacity style={styles.cancelBarBtn} onPress={() => setViewMode('main')}>
              <Text style={styles.cancelBarTxt}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveBarBtn, savingRet && { opacity: 0.7 }]}
              onPress={handleSaveReturn}
              disabled={savingRet}
            >
              {savingRet ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text style={styles.saveBarTxt}>Post Purchase Return</Text>}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ================= MAIN PROCUREMENT 5-TAB WORKSPACE =================
  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>PROCUREMENT &amp; VENDOR FLOWS</Text>
          <Text style={styles.headerTitle}>Purchase Workflow</Text>
        </View>
        {activeTab === 'orders' && (
          <TouchableOpacity style={styles.headerPrimaryBtn} onPress={openOrderForm}>
            <Ionicons name="add" size={16} color="#FFFFFF" />
            <Text style={styles.headerPrimaryBtnTxt}>New PO</Text>
          </TouchableOpacity>
        )}
        {(activeTab === 'payments' || activeTab === 'outstanding') && (
          <TouchableOpacity style={styles.headerPrimaryBtn} onPress={() => openPaymentForm()}>
            <Ionicons name="add" size={16} color="#FFFFFF" />
            <Text style={styles.headerPrimaryBtnTxt}>Pay</Text>
          </TouchableOpacity>
        )}
        {activeTab === 'returns' && (
          <TouchableOpacity style={styles.headerPrimaryBtn} onPress={openReturnForm}>
            <Ionicons name="add" size={16} color="#FFFFFF" />
            <Text style={styles.headerPrimaryBtnTxt}>Return</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.tabBarWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabBarScroll}>
          {TABS.map((t) => {
            const active = activeTab === t.key;
            return (
              <TouchableOpacity
                key={t.key}
                style={[styles.tabPill, active && styles.tabPillActive]}
                onPress={() => setActiveTab(t.key)}
              >
                <Ionicons name={t.icon} size={15} color={active ? '#FFFFFF' : COLORS.secondary} />
                <Text style={[styles.tabPillTxt, active && styles.tabPillTxtActive]}>{t.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={COLORS.brand} />
          <Text style={styles.loaderText}>Loading purchase orders, GRNs &amp; payables...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.brand} />}
          showsVerticalScrollIndicator={false}
        >
          {!!apiError && (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle-outline" size={18} color={COLORS.red} />
              <Text style={styles.errorBannerTxt}>{apiError}</Text>
              <TouchableOpacity onPress={onRefresh}>
                <Text style={styles.retryLink}>Retry</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* KPI STRIP */}
          <View style={styles.kpiRow}>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>Pending GRN</Text>
              <Text style={[styles.kpiVal, { color: COLORS.blue }]}>{metrics.pendingReceiving}</Text>
            </View>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>Total Payables</Text>
              <Text style={[styles.kpiVal, { color: COLORS.red }]}>{formatINR(metrics.totalPayables)}</Text>
            </View>
          </View>

          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={17} color={COLORS.muted} />
            <TextInput
              style={styles.searchInput}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search PO#, GRN#, supplier or reference..."
              placeholderTextColor={COLORS.muted}
            />
          </View>

          {/* TAB 1: PURCHASE ORDERS */}
          {activeTab === 'orders' && (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterChipsRow}>
                {PO_STATUS_FILTERS.map((st) => {
                  const active = poStatusFilter === st.key;
                  return (
                    <TouchableOpacity
                      key={st.key || 'all'}
                      style={[styles.filterChip, active && styles.filterChipActive]}
                      onPress={() => setPoStatusFilter(st.key)}
                    >
                      <Text style={[styles.filterChipTxt, active && styles.filterChipTxtActive]}>
                        {st.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {filteredOrders.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="clipboard-outline" size={34} color={COLORS.muted} />
                  <Text style={styles.emptyTitle}>No purchase orders found</Text>
                  <Text style={styles.emptySub}>Create a new PO to order inventory from suppliers.</Text>
                </View>
              ) : (
                filteredOrders.map((order) => {
                  const st = statusBadgeMeta(order.status);
                  const busy = actingOrderId === order._id;
                  return (
                    <View key={order._id} style={styles.docCard}>
                      <View style={styles.docHead}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.docNum}>{order.orderNumber}</Text>
                          <Text style={styles.docMeta}>
                            {formatDate(order.orderDate)} • {order.warehouse?.name || 'Warehouse'}
                          </Text>
                        </View>
                        <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                          <Text style={[styles.statusBadgeTxt, { color: st.color }]}>
                            {st.label.toUpperCase()}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.partyTxt}>{order.supplier?.companyName || 'Supplier'}</Text>
                      <Text style={styles.docAmtRow}>
                        {(order.items || []).length} SKU(s) • Total{' '}
                        <Text style={styles.docAmtBold}>{formatINR(order.grandTotal || 0)}</Text>
                      </Text>

                      <View style={styles.docActionsRow}>
                        {order.status === 'draft' && (
                          <TouchableOpacity
                            style={styles.actionChipPrimary}
                            disabled={busy}
                            onPress={() => handlePoAction('approve', order)}
                          >
                            <Text style={styles.actionChipPrimaryTxt}>{busy ? '...' : 'Approve'}</Text>
                          </TouchableOpacity>
                        )}
                        {['approved', 'partially_received'].includes(order.status) && (
                          <TouchableOpacity
                            style={styles.actionChipBlue}
                            onPress={() => openGrnForm(order)}
                          >
                            <Text style={styles.actionChipBlueTxt}>Receive GRN</Text>
                          </TouchableOpacity>
                        )}
                        {['draft', 'approved', 'partially_received'].includes(order.status) && (
                          <TouchableOpacity
                            style={styles.actionChipRed}
                            disabled={busy}
                            onPress={() => handlePoAction('cancel', order)}
                          >
                            <Text style={styles.actionChipRedTxt}>Cancel</Text>
                          </TouchableOpacity>
                        )}
                        <TouchableOpacity style={styles.shareIconBtn} onPress={() => handleSharePo(order)}>
                          <Ionicons name="share-social-outline" size={16} color={COLORS.brand} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })
              )}
            </>
          )}

          {/* TAB 2: GOODS RECEIPTS (GRN) */}
          {activeTab === 'grn' && (
            filteredReceipts.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="cube-outline" size={34} color={COLORS.muted} />
                <Text style={styles.emptyTitle}>No goods receipts recorded</Text>
                <Text style={styles.emptySub}>Approve a Purchase Order and tap Receive GRN to log inward stock.</Text>
              </View>
            ) : (
              filteredReceipts.map((grn) => {
                const st = statusBadgeMeta(grn.status);
                const unitsTotal = (grn.items || []).reduce((s, it) => s + Number(it.receivedQuantity || 0), 0);
                return (
                  <View key={grn._id} style={styles.docCard}>
                    <View style={styles.docHead}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.docNum}>{grn.receiptNumber}</Text>
                        <Text style={styles.docMeta}>
                          {formatDate(grn.receiptDate)} • PO: {grn.purchaseOrder?.orderNumber || '—'}
                        </Text>
                      </View>
                      <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                        <Text style={[styles.statusBadgeTxt, { color: st.color }]}>{st.label.toUpperCase()}</Text>
                      </View>
                    </View>
                    <Text style={styles.partyTxt}>{grn.supplier?.companyName || 'Supplier'}</Text>
                    <Text style={styles.docMeta}>
                      Warehouse: {grn.warehouse?.name || '—'} • Received {unitsTotal} units across {(grn.items || []).length} SKU(s)
                    </Text>
                  </View>
                );
              })
            )
          )}

          {/* TAB 3: VENDOR PAYMENTS */}
          {activeTab === 'payments' && (
            filteredPayments.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="card-outline" size={34} color={COLORS.muted} />
                <Text style={styles.emptyTitle}>No vendor payments recorded</Text>
                <Text style={styles.emptySub}>Tap + Pay to settle supplier bills.</Text>
              </View>
            ) : (
              filteredPayments.map((pay) => (
                <View key={pay._id} style={styles.docCard}>
                  <View style={styles.docHead}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.docNum}>{pay.paymentNumber}</Text>
                      <Text style={styles.docMeta}>
                        {formatDate(pay.paymentDate)} • {String(pay.paymentMethod || 'bank').toUpperCase()}
                        {pay.referenceNumber ? ` • Ref: ${pay.referenceNumber}` : ''}
                      </Text>
                    </View>
                    <Text style={styles.payAmt}>{formatINR(pay.amount)}</Text>
                  </View>
                  <Text style={styles.partyTxt}>{pay.supplier?.companyName || 'Supplier'}</Text>
                </View>
              ))
            )
          )}

          {/* TAB 4: SUPPLIER OUTSTANDING PAYABLES */}
          {activeTab === 'outstanding' && (
            filteredOutstanding.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="wallet-outline" size={34} color={COLORS.muted} />
                <Text style={styles.emptyTitle}>No pending supplier balances</Text>
                <Text style={styles.emptySub}>All supplier purchase bills are settled.</Text>
              </View>
            ) : (
              filteredOutstanding.map((sup) => (
                <View key={sup._id} style={styles.docCard}>
                  <View style={styles.docHead}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.partyTxt}>{sup.companyName}</Text>
                      <Text style={styles.docMeta}>
                        {sup.contactPerson || 'Contact'} • {sup.mobile || '—'} • {sup.unpaidCount} unpaid bill(s)
                      </Text>
                    </View>
                    <Text style={[styles.payAmt, { color: COLORS.red }]}>{formatINR(sup.outstanding)}</Text>
                  </View>
                  {Number(sup.outstanding || 0) > 0 && (
                    <TouchableOpacity
                      style={styles.payNowBtn}
                      onPress={() => openPaymentForm(sup._id, sup.outstanding)}
                    >
                      <Ionicons name="card-outline" size={15} color="#FFFFFF" />
                      <Text style={styles.payNowBtnTxt}>Pay Outstanding</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ))
            )
          )}

          {/* TAB 5: PURCHASE RETURNS */}
          {activeTab === 'returns' && (
            filteredReturns.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="return-up-back-outline" size={34} color={COLORS.muted} />
                <Text style={styles.emptyTitle}>No purchase returns</Text>
                <Text style={styles.emptySub}>Return damaged or excess items back to supplier stock.</Text>
              </View>
            ) : (
              filteredReturns.map((ret) => {
                const st = statusBadgeMeta(ret.status);
                return (
                  <View key={ret._id} style={styles.docCard}>
                    <View style={styles.docHead}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.docNum}>{ret.returnNumber}</Text>
                        <Text style={styles.docMeta}>
                          {formatDate(ret.returnDate)} • {ret.warehouse?.name || 'Warehouse'}
                        </Text>
                      </View>
                      <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                        <Text style={[styles.statusBadgeTxt, { color: st.color }]}>{st.label.toUpperCase()}</Text>
                      </View>
                    </View>
                    <Text style={styles.partyTxt}>{ret.supplier?.companyName || 'Supplier'}</Text>
                    <Text style={styles.docAmtRow}>
                      Total Refund: <Text style={styles.docAmtBold}>{formatINR(ret.grandTotal || 0)}</Text>
                    </Text>
                    {!!ret.reason && <Text style={styles.docMeta}>Reason: {ret.reason}</Text>}
                  </View>
                );
              })
            )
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
    backgroundColor: COLORS.surface,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 10,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { fontSize: 10, fontWeight: '800', color: COLORS.brand, letterSpacing: 0.8 },
  headerTitle: { fontSize: 17.5, fontWeight: '900', color: COLORS.text },
  headerPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.brandDark,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 11,
  },
  headerPrimaryBtnTxt: { fontSize: 12.5, fontWeight: '800', color: '#FFFFFF' },
  tabBarWrap: { backgroundColor: COLORS.surface, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  tabBarScroll: { paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tabPillActive: { backgroundColor: COLORS.brandDark, borderColor: COLORS.brandDark },
  tabPillTxt: { fontSize: 12.5, fontWeight: '700', color: COLORS.secondary },
  tabPillTxtActive: { color: '#FFFFFF' },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: COLORS.muted },
  scroll: { flex: 1 },
  content: { padding: 14, gap: 12 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.redSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorBannerTxt: { flex: 1, fontSize: 12, color: COLORS.red, fontWeight: '600' },
  retryLink: { fontSize: 12, fontWeight: '800', color: COLORS.brandDark },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  kpiLabel: { fontSize: 11, fontWeight: '700', color: COLORS.muted },
  kpiVal: { fontSize: 18, fontWeight: '900', color: COLORS.text, marginTop: 2 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 13.5, color: COLORS.text },
  filterChipsRow: { gap: 8, paddingVertical: 2 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipActive: { backgroundColor: COLORS.brandDark, borderColor: COLORS.brandDark },
  filterChipTxt: { fontSize: 12, fontWeight: '700', color: COLORS.secondary },
  filterChipTxtActive: { color: '#FFFFFF' },
  docCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  docHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  docNum: {
    fontSize: 14.5,
    fontWeight: '900',
    color: COLORS.text,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  docMeta: { fontSize: 11.5, color: COLORS.muted, marginTop: 2 },
  partyTxt: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  docAmtRow: { fontSize: 12.5, color: COLORS.secondary },
  docAmtBold: { fontWeight: '900', color: COLORS.brandDark },
  payAmt: { fontSize: 15, fontWeight: '900', color: COLORS.brandDark },
  statusBadge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  statusBadgeTxt: { fontSize: 10.5, fontWeight: '800' },
  docActionsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  actionChipPrimary: { backgroundColor: COLORS.brandSoft, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 9 },
  actionChipPrimaryTxt: { fontSize: 12, fontWeight: '800', color: COLORS.brand },
  actionChipBlue: { backgroundColor: COLORS.blueSoft, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 9 },
  actionChipBlueTxt: { fontSize: 12, fontWeight: '800', color: COLORS.blue },
  actionChipRed: { backgroundColor: COLORS.redSoft, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 9 },
  actionChipRedTxt: { fontSize: 12, fontWeight: '800', color: COLORS.red },
  shareIconBtn: {
    marginLeft: 'auto',
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payNowBtn: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.brandDark,
    paddingVertical: 10,
    borderRadius: 11,
  },
  payNowBtnTxt: { fontSize: 12.5, fontWeight: '800', color: '#FFFFFF' },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  sectionTitle: { fontSize: 14.5, fontWeight: '900', color: COLORS.text, marginBottom: 4 },
  fieldBlock: { marginTop: 4 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.secondary, marginTop: 10, marginBottom: 5 },
  metaLine: { fontSize: 12.5, color: COLORS.secondary, marginTop: 2 },
  input: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: COLORS.text,
  },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  selectVal: { flex: 1, fontSize: 13, fontWeight: '700', color: COLORS.text, paddingRight: 6 },
  dropdownList: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    backgroundColor: COLORS.surface,
    overflow: 'hidden',
  },
  dropdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  dropdownRowActive: { backgroundColor: COLORS.brandSoft },
  dropdownText: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  dropdownSub: { fontSize: 11, color: COLORS.muted, marginTop: 2 },
  emptyDropdownTxt: { padding: 12, fontSize: 12.5, color: COLORS.muted, textAlign: 'center' },
  twoCol: { flexDirection: 'row', gap: 10 },
  colHalf: { flex: 1 },
  threeCol: { flexDirection: 'row', gap: 8 },
  colThird: { flex: 1 },
  fourCol: { flexDirection: 'row', gap: 6 },
  colQuarter: { flex: 1 },
  segmentedRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.bg,
    borderRadius: 11,
    padding: 3,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  segmentBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  segmentBtnActive: { backgroundColor: COLORS.brandDark },
  segmentTxt: { fontSize: 12, fontWeight: '700', color: COLORS.secondary },
  segmentTxtActive: { color: '#FFFFFF' },
  pillGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  gridPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  gridPillActive: { backgroundColor: COLORS.brandDark, borderColor: COLORS.brandDark },
  gridPillTxt: { fontSize: 12, fontWeight: '700', color: COLORS.secondary },
  gridPillTxtActive: { color: '#FFFFFF' },
  addLineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.brandDark,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
  },
  addLineBtnTxt: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  lineCard: {
    marginTop: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  lineTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  lineIdxTitle: { fontSize: 12.5, fontWeight: '800', color: COLORS.text },
  trashBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: COLORS.redSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  rowSub: { fontSize: 11.5, color: COLORS.muted },
  miniLbl: { fontSize: 11, fontWeight: '700', color: COLORS.muted, marginTop: 4, marginBottom: 3 },
  miniInput: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 9,
    paddingHorizontal: 8,
    paddingVertical: 8,
    fontSize: 13,
    color: COLORS.text,
  },
  lineSubtotal: { fontSize: 12.5, fontWeight: '800', color: COLORS.brandDark, textAlign: 'right', marginTop: 2 },
  summaryBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.brandSoft,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    gap: 4,
  },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between' },
  sumLbl: { fontSize: 12.5, color: COLORS.secondary },
  sumVal: { fontSize: 12.5, fontWeight: '700', color: COLORS.text },
  grandLbl: { fontSize: 14.5, fontWeight: '900', color: COLORS.brandDark },
  grandVal: { fontSize: 15.5, fontWeight: '900', color: COLORS.brandDark },
  hintBanner: {
    marginTop: 10,
    backgroundColor: COLORS.amberSoft,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  hintBannerTxt: { fontSize: 12, fontWeight: '700', color: COLORS.amber },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyTitle: { fontSize: 14.5, fontWeight: '800', color: COLORS.text },
  emptySub: { fontSize: 12, color: COLORS.muted, textAlign: 'center' },
  stickyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 10,
  },
  cancelBarBtn: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  cancelBarTxt: { fontSize: 13.5, fontWeight: '800', color: COLORS.secondary },
  saveBarBtn: {
    flex: 1,
    backgroundColor: COLORS.brandDark,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBarTxt: { fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' },
  errText: { fontSize: 11.5, color: COLORS.red, marginTop: 4 },
});
