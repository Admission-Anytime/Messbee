import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import {
  chatService,
  commerceService,
  inventoryService,
  resolveFileUrl,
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
  amber: '#D97706',
  amberSoft: '#FEF3C7',
  red: '#DC2626',
  redSoft: '#FEE2E2',
};

const UNIT_OPTIONS = [
  { code: 'NOS', label: 'Numbers (NOS)' },
  { code: 'PCS', label: 'Pieces (PCS)' },
  { code: 'KGS', label: 'Kilograms (KGS)' },
  { code: 'GMS', label: 'Grams (GMS)' },
  { code: 'LTR', label: 'Litres (LTR)' },
  { code: 'MLT', label: 'Millilitres (MLT)' },
  { code: 'BOX', label: 'Boxes (BOX)' },
  { code: 'CTN', label: 'Cartons (CTN)' },
  { code: 'PAC', label: 'Packs (PAC)' },
  { code: 'BAG', label: 'Bags (BAG)' },
  { code: 'BTL', label: 'Bottles (BTL)' },
  { code: 'SET', label: 'Sets (SET)' },
  { code: 'DOZ', label: 'Dozens (DOZ)' },
  { code: 'MTR', label: 'Metres (MTR)' },
  { code: 'SQF', label: 'Sq. Feet (SQF)' },
];

const GST_SLABS = ['0', '5', '12', '18', '28'];

const toStr = (v, fallback = '') =>
  v !== undefined && v !== null && v !== '' ? String(v) : fallback;

const toOptNum = (v) => {
  const s = String(v ?? '').trim();
  if (!s) return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
};

