import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { businessOsService, customerService } from '../../services/api';

const TOKENS = {
  forest: '#0f3d2e',
  ink: '#172a23',
  muted: '#50645a',
  surface: '#f6f8f7',
  line: '#e1e9e4',
  white: '#ffffff',
  mintSoft: '#e8f3ee',
};

export default function BusinessCustomersScreen({ navigation }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [customers, setCustomers] = useState([]);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [followUpsOpen, setFollowUpsOpen] = useState(false);
  const [completedIds, setCompletedIds] = useState({});

  const loadCustomers = useCallback(async () => {
    try {
      const list = await customerService.getCustomers('', 1, 50);
      const arr = Array.isArray(list) ? list : [];
      setCustomers(arr);
      const doneMap = {};
      arr.forEach((c) => {
        if (c.followUpCompletedAt) doneMap[c._id || c.id] = true;
      });
      setCompletedIds(doneMap);
    } catch (err) {
      console.warn('BusinessCustomers load error:', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadCustomers();
  }, [loadCustomers]);

  const toggleFollowUp = async (id) => {
    setCompletedIds((prev) => ({ ...prev, [id]: !prev[id] }));
    try {
      await businessOsService.toggleFollowUp(id);
    } catch (err) {
      console.warn('toggleFollowUp error:', err.message);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backLink} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={16} color={TOKENS.forest} />
          <Text style={styles.backLinkText}>Back to Home</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Customers</Text>
        <Text style={styles.sub}>
          {customers.length} active customers · Live directory
        </Text>
      </View>

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="large" color={TOKENS.forest} />
          <Text style={styles.loaderText}>Loading customers...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={TOKENS.forest} />}
          showsVerticalScrollIndicator={false}
        >
          {customers.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="people-outline" size={38} color={TOKENS.muted} />
              <Text style={styles.emptyTitle}>No customers yet</Text>
              <Text style={styles.emptySub}>Add customers in CRM or when creating a Quick Bill.</Text>
            </View>
          ) : (
            customers.map((c) => {
              const name = c.customerName || c.name || 'Customer';
              const initials = name
                .split(' ')
                .filter(Boolean)
                .slice(0, 2)
                .map((x) => x[0].toUpperCase())
                .join('');
              return (
                <TouchableOpacity
                  key={c._id || c.id}
                  style={styles.custCard}
                  activeOpacity={0.82}
                  onPress={() => setSelectedCustomer(c)}
                >
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{initials || 'CU'}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.custName}>{name}</Text>
                    <Text style={styles.custSub}>
                      {c.mobile || c.phone || 'No mobile'}{c.city ? ` · ${c.city}` : ''}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={TOKENS.muted} />
                </TouchableOpacity>
              );
            })
          )}

          {customers.length > 0 && (
            <TouchableOpacity style={styles.followUpsBtn} onPress={() => setFollowUpsOpen(true)}>
              <Text style={styles.followUpsText}>
                View {customers.slice(0, 8).length} pending follow-ups
              </Text>
            </TouchableOpacity>
          )}
          <View style={{ height: 32 }} />
        </ScrollView>
      )}

      {/* Customer Detail Modal */}
      <Modal
        visible={!!selectedCustomer}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedCustomer(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>
                {selectedCustomer?.customerName || selectedCustomer?.name || 'Customer'}
              </Text>
              <TouchableOpacity onPress={() => setSelectedCustomer(null)}>
                <Ionicons name="close" size={22} color={TOKENS.ink} />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalMeta}>
              Mobile: {selectedCustomer?.mobile || selectedCustomer?.phone || '—'}
            </Text>
            <Text style={styles.modalMeta}>
              City: {selectedCustomer?.city || selectedCustomer?.address || '—'}
            </Text>

            <TouchableOpacity
              style={styles.completeBtn}
              onPress={() => {
                if (selectedCustomer) toggleFollowUp(selectedCustomer._id || selectedCustomer.id);
                setSelectedCustomer(null);
              }}
            >
              <Text style={styles.completeBtnText}>Complete follow-up</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{
                borderWidth: 1,
                borderColor: TOKENS.line,
                backgroundColor: TOKENS.surface,
                borderRadius: 12,
                paddingVertical: 12,
                alignItems: 'center',
                marginTop: 8,
              }}
              onPress={() => {
                const c = selectedCustomer;
                setSelectedCustomer(null);
                if (c) {
                  navigation.navigate('BusinessPartyDetail', {
                    partyType: 'customer',
                    partyId: c._id || c.id,
                    partyData: {
                      ...c,
                      name: c.customerName || c.name,
                      phone: c.mobile || c.phone,
                    },
                  });
                }
              }}
            >
              <Text style={{ fontSize: 13.5, fontWeight: '800', color: TOKENS.ink }}>
                Open Customer Ledger &amp; History
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Pending Follow-ups Modal */}
      <Modal
        visible={followUpsOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFollowUpsOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Pending follow-ups</Text>
              <TouchableOpacity onPress={() => setFollowUpsOpen(false)}>
                <Ionicons name="close" size={22} color={TOKENS.ink} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 340 }}>
              {customers.slice(0, 8).map((c) => {
                const id = c._id || c.id;
                const done = !!completedIds[id];
                return (
                  <TouchableOpacity
                    key={id}
                    style={styles.followRow}
                    onPress={() => toggleFollowUp(id)}
                  >
                    <Ionicons
                      name={done ? 'checkbox' : 'square-outline'}
                      size={20}
                      color={done ? TOKENS.forest : TOKENS.muted}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.custName, done && { textDecorationLine: 'line-through' }]}>
                        {c.customerName || c.name}
                      </Text>
                      <Text style={styles.custSub}>{c.mobile || c.phone || 'Follow-up ready'}</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: TOKENS.surface },
  header: {
    backgroundColor: TOKENS.white,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
  },
  backLink: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 6 },
  backLinkText: { fontSize: 12.5, fontWeight: '700', color: TOKENS.forest },
  title: { fontSize: 21, fontWeight: '900', color: TOKENS.ink },
  sub: { fontSize: 12, color: TOKENS.muted, marginTop: 2 },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loaderText: { fontSize: 13, color: TOKENS.muted },
  scroll: { flex: 1 },
  content: { padding: 16, gap: 10 },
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
  custCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: TOKENS.white,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: TOKENS.line,
    gap: 12,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 999,
    backgroundColor: TOKENS.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 13, fontWeight: '900', color: TOKENS.forest },
  custName: { fontSize: 14, fontWeight: '800', color: TOKENS.ink },
  custSub: { fontSize: 12, color: TOKENS.muted, marginTop: 2 },
  followUpsBtn: {
    backgroundColor: TOKENS.forest,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  followUpsText: { color: TOKENS.white, fontSize: 13.5, fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: TOKENS.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 28,
  },
  modalHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: TOKENS.ink },
  modalMeta: { fontSize: 13.5, color: TOKENS.muted, marginBottom: 6 },
  completeBtn: {
    backgroundColor: TOKENS.forest,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 14,
  },
  completeBtnText: { color: TOKENS.white, fontSize: 13.5, fontWeight: '800' },
  followRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
  },
});
