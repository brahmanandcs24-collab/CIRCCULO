import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { EmptyState, ErrorState, Loading, Screen } from '../components/ui';
import { api } from '../lib/api';
import { fmtAgo } from '../lib/format';
import { useQuery } from '../lib/hooks';
import type { AppNotification } from '../lib/types';
import { colors, font, radius } from '../theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];
const ICON: Record<string, IconName> = {
  rental_request: 'mail-unread-outline', rental_update: 'swap-horizontal-outline', rental_reminder: 'alarm-outline', return_reminder: 'return-down-back-outline',
  purchase_request: 'pricetag-outline', purchase_update: 'pricetags-outline', listing_update: 'cube-outline', report_update: 'flag-outline', account: 'person-circle-outline',
};

export default function Notifications() {
  const router = useRouter();
  const q = useQuery(async () => (await api.get<{ items: AppNotification[]; unread: number }>('/notifications')).data, []);

  const open = async (n: AppNotification) => {
    if (!n.isRead) api.post(`/notifications/${n._id}/read`).then(() => q.refetch()).catch(() => undefined);
    if (n.data?.rentalId) router.push({ pathname: '/booking/[id]', params: { id: n.data.rentalId } });
    else if (n.data?.purchaseId) router.push({ pathname: '/purchase/[id]', params: { id: n.data.purchaseId } });
    else if (n.data?.productId) router.push({ pathname: '/product/[id]', params: { id: n.data.productId } });
  };
  const readAll = () => api.post('/notifications/read-all').then(() => q.refetch()).catch(() => undefined);

  return (
    <Screen back title="Notifications" scroll={false} padded={false}
      right={(q.data?.unread ?? 0) > 0 ? <Pressable onPress={readAll} hitSlop={8}><Ionicons name="checkmark-done" size={22} color={colors.primary} /></Pressable> : null}>
      {q.loading ? <Loading /> : q.error && !q.data ? <ErrorState message={q.error} onRetry={q.reload} /> : (
        <FlatList
          data={q.data?.items ?? []}
          keyExtractor={(n) => n._id}
          contentContainerStyle={{ padding: 16, gap: 10 }}
          refreshing={q.refreshing}
          onRefresh={q.refetch}
          ListEmptyComponent={<EmptyState icon="notifications-off-outline" title="No notifications" message="Updates about your requests and listings show up here." />}
          renderItem={({ item: n }) => (
            <Pressable onPress={() => open(n)} style={[styles.item, !n.isRead && styles.unread]}>
              <View style={styles.icon}><Ionicons name={ICON[n.type] ?? 'notifications-outline'} size={20} color={colors.primary} /></View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.title}>{n.title}</Text>
                <Text style={styles.body}>{n.body}</Text>
                <Text style={styles.time}>{fmtAgo(n.createdAt)}</Text>
              </View>
              {!n.isRead && <View style={styles.dot} />}
            </Pressable>
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: '#fff', borderRadius: radius.lg, padding: 14 },
  unread: { backgroundColor: colors.primaryTint, borderWidth: 1, borderColor: colors.primarySoft },
  icon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  title: { fontWeight: font.bold, color: colors.text, fontSize: 14 },
  body: { color: colors.textMuted, fontSize: 13, marginTop: 2, lineHeight: 18 },
  time: { color: '#94A3B8', fontSize: 11, marginTop: 4 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.primary, marginTop: 4 },
});
