import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Banner, Button, Card, ErrorState, Loading, Row, Screen, SectionHeader } from '../../components/ui';
import { DateRangePicker } from '../../components/DateRangePicker';
import { api, errorMessage } from '../../lib/api';
import { fmtRange, money } from '../../lib/format';
import { useAction, useQuery } from '../../lib/hooks';
import type { Product, Quote } from '../../lib/types';
import { Field } from '../../components/ui';
import { useForm } from 'react-hook-form';
import { colors, font, radius } from '../../theme';

/** Rental request: choose dates, see the live price breakdown, submit. */
export default function NewBooking() {
  const { productId } = useLocalSearchParams<{ productId: string }>();
  const router = useRouter();
  const [start, setStart] = useState<string>();
  const [end, setEnd] = useState<string>();
  const [quote, setQuote] = useState<{ q: Quote; available: boolean; reason?: string } | null>(null);
  const [quoteErr, setQuoteErr] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  const { control, getValues } = useForm<{ message: string }>({ defaultValues: { message: '' } });

  const q = useQuery(async () => (await api.get<{ product: Product; unavailableDates: string[] }>(`/products/${productId}`)).data, [productId], { refetchOnFocus: false });

  // Ask the server for the price whenever a full range is selected.
  useEffect(() => {
    setQuote(null); setQuoteErr(null);
    if (!start || !end) return;
    let cancelled = false;
    api.post<{ quote: Quote; available: boolean; reason?: string }>('/rentals/quote', { productId, startDate: start, endDate: end })
      .then((r) => { if (!cancelled) setQuote({ q: r.data.quote, available: r.data.available, reason: r.data.reason }); })
      .catch((e) => { if (!cancelled) setQuoteErr(errorMessage(e)); });
    return () => { cancelled = true; };
  }, [start, end, productId]);

  if (q.loading) return <Screen back title="Rent item"><Loading /></Screen>;
  if (q.error || !q.data) return <Screen back title="Rent item"><ErrorState message={q.error ?? 'Not found'} onRetry={q.reload} /></Screen>;
  const { product: p, unavailableDates } = q.data;

  const submit = async () => {
    const r = await run(() => api.post<{ booking: { _id: string } }>('/rentals', { productId, startDate: start, endDate: end, message: getValues('message') || undefined }));
    if (r) router.replace({ pathname: '/booking/[id]', params: { id: r.data.booking._id, created: '1' } });
  };

  return (
    <Screen
      back title="Rent item"
      footer={<Button title={quote ? `Send request · ${money(quote.q.grandTotal)}` : 'Select dates'} onPress={submit} loading={busy} disabled={!quote?.available} />}
    >
      <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Image source={{ uri: p.images[0] }} style={styles.thumb} />
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.title} numberOfLines={2}>{p.title}</Text>
          <Text style={styles.price}>{money(p.rentPricePerDay)}/day</Text>
          <Text style={styles.muted}>{p.minRentDays}–{p.maxRentDays} days allowed</Text>
        </View>
      </Card>

      <SectionHeader title="Select rental dates" />
      <DateRangePicker start={start} end={end} unavailable={unavailableDates} maxDays={p.maxRentDays ?? 30} onChange={(s, e) => { setStart(s); setEnd(e); }} />

      {error && <View style={{ marginTop: 12 }}><Banner kind="error" message={error} /></View>}
      {quoteErr && <View style={{ marginTop: 12 }}><Banner kind="error" message={quoteErr} /></View>}
      {quote && !quote.available && <View style={{ marginTop: 12 }}><Banner kind="error" message={quote.reason ?? 'Those dates are not available'} /></View>}

      {quote && (
        <>
          <SectionHeader title="Price details" />
          <Card>
            <Row label="Dates" value={fmtRange(quote.q.startDate, quote.q.endDate)} />
            <Row label="Duration" value={`${quote.q.days} day${quote.q.days > 1 ? 's' : ''}`} />
            <Row label={`${money(quote.q.pricePerDay)} × ${quote.q.days}`} value={money(quote.q.rentTotal)} />
            <Row label="Security deposit (refundable)" value={money(quote.q.deposit)} />
            <Row label="Total payable" value={money(quote.q.grandTotal)} bold last />
          </Card>
        </>
      )}

      <SectionHeader title="Message to owner (optional)" />
      <Field control={control} name="message" label="" placeholder="Tell the owner what you need it for" multiline maxLength={500} />

      <Card style={{ backgroundColor: colors.primaryTint, marginTop: 4 }}>
        <Text style={styles.termsTitle}>Rental terms</Text>
        <Text style={styles.terms}>• The owner must accept before the booking is confirmed.{'\n'}• Pay the owner directly at handover; online payment is not enabled yet.{'\n'}• Return the item by the last rental day. Late returns are marked overdue.{'\n'}• Deposit is refunded when the owner confirms the item came back in its original condition.{'\n'}• Free cancellation until 24 hours before the start date.</Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  thumb: { width: 72, height: 72, borderRadius: radius.md, backgroundColor: colors.border },
  title: { fontSize: 15, fontWeight: font.bold, color: colors.text },
  price: { fontSize: 15, fontWeight: font.heavy, color: colors.primaryDark, marginTop: 2 },
  muted: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  termsTitle: { fontWeight: font.bold, color: colors.primaryDark, marginBottom: 6 },
  terms: { color: colors.text, fontSize: 13, lineHeight: 20 },
});
