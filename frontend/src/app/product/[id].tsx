import React, { useRef, useState } from 'react';
import { Alert, FlatList, Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Avatar, Badge, Banner, Button, Card, ErrorState, Loading, Rating, Row, Screen, SectionHeader } from '../../components/ui';
import { api } from '../../lib/api';
import { CONDITION_LABEL, fmtAgo, money, TYPE_LABEL } from '../../lib/format';
import { useAction, useQuery } from '../../lib/hooks';
import type { Category, Product, PublicUser, Review } from '../../lib/types';
import { useWishlist } from '../../store/wishlist';
import { colors, font, radius, space } from '../../theme';
import { Calendar } from 'react-native-calendars';
import { todayISO } from '../../lib/format';

interface Detail { product: Product; unavailableDates: string[]; reviews: Review[]; isOwner: boolean }

export default function ProductDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [idx, setIdx] = useState(0);
  const wished = useWishlist((s) => s.ids.has(id));
  const toggle = useWishlist((s) => s.toggle);
  const { busy, error, run } = useAction();
  const q = useQuery(async () => (await api.get<Detail>(`/products/${id}`)).data, [id]);
  const listRef = useRef<FlatList>(null);

  if (q.loading) return <Screen back title="Item"><Loading /></Screen>;
  if (q.error || !q.data) return <Screen back title="Item"><ErrorState message={q.error ?? 'Not found'} onRetry={q.reload} /></Screen>;

  const { product: p, unavailableDates, reviews, isOwner } = q.data;
  const owner = p.owner as PublicUser;
  const cat = p.category as Category;
  const canRent = p.listingType !== 'buy' && p.status === 'active' && p.isAvailable !== false;
  const canBuy = p.listingType !== 'rent' && p.status === 'active' && p.isAvailable !== false;
  const photos = [...p.images, ...(p.conditionPhotos ?? [])];

  const buy = () =>
    Alert.alert('Send purchase request?', `Offer ${money(p.salePrice)} for "${p.title}". The owner will accept or reject it.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Send request',
        onPress: async () => {
          const r = await run(() => api.post<{ request: { _id: string } }>('/purchases', { productId: p._id }));
          if (r) router.push({ pathname: '/purchase/[id]', params: { id: r.data.request._id } });
        },
      },
    ]);

  const marked: Record<string, object> = {};
  unavailableDates.forEach((d) => { marked[d] = { disabled: true, marked: true, dotColor: colors.danger, textColor: '#CBD5E1' }; });

  const footer = isOwner ? (
    <Button title="Edit listing" icon="create-outline" onPress={() => router.push({ pathname: '/owner/add', params: { id: p._id } })} />
  ) : p.status === 'sold' ? (
    <Banner kind="info" message="This item has been sold." />
  ) : (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      {canRent && <Button title={`Rent Now · ${money(p.rentPricePerDay)}/day`} onPress={() => router.push({ pathname: '/booking/new', params: { productId: p._id } })} style={{ flex: 1 }} />}
      {canBuy && <Button title={`Buy Now · ${money(p.salePrice)}`} variant={canRent ? 'outline' : 'primary'} onPress={buy} loading={busy} style={{ flex: 1 }} />}
      {!canRent && !canBuy && <Banner kind="info" message="This item is currently unavailable." />}
    </View>
  );

  return (
    <Screen
      back title="Item details" padded={false} footer={footer} refreshing={q.refreshing} onRefresh={q.refetch}
      right={
        <Pressable onPress={() => toggle(p)} hitSlop={10} accessibilityLabel="Wishlist">
          <Ionicons name={wished ? 'heart' : 'heart-outline'} size={24} color={wished ? colors.danger : colors.text} />
        </Pressable>
      }
    >
      <View>
        <FlatList
          ref={listRef}
          data={photos}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(u, i) => u + i}
          onMomentumScrollEnd={(e) => setIdx(Math.round(e.nativeEvent.contentOffset.x / width))}
          renderItem={({ item, index }) => (
            <View>
              <Image source={{ uri: item }} style={{ width, height: 280, backgroundColor: colors.border }} />
              {index >= p.images.length && <View style={styles.condTag}><Text style={styles.condTagText}>Condition photo</Text></View>}
            </View>
          )}
        />
        <View style={styles.dots}>
          {photos.map((_, i) => <View key={i} style={[styles.dot, i === idx && { backgroundColor: '#fff', width: 18 }]} />)}
        </View>
      </View>

      <View style={{ padding: space.lg }}>
        {error && <Banner kind="error" message={error} />}
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Badge label={TYPE_LABEL[p.listingType]} fg={colors.primaryDark} bg={colors.primarySoft} />
          <Badge label={CONDITION_LABEL[p.condition]} fg={colors.info} bg={colors.infoSoft} />
          {cat?.name && <Badge label={cat.name} fg={colors.textMuted} bg="#F1F5F9" />}
        </View>
        <Text style={styles.title}>{p.title}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 6 }}>
          <Rating value={p.ratingAvg} count={p.ratingCount} size={14} />
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Ionicons name="location-outline" size={15} color={colors.textMuted} />
            <Text style={styles.muted}> {p.location.area ? `${p.location.area}, ` : ''}{p.location.city}</Text>
          </View>
        </View>

        <Card style={{ marginTop: space.lg }}>
          {p.listingType !== 'buy' && <Row label="Rent per day" value={money(p.rentPricePerDay)} />}
          {p.listingType !== 'buy' && <Row label="Security deposit (refundable)" value={money(p.deposit)} />}
          {p.listingType !== 'buy' && <Row label="Rental length" value={`${p.minRentDays}–${p.maxRentDays} days`} />}
          {p.listingType !== 'rent' && <Row label="Sale price" value={money(p.salePrice)} bold last />}
          {p.listingType === 'rent' && <Row label="Cancellation" value="Free until 24h before start" last />}
        </Card>

        <SectionHeader title="About this item" />
        <Text style={styles.body}>{p.description}</Text>

        {p.listingType !== 'buy' && (
          <>
            <SectionHeader title="Availability" />
            <View style={{ borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' }}>
              <Calendar minDate={todayISO()} markedDates={marked} theme={{ todayTextColor: colors.primary, arrowColor: colors.primary, textDayFontSize: 14 }} />
            </View>
            <Text style={[styles.muted, { marginTop: 6 }]}>Dates with a red dot are already booked or blocked.</Text>
          </>
        )}

        <SectionHeader title="Owner" />
        <Card onPress={() => router.push({ pathname: '/user/[id]', params: { id: owner._id } })} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Avatar uri={owner.avatar} name={owner.name} size={48} />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.ownerName}>{owner.name}</Text>
              {owner.isVerified && <Ionicons name="checkmark-circle" size={16} color={colors.primary} />}
            </View>
            <Text style={styles.muted}>{owner.city ?? 'Member'} · <Text style={{ color: colors.text }}>{owner.ratingAvg ? `${owner.ratingAvg.toFixed(1)}★ (${owner.ratingCount})` : 'No ratings yet'}</Text></Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        </Card>
        <Text style={[styles.muted, { marginTop: 8 }]}>Contact details are shared only after your request is accepted.</Text>

        <SectionHeader title={`Reviews (${p.ratingCount})`} />
        {reviews.length === 0 ? <Text style={styles.muted}>No reviews yet.</Text> : reviews.map((r) => (
          <Card key={r._id} style={{ marginBottom: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Avatar uri={r.reviewer.avatar} name={r.reviewer.name} size={34} />
              <Text style={[styles.ownerName, { flex: 1, marginLeft: 10, fontSize: 14 }]}>{r.reviewer.name}</Text>
              <Rating value={r.rating} />
            </View>
            {!!r.comment && <Text style={[styles.body, { marginTop: 8 }]}>{r.comment}</Text>}
            <Text style={[styles.muted, { marginTop: 6, fontSize: 12 }]}>{fmtAgo(r.createdAt)}</Text>
          </Card>
        ))}

        {!isOwner && (
          <Pressable onPress={() => router.push({ pathname: '/report', params: { targetType: 'product', targetId: p._id, label: p.title } })} style={styles.report}>
            <Ionicons name="flag-outline" size={16} color={colors.textMuted} /><Text style={styles.muted}> Report this listing</Text>
          </Pressable>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  dots: { position: 'absolute', bottom: 12, alignSelf: 'center', flexDirection: 'row', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.55)' },
  condTag: { position: 'absolute', left: 12, top: 12, backgroundColor: 'rgba(15,23,42,0.75)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  condTagText: { color: '#fff', fontSize: 12, fontWeight: font.semibold },
  title: { fontSize: 24, fontWeight: font.heavy, color: colors.text, marginTop: 12 },
  muted: { color: colors.textMuted, fontSize: 14 },
  body: { color: colors.text, fontSize: 15, lineHeight: 22 },
  ownerName: { fontSize: 16, fontWeight: font.bold, color: colors.text },
  report: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 24, padding: 10 },
});
