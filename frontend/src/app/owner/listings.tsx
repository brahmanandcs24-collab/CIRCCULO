import React, { useState } from 'react';
import { Alert, FlatList, Image, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Badge, Banner, Button, Card, EmptyState, ErrorState, Loading, Screen } from '../../components/ui';
import { api, errorMessage } from '../../lib/api';
import { CONDITION_LABEL, money, TYPE_LABEL } from '../../lib/format';
import { useQuery } from '../../lib/hooks';
import type { Product } from '../../lib/types';
import { colors, font, radius } from '../../theme';

export default function MyListings() {
  const router = useRouter();
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);
  const q = useQuery(async () => (await api.get<{ items: Product[] }>('/products/mine')).data.items, []);

  const toggle = async (p: Product, v: boolean) => {
    try { await api.patch(`/products/${p._id}/availability`, { isAvailable: v }); setMsg({ kind: 'success', text: v ? 'Listing is live' : 'Listing paused' }); q.refetch(); }
    catch (e) { setMsg({ kind: 'error', text: errorMessage(e) }); }
  };
  const remove = (p: Product) =>
    Alert.alert('Delete listing?', `"${p.title}" will be removed from Circulo.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try { await api.delete(`/products/${p._id}`); setMsg({ kind: 'success', text: 'Listing deleted' }); q.refetch(); }
        catch (e) { setMsg({ kind: 'error', text: errorMessage(e) }); }
      } },
    ]);

  return (
    <Screen back title="My listings" scroll={false} padded={false} right={null}>
      {q.loading ? <Loading /> : q.error && !q.data ? <ErrorState message={q.error} onRetry={q.reload} /> : (
        <FlatList
          data={q.data ?? []}
          keyExtractor={(p) => p._id}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          refreshing={q.refreshing}
          onRefresh={q.refetch}
          ListHeaderComponent={<>{msg && <Banner kind={msg.kind} message={msg.text} />}<Button title="Add new listing" icon="add" onPress={() => router.push('/owner/add')} small style={{ marginBottom: 4 }} /></>}
          ListEmptyComponent={<EmptyState icon="cube-outline" title="No listings yet" message="List an item you rarely use and start earning." />}
          renderItem={({ item: p }) => (
            <Card>
              <View style={{ flexDirection: 'row' }}>
                <Image source={{ uri: p.images[0] }} style={styles.img} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.title} numberOfLines={2}>{p.title}</Text>
                  <Text style={styles.meta}>{CONDITION_LABEL[p.condition]} · {TYPE_LABEL[p.listingType]}</Text>
                  <Text style={styles.price}>
                    {p.listingType !== 'buy' ? `${money(p.rentPricePerDay)}/day` : ''}{p.listingType === 'both' ? ' · ' : ''}{p.listingType !== 'rent' ? money(p.salePrice) : ''}
                  </Text>
                  <View style={{ marginTop: 6 }}>
                    {p.status === 'sold' ? <Badge label="Sold" fg={colors.textMuted} bg="#F1F5F9" />
                      : p.status === 'under_review' ? <Badge label="Under review" fg={colors.warning} bg={colors.warningSoft} />
                      : p.isAvailable ? <Badge label="Live" fg={colors.primaryDark} bg={colors.primarySoft} /> : <Badge label="Paused" fg={colors.textMuted} bg="#F1F5F9" />}
                  </View>
                </View>
              </View>
              <View style={styles.actions}>
                {p.status === 'active' && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                    <Switch value={p.isAvailable !== false} onValueChange={(v) => toggle(p, v)} trackColor={{ true: colors.primary, false: '#CBD5E1' }} />
                    <Text style={styles.meta}>  Available</Text>
                  </View>
                )}
                {p.status !== 'sold' && <Button title="Edit" variant="soft" small icon="create-outline" onPress={() => router.push({ pathname: '/owner/add', params: { id: p._id } })} />}
                <Button title="Delete" variant="danger" small icon="trash-outline" onPress={() => remove(p)} />
              </View>
            </Card>
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  img: { width: 84, height: 84, borderRadius: radius.md, backgroundColor: colors.border },
  title: { fontSize: 15, fontWeight: font.bold, color: colors.text },
  meta: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  price: { fontSize: 14, fontWeight: font.heavy, color: colors.primaryDark, marginTop: 4 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
});
