import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Calendar } from 'react-native-calendars';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Banner, Button, Chip, ErrorState, Field, Loading, Screen, SectionHeader } from '../../components/ui';
import { ImagePickerGrid } from '../../components/ImagePickerGrid';
import { api, errorMessage, uploadImages } from '../../lib/api';
import { CONDITION_LABEL, todayISO } from '../../lib/format';
import { useAction, useQuery } from '../../lib/hooks';
import type { Category, Condition, ListingType, Product } from '../../lib/types';
import { colors, font } from '../../theme';

const num = z.string().regex(/^\d*\.?\d*$/, 'Numbers only');
const schema = z.object({
  title: z.string().trim().min(3, 'Title is too short').max(120),
  description: z.string().trim().min(10, 'Describe the item (min 10 characters)').max(2000),
  category: z.string().min(1, 'Choose a category'),
  condition: z.enum(['new', 'like_new', 'good', 'fair']),
  city: z.string().trim().min(2, 'City is required'),
  area: z.string().trim().optional(),
  listingType: z.enum(['rent', 'buy', 'both']),
  rentPricePerDay: num.optional(),
  salePrice: num.optional(),
  deposit: num.optional(),
  minRentDays: num.optional(),
  maxRentDays: num.optional(),
}).superRefine((v, ctx) => {
  const rents = v.listingType !== 'buy';
  const sells = v.listingType !== 'rent';
  if (rents && !(Number(v.rentPricePerDay) > 0)) ctx.addIssue({ code: 'custom', path: ['rentPricePerDay'], message: 'Enter a rental price per day' });
  if (sells && !(Number(v.salePrice) > 0)) ctx.addIssue({ code: 'custom', path: ['salePrice'], message: 'Enter a sale price' });
  if (rents && Number(v.maxRentDays || 30) < Number(v.minRentDays || 1)) ctx.addIssue({ code: 'custom', path: ['maxRentDays'], message: 'Must be ≥ minimum days' });
});
type Form = z.infer<typeof schema>;

