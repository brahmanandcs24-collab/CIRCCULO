import React, { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Avatar, Banner, Button, Field, Screen } from '../components/ui';
import { api, uploadImages } from '../lib/api';
import { useAction } from '../lib/hooks';
import type { User } from '../lib/types';
import { useAuth } from '../store/auth';
import { colors } from '../theme';

const schema = z.object({
  name: z.string().trim().min(2, 'Enter your name'),
  phone: z.string().trim().regex(/^[0-9+\-\s]{10,15}$/, 'Enter a valid phone number').or(z.literal('')).optional(),
  city: z.string().trim().optional(),
  bio: z.string().trim().max(300).optional(),
});
type Form = z.infer<typeof schema>;

export default function EditProfile() {
  const router = useRouter();
  const { user, setUser } = useAuth();
  const { busy, error, run } = useAction();
  const [avatar, setAvatar] = useState<string | undefined>(user?.avatar);
  const { control, handleSubmit } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { name: user?.name ?? '', phone: user?.phone ?? '', city: user?.city ?? '', bio: user?.bio ?? '' },
  });

  const pick = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (!res.canceled) setAvatar(res.assets[0].uri);
  };

  const submit = handleSubmit(async (v) => {
    const r = await run(async () => {
      let url = avatar;
      if (avatar && !avatar.startsWith('http')) [url] = await uploadImages([avatar], 'avatar');
      return api.patch<{ user: User }>('/users/me', { name: v.name, phone: v.phone || undefined, city: v.city || undefined, bio: v.bio || undefined, avatar: url });
    });
    if (r) { setUser(r.data.user); router.back(); }
  });

  return (
    <Screen back title="Edit profile" footer={<Button title="Save changes" onPress={submit} loading={busy} />}>
      {error && <Banner kind="error" message={error} />}
      <Pressable onPress={pick} style={{ alignSelf: 'center', marginBottom: 20 }} accessibilityLabel="Change photo">
        {avatar ? <Image source={{ uri: avatar }} style={{ width: 96, height: 96, borderRadius: 48 }} /> : <Avatar name={user?.name} size={96} />}
        <View style={{ position: 'absolute', right: 0, bottom: 0, width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="camera" size={16} color="#fff" />
        </View>
      </Pressable>
      <Field control={control} name="name" label="Full name" icon="person-outline" />
      <Field control={control} name="phone" label="Phone" icon="call-outline" keyboardType="phone-pad" hint="Only shared with the other party after a request is accepted." />
      <Field control={control} name="city" label="City" icon="location-outline" />
      <Field control={control} name="bio" label="About you" multiline maxLength={300} />
    </Screen>
  );
}
