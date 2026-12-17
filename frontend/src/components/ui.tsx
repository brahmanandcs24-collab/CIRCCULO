import React from 'react';
import {
  ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput,
  TextInputProps, View, ViewStyle, StyleProp,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Controller, Control, FieldValues, Path } from 'react-hook-form';
import { useRouter } from 'expo-router';
import { colors, font, radius, shadow, space } from '../theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

/* ---------- Layout ---------- */

interface ScreenProps {
  children: React.ReactNode;
  scroll?: boolean;
  title?: string;
  back?: boolean;
  right?: React.ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  padded?: boolean;
  footer?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Screen shell: safe-area aware, optional header with back button, pull-to-refresh and sticky footer. */
export function Screen({ children, scroll = true, title, back, right, refreshing, onRefresh, padded = true, footer, style }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const body = scroll ? (
    <ScrollView
      contentContainerStyle={[padded && { padding: space.lg }, { paddingBottom: space.xxl }, style]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} /> : undefined}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1 }, padded && { padding: space.lg }, style]}>{children}</View>
  );
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {(title || back) && (
        <View style={styles.header}>
          {back ? (
            <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} hitSlop={12} style={styles.headerBtn} accessibilityLabel="Go back">
              <Ionicons name="chevron-back" size={22} color={colors.text} />
            </Pressable>
          ) : <View style={styles.headerBtn} />}
          <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
          <View style={styles.headerBtn}>{right}</View>
        </View>
      )}
      <View style={{ flex: 1 }}>{body}</View>
      {footer && <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space.md) }]}>{footer}</View>}
    </View>
  );
}

export const Card = ({ children, style, onPress }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) => {
  const Comp: React.ElementType = onPress ? Pressable : View;
  return <Comp onPress={onPress} style={[styles.card, style]}>{children}</Comp>;
};

