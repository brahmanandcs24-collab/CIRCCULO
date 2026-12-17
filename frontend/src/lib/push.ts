import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { api } from './api';

/**
 * Registers this device for Expo push notifications and stores the token on the server.
 * Quietly does nothing in Expo Go / emulators / builds without an EAS projectId;
 * in-app notifications (Notifications tab) work regardless.
 */
export async function registerForPush(): Promise<void> {
  const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
  if (!Device.isDevice || !projectId) return;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', { name: 'Circulo', importance: Notifications.AndroidImportance.DEFAULT });
  }
  const existing = await Notifications.getPermissionsAsync();
  const status = existing.granted ? existing : await Notifications.requestPermissionsAsync();
  if (!status.granted) return;

  const token = await Notifications.getExpoPushTokenAsync({ projectId });
  await api.post('/users/me/push-token', { token: token.data });
}
