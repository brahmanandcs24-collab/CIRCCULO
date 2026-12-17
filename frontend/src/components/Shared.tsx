import React, { useState } from 'react';
import { Image, Linking, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { HistoryEntry, PublicUser } from '../lib/types';
import { fmtAgo } from '../lib/format';
import { colors, font, radius, space } from '../theme';
import { Avatar, Button, Card } from './ui';

/** Modal asking for a short reason (reject / cancel / dispute). */
export function ReasonModal({ visible, title, required, confirmLabel, onClose, onSubmit }: {
  visible: boolean; title: string; required?: boolean; confirmLabel: string; onClose: () => void; onSubmit: (reason: string) => void;
}) {
  const [text, setText] = useState('');
  const invalid = required && text.trim().length < 3;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>{title}</Text>
          <TextInput
            value={text} onChangeText={setText} multiline maxLength={500} autoFocus
            placeholder={required ? 'Reason (required)' : 'Reason (optional)'} placeholderTextColor="#94A3B8" style={styles.area}
          />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <Button title="Back" variant="outline" onPress={onClose} style={{ flex: 1 }} />
            <Button title={confirmLabel} onPress={() => { onSubmit(text.trim()); setText(''); }} disabled={invalid} style={{ flex: 1 }} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** Vertical audit trail of status changes. */
export function Timeline({ entries }: { entries: HistoryEntry[] }) {
  return (
    <View>
      {entries.map((e, i) => (
        <View key={i} style={{ flexDirection: 'row' }}>
          <View style={{ alignItems: 'center', width: 20 }}>
            <View style={[styles.dot, i === entries.length - 1 && { backgroundColor: colors.primary }]} />
            {i < entries.length - 1 && <View style={styles.line} />}
          </View>
          <View style={{ flex: 1, paddingBottom: 14, marginLeft: 8 }}>
            <Text style={{ fontWeight: font.semibold, color: colors.text, textTransform: 'capitalize' }}>{e.status.replace('_', ' ')}</Text>
            {!!e.note && <Text style={{ color: colors.textMuted, fontSize: 13 }}>{e.note}</Text>}
            <Text style={{ color: colors.textMuted, fontSize: 12 }}>{fmtAgo(e.at)}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/** Counterparty card. Phone is only present once the server reveals it (after acceptance). */
export function PersonCard({ label, person }: { label: string; person: PublicUser }) {
  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Avatar uri={person.avatar} name={person.name} size={46} />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={{ fontSize: 12, color: colors.textMuted }}>{label}</Text>
        <Text style={{ fontSize: 16, fontWeight: font.bold, color: colors.text }}>{person.name}</Text>
        {person.phone ? <Text style={{ color: colors.textMuted, fontSize: 13 }}>{person.phone}</Text>
          : <Text style={{ color: colors.textMuted, fontSize: 12 }}>Contact shared after acceptance</Text>}
      </View>
      {person.phone && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable style={styles.contact} onPress={() => Linking.openURL(`tel:${person.phone}`)} accessibilityLabel="Call"><Ionicons name="call" size={18} color={colors.primary} /></Pressable>
          <Pressable style={styles.contact} onPress={() => Linking.openURL(`sms:${person.phone}`)} accessibilityLabel="Message"><Ionicons name="chatbubble" size={18} color={colors.primary} /></Pressable>
        </View>
      )}
    </Card>
  );
}

export const ProductMini = ({ title, image }: { title: string; image?: string }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
    <Image source={{ uri: image }} style={{ width: 64, height: 64, borderRadius: radius.md, backgroundColor: colors.border }} />
    <Text style={{ flex: 1, marginLeft: 12, fontSize: 16, fontWeight: font.bold, color: colors.text }} numberOfLines={2}>{title}</Text>
  </View>
);

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'center', padding: space.xl },
  sheet: { backgroundColor: '#fff', borderRadius: radius.lg, padding: space.lg },
  sheetTitle: { fontSize: 18, fontWeight: font.bold, color: colors.text, marginBottom: 12 },
  area: { minHeight: 90, borderWidth: 1.5, borderColor: colors.border, borderRadius: radius.md, padding: 12, fontSize: 15, color: colors.text, textAlignVertical: 'top' },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#CBD5E1', marginTop: 3 },
  line: { flex: 1, width: 2, backgroundColor: colors.border },
  contact: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
});
