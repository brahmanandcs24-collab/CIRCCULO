import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { useForm } from 'react-hook-form';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Banner, Button, Field, Screen, StarPicker } from '../../components/ui';
import { api } from '../../lib/api';
import { useAction } from '../../lib/hooks';
import { colors, font } from '../../theme';

export default function NewReview() {
  const { type, id, title } = useLocalSearchParams<{ type: 'rental' | 'purchase'; id: string; title?: string }>();
  const router = useRouter();
  const { busy, error, run } = useAction();
  const [rating, setRating] = useState(0);
  const [localErr, setLocalErr] = useState<string | null>(null);
  const { control, getValues } = useForm<{ comment: string }>({ defaultValues: { comment: '' } });

  const submit = async () => {
    if (!rating) { setLocalErr('Please choose a star rating'); return; }
    setLocalErr(null);
    const r = await run(() => api.post('/reviews', { transactionType: type, transactionId: id, rating, comment: getValues('comment') || undefined }));
    if (r) router.back();
  };

  return (
    <Screen back title="Leave a review" footer={<Button title="Submit review" onPress={submit} loading={busy} />}>
      <Text style={{ fontSize: 20, fontWeight: font.heavy, color: colors.text }}>How was “{title}”?</Text>
      <Text style={{ color: colors.textMuted, marginTop: 6, marginBottom: 20 }}>Your review helps the community decide who to trust.</Text>
      {(error || localErr) && <Banner kind="error" message={(error || localErr) as string} />}
      <View style={{ alignItems: 'center', marginBottom: 24 }}><StarPicker value={rating} onChange={setRating} /></View>
      <Field control={control} name="comment" label="Comment (optional)" placeholder="Condition, communication, pickup experience…" multiline maxLength={600} />
    </Screen>
  );
}
