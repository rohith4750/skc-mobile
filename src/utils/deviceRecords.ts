import AsyncStorage from '@react-native-async-storage/async-storage';
import type { DeviceRecordKind } from '../services/sharedRecordsApi';

/**
 * Older app versions kept some records on one phone only. This sends them to the server once.
 *
 * - Ids get a prefix unique to this phone, so records from two phones never clash and sending the
 *   same ones again (after a lost connection) adds nothing.
 * - Nothing is removed until the server has confirmed it, and even then a copy stays on the phone.
 */

export type SendRecords = (kind: DeviceRecordKind, records: object[]) => Promise<{ rejected: number }>;

const DEVICE_ID_KEY = 'skc_device_id';
const BACKUP_PREFIX = 'uploaded:';
const PREP_PREFIX = 'skc_prep_done_';
const BATCH_SIZE = 100;

const LIST_KEYS: Record<Exclude<DeviceRecordKind, 'prep'>, string> = {
  vessels: 'skc_vessel_dispatches_v1',
  feedback: 'skc_event_feedback_v1',
  packages: 'skc_packages_v1',
};

/** Sample packages every phone started with. The server has its own copy, so untouched ones are skipped. */
const SAMPLE_PACKAGES: Record<string, string> = {
  pkg_morning: JSON.stringify(['Classic Morning Tiffin', 'breakfast', 140, 50, 'Traditional South Indian vegetarian breakfast with chutneys, sambar & hot filter coffee.', []]),
  pkg_muhurtham: JSON.stringify(['Traditional Muhurtham Lunch', 'lunch', 320, 100, 'Authentic banana-leaf wedding feast with sweets, flavoured rice, curries, pappu, sambar & curd.', []]),
  pkg_reception: JSON.stringify(['Executive Reception Dinner', 'dinner', 420, 150, 'Curated vegetarian buffet with welcome drinks, starters, North & South Indian mains & desserts.', []]),
};

const isUntouchedSample = (p: any) =>
  SAMPLE_PACKAGES[p?.id] === JSON.stringify([p?.name, p?.mealType, p?.ratePerPlate, p?.minGuests, p?.description, p?.menuItemIds ?? []]);

const parse = (raw: string | null): any => {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const getDeviceId = async (): Promise<string> => {
  const existing = await AsyncStorage.getItem(DEVICE_ID_KEY);
  if (existing) return existing;
  const created = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  // Must be stored before anything is sent: a retry has to use the same id
  await AsyncStorage.setItem(DEVICE_ID_KEY, created);
  return created;
};

const readRecords = async (kind: DeviceRecordKind): Promise<{ keys: string[]; records: object[] }> => {
  if (kind === 'prep') {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREP_PREFIX));
    const records: object[] = [];
    for (const key of keys) {
      const ticks = parse(await AsyncStorage.getItem(key)) ?? {};
      Object.keys(ticks).forEach((itemKey) => {
        if (ticks[itemKey]) records.push({ dateKey: key.slice(PREP_PREFIX.length), itemKey });
      });
    }
    return { keys, records };
  }

  const key = LIST_KEYS[kind];
  const list = parse(await AsyncStorage.getItem(key));
  if (!Array.isArray(list)) return { keys: [], records: [] };
  const own = kind === 'packages' ? list.filter((p) => !isUntouchedSample(p)) : list;
  const deviceId = own.length > 0 ? await getDeviceId() : '';
  return { keys: [key], records: own.map((r, i) => ({ ...r, id: `${deviceId}_${r?.id ?? i}` })) };
};

const upload = async (kind: DeviceRecordKind, send: SendRecords): Promise<number> => {
  const { keys, records } = await readRecords(kind);
  let rejected = 0;
  for (let i = 0; i < records.length; i += BATCH_SIZE) {
    rejected += (await send(kind, records.slice(i, i + BATCH_SIZE))).rejected;
  }
  for (const key of keys) {
    const raw = await AsyncStorage.getItem(key);
    if (raw !== null) await AsyncStorage.setItem(`${BACKUP_PREFIX}${key}`, raw);
    await AsyncStorage.removeItem(key);
  }
  return rejected;
};

const running = new Map<DeviceRecordKind, Promise<number>>();

/** Resolves to how many records the server refused; rejects when they could not be sent and are still only here. */
export const uploadDeviceRecords = (kind: DeviceRecordKind, send: SendRecords): Promise<number> => {
  const current = running.get(kind);
  if (current) return current;
  const job = upload(kind, send).finally(() => running.delete(kind));
  running.set(kind, job);
  return job;
};
