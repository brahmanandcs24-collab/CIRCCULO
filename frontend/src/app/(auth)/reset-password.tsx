import React, { useState } from 'react';
import { Text } from 'react-native';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Banner, Button, Field, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { useAction } from '../../lib/hooks';
import { colors } from '../../theme';

const schema = z.object({
  token: z.string().trim().min(10, 'Paste the reset token from your email'),
  password: z.string().min(8, 'At least 8 characters').regex(/[A-Za-z]/, 'Include a letter').regex(/\d/, 'Include a number'),
  confirm: z.string(),
}).refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });
type Form = z.infer<typeof schema>;

export default function ResetPassword() {
  const router = useRouter();
  const params = useLocalSearchParams<{ token?: string }>(); // filled when opened from the email deep link
  const { busy, error, run } = useAction();
  const [done, setDone] = useState(false);
  const { control, handleSubmit } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { token: params.token ?? '', password: '', confirm: '' },
  });

  const submit = handleSubmit(async (v) => {
    const ok = await run(() => api.post('/auth/reset-password', { token: v.token, password: v.password }));
    if (ok) setDone(true);
  });

  return (
    <Screen back title="Reset password">
      <Text style={{ color: colors.textMuted, fontSize: 15, marginBottom: 20 }}>Choose a new password for your account.</Text>
      {error && <Banner kind="error" message={error} />}
      {done ? (
        <>
          <Banner kind="success" message="Password updated. You can log in now." />
          <Button title="Go to login" onPress={() => router.replace('/login')} />
        </>
      ) : (
        <>
          <Field control={control} name="token" label="Reset token" icon="key-outline" placeholder="Paste token" autoCapitalize="none" autoCorrect={false} />
          <Field control={control} name="password" label="New password" icon="lock-closed-outline" secureTextEntry autoCapitalize="none" />
          <Field control={control} name="confirm" label="Confirm new password" icon="lock-closed-outline" secureTextEntry autoCapitalize="none" />
          <Button title="Update password" onPress={submit} loading={busy} />
        </>
      )}
    </Screen>
  );
}
