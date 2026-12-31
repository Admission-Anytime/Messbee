import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Alert,
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { campaignService } from '../../services/api';
import QuickBottomBar from '../../components/QuickBottomBar';

const QUEUE_FILTERS = [
  { key: 'ALL', label: 'All' },
  { key: 'PENDING', label: 'Pending' },
  { key: 'PROCESSING', label: 'Sending' },
  { key: 'SENT', label: 'Sent' },
  { key: 'FAILED', label: 'Failed' },
  { key: 'CANCELLED', label: 'Cancelled' },
];

const STATUS_STYLE_MAP = {
  DRAFT: { bg: '#F1F5F9', text: '#475569', border: '#E2E8F0', label: 'Draft' },
  SCHEDULED: { bg: '#EEF2FF', text: '#4338CA', border: '#C7D2FE', label: 'Scheduled' },
  QUEUED: { bg: '#FFFBEB', text: '#B45309', border: '#FDE68A', label: 'Queued' },
  ACTIVE: { bg: '#ECFDF5', text: '#047857', border: '#A7F3D0', label: 'Sending' },
  PROCESSING: { bg: '#ECFDF5', text: '#047857', border: '#A7F3D0', label: 'Processing' },
  RUNNING: { bg: '#ECFDF5', text: '#047857', border: '#A7F3D0', label: 'Running' },
  PAUSED: { bg: '#FFF7ED', text: '#C2410C', border: '#FED7AA', label: 'Paused' },
  COMPLETED: { bg: '#EFF6FF', text: '#1D4ED8', border: '#BFDBFE', label: 'Completed' },
  FAILED: { bg: '#FEF2F2', text: '#DC2626', border: '#FECACA', label: 'Failed' },
  CANCELLED: { bg: '#F8FAFC', text: '#64748B', border: '#E2E8F0', label: 'Cancelled' },
  PENDING: { bg: '#FFFBEB', text: '#B45309', border: '#FDE68A', label: 'Pending' },
  SENT: { bg: '#ECFDF5', text: '#059669', border: '#A7F3D0', label: 'Sent' },
  DELIVERED: { bg: '#EFF6FF', text: '#2563EB', border: '#BFDBFE', label: 'Delivered' },
  READ: { bg: '#F0FDFA', text: '#0D9488', border: '#99F6E4', label: 'Read' },
};

const getStatusBadge = (status) => {
  const key = String(status || 'DRAFT').toUpperCase();
  return STATUS_STYLE_MAP[key] || { bg: '#F1F5F9', text: '#475569', border: '#E2E8F0', label: key };
};