/** Create a listing, or edit one when opened with ?id=<productId>. */
export default function AddEditListing() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const editing = !!id;
  const { busy, error, run, setError } = useAction();
  const [images, setImages] = useState<string[]>([]);
  const [condPhotos, setCondPhotos] = useState<string[]>([]);
  const [blocked, setBlocked] = useState<string[]>([]);
  const [available, setAvailable] = useState(true);

  const cats = useQuery(async () => (await api.get<{ categories: Category[] }>('/categories')).data.categories, [], { refetchOnFocus: false });
  const existing = useQuery(async () => (editing ? (await api.get<{ product: Product }>(`/products/${id}`)).data.product : null), [id], { refetchOnFocus: false });

  const { control, handleSubmit, reset, watch } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { title: '', description: '', category: '', condition: 'good', city: '', area: '', listingType: 'rent', rentPricePerDay: '', salePrice: '', deposit: '0', minRentDays: '1', maxRentDays: '14' },
  });
  const type = watch('listingType');

  useEffect(() => {
    const p = existing.data;
    if (!p) return;
    reset({
      title: p.title, description: p.description ?? '', category: typeof p.category === 'string' ? p.category : p.category._id,
      condition: p.condition, city: p.location.city, area: p.location.area ?? '', listingType: p.listingType,
      rentPricePerDay: p.rentPricePerDay ? String(p.rentPricePerDay) : '', salePrice: p.salePrice ? String(p.salePrice) : '',
      deposit: String(p.deposit ?? 0), minRentDays: String(p.minRentDays ?? 1), maxRentDays: String(p.maxRentDays ?? 14),
    });
    setImages(p.images); setCondPhotos(p.conditionPhotos ?? []);
    setBlocked((p.unavailableDates ?? []).map((d) => d.slice(0, 10))); setAvailable(p.isAvailable !== false);
  }, [existing.data, reset]);

  const submit = handleSubmit(async (v) => {
    if (images.length === 0) { setError('Add at least one product photo'); return; }
    const res = await run(async () => {
      // Upload only newly picked local files; keep already hosted URLs.
      const hosted = async (list: string[]) => {
        const local = list.filter((u) => !u.startsWith('http'));
        const uploaded = local.length ? await uploadImages(local) : [];
        let k = 0;
        return list.map((u) => (u.startsWith('http') ? u : uploaded[k++]));
      };
      const [imgs, cond] = await Promise.all([hosted(images), hosted(condPhotos)]);
      const rents = v.listingType !== 'buy';
      const sells = v.listingType !== 'rent';
      const body = {
        title: v.title, description: v.description, category: v.category, condition: v.condition,
        location: { city: v.city, area: v.area || undefined }, listingType: v.listingType,
        images: imgs, conditionPhotos: cond, isAvailable: available,
        rentPricePerDay: rents ? Number(v.rentPricePerDay) : undefined,
        salePrice: sells ? Number(v.salePrice) : undefined,
        deposit: rents ? Number(v.deposit || 0) : 0,
        minRentDays: Number(v.minRentDays || 1), maxRentDays: Number(v.maxRentDays || 30),
        unavailableDates: blocked,
      };
      return editing ? api.patch(`/products/${id}`, body) : api.post('/products', body);
    });
    if (res) router.replace('/owner/listings');
  });

  if (cats.loading || (editing && existing.loading)) return <Screen back title={editing ? 'Edit listing' : 'Add listing'}><Loading /></Screen>;
  if (cats.error || existing.error) return <Screen back title="Listing"><ErrorState message={(cats.error || existing.error) as string} onRetry={() => { cats.reload(); existing.reload(); }} /></Screen>;

  const marked: Record<string, object> = {};
  blocked.forEach((d) => { marked[d] = { selected: true, selectedColor: colors.danger }; });
  const toggleDay = (d: string) => setBlocked((b) => (b.includes(d) ? b.filter((x) => x !== d) : [...b, d]));

  return (
    <Screen back title={editing ? 'Edit listing' : 'Add listing'} footer={<Button title={editing ? 'Save changes' : 'Publish listing'} onPress={submit} loading={busy} />}>
      {error && <Banner kind="error" message={error} />}
      <ImagePickerGrid label="Product photos" images={images} onChange={setImages} />
      <ImagePickerGrid label="Condition close-ups (scratches, wear)" images={condPhotos} onChange={setCondPhotos} max={6} />

      <Field control={control} name="title" label="Title" placeholder="e.g. Canon EOS 200D DSLR" maxLength={120} />
      <Field control={control} name="description" label="Description" placeholder="Condition, what's included, usage notes…" multiline maxLength={2000} />

      <Text style={styles.label}>Category</Text>
      <Controller control={control} name="category" render={({ field: { value, onChange }, fieldState: { error: e } }) => (
        <View style={{ marginBottom: 16 }}>
          <View style={styles.wrap}>{(cats.data ?? []).map((c) => <Chip key={c._id} label={c.name} selected={value === c._id} onPress={() => onChange(c._id)} />)}</View>
          {e && <Text style={styles.err}>{e.message}</Text>}
        </View>
      )} />

      <Text style={styles.label}>Condition</Text>
      <Controller control={control} name="condition" render={({ field: { value, onChange } }) => (
        <View style={[styles.wrap, { marginBottom: 16 }]}>{(Object.keys(CONDITION_LABEL) as Condition[]).map((c) => <Chip key={c} label={CONDITION_LABEL[c]} selected={value === c} onPress={() => onChange(c)} />)}</View>
      )} />

      <Field control={control} name="city" label="City" icon="location-outline" placeholder="Bengaluru" />
      <Field control={control} name="area" label="Area (optional)" placeholder="Indiranagar" />

      <Text style={styles.label}>Listing type</Text>
      <Controller control={control} name="listingType" render={({ field: { value, onChange } }) => (
        <View style={[styles.wrap, { marginBottom: 16 }]}>
          {([['rent', 'Rent'], ['buy', 'Buy'], ['both', 'Both']] as [ListingType, string][]).map(([v, l]) => <Chip key={v} label={l} selected={value === v} onPress={() => onChange(v)} />)}
        </View>
      )} />

      {type !== 'buy' && (
        <>
          <Field control={control} name="rentPricePerDay" label="Rental price per day (₹)" numeric placeholder="500" />
          <Field control={control} name="deposit" label="Security deposit (₹)" numeric placeholder="0" hint="Refundable when the item is returned in good condition." />
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}><Field control={control} name="minRentDays" label="Min days" numeric /></View>
            <View style={{ flex: 1 }}><Field control={control} name="maxRentDays" label="Max days" numeric /></View>
          </View>
        </>
      )}
      {type !== 'rent' && <Field control={control} name="salePrice" label="Sale price (₹)" numeric placeholder="2500" />}

      {type !== 'buy' && (
        <>
          <SectionHeader title="Block unavailable dates" />
          <Text style={styles.hint}>Tap days you can’t lend the item. Already-confirmed bookings are blocked automatically.</Text>
          <Calendar minDate={todayISO()} markedDates={marked} onDayPress={(d) => toggleDay(d.dateString)}
            theme={{ todayTextColor: colors.primary, arrowColor: colors.primary }} style={{ borderRadius: 16, borderWidth: 1, borderColor: colors.border, marginTop: 8 }} />
          {blocked.length > 0 && <Pressable onPress={() => setBlocked([])}><Text style={styles.clear}>Clear {blocked.length} blocked day(s)</Text></Pressable>}
        </>
      )}

      <View style={styles.switchRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Available for requests</Text>
          <Text style={styles.hint}>Turn off to hide this listing temporarily.</Text>
        </View>
        <Switch value={available} onValueChange={setAvailable} trackColor={{ true: colors.primary, false: '#CBD5E1' }} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: font.semibold, color: colors.text, marginBottom: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 },
  err: { color: colors.danger, fontSize: 12, marginTop: 4 },
  hint: { color: colors.textMuted, fontSize: 12 },
  clear: { color: colors.danger, fontWeight: font.semibold, marginTop: 10 },
  switchRow: { flexDirection: 'row', alignItems: 'center', marginTop: 24 },
});
