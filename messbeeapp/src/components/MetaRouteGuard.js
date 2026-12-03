import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { authService } from '../services/api';

/**
 * Matches web MetaRouteGuard.jsx:
 * Blocks Free QR (`whatsappChannelType === 'free_qr'`) users from Meta WABA-exclusive
 * features (Broadcast Campaigns, Approved Templates, Automation Flows, Meta API),
 * while allowing full access to Business Verified / Paid WABA users.
 */
export default function MetaRouteGuard({ children, featureName = 'Meta Cloud Feature' }) {
  const navigation = useNavigation();
  const [checking, setChecking] = useState(true);
  const [isFreeTier, setIsFreeTier] = useState(false);

  useEffect(() => {
    let mounted = true;
    const checkUserTier = async () => {
      try {
        const user = await authService.getCurrentUser();
        if (mounted) {
          setIsFreeTier(user?.whatsappChannelType === 'free_qr');
        }
      } catch {
        if (mounted) setIsFreeTier(false);
      } finally {
        if (mounted) setChecking(false);
      }
    };
    checkUserTier();
    return () => {
      mounted = false;
    };
  }, []);

  if (checking) {
    return (
      <SafeAreaView style={styles.loadingWrap}>
        <ActivityIndicator size="large" color="#00875A" />
      </SafeAreaView>
    );
  }

  if (!isFreeTier) {
    return children;
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="chevron-back" size={24} color="#0F172A" />
        </TouchableOpacity>
        <Text style={styles.topBarTitle}>{featureName}</Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.card}>
          <View style={styles.lockCircle}>
            <Ionicons name="lock-closed" size={34} color="#4F46E5" />
          </View>

          <View style={styles.channelPill}>
            <View style={styles.channelDot} />
            <Text style={styles.channelText}>Active: Free WhatsApp Web (QR Scan)</Text>
          </View>

          <Text style={styles.title}>{featureName} Requires Meta WABA</Text>

          <Text style={styles.desc}>
            This feature is powered by Meta&apos;s Official WhatsApp Cloud API. Your Free QR
            account includes 1-on-1 Chat, Media Sharing, Contacts &amp; CRM, and Full Commerce
            &amp; Inventory.
          </Text>

          <View style={styles.infoBox}>
            <Text style={styles.infoHeading}>Locked on Free QR Plan:</Text>
            <Text style={styles.infoItem}>• Broadcast Campaigns &amp; Bulk Messaging</Text>
            <Text style={styles.infoItem}>• Official Meta Approved Templates</Text>
            <Text style={styles.infoItem}>• Automation &amp; Webhook Flow Builder</Text>
          </View>

          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => navigation.navigate('WhatsAppConfig')}
            activeOpacity={0.85}
          >
            <Ionicons name="shield-checkmark-outline" size={18} color="#FFFFFF" />
            <Text style={styles.primaryBtnText}>Connect Official Meta WABA</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() => navigation.navigate('MainTabs', { screen: 'Chats' })}
            activeOpacity={0.85}
          >
            <Ionicons name="chatbubbles-outline" size={18} color="#00875A" />
            <Text style={styles.secondaryBtnText}>Open Free 1-on-1 Chat</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/**
 * HOC wrapper to guard any screen component in RootNavigator / BottomTabNavigator.
 */
export const withMetaGuard = (Component, featureName) => {
  return function GuardedScreen(props) {
    return (
      <MetaRouteGuard featureName={featureName}>
        <Component {...props} />
      </MetaRouteGuard>
    );
  };
};

const styles = StyleSheet.create({
  loadingWrap: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  backBtn: {
    width: 32,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  topBarTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 4,
  },
  lockCircle: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  channelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    marginBottom: 14,
  },
  channelDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#F59E0B',
    marginRight: 6,
  },
  channelText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#92400E',
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 10,
  },
  desc: {
    fontSize: 13.5,
    lineHeight: 20,
    color: '#64748B',
    textAlign: 'center',
    marginBottom: 18,
  },
  infoBox: {
    width: '100%',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 20,
  },
  infoHeading: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 6,
  },
  infoItem: {
    fontSize: 12.5,
    color: '#475569',
    lineHeight: 19,
  },
  primaryBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#4F46E5',
    paddingVertical: 14,
    borderRadius: 12,
    marginBottom: 10,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
  },
  secondaryBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingVertical: 13,
    borderRadius: 12,
  },
  secondaryBtnText: {
    color: '#00875A',
    fontSize: 14,
    fontWeight: '700',
  },
});