export const SectionHeader = ({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) => (
  <View style={styles.sectionRow}>
    <Text style={styles.sectionTitle}>{title}</Text>
    {action && <Pressable onPress={onAction} hitSlop={8}><Text style={styles.link}>{action}</Text></Pressable>}
  </View>
);

/* ---------- Buttons ---------- */

interface ButtonProps {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'outline' | 'ghost' | 'danger' | 'soft';
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Button({ title, onPress, variant = 'primary', loading, disabled, icon, small, style }: ButtonProps) {
  const palette = {
    primary: { bg: colors.primary, fg: '#fff', border: colors.primary },
    soft: { bg: colors.primarySoft, fg: colors.primaryDark, border: colors.primarySoft },
    outline: { bg: '#fff', fg: colors.primary, border: colors.primary },
    ghost: { bg: 'transparent', fg: colors.textMuted, border: 'transparent' },
    danger: { bg: colors.dangerSoft, fg: colors.danger, border: colors.dangerSoft },
  }[variant];
  const off = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.btn, small && styles.btnSmall,
        { backgroundColor: palette.bg, borderColor: palette.border, opacity: off ? 0.55 : pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={palette.fg} /> : (
        <>
          {icon && <Ionicons name={icon} size={small ? 16 : 18} color={palette.fg} style={{ marginRight: 6 }} />}
          <Text style={[styles.btnText, small && { fontSize: 13 }, { color: palette.fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

/* ---------- Form inputs ---------- */

interface FieldProps<T extends FieldValues> extends Omit<TextInputProps, 'value' | 'onChangeText'> {
  control: Control<T>;
  name: Path<T>;
  label: string;
  icon?: IconName;
  numeric?: boolean;
  hint?: string;
}

/** react-hook-form aware text input with label + inline error. */
export function Field<T extends FieldValues>({ control, name, label, icon, numeric, hint, ...rest }: FieldProps<T>) {
  const [hidden, setHidden] = React.useState(!!rest.secureTextEntry);
  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { value, onChange, onBlur }, fieldState: { error } }) => (
        <View style={{ marginBottom: space.md }}>
          <Text style={styles.label}>{label}</Text>
          <View style={[styles.inputWrap, !!error && { borderColor: colors.danger }, rest.multiline && { alignItems: 'flex-start' }]}>
            {icon && <Ionicons name={icon} size={18} color={colors.textMuted} style={{ marginRight: 8, marginTop: rest.multiline ? 12 : 0 }} />}
            <TextInput
              {...rest}
              secureTextEntry={hidden}
              value={value === undefined || value === null ? '' : String(value)}
              onChangeText={(t) => onChange(numeric ? t.replace(/[^0-9.]/g, '') : t)}
              onBlur={onBlur}
              keyboardType={numeric ? 'numeric' : rest.keyboardType}
              placeholderTextColor="#94A3B8"
              style={[styles.input, rest.multiline && { minHeight: 90, textAlignVertical: 'top', paddingTop: 12 }]}
            />
            {rest.secureTextEntry && (
              <Pressable onPress={() => setHidden((h) => !h)} hitSlop={10}>
                <Ionicons name={hidden ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textMuted} />
              </Pressable>
            )}
          </View>
          {error ? <Text style={styles.error}>{error.message}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
        </View>
      )}
    />
  );
}

export const SearchBar = (props: TextInputProps & { onSubmit?: () => void }) => (
  <View style={styles.search}>
    <Ionicons name="search" size={18} color={colors.textMuted} />
    <TextInput
      {...props}
      placeholder={props.placeholder ?? 'Search cameras, sarees, tents…'}
      placeholderTextColor="#94A3B8"
      returnKeyType="search"
      onSubmitEditing={props.onSubmit}
      style={styles.searchInput}
    />
  </View>
);

/* ---------- Chips / badges ---------- */

export const Chip = ({ label, selected, onPress, icon }: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName }) => (
  <Pressable onPress={onPress} style={[styles.chip, selected && styles.chipOn]} accessibilityState={{ selected }}>
    {icon && <Ionicons name={icon} size={14} color={selected ? '#fff' : colors.primary} style={{ marginRight: 5 }} />}
    <Text style={[styles.chipText, selected && { color: '#fff' }]}>{label}</Text>
  </Pressable>
);

export const Badge = ({ label, fg, bg }: { label: string; fg: string; bg: string }) => (
  <View style={[styles.badge, { backgroundColor: bg }]}><Text style={[styles.badgeText, { color: fg }]}>{label}</Text></View>
);

export const Rating = ({ value, count, size = 13 }: { value: number; count?: number; size?: number }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
    <Ionicons name="star" size={size} color={colors.star} />
    <Text style={{ fontSize: size, color: colors.text, fontWeight: font.semibold, marginLeft: 3 }}>{value ? value.toFixed(1) : 'New'}</Text>
    {count !== undefined && count > 0 && <Text style={{ fontSize: size, color: colors.textMuted, marginLeft: 3 }}>({count})</Text>}
  </View>
);

export const StarPicker = ({ value, onChange }: { value: number; onChange: (n: number) => void }) => (
  <View style={{ flexDirection: 'row', gap: 6 }}>
    {[1, 2, 3, 4, 5].map((n) => (
      <Pressable key={n} onPress={() => onChange(n)} hitSlop={6} accessibilityLabel={`${n} stars`}>
        <Ionicons name={n <= value ? 'star' : 'star-outline'} size={34} color={colors.star} />
      </Pressable>
    ))}
  </View>
);

export const Avatar = ({ uri, name, size = 44 }: { uri?: string; name?: string; size?: number }) =>
  uri ? (
    <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.border }} />
  ) : (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: colors.primaryDark, fontWeight: font.bold, fontSize: size * 0.4 }}>{(name || '?').trim().charAt(0).toUpperCase()}</Text>
    </View>
  );

/* ---------- States ---------- */

export const Loading = ({ label }: { label?: string }) => (
  <View style={styles.center}>
    <ActivityIndicator size="large" color={colors.primary} />
    {label && <Text style={[styles.muted, { marginTop: 12 }]}>{label}</Text>}
  </View>
);

