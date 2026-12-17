import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Avatar, ErrorState, Loading, Rating, Screen, SectionHeader } from '../../components/ui';
import { ProductCard } from '../../components/ProductCard';
import { api } from '../../lib/api';
import { fmtDate } from '../../lib/format';
import { useQuery } from '../../lib/hooks';
import type { Product, PublicUser } from '../../lib/types';
import { useAuth } from '../../store/auth';
import { useWishlist } from '../../store/wishlist';
import { colors, font } from '../../theme';

/** Public owner profile: never shows email or phone. */
export default function PublicProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const me = useAuth((s) => s.user);
  const wished = useWishlist((s) => s.ids);
  const toggle = useWishlist((s) => s.toggle);
  const q = useQuery(async () => (await api.get<{ user: PublicUser & { createdAt?: string }; listings: Product[] }>(`/users/${id}`)).data, [id]);

  if (q.loading) return <Screen back title="Profile"><Loading /></Screen>;
  if (q.error || !q.data) return <Screen back title="Profile"><ErrorState message={q.error ?? 'Not found'} onRetry={q.reload} /></Screen>;
  const { user, listings } = q.data;

  return (
    <Screen back title="Profile" refreshing={q.refreshing} onRefresh={q.refetch}>
      <View style={{ alignItems: 'center' }}>
        <Avatar uri={user.avatar} name={user.name} size={88} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 }}>
          <Text style={{ fontSize: 22, fontWeight: font.heavy, color: colors.text }}>{user.name}</Text>
          {user.isVerified && <Ionicons name="checkmark-circle" size={20} color={colors.primary} />}
        </View>
        <Text style={{ color: colors.textMuted, marginTop: 4 }}>{user.city ?? 'Circulo member'}{user.createdAt ? ` · Joined ${fmtDate(user.createdAt)}` : ''}</Text>
        <View style={{ marginTop: 8 }}><Rating value={user.ratingAvg ?? 0} count={user.ratingCount} size={15} /></View>
      </View>
      <SectionHeader title={`Listings (${listings.length})`} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {listings.map((p) => (
          <View key={p._id} style={{ width: '47.5%' }}>
            <ProductCard product={{ ...p, owner: user, category: '', ratingAvg: p.ratingAvg ?? 0, ratingCount: p.ratingCount ?? 0, location: p.location ?? { city: user.city ?? '' } }} wished={wished.has(p._id)} onToggleWish={toggle} />
          </View>
        ))}
      </View>
      {me && me._id !== user._id && (
        <Pressable onPress={() => router.push({ pathname: '/report', params: { targetType: 'user', targetId: user._id, label: user.name } })} style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 28 }}>
          <Ionicons name="flag-outline" size={16} color={colors.textMuted} /><Text style={{ color: colors.textMuted }}> Report this user</Text>
        </Pressable>
      )}
    </Screen>
  );
}
