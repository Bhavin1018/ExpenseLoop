import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { storage } from '@/src/utils/storage';
import { api } from '@/src/api';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

const PUSH_KEY = 'expo_push_token';

export async function registerForPush(): Promise<string | null> {
  // Web has no push; bail early
  if (Platform.OS === 'web' || !Device.isDevice) return null;

  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#1E3A2B',
      });
    }
    const { status: existing } = await Notifications.getPermissionsAsync();
    let final = existing;
    if (existing !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      final = status;
    }
    if (final !== 'granted') return null;

    const projectId =
      (Constants?.expoConfig as any)?.extra?.eas?.projectId ||
      (Constants as any)?.easConfig?.projectId;
    const opts: any = projectId ? { projectId } : undefined;
    const tokenResp = await Notifications.getExpoPushTokenAsync(opts);
    const token = tokenResp?.data;
    if (!token) return null;

    const cached = await storage.secureGet<string>(PUSH_KEY, '');
    if (cached !== token) {
      await storage.secureSet(PUSH_KEY, token);
      try {
        await api.registerPush(token, Platform.OS);
      } catch {
        /* ignore network errors */
      }
    }
    return token;
  } catch {
    return null;
  }
}
