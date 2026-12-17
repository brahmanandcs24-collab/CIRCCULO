import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Banner, Button, Field, Screen } from '../../components/ui';
import { useAction } from '../../lib/hooks';
import { useAuth } from '../../store/auth';
import { colors, font, radius } from '../../theme';

const schema = z.object({
  name: z.string().trim().min(2, 'Enter your full name'),
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email'),
  phone: z.string().trim().regex(/^[0-9+\-\s]{10,15}$/, 'Enter a valid phone number').or(z.literal('')).optional(),
  city: z.string().trim().optional(),
  password: z.string().min(8, 'At least 8 characters').regex(/[A-Za-z]/, 'Include a letter').regex(/\d/, 'Include a number'),
  confirm: z.string(),
  role: z.enum(['customer', 'owner']),
}).refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });
type Form = z.infer<typeof schema>;

export default function Register() {
  const router = useRouter();
  const register = useAuth((s) => s.register);
  const { busy, error, run } = useAction();
  const { control, handleSubmit } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', email: '', phone: '', city: '', password: '', confirm: '', role: 'customer' },
  });

  const submit = handleSubmit((v) =>
    run(() => register({ name: v.name, email: v.email.toLowerCase(), password: v.password, role: v.role, phone: v.phone || undefined, city: v.city || undefined }))
  );

  return (
    <Screen back title="Create account">
      <Text style={styles.sub}>Join your local sharing community.</Text>
      {error && <Banner kind="error" message={error} />}

      <Controller control={control} name="role" render={({ field: { value, onChange } }) => (
        <View style={styles.roles}>
          {([['customer', 'cart-outline', 'I want to rent / buy'], ['owner', 'storefront-outline', 'I also want to list items']] as const).map(([r, icon, label]) => (
            <Pressable key={r} onPress={() => onChange(r)} style={[styles.role, value === r && styles.roleOn]}>
              <Ionicons name={icon} size={22} color={value === r ? colors.primary : colors.textMuted} />
              <Text style={[styles.roleText, value === r && { color: colors.primaryDark }]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      )} />

      <Field control={control} name="name" label="Full name" icon="person-outline" placeholder="Priya Sharma" autoCapitalize="words" />
      <Field control={control} name="email" label="Email" icon="mail-outline" placeholder="you@example.com" autoCapitalize="none" keyboardType="email-address" />
      <Field control={control} name="phone" label="Phone (shared only after a request is accepted)" icon="call-outline" placeholder="98765 43210" keyboardType="phone-pad" />
      <Field control={control} name="city" label="City" icon="location-outline" placeholder="Bengaluru" />
      <Field control={control} name="password" label="Password" icon="lock-closed-outline" placeholder="Min 8 characters, with a number" secureTextEntry autoCapitalize="none" />
      <Field control={control} name="confirm" label="Confirm password" icon="lock-closed-outline" placeholder="Repeat password" secureTextEntry autoCapitalize="none" />
      <Button title="Create account" onPress={submit} loading={busy} style={{ marginTop: 8 }} />
      <View style={styles.footer}>
        <Text style={styles.muted}>Already have an account? </Text>
        <Pressable onPress={() => router.replace('/login')}><Text style={styles.link}>Log in</Text></Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  sub: { color: colors.textMuted, fontSize: 15, marginBottom: 18 },
  roles: { flexDirection: 'row', gap: 10, marginBottom: 18 },
  role: { flex: 1, padding: 14, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, backgroundColor: '#fff', gap: 8 },
  roleOn: { borderColor: colors.primary, backgroundColor: colors.primaryTint },
  roleText: { fontSize: 13, fontWeight: font.semibold, color: colors.text },
  link: { color: colors.primary, fontWeight: font.bold, fontSize: 14 },
  muted: { color: colors.textMuted, fontSize: 14 },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 22 },
});
