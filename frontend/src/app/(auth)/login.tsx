import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Banner, Button, Field, Screen } from '../../components/ui';
import { useAction } from '../../lib/hooks';
import { useAuth } from '../../store/auth';
import { colors, font } from '../../theme';

const schema = z.object({
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
});
type Form = z.infer<typeof schema>;

export default function Login() {
  const router = useRouter();
  const login = useAuth((s) => s.login);
  const { busy, error, run } = useAction();
  const { control, handleSubmit } = useForm<Form>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });

  // Successful login flips the auth guard in the root layout, which routes to the tabs.
  const submit = handleSubmit((v) => run(() => login(v.email.toLowerCase(), v.password)));

  return (
    <Screen style={{ paddingTop: 24 }}>
      <View style={styles.logo}><Ionicons name="sync" size={34} color="#fff" /></View>
      <Text style={styles.h1}>Welcome back</Text>
      <Text style={styles.sub}>Log in to rent, buy and list items in your community.</Text>
      {error && <Banner kind="error" message={error} />}
      <Field control={control} name="email" label="Email" icon="mail-outline" placeholder="you@example.com" autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Field control={control} name="password" label="Password" icon="lock-closed-outline" placeholder="Your password" secureTextEntry autoCapitalize="none" />
      <Pressable onPress={() => router.push('/forgot-password')} style={{ alignSelf: 'flex-end', marginBottom: 20 }}>
        <Text style={styles.link}>Forgot password?</Text>
      </Pressable>
      <Button title="Log in" onPress={submit} loading={busy} />
      <View style={styles.footer}>
        <Text style={styles.muted}>New to Circulo? </Text>
        <Pressable onPress={() => router.push('/register')}><Text style={styles.link}>Create account</Text></Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  logo: { width: 64, height: 64, borderRadius: 20, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  h1: { fontSize: 28, fontWeight: font.heavy, color: colors.text },
  sub: { color: colors.textMuted, fontSize: 15, marginTop: 6, marginBottom: 24 },
  link: { color: colors.primary, fontWeight: font.bold, fontSize: 14 },
  muted: { color: colors.textMuted, fontSize: 14 },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 24 },
});
