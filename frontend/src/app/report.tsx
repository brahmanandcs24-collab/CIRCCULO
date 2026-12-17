import React, { useState } from 'react';
import { Text } from 'react-native';
import { useForm } from 'react-hook-form';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Banner, Button, Chip, Field, Screen } from '../components/ui';
import { api } from '../lib/api';
import { useAction } from '../lib/hooks';
import { colors, font } from '../theme';
import { View } from 'react-native';

const REASONS = [
  ['fake_listing', 'Fake listing'], ['misleading', 'Misleading photos/description'], ['prohibited_item', 'Prohibited item'],
  ['harassment', 'Harassment'], ['fraud', 'Fraud / scam'], ['damaged_item', 'Item damaged'], ['other', 'Other'],
] as const;

/** Report a product or user to the moderation team. */
export default function Report() {
  const { targetType, targetId, label } = useLocalSearchParams<{ targetType: 'product' | 'user'; targetId: string; label?: string }>();
  const router = useRouter();
  const { busy, error, run } = useAction();
  const [reason, setReason] = useState<string>('');
  const [done, setDone] = useState(false);
  const { control, getValues } = useForm<{ details: string }>({ defaultValues: { details: '' } });

  const submit = async () => {
    if (!reason) return;
    const r = await run(() => api.post('/reports', { targetType, targetId, reason, details: getValues('details') || undefined }));
    if (r) setDone(true);
  };

  return (
    <Screen back title={`Report ${targetType}`} footer={done ? <Button title="Done" onPress={() => router.back()} /> : <Button title="Submit report" onPress={submit} loading={busy} disabled={!reason} />}>
      <Text style={{ fontSize: 16, fontWeight: font.bold, color: colors.text }}>{label}</Text>
      <Text style={{ color: colors.textMuted, marginTop: 4, marginBottom: 16 }}>Tell us what’s wrong. Reports are reviewed by our moderators.</Text>
      {error && <Banner kind="error" message={error} />}
      {done ? <Banner kind="success" message="Thanks. Your report was submitted and will be reviewed." /> : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 8, marginBottom: 16 }}>
            {REASONS.map(([v, l]) => <Chip key={v} label={l} selected={reason === v} onPress={() => setReason(v)} />)}
          </View>
          <Field control={control} name="details" label="Details (optional)" multiline maxLength={800} placeholder="Add anything that helps us investigate" />
        </>
      )}
    </Screen>
  );
}
