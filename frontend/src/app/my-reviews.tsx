import React from 'react';
import { FlatList, Image, Text, View } from 'react-native';
import { Card, EmptyState, ErrorState, Loading, Rating, Screen } from '../components/ui';
import { api } from '../lib/api';
import { fmtAgo } from '../lib/format';
import { useQuery } from '../lib/hooks';
import type { Review } from '../lib/types';
import { colors, font } from '../theme';

export default function MyReviews() {
  const q = useQuery(async () => (await api.get<{ items: Review[] }>('/reviews/mine')).data.items, []);
  return (
    <Screen back title="My reviews" scroll={false} padded={false}>
      {q.loading ? <Loading /> : q.error && !q.data ? <ErrorState message={q.error} onRetry={q.reload} /> : (
        <FlatList
          data={q.data ?? []}
          keyExtractor={(r) => r._id}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          refreshing={q.refreshing}
          onRefresh={q.refetch}
          ListEmptyComponent={<EmptyState icon="star-outline" title="No reviews yet" message="After a rental or purchase is completed you can review it from the booking page." />}
          renderItem={({ item: r }) => (
            <Card>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Image source={{ uri: r.product?.images?.[0] }} style={{ width: 48, height: 48, borderRadius: 10, backgroundColor: colors.border }} />
                <Text style={{ flex: 1, marginHorizontal: 10, fontWeight: font.bold, color: colors.text }} numberOfLines={1}>{r.product?.title}</Text>
                <Rating value={r.rating} />
              </View>
              {!!r.comment && <Text style={{ marginTop: 10, color: colors.text, lineHeight: 20 }}>{r.comment}</Text>}
              <Text style={{ marginTop: 6, color: colors.textMuted, fontSize: 12 }}>{fmtAgo(r.createdAt)}</Text>
            </Card>
          )}
        />
      )}
    </Screen>
  );
}
