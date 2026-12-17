import React from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Avatar, Banner, Card, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { useAction } from '../../lib/hooks';
import { useAuth } from '../../store/auth';
import { colors, font } from '../../theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export default function Profile() {
  const router = useRouter();
  const { user, logout, setUser } = useAuth();
  const { busy, error, run } = useAction();
  if (!user) return null;

  const becomeOwner = () =>
    Alert.alert('Become an owner', 'List your own items for rent or sale and manage requests from the Owner tab.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Enable', onPress: async () => { const r = await run(() => api.post<{ user: typeof user }>('/users/me/become-owner')); if (r) setUser(r.data.user); } },
    ]);

  const items: [IconName, string, string][] = [
    ['person-outline', 'Edit profile', '/edit-profile'],
    ['heart-outline', 'Wishlist', '/wishlist'],
    ['notifications-outline', 'Notifications', '/notifications'],
    ['star-outline', 'My reviews', '/my-reviews'],
    ['settings-outline', 'Settings', '/settings'],
  ];

  return (
    <Screen>
      <View style={styles.head}>
        <Avatar uri={user.avatar} name={user.name} size={84} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 }}>
          <Text style={styles.name}>{user.name}</Text>
          {user.isVerified && <Ionicons name="checkmark-circle" size={20} color={colors.primary} />}
        </View>
        <Text style={styles.email}>{user.email}</Text>
        <View style={styles.role}><Text style={styles.roleText}>{(user.role ?? 'customer').toUpperCase()}</Text></View>
      </View>
      {error && <Banner kind="error" message={error} />}
      {user.role === 'customer' && (
        <Pressable onPress={becomeOwner} disabled={busy} style={styles.cta}>
          <Ionicons name="storefront-outline" size={24} color="#fff" />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={{ color: '#fff', fontWeight: font.bold, fontSize: 15 }}>Start earning from your items</Text>
            <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12 }}>Become an owner and list something</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#fff" />
        </Pressable>
      )}
      <Card style={{ padding: 0 }}>
        {items.map(([icon, label, href], i) => (
          <Pressable key={label} onPress={() => router.push(href as never)} style={[styles.row, i < items.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
            <Ionicons name={icon} size={22} color={colors.primary} />
            <Text style={styles.rowText}>{label}</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>
        ))}
      </Card>
      <Pressable onPress={() => Alert.alert('Log out', 'Are you sure?', [{ text: 'Cancel', style: 'cancel' }, { text: 'Log out', style: 'destructive', onPress: () => logout() }])} style={styles.logout}>
        <Ionicons name="log-out-outline" size={20} color={colors.danger} /><Text style={{ color: colors.danger, fontWeight: font.bold, marginLeft: 8 }}>Log out</Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', marginBottom: 20 },
  name: { fontSize: 22, fontWeight: font.heavy, color: colors.text },
  email: { color: colors.textMuted, marginTop: 2 },
  role: { marginTop: 10, backgroundColor: colors.primarySoft, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999 },
  roleText: { color: colors.primaryDark, fontWeight: font.bold, fontSize: 11, letterSpacing: 1 },
  cta: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.primary, padding: 16, borderRadius: 20, marginBottom: 16 },
  row: { flexDirection: 'row', alignItems: 'center', padding: 16 },
  rowText: { flex: 1, marginLeft: 12, fontSize: 15, fontWeight: font.semibold, color: colors.text },
  logout: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 24, padding: 14 },
});