export default function BusinessProductFormScreen({ navigation, route }) {
  const editingProd = route.params?.product || null;
  const isEditing = Boolean(editingProd?._id || editingProd?.id);

  // Master pickers data
  const [loadingMasters, setLoadingMasters] = useState(true);
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);

  // Dropdown open flags
  const [catPickerOpen, setCatPickerOpen] = useState(false);
  const [unitPickerOpen, setUnitPickerOpen] = useState(false);
  const [whPickerOpen, setWhPickerOpen] = useState(false);
  const [supPickerOpen, setSupPickerOpen] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Section 1: Identity & Catalog Status
  const [name, setName] = useState(editingProd?.name || '');
  const [sku, setSku] = useState(editingProd?.sku || '');
  const [barcode, setBarcode] = useState(editingProd?.barcode || '');
  const [category, setCategory] = useState(
    typeof editingProd?.category === 'object'
      ? editingProd.category?.name || ''
      : editingProd?.category || ''
  );
  const [stockGroup, setStockGroup] = useState(editingProd?.stockGroup || 'Primary');
  const [brand, setBrand] = useState(editingProd?.brand || '');
  const [unit, setUnit] = useState(editingProd?.unit || 'NOS');
  const [productImage, setProductImage] = useState(editingProd?.productImage || '');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [isActive, setIsActive] = useState(
    editingProd ? editingProd.status !== 'inactive' && editingProd.isActive !== false : true
  );
  const [shopPublished, setShopPublished] = useState(
    editingProd ? editingProd.shop !== false : true
  );

  // Section 2: Pricing & GST Tax
  const [purchasePrice, setPurchasePrice] = useState(toStr(editingProd?.purchasePrice));
  const [sellingPrice, setSellingPrice] = useState(
    toStr(editingProd?.sellingPrice ?? editingProd?.price)
  );
  const [mrp, setMrp] = useState(toStr(editingProd?.mrp));
  const [wholesalePrice, setWholesalePrice] = useState(toStr(editingProd?.wholesalePrice));
  const [distributorPrice, setDistributorPrice] = useState(toStr(editingProd?.distributorPrice));
  const [gstPercentage, setGstPercentage] = useState(
    toStr(editingProd?.gstPercentage ?? editingProd?.gst, '18')
  );
  const [hsnCode, setHsnCode] = useState(editingProd?.hsnCode || '');

  // Section 3: Stock, Branch & Replenishment
  const [selectedWarehouseId, setSelectedWarehouseId] = useState('');
  const [currentStock, setCurrentStock] = useState(
    toStr(editingProd?.currentStock ?? editingProd?.stock, '0')
  );
  const [minimumStock, setMinimumStock] = useState(toStr(editingProd?.minimumStock, '10'));
  const [goalStock, setGoalStock] = useState(toStr(editingProd?.goal));
  const [safetyStock, setSafetyStock] = useState(toStr(editingProd?.safetyStock));
  const [rackBin, setRackBin] = useState(editingProd?.rackBin || '');

  // Section 4: Supplier, Batch/Serial, Manufacturer & Dimensions
  const [preferredSupplierId, setPreferredSupplierId] = useState(
    typeof editingProd?.preferredSupplier === 'object'
      ? editingProd.preferredSupplier?._id || ''
      : editingProd?.preferredSupplier || ''
  );
  const [supplierSku, setSupplierSku] = useState(editingProd?.supplierSku || '');
  const [leadTimeDays, setLeadTimeDays] = useState(toStr(editingProd?.leadTimeDays));
  const [minimumOrderQty, setMinimumOrderQty] = useState(toStr(editingProd?.minimumOrderQty));
  const [packSize, setPackSize] = useState(toStr(editingProd?.packSize));
  const [trackBatch, setTrackBatch] = useState(Boolean(editingProd?.trackBatch));
  const [trackExpiry, setTrackExpiry] = useState(Boolean(editingProd?.trackExpiry));
  const [trackSerial, setTrackSerial] = useState(Boolean(editingProd?.trackSerial));
  const [warrantyMonths, setWarrantyMonths] = useState(toStr(editingProd?.warrantyMonths));
  const [shelfLifeDays, setShelfLifeDays] = useState(toStr(editingProd?.shelfLifeDays));
  const [alias, setAlias] = useState(editingProd?.alias || '');
  const [manufacturer, setManufacturer] = useState(editingProd?.manufacturer || '');
  const [modelNumber, setModelNumber] = useState(editingProd?.modelNumber || '');
  const [partNumber, setPartNumber] = useState(editingProd?.partNumber || '');
  const [countryOfOrigin, setCountryOfOrigin] = useState(editingProd?.countryOfOrigin || '');
  const [netWeightKg, setNetWeightKg] = useState(toStr(editingProd?.netWeightKg));
  const [grossWeightKg, setGrossWeightKg] = useState(toStr(editingProd?.grossWeightKg));
  const [lengthCm, setLengthCm] = useState(toStr(editingProd?.lengthCm));
  const [widthCm, setWidthCm] = useState(toStr(editingProd?.widthCm));
  const [heightCm, setHeightCm] = useState(toStr(editingProd?.heightCm));

  // Section 5: Description
  const [description, setDescription] = useState(editingProd?.description || '');

  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const loadMasters = useCallback(async () => {
    try {
      const [cats, sups, whs] = await Promise.all([
        commerceService.getCategories().catch(() => []),
        supplierService.getSuppliers('').catch(() => []),
        warehouseService.getWarehouses().catch(() => []),
      ]);
      const catNames = (Array.isArray(cats) ? cats : [])
        .map((c) => (typeof c === 'string' ? c : c?.name))
        .filter(Boolean);
      setCategories(catNames);
      setSuppliers(Array.isArray(sups) ? sups : []);
      const whList = Array.isArray(whs) ? whs : [];
      setWarehouses(whList);
      if (whList.length > 0) {
        setSelectedWarehouseId((prev) => prev || whList[0]._id || whList[0].id || '');
      }
    } finally {
      setLoadingMasters(false);
    }
  }, []);

  useEffect(() => {
    loadMasters();
  }, [loadMasters]);

  const marginSummary = useMemo(() => {
    const sell = Number(sellingPrice || 0);
    const cost = Number(purchasePrice || 0);
    const gst = Number(gstPercentage || 0);
    const profit = sell - cost;
    const marginPct = sell > 0 && purchasePrice.trim() ? ((profit / sell) * 100).toFixed(1) : null;
    const priceInclGst = sell * (1 + gst / 100);
    return { sell, cost, profit, marginPct, priceInclGst };
  }, [gstPercentage, purchasePrice, sellingPrice]);

  const selectedWarehouse = useMemo(
    () => warehouses.find((w) => (w._id || w.id) === selectedWarehouseId) || warehouses[0] || null,
    [selectedWarehouseId, warehouses]
  );

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => (s._id || s.id) === preferredSupplierId) || null,
    [preferredSupplierId, suppliers]
  );

  const handleAutoSku = () => {
    const prefix = (name.trim().replace(/[^a-zA-Z0-9]/g, '').slice(0, 3) || 'PRD').toUpperCase();
    setSku(`${prefix}-${Date.now().toString().slice(-4)}`);
  };

  const handleAutoBarcode = () => {
    setBarcode(`MB${Date.now().toString().slice(-10)}`);
  };

  const handlePickImage = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Required', 'Gallery permission is needed to attach a product image.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });
      if (!res.canceled && res.assets?.[0]) {
        const asset = res.assets[0];
        setUploadingImg(true);
        try {
          const uploadRes = await chatService.uploadFile(asset);
          if (uploadRes?.fileUrl) {
            setProductImage(uploadRes.fileUrl);
          } else {
            Alert.alert('Upload Failed', 'Image server did not return a hosted URL.');
          }
        } catch (err) {
          Alert.alert('Upload Failed', err?.response?.data?.message || 'Could not upload image.');
        } finally {
          setUploadingImg(false);
        }
      }
    } catch (err) {
      Alert.alert('Image Error', err.message || 'Could not pick product image.');
    }
  };

  const handleSaveProduct = async () => {
    const { isValid, errors: formErrors } = validateForm({
      name: { value: name, required: true, minLength: 2, label: 'Product Name' },
      sellingPrice: { value: sellingPrice, required: true, number: true, min: 0, label: 'Selling Price' },
      purchasePrice: { value: purchasePrice, number: true, min: 0, label: 'Purchase Price' },
      mrp: { value: mrp, number: true, min: 0, label: 'MRP' },
      wholesalePrice: { value: wholesalePrice, number: true, min: 0, label: 'Wholesale Rate' },
      distributorPrice: { value: distributorPrice, number: true, min: 0, label: 'Distributor Rate' },
      gstPercentage: { value: gstPercentage, number: true, min: 0, max: 100, label: 'GST %' },
      currentStock: { value: currentStock, required: true, number: true, min: 0, label: 'Stock Quantity' },
      minimumStock: { value: minimumStock, number: true, min: 0, label: 'Minimum Stock' },
    });

    const extraErrors = { ...formErrors };
    if (packSize.trim() && (!Number.isFinite(Number(packSize)) || Number(packSize) <= 0)) {
      extraErrors.packSize = 'Order multiple must be greater than 0.';
    }
    if (leadTimeDays.trim() && !Number.isInteger(Number(leadTimeDays))) {
      extraErrors.leadTimeDays = 'Lead time must be a whole number of days.';
    }
    if (warrantyMonths.trim() && !Number.isInteger(Number(warrantyMonths))) {
      extraErrors.warrantyMonths = 'Warranty must be a whole number of months.';
    }
    if (shelfLifeDays.trim() && !Number.isInteger(Number(shelfLifeDays))) {
      extraErrors.shelfLifeDays = 'Shelf life must be a whole number of days.';
    }

    setErrors(extraErrors);
    if (!isValid || Object.keys(extraErrors).length > 0) {
      if (
        extraErrors.packSize ||
        extraErrors.leadTimeDays ||
        extraErrors.warrantyMonths ||
        extraErrors.shelfLifeDays
      ) {
        setShowAdvanced(true);
      }
      return;
    }

    const hostedImgUrl =
      productImage && /^https?:\/\//i.test(productImage.trim())
        ? productImage.trim()
        : undefined;

    const payload = {
      name: name.trim(),
      sku: sku.trim() || undefined,
      barcode: barcode.trim() || undefined,
      category: category.trim(),
      stockGroup: stockGroup.trim() || 'Primary',
      brand: brand.trim() || undefined,
      unit: unit || 'NOS',
      sellingPrice: Number(sellingPrice),
      price: Number(sellingPrice),
      purchasePrice: purchasePrice.trim() ? Number(purchasePrice) : 0,
      mrp: toOptNum(mrp),
      wholesalePrice: toOptNum(wholesalePrice),
      distributorPrice: toOptNum(distributorPrice),
      gstPercentage: gstPercentage.trim() ? Number(gstPercentage) : 18,
      hsnCode: hsnCode.trim(),
      minimumStock: minimumStock.trim() ? Number(minimumStock) : 10,
      goal: toOptNum(goalStock),
      safetyStock: toOptNum(safetyStock),
      rackBin: rackBin.trim(),
      preferredSupplier: preferredSupplierId || undefined,
      supplierSku: supplierSku.trim() || undefined,
      leadTimeDays: toOptNum(leadTimeDays),
      minimumOrderQty: toOptNum(minimumOrderQty),
      packSize: toOptNum(packSize),
      warrantyMonths: toOptNum(warrantyMonths),
      shelfLifeDays: toOptNum(shelfLifeDays),
      trackBatch,
      trackExpiry,
      trackSerial,
      alias: alias.trim() || undefined,
      manufacturer: manufacturer.trim() || undefined,
      modelNumber: modelNumber.trim() || undefined,
      partNumber: partNumber.trim() || undefined,
      countryOfOrigin: countryOfOrigin.trim() || undefined,
      netWeightKg: toOptNum(netWeightKg),
      grossWeightKg: toOptNum(grossWeightKg),
      lengthCm: toOptNum(lengthCm),
      widthCm: toOptNum(widthCm),
      heightCm: toOptNum(heightCm),
      description: description.trim(),
      productImage: hostedImgUrl,
      status: isActive ? 'active' : 'inactive',
      isActive,
      shop: isActive ? shopPublished : false,
    };

    if (!isEditing) {
      payload.currentStock = Number(currentStock || 0);
      payload.stock = Number(currentStock || 0);
      if (selectedWarehouse?._id || selectedWarehouse?.id) {
        payload.warehouse = selectedWarehouse._id || selectedWarehouse.id;
      }
    }

    setSaving(true);
    try {
      const prodId = editingProd?._id || editingProd?.id;
      if (isEditing && prodId) {
        await commerceService.updateProduct(prodId, payload);
        const origStock = Number(editingProd?.currentStock ?? editingProd?.stock ?? 0);
        const nextStock = Number(currentStock || 0);
        if (nextStock !== origStock) {
          await inventoryService.adjustStock(
            prodId,
            nextStock,
            `Stock updated via Product Master (${origStock} -> ${nextStock})`
          );
        }
        Alert.alert('Product Updated', `"${payload.name}" saved to Inventory Master.`, [
          { text: 'OK', onPress: () => navigation.goBack() },
        ]);
      } else {
        await commerceService.createProduct(payload);
        Alert.alert('Product Created', `"${payload.name}" added to catalog & stock ledger.`, [
          { text: 'OK', onPress: () => navigation.goBack() },
        ]);
      }
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err?.response?.data?.message || err.message || 'Could not save product.'
      );
    } finally {
      setSaving(false);
    }
  };

  const previewUri = resolveFileUrl(productImage);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>INVENTORY &amp; SKU MASTER</Text>
          <Text style={styles.headerTitle}>{isEditing ? 'Edit Product / SKU' : 'Add New Product'}</Text>
        </View>
        {loadingMasters && <ActivityIndicator size="small" color={COLORS.brand} />}
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* SECTION 1: IDENTITY & CLASSIFICATION */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>1. Product Identity &amp; Classification</Text>

            <View style={styles.imageRow}>
              <TouchableOpacity style={styles.imagePickerBox} onPress={handlePickImage}>
                {uploadingImg ? (
                  <ActivityIndicator color={COLORS.brand} />
                ) : previewUri ? (
                  <Image source={{ uri: previewUri }} style={styles.imagePreview} />
                ) : (
                  <Ionicons name="camera-outline" size={24} color={COLORS.brand} />
                )}
              </TouchableOpacity>
              <View style={{ flex: 1 }}>
                <Text style={styles.imageTitle}>Product Photo</Text>
                <Text style={styles.imageSub}>Tap icon to upload catalog thumbnail</Text>
                {!!productImage && (
                  <TouchableOpacity onPress={() => setProductImage('')}>
                    <Text style={styles.removeImgLink}>Remove image</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            <Text style={styles.label}>Product Name *</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="e.g. Mustard Oil 15L Tin"
              placeholderTextColor={COLORS.muted}
            />
            {!!errors.name && <Text style={styles.errText}>{errors.name}</Text>}

            <View style={styles.twoCol}>
              <View style={styles.colHalf}>
                <View style={styles.labelRow}>
                  <Text style={styles.label}>SKU Code</Text>
                  <TouchableOpacity onPress={handleAutoSku}>
                    <Text style={styles.inlineLink}>Auto</Text>
                  </TouchableOpacity>
                </View>
                <TextInput
                  style={styles.input}
                  value={sku}
                  onChangeText={setSku}
                  placeholder="Auto-generated if empty"
                  placeholderTextColor={COLORS.muted}
                />
              </View>
              <View style={styles.colHalf}>
                <View style={styles.labelRow}>
                  <Text style={styles.label}>Barcode / EAN</Text>
                  <TouchableOpacity onPress={handleAutoBarcode}>
                    <Text style={styles.inlineLink}>Generate</Text>
                  </TouchableOpacity>
                </View>
                <TextInput
                  style={styles.input}
                  value={barcode}
                  onChangeText={setBarcode}
                  placeholder="Scan or generate"
                  placeholderTextColor={COLORS.muted}
                />
              </View>
            </View>

            <View style={styles.twoCol}>
              <View style={styles.colHalf}>
                <Text style={styles.label}>Category</Text>
                <TouchableOpacity
                  style={styles.selectBox}
                  onPress={() => setCatPickerOpen((v) => !v)}
                >
                  <Text style={styles.selectVal} numberOfLines={1}>
                    {category || 'Select / Type'}
                  </Text>
                  <Ionicons name={catPickerOpen ? 'chevron-up' : 'chevron-down'} size={16} color={COLORS.muted} />
                </TouchableOpacity>
              </View>
              <View style={styles.colHalf}>
                <Text style={styles.label}>Unit (UoM)</Text>
                <TouchableOpacity
                  style={styles.selectBox}
                  onPress={() => setUnitPickerOpen((v) => !v)}
                >
                  <Text style={styles.selectVal} numberOfLines={1}>
                    {unit || 'NOS'}
                  </Text>
                  <Ionicons name={unitPickerOpen ? 'chevron-up' : 'chevron-down'} size={16} color={COLORS.muted} />
                </TouchableOpacity>
              </View>
            </View>

            {catPickerOpen && (
              <View style={styles.dropdownList}>
                <TextInput
                  style={styles.dropdownInput}
                  value={category}
                  onChangeText={setCategory}
                  placeholder="Type custom category or pick below..."
                  placeholderTextColor={COLORS.muted}
                />
                {categories.map((c) => (
                  <TouchableOpacity
                    key={c}
                    style={[styles.dropdownRow, category === c && styles.dropdownRowActive]}
                    onPress={() => {
                      setCategory(c);
                      setCatPickerOpen(false);
                    }}
                  >
                    <Text style={styles.dropdownText}>{c}</Text>
                    {category === c && <Ionicons name="checkmark" size={16} color={COLORS.brand} />}
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {unitPickerOpen && (
              <View style={styles.dropdownList}>
                {UNIT_OPTIONS.map((u) => (
                  <TouchableOpacity
                    key={u.code}
                    style={[styles.dropdownRow, unit === u.code && styles.dropdownRowActive]}
                    onPress={() => {
                      setUnit(u.code);
                      setUnitPickerOpen(false);
                    }}
                  >
                    <Text style={styles.dropdownText}>{u.label}</Text>
                    {unit === u.code && <Ionicons name="checkmark" size={16} color={COLORS.brand} />}
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <View style={styles.twoCol}>
              <View style={styles.colHalf}>
                <Text style={styles.label}>Brand / Company</Text>
                <TextInput
                  style={styles.input}
                  value={brand}
                  onChangeText={setBrand}
                  placeholder="e.g. Fortune"
                  placeholderTextColor={COLORS.muted}
                />
              </View>
              <View style={styles.colHalf}>
                <Text style={styles.label}>Stock Group</Text>
                <TextInput
                  style={styles.input}
                  value={stockGroup}
                  onChangeText={setStockGroup}
                  placeholder="Primary"
                  placeholderTextColor={COLORS.muted}
                />
              </View>
            </View>

            <View style={styles.switchList}>
              <View style={styles.switchRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchTitle}>Active SKU</Text>
                  <Text style={styles.switchSub}>Available for billing and inventory transactions</Text>
                </View>
                <Switch
                  value={isActive}
                  onValueChange={setIsActive}
                  trackColor={{ false: '#CBD5E1', true: '#135D3E' }}
                />
              </View>
              <View style={[styles.switchRow, { borderBottomWidth: 0 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchTitle}>List in Direct Catalog / Shop</Text>
                  <Text style={styles.switchSub}>Show item on MessBee storefront &amp; catalog share</Text>
                </View>
                <Switch
                  value={shopPublished}
                  onValueChange={setShopPublished}
                  trackColor={{ false: '#CBD5E1', true: '#135D3E' }}
                />
              </View>
            </View>
          </View>

          {/* SECTION 2: MULTI-TIER PRICING & GST */}
          <View style={styles.card}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>2. Pricing Tiers &amp; GST Tax</Text>
              {marginSummary.marginPct !== null && (
                <View
                  style={[
                    styles.marginBadge,
                    { backgroundColor: marginSummary.profit >= 0 ? COLORS.brandSoft : COLORS.redSoft },
                  ]}
                >
                  <Text
                    style={[
                      styles.marginBadgeTxt,
                      { color: marginSummary.profit >= 0 ? COLORS.brand : COLORS.red },
                    ]}
                  >
                    {marginSummary.marginPct}% margin
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.twoCol}>
              <View style={styles.colHalf}>
                <Text style={styles.label}>Purchase / Cost (₹)</Text>
                <TextInput
                  style={styles.input}
                  value={purchasePrice}
                  onChangeText={setPurchasePrice}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                  placeholderTextColor={COLORS.muted}
                />
                {!!errors.purchasePrice && <Text style={styles.errText}>{errors.purchasePrice}</Text>}
              </View>
              <View style={styles.colHalf}>
                <Text style={styles.label}>Retail Selling Price (₹) *</Text>
                <TextInput
                  style={styles.input}
                  value={sellingPrice}
                  onChangeText={setSellingPrice}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                  placeholderTextColor={COLORS.muted}
                />
                {!!errors.sellingPrice && <Text style={styles.errText}>{errors.sellingPrice}</Text>}
              </View>
            </View>

            <View style={styles.twoCol}>
              <View style={styles.colHalf}>
                <Text style={styles.label}>MRP (₹)</Text>
                <TextInput
                  style={styles.input}
                  value={mrp}
                  onChangeText={setMrp}
                  keyboardType="decimal-pad"
                  placeholder="Printed MRP"
                  placeholderTextColor={COLORS.muted}
                />
                {!!errors.mrp && <Text style={styles.errText}>{errors.mrp}</Text>}
              </View>
              <View style={styles.colHalf}>
                <Text style={styles.label}>Wholesale Rate (₹)</Text>
                <TextInput
                  style={styles.input}
                  value={wholesalePrice}
                  onChangeText={setWholesalePrice}
                  keyboardType="decimal-pad"
                  placeholder="B2B rate"
                  placeholderTextColor={COLORS.muted}
                />
                {!!errors.wholesalePrice && <Text style={styles.errText}>{errors.wholesalePrice}</Text>}
              </View>
            </View>

            <View style={styles.twoCol}>
              <View style={styles.colHalf}>
                <Text style={styles.label}>Distributor Rate (₹)</Text>
                <TextInput
                  style={styles.input}
                  value={distributorPrice}
                  onChangeText={setDistributorPrice}
                  keyboardType="decimal-pad"
                  placeholder="Super stockist"
                  placeholderTextColor={COLORS.muted}
                />
                {!!errors.distributorPrice && <Text style={styles.errText}>{errors.distributorPrice}</Text>}
              </View>
              <View style={styles.colHalf}>
                <Text style={styles.label}>HSN / SAC Code</Text>
                <TextInput
                  style={styles.input}
                  value={hsnCode}
                  onChangeText={setHsnCode}
                  placeholder="e.g. 1514"
                  placeholderTextColor={COLORS.muted}
                />
              </View>
            </View>

            <Text style={styles.label}>GST Tax Slab %</Text>
            <View style={styles.segmentedRow}>
              {GST_SLABS.map((slab) => {
                const active = gstPercentage === slab;
                return (
                  <TouchableOpacity
                    key={slab}
                    style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                    onPress={() => setGstPercentage(slab)}
                  >
                    <Text style={[styles.segmentTxt, active && styles.segmentTxtActive]}>
                      {slab === '0' ? '0%' : `${slab}%`}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {marginSummary.sell > 0 && (
              <Text style={styles.taxHint}>
                With {gstPercentage || 0}% GST: ₹{marginSummary.priceInclGst.toFixed(2)} per {unit || 'NOS'}
              </Text>
            )}
          </View>

          {/* SECTION 3: STOCK & REPLENISHMENT */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>3. Stock, Warehouse &amp; Reorder Levels</Text>

            {!isEditing && warehouses.length > 0 && (
              <>
                <Text style={styles.label}>Opening Stock Warehouse / Branch</Text>
                <TouchableOpacity
                  style={styles.selectBox}
                  onPress={() => setWhPickerOpen((v) => !v)}
                >
                  <Text style={styles.selectVal}>{selectedWarehouse?.name || 'Main Warehouse'}</Text>
                  <Ionicons name={whPickerOpen ? 'chevron-up' : 'chevron-down'} size={16} color={COLORS.muted} />
                </TouchableOpacity>
                {whPickerOpen && (
                  <View style={styles.dropdownList}>
                    {warehouses.map((w) => {
                      const wid = w._id || w.id;
                      const active = (selectedWarehouse?._id || selectedWarehouse?.id) === wid;
                      return (
                        <TouchableOpacity
                          key={wid}
                          style={[styles.dropdownRow, active && styles.dropdownRowActive]}
                          onPress={() => {
                            setSelectedWarehouseId(wid);
                            setWhPickerOpen(false);
                          }}
                        >
                          <Text style={styles.dropdownText}>{w.name}</Text>
                          {active && <Ionicons name="checkmark" size={16} color={COLORS.brand} />}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </>
            )}

            <View style={styles.twoCol}>
              <View style={styles.colHalf}>
                <Text style={styles.label}>{isEditing ? 'Current Stock' : 'Opening Stock *'}</Text>
                <TextInput
                  style={styles.input}
                  value={currentStock}
                  onChangeText={setCurrentStock}
                  keyboardType="decimal-pad"
                />
                {!!errors.currentStock && <Text style={styles.errText}>{errors.currentStock}</Text>}
              </View>
              <View style={styles.colHalf}>
                <Text style={styles.label}>Low-Stock Alert Qty</Text>
                <TextInput
                  style={styles.input}
                  value={minimumStock}
                  onChangeText={setMinimumStock}
                  keyboardType="decimal-pad"
                />
                {!!errors.minimumStock && <Text style={styles.errText}>{errors.minimumStock}</Text>}
              </View>
            </View>

            <View style={styles.twoCol}>
              <View style={styles.colHalf}>
                <Text style={styles.label}>Safety Stock</Text>
                <TextInput
                  style={styles.input}
                  value={safetyStock}
                  onChangeText={setSafetyStock}
                  keyboardType="decimal-pad"
                  placeholder="Buffer units"
                  placeholderTextColor={COLORS.muted}
                />
              </View>
              <View style={styles.colHalf}>
                <Text style={styles.label}>Target / Goal Stock</Text>
                <TextInput
                  style={styles.input}
                  value={goalStock}
                  onChangeText={setGoalStock}
                  keyboardType="decimal-pad"
                  placeholder="Max capacity"
                  placeholderTextColor={COLORS.muted}
                />
              </View>
            </View>

            <Text style={styles.label}>Godown Rack / Bin Location</Text>
            <TextInput
              style={styles.input}
              value={rackBin}
              onChangeText={setRackBin}
              placeholder="e.g. Rack A2 - Shelf 4"
              placeholderTextColor={COLORS.muted}
            />
          </View>

          {/* SECTION 4: COLLAPSIBLE INDUSTRY OPTIONS */}
          <View style={styles.card}>
            <TouchableOpacity
              style={styles.advancedHead}
              onPress={() => setShowAdvanced((v) => !v)}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.sectionTitle}>4. Supplier, Batch/Serial &amp; Specs</Text>
                <Text style={styles.switchSub}>
                  Preferred supplier, MOQ, batch/expiry/serial tracking, warranty &amp; weight
                </Text>
              </View>
              <View style={styles.expandBadge}>
                <Text style={styles.expandBadgeTxt}>{showAdvanced ? 'Hide' : 'More Options'}</Text>
                <Ionicons
                  name={showAdvanced ? 'chevron-up' : 'chevron-down'}
                  size={15}
                  color={COLORS.brand}
                />
              </View>
            </TouchableOpacity>

            {showAdvanced && (
              <View style={styles.advancedBody}>
                <Text style={styles.label}>Preferred Supplier</Text>
                <TouchableOpacity
                  style={styles.selectBox}
                  onPress={() => setSupPickerOpen((v) => !v)}
                >
                  <Text style={styles.selectVal} numberOfLines={1}>
                    {selectedSupplier?.companyName || 'None selected'}
                  </Text>
                  <Ionicons name={supPickerOpen ? 'chevron-up' : 'chevron-down'} size={16} color={COLORS.muted} />
                </TouchableOpacity>
                {supPickerOpen && (
                  <View style={styles.dropdownList}>
                    <TouchableOpacity
                      style={[styles.dropdownRow, !preferredSupplierId && styles.dropdownRowActive]}
                      onPress={() => {
                        setPreferredSupplierId('');
                        setSupPickerOpen(false);
                      }}
                    >
                      <Text style={styles.dropdownText}>None</Text>
                    </TouchableOpacity>
                    {suppliers.map((s) => {
                      const sid = s._id || s.id;
                      const active = preferredSupplierId === sid;
                      return (
                        <TouchableOpacity
                          key={sid}
                          style={[styles.dropdownRow, active && styles.dropdownRowActive]}
                          onPress={() => {
                            setPreferredSupplierId(sid);
                            setSupPickerOpen(false);
                          }}
                        >
                          <Text style={styles.dropdownText}>{s.companyName || s.name}</Text>
                          {active && <Ionicons name="checkmark" size={16} color={COLORS.brand} />}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}

                <View style={styles.twoCol}>
                  <View style={styles.colHalf}>
                    <Text style={styles.label}>Supplier SKU Code</Text>
                    <TextInput
                      style={styles.input}
                      value={supplierSku}
                      onChangeText={setSupplierSku}
                      placeholder="Vendor ref"
                      placeholderTextColor={COLORS.muted}
                    />
                  </View>
                  <View style={styles.colHalf}>
                    <Text style={styles.label}>Lead Time (Days)</Text>
                    <TextInput
                      style={styles.input}
                      value={leadTimeDays}
                      onChangeText={setLeadTimeDays}
                      keyboardType="number-pad"
                      placeholder="e.g. 3"
                      placeholderTextColor={COLORS.muted}
                    />
                    {!!errors.leadTimeDays && <Text style={styles.errText}>{errors.leadTimeDays}</Text>}
                  </View>
                </View>

                <View style={styles.twoCol}>
                  <View style={styles.colHalf}>
                    <Text style={styles.label}>Min Order Qty (MOQ)</Text>
                    <TextInput
                      style={styles.input}
                      value={minimumOrderQty}
                      onChangeText={setMinimumOrderQty}
                      keyboardType="decimal-pad"
                      placeholder="e.g. 10"
                      placeholderTextColor={COLORS.muted}
                    />
                  </View>
                  <View style={styles.colHalf}>
                    <Text style={styles.label}>Pack Size / Multiple</Text>
                    <TextInput
                      style={styles.input}
                      value={packSize}
                      onChangeText={setPackSize}
                      keyboardType="decimal-pad"
                      placeholder="e.g. 12"
                      placeholderTextColor={COLORS.muted}
                    />
                    {!!errors.packSize && <Text style={styles.errText}>{errors.packSize}</Text>}
                  </View>
                </View>

                <View style={styles.switchList}>
                  <View style={styles.switchRow}>
                    <Text style={styles.switchTitle}>Track Batch / Lot Numbers</Text>
                    <Switch
                      value={trackBatch}
                      onValueChange={setTrackBatch}
                      trackColor={{ false: '#CBD5E1', true: '#135D3E' }}
                    />
                  </View>
                  <View style={styles.switchRow}>
                    <Text style={styles.switchTitle}>Track Expiry Dates</Text>
                    <Switch
                      value={trackExpiry}
                      onValueChange={setTrackExpiry}
                      trackColor={{ false: '#CBD5E1', true: '#135D3E' }}
                    />
                  </View>
                  <View style={[styles.switchRow, { borderBottomWidth: 0 }]}>
                    <Text style={styles.switchTitle}>Track Serial / IMEI Numbers</Text>
                    <Switch
                      value={trackSerial}
                      onValueChange={setTrackSerial}
                      trackColor={{ false: '#CBD5E1', true: '#135D3E' }}
                    />
                  </View>
                </View>

                <View style={styles.twoCol}>
                  <View style={styles.colHalf}>
                    <Text style={styles.label}>Warranty (Months)</Text>
                    <TextInput
                      style={styles.input}
                      value={warrantyMonths}
                      onChangeText={setWarrantyMonths}
                      keyboardType="number-pad"
                      placeholder="0"
                      placeholderTextColor={COLORS.muted}
                    />
                    {!!errors.warrantyMonths && <Text style={styles.errText}>{errors.warrantyMonths}</Text>}
                  </View>
                  <View style={styles.colHalf}>
                    <Text style={styles.label}>Shelf Life (Days)</Text>
                    <TextInput
                      style={styles.input}
                      value={shelfLifeDays}
                      onChangeText={setShelfLifeDays}
                      keyboardType="number-pad"
                      placeholder="e.g. 180"
                      placeholderTextColor={COLORS.muted}
                    />
                    {!!errors.shelfLifeDays && <Text style={styles.errText}>{errors.shelfLifeDays}</Text>}
                  </View>
                </View>

                <View style={styles.twoCol}>
                  <View style={styles.colHalf}>
                    <Text style={styles.label}>Manufacturer</Text>
                    <TextInput style={styles.input} value={manufacturer} onChangeText={setManufacturer} />
                  </View>
                  <View style={styles.colHalf}>
                    <Text style={styles.label}>Model Number</Text>
                    <TextInput style={styles.input} value={modelNumber} onChangeText={setModelNumber} />
                  </View>
                </View>

                <View style={styles.twoCol}>
                  <View style={styles.colHalf}>
                    <Text style={styles.label}>Part No. (MPN)</Text>
                    <TextInput style={styles.input} value={partNumber} onChangeText={setPartNumber} />
                  </View>
                  <View style={styles.colHalf}>
                    <Text style={styles.label}>Alias / Short Name</Text>
                    <TextInput style={styles.input} value={alias} onChangeText={setAlias} />
                  </View>
                </View>

                <Text style={styles.label}>Country of Origin</Text>
                <TextInput
                  style={styles.input}
                  value={countryOfOrigin}
                  onChangeText={setCountryOfOrigin}
                  placeholder="e.g. India"
                  placeholderTextColor={COLORS.muted}
                />

                <View style={styles.twoCol}>
                  <View style={styles.colHalf}>
                    <Text style={styles.label}>Net Weight (kg)</Text>
                    <TextInput
                      style={styles.input}
                      value={netWeightKg}
                      onChangeText={setNetWeightKg}
                      keyboardType="decimal-pad"
                    />
                  </View>
                  <View style={styles.colHalf}>
                    <Text style={styles.label}>Packed Weight (kg)</Text>
                    <TextInput
                      style={styles.input}
                      value={grossWeightKg}
                      onChangeText={setGrossWeightKg}
                      keyboardType="decimal-pad"
                    />
                  </View>
                </View>

                <View style={styles.twoCol}>
                  <View style={styles.colHalf}>
                    <Text style={styles.label}>Length (cm)</Text>
                    <TextInput
                      style={styles.input}
                      value={lengthCm}
                      onChangeText={setLengthCm}
                      keyboardType="decimal-pad"
                    />
                  </View>
                  <View style={styles.colHalf}>
                    <Text style={styles.label}>Width (cm)</Text>
                    <TextInput
                      style={styles.input}
                      value={widthCm}
                      onChangeText={setWidthCm}
                      keyboardType="decimal-pad"
                    />
                  </View>
                  <View style={styles.colHalf}>
                    <Text style={styles.label}>Height (cm)</Text>
                    <TextInput
                      style={styles.input}
                      value={heightCm}
                      onChangeText={setHeightCm}
                      keyboardType="decimal-pad"
                    />
                  </View>
                </View>
              </View>
            )}
          </View>

          {/* SECTION 5: NOTES & DESCRIPTION */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>5. Catalog Description</Text>
            <TextInput
              style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]}
              value={description}
              onChangeText={setDescription}
              multiline
              placeholder="Product highlights, packaging details, or catalog notes..."
              placeholderTextColor={COLORS.muted}
            />
          </View>

          <View style={{ height: 100 }} />
        </ScrollView>

        <View style={styles.stickyBar}>
          <View style={{ flex: 1 }}>
            <Text style={styles.stickySub}>
              {sellingPrice ? `Selling: ₹${Number(sellingPrice || 0).toFixed(2)}` : 'Enter pricing'}
              {gstPercentage ? ` • GST ${gstPercentage}%` : ''}
            </Text>
            <Text style={styles.stickyTitle} numberOfLines={1}>
              {name.trim() || (isEditing ? 'Edit Product' : 'New Product SKU')}
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.saveBtn, saving && { opacity: 0.7 }]}
            onPress={handleSaveProduct}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <>
                <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
                <Text style={styles.saveBtnTxt}>{isEditing ? 'Update SKU' : 'Save Product'}</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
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
    gap: 12,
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
  headerTitle: { fontSize: 18, fontWeight: '900', color: COLORS.text },
  scroll: { flex: 1 },
  content: { padding: 14, gap: 12 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  sectionTitle: { fontSize: 14.5, fontWeight: '900', color: COLORS.text, marginBottom: 4 },
  imageRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 6 },
  imagePickerBox: {
    width: 64,
    height: 64,
    borderRadius: 14,
    backgroundColor: COLORS.brandSoft,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  imagePreview: { width: 64, height: 64 },
  imageTitle: { fontSize: 13.5, fontWeight: '800', color: COLORS.text },
  imageSub: { fontSize: 11.5, color: COLORS.muted, marginTop: 2 },
  removeImgLink: { fontSize: 11.5, fontWeight: '700', color: COLORS.red, marginTop: 4 },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  inlineLink: { fontSize: 11.5, fontWeight: '800', color: COLORS.brand, marginTop: 10 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.secondary, marginTop: 10, marginBottom: 5 },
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
  twoCol: { flexDirection: 'row', gap: 10 },
  colHalf: { flex: 1 },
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
  selectVal: { fontSize: 13, fontWeight: '700', color: COLORS.text, flex: 1, paddingRight: 6 },
  dropdownList: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: COLORS.surface,
  },
  dropdownInput: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    fontSize: 13,
    color: COLORS.text,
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
  dropdownText: { fontSize: 13, fontWeight: '600', color: COLORS.text },
  switchList: {
    marginTop: 12,
    backgroundColor: COLORS.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 10,
  },
  switchTitle: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  switchSub: { fontSize: 11, color: COLORS.muted, marginTop: 2 },
  marginBadge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  marginBadgeTxt: { fontSize: 11.5, fontWeight: '800' },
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
  taxHint: { fontSize: 11.5, color: COLORS.brand, fontWeight: '700', marginTop: 6 },
  advancedHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  expandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.brandSoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  expandBadgeTxt: { fontSize: 11.5, fontWeight: '800', color: COLORS.brand },
  advancedBody: { marginTop: 6 },
  errText: { fontSize: 11.5, color: COLORS.red, marginTop: 4 },
  stickyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surface,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 12,
  },
  stickySub: { fontSize: 11, fontWeight: '700', color: COLORS.muted },
  stickyTitle: { fontSize: 14, fontWeight: '900', color: COLORS.text, marginTop: 1 },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.brandDark,
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 13,
  },
  saveBtnTxt: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
});
