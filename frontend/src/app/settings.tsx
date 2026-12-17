import React, { useState } from 'react';
import { Text } from 'react-native';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Banner, Button, Card, Field, Screen, SectionHeader } from '../components/ui';
import { api, API_URL } from '../lib/api';
import { useAction } from '../lib/hooks';
import { useAuth } from '../store/auth';
import { colors } from '../theme';

const schema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password'),
  newPassword: z.string().min(8, 'At least 8 characters').regex(/[A-Za-z]/, 'Include a letter').regex(/\d/, 'Include a number'),
}).refine((v) => v.currentPassword !== v.newPassword, { path: ['newPassword'], message: 'Choose a different password' });
type Form = z.infer<typeof schema>;

export default function Settings() {
  const logout = useAuth((s) => s.logout);
  const { busy, error, run } = useAction();
  const [ok, setOk] = useState(false);
  const { control, handleSubmit, reset } = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { currentPassword: '', newPassword: '' } });

  const submit = handleSubmit(async (v) => {
    setOk(false);
    const r = await run(() => api.post('/auth/change-password', v));
    if (r) { setOk(true); reset(); }
  });

  return (
    <Screen back title="Settings">
      <SectionHeader title="Change password" />
      {error && <Banner kind="error" message={error} />}
      {ok && <Banner kind="success" message="Password changed." />}
      <Field control={control} name="currentPassword" label="Current password" icon="lock-closed-outline" secureTextEntry autoCapitalize="none" />
      <Field control={control} name="newPassword" label="New password" icon="lock-closed-outline" secureTextEntry autoCapitalize="none" />
      <Button title="Update password" onPress={submit} loading={busy} />

      <SectionHeader title="Policies" />
      <Card>
        <Text style={{ color: colors.text, lineHeight: 21, fontSize: 13 }}>
          <Text style={{ fontWeight: '700' }}>Cancellation:</Text> renters cancel free until 24h before start; owners must give a reason.{'\n\n'}
          <Text style={{ fontWeight: '700' }}>Returns:</Text> items are due by the last rental day. Late returns are marked overdue and can be disputed.{'\n\n'}
          <Text style={{ fontWeight: '700' }}>Payments:</Text> online payment is not enabled yet. Pay the owner directly at handover.{'\n\n'}
          <Text style={{ fontWeight: '700' }}>Privacy:</Text> phone numbers are shared only after a request is accepted.
        </Text>
      </Card>
      <SectionHeader title="About" />
      <Text style={{ color: colors.textMuted, fontSize: 12 }}>Circulo 1.0.0 · API: {API_URL}</Text>
      <Button title="Log out" variant="danger" onPress={() => logout()} style={{ marginTop: 24 }} />
    </Screen>
  );
}
