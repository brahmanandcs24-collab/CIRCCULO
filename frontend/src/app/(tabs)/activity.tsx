import React, { useState } from 'react';
import { FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Badge, Card, Chip, EmptyState, ErrorState, Loading } from '../../components/ui';
import { api } from '../../lib/api';
import { fmtRange, money, PURCHASE_STATUS, RENTAL_STATUS } from '../../lib/format';
import { useQuery } from '../../lib/hooks';
import type { Purchase, Rental } from '../../lib/types';
import { colors, font, radius, space } from '../../theme';

const FILTERS = {
  all: { label: 'All', statuses: '' },
  requests: { label: 'Requests', statuses: 'pending' },
  active: { label: 'Active', statuses: 'accepted,active,return_requested,overdue,disputed' },
  history: { label: 'History', statuses: 'completed,resolved,rejected,cancelled' },
} as const;
type FilterKey = keyof typeof FILTERS;

/** Customer dashboard: my rental requests, active rentals, purchase requests and booking history. */
export default function Activity() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [kind, setKind] = useState<'rentals' | 'purchases'>('rentals');
  const [filter, setFilter] = useState<FilterKey>('all');
  const statuses = FILTERS[filter].statuses;

  const q = useQuery<(Rental | Purchase)[]>(async () => {
    const { data } = await api.get<{ items: (Rental | Purchase)[] }>(kind === 'rentals' ? '/rentals/mine' : '/purchases/mine', { params: { status: statuses || undefined } });
    return data.items;
  }, [kind, statuses]);

  const open = (id: string) => router.push({ pathname: kind === 'rentals' ? '/booking/[id]' : '/purchase/[id]', params: { id } });

  return (
    <View style={[styles.wrap, { paddingTop: insets.top }]}>
      <View style={{ padding: space.lg, paddingBottom: 8 }}>
        <Text style={styles.h1}>My activity</Text>
        <View style={styles.seg}>
          {(['rentals', 'purchases'] as const).map((k) => (
            <Pressable key={k} onPress={() => setKind(k)} style={[styles.segBtn, kind === k && styles.segOn]}>
              <Text style={[styles.segText, kind === k && { color: '#fff' }]}>{k === 'rentals' ? 'Rentals' : 'Purchases'}</Text>
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: 'row', marginTop: 12 }}>
          {(Object.keys(FILTERS) as FilterKey[]).map((k) => <Chip key={k} label={FILTERS[k].label} selected={filter === k} onPress={() => setFilter(k)} />)}
        </View>
      </View>
      {q.loading ? <Loading /> : q.error && !q.data ? <ErrorState message={q.error} onRetry={q.reload} /> : (
        <FlatList
          data={q.data ?? []}
          keyExtractor={(i) => i._id}
          contentContainerStyle={{ padding: space.lg, paddingTop: 4, gap: 12 }}
          refreshing={q.refreshing}
          onRefresh={q.refetch}
          ListEmptyComponent={<EmptyState icon="receipt-outline" title="Nothing here yet" message={kind === 'rentals' ? 'Your rental requests and bookings will show up here.' : 'Your purchase requests will show up here.'} actionLabel="Browse items" onAction={() => router.push('/explore')} />}
          renderItem={({ item }) => {
            const isRental = kind === 'rentals';
            const r = item as Rental; const p = item as Purchase;
            const tone = isRental ? RENTAL_STATUS[r.status] : PURCHASE_STATUS[p.status];
            return (
              <Card onPress={() => open(item._id)} style={{ flexDirection: 'row' }}>
                <Image source={{ uri: item.productSnapshot.image }} style={styles.img} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.title} numberOfLines={1}>{item.productSnapshot.title}</Text>
                  <Text style={styles.meta}>{isRental ? fmtRange(r.startDate, r.endDate) : 'Purchase request'}</Text>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                    <Badge label={tone.label} fg={tone.fg} bg={tone.bg} />
                    <Text style={styles.price}>{money(isRental ? r.grandTotal : p.price)}</Text>
                  </View>
                </View>
              </Card>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  h1: { fontSize: 26, fontWeight: font.heavy, color: colors.text, marginBottom: 14 },
  seg: { flexDirection: 'row', backgroundColor: '#E8EEEA', borderRadius: radius.pill, padding: 4 },
  segBtn: { flex: 1, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  segOn: { backgroundColor: colors.primary },
  segText: { fontWeight: font.bold, color: colors.textMuted },
  img: { width: 72, height: 72, borderRadius: radius.md, backgroundColor: colors.border },
  title: { fontSize: 15, fontWeight: font.bold, color: colors.text },
  meta: { fontSize: 12, color: colors.textMuted, marginTop: 3 },
  price: { fontWeight: font.heavy, color: colors.primaryDark },
});
