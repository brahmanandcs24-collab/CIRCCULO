import React, { useState } from 'react';
import { Text } from 'react-native';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useRouter } from 'expo-router';
import { Banner, Button, Field, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { useAction } from '../../lib/hooks';
import { colors } from '../../theme';

const schema = z.object({ email: z.string().trim().min(1, 'Email is required').email('Enter a valid email') });

export default function ForgotPassword() {
  const router = useRouter();
  const { busy, error, run } = useAction();
  const [sent, setSent] = useState(false);
  const { control, handleSubmit } = useForm<{ email: string }>({ resolver: zodResolver(schema), defaultValues: { email: '' } });

  const submit = handleSubmit(async (v) => {
    const ok = await run(() => api.post('/auth/forgot-password', { email: v.email.toLowerCase() }));
    if (ok) setSent(true);
  });

  return (
    <Screen back title="Forgot password">
      <Text style={{ color: colors.textMuted, fontSize: 15, marginBottom: 20 }}>
        Enter your account email. We’ll send you a reset token to set a new password.
      </Text>
      {error && <Banner kind="error" message={error} />}
      {sent ? (
        <>
          <Banner kind="success" message="If that email is registered, a reset token has been sent. Check your inbox." />
          <Button title="I have a token" onPress={() => router.push('/reset-password')} />
        </>
      ) : (
        <>
          <Field control={control} name="email" label="Email" icon="mail-outline" placeholder="you@example.com" autoCapitalize="none" keyboardType="email-address" />
          <Button title="Send reset token" onPress={submit} loading={busy} />
          <Button title="I already have a token" variant="ghost" onPress={() => router.push('/reset-password')} style={{ marginTop: 8 }} />
        </>
      )}
    </Screen>
  );
}
