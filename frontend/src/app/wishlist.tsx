import React from 'react';
import { FlatList } from 'react-native';
import { EmptyState, ErrorState, Loading, Screen } from '../components/ui';
import { ProductCard } from '../components/ProductCard';
import { api } from '../lib/api';
import { useQuery } from '../lib/hooks';
import type { Product } from '../lib/types';
import { useWishlist } from '../store/wishlist';
import { useRouter } from 'expo-router';

export default function Wishlist() {
  const router = useRouter();
  const ids = useWishlist((s) => s.ids);
  const toggle = useWishlist((s) => s.toggle);
  const q = useQuery(async () => (await api.get<{ items: Product[] }>('/wishlist')).data.items, []);
  const items = (q.data ?? []).filter((p) => ids.has(p._id)); // hide just-removed items instantly

  return (
    <Screen back title="Wishlist" scroll={false} padded={false}>
      {q.loading ? <Loading /> : q.error && !q.data ? <ErrorState message={q.error} onRetry={q.reload} /> : (
        <FlatList
          data={items}
          keyExtractor={(p) => p._id}
          contentContainerStyle={{ padding: 16 }}
          refreshing={q.refreshing}
          onRefresh={q.refetch}
          ListEmptyComponent={<EmptyState icon="heart-outline" title="Your wishlist is empty" message="Tap the heart on any item to save it for later." actionLabel="Browse items" onAction={() => router.push('/explore')} />}
          renderItem={({ item }) => <ProductCard product={{ ...item, owner: '', category: '' }} layout="row" wished onToggleWish={toggle} />}
        />
      )}
    </Screen>
  );
}
