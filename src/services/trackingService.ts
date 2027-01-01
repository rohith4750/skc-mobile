import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import api from './api';

const LOCATION_TASK_NAME = 'BACKGROUND_LOCATION_TASK';
const OFFLINE_QUEUE_KEY = 'location_offline_queue';
const TRACKING_TOKEN_KEY = 'tracking_token_v1';

// The background task definition must be in the global scope
TaskManager.defineTask(LOCATION_TASK_NAME, async ({ data, error }) => {
  if (error) {
    console.error('Background Location Error:', error);
    return;
  }

  if (data) {
    const { locations } = data as { locations: Location.LocationObject[] };
    if (locations && locations.length > 0) {
      // OS delivers batched locations chronologically; send the newest point.
      const location = locations[locations.length - 1];
      await trackingService.syncLocation(location.coords.latitude, location.coords.longitude);
    }
  }
});

class TrackingService {
  private trackingToken: string | null = null;
  private isForegroundWatchActive = false;
  private watchSubscription: Location.LocationSubscription | null = null;
  private queueChain: Promise<void> = Promise.resolve();
  private lastSyncedTimestamp = 0;

  /**
   * Set and persist the identity token for the driver/workforce member so background
   * headless wakes continue to work after the app is killed.
   */
  setToken(token: string) {
    this.trackingToken = token;
    AsyncStorage.setItem(TRACKING_TOKEN_KEY, token).catch(() => {});
  }

  clearToken() {
    this.trackingToken = null;
    this.lastSyncedTimestamp = 0;
    AsyncStorage.removeItem(TRACKING_TOKEN_KEY).catch(() => {});
  }

  getToken() {
    return this.trackingToken;
  }

  private async ensureToken(): Promise<string | null> {
    if (this.trackingToken) return this.trackingToken;
    try {
      const saved = await AsyncStorage.getItem(TRACKING_TOKEN_KEY);
      if (saved && saved.trim()) {
        this.trackingToken = saved.trim();
        return this.trackingToken;
      }
    } catch {}
    return null;
  }

  async isTrackingActive(): Promise<boolean> {
    if (this.isForegroundWatchActive) return true;
    try {
      return await TaskManager.isTaskRegisteredAsync(LOCATION_TASK_NAME);
    } catch {
      return false;
    }
  }

