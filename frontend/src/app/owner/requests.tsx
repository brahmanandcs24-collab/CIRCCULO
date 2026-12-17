import React, { useState } from 'react';
import { FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Badge, Card, Chip, EmptyState, ErrorState, Loading, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { fmtRange, money, PURCHASE_STATUS, RENTAL_STATUS } from '../../lib/format';
import { useQuery } from '../../lib/hooks';
import type { Purchase, Rental } from '../../lib/types';
import { colors, font, radius } from '../../theme';

const TABS = {
  pending: { label: 'Pending', rental: 'pending', purchase: 'pending' },
  accepted: { label: 'Accepted', rental: 'accepted,active,return_requested,overdue,disputed', purchase: 'accepted' },
  done: { label: 'Completed', rental: 'completed,resolved', purchase: 'completed' },
  closed: { label: 'Declined', rental: 'rejected,cancelled', purchase: 'rejected,cancelled' },
} as const;
type Tab = keyof typeof TABS;

type Row = { kind: 'rental'; data: Rental } | { kind: 'purchase'; data: Purchase };

/** Incoming rental + purchase requests, grouped by status. */
export default function OwnerRequests() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>((params.tab as Tab) in TABS ? (params.tab as Tab) : 'pending');

  const q = useQuery<Row[]>(async () => {
    const [r, p] = await Promise.all([
      api.get<{ items: Rental[] }>('/rentals/incoming', { params: { status: TABS[tab].rental } }),
      api.get<{ items: Purchase[] }>('/purchases/incoming', { params: { status: TABS[tab].purchase } }),
    ]);
    const rows: Row[] = [...r.data.items.map((data) => ({ kind: 'rental' as const, data })), ...p.data.items.map((data) => ({ kind: 'purchase' as const, data }))];
    return rows.sort((a, b) => +new Date(b.data.createdAt) - +new Date(a.data.createdAt));
  }, [tab]);

  return (
    <Screen back title="Requests" scroll={false} padded={false}>
      <View style={{ flexDirection: 'row', padding: 16, paddingBottom: 8 }}>
        {(Object.keys(TABS) as Tab[]).map((k) => <Chip key={k} label={TABS[k].label} selected={tab === k} onPress={() => setTab(k)} />)}
      </View>
      {q.loading ? <Loading /> : q.error && !q.data ? <ErrorState message={q.error} onRetry={q.reload} /> : (
        <FlatList
          data={q.data ?? []}
          keyExtractor={(i) => `${i.kind}-${i.data._id}`}
          contentContainerStyle={{ padding: 16, paddingTop: 8, gap: 12 }}
          refreshing={q.refreshing}
          onRefresh={q.refetch}
          ListEmptyComponent={<EmptyState icon="mail-open-outline" title="No requests" message="Rental and purchase requests for your items will appear here." />}
          renderItem={({ item }) => {
            const rental = item.kind === 'rental';
            const r = item.data as Rental; const p = item.data as Purchase;
            const tone = rental ? RENTAL_STATUS[r.status] : PURCHASE_STATUS[p.status];
            const who = rental ? r.customer : p.buyer;
            return (
              <Card onPress={() => router.push({ pathname: rental ? '/booking/[id]' : '/purchase/[id]', params: { id: item.data._id } })} style={{ flexDirection: 'row' }}>
                <Image source={{ uri: item.data.productSnapshot.image }} style={styles.img} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={styles.type}>{rental ? 'RENTAL' : 'PURCHASE'}</Text>
                    <Badge label={tone.label} fg={tone.fg} bg={tone.bg} />
                  </View>
                  <Text style={styles.title} numberOfLines={1}>{item.data.productSnapshot.title}</Text>
                  <Text style={styles.meta}>{who.name}{rental ? ` · ${fmtRange(r.startDate, r.endDate)}` : ''}</Text>
                  <Text style={styles.price}>{money(rental ? r.rentTotal : p.price)}</Text>
                </View>
              </Card>
            );
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  img: { width: 72, height: 72, borderRadius: radius.md, backgroundColor: colors.border },
  type: { fontSize: 11, fontWeight: font.bold, color: colors.textMuted, letterSpacing: 1 },
  title: { fontSize: 15, fontWeight: font.bold, color: colors.text, marginTop: 4 },
  meta: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  price: { fontWeight: font.heavy, color: colors.primaryDark, marginTop: 4 },
});
