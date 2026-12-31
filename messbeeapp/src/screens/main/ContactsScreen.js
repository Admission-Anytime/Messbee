import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Modal,
  Platform,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { contactService, labelService, chatService } from '../../services/api';
import { isValidPhone } from '../../utils/validation';

const CRM_FIELD_OPTIONS = [
  { key: 'fullName', label: 'Full Name' },
  { key: 'phone', label: 'WhatsApp / Phone' },
  { key: 'firstName', label: 'First Name' },
  { key: 'lastName', label: 'Last Name' },
  { key: 'email', label: 'Email' },
  { key: 'company', label: 'Company' },
  { key: 'city', label: 'City' },
  { key: 'country', label: 'Country' },
  { key: 'address', label: 'Address' },
  { key: 'labels', label: 'Labels' },
  { key: 'status', label: 'Status' },
  { key: 'skip', label: 'Skip Column' },
];

const parseCsvLine = (line) => {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
};

const guessFieldKey = (header) => {
  const norm = String(header || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (['whatsapp', 'whatsappnumber', 'phone', 'phonenumber', 'mobile', 'mobilenumber', 'contactnumber', 'cell'].includes(norm)) {
    return 'phone';
  }
  if (['name', 'fullname', 'contactname'].includes(norm)) return 'fullName';
  if (['firstname', 'fname'].includes(norm)) return 'firstName';
  if (['lastname', 'lname'].includes(norm)) return 'lastName';
  if (['email', 'emailaddress', 'mail'].includes(norm)) return 'email';
  if (['company', 'companyname', 'organization', 'organisation', 'org'].includes(norm)) return 'company';
  if (['city', 'town', 'district'].includes(norm)) return 'city';
  if (['country', 'nation', 'countrycode'].includes(norm)) return 'country';
  if (['address', 'fulladdress', 'streetaddress'].includes(norm)) return 'address';
  if (['labels', 'label', 'tags', 'tag'].includes(norm)) return 'labels';
  if (['status', 'contactstatus'].includes(norm)) return 'status';
  return 'skip';
};

const parseCsvContent = (csvText) => {
  const cleaned = String(csvText || '').replace(/^\uFEFF/, '');
  const rawLines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (rawLines.length < 2) {
    return { headers: [], rows: [], initialMapping: {} };
  }
  const headers = parseCsvLine(rawLines[0]).filter(Boolean);
  const initialMapping = {};
  headers.forEach((h) => {
    initialMapping[h] = guessFieldKey(h);
  });
  const rows = [];
  for (let i = 1; i < rawLines.length; i++) {
    const vals = parseCsvLine(rawLines[i]);
    if (vals.every((v) => !v)) continue;
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] || '';
    });
    rows.push(obj);
  }
  return { headers, rows, initialMapping };
};

const FILTER_TABS = ['All Contacts', 'Active', 'Inactive', 'Blocked'];

