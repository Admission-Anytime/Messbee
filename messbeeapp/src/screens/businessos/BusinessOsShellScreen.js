import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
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
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import {
  authService,
  billingService,
  businessOsService,
  commerceService,
  customerService,
  inventoryService,
  notificationService,
  purchaseService,
  reportsService,
  salesService,
  stockTransferService,
  tenantSettingsService,
  warehouseService,
} from '../../services/api';
import { validateForm } from '../../utils/validation';
import BusinessHomeTab from './BusinessHomeTab';
import BusinessOrdersTab from './BusinessOrdersTab';
import BusinessProductsTab from './BusinessProductsTab';
import BusinessMoreTab from './BusinessMoreTab';

const TOKENS = {
  forest: '#0f3d2e',
  ink: '#172a23',
  muted: '#50645a',
  surface: '#f6f8f7',
  line: '#e1e9e4',
  white: '#ffffff',
  mintSoft: '#e8f3ee',
  mintBtn: '#d9f0cb',
  red: '#dc2626',
};

const SUGGESTED_TOOLS = [
  { key: 'quick_bill', label: 'Quick Billing & POS' },
  { key: 'orders', label: 'Order Processing' },
  { key: 'logistics', label: 'Delivery & Logistics' },
  { key: 'payments', label: 'Payments & Khata' },
  { key: 'returns', label: 'Returns & Exchange' },
];

const formatINR = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
};

