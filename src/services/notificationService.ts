import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

// Configure how notifications appear when app is in foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/**
 * Register the device for push notifications and get the Expo Push Token.
 */
export async function registerForPushNotificationsAsync(): Promise<string | null> {
  let token: string | null = null;

  try {
    if (Platform.OS === 'android') {
      try {
        await Notifications.setNotificationChannelAsync('default', {
          name: 'Default',
          importance: Notifications.AndroidImportance.MAX,
          lightColor: '#D97706',
        });

        await Notifications.setNotificationChannelAsync('orders', {
          name: 'Order Updates',
          description: 'Notifications for catering orders and status changes',
          importance: Notifications.AndroidImportance.HIGH,
          lightColor: '#10B981',
        });

        await Notifications.setNotificationChannelAsync('reminders', {
          name: 'Event Reminders',
          description: 'Reminders for upcoming catering events and functions',
          importance: Notifications.AndroidImportance.MAX,
          lightColor: '#2563EB',
        });
      } catch (channelError) {
        console.warn('Could not set notification channels in current environment:', channelError);
      }
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.log('Permission not granted for push notifications.');
      return null;
    }

    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ??
      Constants?.easConfig?.projectId ??
      '9ce393ef-d771-4c9c-8fd0-bc2add5dc81b';

    const pushTokenResponse = await Notifications.getExpoPushTokenAsync({
      projectId,
    });
    token = pushTokenResponse.data;
    console.log('Expo Push Token obtained:', token);
  } catch (error) {
    console.warn('Push notification registration skipped or unavailable (e.g. Expo Go limitations):', error);
  }

  return token;
}

/**
 * Trigger an instant local push notification.
 */
export async function triggerLocalNotification({
  title,
  body,
  data = {},
  channelId = 'default',
}: {
  title: string;
  body: string;
  data?: Record<string, any>;
  channelId?: 'default' | 'orders' | 'reminders';
}) {
  return await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      data,
      sound: true,
      ...(Platform.OS === 'android' ? { channelId } : {}),
    },
    trigger: null, // null means trigger immediately
  });
}

/**
 * Schedule an event reminder notification for a future date/time.
 */
export async function scheduleEventReminder({
  title,
  body,
  date,
  orderId,
}: {
  title: string;
  body: string;
  date: Date;
  orderId?: string;
}) {
  const triggerSeconds = Math.max(1, Math.floor((date.getTime() - Date.now()) / 1000));
  return await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      data: { orderId, type: 'event_reminder' },
      sound: true,
      ...(Platform.OS === 'android' ? { channelId: 'reminders' } : {}),
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: triggerSeconds,
    },
  });
}