const formatDateTime = (dateValue) => {
  if (!dateValue) return '—';
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

const getInitials = (name, phone) => {
  const clean = String(name || '').trim();
  if (clean) {
    const parts = clean.split(/\s+/);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return clean.slice(0, 2).toUpperCase();
  }
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.slice(-2) || 'MB';
};

export default function CampaignDetailScreen({ route, navigation }) {
  const routeCampaign = route?.params?.campaign || null;
  const campaignId = route?.params?.campaignId || routeCampaign?._id || routeCampaign?.id;

  const [campaign, setCampaign] = useState(routeCampaign);
  const [queueItems, setQueueItems] = useState([]);
  const [queueStats, setQueueStats] = useState(null);
  const [queuePage, setQueuePage] = useState(1);
  const [queuePages, setQueuePages] = useState(1);
  const [queueTotal, setQueueTotal] = useState(0);

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [loading, setLoading] = useState(true);
  const [queueLoading, setQueueLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const [selectedQueueItem, setSelectedQueueItem] = useState(null);

  const loadDetails = useCallback(
    async ({ page = 1, append = false, filter = statusFilter } = {}) => {
      if (!campaignId) {
        setErrorMessage('Missing campaign identifier.');
        setLoading(false);
        return;
      }

      if (!append) {
        setErrorMessage('');
      }

      try {
        const queueParams = { page, limit: 30 };
        if (filter && filter !== 'ALL') {
          queueParams.status = filter;
        }

        const [campRes, queueRes] = await Promise.all([
          page === 1 ? campaignService.getCampaignById(campaignId).catch(() => null) : Promise.resolve(null),
          campaignService.getCampaignQueuePage(campaignId, queueParams).catch(() => null),
        ]);

        if (campRes) {
          setCampaign(campRes);
        }

        if (queueRes) {
          const rows = Array.isArray(queueRes.data) ? queueRes.data : [];
          setQueueItems((prev) => (append ? [...prev, ...rows] : rows));
          setQueueStats(queueRes.stats || null);
          setQueuePage(queueRes.page || page);
          setQueuePages(queueRes.pages || 1);
          setQueueTotal(queueRes.total ?? rows.length);
        } else if (!append) {
          setQueueItems([]);
          setQueueTotal(0);
        }
      } catch (err) {
        setErrorMessage(
          err?.response?.data?.message ||
            err?.response?.data?.error ||
            err?.message ||
            'Unable to load campaign details.'
        );
      } finally {
        setLoading(false);
        setQueueLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [campaignId, statusFilter]
  );

  useEffect(() => {
    setLoading(true);
    loadDetails({ page: 1, append: false, filter: statusFilter });
  }, [campaignId]);

  const onRefresh = () => {
    setRefreshing(true);
    loadDetails({ page: 1, append: false, filter: statusFilter });
  };

  const handleFilterChange = (nextFilter) => {
    setStatusFilter(nextFilter);
    setQueueLoading(true);
    loadDetails({ page: 1, append: false, filter: nextFilter });
  };

  const handleLoadMore = () => {
    if (loadingMore || queuePage >= queuePages) return;
    setLoadingMore(true);
    loadDetails({ page: queuePage + 1, append: true, filter: statusFilter });
  };

  const runCampaignAction = async (actionType) => {
    if (!campaignId || actionLoading) return;
    setActionLoading(true);
    try {
      if (actionType === 'send') {
        await campaignService.sendCampaign(campaignId);
        Alert.alert('Campaign Launched', 'Messages have been queued for delivery.');
      } else if (actionType === 'pause') {
        await campaignService.pauseCampaign(campaignId);
        Alert.alert('Campaign Paused', 'Pending queue delivery has been paused.');
      } else if (actionType === 'resume') {
        await campaignService.resumeCampaign(campaignId);
        Alert.alert('Campaign Resumed', 'Queue dispatch has resumed.');
      } else if (actionType === 'cancel') {
        await campaignService.cancelCampaign(campaignId);
        Alert.alert('Campaign Cancelled', 'Remaining queued items were cancelled.');
      } else if (actionType === 'delete') {
        await campaignService.deleteCampaign(campaignId);
        Alert.alert('Campaign Deleted', 'The campaign was removed.');
        navigation.goBack();
        return;
      }
      await loadDetails({ page: 1, append: false, filter: statusFilter });
    } catch (err) {
      Alert.alert(
        'Action Failed',
        err?.response?.data?.message || err?.response?.data?.error || err?.message || 'Operation failed.'
      );
    } finally {
      setActionLoading(false);
    }
  };

  const confirmCancel = () => {
    Alert.alert(
      'Cancel Campaign?',
      'Any messages still pending in the queue will be marked as cancelled.',
      [
        { text: 'Keep Running', style: 'cancel' },
        { text: 'Cancel Campaign', style: 'destructive', onPress: () => runCampaignAction('cancel') },
      ]
    );
  };

  const confirmDelete = () => {
    Alert.alert(
      'Delete Campaign?',
      'This removes the campaign record permanently.',
      [
        { text: 'Keep', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => runCampaignAction('delete') },
      ]
    );
  };

  const derivedMetrics = useMemo(() => {
    const stats = campaign?.stats || {};
    const q = queueStats || {};
    const audienceArr = Array.isArray(campaign?.targetAudience) ? campaign.targetAudience : [];

    const totalTargeted =
      Number(stats.totalTargeted) ||
      Number(q.total) ||
      Number(campaign?.contactGroupId?.totalContacts) ||
      audienceArr.length ||
      queueTotal ||
      0;
    const sent = Math.max(Number(stats.sent || 0), Number(q.sent || 0));
    const delivered = Number(stats.delivered || 0);
    const read = Number(stats.read || 0);
    const replied = Number(stats.replied || 0);
    const failed = Math.max(Number(stats.failed || 0), Number(q.failed || 0));
    const pending = Number(q.pending || 0) + Number(q.scheduled || 0) + Number(q.processing || 0);

    const deliveryRate = sent > 0 ? Math.min(100, Math.round((delivered / sent) * 100)) : 0;
    const readRate = delivered > 0 ? Math.min(100, Math.round((read / delivered) * 100)) : 0;

    return { totalTargeted, sent, delivered, read, replied, failed, pending, deliveryRate, readRate };
  }, [campaign, queueStats, queueTotal]);

  const displayRecipients = useMemo(() => {
    // Prefer server CampaignQueue items; fall back to populated targetAudience if queue has not been materialized (e.g. draft or Meta campaign)
    let list = queueItems;
    if (list.length === 0 && statusFilter === 'ALL' && Array.isArray(campaign?.targetAudience) && campaign.targetAudience.length > 0) {
      list = campaign.targetAudience.map((contact, idx) => ({
        _id: contact._id || `aud-${idx}`,
        name: contact.name || 'Customer',
        phone: contact.phone || '—',
        status: String(campaign?.status || 'DRAFT').toUpperCase(),
        deliveryStatus: 'pending',
        personalizedMessage: campaign?.messageTemplate || '',
        isAudiencePreview: true,
      }));
    }

    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((item) => {
      const name = String(item.name || '').toLowerCase();
      const phone = String(item.phone || '').toLowerCase();
      const err = String(item.errorReason || '').toLowerCase();
      return name.includes(q) || phone.includes(q) || err.includes(q);
    });
  }, [queueItems, campaign, statusFilter, searchQuery]);

  const handleShareReport = async () => {
    if (!campaign) return;
    const statusInfo = getStatusBadge(campaign.status);
    const lines = [
      `MessBee Campaign Report: ${campaign.name || 'Untitled Campaign'}`,
      `Status: ${statusInfo.label} (${campaign.channelType || 'FREE_QR'})`,
      `Created: ${formatDateTime(campaign.createdAt)}`,
      `Target Audience: ${derivedMetrics.totalTargeted}`,
      `Sent: ${derivedMetrics.sent} | Delivered: ${derivedMetrics.delivered} (${derivedMetrics.deliveryRate}%)`,
      `Read: ${derivedMetrics.read} (${derivedMetrics.readRate}%) | Replied: ${derivedMetrics.replied} | Failed: ${derivedMetrics.failed}`,
      '',
      'Recipient Queue Snapshot:',
      ...displayRecipients.slice(0, 25).map((r, i) => `${i + 1}. ${r.name || 'Customer'} (${r.phone || '-'}) - ${r.status}`),
    ];

    try {
      await Share.share({
        title: `${campaign.name || 'Campaign'} Report`,
        message: lines.join('\n'),
      });
    } catch (err) {
      Alert.alert('Share Failed', err?.message || 'Could not export campaign report.');
    }
  };

  const upperStatus = String(campaign?.status || 'DRAFT').toUpperCase();
  const statusBadge = getStatusBadge(upperStatus);
  const canSend = ['DRAFT', 'SCHEDULED', 'FAILED'].includes(upperStatus);
  const canPause = ['ACTIVE', 'PROCESSING', 'RUNNING', 'QUEUED'].includes(upperStatus);
  const canResume = upperStatus === 'PAUSED';
  const canCancel = ['ACTIVE', 'PROCESSING', 'RUNNING', 'QUEUED', 'PAUSED', 'SCHEDULED'].includes(upperStatus);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <StatusBar style="dark" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.iconBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={22} color="#0F172A" />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {campaign?.name || 'Campaign Details'}
          </Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            {campaign?.channelType === 'META_CLOUD' ? 'Meta Official API' : 'WhatsApp QR Queue'}
          </Text>
        </View>
        <TouchableOpacity style={styles.iconBtn} onPress={handleShareReport} disabled={!campaign}>
          <Ionicons name="share-outline" size={20} color="#00875A" />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#00875A" />
          <Text style={styles.centerText}>Loading campaign & queue...</Text>
        </View>
      ) : errorMessage && !campaign ? (
        <View style={styles.centerBox}>
          <Ionicons name="alert-circle-outline" size={40} color="#EF4444" />
          <Text style={styles.errorTitle}>Failed to load campaign</Text>
          <Text style={styles.centerText}>{errorMessage}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={onRefresh}>
            <Text style={styles.retryBtnText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#00875A']} />}
        >
          {/* Top Overview Card */}
          <View style={styles.card}>
            <View style={styles.topStatusRow}>
              <View
                style={[
                  styles.statusBadge,
                  { backgroundColor: statusBadge.bg, borderColor: statusBadge.border },
                ]}
              >
                <Text style={[styles.statusBadgeText, { color: statusBadge.text }]}>{statusBadge.label}</Text>
              </View>
              <Text style={styles.timestampText}>{formatDateTime(campaign?.createdAt)}</Text>
            </View>

            <Text style={styles.campaignTitle}>{campaign?.name || 'Untitled Campaign'}</Text>
            {!!campaign?.description && (
              <Text style={styles.campaignDesc}>{campaign.description}</Text>
            )}

            {/* Metadata Grid */}
            <View style={styles.metaGrid}>
              <View style={styles.metaBox}>
                <Text style={styles.metaLabel}>Audience</Text>
                <Text style={styles.metaValue} numberOfLines={1}>
                  {campaign?.contactGroupId?.name ||
                    (Array.isArray(campaign?.targetAudience) && campaign.targetAudience.length > 0
                      ? `${campaign.targetAudience.length} Selected Contacts`
                      : 'All Matched')}
                </Text>
              </View>
              <View style={styles.metaBox}>
                <Text style={styles.metaLabel}>Throttle Delay</Text>
                <Text style={styles.metaValue}>
                  {campaign?.delayInterval ? `${campaign.delayInterval} ${campaign.delayUnit || 's'}` : campaign?.delayOption || '10s'}
                </Text>
              </View>
              <View style={styles.metaBox}>
                <Text style={styles.metaLabel}>Created By</Text>
                <Text style={styles.metaValue} numberOfLines={1}>
                  {campaign?.user?.name || 'Workspace Admin'}
                </Text>
              </View>
              <View style={styles.metaBox}>
                <Text style={styles.metaLabel}>Scheduled For</Text>
                <Text style={styles.metaValue} numberOfLines={1}>
                  {campaign?.scheduledDate || campaign?.scheduledAt
                    ? formatDateTime(campaign.scheduledDate || campaign.scheduledAt)
                    : 'Immediate'}
                </Text>
              </View>
            </View>

            {/* Lifecycle Action Buttons */}
            <View style={styles.actionsRow}>
              {canSend && (
                <TouchableOpacity
                  style={[styles.actionBtn, styles.primaryActionBtn]}
                  onPress={() => runCampaignAction('send')}
                  disabled={actionLoading}
                >
                  <Ionicons name="paper-plane" size={15} color="#FFFFFF" />
                  <Text style={styles.primaryActionText}>Launch Now</Text>
                </TouchableOpacity>
              )}
              {canPause && (
                <TouchableOpacity
                  style={[styles.actionBtn, styles.warnActionBtn]}
                  onPress={() => runCampaignAction('pause')}
                  disabled={actionLoading}
                >
                  <Ionicons name="pause" size={15} color="#B45309" />
                  <Text style={styles.warnActionText}>Pause</Text>
                </TouchableOpacity>
              )}
              {canResume && (
                <TouchableOpacity
                  style={[styles.actionBtn, styles.primaryActionBtn]}
                  onPress={() => runCampaignAction('resume')}
                  disabled={actionLoading}
                >
                  <Ionicons name="play" size={15} color="#FFFFFF" />
                  <Text style={styles.primaryActionText}>Resume</Text>
                </TouchableOpacity>
              )}
              {canCancel && (
                <TouchableOpacity
                  style={[styles.actionBtn, styles.outlineActionBtn]}
                  onPress={confirmCancel}
                  disabled={actionLoading}
                >
                  <Ionicons name="close-circle-outline" size={15} color="#475569" />
                  <Text style={styles.outlineActionText}>Cancel</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[styles.actionBtn, styles.dangerActionBtn]}
                onPress={confirmDelete}
                disabled={actionLoading}
              >
                <Ionicons name="trash-outline" size={15} color="#DC2626" />
                <Text style={styles.dangerActionText}>Delete</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Metrics Funnel Card */}
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <Text style={styles.sectionTitle}>Delivery Funnel</Text>
              {actionLoading && <ActivityIndicator size="small" color="#00875A" />}
            </View>

            <View style={styles.kpiGrid}>
              <View style={styles.kpiBox}>
                <Text style={styles.kpiValue}>{derivedMetrics.totalTargeted}</Text>
                <Text style={styles.kpiLabel}>Targeted</Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={[styles.kpiValue, { color: '#059669' }]}>{derivedMetrics.sent}</Text>
                <Text style={styles.kpiLabel}>Sent</Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={[styles.kpiValue, { color: '#2563EB' }]}>{derivedMetrics.delivered}</Text>
                <Text style={styles.kpiLabel}>Delivered</Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={[styles.kpiValue, { color: '#0D9488' }]}>{derivedMetrics.read}</Text>
                <Text style={styles.kpiLabel}>Read</Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={[styles.kpiValue, { color: '#7C3AED' }]}>{derivedMetrics.replied}</Text>
                <Text style={styles.kpiLabel}>Replied</Text>
              </View>
              <View style={styles.kpiBox}>
                <Text style={[styles.kpiValue, { color: '#DC2626' }]}>{derivedMetrics.failed}</Text>
                <Text style={styles.kpiLabel}>Failed</Text>
              </View>
            </View>

            <View style={styles.progressSection}>
              <View style={styles.progressLabelRow}>
                <Text style={styles.progressLabel}>Delivery Rate</Text>
                <Text style={styles.progressPct}>{derivedMetrics.deliveryRate}%</Text>
              </View>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${derivedMetrics.deliveryRate}%`, backgroundColor: '#2563EB' }]} />
              </View>

              <View style={[styles.progressLabelRow, { marginTop: 10 }]}>
                <Text style={styles.progressLabel}>Read Rate</Text>
                <Text style={styles.progressPct}>{derivedMetrics.readRate}%</Text>
              </View>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${derivedMetrics.readRate}%`, backgroundColor: '#00875A' }]} />
              </View>
            </View>
          </View>

          {/* Message Content Card */}
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <Text style={styles.sectionTitle}>Message Content</Text>
              {!!campaign?.templateName && (
                <View style={styles.templatePill}>
                  <Text style={styles.templatePillText}>{campaign.templateName}</Text>
                </View>
              )}
            </View>
            <View style={styles.messageBubble}>
              {campaign?.headerType && campaign.headerType !== 'None' && (
                <Text style={styles.messageHeaderTag}>Header: {campaign.headerType}</Text>
              )}
              <Text style={styles.messageBodyText}>
                {campaign?.messageTemplate || 'No message template content recorded.'}
              </Text>
            </View>
          </View>

          {/* Queue & Recipients Card */}
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <Text style={styles.sectionTitle}>
                Recipients & Queue ({queueTotal || displayRecipients.length})
              </Text>
              <TouchableOpacity onPress={onRefresh} style={styles.refreshMiniBtn}>
                <Ionicons name="refresh" size={15} color="#00875A" />
                <Text style={styles.refreshMiniText}>Sync</Text>
              </TouchableOpacity>
            </View>

            {/* Filter Chips */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterChipsRow}
            >
              {QUEUE_FILTERS.map((f) => {
                const active = statusFilter === f.key;
                return (
                  <TouchableOpacity
                    key={f.key}
                    style={[styles.filterChip, active && styles.filterChipActive]}
                    onPress={() => handleFilterChange(f.key)}
                  >
                    <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                      {f.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Search */}
            <View style={styles.searchBox}>
              <Ionicons name="search-outline" size={16} color="#94A3B8" />
              <TextInput
                style={styles.searchInput}
                placeholder="Search recipient name or phone..."
                placeholderTextColor="#94A3B8"
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery('')}>
                  <Ionicons name="close-circle" size={16} color="#94A3B8" />
                </TouchableOpacity>
              )}
            </View>

            {queueLoading ? (
              <View style={styles.queueLoadingBox}>
                <ActivityIndicator size="small" color="#00875A" />
                <Text style={styles.centerText}>Filtering recipients...</Text>
              </View>
            ) : displayRecipients.length === 0 ? (
              <View style={styles.emptyQueueBox}>
                <Ionicons name="people-outline" size={32} color="#CBD5E1" />
                <Text style={styles.emptyQueueTitle}>No recipients found</Text>
                <Text style={styles.emptyQueueSub}>
                  {statusFilter === 'ALL'
                    ? 'Launch the campaign to populate individual queue dispatches.'
                    : `No recipients currently have ${statusFilter.toLowerCase()} status.`}
                </Text>
              </View>
            ) : (
              displayRecipients.map((item, idx) => {
                const itemBadge = getStatusBadge(item.deliveryStatus === 'read' || item.deliveryStatus === 'delivered' ? item.deliveryStatus : item.status);
                return (
                  <TouchableOpacity
                    key={item._id || `q-${idx}`}
                    style={styles.recipientRow}
                    onPress={() => setSelectedQueueItem(item)}
                    activeOpacity={0.75}
                  >
                    <View style={styles.recipientAvatar}>
                      <Text style={styles.recipientAvatarText}>{getInitials(item.name, item.phone)}</Text>
                    </View>
                    <View style={styles.recipientInfo}>
                      <Text style={styles.recipientName} numberOfLines={1}>
                        {item.name || 'Customer'}
                      </Text>
                      <Text style={styles.recipientPhone}>{item.phone || '—'}</Text>
                      {!!item.errorReason && (
                        <Text style={styles.recipientError} numberOfLines={1}>
                          Error: {item.errorReason}
                        </Text>
                      )}
                      {!item.errorReason && (item.sentAt || item.scheduledFor) && (
                        <Text style={styles.recipientTime}>
                          {item.sentAt ? `Sent ${formatDateTime(item.sentAt)}` : `Queued ${formatDateTime(item.scheduledFor)}`}
                        </Text>
                      )}
                    </View>
                    <View
                      style={[
                        styles.miniStatusBadge,
                        { backgroundColor: itemBadge.bg, borderColor: itemBadge.border },
                      ]}
                    >
                      <Text style={[styles.miniStatusText, { color: itemBadge.text }]}>
                        {itemBadge.label}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })
            )}

            {queuePage < queuePages && (
              <TouchableOpacity
                style={styles.loadMoreBtn}
                onPress={handleLoadMore}
                disabled={loadingMore}
              >
                {loadingMore ? (
                  <ActivityIndicator size="small" color="#00875A" />
                ) : (
                  <Text style={styles.loadMoreText}>
                    Load More ({queuePage} / {queuePages})
                  </Text>
                )}
              </TouchableOpacity>
            )}
          </View>
        </ScrollView>
      )}

      {/* Recipient Dispatch Inspection Modal */}
      <Modal
        visible={!!selectedQueueItem}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedQueueItem(null)}
      >
        <TouchableOpacity
          style={styles.modalBackdrop}
          activeOpacity={1}
          onPress={() => setSelectedQueueItem(null)}
        >
          <View style={styles.modalCard} onStartShouldSetResponder={() => true}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Dispatch Record</Text>
              <TouchableOpacity onPress={() => setSelectedQueueItem(null)}>
                <Ionicons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            {selectedQueueItem && (
              <>
                <Text style={styles.modalRecipientName}>{selectedQueueItem.name || 'Customer'}</Text>
                <Text style={styles.modalRecipientPhone}>{selectedQueueItem.phone}</Text>

                <View style={styles.modalMetaRow}>
                  <Text style={styles.modalMetaLabel}>Queue State:</Text>
                  <Text style={styles.modalMetaValue}>{selectedQueueItem.status}</Text>
                </View>
                <View style={styles.modalMetaRow}>
                  <Text style={styles.modalMetaLabel}>Delivery:</Text>
                  <Text style={styles.modalMetaValue}>{selectedQueueItem.deliveryStatus || 'pending'}</Text>
                </View>
                <View style={styles.modalMetaRow}>
                  <Text style={styles.modalMetaLabel}>Retries:</Text>
                  <Text style={styles.modalMetaValue}>{selectedQueueItem.retryCount ?? 0}</Text>
                </View>
                {!!selectedQueueItem.sentAt && (
                  <View style={styles.modalMetaRow}>
                    <Text style={styles.modalMetaLabel}>Sent At:</Text>
                    <Text style={styles.modalMetaValue}>{formatDateTime(selectedQueueItem.sentAt)}</Text>
                  </View>
                )}
                {!!selectedQueueItem.deliveredAt && (
                  <View style={styles.modalMetaRow}>
                    <Text style={styles.modalMetaLabel}>Delivered At:</Text>
                    <Text style={styles.modalMetaValue}>{formatDateTime(selectedQueueItem.deliveredAt)}</Text>
                  </View>
                )}
                {!!selectedQueueItem.errorReason && (
                  <View style={styles.errorCallout}>
                    <Text style={styles.errorCalloutTitle}>Failure Reason</Text>
                    <Text style={styles.errorCalloutText}>{selectedQueueItem.errorReason}</Text>
                  </View>
                )}

                <Text style={styles.modalPreviewHeading}>Personalized Message</Text>
                <View style={styles.messageBubble}>
                  <Text style={styles.messageBodyText}>
                    {selectedQueueItem.personalizedMessage || campaign?.messageTemplate || '—'}
                  </Text>
                </View>
              </>
            )}
          </View>
        </TouchableOpacity>
      </Modal>

      <QuickBottomBar navigation={navigation} activeTab="Home" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  headerSub: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 96,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  centerText: {
    marginTop: 8,
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
  },
  errorTitle: {
    marginTop: 10,
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  retryBtn: {
    marginTop: 16,
    backgroundColor: '#00875A',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  topStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  timestampText: {
    fontSize: 11.5,
    color: '#64748B',
  },
  campaignTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 4,
  },
  campaignDesc: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 19,
    marginBottom: 12,
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  metaBox: {
    width: '48%',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  metaLabel: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
    marginBottom: 2,
  },
  metaValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  primaryActionBtn: {
    backgroundColor: '#00875A',
  },
  primaryActionText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  warnActionBtn: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  warnActionText: {
    color: '#B45309',
    fontSize: 12.5,
    fontWeight: '700',
  },
  outlineActionBtn: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  outlineActionText: {
    color: '#475569',
    fontSize: 12.5,
    fontWeight: '700',
  },
  dangerActionBtn: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  dangerActionText: {
    color: '#DC2626',
    fontSize: 12.5,
    fontWeight: '700',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  kpiBox: {
    width: '31.5%',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  kpiValue: {
    fontSize: 19,
    fontWeight: '900',
    color: '#0F172A',
  },
  kpiLabel: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
    marginTop: 2,
  },
  progressSection: {
    marginTop: 14,
  },
  progressLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  progressPct: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  progressTrack: {
    height: 7,
    backgroundColor: '#E2E8F0',
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  templatePill: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  templatePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#047857',
  },
  messageBubble: {
    backgroundColor: '#F0FDF4',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#DCFCE7',
  },
  messageHeaderTag: {
    fontSize: 11,
    fontWeight: '700',
    color: '#047857',
    marginBottom: 4,
  },
  messageBodyText: {
    fontSize: 13,
    color: '#0F172A',
    lineHeight: 19,
  },
  refreshMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#ECFDF5',
  },
  refreshMiniText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#00875A',
  },
  filterChipsRow: {
    gap: 8,
    paddingBottom: 10,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
  },
  filterChipActive: {
    backgroundColor: '#00875A',
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    height: 40,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 13,
    color: '#0F172A',
  },
  queueLoadingBox: {
    paddingVertical: 24,
    alignItems: 'center',
  },
  emptyQueueBox: {
    paddingVertical: 28,
    alignItems: 'center',
  },
  emptyQueueTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#334155',
    marginTop: 8,
  },
  emptyQueueSub: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: 16,
  },
  recipientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  recipientAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  recipientAvatarText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#334155',
  },
  recipientInfo: {
    flex: 1,
    marginRight: 8,
  },
  recipientName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  recipientPhone: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  recipientTime: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  recipientError: {
    fontSize: 11,
    color: '#DC2626',
    marginTop: 2,
    fontWeight: '600',
  },
  miniStatusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  miniStatusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  loadMoreBtn: {
    marginTop: 12,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#F0FDF4',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#DCFCE7',
  },
  loadMoreText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#00875A',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalRecipientName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalRecipientPhone: {
    fontSize: 13,
    color: '#64748B',
    marginBottom: 12,
  },
  modalMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: '#F8FAFC',
  },
  modalMetaLabel: {
    fontSize: 12.5,
    color: '#64748B',
    fontWeight: '600',
  },
  modalMetaValue: {
    fontSize: 12.5,
    color: '#0F172A',
    fontWeight: '700',
  },
  errorCallout: {
    marginTop: 10,
    backgroundColor: '#FEF2F2',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorCalloutTitle: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#B91C1C',
  },
  errorCalloutText: {
    fontSize: 12,
    color: '#DC2626',
    marginTop: 2,
  },
  modalPreviewHeading: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    marginTop: 12,
    marginBottom: 6,
  },
});