export default function BusinessOsShellScreen({ navigation }) {
  const [activeTab, setActiveTab] = useState('home'); // 'home' | 'orders' | 'products' | 'more'
  const [productsInitOpts, setProductsInitOpts] = useState({ filter: 'all', bulk: false });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Live workspace data
  const [user, setUser] = useState(null);
  const [settings, setSettings] = useState(null);
  const [warehouses, setWarehouses] = useState([]);
  const [selectedBranch, setSelectedBranch] = useState(null);
  const [products, setProducts] = useState([]);
  const [sales, setSales] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [dashboardStats, setDashboardStats] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [customers, setCustomers] = useState([]);

  // Header & Utility Modals
  const [branchModal, setBranchModal] = useState(false);
  const [searchModal, setSearchModal] = useState(false);
  const [searchQ, setSearchQ] = useState('');
  const [notifModal, setNotifModal] = useState(false);
  const [profileModal, setProfileModal] = useState(false);
  const [shareModal, setShareModal] = useState(false);
  const [quickActionsModal, setQuickActionsModal] = useState(false);
  const [infoModal, setInfoModal] = useState(null); // { title, desc, ctaLabel, onCta, secondaryLabel?, onSecondary? }
  const [returnsModal, setReturnsModal] = useState(false);
  const [industryModal, setIndustryModal] = useState(null);
  const [aiModal, setAiModal] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiReply, setAiReply] = useState(null);
  const [salesReturns, setSalesReturns] = useState([]);

  // Create Branch Modal
  const [createBranchModal, setCreateBranchModal] = useState(false);
  const [brName, setBrName] = useState('');
  const [brCode, setBrCode] = useState('');
  const [brType, setBrType] = useState('branch');
  const [brAddr, setBrAddr] = useState('');
  const [brErrors, setBrErrors] = useState({});
  const [savingBr, setSavingBr] = useState(false);

  // Quick Billing & POS Modal
  const [posModal, setPosModal] = useState(false);
  const [posPartySearch, setPosPartySearch] = useState('');
  const [posCustomer, setPosCustomer] = useState(null);
  const [posLocation, setPosLocation] = useState('Main Warehouse');
  const [posSkuSearch, setPosSkuSearch] = useState('');
  const [posProduct, setPosProduct] = useState(null);
  const [posQty, setPosQty] = useState('1');
  const [posTier, setPosTier] = useState('Retail MRP');
  const [posGst, setPosGst] = useState('0');
  const [posPayMode, setPosPayMode] = useState('UPI');
  const [posErrors, setPosErrors] = useState({});
  const [savingPos, setSavingPos] = useState(false);

  // Add / Edit Product Modal
  const [prodModal, setProdModal] = useState(false);
  const [editingProd, setEditingProd] = useState(null);
  const [prodName, setProdName] = useState('');
  const [prodRetail, setProdRetail] = useState('');
  const [prodWholesale, setProdWholesale] = useState('');
  const [prodDistributor, setProdDistributor] = useState('');
  const [prodSku, setProdSku] = useState('');
  const [prodStock, setProdStock] = useState('');
  const [prodBarcode, setProdBarcode] = useState('');
  const [prodActive, setProdActive] = useState(true);
  const [prodErrors, setProdErrors] = useState({});
  const [savingProd, setSavingProd] = useState(false);

  // Stock & Branch Transfer Modal
  const [transferModal, setTransferModal] = useState(false);
  const [trFrom, setTrFrom] = useState('Main Warehouse');
  const [trTo, setTrTo] = useState('');
  const [trProduct, setTrProduct] = useState(null);
  const [trQty, setTrQty] = useState('1');
  const [trErrors, setTrErrors] = useState({});
  const [savingTr, setSavingTr] = useState(false);

  const loadWorkspace = useCallback(async () => {
    try {
      const [u, s, whs, prods, sls, purs, dash, notifs, custs, pulse, rets] = await Promise.all([
        authService.getCurrentUser(),
        tenantSettingsService.getSettings(),
        warehouseService.getWarehouses(),
        commerceService.getProducts(),
        salesService.getSales('', 1, 50),
        purchaseService.getPurchases(1, 30),
        reportsService.getDashboardStats(),
        notificationService.getNotifications(),
        customerService.getCustomers('', 1, 40),
        businessOsService.getPulse(selectedBranch?._id || null),
        businessOsService.getSalesReturns(),
      ]);
      setUser(u);
      setSettings(s);
      setWarehouses(Array.isArray(whs) ? whs : []);
      setProducts(Array.isArray(prods) ? prods : []);
      setSales(Array.isArray(sls) ? sls : []);
      setPurchases(Array.isArray(purs) ? purs : []);
      setDashboardStats(
        pulse
          ? {
              ...(dash || {}),
              monthlySales: pulse.totalSales ?? dash?.monthlySales,
            }
          : dash
      );
      setNotifications(Array.isArray(notifs) ? notifs : []);
      setCustomers(Array.isArray(custs) ? custs : []);
      setSalesReturns(Array.isArray(rets) ? rets : []);
    } catch (err) {
      console.warn('BusinessOsShell load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadWorkspace();
    }, [loadWorkspace])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadWorkspace();
  }, [loadWorkspace]);

  const businessName = settings?.businessName || user?.companyName || user?.name || 'MessBee Store';
  const userName = user?.name || 'Workspace Admin';
  const initials = String(userName)
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead && !n.read).length,
    [notifications]
  );

  const switchTab = (tab, opts = {}) => {
    if (tab === 'products') {
      setProductsInitOpts({
        filter: opts.initialFilter || 'all',
        bulk: !!opts.initialBulkEdit,
      });
    }
    setActiveTab(tab);
  };

  const openAddProduct = (prod = null) => {
    navigation.navigate('BusinessProductForm', { product: prod || null });
  };

  const handleSaveProduct = async () => {
    const { isValid, errors } = validateForm({
      prodName: { value: prodName, required: true, minLength: 2, label: 'Product Name' },
      prodRetail: { value: prodRetail, required: true, number: true, min: 0, label: 'Retail MRP' },
      prodStock: { value: prodStock, required: true, number: true, min: 0, label: 'Stock Units' },
    });
    setProdErrors(errors);
    if (!isValid) return;

    setSavingProd(true);
    try {
      const payload = {
        name: prodName.trim(),
        price: Number(prodRetail),
        sellingPrice: Number(prodRetail),
        wholesalePrice: prodWholesale ? Number(prodWholesale) : Number(prodRetail),
        distributorPrice: prodDistributor ? Number(prodDistributor) : undefined,
        sku: prodSku.trim(),
        stock: Number(prodStock),
        barcode: prodBarcode.trim(),
        isActive: prodActive,
        status: prodActive ? 'active' : 'inactive',
      };
      if (editingProd) {
        await commerceService.updateProduct(editingProd._id || editingProd.id, payload);
      } else {
        await commerceService.createProduct(payload);
      }
      setProdModal(false);
      Alert.alert('Saved', `${payload.name} saved to catalog.`);
      loadWorkspace();
    } catch (err) {
      Alert.alert('Save Failed', err?.response?.data?.message || err.message || 'Could not save product.');
    } finally {
      setSavingProd(false);
    }
  };

  const handleToggleProductActive = async (prod, nextVal) => {
    try {
      await commerceService.updateProduct(prod._id || prod.id, { isActive: nextVal });
      loadWorkspace();
    } catch (err) {
      Alert.alert('Update Failed', err?.response?.data?.message || err.message);
    }
  };

  const openPosModal = () => {
    navigation.navigate('BusinessQuickBilling');
  };

  const posFilteredCustomers = useMemo(() => {
    const q = posPartySearch.trim().replace(/^@/, '').toLowerCase();
    if (!q) return customers.slice(0, 8);
    return customers
      .filter((c) => {
        const name = String(c.customerName || c.name || '').toLowerCase();
        const mob = String(c.mobile || c.phone || '').toLowerCase();
        return name.includes(q) || mob.includes(q);
      })
      .slice(0, 8);
  }, [customers, posPartySearch]);

  const posFilteredProducts = useMemo(() => {
    const q = posSkuSearch.trim().toLowerCase();
    if (!q) return products.slice(0, 10);
    return products
      .filter((p) => String(p.name || '').toLowerCase().includes(q) || String(p.sku || '').toLowerCase().includes(q))
      .slice(0, 10);
  }, [posSkuSearch, products]);

  const posTotal = useMemo(() => {
    if (!posProduct) return 0;
    const base =
      posTier === 'Wholesale'
        ? Number(posProduct.wholesalePrice ?? posProduct.price ?? posProduct.sellingPrice ?? 0)
        : posTier === 'Distributor'
        ? Number(posProduct.distributorPrice ?? posProduct.wholesalePrice ?? posProduct.price ?? posProduct.sellingPrice ?? 0)
        : Number(posProduct.price ?? posProduct.sellingPrice ?? 0);
    const qty = Math.max(0, Number(posQty || 0));
    const gst = Number(posGst || 0);
    return base * qty * (1 + gst / 100);
  }, [posGst, posProduct, posQty, posTier]);

  const handleCreateQuickBill = async () => {
    const { isValid, errors } = validateForm({
      posQty: { value: posQty, required: true, number: true, min: 1, label: 'Quantity' },
    });
    if (!posProduct) {
      setPosErrors({ ...errors, posProduct: 'Select a product SKU.' });
      return;
    }
    setPosErrors(errors);
    if (!isValid) return;

    setSavingPos(true);
    try {
      const unitPrice =
        posTier === 'Wholesale'
          ? Number(posProduct.wholesalePrice ?? posProduct.price ?? posProduct.sellingPrice ?? 0)
          : posTier === 'Distributor'
          ? Number(posProduct.distributorPrice ?? posProduct.wholesalePrice ?? posProduct.price ?? posProduct.sellingPrice ?? 0)
          : Number(posProduct.price ?? posProduct.sellingPrice ?? 0);
      const qNum = Number(posQty);
      const gNum = Number(posGst || 0);
      const netAmt = unitPrice * qNum;
      const roundedTotal = Math.round(((netAmt + (netAmt * gNum) / 100) + Number.EPSILON) * 100) / 100;
      const paidAmount = posPayMode === 'Khata / B2B' ? 0 : roundedTotal;
      const balanceAmount = Math.max(0, Math.round((roundedTotal - paidAmount + Number.EPSILON) * 100) / 100);
      const selectedWh = warehouses.find((w) => w.name === posLocation);

      let customerId = posCustomer?._id || posCustomer?.id;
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

      const invoiceNumber = `INV-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
      await salesService.createSale({
        ...(customerId ? { customer: customerId } : {}),
        ...(selectedWh?._id || selectedWh?.id ? { warehouse: selectedWh._id || selectedWh.id } : {}),
        invoiceNumber,
        paymentMode: posPayMode,
        paymentStatus: balanceAmount === 0 ? 'paid' : 'unpaid',
        paidAmount,
        balanceAmount,
        grandTotal: roundedTotal,
        products: [
          {
            product: posProduct._id || posProduct.id,
            quantity: qNum,
            sellingPrice: unitPrice,
            discount: 0,
            gst: gNum,
            total: roundedTotal,
          },
        ],
      });
      setPosModal(false);
      Alert.alert('Bill Created', `Quick bill for ${formatINR(roundedTotal)} recorded.`);
      loadWorkspace();
    } catch (err) {
      Alert.alert('Billing Failed', err?.response?.data?.message || err.message || 'Unable to create bill.');
    } finally {
      setSavingPos(false);
    }
  };

  const openTransferModal = () => {
    navigation.navigate('BusinessStockTransfers');
  };

  const handleTransferStock = async () => {
    const { isValid, errors } = validateForm({
      trFrom: { value: trFrom, required: true, minLength: 2, label: 'From Location' },
      trTo: { value: trTo, required: true, minLength: 2, label: 'To Location' },
      trQty: { value: trQty, required: true, number: true, min: 1, label: 'Quantity' },
    });
    if (!trProduct) {
      setTrErrors({ ...errors, trProduct: 'Select a product SKU.' });
      return;
    }
    setTrErrors(errors);
    if (!isValid) return;

    setSavingTr(true);
    try {
      const qtyInt = Math.max(1, Math.round(Number(trQty)));
      const fromWh = warehouses.find(
        (w) => String(w.name || '').trim().toLowerCase() === trFrom.trim().toLowerCase()
      );
      const toWh = warehouses.find(
        (w) => String(w.name || '').trim().toLowerCase() === trTo.trim().toLowerCase()
      );
      const productId = trProduct._id || trProduct.id;

      if (fromWh && toWh && String(fromWh._id) !== String(toWh._id)) {
        const created = await stockTransferService.createTransfer({
          fromWarehouse: fromWh._id,
          toWarehouse: toWh._id,
          items: [{ product: productId, quantity: qtyInt }],
          notes: `Transfer: ${trFrom.trim()} -> ${trTo.trim()} (${qtyInt} units)`,
        });
        const transferId = created?._id || created?.id;
        if (transferId) {
          await stockTransferService.postTransfer(transferId);
        }
      } else {
        const current = Number(trProduct.stock ?? trProduct.currentStock ?? 0);
        const next = Math.max(0, current - qtyInt);
        await inventoryService.adjustStock(
          productId,
          next,
          `Transfer: ${trFrom.trim()} -> ${trTo.trim()} (${qtyInt} units)`
        );
      }
      setTransferModal(false);
      Alert.alert('Transfer Recorded', `${qtyInt} units transferred to ${trTo.trim()}.`);
      loadWorkspace();
    } catch (err) {
      Alert.alert('Transfer Failed', err?.response?.data?.message || err.message || 'Could not transfer stock.');
    } finally {
      setSavingTr(false);
    }
  };

  const handleOpenAppTile = (key) => {
    if (key === 'quick_bill') return openPosModal();
    if (key === 'orders') return switchTab('orders');
    if (key === 'analytics') {
      return navigation.navigate('BusinessAnalytics', { selectedBranch });
    }
    if (key === 'customers') {
      return navigation.navigate('BusinessCustomers');
    }
    if (key === 'network_workspace') {
      return navigation.navigate('BusinessNetworkWorkspace');
    }
    if (key === 'purchase_workflow') {
      return navigation.navigate('BusinessPurchaseWorkflow');
    }
    if (key === 'procurement') {
      return navigation.navigate('BusinessProcurement');
    }
    if (key === 'stock_audit') {
      return navigation.navigate('BusinessStockAudit');
    }
    if (key === 'stock_transfers') {
      return navigation.navigate('BusinessStockTransfers');
    }
    if (key === 'gst_tax') {
      return navigation.navigate('BusinessTaxCompliance');
    }
    if (key === 'accounting') {
      return navigation.navigate('BusinessAccounting');
    }
    if (key === 'catalog_builder') {
      return navigation.navigate('BusinessCatalogShare');
    }
    if (key === 'network_masters') {
      return navigation.navigate('BusinessNetworkDirectory');
    }
    if (key === 'payments') {
      return setInfoModal({
        title: 'Payments & Khata',
        desc: 'Review your live Cash, UPI, and B2B Khata ledger records.',
        ctaLabel: 'Open Payments & Khata',
        onCta: () => {
          setInfoModal(null);
          navigation.navigate('BusinessPaymentsKhata');
        },
        secondaryLabel: 'Open Cashbook Ledger',
        onSecondary: () => {
          setInfoModal(null);
          navigation.navigate('BusinessLedger');
        },
      });
    }
    if (key === 'logistics') {
      return setInfoModal({
        title: 'Delivery & Logistics',
        desc: 'Review active orders ready for dispatch, courier tracking, or branch pickup.',
        ctaLabel: 'Open Logistics Queue',
        onCta: () => {
          setInfoModal(null);
          navigation.navigate('BusinessLogistics');
        },
        secondaryLabel: 'View All Orders',
        onSecondary: () => {
          setInfoModal(null);
          switchTab('orders');
        },
      });
    }
    if (key === 'returns') {
      return setInfoModal({
        title: 'Returns & Exchange',
        desc: 'Review pending customer returns, exchanges, or unpaid invoice actions.',
        ctaLabel: 'Review return cases',
        onCta: () => {
          setInfoModal(null);
          setReturnsModal(true);
        },
        secondaryLabel: 'Open Sales Pipeline',
        onSecondary: () => {
          setInfoModal(null);
          navigation.navigate('BusinessSalesPipeline');
        },
      });
    }
    if (key === 'branches') {
      return setInfoModal({
        title: 'Branch & Team Control',
        desc: 'Switch active warehouse branch, transfer stock, or manage workspace team members.',
        ctaLabel: 'Switch or Create Branch',
        onCta: () => {
          setInfoModal(null);
          setBranchModal(true);
        },
        secondaryLabel: 'Transfer Stock / View Team',
        onSecondary: () => {
          setInfoModal(null);
          navigation.navigate('BusinessProfileOs');
        },
      });
    }
    if (key === 'broadcast') {
      return setInfoModal({
        title: 'Smart Broadcast',
        desc: 'Draft a WhatsApp product broadcast or share your direct catalog link.',
        ctaLabel: 'Draft a broadcast',
        onCta: () => {
          setInfoModal(null);
          setAiPrompt('Draft a new batch broadcast');
          setAiModal(true);
        },
        secondaryLabel: 'Share catalog link',
        onSecondary: () => {
          setInfoModal(null);
          setShareModal(true);
        },
      });
    }
    if (key === 'automation') {
      return setInfoModal({
        title: 'Automation & Feedback',
        desc: 'Review pending customer follow-ups, automation flows, and activity logs.',
        ctaLabel: 'Open Automation & Follow-ups',
        onCta: () => {
          setInfoModal(null);
          navigation.navigate('BusinessAutomationFeedback');
        },
        secondaryLabel: 'Open Customers',
        onSecondary: () => {
          setInfoModal(null);
          navigation.navigate('BusinessCustomers');
        },
      });
    }
  };

  const catalogUrl = `https://messbee.com/store/${encodeURIComponent(
    settings?.businessNetwork?.networkId || 'catalog'
  )}`;

  const handleShareLink = async () => {
    try {
      await Share.share({
        message: `${businessName} — Zero-Commission Direct Catalog:\n${catalogUrl}`,
      });
    } catch (err) {
      console.warn('Share error:', err.message);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Persistent Top Header */}
      <View style={styles.header}>
        <View style={styles.headerRow1}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {navigation.canGoBack() && (
              <TouchableOpacity
                style={styles.iconCircle}
                onPress={() => navigation.goBack()}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="chevron-back" size={18} color={TOKENS.ink} />
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.brandWrap} onPress={() => switchTab('home')}>
              <View style={styles.logoBadge}>
                <Ionicons name="cube" size={16} color={TOKENS.white} />
              </View>
              <Text style={styles.brandText}>MessBee</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.headerIcons}>
            <TouchableOpacity style={styles.iconCircle} onPress={() => setSearchModal(true)}>
              <Ionicons name="search-outline" size={18} color={TOKENS.ink} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconCircle} onPress={() => setNotifModal(true)}>
              <Ionicons name="notifications-outline" size={18} color={TOKENS.ink} />
              {unreadCount > 0 && (
                <View style={styles.notifBadge}>
                  <Text style={styles.notifBadgeText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
                </View>
              )}
            </TouchableOpacity>
            <TouchableOpacity style={styles.avatarCircle} onPress={() => setProfileModal(true)}>
              <Text style={styles.avatarText}>{initials || 'AS'}</Text>
              <View style={styles.onlineDot} />
            </TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity style={styles.branchPill} onPress={() => setBranchModal(true)}>
          <Ionicons name="storefront-outline" size={14} color={TOKENS.forest} />
          <Text style={styles.branchPillText}>
            {selectedBranch ? selectedBranch.name : `All Branches (${warehouses.length})`}
          </Text>
          <Ionicons name="chevron-down" size={14} color={TOKENS.muted} />
          <View style={styles.liveTag}>
            <View style={styles.liveDot} />
            <Text style={styles.liveTagText}>Live</Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* Tab Content */}
      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={TOKENS.forest} />
          <Text style={styles.loaderText}>Loading MessBee Business OS...</Text>
        </View>
      ) : activeTab === 'home' ? (
        <BusinessHomeTab
          refreshing={refreshing}
          onRefresh={onRefresh}
          selectedBranch={selectedBranch}
          warehousesCount={warehouses.length}
          products={products}
          sales={sales}
          purchases={purchases}
          dashboardStats={dashboardStats}
          networkId={settings?.businessNetwork?.networkId || settings?.businessNetwork?.handle || ''}
          onOpenNetworkWorkspace={() => navigation.navigate('BusinessNetworkWorkspace')}
          onSwitchTab={switchTab}
          onOpenShareCatalog={() => setShareModal(true)}
          onOpenQuickBill={openPosModal}
          onOpenAddProduct={() => openAddProduct(null)}
          onOpenTransferStock={openTransferModal}
          onOpenBulkEdit={() => switchTab('products', { initialBulkEdit: true })}
          onOpenEditProduct={(p) => openAddProduct(p)}
          onOpenProductDetails={(p) => navigation.navigate('ProductDetails', { productId: p._id || p.id, product: p })}
          onToggleProductActive={handleToggleProductActive}
          onOpenAppTile={handleOpenAppTile}
          onOpenIndustry={(ind) => setIndustryModal(ind)}
          onOpenAiPartner={async (preset) => {
            const p = preset || '';
            setAiPrompt(p);
            setAiReply(null);
            setAiModal(true);
            setAiLoading(true);
            try {
              const res = await businessOsService.askAiPartner(p, selectedBranch?._id || null);
              setAiReply(res);
            } finally {
              setAiLoading(false);
            }
          }}
        />
      ) : activeTab === 'orders' ? (
        <BusinessOrdersTab
          navigation={navigation}
          refreshing={refreshing}
          onRefresh={onRefresh}
          selectedBranch={selectedBranch}
          sales={sales}
          purchases={purchases}
          onBackHome={() => switchTab('home')}
        />
      ) : activeTab === 'products' ? (
        <BusinessProductsTab
          refreshing={refreshing}
          onRefresh={onRefresh}
          selectedBranch={selectedBranch}
          products={products}
          initialFilter={productsInitOpts.filter}
          initialBulkEdit={productsInitOpts.bulk}
          onBackHome={() => switchTab('home')}
          onOpenAddProduct={() => openAddProduct(null)}
          onOpenTransferStock={openTransferModal}
          onOpenEditProduct={(p) => openAddProduct(p)}
          onOpenProductDetails={(p) => navigation.navigate('ProductDetails', { productId: p._id || p.id, product: p })}
          onToggleProductActive={handleToggleProductActive}
        />
      ) : (
        <BusinessMoreTab
          refreshing={refreshing}
          onRefresh={onRefresh}
          onBackHome={() => switchTab('home')}
          onOpenAppTile={handleOpenAppTile}
        />
      )}

      {/* Persistent 5-item Bottom Navigation */}
      <View style={styles.bottomBar}>
        {[
          { key: 'home', label: 'Home', icon: 'home-outline' },
          { key: 'orders', label: 'Orders', icon: 'cube-outline' },
        ].map((t) => {
          const active = activeTab === t.key;
          return (
            <TouchableOpacity key={t.key} style={styles.navItem} onPress={() => switchTab(t.key)}>
              {active && <View style={styles.activeTopLine} />}
              <Ionicons name={t.icon} size={20} color={active ? TOKENS.forest : TOKENS.muted} />
              <Text style={[styles.navLbl, active && styles.navLblActive]}>{t.label}</Text>
            </TouchableOpacity>
          );
        })}

        <TouchableOpacity style={styles.fabWrap} onPress={() => setQuickActionsModal(true)}>
          <View style={styles.fabBtn}>
            <Ionicons name="add" size={24} color={TOKENS.white} />
          </View>
          <Text style={styles.navLbl}>Quick Bill</Text>
        </TouchableOpacity>

        {[
          { key: 'products', label: 'Products', icon: 'pricetag-outline' },
          { key: 'more', label: 'More', icon: 'grid-outline' },
        ].map((t) => {
          const active = activeTab === t.key;
          return (
            <TouchableOpacity key={t.key} style={styles.navItem} onPress={() => switchTab(t.key)}>
              {active && <View style={styles.activeTopLine} />}
              <Ionicons name={t.icon} size={20} color={active ? TOKENS.forest : TOKENS.muted} />
              <Text style={[styles.navLbl, active && styles.navLblActive]}>{t.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* 1. Switch Branch Modal */}
      <Modal visible={branchModal} transparent animationType="slide" onRequestClose={() => setBranchModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Switch branch or unit</Text>
              <TouchableOpacity onPress={() => setBranchModal(false)}>
                <Ionicons name="close" size={22} color={TOKENS.ink} />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSub}>Choose a consolidated view or focus on one location.</Text>
            <TouchableOpacity
              style={[styles.choiceRow, !selectedBranch && styles.choiceRowActive]}
              onPress={() => {
                setSelectedBranch(null);
                setBranchModal(false);
              }}
            >
              <Text style={styles.choiceTitle}>All Branches ({warehouses.length})</Text>
              <Text style={styles.choiceSub}>Consolidated workspace</Text>
            </TouchableOpacity>
            {warehouses.map((w) => (
              <View key={w._id} style={[styles.choiceRow, selectedBranch?._id === w._id && styles.choiceRowActive, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }]}>
                <TouchableOpacity
                  style={{ flex: 1 }}
                  onPress={() => {
                    setSelectedBranch(w);
                    setBranchModal(false);
                  }}
                >
                  <Text style={styles.choiceTitle}>{w.name}</Text>
                  <Text style={styles.choiceSub}>{w.type || 'Warehouse'} · {w.code || 'LIVE'}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={{ backgroundColor: TOKENS.white, borderWidth: 1, borderColor: TOKENS.line, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 }}
                  onPress={() => {
                    setBranchModal(false);
                    navigation.navigate('BusinessBranchDetail', { warehouseId: w._id, warehouseData: w });
                  }}
                >
                  <Text style={{ fontSize: 11.5, fontWeight: '800', color: TOKENS.forest }}>Stock</Text>
                </TouchableOpacity>
              </View>
            ))}
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => {
                setBranchModal(false);
                setBrName('');
                setBrCode('');
                setBrType('branch');
                setBrAddr('');
                setBrErrors({});
                setCreateBranchModal(true);
              }}
            >
              <Text style={styles.primaryBtnText}>+ Create New Branch / Unit</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* 2. Search Workspace Modal */}
      <Modal visible={searchModal} transparent animationType="slide" onRequestClose={() => setSearchModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Search your workspace</Text>
              <TouchableOpacity onPress={() => setSearchModal(false)}>
                <Ionicons name="close" size={22} color={TOKENS.ink} />
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.input}
              value={searchQ}
              onChangeText={setSearchQ}
              placeholder="Search orders, customers and tools"
            />
            <Text style={styles.sectionCap}>SUGGESTED TOOLS</Text>
            {SUGGESTED_TOOLS.filter((t) => t.label.toLowerCase().includes(searchQ.trim().toLowerCase())).map((t) => (
              <TouchableOpacity
                key={t.key}
                style={styles.choiceRow}
                onPress={() => {
                  setSearchModal(false);
                  handleOpenAppTile(t.key);
                }}
              >
                <Text style={styles.choiceTitle}>{t.label}</Text>
                <Text style={styles.choiceSub}>Tool</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => {
                setSearchModal(false);
                navigation.navigate('BusinessSearch');
              }}
            >
              <Text style={styles.primaryBtnText}>Open Full Global Search</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* 3. Notifications Modal */}
      <Modal visible={notifModal} transparent animationType="slide" onRequestClose={() => setNotifModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Notifications</Text>
              <TouchableOpacity onPress={() => setNotifModal(false)}>
                <Ionicons name="close" size={22} color={TOKENS.ink} />
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <Text style={[styles.modalSub, { marginBottom: 0 }]}>{unreadCount} unread in your workspace</Text>
              <TouchableOpacity
                onPress={async () => {
                  await notificationService.markAllAsRead();
                  loadWorkspace();
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '800', color: TOKENS.forest }}>Mark all as read</Text>
              </TouchableOpacity>
            </View>
            {notifications.length === 0 ? (
              <Text style={styles.choiceSub}>No new notifications right now.</Text>
            ) : (
              notifications.slice(0, 6).map((n, idx) => (
                <TouchableOpacity
                  key={n._id || idx}
                  style={styles.choiceRow}
                  onPress={async () => {
                    if (n._id) await notificationService.markAsRead(n._id);
                    setNotifModal(false);
                    const title = String(n.title || '').toLowerCase();
                    if (title.includes('order')) switchTab('orders');
                    else if (title.includes('customer') || title.includes('follow')) navigation.navigate('BusinessCustomers');
                    else navigation.navigate('BusinessAnalytics', { selectedBranch });
                    loadWorkspace();
                  }}
                >
                  <Text style={styles.choiceTitle}>{n.title || 'Workspace Update'}</Text>
                  <Text style={styles.choiceSub}>{n.message || n.body || 'Tap to review'}</Text>
                </TouchableOpacity>
              ))
            )}
          </View>
        </View>
      </Modal>

      {/* 4. Your Workspace / Profile Modal */}
      <Modal visible={profileModal} transparent animationType="slide" onRequestClose={() => setProfileModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Your workspace</Text>
              <TouchableOpacity onPress={() => setProfileModal(false)}>
                <Ionicons name="close" size={22} color={TOKENS.ink} />
              </TouchableOpacity>
            </View>
            <Text style={styles.choiceTitle}>{userName}</Text>
            <Text style={[styles.choiceSub, { marginBottom: 14 }]}>{businessName} · Active store</Text>
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => {
                setProfileModal(false);
                navigation.navigate('BusinessProfileOs');
              }}
            >
              <Text style={styles.primaryBtnText}>Open Business Profile &amp; Bank</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* 5. Share Direct Catalog Modal */}
      <Modal visible={shareModal} transparent animationType="slide" onRequestClose={() => setShareModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Share direct catalog / store link</Text>
              <TouchableOpacity onPress={() => setShareModal(false)}>
                <Ionicons name="close" size={22} color={TOKENS.ink} />
              </TouchableOpacity>
            </View>
            <TextInput style={styles.input} value={catalogUrl} editable={false} />
            <TouchableOpacity style={styles.primaryBtn} onPress={handleShareLink}>
              <Text style={styles.primaryBtnText}>Share or copy link</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.outlineBtn, { marginTop: 10 }]}
              onPress={() => {
                setShareModal(false);
                navigation.navigate('BusinessDirectCatalog');
              }}
            >
              <Text style={styles.outlineBtnText}>Open live catalog</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.outlineBtn, { marginTop: 8 }]}
              onPress={() => {
                setShareModal(false);
                navigation.navigate('BusinessCatalogShare');
              }}
            >
              <Text style={styles.outlineBtnText}>Open Quote &amp; Catalog Builder</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* 6. Quick Actions Modal */}
      <Modal visible={quickActionsModal} transparent animationType="slide" onRequestClose={() => setQuickActionsModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Quick actions</Text>
              <TouchableOpacity onPress={() => setQuickActionsModal(false)}>
                <Ionicons name="close" size={22} color={TOKENS.ink} />
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              style={styles.choiceRow}
              onPress={() => {
                setQuickActionsModal(false);
                openPosModal();
              }}
            >
              <Text style={styles.choiceTitle}>Create a Quick Bill</Text>
              <Text style={styles.choiceSub}>Fast POS billing with GST &amp; UPI</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.choiceRow}
              onPress={() => {
                setQuickActionsModal(false);
                openAddProduct(null);
              }}
            >
              <Text style={styles.choiceTitle}>Add Product / SKU</Text>
              <Text style={styles.choiceSub}>Add new inventory item with rates</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.choiceRow}
              onPress={() => {
                setQuickActionsModal(false);
                openTransferModal();
              }}
            >
              <Text style={styles.choiceTitle}>Stock &amp; Branch Transfer</Text>
              <Text style={styles.choiceSub}>Move units across branches</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* 7. Quick Billing & POS Modal */}
      <Modal visible={posModal} transparent animationType="slide" onRequestClose={() => setPosModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Quick Billing &amp; POS</Text>
              <TouchableOpacity onPress={() => setPosModal(false)}>
                <Ionicons name="close" size={22} color={TOKENS.ink} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.modalSub}>
                Use a mobile ID to fill in billing details and link the sale to the customer&apos;s ledger.
              </Text>

              <Text style={styles.inputLbl}>Find by mobile number, MessBee ID or name</Text>
              <TextInput
                style={styles.input}
                value={posPartySearch}
                onChangeText={setPosPartySearch}
                placeholder="e.g. 9876543210@messbee"
              />

              <Text style={styles.inputLbl}>Bill to</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 4 }}>
                <TouchableOpacity
                  style={[styles.chip, !posCustomer && styles.chipActive]}
                  onPress={() => setPosCustomer(null)}
                >
                  <Text style={[styles.chipText, !posCustomer && styles.chipTextActive]}>
                    Walk-in / no linked ID
                  </Text>
                </TouchableOpacity>
                {posFilteredCustomers.map((c) => {
                  const cid = c._id || c.id;
                  const active = (posCustomer?._id || posCustomer?.id) === cid;
                  const label = `${c.customerName || c.name || 'Customer'}${c.mobile ? ` · ${c.mobile}` : ''}`;
                  return (
                    <TouchableOpacity
                      key={cid}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setPosCustomer(c)}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={styles.inputLbl}>Billing location</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 4 }}>
                {(warehouses.length > 0 ? warehouses.map((w) => w.name) : ['Main Warehouse']).map((loc) => (
                  <TouchableOpacity
                    key={loc}
                    style={[styles.chip, posLocation === loc && styles.chipActive]}
                    onPress={() => setPosLocation(loc)}
                  >
                    <Text style={[styles.chipText, posLocation === loc && styles.chipTextActive]}>{loc}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <Text style={styles.inputLbl}>Find SKU</Text>
              <TextInput
                style={styles.input}
                value={posSkuSearch}
                onChangeText={setPosSkuSearch}
                placeholder="Search by product or batch"
              />

              <Text style={styles.inputLbl}>SKU</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 4 }}>
                {posFilteredProducts.map((p) => {
                  const active = (posProduct?._id || posProduct?.id) === (p._id || p.id);
                  const avail = Number(p.stock ?? p.currentStock ?? 0);
                  return (
                    <TouchableOpacity
                      key={p._id || p.id}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setPosProduct(p)}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {p.name} · {avail} available
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
              {!!posErrors.posProduct && <Text style={styles.errText}>{posErrors.posProduct}</Text>}

              <Text style={styles.inputLbl}>Quantity</Text>
              <TextInput style={styles.input} value={posQty} onChangeText={setPosQty} keyboardType="numeric" />
              {!!posErrors.posQty && <Text style={styles.errText}>{posErrors.posQty}</Text>}

              <Text style={styles.inputLbl}>Price tier</Text>
              <View style={styles.chipRow}>
                {['Retail MRP', 'Wholesale', 'Distributor'].map((t) => (
                  <TouchableOpacity
                    key={t}
                    style={[styles.chip, posTier === t && styles.chipActive]}
                    onPress={() => setPosTier(t)}
                  >
                    <Text style={[styles.chipText, posTier === t && styles.chipTextActive]}>{t}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLbl}>GST</Text>
              <View style={styles.chipRow}>
                {['0', '5', '12', '18', '28'].map((g) => (
                  <TouchableOpacity
                    key={g}
                    style={[styles.chip, posGst === g && styles.chipActive]}
                    onPress={() => setPosGst(g)}
                  >
                    <Text style={[styles.chipText, posGst === g && styles.chipTextActive]}>
                      {g === '0' ? 'No GST' : `${g}%`}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLbl}>Payment record</Text>
              <View style={styles.chipRow}>
                {['Cash', 'UPI', 'Khata / B2B'].map((m) => (
                  <TouchableOpacity
                    key={m}
                    style={[styles.chip, posPayMode === m && styles.chipActive]}
                    onPress={() => setPosPayMode(m)}
                  >
                    <Text style={[styles.chipText, posPayMode === m && styles.chipTextActive]}>{m}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={{ backgroundColor: TOKENS.surface, borderRadius: 12, padding: 12, marginTop: 14, borderWidth: 1, borderColor: TOKENS.line }}>
                <Text style={{ fontSize: 15, fontWeight: '900', color: TOKENS.ink }}>
                  Bill total: {formatINR(posTotal)}
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.primaryBtn, savingPos && { opacity: 0.7 }]}
                onPress={handleCreateQuickBill}
                disabled={savingPos}
              >
                <Text style={styles.primaryBtnText}>{savingPos ? 'Saving...' : 'Create bill'}</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* 8. Add / Edit Product Modal */}
      <Modal visible={prodModal} transparent animationType="slide" onRequestClose={() => setProdModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>{editingProd ? 'Edit Product / SKU' : 'Add Product / SKU'}</Text>
              <TouchableOpacity onPress={() => setProdModal(false)}>
                <Ionicons name="close" size={22} color={TOKENS.ink} />
              </TouchableOpacity>
            </View>
            <Text style={styles.inputLbl}>Product Name *</Text>
            <TextInput style={styles.input} value={prodName} onChangeText={setProdName} placeholder="e.g. Mustard Oil 15L" />
            {!!prodErrors.prodName && <Text style={styles.errText}>{prodErrors.prodName}</Text>}

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLbl}>Retail MRP (₹) *</Text>
                <TextInput style={styles.input} value={prodRetail} onChangeText={setProdRetail} keyboardType="decimal-pad" />
                {!!prodErrors.prodRetail && <Text style={styles.errText}>{prodErrors.prodRetail}</Text>}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLbl}>Wholesale (₹)</Text>
                <TextInput style={styles.input} value={prodWholesale} onChangeText={setProdWholesale} keyboardType="decimal-pad" />
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLbl}>Distributor (₹)</Text>
                <TextInput style={styles.input} value={prodDistributor} onChangeText={setProdDistributor} keyboardType="decimal-pad" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLbl}>Barcode (optional)</Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <TextInput style={[styles.input, { flex: 1 }]} value={prodBarcode} onChangeText={setProdBarcode} placeholder="Scan or enter" />
                  <TouchableOpacity
                    style={{ backgroundColor: TOKENS.mintSoft, borderRadius: 10, paddingHorizontal: 10, justifyContent: 'center' }}
                    onPress={() => setProdBarcode(`MB${Date.now().toString().slice(-8)}`)}
                  >
                    <Ionicons name="barcode-outline" size={18} color={TOKENS.forest} />
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLbl}>SKU / Batch Code</Text>
                <TextInput style={styles.input} value={prodSku} onChangeText={setProdSku} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.inputLbl}>Stock Units *</Text>
                <TextInput style={styles.input} value={prodStock} onChangeText={setProdStock} keyboardType="numeric" />
                {!!prodErrors.prodStock && <Text style={styles.errText}>{prodErrors.prodStock}</Text>}
              </View>
            </View>

            <View style={styles.switchRow}>
              <Text style={styles.inputLbl}>Active in catalog</Text>
              <Switch value={prodActive} onValueChange={setProdActive} />
            </View>

            <TouchableOpacity
              style={[styles.primaryBtn, savingProd && { opacity: 0.7 }]}
              onPress={handleSaveProduct}
              disabled={savingProd}
            >
              <Text style={styles.primaryBtnText}>
                {savingProd ? 'Saving...' : editingProd ? 'Save product' : 'Add product'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* 9. Stock & Branch Transfer Modal */}
      <Modal visible={transferModal} transparent animationType="slide" onRequestClose={() => setTransferModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Stock &amp; Branch Transfer</Text>
              <TouchableOpacity onPress={() => setTransferModal(false)}>
                <Ionicons name="close" size={22} color={TOKENS.ink} />
              </TouchableOpacity>
            </View>
            <Text style={styles.inputLbl}>From Location *</Text>
            <TextInput style={styles.input} value={trFrom} onChangeText={setTrFrom} />
            {!!trErrors.trFrom && <Text style={styles.errText}>{trErrors.trFrom}</Text>}

            <Text style={styles.inputLbl}>To Location *</Text>
            <TextInput style={styles.input} value={trTo} onChangeText={setTrTo} placeholder="Destination branch" />
            {!!trErrors.trTo && <Text style={styles.errText}>{trErrors.trTo}</Text>}

            <Text style={styles.inputLbl}>Select SKU</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 6 }}>
              {products.slice(0, 10).map((p) => {
                const active = (trProduct?._id || trProduct?.id) === (p._id || p.id);
                return (
                  <TouchableOpacity
                    key={p._id || p.id}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => setTrProduct(p)}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{p.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={styles.inputLbl}>Quantity *</Text>
            <TextInput style={styles.input} value={trQty} onChangeText={setTrQty} keyboardType="numeric" />
            {!!trErrors.trQty && <Text style={styles.errText}>{trErrors.trQty}</Text>}

            <TouchableOpacity
              style={[styles.primaryBtn, savingTr && { opacity: 0.7 }]}
              onPress={handleTransferStock}
              disabled={savingTr}
            >
              <Text style={styles.primaryBtnText}>{savingTr ? 'Transferring...' : 'Transfer stock'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* 10. App Info / Industry / AI Partner Modals */}
      <Modal visible={!!infoModal} transparent animationType="slide" onRequestClose={() => setInfoModal(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>{infoModal?.title}</Text>
              <TouchableOpacity onPress={() => setInfoModal(null)}>
                <Ionicons name="close" size={22} color={TOKENS.ink} />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSub}>{infoModal?.desc}</Text>
            <TouchableOpacity style={styles.primaryBtn} onPress={infoModal?.onCta}>
              <Text style={styles.primaryBtnText}>{infoModal?.ctaLabel}</Text>
            </TouchableOpacity>
            {!!infoModal?.secondaryLabel && (
              <TouchableOpacity
                style={[styles.outlineBtn, { marginTop: 10 }]}
                onPress={infoModal?.onSecondary}
              >
                <Text style={styles.outlineBtnText}>{infoModal?.secondaryLabel}</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>

      {/* Nested Returns & Exchange Cases Modal */}
      <Modal visible={returnsModal} transparent animationType="slide" onRequestClose={() => setReturnsModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Returns &amp; Exchange</Text>
              <TouchableOpacity onPress={() => setReturnsModal(false)}>
                <Ionicons name="close" size={22} color={TOKENS.ink} />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSub}>
              {salesReturns.filter((r) => r.status === 'draft').length} return(s) ·{' '}
              {sales.filter((s) => ['unpaid', 'pending', 'partially_paid', 'partial'].includes(String(s.paymentStatus || '').toLowerCase())).length} pending invoice(s)
            </Text>
            <ScrollView style={{ maxHeight: 340 }}>
              {salesReturns
                .filter((r) => r.status === 'draft')
                .map((r, idx) => (
                  <View key={r._id || `ret-${idx}`} style={styles.choiceRow}>
                    <Text style={styles.choiceTitle}>
                      {r.returnNumber || `RT-${idx + 1}`} · {r.customer?.customerName || 'Return Case'}
                    </Text>
                    <Text style={styles.choiceSub}>
                      {r.reason || 'Return / Exchange'} · {formatINR(r.grandTotal || 0)}
                    </Text>
                    <TouchableOpacity
                      style={[styles.primaryBtn, { marginTop: 8, paddingVertical: 8 }]}
                      onPress={async () => {
                        try {
                          await businessOsService.resolveReturn(r._id);
                          Alert.alert('Resolved', `${r.returnNumber || 'Return'} restocked & resolved.`);
                          loadWorkspace();
                        } catch (err) {
                          Alert.alert('Failed', err?.response?.data?.message || err.message);
                        }
                      }}
                    >
                      <Text style={styles.primaryBtnText}>Mark return resolved</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              {sales
                .filter((s) => ['unpaid', 'pending', 'partially_paid', 'partial'].includes(String(s.paymentStatus || '').toLowerCase()))
                .slice(0, 10)
                .map((s, idx) => (
                  <View key={s._id || idx} style={styles.choiceRow}>
                    <Text style={styles.choiceTitle}>
                      {s.invoiceNumber || `CASE-${idx + 1}`} · {s.customerName || s.customer?.customerName || 'Customer'}
                    </Text>
                    <Text style={styles.choiceSub}>
                      {formatINR(s.grandTotal ?? s.totalAmount ?? 0)} · Action required
                    </Text>
                    <TouchableOpacity
                      style={[styles.primaryBtn, { marginTop: 8, paddingVertical: 8 }]}
                      onPress={async () => {
                        try {
                          await businessOsService.resolveSalePayment(s._id, {
                            amount: Number(s.grandTotal ?? s.totalAmount ?? 0),
                            paymentMode: 'UPI',
                          });
                          Alert.alert('Resolved', `${s.invoiceNumber || 'Case'} marked resolved.`);
                          loadWorkspace();
                        } catch (err) {
                          Alert.alert('Failed', err?.response?.data?.message || err.message);
                        }
                      }}
                    >
                      <Text style={styles.primaryBtnText}>Mark resolved</Text>
                    </TouchableOpacity>
                  </View>
                ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={!!industryModal} transparent animationType="slide" onRequestClose={() => setIndustryModal(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>{industryModal?.title}</Text>
              <TouchableOpacity onPress={() => setIndustryModal(null)}>
                <Ionicons name="close" size={22} color={TOKENS.ink} />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSub}>{industryModal?.sub}</Text>
            <View style={styles.chipRow}>
              {[
                { key: 'quick_bill', label: 'Quick Billing & POS' },
                { key: 'orders', label: 'Order Processing' },
                { key: 'analytics', label: 'Business Analytics' },
                { key: 'automation', label: 'Automation & Feedback' },
              ].map((tool) => (
                <TouchableOpacity
                  key={tool.key}
                  style={styles.chip}
                  onPress={() => {
                    setIndustryModal(null);
                    handleOpenAppTile(tool.key);
                  }}
                >
                  <Text style={styles.chipText}>{tool.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => {
                setIndustryModal(null);
                openPosModal();
              }}
            >
              <Text style={styles.primaryBtnText}>Explore {industryModal?.tool}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Create New Branch / Unit Modal */}
      <Modal visible={createBranchModal} transparent animationType="slide" onRequestClose={() => setCreateBranchModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Create Branch / Unit</Text>
              <TouchableOpacity onPress={() => setCreateBranchModal(false)}>
                <Ionicons name="close" size={22} color={TOKENS.ink} />
              </TouchableOpacity>
            </View>
            <Text style={styles.inputLbl}>Branch Name *</Text>
            <TextInput style={styles.input} value={brName} onChangeText={setBrName} placeholder="e.g. Branch 3 - Rohini" />
            {!!brErrors.brName && <Text style={styles.errText}>{brErrors.brName}</Text>}

            <Text style={styles.inputLbl}>Branch Code *</Text>
            <TextInput style={styles.input} value={brCode} onChangeText={setBrCode} autoCapitalize="characters" placeholder="e.g. BR03" />
            {!!brErrors.brCode && <Text style={styles.errText}>{brErrors.brCode}</Text>}

            <Text style={styles.inputLbl}>Type</Text>
            <View style={styles.chipRow}>
              {['main', 'branch', 'godown', 'store'].map((tp) => (
                <TouchableOpacity
                  key={tp}
                  style={[styles.chip, brType === tp && styles.chipActive]}
                  onPress={() => setBrType(tp)}
                >
                  <Text style={[styles.chipText, brType === tp && styles.chipTextActive]}>{tp.toUpperCase()}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.inputLbl}>Address</Text>
            <TextInput style={styles.input} value={brAddr} onChangeText={setBrAddr} placeholder="City / street address" />

            <TouchableOpacity
              style={[styles.primaryBtn, savingBr && { opacity: 0.7 }]}
              disabled={savingBr}
              onPress={async () => {
                const { isValid, errors } = validateForm({
                  brName: { value: brName, required: true, minLength: 2, label: 'Branch Name' },
                  brCode: { value: brCode, required: true, minLength: 2, label: 'Branch Code' },
                });
                setBrErrors(errors);
                if (!isValid) return;
                setSavingBr(true);
                try {
                  await warehouseService.createWarehouse({
                    name: brName.trim(),
                    code: brCode.trim().toUpperCase(),
                    type: brType,
                    address: brAddr.trim(),
                  });
                  setCreateBranchModal(false);
                  Alert.alert('Branch Created', `${brName.trim()} added to workspace.`);
                  loadWorkspace();
                } catch (err) {
                  Alert.alert('Failed', err?.response?.data?.message || err.message || 'Could not create branch.');
                } finally {
                  setSavingBr(false);
                }
              }}
            >
              <Text style={styles.primaryBtnText}>{savingBr ? 'Creating...' : 'Create Branch'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={aiModal} transparent animationType="slide" onRequestClose={() => setAiModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>MessBee AI Business Partner</Text>
              <TouchableOpacity onPress={() => setAiModal(false)}>
                <Ionicons name="close" size={22} color={TOKENS.ink} />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSub}>
              Live snapshot: {products.length} SKUs, {sales.length} sales, {warehouses.length} branches.
            </Text>
            <View style={styles.chipRow}>
              {[
                'Compare Branch Sales',
                'Low Stock Summary',
                'Draft a new batch broadcast',
                'Khata Receivables',
              ].map((q) => (
                <TouchableOpacity
                  key={q}
                  style={[styles.chip, aiPrompt === q && styles.chipActive]}
                  onPress={async () => {
                    setAiPrompt(q);
                    setAiLoading(true);
                    try {
                      const res = await businessOsService.askAiPartner(q, selectedBranch?._id || null);
                      setAiReply(res);
                    } finally {
                      setAiLoading(false);
                    }
                  }}
                >
                  <Text style={[styles.chipText, aiPrompt === q && styles.chipTextActive]}>{q}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={aiPrompt}
                onChangeText={setAiPrompt}
                placeholder="Ask about branch sales, low stock, or broadcast..."
              />
              <TouchableOpacity
                style={[styles.primaryBtn, { marginTop: 0, paddingHorizontal: 14, justifyContent: 'center' }]}
                disabled={aiLoading}
                onPress={async () => {
                  setAiLoading(true);
                  try {
                    const res = await businessOsService.askAiPartner(aiPrompt, selectedBranch?._id || null);
                    setAiReply(res);
                  } finally {
                    setAiLoading(false);
                  }
                }}
              >
                <Text style={styles.primaryBtnText}>{aiLoading ? '...' : 'Ask'}</Text>
              </TouchableOpacity>
            </View>

            {aiLoading ? (
              <View style={{ paddingVertical: 18, alignItems: 'center' }}>
                <ActivityIndicator size="small" color={TOKENS.forest} />
              </View>
            ) : !!aiReply && (
              <View style={[styles.choiceRow, { marginTop: 10, backgroundColor: TOKENS.mintSoft }]}>
                <Text style={styles.choiceTitle}>{aiReply.headline || 'Live Workspace Insight'}</Text>
                <Text style={styles.choiceSub}>{aiReply.answer}</Text>
              </View>
            )}

            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => {
                const target = aiReply?.recommendedRoute || 'BusinessAnalytics';
                setAiModal(false);
                if (aiPrompt.toLowerCase().includes('broadcast')) {
                  handleShareLink();
                } else {
                  navigation.navigate(target, { selectedBranch });
                }
              }}
            >
              <Text style={styles.primaryBtnText}>
                {aiPrompt.toLowerCase().includes('broadcast') ? 'Share Broadcast Draft' : 'Open Recommended View'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: TOKENS.white },
  header: {
    backgroundColor: TOKENS.white,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
    gap: 10,
  },
  headerRow1: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logoBadge: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: TOKENS.forest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: { fontSize: 18, fontWeight: '900', color: TOKENS.ink },
  headerIcons: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: TOKENS.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: TOKENS.red,
    borderRadius: 999,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  notifBadgeText: { fontSize: 9, fontWeight: '900', color: TOKENS.white },
  avatarCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: TOKENS.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 12.5, fontWeight: '900', color: TOKENS.forest },
  onlineDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#16a34a',
    borderWidth: 1.5,
    borderColor: TOKENS.white,
  },
  branchPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  branchPillText: { fontSize: 12.5, fontWeight: '800', color: TOKENS.ink },
  liveTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: TOKENS.white,
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#16a34a' },
  liveTagText: { fontSize: 10.5, fontWeight: '800', color: TOKENS.forest },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: TOKENS.surface },
  loaderText: { fontSize: 13, color: TOKENS.muted },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
    backgroundColor: TOKENS.white,
    borderTopWidth: 1,
    borderTopColor: TOKENS.line,
    paddingTop: 6,
    paddingBottom: 14,
  },
  navItem: { alignItems: 'center', justifyContent: 'center', flex: 1, paddingTop: 4, gap: 3 },
  activeTopLine: {
    position: 'absolute',
    top: -6,
    width: 28,
    height: 3,
    borderRadius: 2,
    backgroundColor: TOKENS.forest,
  },
  navLbl: { fontSize: 10.5, fontWeight: '700', color: TOKENS.muted },
  navLblActive: { color: TOKENS.forest, fontWeight: '800' },
  fabWrap: { alignItems: 'center', justifyContent: 'center', flex: 1, marginTop: -18, gap: 3 },
  fabBtn: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: TOKENS.forest,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: TOKENS.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 28,
    maxHeight: '88%',
  },
  modalHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: TOKENS.ink },
  modalSub: { fontSize: 12.5, color: TOKENS.muted, marginBottom: 12 },
  sectionCap: { fontSize: 10, fontWeight: '800', color: TOKENS.muted, letterSpacing: 0.7, marginTop: 12, marginBottom: 6 },
  choiceRow: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: TOKENS.line,
    backgroundColor: TOKENS.surface,
    marginBottom: 8,
  },
  choiceRowActive: { borderColor: TOKENS.forest, backgroundColor: TOKENS.mintSoft },
  choiceTitle: { fontSize: 14, fontWeight: '800', color: TOKENS.ink },
  choiceSub: { fontSize: 12, color: TOKENS.muted, marginTop: 2 },
  inputLbl: { fontSize: 12, fontWeight: '700', color: TOKENS.ink, marginBottom: 4, marginTop: 6 },
  input: {
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: TOKENS.ink,
  },
  errText: { fontSize: 11.5, color: TOKENS.red, marginTop: 3 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: TOKENS.line,
    backgroundColor: TOKENS.surface,
    marginRight: 6,
  },
  chipActive: { backgroundColor: TOKENS.forest, borderColor: TOKENS.forest },
  chipText: { fontSize: 12, fontWeight: '700', color: TOKENS.ink },
  chipTextActive: { color: TOKENS.white },
  billTotalText: { fontSize: 16, fontWeight: '900', color: TOKENS.forest, marginTop: 12, marginBottom: 4 },
  primaryBtn: {
    backgroundColor: TOKENS.forest,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 12,
  },
  primaryBtnText: { fontSize: 13.5, fontWeight: '800', color: TOKENS.white },
  outlineBtn: {
    borderWidth: 1,
    borderColor: TOKENS.line,
    backgroundColor: TOKENS.surface,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  outlineBtnText: { fontSize: 13.5, fontWeight: '800', color: TOKENS.ink },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
});
