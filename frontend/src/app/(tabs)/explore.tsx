import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Chip, EmptyState, ErrorState, Loading, SearchBar } from '../../components/ui';
import { ProductCard } from '../../components/ProductCard';
import { DateRangePicker } from '../../components/DateRangePicker';
import { api, errorMessage } from '../../lib/api';
import { CONDITION_LABEL } from '../../lib/format';
import type { Category, Condition, Paged, Product } from '../../lib/types';
import { useWishlist } from '../../store/wishlist';
import { colors, font, radius, space } from '../../theme';

interface Filters {
  q: string; category: string; type: '' | 'rent' | 'buy'; minPrice: string; maxPrice: string;
  conditions: Condition[]; city: string; from?: string; to?: string; sort: string;
}
const EMPTY: Filters = { q: '', category: '', type: '', minPrice: '', maxPrice: '', conditions: [], city: '', sort: 'newest' };
const SORTS = [['newest', 'Newest'], ['price_asc', 'Price ↑'], ['price_desc', 'Price ↓'], ['rating', 'Top rated']] as const;

export default function Explore() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ q?: string; category?: string; type?: string }>();
  const wished = useWishlist((s) => s.ids);
  const toggle = useWishlist((s) => s.toggle);

  const [filters, setFilters] = useState<Filters>({ ...EMPTY, q: params.q ?? '', category: params.category ?? '', type: (params.type as Filters['type']) ?? '' });
  const [draft, setDraft] = useState<Filters>(filters);
  const [open, setOpen] = useState(false);
  const [cats, setCats] = useState<Category[]>([]);
  const [items, setItems] = useState<Product[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reqId = useRef(0);

  // Pick up navigation params (home search / category taps) when they change.
  useEffect(() => {
    setFilters((f) => ({ ...f, q: params.q ?? f.q, category: params.category ?? f.category, type: (params.type as Filters['type']) ?? f.type }));
  }, [params.q, params.category, params.type]);

  useEffect(() => { api.get<{ categories: Category[] }>('/categories').then((r) => setCats(r.data.categories)).catch(() => undefined); }, []);

  const load = useCallback(async (f: Filters, pg: number) => {
    const id = ++reqId.current;
    pg === 1 ? setLoading(true) : setMore(true);
    setError(null);
    try {
      const { data } = await api.get<Paged<Product>>('/products', {
        params: {
          q: f.q || undefined, category: f.category || undefined, type: f.type || undefined,
          minPrice: f.minPrice || undefined, maxPrice: f.maxPrice || undefined,
          condition: f.conditions.length ? f.conditions.join(',') : undefined, city: f.city || undefined,
          availableFrom: f.from && f.to ? f.from : undefined, availableTo: f.from && f.to ? f.to : undefined,
          sort: f.sort, page: pg, limit: 12,
        },
      });
      if (id !== reqId.current) return; // a newer request superseded this one
      setItems((prev) => (pg === 1 ? data.items : [...prev, ...data.items]));
      setPage(data.page); setPages(data.pages ?? 1); setTotal(data.total);
    } catch (e) {
      if (id === reqId.current) setError(errorMessage(e));
    } finally {
      if (id === reqId.current) { setLoading(false); setMore(false); }
    }
  }, []);

  useEffect(() => { const t = setTimeout(() => load(filters, 1), 250); return () => clearTimeout(t); }, [filters, load]);

  const activeCount = [filters.category, filters.type, filters.minPrice, filters.maxPrice, filters.city, filters.from].filter(Boolean).length + filters.conditions.length;
  const catName = cats.find((c) => c.slug === filters.category)?.name;

  return (
    <View style={[styles.wrap, { paddingTop: insets.top }]}>
      <View style={{ padding: space.lg, paddingBottom: 8 }}>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <View style={{ flex: 1 }}><SearchBar value={filters.q} onChangeText={(q) => setFilters((f) => ({ ...f, q }))} /></View>
          <Pressable style={styles.filterBtn} onPress={() => { setDraft(filters); setOpen(true); }} accessibilityLabel="Filters">
            <Ionicons name="options-outline" size={22} color="#fff" />
            {activeCount > 0 && <View style={styles.count}><Text style={styles.countText}>{activeCount}</Text></View>}
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
          <Chip label="All" selected={!filters.type} onPress={() => setFilters((f) => ({ ...f, type: '' }))} />
          <Chip label="Rent" icon="time-outline" selected={filters.type === 'rent'} onPress={() => setFilters((f) => ({ ...f, type: 'rent' }))} />
          <Chip label="Buy" icon="pricetag-outline" selected={filters.type === 'buy'} onPress={() => setFilters((f) => ({ ...f, type: 'buy' }))} />
          {SORTS.map(([k, l]) => <Chip key={k} label={l} selected={filters.sort === k} onPress={() => setFilters((f) => ({ ...f, sort: k }))} />)}
        </ScrollView>
        {catName && (
          <Pressable onPress={() => setFilters((f) => ({ ...f, category: '' }))} style={styles.active}>
            <Text style={styles.activeText}>{catName}</Text><Ionicons name="close" size={14} color={colors.primaryDark} />
          </Pressable>
        )}
      </View>

      {loading ? <Loading /> : error ? <ErrorState message={error} onRetry={() => load(filters, 1)} /> : (
        <FlatList
          data={items}
          keyExtractor={(p) => p._id}
          numColumns={2}
          columnWrapperStyle={{ gap: 12 }}
          contentContainerStyle={{ padding: space.lg, paddingTop: 4, gap: 12 }}
          ListHeaderComponent={<Text style={styles.total}>{total} item{total === 1 ? '' : 's'}</Text>}
          ListEmptyComponent={<EmptyState icon="search-outline" title="No items found" message="Try changing your search or filters." actionLabel="Clear filters" onAction={() => setFilters(EMPTY)} />}
          renderItem={({ item }) => <ProductCard product={item} wished={wished.has(item._id)} onToggleWish={toggle} />}
          onEndReachedThreshold={0.4}
          onEndReached={() => { if (!more && page < pages) load(filters, page + 1); }}
          ListFooterComponent={more ? <Loading /> : undefined}
          refreshing={false}
          onRefresh={() => load(filters, 1)}
        />
      )}

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: '#fff', paddingTop: insets.top }}>
          <View style={styles.mHead}>
            <Text style={styles.mTitle}>Filters</Text>
            <Pressable onPress={() => setOpen(false)} hitSlop={10}><Ionicons name="close" size={26} color={colors.text} /></Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: space.lg }} keyboardShouldPersistTaps="handled">
            <Text style={styles.fLabel}>Category</Text>
            <View style={styles.wrapRow}>
              {cats.map((c) => <Chip key={c._id} label={c.name} selected={draft.category === c.slug} onPress={() => setDraft((d) => ({ ...d, category: d.category === c.slug ? '' : c.slug }))} />)}
            </View>
            <Text style={styles.fLabel}>Type</Text>
            <View style={styles.wrapRow}>
              {([['', 'All'], ['rent', 'Rent'], ['buy', 'Buy']] as const).map(([v, l]) => <Chip key={v} label={l} selected={draft.type === v} onPress={() => setDraft((d) => ({ ...d, type: v }))} />)}
            </View>
            <Text style={styles.fLabel}>Price range (₹{draft.type === 'rent' ? ' per day' : ''})</Text>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <TextInput style={styles.input} placeholder="Min" keyboardType="numeric" value={draft.minPrice} onChangeText={(t) => setDraft((d) => ({ ...d, minPrice: t.replace(/\D/g, '') }))} />
              <TextInput style={styles.input} placeholder="Max" keyboardType="numeric" value={draft.maxPrice} onChangeText={(t) => setDraft((d) => ({ ...d, maxPrice: t.replace(/\D/g, '') }))} />
            </View>
            <Text style={styles.fLabel}>Condition</Text>
            <View style={styles.wrapRow}>
              {(Object.keys(CONDITION_LABEL) as Condition[]).map((c) => (
                <Chip key={c} label={CONDITION_LABEL[c]} selected={draft.conditions.includes(c)}
                  onPress={() => setDraft((d) => ({ ...d, conditions: d.conditions.includes(c) ? d.conditions.filter((x) => x !== c) : [...d.conditions, c] }))} />
              ))}
            </View>
            <Text style={styles.fLabel}>Location (city)</Text>
            <TextInput style={styles.input} placeholder="e.g. Bengaluru" value={draft.city} onChangeText={(city) => setDraft((d) => ({ ...d, city }))} />
            <Text style={styles.fLabel}>Available between</Text>
            <DateRangePicker start={draft.from} end={draft.to} unavailable={[]} onChange={(from, to) => setDraft((d) => ({ ...d, from, to }))} />
            {draft.from && <Pressable onPress={() => setDraft((d) => ({ ...d, from: undefined, to: undefined }))}><Text style={styles.clear}>Clear dates</Text></Pressable>}
          </ScrollView>
          <View style={[styles.mFoot, { paddingBottom: Math.max(insets.bottom, 12) }]}>
            <Button title="Reset" variant="outline" onPress={() => setDraft({ ...EMPTY, q: draft.q })} style={{ flex: 1 }} />
            <Button title="Apply" onPress={() => { setFilters({ ...draft, to: draft.from && !draft.to ? draft.from : draft.to }); setOpen(false); }} style={{ flex: 2 }} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  filterBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  count: { position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center' },
  countText: { color: '#fff', fontSize: 10, fontWeight: font.bold },
  active: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6, marginTop: 10 },
  activeText: { color: colors.primaryDark, fontSize: 13, fontWeight: font.semibold },
  total: { color: colors.textMuted, fontSize: 13, marginBottom: 4 },
  mHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: space.lg, borderBottomWidth: 1, borderBottomColor: colors.border },
  mTitle: { fontSize: 20, fontWeight: font.heavy, color: colors.text },
  mFoot: { flexDirection: 'row', gap: 12, padding: space.lg, borderTopWidth: 1, borderTopColor: colors.border },
  fLabel: { fontSize: 14, fontWeight: font.bold, color: colors.text, marginTop: 20, marginBottom: 10 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 },
  input: { flex: 1, height: 48, borderWidth: 1.5, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 14, fontSize: 15, color: colors.text },
  clear: { color: colors.primary, fontWeight: font.semibold, marginTop: 10 },
});
