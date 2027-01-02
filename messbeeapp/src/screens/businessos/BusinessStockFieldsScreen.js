import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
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
import { productMasterService } from '../../services/api';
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
};

const CUSTOM_TYPES = ['text', 'number', 'decimal', 'currency', 'percentage', 'date', 'dropdown', 'yes/no', 'url'];
const MASTER_KINDS = [
  { key: 'group', label: 'Stock Group' },
  { key: 'brand', label: 'Brand' },
  { key: 'unit', label: 'Custom Unit' },
];

const makeSlugId = (prefix = '') =>
  `${prefix}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export default function BusinessStockFieldsScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  const [config, setConfig] = useState(null);
  const [fields, setFields] = useState([]);
  const [masters, setMasters] = useState([]);
  const [sections, setSections] = useState({});
  const [activeTab, setActiveTab] = useState('fields'); // 'fields' | 'masters'
  const [search, setSearch] = useState('');
  const [sectionFilter, setSectionFilter] = useState('all');

  // Add Custom Field Modal
  const [fieldModal, setFieldModal] = useState(false);
  const [cfLabel, setCfLabel] = useState('');
  const [cfType, setCfType] = useState('text');
  const [cfSection, setCfSection] = useState('specs');
  const [cfOptions, setCfOptions] = useState('');
  const [cfRequired, setCfRequired] = useState(false);
  const [cfSummary, setCfSummary] = useState(false);
  const [cfUnique, setCfUnique] = useState(false);
  const [cfInvoice, setCfInvoice] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});

  // Add Master Modal (Group / Brand / Unit)
  const [masterModal, setMasterModal] = useState(false);
  const [mKind, setMKind] = useState('brand');
  const [mName, setMName] = useState('');
  const [mLabel, setMLabel] = useState('');
  const [mErrors, setMErrors] = useState({});

  const loadConfig = useCallback(async () => {
    try {
      const data = await productMasterService.getMasterConfig();
      if (data) {
        setConfig(data);
        setFields(Array.isArray(data.fields) ? data.fields : []);
        setMasters(Array.isArray(data.masters) ? data.masters : []);
        setSections(data.sections || {});
        setDirty(false);
      }
    } catch (err) {
      Alert.alert('Load Failed', err?.response?.data?.message || err.message || 'Could not load stock fields.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadConfig();
  }, [loadConfig]);

  const toggleFieldProp = (key, prop) => {
    if (key === 'name' && (prop === 'visible' || prop === 'required')) return;
    setFields((prev) =>
      prev.map((f) => {
        if (f.key !== key) return f;
        const nextVal = !f[prop];
        const updated = { ...f, [prop]: nextVal };
        if (prop === 'visible' && !nextVal) {
          updated.required = false;
        }
        return updated;
      })
    );
    setDirty(true);
  };

  const handleAddCustomField = () => {
    const { isValid, errors } = validateForm({
      cfLabel: { value: cfLabel, required: true, minLength: 2, label: 'Field Label' },
    });
    const nextErr = { ...errors };
    const parsedOptions = cfOptions
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (cfType === 'dropdown' && parsedOptions.length === 0) {
      nextErr.cfOptions = 'Enter at least one comma-separated option.';
    }
    setFieldErrors(nextErr);
    if (!isValid || Object.keys(nextErr).length > 0) return;

    const newField = {
      key: makeSlugId('cf_'),
      label: cfLabel.trim(),
      type: cfType,
      section: sections[cfSection] ? cfSection : 'specs',
      initial: '',
      options: cfType === 'dropdown' ? Array.from(new Set(parsedOptions)) : [],
      group: '',
      visible: true,
      required: cfRequired,
      summary: cfSummary,
      advanced: false,
      archived: false,
      searchable: true,
      unique: cfUnique,
      invoice: cfInvoice,
    };

    setFields((prev) => [...prev, newField]);
    setDirty(true);
    setFieldModal(false);
    setCfLabel('');
    setCfOptions('');
    setCfRequired(false);
    setCfSummary(false);
    setCfUnique(false);
    setCfInvoice(false);
  };

  const handleAddMaster = () => {
    const { isValid, errors } = validateForm({
      mName: { value: mName, required: true, minLength: 2, label: 'Name / Code' },
    });
    const nextErr = { ...errors };
    if (
      masters.some(
        (m) => m.kind === mKind && String(m.name || '').toLowerCase() === mName.trim().toLowerCase()
      )
    ) {
      nextErr.mName = 'This entry already exists.';
    }
    setMErrors(nextErr);
    if (!isValid || Object.keys(nextErr).length > 0) return;

    const entry = {
      id: makeSlugId('m-'),
      kind: mKind,
      name: mKind === 'unit' ? mName.trim().toUpperCase() : mName.trim(),
      parent: '',
      disabled: false,
      ...(mKind === 'unit' ? { label: mLabel.trim() || mName.trim(), family: 'Custom' } : {}),
    };
    setMasters((prev) => [...prev, entry]);
    setDirty(true);
    setMasterModal(false);
    setMName('');
    setMLabel('');
  };

  const handleSaveMasterSettings = async () => {
    if (!config) return;
    setSaving(true);
    try {
      const updated = await productMasterService.saveMasterConfig({
        version: config.version ?? 0,
        sections,
        fields,
        masters,
      });
      if (updated) {
        setConfig(updated);
        setFields(Array.isArray(updated.fields) ? updated.fields : fields);
        setMasters(Array.isArray(updated.masters) ? updated.masters : masters);
      }
      setDirty(false);
      Alert.alert('Saved', 'Product master fields & units updated.');
    } catch (err) {
      const msg = err?.response?.data?.message || err.message || 'Could not save stock settings.';
      if (err?.response?.status === 409) {
        Alert.alert('Reload Required', msg, [{ text: 'Reload', onPress: loadConfig }]);
      } else {
        Alert.alert('Save Failed', msg);
      }
    } finally {
      setSaving(false);
    }
  };

  const visibleFields = useMemo(() => {
    const q = search.trim().toLowerCase();
    return fields.filter((f) => {
      if (f.archived) return false;
      if (sectionFilter !== 'all' && f.section !== sectionFilter) return false;
      if (!q) return true;
      return (
        String(f.label || '').toLowerCase().includes(q) ||
        String(f.key || '').toLowerCase().includes(q)
      );
    });
  }, [fields, search, sectionFilter]);

  const sectionEntries = Object.entries(sections);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => {
            if (fieldModal) setFieldModal(false);
            else if (masterModal) setMasterModal(false);
            else navigation.goBack();
          }}
        >
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerEyebrow}>PRODUCT MASTER CONFIG</Text>
          <Text style={styles.headerTitle}>
            {fieldModal
              ? 'Add Custom Product Field'
              : masterModal
              ? 'Add Master Entry'
              : 'Stock Fields & Units'}
          </Text>
        </View>
        {dirty && !fieldModal && !masterModal && (
          <TouchableOpacity
            style={[styles.saveTopBtn, saving && { opacity: 0.7 }]}
            onPress={handleSaveMasterSettings}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.saveTopText}>Save</Text>
            )}
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={COLORS.brand} />
          <Text style={styles.loaderText}>Loading product master schema...</Text>
        </View>
      ) : fieldModal ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={{ backgroundColor: COLORS.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: COLORS.border }}>
            <Text style={styles.inputLbl}>Field Label *</Text>
            <TextInput
              style={styles.input}
              value={cfLabel}
              onChangeText={setCfLabel}
              placeholder="e.g. Color Variant / Salt Composition"
              placeholderTextColor={COLORS.textMuted}
            />
            {!!fieldErrors.cfLabel && <Text style={styles.errText}>{fieldErrors.cfLabel}</Text>}

            <Text style={styles.inputLbl}>Field Type</Text>
            <View style={styles.chipsWrap}>
              {CUSTOM_TYPES.map((t) => (
                <TouchableOpacity
                  key={t}
                  style={[styles.choiceChip, cfType === t && styles.choiceChipActive]}
                  onPress={() => setCfType(t)}
                >
                  <Text style={[styles.choiceChipText, cfType === t && styles.choiceChipTextActive]}>
                    {t}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {cfType === 'dropdown' && (
              <>
                <Text style={styles.inputLbl}>Dropdown Choices (comma-separated) *</Text>
                <TextInput
                  style={styles.input}
                  value={cfOptions}
                  onChangeText={setCfOptions}
                  placeholder="Red, Blue, Green"
                  placeholderTextColor={COLORS.textMuted}
                />
                {!!fieldErrors.cfOptions && <Text style={styles.errText}>{fieldErrors.cfOptions}</Text>}
              </>
            )}

            <Text style={styles.inputLbl}>Section</Text>
            <View style={styles.chipsWrap}>
              {sectionEntries.map(([secId, secName]) => (
                <TouchableOpacity
                  key={secId}
                  style={[styles.choiceChip, cfSection === secId && styles.choiceChipActive]}
                  onPress={() => setCfSection(secId)}
                >
                  <Text style={[styles.choiceChipText, cfSection === secId && styles.choiceChipTextActive]}>
                    {secName}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.switchRow}>
              <Text style={styles.switchLbl}>Required on new products</Text>
              <Switch value={cfRequired} onValueChange={setCfRequired} trackColor={{ true: COLORS.brandSoft }} />
            </View>
            <View style={styles.switchRow}>
              <Text style={styles.switchLbl}>Show in product summary</Text>
              <Switch value={cfSummary} onValueChange={setCfSummary} trackColor={{ true: COLORS.brandSoft }} />
            </View>
            <View style={styles.switchRow}>
              <Text style={styles.switchLbl}>Enforce unique values</Text>
              <Switch value={cfUnique} onValueChange={setCfUnique} trackColor={{ true: COLORS.brandSoft }} />
            </View>
            <View style={styles.switchRow}>
              <Text style={styles.switchLbl}>Print on invoices</Text>
              <Switch value={cfInvoice} onValueChange={setCfInvoice} trackColor={{ true: COLORS.brandSoft }} />
            </View>

            <TouchableOpacity style={styles.primarySaveBtn} onPress={handleAddCustomField}>
              <Text style={styles.primarySaveText}>Add Field to Draft</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : masterModal ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={{ backgroundColor: COLORS.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: COLORS.border }}>
            <Text style={styles.inputLbl}>Master Type</Text>
            <View style={styles.chipsWrap}>
              {MASTER_KINDS.map((k) => (
                <TouchableOpacity
                  key={k.key}
                  style={[styles.choiceChip, mKind === k.key && styles.choiceChipActive]}
                  onPress={() => setMKind(k.key)}
                >
                  <Text style={[styles.choiceChipText, mKind === k.key && styles.choiceChipTextActive]}>
                    {k.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.inputLbl}>{mKind === 'unit' ? 'Unit Code (e.g. TRAY) *' : 'Name *'}</Text>
            <TextInput
              style={styles.input}
              value={mName}
              onChangeText={setMName}
              placeholder={mKind === 'unit' ? 'e.g. TRAY' : 'e.g. Electronics'}
              placeholderTextColor={COLORS.textMuted}
            />
            {!!mErrors.mName && <Text style={styles.errText}>{mErrors.mName}</Text>}

            {mKind === 'unit' && (
              <>
                <Text style={styles.inputLbl}>Unit Display Name</Text>
                <TextInput
                  style={styles.input}
                  value={mLabel}
                  onChangeText={setMLabel}
                  placeholder="e.g. Trays (TRAY)"
                  placeholderTextColor={COLORS.textMuted}
                />
              </>
            )}

            <TouchableOpacity style={styles.primarySaveBtn} onPress={handleAddMaster}>
              <Text style={styles.primarySaveText}>Add Master to Draft</Text>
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
          <View style={styles.segmentWrap}>
            {[
              { key: 'fields', label: `Fields (${fields.filter((f) => !f.archived).length})` },
              { key: 'masters', label: `Masters & Units (${masters.length})` },
            ].map((t) => (
              <TouchableOpacity
                key={t.key}
                style={[styles.segmentBtn, activeTab === t.key && styles.segmentBtnActive]}
                onPress={() => setActiveTab(t.key)}
              >
                <Text style={[styles.segmentText, activeTab === t.key && styles.segmentTextActive]}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {activeTab === 'fields' ? (
            <>
              <View style={styles.actionBar}>
                <View style={[styles.searchBox, { flex: 1, marginBottom: 0 }]}>
                  <Ionicons name="search-outline" size={16} color={COLORS.textMuted} />
                  <TextInput
                    style={styles.searchInput}
                    value={search}
                    onChangeText={setSearch}
                    placeholder="Filter fields..."
                    placeholderTextColor={COLORS.textMuted}
                  />
                </View>
                <TouchableOpacity
                  style={styles.addBtn}
                  onPress={() => {
                    setFieldErrors({});
                    setFieldModal(true);
                  }}
                >
                  <Ionicons name="add" size={16} color="#FFFFFF" />
                  <Text style={styles.addBtnText}>Custom Field</Text>
                </TouchableOpacity>
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
                <TouchableOpacity
                  style={[styles.filterPill, sectionFilter === 'all' && styles.filterPillActive]}
                  onPress={() => setSectionFilter('all')}
                >
                  <Text style={[styles.filterText, sectionFilter === 'all' && styles.filterTextActive]}>
                    All Sections
                  </Text>
                </TouchableOpacity>
                {sectionEntries.map(([secId, secName]) => (
                  <TouchableOpacity
                    key={secId}
                    style={[styles.filterPill, sectionFilter === secId && styles.filterPillActive]}
                    onPress={() => setSectionFilter(secId)}
                  >
                    <Text style={[styles.filterText, sectionFilter === secId && styles.filterTextActive]}>
                      {secName}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {visibleFields.map((field) => {
                const isCustom = String(field.key || '').startsWith('cf_');
                const isName = field.key === 'name';
                return (
                  <View key={field.key} style={styles.fieldCard}>
                    <View style={styles.fieldTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.fieldLabel}>{field.label}</Text>
                        <Text style={styles.fieldMeta}>
                          {sections[field.section] || field.section} • {field.type}
                          {isCustom ? ' • Custom' : ''}
                        </Text>
                      </View>
                      {isCustom && (
                        <TouchableOpacity
                          onPress={() => toggleFieldProp(field.key, 'archived')}
                          style={styles.archiveBtn}
                        >
                          <Ionicons name="trash-outline" size={15} color={COLORS.red} />
                        </TouchableOpacity>
                      )}
                      <Switch
                        value={!!field.visible}
                        disabled={isName}
                        onValueChange={() => toggleFieldProp(field.key, 'visible')}
                        trackColor={{ true: COLORS.brandSoft }}
                        thumbColor={field.visible ? COLORS.brand : '#CBD5E1'}
                      />
                    </View>

                    <View style={styles.flagRow}>
                      <TouchableOpacity
                        style={[styles.flagChip, field.required && styles.flagChipActive]}
                        disabled={isName || !field.visible}
                        onPress={() => toggleFieldProp(field.key, 'required')}
                      >
                        <Text style={[styles.flagText, field.required && styles.flagTextActive]}>Required</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.flagChip, field.summary && styles.flagChipActive]}
                        onPress={() => toggleFieldProp(field.key, 'summary')}
                      >
                        <Text style={[styles.flagText, field.summary && styles.flagTextActive]}>Summary</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.flagChip, field.advanced && styles.flagChipActive]}
                        disabled={isName}
                        onPress={() => toggleFieldProp(field.key, 'advanced')}
                      >
                        <Text style={[styles.flagText, field.advanced && styles.flagTextActive]}>Advanced</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </>
          ) : (
            <>
              <View style={[styles.actionBar, { justifyContent: 'space-between' }]}>
                <Text style={styles.sectionSubTitle}>Groups, Brands &amp; Custom Units</Text>
                <TouchableOpacity
                  style={styles.addBtn}
                  onPress={() => {
                    setMErrors({});
                    setMasterModal(true);
                  }}
                >
                  <Ionicons name="add" size={16} color="#FFFFFF" />
                  <Text style={styles.addBtnText}>Add Master</Text>
                </TouchableOpacity>
              </View>

              {masters.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="pricetags-outline" size={34} color={COLORS.textMuted} />
                  <Text style={styles.emptyTitle}>No custom masters yet</Text>
                  <Text style={styles.emptySub}>
                    Built-in units ({Array.isArray(config?.unitCatalog) ? config.unitCatalog.length : 0}) are active. Add custom brands, groups, or units here.
                  </Text>
                </View>
              ) : (
                masters.map((m) => (
                  <View key={m.id} style={styles.masterRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>{m.name}</Text>
                      <Text style={styles.fieldMeta}>
                        {String(m.kind || '').toUpperCase()} {m.label ? `• ${m.label}` : ''}
                      </Text>
                    </View>
                    <Switch
                      value={!m.disabled}
                      onValueChange={() => {
                        setMasters((prev) =>
                          prev.map((item) => (item.id === m.id ? { ...item, disabled: !item.disabled } : item))
                        );
                        setDirty(true);
                      }}
                      trackColor={{ true: COLORS.brandSoft }}
                      thumbColor={!m.disabled ? COLORS.brand : '#CBD5E1'}
                    />
                  </View>
                ))
              )}
            </>
          )}

          {dirty && (
            <TouchableOpacity
              style={[styles.primarySaveBtn, saving && { opacity: 0.7 }]}
              onPress={handleSaveMasterSettings}
              disabled={saving}
            >
              <Text style={styles.primarySaveText}>{saving ? 'Saving...' : 'Save Stock Field Changes'}</Text>
            </TouchableOpacity>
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
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerEyebrow: { fontSize: 10, fontWeight: '800', color: COLORS.brand, letterSpacing: 0.8 },
  headerTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  saveTopBtn: {
    backgroundColor: COLORS.brand,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  saveTopText: { fontSize: 12.5, fontWeight: '800', color: '#FFFFFF' },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loaderText: { marginTop: 10, fontSize: 13, color: COLORS.textMuted },
  scroll: { flex: 1 },
  scrollContent: { padding: 14 },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  segmentBtn: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  segmentBtnActive: { backgroundColor: COLORS.brandSoft },
  segmentText: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted },
  segmentTextActive: { color: COLORS.brandDark },
  actionBar: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.brand,
    paddingHorizontal: 12,
    height: 40,
    borderRadius: 10,
  },
  addBtnText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    height: 40,
  },
  searchInput: { flex: 1, marginLeft: 6, fontSize: 13, color: COLORS.text },
  filterRow: { gap: 8, marginBottom: 12 },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterPillActive: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  filterText: { fontSize: 11.5, fontWeight: '700', color: COLORS.textSecondary },
  filterTextActive: { color: '#FFFFFF' },
  fieldCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  fieldTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fieldLabel: { fontSize: 13.5, fontWeight: '700', color: COLORS.text },
  fieldMeta: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
  archiveBtn: { padding: 6, borderRadius: 8, backgroundColor: COLORS.redSoft },
  flagRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  flagChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
  },
  flagChipActive: { backgroundColor: COLORS.brandSoft, borderColor: COLORS.brand },
  flagText: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted },
  flagTextActive: { color: COLORS.brandDark },
  sectionSubTitle: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyTitle: { fontSize: 14.5, fontWeight: '800', color: COLORS.text, marginTop: 8 },
  emptySub: { fontSize: 12, color: COLORS.textMuted, textAlign: 'center', marginTop: 4 },
  masterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  primarySaveBtn: {
    marginTop: 14,
    backgroundColor: COLORS.brand,
    borderRadius: 12,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primarySaveText: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
    paddingBottom: 26,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  modalTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text },
  inputLbl: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary, marginTop: 10, marginBottom: 5 },
  input: {
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 42,
    fontSize: 13.5,
    color: COLORS.text,
  },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  choiceChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
  },
  choiceChipActive: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  choiceChipText: { fontSize: 11.5, fontWeight: '700', color: COLORS.textSecondary },
  choiceChipTextActive: { color: '#FFFFFF' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  switchLbl: { fontSize: 13, fontWeight: '600', color: COLORS.text },
  errText: { fontSize: 11.5, color: COLORS.red, marginTop: 3 },
});
