import React, { useCallback } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Avatar, ErrorState, Loading, Screen, SearchBar, SectionHeader } from '../../components/ui';
import { ProductCard } from '../../components/ProductCard';
import { api } from '../../lib/api';
import { useQuery } from '../../lib/hooks';
import type { Category, Product } from '../../lib/types';
import { useAuth } from '../../store/auth';
import { useWishlist } from '../../store/wishlist';
import { colors, font, radius } from '../../theme';

interface Home { featured: Product[]; recent: Product[]; rent: Product[]; buy: Product[]; recommended: Product[] }

export default function HomeScreen() {
  const router = useRouter();
  const user = useAuth((s) => s.user);
  const wished = useWishlist((s) => s.ids);
  const toggle = useWishlist((s) => s.toggle);
  const [q, setQ] = React.useState('');

  const home = useQuery(async () => (await api.get<Home>('/products/home')).data, []);
  const cats = useQuery(async () => (await api.get<{ categories: Category[] }>('/categories')).data.categories, [], { refetchOnFocus: false });

  const search = () => router.push({ pathname: '/explore', params: { q: q.trim() } });
  const row = useCallback(
    (items: Product[]) => (
      <FlatList
        horizontal
        data={items}
        keyExtractor={(p) => p._id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 12 }}
        renderItem={({ item }) => <ProductCard product={item} width={170} wished={wished.has(item._id)} onToggleWish={toggle} />}
      />
    ),
    [wished, toggle]
  );

  const d = home.data;
  const empty = d && !d.recent.length;

  return (
    <Screen refreshing={home.refreshing} onRefresh={() => { home.refetch(); cats.refetch(); }}>
      <View style={styles.top}>
        <View style={{ flex: 1 }}>
          <Text style={styles.hello}>Hello, {user?.name?.split(' ')[0] ?? 'there'} 👋</Text>
          <Text style={styles.tag}>What do you need today?</Text>
        </View>
        <Pressable onPress={() => router.push('/notifications')} style={styles.bell} accessibilityLabel="Notifications">
          <Ionicons name="notifications-outline" size={22} color={colors.text} />
        </Pressable>
        <Pressable onPress={() => router.push('/profile')} style={{ marginLeft: 10 }}><Avatar uri={user?.avatar} name={user?.name} size={40} /></Pressable>
      </View>

      <SearchBar value={q} onChangeText={setQ} onSubmit={search} />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 16 }} contentContainerStyle={{ gap: 10 }}>
        {(cats.data ?? []).map((c) => (
          <Pressable key={c._id} style={styles.cat} onPress={() => router.push({ pathname: '/explore', params: { category: c.slug } })}>
            <View style={styles.catIcon}><Ionicons name={c.icon as never} size={22} color={colors.primary} /></View>
            <Text style={styles.catText} numberOfLines={2}>{c.name}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {home.loading ? <Loading /> : home.error && !d ? <ErrorState message={home.error} onRetry={home.reload} /> : empty ? (
        <ErrorState message="No listings yet. Be the first to list an item!" />
      ) : d && (
        <>
          {d.featured.length > 0 && (<><SectionHeader title="Featured" />{row(d.featured)}</>)}
          <SectionHeader title="Rent" action="See all" onAction={() => router.push({ pathname: '/explore', params: { type: 'rent' } })} />
          {row(d.rent)}
          <SectionHeader title="Buy pre-owned" action="See all" onAction={() => router.push({ pathname: '/explore', params: { type: 'buy' } })} />
          {row(d.buy)}
          <SectionHeader title="Recently added" />
          {row(d.recent)}
          {d.recommended.length > 0 && (<><SectionHeader title="Recommended for you" />{row(d.recommended)}</>)}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  hello: { fontSize: 22, fontWeight: font.heavy, color: colors.text },
  tag: { color: colors.textMuted, fontSize: 14, marginTop: 2 },
  bell: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  cat: { width: 84, alignItems: 'center' },
  catIcon: { width: 58, height: 58, borderRadius: radius.lg, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  catText: { fontSize: 11, textAlign: 'center', color: colors.text, fontWeight: font.medium },
});
