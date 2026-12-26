import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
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
  salesService,
  warehouseService,
} from '../../services/api';
import {
  downloadBillDocument,
  sendBillImageInFullChat,
  shareBillOnWhatsApp,
  shareBillSummary,
} from '../../utils/billShare';
import { validateForm } from '../../utils/validation';

const TOKENS = {
  forest: '#0F3D2E',
  brand: '#135D3E',
  ink: '#0F172A',
  secondary: '#475569',
  muted: '#64748B',
  surface: '#F4F7F5',
  line: '#E2EAE5',
  white: '#FFFFFF',
  mintSoft: '#E6F4ED',
  amber: '#D97706',
  amberSoft: '#FEF3C7',
  red: '#DC2626',
  redSoft: '#FEE2E2',
};

const money = (value) => Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;

const formatINR = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0.00';
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const generateInvoiceNo = () =>
  `INV-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;

const getTierPrice = (prod, tier) => {
  if (!prod) return 0;
  if (tier === 'Wholesale') {
    return Number(prod.wholesalePrice ?? prod.price ?? prod.sellingPrice ?? 0);
  }
  if (tier === 'Distributor') {
    return Number(prod.distributorPrice ?? prod.wholesalePrice ?? prod.price ?? prod.sellingPrice ?? 0);
  }
  return Number(prod.price ?? prod.sellingPrice ?? 0);
};

export default function BusinessQuickBillingScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [customers, setCustomers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);

  // Invoice header form fields
  const [invoiceNumber, setInvoiceNumber] = useState(generateInvoiceNo);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState('');
  const [warehouseOpen, setWarehouseOpen] = useState(false);

  // Customer selector form state
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [customerPickerOpen, setCustomerPickerOpen] = useState(false);
  const [partySearch, setPartySearch] = useState('');

  // Line items & product picker state
  const [priceTier, setPriceTier] = useState('Retail MRP');
  const [skuSearch, setSkuSearch] = useState('');
  const [skuPickerOpen, setSkuPickerOpen] = useState(false);
  const [cartItems, setCartItems] = useState([]);

  // Payment & notes form state
  const [paymentMode, setPaymentMode] = useState('Cash');
  const [paidAmountInput, setPaidAmountInput] = useState('');
  const [paidEditedManually, setPaidEditedManually] = useState(false);
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState({});
  const [createdBill, setCreatedBill] = useState(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [sendingWaChat, setSendingWaChat] = useState(false);
  const [waPhoneInput, setWaPhoneInput] = useState('');
  const [billImageUrl, setBillImageUrl] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [custs, whs, prods] = await Promise.all([
        customerService.getCustomers('', 1, 60),
        warehouseService.getWarehouses(),
        commerceService.getProducts(),
      ]);
      const custList = Array.isArray(custs) ? custs : [];
      const whList = Array.isArray(whs) ? whs : [];
      const prodList = Array.isArray(prods) ? prods : [];
      setCustomers(custList);
      setWarehouses(whList);
      setProducts(prodList);
      if (whList.length > 0) {
        setSelectedWarehouseId((prev) => prev || whList[0]._id || whList[0].id || '');
      }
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

  const selectedWarehouse = useMemo(
    () => warehouses.find((w) => (w._id || w.id) === selectedWarehouseId) || warehouses[0] || null,
    [selectedWarehouseId, warehouses]
  );

  const filteredCustomers = useMemo(() => {
    const q = partySearch.trim().replace(/^@/, '').toLowerCase();
    if (!q) return customers.slice(0, 20);
    return customers
      .filter((c) => {
        const name = String(c.customerName || c.name || '').toLowerCase();
        const mob = String(c.mobile || c.phone || '').toLowerCase();
        return name.includes(q) || mob.includes(q);
      })
      .slice(0, 20);
  }, [customers, partySearch]);

  const filteredProducts = useMemo(() => {
    const q = skuSearch.trim().toLowerCase();
    if (!q) return products.slice(0, 25);
    return products
      .filter(
        (p) =>
          String(p.name || '').toLowerCase().includes(q) ||
          String(p.sku || '').toLowerCase().includes(q) ||
          String(p.barcode || '').toLowerCase().includes(q)
      )
      .slice(0, 25);
  }, [products, skuSearch]);

  const addProductToBill = (prod) => {
    const pid = prod._id || prod.id;
    const rate = getTierPrice(prod, priceTier);
    const defaultGst = String(prod.gstRate ?? prod.gst ?? 0);
    setCartItems((prev) => {
      const idx = prev.findIndex((it) => it.productId === pid);
      if (idx >= 0) {
        return prev.map((it, i) =>
          i === idx ? { ...it, quantity: String(Math.max(1, Number(it.quantity || 0) + 1)) } : it
        );
      }
      return [
        ...prev,
        {
          productId: pid,
          name: prod.name,
          sku: prod.sku || '',
          stock: Number(prod.stock ?? prod.currentStock ?? 0),
          quantity: '1',
          sellingPrice: String(rate),
          discount: '0',
          gst: ['0', '5', '12', '18', '28'].includes(defaultGst) ? defaultGst : '0',
        },
      ];
    });
    setErrors((prev) => ({ ...prev, items: undefined }));
    setSkuSearch('');
    setSkuPickerOpen(false);
  };

  const updateCartItem = (productId, patch) => {
    setCartItems((prev) => prev.map((it) => (it.productId === productId ? { ...it, ...patch } : it)));
  };

  const removeCartItem = (productId) => {
    setCartItems((prev) => prev.filter((it) => it.productId !== productId));
  };

  const handleChangePriceTier = (nextTier) => {
    setPriceTier(nextTier);
    setCartItems((prev) =>
      prev.map((it) => {
        const prod = products.find((p) => (p._id || p.id) === it.productId);
        if (!prod) return it;
        return { ...it, sellingPrice: String(getTierPrice(prod, nextTier)) };
      })
    );
  };

  const summary = useMemo(() => {
    let taxableSub = 0;
    let totalDiscount = 0;
    let totalGst = 0;
    let grandTotal = 0;

    const lines = cartItems.map((it) => {
      const q = Math.max(0, Number(it.quantity || 0));
      const rate = Math.max(0, Number(it.sellingPrice || 0));
      const disc = Math.max(0, Number(it.discount || 0));
      const gstPct = Math.max(0, Math.min(100, Number(it.gst || 0)));
      const gross = rate * q;
      const net = Math.max(0, gross - disc);
      const total = money(net + (net * gstPct) / 100);
      const taxAmt = money(total - net);

      taxableSub = money(taxableSub + gross);
      totalDiscount = money(totalDiscount + disc);
      totalGst = money(totalGst + taxAmt);
      grandTotal = money(grandTotal + total);

      return { ...it, q, rate, disc, gstPct, net, total };
    });

    return { taxableSub, totalDiscount, totalGst, grandTotal, lines };
  }, [cartItems]);

  // Auto-sync paid amount unless edited manually
  useEffect(() => {
    if (paidEditedManually) return;
    if (paymentMode === 'Khata / B2B') {
      setPaidAmountInput('0');
    } else {
      setPaidAmountInput(summary.grandTotal > 0 ? String(summary.grandTotal) : '');
    }
  }, [paidEditedManually, paymentMode, summary.grandTotal]);

  const handleSelectPaymentMode = (mode) => {
    setPaymentMode(mode);
    setPaidEditedManually(false);
    setPaidAmountInput(
      mode === 'Khata / B2B' ? '0' : summary.grandTotal > 0 ? String(summary.grandTotal) : ''
    );
  };

  const handleResetForm = () => {
    setCreatedBill(null);
    setBillImageUrl('');
    setWaPhoneInput('');
    setInvoiceNumber(generateInvoiceNo());
    setSelectedCustomer(null);
    setCartItems([]);
    setPaymentMode('Cash');
    setPaidAmountInput('');
    setPaidEditedManually(false);
    setNotes('');
    setErrors({});
  };

  const handleCreateBill = async () => {
    const nextErrors = {};
    const { isValid: invValid, errors: formErrors } = validateForm({
      invoiceNumber: { value: invoiceNumber, required: true, minLength: 3, label: 'Invoice Number' },
    });
    if (!invValid) Object.assign(nextErrors, formErrors);

    if (cartItems.length === 0) {
      nextErrors.items = 'Add at least one product to the bill.';
    } else {
      for (const line of summary.lines) {
        if (!Number.isFinite(line.q) || line.q < 1) {
          nextErrors.items = `Quantity for "${line.name}" must be at least 1.`;
          break;
        }
        if (line.rate * line.q - line.disc < 0) {
          nextErrors.items = `Discount cannot exceed line amount for "${line.name}".`;
          break;
        }
      }
    }

    const paidRaw = paidAmountInput.trim() === '' ? 0 : Number(paidAmountInput);
    if (!Number.isFinite(paidRaw) || paidRaw < 0 || paidRaw > summary.grandTotal) {
      nextErrors.paidAmount = `Paid amount must be between ₹0 and ${formatINR(summary.grandTotal)}.`;
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      const paidAmount = money(paidRaw);
      const balanceAmount = Math.max(0, money(summary.grandTotal - paidAmount));

      let customerId = selectedCustomer?._id || selectedCustomer?.id;
      if (!customerId) {
        const existingWalkIn = customers.find(
          (c) => String(c.customerName || c.name || '').trim().toLowerCase() === 'walk-in customer'
        );
        if (existingWalkIn) {
          customerId = existingWalkIn._id || existingWalkIn.id;
        } else {
          try {
            const createdWalkIn = await customerService.createCustomer({
              customerName: 'Walk-in Customer',
              mobile: '0000000000',
            });
            customerId = createdWalkIn?._id || createdWalkIn?.id;
          } catch (_) {
            // Backend will resolve Walk-in Customer if omitted
          }
        }
      }

      const created = await salesService.createSale({
        ...(customerId ? { customer: customerId } : {}),
        ...(selectedWarehouse?._id || selectedWarehouse?.id
          ? { warehouse: selectedWarehouse._id || selectedWarehouse.id }
          : {}),
        invoiceNumber: invoiceNumber.trim(),
        paymentMode,
        paymentStatus:
          balanceAmount === 0 ? 'paid' : paidAmount > 0 ? 'partially_paid' : 'unpaid',
        paidAmount,
        balanceAmount,
        grandTotal: summary.grandTotal,
        notes: notes.trim(),
        products: summary.lines.map((line) => ({
          product: line.productId,
          quantity: line.q,
          sellingPrice: line.rate,
          discount: line.disc,
          gst: line.gstPct,
          total: line.total,
        })),
      });

      const billPhone = selectedCustomer?.mobile || selectedCustomer?.phone || '';
      const savedId = created?._id || created?.id;
      setWaPhoneInput(billPhone && billPhone !== '0000000000' ? billPhone : '');
      if (savedId) {
        businessOsService
          .getBillImageUrl(savedId, 'sales')
          .then((u) => setBillImageUrl(u || ''))
          .catch(() => {});
      }
      setCreatedBill({
        ...(created || {}),
        _id: savedId,
        invoiceNumber: created?.invoiceNumber || invoiceNumber.trim(),
        customerName:
          selectedCustomer?.customerName || selectedCustomer?.name || 'Walk-in Customer',
        customerPhone: billPhone,
        paymentMode,
        paidAmount,
        balanceAmount,
        grandTotal: summary.grandTotal,
        subtotal: money(summary.taxableSub - summary.totalDiscount),
        tax: summary.totalGst,
        notes: notes.trim(),
        lineItems: summary.lines,
      });
    } catch (err) {
      Alert.alert('Billing Failed', err?.response?.data?.message || err.message || 'Unable to create bill.');
    } finally {
      setSaving(false);
    }
  };

  const buildReceiptShareOptions = (bill) => ({
    isSale: true,
    docNumber: bill?.invoiceNumber,
    partyName: bill?.customerName || 'Walk-in Customer',
    partyPhone: waPhoneInput.trim() || bill?.customerPhone || '',
    items: bill?.lineItems || [],
    subtotal: bill?.subtotal,
    tax: bill?.tax,
    grandTotal: bill?.grandTotal,
    paidAmount: bill?.paidAmount,
    navigation,
  });

  const handleDownloadCreatedBill = async () => {
    if (!createdBill) return;
    setDownloadingPdf(true);
    try {
      await downloadBillDocument(
        createdBill._id || createdBill.id,
        createdBill,
        buildReceiptShareOptions(createdBill)
      );
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleSendInFullWhatsAppChat = async () => {
    if (!createdBill) return;
    setSendingWaChat(true);
    try {
      await sendBillImageInFullChat(
        createdBill._id || createdBill.id,
        createdBill,
        buildReceiptShareOptions(createdBill)
      );
    } finally {
      setSendingWaChat(false);
    }
  };

  const todayDisplay = useMemo(
    () => new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
    []
  );
  const previewPaid = money(paidAmountInput.trim() === '' ? 0 : Number(paidAmountInput));
  const previewBalance = Math.max(0, money(summary.grandTotal - previewPaid));

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={TOKENS.ink} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>SALES &amp; POS FORM</Text>
          <Text style={styles.title}>New Sales Bill</Text>
        </View>
        <TouchableOpacity style={styles.resetBtn} onPress={handleResetForm}>
          <Ionicons name="refresh-outline" size={16} color={TOKENS.brand} />
          <Text style={styles.resetBtnText}>Clear</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={TOKENS.forest} />
          <Text style={styles.loaderText}>Loading billing form...</Text>
        </View>
      ) : createdBill ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.successHero}>
            <View style={styles.successIcon}>
              <Ionicons name="checkmark-circle" size={40} color={TOKENS.white} />
            </View>
            <Text style={styles.successTitle}>Bill Created Successfully</Text>
            <Text style={styles.successSub}>
              {createdBill.invoiceNumber} • {createdBill.customerName}
            </Text>
            <Text style={styles.successAmt}>{formatINR(createdBill.grandTotal)}</Text>
            <View style={styles.successPillRow}>
              <View style={styles.successPill}>
                <Text style={styles.successPillTxt}>
                  Paid ({createdBill.paymentMode}): {formatINR(createdBill.paidAmount)}
                </Text>
              </View>
              {createdBill.balanceAmount > 0 && (
                <View style={[styles.successPill, { backgroundColor: TOKENS.amberSoft }]}>
                  <Text style={[styles.successPillTxt, { color: TOKENS.amber }]}>
                    Due: {formatINR(createdBill.balanceAmount)}
                  </Text>
                </View>
              )}
            </View>
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Download PDF &amp; WhatsApp Bill Image</Text>

            {!!billImageUrl && (
              <View style={styles.billPreviewWrap}>
                <Image
                  source={{ uri: billImageUrl }}
                  style={styles.billPreviewImg}
                  resizeMode="contain"
                />
              </View>
            )}

            <Text style={styles.fieldLabel}>Customer WhatsApp Contact (Optional)</Text>
            <TextInput
              style={[styles.fieldInput, { marginBottom: 10 }]}
              value={waPhoneInput}
              onChangeText={setWaPhoneInput}
              keyboardType="phone-pad"
              placeholder="Optional mobile — leave blank to pick contact in WhatsApp"
              placeholderTextColor={TOKENS.muted}
            />

            <TouchableOpacity
              style={[styles.waShareBtn, sendingWaChat && { opacity: 0.7 }]}
              onPress={handleSendInFullWhatsAppChat}
              disabled={sendingWaChat}
            >
              {sendingWaChat ? (
                <ActivityIndicator color={TOKENS.white} size="small" />
              ) : (
                <Ionicons name="logo-whatsapp" size={19} color={TOKENS.white} />
              )}
              <Text style={styles.waShareTxt}>
                {sendingWaChat ? 'Sending Bill Image...' : 'Share Bill Image on WhatsApp'}
              </Text>
            </TouchableOpacity>

            <View style={[styles.receiptActionGrid, { marginTop: 10 }]}>
              <TouchableOpacity
                style={styles.receiptActionBtnPrimary}
                onPress={handleDownloadCreatedBill}
                disabled={downloadingPdf}
              >
                {downloadingPdf ? (
                  <ActivityIndicator color={TOKENS.white} size="small" />
                ) : (
                  <Ionicons name="download-outline" size={19} color={TOKENS.white} />
                )}
                <Text style={styles.receiptActionTxtPrimary}>Download PDF</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.receiptActionBtnOutline}
                onPress={() => shareBillSummary(createdBill, buildReceiptShareOptions(createdBill))}
              >
                <Ionicons name="share-social-outline" size={19} color={TOKENS.brand} />
                <Text style={styles.receiptActionTxtOutline}>Share Bill</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.extWaBtn}
              onPress={() =>
                shareBillOnWhatsApp(createdBill, {
                  ...buildReceiptShareOptions(createdBill),
                  billId: createdBill._id || createdBill.id,
                })
              }
            >
              <Ionicons name="open-outline" size={15} color={TOKENS.brand} />
              <Text style={styles.extWaTxt}>Open External WhatsApp with Bill Image</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Billed Items ({(createdBill.lineItems || []).length})</Text>
            {(createdBill.lineItems || []).map((it, idx) => (
              <View key={it.productId || idx} style={styles.sumRow}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.dropdownText} numberOfLines={1}>
                    {idx + 1}. {it.name}
                  </Text>
                  <Text style={styles.dropdownSub}>
                    Qty {it.q} × {formatINR(it.rate)} {it.gstPct > 0 ? `• GST ${it.gstPct}%` : ''}
                  </Text>
                </View>
                <Text style={styles.sumVal}>{formatINR(it.total)}</Text>
              </View>
            ))}
            <View style={styles.sumDivider} />
            <View style={styles.sumRow}>
              <Text style={styles.grandLbl}>Grand Total</Text>
              <Text style={styles.grandVal}>{formatINR(createdBill.grandTotal)}</Text>
            </View>
          </View>

          <View style={styles.receiptFooterRow}>
            {!!createdBill._id && (
              <TouchableOpacity
                style={styles.receiptSecondaryBtn}
                onPress={() =>
                  navigation.replace('BusinessBillDetail', {
                    billType: 'sales',
                    billId: createdBill._id,
                    billData: createdBill,
                  })
                }
              >
                <Ionicons name="document-text-outline" size={16} color={TOKENS.ink} />
                <Text style={styles.receiptSecondaryTxt}>Full Invoice View</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.receiptSecondaryBtn} onPress={handleResetForm}>
              <Ionicons name="add-circle-outline" size={16} color={TOKENS.brand} />
              <Text style={[styles.receiptSecondaryTxt, { color: TOKENS.brand }]}>New Bill</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity style={styles.doneLinkBtn} onPress={() => navigation.goBack()}>
            <Text style={styles.doneLinkTxt}>Done &amp; Back to Workspace</Text>
          </TouchableOpacity>
          <View style={{ height: 32 }} />
        </ScrollView>
      ) : (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.content}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={TOKENS.forest} />}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* SECTION 1: INVOICE DETAILS */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>1. Invoice Details</Text>
              <View style={styles.twoColRow}>
                <View style={styles.colHalf}>
                  <Text style={styles.fieldLabel}>Invoice No. *</Text>
                  <TextInput
                    style={styles.fieldInput}
                    value={invoiceNumber}
                    onChangeText={setInvoiceNumber}
                    placeholder="INV-2026-0001"
                    placeholderTextColor={TOKENS.muted}
                  />
                  {!!errors.invoiceNumber && <Text style={styles.errText}>{errors.invoiceNumber}</Text>}
                </View>
                <View style={styles.colHalf}>
                  <Text style={styles.fieldLabel}>Bill Date</Text>
                  <View style={styles.readonlyBox}>
                    <Ionicons name="calendar-outline" size={15} color={TOKENS.muted} />
                    <Text style={styles.readonlyText}>{todayDisplay}</Text>
                  </View>
                </View>
              </View>

              <Text style={styles.fieldLabel}>Billing Branch / Warehouse</Text>
              <TouchableOpacity
                style={styles.selectBox}
                onPress={() => setWarehouseOpen((v) => !v)}
              >
                <View style={styles.selectLeft}>
                  <Ionicons name="storefront-outline" size={17} color={TOKENS.brand} />
                  <Text style={styles.selectValue}>
                    {selectedWarehouse?.name || 'Main Warehouse'}
                  </Text>
                </View>
                <Ionicons
                  name={warehouseOpen ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={TOKENS.muted}
                />
              </TouchableOpacity>
              {warehouseOpen && (
                <View style={styles.dropdownList}>
                  {(warehouses.length > 0 ? warehouses : [{ _id: 'default', name: 'Main Warehouse' }]).map((w) => {
                    const wid = w._id || w.id;
                    const active = (selectedWarehouse?._id || selectedWarehouse?.id || 'default') === wid;
                    return (
                      <TouchableOpacity
                        key={wid}
                        style={[styles.dropdownRow, active && styles.dropdownRowActive]}
                        onPress={() => {
                          setSelectedWarehouseId(wid);
                          setWarehouseOpen(false);
                        }}
                      >
                        <Text style={[styles.dropdownText, active && styles.dropdownTextActive]}>{w.name}</Text>
                        {active && <Ionicons name="checkmark-circle" size={17} color={TOKENS.brand} />}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>

            {/* SECTION 2: CUSTOMER / BILL TO */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>2. Bill To Customer</Text>
                {selectedCustomer && (
                  <TouchableOpacity onPress={() => setSelectedCustomer(null)}>
                    <Text style={styles.linkAction}>Switch to Walk-in</Text>
                  </TouchableOpacity>
                )}
              </View>

              <TouchableOpacity
                style={styles.selectBox}
                onPress={() => setCustomerPickerOpen((v) => !v)}
              >
                <View style={styles.selectLeft}>
                  <Ionicons name="person-circle-outline" size={20} color={TOKENS.brand} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.selectValue} numberOfLines={1}>
                      {selectedCustomer
                        ? selectedCustomer.customerName || selectedCustomer.name
                        : 'Walk-in Customer'}
                    </Text>
                    <Text style={styles.selectSub} numberOfLines={1}>
                      {selectedCustomer
                        ? `${selectedCustomer.mobile || selectedCustomer.phone || 'No phone'}${
                            selectedCustomer.gstNumber ? ` • GSTIN: ${selectedCustomer.gstNumber}` : ''
                          }`
                        : 'Tap to select a registered customer or MessBee ID'}
                    </Text>
                  </View>
                </View>
                <Ionicons
                  name={customerPickerOpen ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={TOKENS.muted}
                />
              </TouchableOpacity>

              {customerPickerOpen && (
                <View style={styles.pickerDrawer}>
                  <View style={styles.pickerSearchWrap}>
                    <Ionicons name="search-outline" size={16} color={TOKENS.muted} />
                    <TextInput
                      style={styles.pickerSearchInput}
                      value={partySearch}
                      onChangeText={setPartySearch}
                      placeholder="Search name or 10-digit mobile..."
                      placeholderTextColor={TOKENS.muted}
                    />
                  </View>
                  <TouchableOpacity
                    style={[styles.dropdownRow, !selectedCustomer && styles.dropdownRowActive]}
                    onPress={() => {
                      setSelectedCustomer(null);
                      setCustomerPickerOpen(false);
                    }}
                  >
                    <View>
                      <Text style={styles.dropdownText}>Walk-in Customer</Text>
                      <Text style={styles.dropdownSub}>Default retail counter customer</Text>
                    </View>
                    {!selectedCustomer && <Ionicons name="checkmark-circle" size={17} color={TOKENS.brand} />}
                  </TouchableOpacity>
                  {filteredCustomers.map((c) => {
                    const cid = c._id || c.id;
                    const active = (selectedCustomer?._id || selectedCustomer?.id) === cid;
                    return (
                      <TouchableOpacity
                        key={cid}
                        style={[styles.dropdownRow, active && styles.dropdownRowActive]}
                        onPress={() => {
                          setSelectedCustomer(c);
                          setCustomerPickerOpen(false);
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={styles.dropdownText}>{c.customerName || c.name}</Text>
                          <Text style={styles.dropdownSub}>
                            {c.mobile || c.phone || 'No phone'}
                            {c.gstNumber ? ` • ${c.gstNumber}` : ''}
                          </Text>
                        </View>
                        {active && <Ionicons name="checkmark-circle" size={17} color={TOKENS.brand} />}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>

            {/* SECTION 3: BILL LINE ITEMS */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>3. Items ({cartItems.length})</Text>
                <TouchableOpacity
                  style={styles.addSkuBtn}
                  onPress={() => setSkuPickerOpen((v) => !v)}
                >
                  <Ionicons name={skuPickerOpen ? 'close' : 'add'} size={15} color={TOKENS.white} />
                  <Text style={styles.addSkuBtnText}>{skuPickerOpen ? 'Close' : 'Add Product'}</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.fieldLabel}>Rate Tier</Text>
              <View style={styles.segmentedRow}>
                {['Retail MRP', 'Wholesale', 'Distributor'].map((tier) => {
                  const active = priceTier === tier;
                  return (
                    <TouchableOpacity
                      key={tier}
                      style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                      onPress={() => handleChangePriceTier(tier)}
                    >
                      <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{tier}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.pickerSearchWrap}>
                <Ionicons name="barcode-outline" size={17} color={TOKENS.brand} />
                <TextInput
                  style={styles.pickerSearchInput}
                  value={skuSearch}
                  onFocus={() => setSkuPickerOpen(true)}
                  onChangeText={(txt) => {
                    setSkuSearch(txt);
                    setSkuPickerOpen(true);
                  }}
                  placeholder="Search product name, SKU or barcode to add..."
                  placeholderTextColor={TOKENS.muted}
                />
              </View>

              {skuPickerOpen && (
                <View style={styles.dropdownList}>
                  {filteredProducts.length === 0 ? (
                    <Text style={styles.emptyDropdown}>No matching products found.</Text>
                  ) : (
                    filteredProducts.map((p) => {
                      const avail = Number(p.stock ?? p.currentStock ?? 0);
                      const price = getTierPrice(p, priceTier);
                      return (
                        <TouchableOpacity
                          key={p._id || p.id}
                          style={styles.dropdownRow}
                          onPress={() => addProductToBill(p)}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={styles.dropdownText} numberOfLines={1}>{p.name}</Text>
                            <Text style={styles.dropdownSub}>
                              SKU: {p.sku || '—'} • Stock: {avail}
                            </Text>
                          </View>
                          <View style={styles.addTag}>
                            <Text style={styles.addTagPrice}>{formatINR(price)}</Text>
                            <Text style={styles.addTagPlus}>+ Add</Text>
                          </View>
                        </TouchableOpacity>
                      );
                    })
                  )}
                </View>
              )}

              {!!errors.items && <Text style={styles.errText}>{errors.items}</Text>}

              {summary.lines.length === 0 ? (
                <View style={styles.emptyCartBox}>
                  <Ionicons name="cube-outline" size={26} color={TOKENS.muted} />
                  <Text style={styles.emptyCartText}>No items added yet</Text>
                  <Text style={styles.emptyCartSub}>Search above or tap &quot;Add Product&quot; to add items.</Text>
                </View>
              ) : (
                summary.lines.map((item, idx) => (
                  <View key={item.productId || idx} style={styles.lineCard}>
                    <View style={styles.lineHead}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.lineName} numberOfLines={1}>
                          {idx + 1}. {item.name}
                        </Text>
                        <Text style={styles.lineMeta}>
                          SKU: {item.sku || '—'} • In stock: {item.stock}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={styles.trashBtn}
                        onPress={() => removeCartItem(item.productId)}
                      >
                        <Ionicons name="trash-outline" size={16} color={TOKENS.red} />
                      </TouchableOpacity>
                    </View>

                    <View style={styles.lineGrid}>
                      <View style={styles.gridCol}>
                        <Text style={styles.miniLbl}>Qty</Text>
                        <View style={styles.stepper}>
                          <TouchableOpacity
                            style={styles.stepBtn}
                            onPress={() =>
                              updateCartItem(item.productId, {
                                quantity: String(Math.max(1, Number(item.quantity || 1) - 1)),
                              })
                            }
                          >
                            <Ionicons name="remove" size={14} color={TOKENS.ink} />
                          </TouchableOpacity>
                          <TextInput
                            style={styles.stepInput}
                            value={item.quantity}
                            onChangeText={(v) => updateCartItem(item.productId, { quantity: v })}
                            keyboardType="numeric"
                          />
                          <TouchableOpacity
                            style={styles.stepBtn}
                            onPress={() =>
                              updateCartItem(item.productId, {
                                quantity: String(Math.max(1, Number(item.quantity || 0) + 1)),
                              })
                            }
                          >
                            <Ionicons name="add" size={14} color={TOKENS.ink} />
                          </TouchableOpacity>
                        </View>
                      </View>

                      <View style={styles.gridCol}>
                        <Text style={styles.miniLbl}>Rate (₹)</Text>
                        <TextInput
                          style={styles.miniInput}
                          value={item.sellingPrice}
                          onChangeText={(v) => updateCartItem(item.productId, { sellingPrice: v })}
                          keyboardType="decimal-pad"
                        />
                      </View>

                      <View style={styles.gridCol}>
                        <Text style={styles.miniLbl}>Disc (₹)</Text>
                        <TextInput
                          style={styles.miniInput}
                          value={item.discount}
                          onChangeText={(v) => updateCartItem(item.productId, { discount: v })}
                          keyboardType="decimal-pad"
                        />
                      </View>
                    </View>

                    <View style={styles.lineFooter}>
                      <View style={styles.gstGrid}>
                        {['0', '5', '12', '18', '28'].map((g) => {
                          const active = item.gst === g;
                          return (
                            <TouchableOpacity
                              key={g}
                              style={[styles.gstMiniBtn, active && styles.gstMiniBtnActive]}
                              onPress={() => updateCartItem(item.productId, { gst: g })}
                            >
                              <Text style={[styles.gstMiniTxt, active && styles.gstMiniTxtActive]}>
                                {g}%
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                      <Text style={styles.lineTotal}>{formatINR(item.total)}</Text>
                    </View>
                  </View>
                ))
              )}
            </View>

            {/* SECTION 4: PAYMENT & NOTES */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>4. Payment &amp; Settlement</Text>

              <Text style={styles.fieldLabel}>Payment Mode</Text>
              <View style={styles.segmentedRow}>
                {['Cash', 'UPI', 'Khata / B2B'].map((m) => {
                  const active = paymentMode === m;
                  return (
                    <TouchableOpacity
                      key={m}
                      style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                      onPress={() => handleSelectPaymentMode(m)}
                    >
                      <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{m}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.twoColRow}>
                <View style={styles.colHalf}>
                  <Text style={styles.fieldLabel}>Amount Received (₹)</Text>
                  <TextInput
                    style={styles.fieldInput}
                    value={paidAmountInput}
                    onChangeText={(v) => {
                      setPaidEditedManually(true);
                      setPaidAmountInput(v);
                    }}
                    keyboardType="decimal-pad"
                    placeholder="0.00"
                    placeholderTextColor={TOKENS.muted}
                  />
                  {!!errors.paidAmount && <Text style={styles.errText}>{errors.paidAmount}</Text>}
                </View>
                <View style={styles.colHalf}>
                  <Text style={styles.fieldLabel}>Balance Due</Text>
                  <View
                    style={[
                      styles.readonlyBox,
                      {
                        backgroundColor: previewBalance > 0 ? TOKENS.amberSoft : TOKENS.mintSoft,
                        borderColor: previewBalance > 0 ? '#FDE68A' : '#BBF7D0',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.readonlyText,
                        { color: previewBalance > 0 ? TOKENS.amber : TOKENS.brand, fontWeight: '800' },
                      ]}
                    >
                      {previewBalance > 0 ? formatINR(previewBalance) : 'Paid in Full'}
                    </Text>
                  </View>
                </View>
              </View>

              <Text style={styles.fieldLabel}>Remarks / UPI Ref (Optional)</Text>
              <TextInput
                style={styles.fieldInput}
                value={notes}
                onChangeText={setNotes}
                placeholder="Order note, delivery remark or transaction reference"
                placeholderTextColor={TOKENS.muted}
              />
            </View>

            {/* SECTION 5: TAX SUMMARY */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Bill Summary</Text>
              <View style={styles.sumRow}>
                <Text style={styles.sumLbl}>Item Subtotal</Text>
                <Text style={styles.sumVal}>{formatINR(summary.taxableSub)}</Text>
              </View>
              <View style={styles.sumRow}>
                <Text style={styles.sumLbl}>Discount</Text>
                <Text style={[styles.sumVal, { color: TOKENS.brand }]}>- {formatINR(summary.totalDiscount)}</Text>
              </View>
              <View style={styles.sumRow}>
                <Text style={styles.sumLbl}>Total GST</Text>
                <Text style={styles.sumVal}>+ {formatINR(summary.totalGst)}</Text>
              </View>
              <View style={styles.sumDivider} />
              <View style={styles.sumRow}>
                <Text style={styles.grandLbl}>Grand Total</Text>
                <Text style={styles.grandVal}>{formatINR(summary.grandTotal)}</Text>
              </View>
            </View>

            <View style={{ height: 110 }} />
          </ScrollView>

          {/* STICKY FOOTER BAR */}
          <View style={styles.stickyBar}>
            <View>
              <Text style={styles.stickySub}>Payable Total</Text>
              <Text style={styles.stickyTotal}>{formatINR(summary.grandTotal)}</Text>
            </View>
            <TouchableOpacity
              style={[styles.submitBtn, saving && { opacity: 0.7 }]}
              onPress={handleCreateBill}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color={TOKENS.white} size="small" />
              ) : (
                <>
                  <Ionicons name="checkmark-circle-outline" size={18} color={TOKENS.white} />
                  <Text style={styles.submitBtnText}>Save &amp; Create Bill</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: TOKENS.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: TOKENS.white,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
    gap: 12,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: TOKENS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { fontSize: 10, fontWeight: '800', color: TOKENS.brand, letterSpacing: 0.8 },
  title: { fontSize: 18, fontWeight: '900', color: TOKENS.ink },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: TOKENS.mintSoft,
  },
  resetBtnText: { fontSize: 12, fontWeight: '800', color: TOKENS.brand },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: TOKENS.muted },
  scroll: { flex: 1 },
  content: { padding: 14, gap: 12 },
  sectionCard: {
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: TOKENS.line,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  sectionTitle: { fontSize: 14.5, fontWeight: '900', color: TOKENS.ink, marginBottom: 6 },
  linkAction: { fontSize: 12, fontWeight: '700', color: TOKENS.brand },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: TOKENS.secondary, marginTop: 10, marginBottom: 5 },
  fieldInput: {
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: TOKENS.ink,
  },
  twoColRow: { flexDirection: 'row', gap: 10 },
  colHalf: { flex: 1 },
  readonlyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  readonlyText: { fontSize: 13, fontWeight: '600', color: TOKENS.ink },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  selectLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, paddingRight: 8 },
  selectValue: { fontSize: 13.5, fontWeight: '800', color: TOKENS.ink },
  selectSub: { fontSize: 11.5, color: TOKENS.muted, marginTop: 2 },
  pickerDrawer: { marginTop: 8, gap: 6 },
  pickerSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 11,
    paddingHorizontal: 11,
    marginTop: 6,
  },
  pickerSearchInput: { flex: 1, paddingVertical: 9, fontSize: 13, color: TOKENS.ink },
  dropdownList: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: TOKENS.white,
  },
  dropdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
  },
  dropdownRowActive: { backgroundColor: TOKENS.mintSoft },
  dropdownText: { fontSize: 13, fontWeight: '700', color: TOKENS.ink },
  dropdownTextActive: { color: TOKENS.forest },
  dropdownSub: { fontSize: 11.5, color: TOKENS.muted, marginTop: 2 },
  emptyDropdown: { padding: 12, fontSize: 12.5, color: TOKENS.muted, textAlign: 'center' },
  addSkuBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: TOKENS.forest,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  addSkuBtnText: { fontSize: 12, fontWeight: '800', color: TOKENS.white },
  addTag: { alignItems: 'flex-end' },
  addTagPrice: { fontSize: 12.5, fontWeight: '800', color: TOKENS.ink },
  addTagPlus: { fontSize: 11, fontWeight: '800', color: TOKENS.brand, marginTop: 1 },
  segmentedRow: {
    flexDirection: 'row',
    backgroundColor: TOKENS.surface,
    borderRadius: 11,
    padding: 3,
    borderWidth: 1,
    borderColor: TOKENS.line,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  segmentBtnActive: { backgroundColor: TOKENS.forest },
  segmentText: { fontSize: 12, fontWeight: '700', color: TOKENS.secondary },
  segmentTextActive: { color: TOKENS.white },
  emptyCartBox: {
    marginTop: 12,
    paddingVertical: 20,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: TOKENS.line,
    alignItems: 'center',
    gap: 4,
  },
  emptyCartText: { fontSize: 13, fontWeight: '800', color: TOKENS.ink, marginTop: 4 },
  emptyCartSub: { fontSize: 11.5, color: TOKENS.muted, textAlign: 'center' },
  lineCard: {
    marginTop: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    gap: 10,
  },
  lineHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  lineName: { fontSize: 13.5, fontWeight: '800', color: TOKENS.ink },
  lineMeta: { fontSize: 11, color: TOKENS.muted, marginTop: 2 },
  trashBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: TOKENS.redSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lineGrid: { flexDirection: 'row', gap: 8 },
  gridCol: { flex: 1 },
  miniLbl: { fontSize: 11, fontWeight: '700', color: TOKENS.muted, marginBottom: 4 },
  miniInput: {
    backgroundColor: TOKENS.white,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 9,
    paddingHorizontal: 8,
    paddingVertical: 7,
    fontSize: 13,
    fontWeight: '700',
    color: TOKENS.ink,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: TOKENS.white,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 9,
    overflow: 'hidden',
  },
  stepBtn: { width: 26, height: 34, alignItems: 'center', justifyContent: 'center' },
  stepInput: {
    flex: 1,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '800',
    color: TOKENS.ink,
    paddingVertical: 4,
  },
  lineFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  gstGrid: { flexDirection: 'row', gap: 4 },
  gstMiniBtn: {
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: TOKENS.line,
    backgroundColor: TOKENS.white,
  },
  gstMiniBtnActive: { backgroundColor: TOKENS.forest, borderColor: TOKENS.forest },
  gstMiniTxt: { fontSize: 11, fontWeight: '700', color: TOKENS.secondary },
  gstMiniTxtActive: { color: TOKENS.white },
  lineTotal: { fontSize: 14.5, fontWeight: '900', color: TOKENS.forest },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  sumLbl: { fontSize: 13, color: TOKENS.secondary },
  sumVal: { fontSize: 13, fontWeight: '700', color: TOKENS.ink },
  sumDivider: { height: 1, backgroundColor: TOKENS.line, marginVertical: 8 },
  grandLbl: { fontSize: 15, fontWeight: '900', color: TOKENS.ink },
  grandVal: { fontSize: 16.5, fontWeight: '900', color: TOKENS.forest },
  stickyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: TOKENS.white,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: TOKENS.line,
    gap: 12,
  },
  stickySub: { fontSize: 11, fontWeight: '700', color: TOKENS.muted },
  stickyTotal: { fontSize: 17, fontWeight: '900', color: TOKENS.ink },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: TOKENS.forest,
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 13,
  },
  submitBtnText: { fontSize: 14, fontWeight: '800', color: TOKENS.white },
  errText: { fontSize: 11.5, color: TOKENS.red, marginTop: 4 },
  successHero: {
    backgroundColor: TOKENS.forest,
    borderRadius: 18,
    padding: 20,
    alignItems: 'center',
    gap: 6,
  },
  successIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  successTitle: { fontSize: 18, fontWeight: '900', color: TOKENS.white },
  successSub: { fontSize: 12.5, color: '#D1FAE5', fontWeight: '600' },
  successAmt: { fontSize: 28, fontWeight: '900', color: TOKENS.white, marginTop: 4 },
  successPillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6, justifyContent: 'center' },
  successPill: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  successPillTxt: { fontSize: 11.5, fontWeight: '700', color: TOKENS.white },
  receiptActionGrid: { flexDirection: 'row', gap: 10, marginTop: 4 },
  receiptActionBtnPrimary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: TOKENS.forest,
    paddingVertical: 12,
    borderRadius: 12,
  },
  receiptActionTxtPrimary: { fontSize: 13.5, fontWeight: '800', color: TOKENS.white },
  receiptActionBtnOutline: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: TOKENS.mintSoft,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    paddingVertical: 12,
    borderRadius: 12,
  },
  receiptActionTxtOutline: { fontSize: 13.5, fontWeight: '800', color: TOKENS.forest },
  waShareBtn: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#16A34A',
    paddingVertical: 13,
    borderRadius: 12,
  },
  waShareTxt: { fontSize: 13.5, fontWeight: '800', color: TOKENS.white },
  billPreviewWrap: {
    marginVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: TOKENS.line,
    backgroundColor: TOKENS.surface,
    overflow: 'hidden',
    height: 180,
  },
  billPreviewImg: { width: '100%', height: '100%' },
  extWaBtn: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
  },
  extWaTxt: { fontSize: 12.5, fontWeight: '700', color: TOKENS.brand },
  receiptFooterRow: { flexDirection: 'row', gap: 10 },
  receiptSecondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: TOKENS.white,
    borderWidth: 1,
    borderColor: TOKENS.line,
    paddingVertical: 12,
    borderRadius: 12,
  },
  receiptSecondaryTxt: { fontSize: 13, fontWeight: '800', color: TOKENS.ink },
  doneLinkBtn: { alignItems: 'center', paddingVertical: 10 },
  doneLinkTxt: { fontSize: 13, fontWeight: '700', color: TOKENS.muted },
});