export default function ContactsScreen({ navigation }) {
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('All Contacts');
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);

  // Modals
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importStep, setImportStep] = useState(1);
  const [selectedCsvFile, setSelectedCsvFile] = useState(null);
  const [csvHeaders, setCsvHeaders] = useState([]);
  const [csvRows, setCsvRows] = useState([]);
  const [fieldMapping, setFieldMapping] = useState({});
  const [activeMappingCol, setActiveMappingCol] = useState(null);
  const [importingCsv, setImportingCsv] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [importError, setImportError] = useState('');
  const [selectedContactAction, setSelectedContactAction] = useState(null);

  // Filters State
  const [filterStatus, setFilterStatus] = useState('Any status');
  const [filterLabel, setFilterLabel] = useState('Any label');
  const [filterPhone, setFilterPhone] = useState('');
  const [filterEmail, setFilterEmail] = useState('');
  const [filterDate, setFilterDate] = useState('');

  // Fetch from real DB / API
  const loadContacts = useCallback(async () => {
    try {
      const data = await contactService.getContacts({ limit: 100 });
      if (Array.isArray(data)) {
        const mapped = data.map((item, idx) => {
          const rawName = item.name || item.firstName || `Contact ${idx + 1}`;
          const initials = rawName
            .split(' ')
            .map((p) => p[0])
            .join('')
            .toUpperCase()
            .slice(0, 2);

          const statusRaw = (item.status || 'Active').toLowerCase();
          const isActive = statusRaw === 'active' || statusRaw === 'open';
          const isBlocked = statusRaw === 'blocked';

          let statusLabel = 'Active';
          let statusColor = '#166534';
          let statusBg = '#DCFCE7';
          let statusDot = '#10B981';

          if (isBlocked) {
            statusLabel = 'Blocked';
            statusColor = '#991B1B';
            statusBg = '#FEE2E2';
            statusDot = '#DC2626';
          } else if (!isActive) {
            statusLabel = 'Inactive';
            statusColor = '#64748B';
            statusBg = '#F1F5F9';
            statusDot = '#94A3B8';
          }

          const labelTag =
            Array.isArray(item.labels) && item.labels.length > 0
              ? typeof item.labels[0] === 'object'
                ? item.labels[0].name
                : item.labels[0]
              : 'Customer';

          return {
            _id: item._id || item.id || `c_${idx}`,
            name: rawName,
            phone: item.whatsapp || item.phone || item.phoneNumber || '',
            email: item.email || '',
            status: statusLabel,
            statusDot,
            statusBg,
            statusColor,
            tag: labelTag,
            tagDot: '#0284C7',
            tagBg: '#E0F2FE',
            tagColor: '#0369A1',
            initials: initials || 'CO',
            avatarBg: '#F59E0B',
          };
        });
        setContacts(mapped);
      } else {
        setContacts([]);
      }
    } catch (err) {
      console.warn('loadContacts error:', err);
      setContacts([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadContacts();
    const unsubscribe = navigation.addListener('focus', () => {
      loadContacts();
    });
    return unsubscribe;
  }, [navigation, loadContacts]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadContacts();
    setRefreshing(false);
  };

  // Filtered list
  const filteredContacts = useMemo(() => {
    return contacts.filter((c) => {
      // Tab filter
      if (activeTab === 'Active' && c.status !== 'Active') return false;
      if (activeTab === 'Inactive' && c.status !== 'Inactive') return false;
      if (activeTab === 'Blocked' && c.status !== 'Blocked') return false;

      // Search Query
      if (searchQuery.trim().length > 0) {
        const q = searchQuery.toLowerCase();
        const matchesName = c.name.toLowerCase().includes(q);
        const matchesPhone = c.phone.toLowerCase().includes(q);
        const matchesTag = c.tag.toLowerCase().includes(q);
        if (!matchesName && !matchesPhone && !matchesTag) return false;
      }

      // Filter modal options
      if (filterStatus !== 'Any status' && c.status.toLowerCase() !== filterStatus.toLowerCase()) {
        return false;
      }
      if (filterPhone.trim() && !c.phone.includes(filterPhone.trim())) {
        return false;
      }
      if (filterEmail.trim() && !c.email.toLowerCase().includes(filterEmail.trim().toLowerCase())) {
        return false;
      }

      return true;
    });
  }, [contacts, activeTab, searchQuery, filterStatus, filterPhone, filterEmail]);

  const toggleSelect = (id) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((item) => item !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  const handleDeleteContact = async (contact) => {
    Alert.alert('Delete Contact', `Are you sure you want to delete ${contact.name}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await contactService.deleteContact(contact._id);
          } catch (_) {}
          setContacts(contacts.filter((c) => c._id !== contact._id));
          setSelectedContactAction(null);
        },
      },
    ]);
  };

  const resetImportWizard = () => {
    setImportStep(1);
    setSelectedCsvFile(null);
    setCsvHeaders([]);
    setCsvRows([]);
    setFieldMapping({});
    setActiveMappingCol(null);
    setImportingCsv(false);
    setImportResult(null);
    setImportError('');
  };

  const closeImportModal = () => {
    setShowImportModal(false);
    resetImportWizard();
  };

  const handleShareSampleCsv = async () => {
    const csvSample = [
      'Name,WhatsApp Number,Email,Company,City,Country,Labels',
      'Aarav Sharma,+919876543210,aarav@example.com,Sharma Traders,Mumbai,India,VIP',
      'Priya Verma,+919810452881,priya@example.com,Verma Retail,Delhi,India,Retail',
    ].join('\n');
    try {
      await Share.share({
        title: 'massbee_contacts_template.csv',
        message: csvSample,
      });
    } catch (err) {
      Alert.alert('Template Share Failed', err?.message || 'Could not share CSV template.');
    }
  };

  const handlePickCsvFile = async () => {
    setImportError('');
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'text/comma-separated-values', 'application/csv', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
      });
      if (res.canceled) return;
      const asset = res.assets && res.assets[0];
      if (!asset?.uri) return;

      const fileName = asset.name || 'contacts.csv';
      if (!fileName.toLowerCase().endsWith('.csv') && !String(asset.mimeType || '').includes('csv')) {
        Alert.alert('Unsupported File', 'Please select a valid .csv file for contact import.');
        return;
      }
      if (asset.size && asset.size > 10 * 1024 * 1024) {
        Alert.alert('File Too Large', 'CSV file must be 10 MB or smaller.');
        return;
      }

      const rawText = await fetch(asset.uri).then((r) => r.text());
      const { headers, rows, initialMapping } = parseCsvContent(rawText);
      if (headers.length === 0 || rows.length === 0) {
        Alert.alert('Empty CSV', 'No header row and contact rows were found in the selected file.');
        return;
      }

      setSelectedCsvFile(asset);
      setCsvHeaders(headers);
      setCsvRows(rows);
      setFieldMapping(initialMapping);
      setImportResult(null);
      setImportStep(2);
    } catch (err) {
      Alert.alert('File Read Error', err?.message || 'Could not read the selected CSV file.');
    }
  };

  const mappedSummary = useMemo(() => {
    const mappedValues = Object.values(fieldMapping);
    const hasPhone = mappedValues.includes('phone');
    const hasName =
      mappedValues.includes('fullName') ||
      mappedValues.includes('firstName') ||
      mappedValues.includes('lastName');

    const getVal = (row, key) => {
      const col = Object.keys(fieldMapping).find((h) => fieldMapping[h] === key);
      return col ? String(row[col] || '').trim() : '';
    };

    const existingPhones = new Set(
      contacts.map((c) => String(c.whatsapp || c.phone || '').replace(/\D/g, '').slice(-10)).filter(Boolean)
    );

    let duplicateCount = 0;
    let invalidCount = 0;
    const previewItems = csvRows.slice(0, 12).map((row, idx) => {
      const fullName =
        getVal(row, 'fullName') ||
        [getVal(row, 'firstName'), getVal(row, 'lastName')].filter(Boolean).join(' ') ||
        'Unnamed';
      const phone = getVal(row, 'phone');
      const email = getVal(row, 'email');
      const validPhone = isValidPhone(phone);
      const last10 = String(phone || '').replace(/\D/g, '').slice(-10);
      const isDuplicate = last10.length >= 10 && existingPhones.has(last10);
      if (!validPhone) invalidCount++;
      if (isDuplicate) duplicateCount++;

      return {
        key: `row-${idx}`,
        name: fullName,
        phone: phone || 'Missing phone',
        email,
        valid: validPhone && fullName !== 'Unnamed',
        isDuplicate,
      };
    });

    return { hasPhone, hasName, previewItems, duplicateCount, invalidCount };
  }, [fieldMapping, csvRows, contacts]);

  const handleSubmitCsvImport = async () => {
    if (!selectedCsvFile?.uri) {
      Alert.alert('No File', 'Please pick a CSV file first.');
      return;
    }
    if (!mappedSummary.hasName || !mappedSummary.hasPhone) {
      Alert.alert(
        'Column Mapping Required',
        'Please map at least one Name column and one WhatsApp / Phone column before importing.'
      );
      return;
    }

    setImportingCsv(true);
    setImportError('');
    try {
      const formData = new FormData();
      formData.append('file', {
        uri: selectedCsvFile.uri,
        name: selectedCsvFile.name || 'contacts.csv',
        type: selectedCsvFile.mimeType || 'text/csv',
      });
      formData.append('fieldMapping', JSON.stringify(fieldMapping));

      const result = await contactService.importContacts(formData);
      setImportResult(result);
      setImportStep(3);
      await loadContacts();
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        'Failed to import contacts.';
      setImportError(msg);
      Alert.alert('Import Failed', msg);
    } finally {
      setImportingCsv(false);
    }
  };

  const renderContactItem = ({ item }) => {
    const isSelected = selectedIds.includes(item._id);

    return (
      <View style={styles.contactCard}>
        {/* Checkbox if selectionMode */}
        {selectionMode && (
          <TouchableOpacity
            style={styles.selectCheckbox}
            onPress={() => toggleSelect(item._id)}
            activeOpacity={0.7}
          >
            <View style={[styles.checkboxSquare, isSelected && styles.checkboxSquareChecked]}>
              {isSelected && <Ionicons name="checkmark" size={13} color="#FFFFFF" />}
            </View>
          </TouchableOpacity>
        )}

        {/* Squircle Avatar in warm orange */}
        <View style={styles.avatarCircle}>
          <Text style={styles.avatarInitials}>{item.initials}</Text>
        </View>

        {/* Details column */}
        <View style={styles.contactDetailsCol}>
          <View style={styles.nameRow}>
            <Text style={styles.contactName}>{item.name}</Text>
            {/* Status pill with dot */}
            <View style={[styles.statusPill, { backgroundColor: item.statusBg }]}>
              <View style={[styles.statusDot, { backgroundColor: item.statusDot }]} />
              <Text style={[styles.statusPillText, { color: item.statusColor }]}>{item.status}</Text>
            </View>
          </View>

          <Text style={styles.contactPhone}>{item.phone}</Text>

          {/* Tag Pill */}
          <View style={[styles.tagPill, { backgroundColor: item.tagBg }]}>
            <View style={[styles.tagDot, { backgroundColor: item.tagDot }]} />
            <Text style={[styles.tagPillText, { color: item.tagColor }]}>{item.tag}</Text>
          </View>
        </View>

        {/* 3 dots action button */}
        <TouchableOpacity
          style={styles.moreOptionsBtn}
          onPress={() => setSelectedContactAction(item)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="ellipsis-horizontal" size={18} color="#94A3B8" />
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />

      {/* ================= HEADER (Image 1 Screen 1) ================= */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerTitle}>Contacts</Text>
          <Text style={styles.headerSubtitle}>Manage people, labels, and custom fields.</Text>
        </View>
        <TouchableOpacity
          style={styles.gridIconBtn}
          onPress={() => navigation.navigate('CrmPipeline')}
          activeOpacity={0.7}
        >
          <Ionicons name="grid-outline" size={20} color="#0F172A" />
        </TouchableOpacity>
      </View>

      {/* ================= ACTION BUTTONS ROW (Import & Add Contact) ================= */}
      <View style={styles.topActionsRow}>
        <TouchableOpacity
          style={styles.importBtn}
          onPress={() => {
            setImportStep(1);
            setShowImportModal(true);
          }}
          activeOpacity={0.8}
        >
          <Ionicons name="download-outline" size={17} color="#0F172A" style={{ marginRight: 6 }} />
          <Text style={styles.importBtnText}>Import</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.addContactBtn}
          onPress={() => navigation.navigate('AddContact')}
          activeOpacity={0.85}
        >
          <Ionicons name="add" size={19} color="#FFFFFF" style={{ marginRight: 4 }} />
          <Text style={styles.addContactBtnText}>Add Contact</Text>
        </TouchableOpacity>
      </View>

      {/* ================= SEARCH BAR WITH FILTER ICON ================= */}
      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={17} color="#94A3B8" style={{ marginRight: 8 }} />
          <TextInput
            placeholder="Search contacts..."
            placeholderTextColor="#94A3B8"
            style={styles.searchInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={16} color="#94A3B8" />
            </TouchableOpacity>
          )}
        </View>

        <TouchableOpacity
          style={styles.filterIconBtn}
          onPress={() => setShowFilterModal(true)}
          activeOpacity={0.7}
        >
          <Ionicons name="options-outline" size={20} color="#0F172A" />
        </TouchableOpacity>
      </View>

      {/* ================= FILTER TABS ================= */}
      <View style={styles.tabsContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsList}>
          {FILTER_TABS.map((tab) => {
            const isSelected = activeTab === tab;
            return (
              <TouchableOpacity
                key={tab}
                style={[styles.tabPill, isSelected && styles.tabPillActive]}
                onPress={() => setActiveTab(tab)}
                activeOpacity={0.75}
              >
                <Text style={[styles.tabPillText, isSelected && styles.tabPillTextActive]}>{tab}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* ================= COUNTER & SORT ROW ================= */}
      <View style={styles.counterRow}>
        <Text style={styles.counterText}>{filteredContacts.length} contacts</Text>

        <TouchableOpacity
          style={styles.sortSelectBtn}
          onPress={() => {
            setSelectionMode(!selectionMode);
            setSelectedIds([]);
          }}
          activeOpacity={0.7}
        >
          <Ionicons name="swap-vertical" size={15} color="#00875A" style={{ marginRight: 4 }} />
          <Text style={styles.sortSelectText}>
            {selectionMode ? 'Done selecting' : 'Sort & select'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* ================= CONTACTS LIST ================= */}
      <FlatList
        data={filteredContacts}
        keyExtractor={(item) => item._id}
        renderItem={renderContactItem}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#00875A']} />}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="people-outline" size={48} color="#CBD5E1" />
            <Text style={styles.emptyTitle}>No contacts found</Text>
            <Text style={styles.emptySubtitle}>Tap "+ Add Contact" or "Import" to populate contacts.</Text>
          </View>
        }
      />

      {/* ================= IMPORT CONTACTS WIZARD ================= */}
      <Modal
        visible={showImportModal}
        animationType="slide"
        transparent={false}
        onRequestClose={closeImportModal}
      >
        <SafeAreaView style={styles.modalFullContainer}>
          <StatusBar style="dark" />

          {/* Stepper Header */}
          <View style={styles.importHeader}>
            <TouchableOpacity
              onPress={() => {
                if (importStep === 2) setImportStep(1);
                else closeImportModal();
              }}
              style={styles.backBtn}
              disabled={importingCsv}
            >
              <Ionicons name="chevron-back" size={24} color="#0F172A" />
            </TouchableOpacity>

            <Text style={styles.importHeaderTitle}>Import Contacts (CSV)</Text>
            <TouchableOpacity onPress={closeImportModal} style={styles.backBtn} disabled={importingCsv}>
              <Ionicons name="close" size={20} color="#64748B" />
            </TouchableOpacity>
          </View>

          {/* Stepper Indicators */}
          <View style={styles.stepperRow}>
            <View style={[styles.stepCircle, styles.stepCircleActive]}>
              <Text style={styles.stepCircleTextActive}>1</Text>
            </View>
            <View style={[styles.stepLine, importStep >= 2 && styles.stepLineActive]} />
            <View style={[styles.stepCircle, importStep >= 2 && styles.stepCircleActive]}>
              <Text style={importStep >= 2 ? styles.stepCircleTextActive : styles.stepCircleTextInactive}>
                2
              </Text>
            </View>
            <View style={[styles.stepLine, importStep >= 3 && styles.stepLineActive]} />
            <View style={[styles.stepCircle, importStep >= 3 && styles.stepCircleActive]}>
              <Text style={importStep >= 3 ? styles.stepCircleTextActive : styles.stepCircleTextInactive}>
                3
              </Text>
            </View>
          </View>

          <ScrollView contentContainerStyle={styles.importScrollContent}>
            {/* STEP 1: PICK CSV FILE */}
            {importStep === 1 && (
              <>
                <View style={styles.uploadCard}>
                  <View style={styles.uploadIconCircle}>
                    <Ionicons name="cloud-upload-outline" size={28} color="#00875A" />
                  </View>
                  <Text style={styles.uploadTitle}>Upload your CSV contact file</Text>
                  <Text style={styles.uploadSubtitle}>Select a .csv file up to 10 MB with headers.</Text>

                  <TouchableOpacity
                    style={styles.selectFileBtn}
                    onPress={handlePickCsvFile}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.selectFileBtnText}>Select CSV File</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.downloadTemplateLink}
                    onPress={handleShareSampleCsv}
                  >
                    <Text style={styles.downloadTemplateText}>Share / Save Sample CSV Template</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.beforeImportBox}>
                  <Text style={styles.beforeImportTitle}>Before you import</Text>
                  <Text style={styles.beforeImportText}>
                    Include Name and WhatsApp Number columns. Phone numbers should include a country code (minimum 10 digits). Existing numbers will be updated safely.
                  </Text>
                </View>
              </>
            )}

            {/* STEP 2: MAP COLUMNS & PREVIEW ROWS */}
            {importStep === 2 && (
              <>
                <View style={styles.fileReadyBanner}>
                  <Ionicons name="document-text-outline" size={18} color="#00875A" style={{ marginRight: 8 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fileReadyName} numberOfLines={1}>
                      {selectedCsvFile?.name || 'contacts.csv'}
                    </Text>
                    <Text style={styles.fileReadyMeta}>
                      {csvRows.length} rows • {csvHeaders.length} columns
                    </Text>
                  </View>
                  <TouchableOpacity onPress={handlePickCsvFile}>
                    <Text style={styles.changeFileLink}>Change</Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.previewSectionTitle}>Map CSV Columns</Text>
                {csvHeaders.map((header) => {
                  const mappedKey = fieldMapping[header] || 'skip';
                  const mappedOption = CRM_FIELD_OPTIONS.find((o) => o.key === mappedKey);
                  const isOpen = activeMappingCol === header;
                  return (
                    <View key={header} style={styles.mappingBlock}>
                      <TouchableOpacity
                        style={styles.mappingRow}
                        onPress={() => setActiveMappingCol(isOpen ? null : header)}
                        activeOpacity={0.8}
                      >
                        <View style={{ flex: 1, marginRight: 10 }}>
                          <Text style={styles.mappingHeaderLabel} numberOfLines={1}>
                            {header}
                          </Text>
                          <Text style={styles.mappingSampleVal} numberOfLines={1}>
                            Sample: {csvRows[0]?.[header] || '—'}
                          </Text>
                        </View>
                        <View style={[styles.mappingPill, mappedKey === 'skip' && styles.mappingPillSkipped]}>
                          <Text
                            style={[
                              styles.mappingPillText,
                              mappedKey === 'skip' && styles.mappingPillTextSkipped,
                            ]}
                          >
                            {mappedOption?.label || mappedKey}
                          </Text>
                          <Ionicons
                            name={isOpen ? 'chevron-up' : 'chevron-down'}
                            size={14}
                            color={mappedKey === 'skip' ? '#64748B' : '#00875A'}
                            style={{ marginLeft: 4 }}
                          />
                        </View>
                      </TouchableOpacity>

                      {isOpen && (
                        <View style={styles.mappingChipsWrap}>
                          {CRM_FIELD_OPTIONS.map((opt) => {
                            const selected = mappedKey === opt.key;
                            return (
                              <TouchableOpacity
                                key={opt.key}
                                style={[styles.mappingChoiceChip, selected && styles.mappingChoiceChipActive]}
                                onPress={() => {
                                  setFieldMapping((prev) => ({ ...prev, [header]: opt.key }));
                                  setActiveMappingCol(null);
                                }}
                              >
                                <Text
                                  style={[
                                    styles.mappingChoiceText,
                                    selected && styles.mappingChoiceTextActive,
                                  ]}
                                >
                                  {opt.label}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      )}
                    </View>
                  );
                })}

                <Text style={[styles.previewSectionTitle, { marginTop: 14 }]}>
                  Preview Contacts ({Math.min(csvRows.length, 12)} of {csvRows.length})
                </Text>

                {mappedSummary.previewItems.map((item) => {
                  const initials = String(item.name || 'U').slice(0, 2).toUpperCase();
                  return (
                    <View key={item.key} style={styles.previewCard}>
                      <View style={styles.previewAvatar}>
                        <Text style={styles.previewAvatarText}>{initials}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.previewName} numberOfLines={1}>{item.name}</Text>
                        <Text style={styles.previewPhone} numberOfLines={1}>{item.phone}</Text>
                        {!!item.email && (
                          <Text style={styles.previewEmail} numberOfLines={1}>{item.email}</Text>
                        )}
                      </View>
                      <View
                        style={[
                          styles.validBadge,
                          !item.valid && { borderColor: '#EF4444', backgroundColor: '#FEF2F2' },
                        ]}
                      >
                        <Text style={[styles.validBadgeText, !item.valid && { color: '#DC2626' }]}>
                          {!item.valid ? 'Invalid' : item.isDuplicate ? 'Update' : 'Valid'}
                        </Text>
                      </View>
                    </View>
                  );
                })}

                {(mappedSummary.duplicateCount > 0 || mappedSummary.invalidCount > 0) && (
                  <View style={styles.duplicateWarningBox}>
                    <Text style={styles.duplicateWarningText}>
                      {mappedSummary.duplicateCount > 0
                        ? `${mappedSummary.duplicateCount} matching existing number(s) in preview will be updated. `
                        : ''}
                      {mappedSummary.invalidCount > 0
                        ? `${mappedSummary.invalidCount} preview row(s) have invalid or missing numbers and may fail validation.`
                        : ''}
                    </Text>
                  </View>
                )}

                {!!importError && (
                  <View style={styles.importErrorBox}>
                    <Text style={styles.importErrorText}>{importError}</Text>
                  </View>
                )}

                <View style={styles.step2ActionsRow}>
                  <TouchableOpacity
                    style={styles.cancelStepBtn}
                    onPress={() => setImportStep(1)}
                    disabled={importingCsv}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.cancelStepBtnText}>Back</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.importConfirmBtn, importingCsv && { opacity: 0.7 }]}
                    onPress={handleSubmitCsvImport}
                    disabled={importingCsv}
                    activeOpacity={0.85}
                  >
                    {importingCsv ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.importConfirmBtnText}>
                        Import {csvRows.length} {csvRows.length === 1 ? 'Contact' : 'Contacts'}
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              </>
            )}

            {/* STEP 3: IMPORT RESULT SUMMARY */}
            {importStep === 3 && (
              <View style={styles.resultContainer}>
                <View style={styles.resultIconCircle}>
                  <Ionicons
                    name={(importResult?.successful ?? 0) > 0 ? 'checkmark-circle' : 'alert-circle'}
                    size={42}
                    color={(importResult?.successful ?? 0) > 0 ? '#00875A' : '#D97706'}
                  />
                </View>
                <Text style={styles.resultTitle}>Import Complete</Text>
                <Text style={styles.resultSubtitle}>
                  {importResult?.message || 'Contacts processed by server.'}
                </Text>

                <View style={styles.resultStatsRow}>
                  <View style={styles.resultStatBox}>
                    <Text style={styles.resultStatVal}>{importResult?.total ?? 0}</Text>
                    <Text style={styles.resultStatLbl}>Total Rows</Text>
                  </View>
                  <View style={styles.resultStatBox}>
                    <Text style={[styles.resultStatVal, { color: '#00875A' }]}>
                      {importResult?.successful ?? 0}
                    </Text>
                    <Text style={styles.resultStatLbl}>Imported</Text>
                  </View>
                  <View style={styles.resultStatBox}>
                    <Text style={[styles.resultStatVal, { color: '#DC2626' }]}>
                      {importResult?.failed ?? 0}
                    </Text>
                    <Text style={styles.resultStatLbl}>Failed</Text>
                  </View>
                </View>

                {Array.isArray(importResult?.failedRows) && importResult.failedRows.length > 0 && (
                  <View style={styles.failedListBox}>
                    <Text style={styles.failedListTitle}>
                      Failed Rows ({importResult.failedRows.length})
                    </Text>
                    {importResult.failedRows.slice(0, 20).map((f, idx) => (
                      <View key={`fail-${idx}`} style={styles.failedRowItem}>
                        <Text style={styles.failedRowName}>
                          Row {f.row}: {f.name || 'Unknown'}
                        </Text>
                        <Text style={styles.failedRowReason}>{f.reason}</Text>
                      </View>
                    ))}
                  </View>
                )}

                <TouchableOpacity
                  style={styles.doneFullBtn}
                  onPress={closeImportModal}
                  activeOpacity={0.85}
                >
                  <Text style={styles.importConfirmBtnText}>Done</Text>
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* ================= FILTER CONTACTS BOTTOM SHEET (Image 1 Screen 5) ================= */}
      <Modal
        visible={showFilterModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowFilterModal(false)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setShowFilterModal(false)}
        >
          <View style={styles.sheetDialog} onStartShouldSetResponder={() => true}>
            <View style={styles.sheetHandle} />

            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Filter Contacts</Text>
              <TouchableOpacity onPress={() => setShowFilterModal(false)}>
                <Ionicons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            {/* Status Dropdown */}
            <Text style={styles.filterFieldLabel}>Status</Text>
            <View style={styles.filterDropdown}>
              <Text style={styles.filterDropdownText}>{filterStatus}</Text>
              <Ionicons name="chevron-down" size={16} color="#64748B" />
            </View>

            {/* Labels Dropdown */}
            <Text style={styles.filterFieldLabel}>Labels</Text>
            <View style={styles.filterDropdown}>
              <Text style={styles.filterDropdownText}>{filterLabel}</Text>
              <Ionicons name="chevron-down" size={16} color="#64748B" />
            </View>

            {/* WhatsApp Number */}
            <Text style={styles.filterFieldLabel}>WhatsApp number</Text>
            <TextInput
              style={styles.filterInput}
              placeholder="Enter number"
              placeholderTextColor="#94A3B8"
              value={filterPhone}
              onChangeText={setFilterPhone}
            />

            {/* Email */}
            <Text style={styles.filterFieldLabel}>Email</Text>
            <TextInput
              style={styles.filterInput}
              placeholder="Enter email"
              placeholderTextColor="#94A3B8"
              value={filterEmail}
              onChangeText={setFilterEmail}
            />

            {/* Date added */}
            <Text style={styles.filterFieldLabel}>Date added</Text>
            <TextInput
              style={styles.filterInput}
              placeholder="Select date range"
              placeholderTextColor="#94A3B8"
              value={filterDate}
              onChangeText={setFilterDate}
            />

            {/* Bottom Actions */}
            <View style={styles.filterActionsRow}>
              <TouchableOpacity
                style={styles.filterResetBtn}
                onPress={() => {
                  setFilterStatus('Any status');
                  setFilterLabel('Any label');
                  setFilterPhone('');
                  setFilterEmail('');
                  setFilterDate('');
                  setShowFilterModal(false);
                }}
              >
                <Text style={styles.filterResetBtnText}>Reset</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.filterApplyBtn}
                onPress={() => setShowFilterModal(false)}
              >
                <Text style={styles.filterApplyBtnText}>Apply Filters</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ================= CONTACT 3-DOTS ACTIONS MODAL ================= */}
      <Modal
        visible={Boolean(selectedContactAction)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedContactAction(null)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setSelectedContactAction(null)}
        >
          <View style={styles.sheetDialog} onStartShouldSetResponder={() => true}>
            <View style={styles.sheetHandle} />

            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>{selectedContactAction?.name}</Text>
              <TouchableOpacity onPress={() => setSelectedContactAction(null)}>
                <Ionicons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.actionMenuRow}
              onPress={async () => {
                const c = selectedContactAction;
                setSelectedContactAction(null);
                try {
                  const created = await chatService.createChat({
                    name: c.name,
                    phone: c.phone,
                  });
                  navigation.navigate('ChatDetail', {
                    chat: {
                      _id: created?._id || created?.id,
                      name: created?.name || c.name,
                      phone: created?.phone || c.phone,
                      avatarText: c.initials,
                      avatarBg: '#D1FAE5',
                      avatarColor: '#065F46',
                    },
                  });
                } catch (err) {
                  Alert.alert('Error', err?.response?.data?.error || err?.message || 'Could not open chat.');
                }
              }}
            >
              <Ionicons name="chatbubble-outline" size={18} color="#00875A" style={{ marginRight: 12 }} />
              <Text style={styles.actionMenuText}>Open WhatsApp Chat</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionMenuRow}
              onPress={() => {
                const c = selectedContactAction;
                setSelectedContactAction(null);
                navigation.navigate('EditContactProfile', { contact: c });
              }}
            >
              <Ionicons name="create-outline" size={18} color="#0F172A" style={{ marginRight: 12 }} />
              <Text style={styles.actionMenuText}>Edit Contact Details</Text>
            </TouchableOpacity>

            <View style={styles.menuDivider} />

            <TouchableOpacity
              style={styles.actionMenuRow}
              onPress={() => handleDeleteContact(selectedContactAction)}
            >
              <Ionicons name="trash-outline" size={18} color="#EF4444" style={{ marginRight: 12 }} />
              <Text style={[styles.actionMenuText, { color: '#EF4444' }]}>Delete Contact</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    paddingTop: 0,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
    backgroundColor: '#FFFFFF',
  },
  headerLeft: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  gridIconBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Action Buttons Row (Import & Add Contact)
  topActionsRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    gap: 12,
  },
  importBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  importBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  addContactBtn: {
    flex: 1.3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#00875A',
    borderRadius: 12,
    paddingVertical: 10,
  },
  addContactBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  // Search Row
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
    gap: 10,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: '#0F172A',
  },
  filterIconBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Filter Tabs
  tabsContainer: {
    backgroundColor: '#FFFFFF',
    paddingBottom: 10,
  },
  tabsList: {
    paddingHorizontal: 16,
    gap: 8,
  },
  tabPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
  },
  tabPillActive: {
    backgroundColor: '#00875A',
  },
  tabPillText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#64748B',
  },
  tabPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },

  // Counter Row
  counterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  counterText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#64748B',
  },
  sortSelectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sortSelectText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#00875A',
  },

  // Contact Cards
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
    gap: 10,
  },
  contactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  selectCheckbox: {
    marginRight: 10,
  },
  checkboxSquare: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxSquareChecked: {
    backgroundColor: '#00875A',
    borderColor: '#00875A',
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarInitials: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  contactDetailsCol: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  contactName: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  statusDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    marginRight: 4,
  },
  statusPillText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  contactPhone: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  tagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    marginTop: 6,
  },
  tagDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    marginRight: 5,
  },
  tagPillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  moreOptionsBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 50,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#64748B',
    marginTop: 10,
  },
  emptySubtitle: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 4,
    textAlign: 'center',
  },

  // Bottom Sheet Modal & Action Menu
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheetDialog: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 32,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    backgroundColor: '#E2E8F0',
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 14,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  filterFieldLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
    marginBottom: 6,
    marginTop: 10,
  },
  filterDropdown: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterDropdownText: {
    fontSize: 13,
    color: '#0F172A',
  },
  filterInput: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#0F172A',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterActionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 22,
  },
  filterResetBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  filterResetBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  filterApplyBtn: {
    flex: 1.5,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#00875A',
  },
  filterApplyBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  actionMenuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  actionMenuText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0F172A',
  },
  menuDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 4,
  },

  // Import Modal Styles (Image 1 Screen 2 & 3)
  modalFullContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    paddingTop: 0,
  },
  importHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  backBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  importHeaderTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
  },
  stepCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleActive: {
    backgroundColor: '#00875A',
  },
  stepCircleTextActive: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  stepCircleTextInactive: {
    fontSize: 12,
    fontWeight: '700',
    color: '#94A3B8',
  },
  stepLine: {
    width: 36,
    height: 2,
    backgroundColor: '#E2E8F0',
    marginHorizontal: 8,
  },
  stepLineActive: {
    backgroundColor: '#00875A',
  },
  importScrollContent: {
    padding: 20,
  },
  uploadCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#A7F3D0',
    padding: 24,
    alignItems: 'center',
    marginBottom: 20,
  },
  uploadIconCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  uploadTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 4,
  },
  uploadSubtitle: {
    fontSize: 12.5,
    color: '#64748B',
    marginBottom: 18,
  },
  selectFileBtn: {
    width: '100%',
    backgroundColor: '#00875A',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  selectFileBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  downloadTemplateLink: {
    paddingVertical: 4,
  },
  downloadTemplateText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#00875A',
  },
  beforeImportBox: {
    backgroundColor: '#F0FDF4',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#DCFCE7',
  },
  beforeImportTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#166534',
    marginBottom: 4,
  },
  beforeImportText: {
    fontSize: 12,
    color: '#15803D',
    lineHeight: 17,
  },
  fileReadyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#DCFCE7',
    marginBottom: 16,
  },
  fileReadyName: {
    fontSize: 13,
    fontWeight: '800',
    color: '#166534',
  },
  fileReadyMeta: {
    fontSize: 11,
    color: '#15803D',
    marginTop: 2,
  },
  previewSectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 12,
  },
  previewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 10,
  },
  previewAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  previewAvatarText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  previewName: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  previewPhone: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  previewEmail: {
    fontSize: 11,
    color: '#94A3B8',
  },
  validBadge: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#10B981',
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  validBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#00875A',
  },
  duplicateWarningBox: {
    backgroundColor: '#FFFBEB',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
    marginVertical: 14,
  },
  duplicateWarningText: {
    fontSize: 11.5,
    color: '#92400E',
    fontWeight: '500',
  },
  step2ActionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 10,
  },
  cancelStepBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cancelStepBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  importConfirmBtn: {
    flex: 1.5,
    backgroundColor: '#00875A',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  importConfirmBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  changeFileLink: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#00875A',
    paddingHorizontal: 6,
  },
  mappingBlock: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 8,
    overflow: 'hidden',
  },
  mappingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  mappingHeaderLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  mappingSampleVal: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  mappingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  mappingPillSkipped: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  mappingPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#00875A',
  },
  mappingPillTextSkipped: {
    color: '#64748B',
  },
  mappingChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    padding: 10,
    backgroundColor: '#F8FAFC',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  mappingChoiceChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  mappingChoiceChipActive: {
    backgroundColor: '#00875A',
    borderColor: '#00875A',
  },
  mappingChoiceText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#334155',
  },
  mappingChoiceTextActive: {
    color: '#FFFFFF',
  },
  importErrorBox: {
    backgroundColor: '#FEF2F2',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FECACA',
    marginBottom: 12,
  },
  importErrorText: {
    fontSize: 12,
    color: '#DC2626',
    fontWeight: '600',
  },
  resultContainer: {
    alignItems: 'center',
    paddingVertical: 16,
  },
  resultIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  resultTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 4,
  },
  resultSubtitle: {
    fontSize: 13,
    color: '#475569',
    textAlign: 'center',
    marginBottom: 18,
  },
  resultStatsRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginBottom: 18,
  },
  resultStatBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  resultStatVal: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0F172A',
  },
  resultStatLbl: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '600',
    marginTop: 2,
  },
  failedListBox: {
    width: '100%',
    backgroundColor: '#FEF2F2',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FECACA',
    marginBottom: 16,
  },
  failedListTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#B91C1C',
    marginBottom: 8,
  },
  failedRowItem: {
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#FEE2E2',
  },
  failedRowName: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
  },
  failedRowReason: {
    fontSize: 11.5,
    color: '#DC2626',
    marginTop: 1,
  },
  doneFullBtn: {
    width: '100%',
    backgroundColor: '#00875A',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
