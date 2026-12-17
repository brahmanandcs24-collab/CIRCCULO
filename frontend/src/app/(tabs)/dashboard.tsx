import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Button, Card, ErrorState, Loading, Screen, SectionHeader } from '../../components/ui';
import { api } from '../../lib/api';
import { money } from '../../lib/format';
import { useQuery } from '../../lib/hooks';
import type { OwnerStats } from '../../lib/types';
import { colors, font, radius } from '../../theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export default function OwnerDashboard() {
  const router = useRouter();
  const q = useQuery(async () => (await api.get<{ stats: OwnerStats }>('/products/mine/stats')).data.stats, []);
  const s = q.data;

  const Stat = ({ icon, label, value, onPress }: { icon: IconName; label: string; value: string | number; onPress?: () => void }) => (
    <Pressable onPress={onPress} style={styles.stat}>
      <View style={styles.statIcon}><Ionicons name={icon} size={20} color={colors.primary} /></View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </Pressable>
  );

  return (
    <Screen refreshing={q.refreshing} onRefresh={q.refetch}>
      <Text style={styles.h1}>Owner dashboard</Text>
      <Button title="Add new listing" icon="add-circle-outline" onPress={() => router.push('/owner/add')} style={{ marginVertical: 14 }} />
      {q.loading ? <Loading /> : q.error && !s ? <ErrorState message={q.error} onRetry={q.reload} /> : s && (
        <>
          <Card style={styles.earn}>
            <Text style={styles.earnLabel}>Total earnings</Text>
            <Text style={styles.earnValue}>{money(s.earnings.total)}</Text>
            <Text style={styles.earnSub}>Rentals {money(s.earnings.rent)} · Sales {money(s.earnings.sales)}</Text>
          </Card>
          <View style={styles.grid}>
            <Stat icon="cube-outline" label="Total listings" value={s.totalListings} onPress={() => router.push('/owner/listings')} />
            <Stat icon="checkmark-circle-outline" label="Active listings" value={s.activeListings} onPress={() => router.push('/owner/listings')} />
            <Stat icon="time-outline" label="Pending requests" value={s.pendingRequests} onPress={() => router.push({ pathname: '/owner/requests', params: { tab: 'pending' } })} />
            <Stat icon="thumbs-up-outline" label="Accepted" value={s.acceptedRequests} onPress={() => router.push({ pathname: '/owner/requests', params: { tab: 'accepted' } })} />
            <Stat icon="trophy-outline" label="Completed" value={s.completedTransactions} onPress={() => router.push({ pathname: '/owner/requests', params: { tab: 'done' } })} />
          </View>
        </>
      )}
      <SectionHeader title="Manage" />
      <Card style={{ padding: 0 }}>
        {([
          ['list-outline', 'My listings', 'Edit, pause or delete items', '/owner/listings'],
          ['mail-unread-outline', 'Rental & purchase requests', 'Accept, reject and update status', '/owner/requests'],
        ] as [IconName, string, string, string][]).map(([icon, t, sub, href], i) => (
          <Pressable key={t} onPress={() => router.push(href as never)} style={[styles.link, i === 0 && { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
            <Ionicons name={icon} size={22} color={colors.primary} />
            <View style={{ flex: 1, marginLeft: 12 }}><Text style={styles.linkTitle}>{t}</Text><Text style={styles.linkSub}>{sub}</Text></View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  h1: { fontSize: 26, fontWeight: font.heavy, color: colors.text },
  earn: { backgroundColor: colors.primary, marginBottom: 14 },
  earnLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 13, fontWeight: font.semibold },
  earnValue: { color: '#fff', fontSize: 34, fontWeight: font.heavy, marginTop: 4 },
  earnSub: { color: 'rgba(255,255,255,0.85)', fontSize: 13, marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  stat: { width: '47.5%', backgroundColor: '#fff', borderRadius: radius.lg, padding: 16 },
  statIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  statValue: { fontSize: 26, fontWeight: font.heavy, color: colors.text },
  statLabel: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
  link: { flexDirection: 'row', alignItems: 'center', padding: 16 },
  linkTitle: { fontWeight: font.bold, color: colors.text, fontSize: 15 },
  linkSub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
});
