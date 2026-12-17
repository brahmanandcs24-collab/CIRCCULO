import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { Product } from '../lib/types';
import { CONDITION_LABEL, money, priceLabel } from '../lib/format';
import { colors, font, radius, shadow, space } from '../theme';
import { Rating } from './ui';

interface Props {
  product: Product;
  /** "grid" = compact vertical card (carousels / 2-col grids), "row" = horizontal list card. */
  layout?: 'grid' | 'row';
  width?: number;
  wished?: boolean;
  onToggleWish?: (p: Product) => void;
}

export function ProductCard({ product: p, layout = 'grid', width, wished, onToggleWish }: Props) {
  const router = useRouter();
  const open = () => router.push({ pathname: '/product/[id]', params: { id: p._id } });
  const sale = p.listingType !== 'rent' && p.salePrice;
  const typeTag = p.listingType === 'both' ? 'Rent · Buy' : p.listingType === 'rent' ? 'Rent' : 'Buy';

  const heart = onToggleWish && (
    <Pressable onPress={() => onToggleWish(p)} hitSlop={8} style={styles.heart} accessibilityLabel={wished ? 'Remove from wishlist' : 'Add to wishlist'}>
      <Ionicons name={wished ? 'heart' : 'heart-outline'} size={18} color={wished ? colors.danger : colors.text} />
    </Pressable>
  );

  if (layout === 'row') {
    return (
      <Pressable onPress={open} style={[styles.row, shadow.card]}>
        <Image source={{ uri: p.images[0] }} style={styles.rowImg} />
        <View style={{ flex: 1, marginLeft: space.md }}>
          <Text style={styles.title} numberOfLines={2}>{p.title}</Text>
          <Text style={styles.meta} numberOfLines={1}>{CONDITION_LABEL[p.condition]} · {p.location.city}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
            <Text style={styles.price}>{priceLabel(p)}</Text>
            <Rating value={p.ratingAvg} count={p.ratingCount} />
          </View>
          {p.listingType === 'both' && <Text style={styles.sub}>or buy for {money(sale as number)}</Text>}
        </View>
        {heart}
      </Pressable>
    );
  }

  return (
    <Pressable onPress={open} style={[styles.card, shadow.card, width ? { width } : { flex: 1 }]}>
      <View>
        <Image source={{ uri: p.images[0] }} style={styles.img} />
        <View style={styles.tag}><Text style={styles.tagText}>{typeTag}</Text></View>
        {heart}
      </View>
      <View style={{ padding: space.md }}>
        <Text style={styles.title} numberOfLines={1}>{p.title}</Text>
        <Text style={styles.meta} numberOfLines={1}>{CONDITION_LABEL[p.condition]} · {p.location.city}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 }}>
          <Text style={styles.price}>{priceLabel(p)}</Text>
          <Rating value={p.ratingAvg} />
        </View>
        {p.listingType === 'both' && <Text style={styles.sub}>Buy {money(sale as number)}</Text>}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: radius.lg, overflow: 'hidden' },
  img: { width: '100%', height: 130, backgroundColor: colors.border },
  tag: { position: 'absolute', left: 8, top: 8, backgroundColor: 'rgba(21,128,61,0.92)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  tagText: { color: '#fff', fontSize: 11, fontWeight: font.bold },
  heart: { position: 'absolute', right: 8, top: 8, width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.95)', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 14, fontWeight: font.semibold, color: colors.text },
  meta: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  price: { fontSize: 15, fontWeight: font.heavy, color: colors.primaryDark },
  sub: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  row: { flexDirection: 'row', backgroundColor: '#fff', borderRadius: radius.lg, padding: space.md, marginBottom: space.md },
  rowImg: { width: 96, height: 96, borderRadius: radius.md, backgroundColor: colors.border },
});