  /**
   * Request permissions and start tracking (Foreground + Background)
   */
  async startTracking() {
    const token = await this.ensureToken();
    if (!token) {
      throw new Error('No tracking token assigned. Cannot start tracking.');
    }

    const { status: fgStatus } = await Location.requestForegroundPermissionsAsync();
    if (fgStatus !== 'granted') {
      throw new Error('Foreground location permission is required to start tracking.');
    }

    // Remove any existing foreground watcher to prevent duplicate subscriptions/POSTs.
    if (this.watchSubscription) {
      this.watchSubscription.remove();
      this.watchSubscription = null;
    }

    // Detect if running inside Expo Go — background location NOT supported there.
    const isExpoGo = Constants.appOwnership === 'expo' || Constants.executionEnvironment === 'storeClient';
    console.log('[Tracking] isExpoGo:', isExpoGo, '| appOwnership:', Constants.appOwnership, '| env:', Constants.executionEnvironment);

    let hasBackground = false;
    if (!isExpoGo) {
      try {
        const { status: bgStatus } = await Location.requestBackgroundPermissionsAsync();
        hasBackground = bgStatus === 'granted';
      } catch (e) {
        console.log('[Tracking] Background permission error, using foreground only.');
        hasBackground = false;
      }
    } else {
      console.log('[Tracking] Expo Go detected — skipping background permission, foreground only.');
    }

    // 1. Start Background Tracking (APK only)
    let bgStarted = false;
    if (hasBackground) {
      try {
        await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
          accuracy: Location.Accuracy.High,
          timeInterval: 10000,
          distanceInterval: 10, // 10 meters
          showsBackgroundLocationIndicator: true,
          foregroundService: {
            notificationTitle: 'Srivatsasa & Koundinya Caterers',
            notificationBody: 'Delivering orders...',
            notificationColor: '#FF6B00',
          },
        });
        bgStarted = true;
      } catch (e) {
        console.log('[Tracking] Could not start background task:', e);
        bgStarted = false;
      }
    }

    // 2. Start Foreground Watch (always works — Expo Go + APK)
    try {
      this.watchSubscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 10000,
          distanceInterval: 10,
        },
        (location) => {
          this.syncLocation(location.coords.latitude, location.coords.longitude);
        }
      );
      this.isForegroundWatchActive = true;
    } catch (e) {
      this.isForegroundWatchActive = false;
      if (bgStarted) {
        try {
          const running = await TaskManager.isTaskRegisteredAsync(LOCATION_TASK_NAME);
          if (running) await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
        } catch {}
      }
      throw e;
    }

    return { success: true, bgMode: bgStarted };
  }

  /**
   * Stop all tracking services
   */
  async stopTracking() {
    this.isForegroundWatchActive = false;

    if (this.watchSubscription) {
      this.watchSubscription.remove();
      this.watchSubscription = null;
    }

    try {
      const isTaskRunning = await TaskManager.isTaskRegisteredAsync(LOCATION_TASK_NAME);
      if (isTaskRunning) {
        await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
      }
    } catch (err) {
      console.error('Failed to stop background location task', err);
    }

    const token = await this.ensureToken();
    if (token) {
      try {
        await api.post('/delivery/stop', { token });
      } catch (err) {
        console.error('Failed to notify backend of stop', err);
      }
    }

    this.clearToken();
    await AsyncStorage.removeItem(OFFLINE_QUEUE_KEY).catch(() => {});
  }

  /**
   * Sync coordinates with the backend. Saves to retry queue if offline.
   */
  async syncLocation(lat: number, lng: number) {
    const token = await this.ensureToken();
    if (!token) return;
    const timestamp = Date.now();

    try {
      await api.post('/delivery/location', {
        token,
        lat,
        lng,
      });
      this.lastSyncedTimestamp = Math.max(this.lastSyncedTimestamp, timestamp);
      // Clear any older offline points so they never overwrite this fresher live coordinate.
      await this.flushOfflineQueue(timestamp);
    } catch (error) {
      console.error('Location sync failed, saving offline', error);
      await this.saveToOfflineQueue({ lat, lng, timestamp });
    }
  }

  private enqueueQueueOp(op: () => Promise<void>): Promise<void> {
    this.queueChain = this.queueChain.then(op, op);
    return this.queueChain;
  }

  private saveToOfflineQueue(data: { lat: number; lng: number; timestamp: number }) {
    return this.enqueueQueueOp(async () => {
      try {
        const stored = await AsyncStorage.getItem(OFFLINE_QUEUE_KEY);
        let queue = stored ? JSON.parse(stored) : [];
        if (!Array.isArray(queue)) queue = [];
        queue.push(data);
        if (queue.length > 100) queue = queue.slice(-100);
        await AsyncStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
      } catch (e) {
        console.error('Could not save to queue', e);
      }
    });
  }

  private flushOfflineQueue(latestLiveTimestamp: number) {
    return this.enqueueQueueOp(async () => {
      const token = await this.ensureToken();
      if (!token) return;

      try {
        const stored = await AsyncStorage.getItem(OFFLINE_QUEUE_KEY);
        if (!stored) return;

        const queue = JSON.parse(stored);
        if (!Array.isArray(queue) || queue.length === 0) {
          await AsyncStorage.removeItem(OFFLINE_QUEUE_KEY);
          return;
        }

        // Only keep points strictly newer than the live point that just succeeded.
        const newer = queue.filter((p: any) => typeof p?.timestamp === 'number' && p.timestamp > latestLiveTimestamp);
        if (newer.length === 0) {
          await AsyncStorage.removeItem(OFFLINE_QUEUE_KEY);
          return;
        }

        const latest = newer[newer.length - 1];
        await api.post('/delivery/location', {
          token,
          lat: latest.lat,
          lng: latest.lng,
        });
        this.lastSyncedTimestamp = Math.max(this.lastSyncedTimestamp, latest.timestamp);

        const remaining = newer.filter((p: any) => p.timestamp > latest.timestamp);
        if (remaining.length === 0) await AsyncStorage.removeItem(OFFLINE_QUEUE_KEY);
        else await AsyncStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
      } catch (e) {
        console.error('Queue flush failed', e);
      }
    });
  }
}

export const trackingService = new TrackingService();