export const EmptyState = ({ icon = 'leaf-outline', title, message, actionLabel, onAction }: { icon?: IconName; title: string; message?: string; actionLabel?: string; onAction?: () => void }) => (
  <View style={styles.center}>
    <View style={styles.emptyIcon}><Ionicons name={icon} size={34} color={colors.primary} /></View>
    <Text style={styles.emptyTitle}>{title}</Text>
    {message && <Text style={[styles.muted, { textAlign: 'center', marginTop: 6 }]}>{message}</Text>}
    {actionLabel && <Button title={actionLabel} onPress={onAction} small style={{ marginTop: 18, paddingHorizontal: 24 }} />}
  </View>
);

export const ErrorState = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
  <View style={styles.center}>
    <View style={[styles.emptyIcon, { backgroundColor: colors.dangerSoft }]}><Ionicons name="cloud-offline-outline" size={32} color={colors.danger} /></View>
    <Text style={styles.emptyTitle}>Couldn’t load this</Text>
    <Text style={[styles.muted, { textAlign: 'center', marginTop: 6 }]}>{message}</Text>
    {onRetry && <Button title="Try again" onPress={onRetry} variant="outline" small style={{ marginTop: 18, paddingHorizontal: 24 }} />}
  </View>
);

export const Banner = ({ kind, message }: { kind: 'error' | 'success' | 'info'; message: string }) => {
  const tone = { error: [colors.danger, colors.dangerSoft, 'alert-circle'], success: [colors.primaryDark, colors.primarySoft, 'checkmark-circle'], info: [colors.info, colors.infoSoft, 'information-circle'] }[kind] as [string, string, IconName];
  return (
    <View style={[styles.banner, { backgroundColor: tone[1] }]} accessibilityRole="alert">
      <Ionicons name={tone[2]} size={18} color={tone[0]} />
      <Text style={{ color: tone[0], marginLeft: 8, flex: 1, fontSize: 13, fontWeight: font.medium }}>{message}</Text>
    </View>
  );
};

export const Row = ({ label, value, bold, last }: { label: string; value: string; bold?: boolean; last?: boolean }) => (
  <View style={[styles.row, !last && styles.rowLine]}>
    <Text style={[styles.muted, bold && { color: colors.text, fontWeight: font.bold }]}>{label}</Text>
    <Text style={[{ color: colors.text, fontSize: 14, fontWeight: bold ? font.bold : font.medium }]}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg, paddingVertical: space.sm, minHeight: 52 },
  headerBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: font.bold, color: colors.text },
  footer: { paddingHorizontal: space.lg, paddingTop: space.md, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: colors.border },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: space.lg, ...shadow.card },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: space.xl, marginBottom: space.md },
  sectionTitle: { fontSize: 18, fontWeight: font.bold, color: colors.text },
  link: { color: colors.primary, fontWeight: font.semibold, fontSize: 14 },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 52, borderRadius: radius.md, borderWidth: 1.5, paddingHorizontal: space.lg },
  btnSmall: { height: 40, borderRadius: radius.sm },
  btnText: { fontSize: 16, fontWeight: font.bold },
  label: { fontSize: 13, fontWeight: font.semibold, color: colors.text, marginBottom: 6 },
  inputWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderWidth: 1.5, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 14 },
  input: { flex: 1, height: 50, fontSize: 15, color: colors.text },
  error: { color: colors.danger, fontSize: 12, marginTop: 4 },
  hint: { color: colors.textMuted, fontSize: 12, marginTop: 4 },
  search: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: radius.pill, paddingHorizontal: 16, height: 48, borderWidth: 1, borderColor: colors.border },
  searchInput: { flex: 1, marginLeft: 10, fontSize: 15, color: colors.text },
  chip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, height: 36, borderRadius: radius.pill, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, marginRight: 8 },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 13, fontWeight: font.semibold, color: colors.text },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, alignSelf: 'flex-start' },
  badgeText: { fontSize: 12, fontWeight: font.bold },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xxl, minHeight: 260 },
  muted: { color: colors.textMuted, fontSize: 14 },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  emptyTitle: { fontSize: 17, fontWeight: font.bold, color: colors.text },
  banner: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: radius.md, marginBottom: space.md },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10 },
  rowLine: { borderBottomWidth: 1, borderBottomColor: colors.border },
});
