import React from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { colors, font, radius } from '../theme';

interface Props {
  /** Mix of already-hosted URLs and newly picked local URIs. */
  images: string[];
  onChange: (images: string[]) => void;
  max?: number;
  label: string;
}

/** Pick multiple photos from the gallery; local URIs are uploaded when the form is submitted. */
export function ImagePickerGrid({ images, onChange, max = 8, label }: Props) {
  const add = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission needed', 'Allow photo access to add pictures of your item.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: max - images.length,
      quality: 0.8,
    });
    if (!res.canceled) onChange([...images, ...res.assets.map((a) => a.uri)].slice(0, max));
  };

  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={styles.label}>{label} <Text style={styles.count}>({images.length}/{max})</Text></Text>
      <View style={styles.grid}>
        {images.map((uri, i) => (
          <View key={uri + i} style={styles.item}>
            <Image source={{ uri }} style={styles.img} />
            {i === 0 && <View style={styles.cover}><Text style={styles.coverText}>Cover</Text></View>}
            <Pressable style={styles.remove} onPress={() => onChange(images.filter((_, j) => j !== i))} hitSlop={6} accessibilityLabel="Remove photo">
              <Ionicons name="close" size={14} color="#fff" />
            </Pressable>
          </View>
        ))}
        {images.length < max && (
          <Pressable style={[styles.item, styles.add]} onPress={add} accessibilityLabel="Add photos">
            <Ionicons name="camera-outline" size={26} color={colors.primary} />
            <Text style={styles.addText}>Add</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const SIZE = 86;
const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: font.semibold, color: colors.text, marginBottom: 8 },
  count: { color: colors.textMuted, fontWeight: font.regular },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  item: { width: SIZE, height: SIZE, borderRadius: radius.md, overflow: 'hidden' },
  img: { width: '100%', height: '100%', backgroundColor: colors.border },
  add: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.primary, backgroundColor: colors.primaryTint, alignItems: 'center', justifyContent: 'center' },
  addText: { color: colors.primary, fontSize: 12, fontWeight: font.semibold, marginTop: 2 },
  remove: { position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: 'rgba(15,23,42,0.75)', alignItems: 'center', justifyContent: 'center' },
  cover: { position: 'absolute', left: 4, bottom: 4, backgroundColor: colors.primary, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  coverText: { color: '#fff', fontSize: 10, fontWeight: font.bold },
});
