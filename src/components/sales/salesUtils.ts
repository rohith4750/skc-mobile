import { Alert, Linking } from 'react-native';
import type { QuotationOrder } from '../../services/salesApi';

/* ------------------------------------------------------------------ */
/* Phone / contact helpers                                             */
/* ------------------------------------------------------------------ */

const digitsOnly = (phone?: string | null) => (phone || '').replace(/\D/g, '');

/** Digits suitable for WhatsApp: Indian 10-digit numbers get the 91 country code. */
export const toWhatsAppNumber = (phone?: string | null) => {
  const d = digitsOnly(phone);
  if (d.length === 10) return `91${d}`;
  if (d.length === 11 && d.startsWith('0')) return `91${d.slice(1)}`;
  return d;
};

/** Last 10 digits — used to match an enquiry against the customer list. */
export const phoneKey = (phone?: string | null) => digitsOnly(phone).slice(-10);

export const callPhone = async (phone?: string | null) => {
  const raw = (phone || '').trim();
  if (!raw) {
    Alert.alert('No phone number', 'This contact has no phone number.');
    return;
  }
  try {
    await Linking.openURL(`tel:${raw.replace(/[^\d+]/g, '')}`);
  } catch {
    Alert.alert('Unable to call', 'Calling is not available on this device.');
  }
};

export const openWhatsApp = async (phone?: string | null, text?: string) => {
  const number = toWhatsAppNumber(phone);
  if (!number) {
    Alert.alert('No phone number', 'This contact has no phone number.');
    return;
  }
  const q = text ? `&text=${encodeURIComponent(text)}` : '';
  try {
    await Linking.openURL(`whatsapp://send?phone=${number}${q}`);
  } catch {
    try {
      await Linking.openURL(`https://wa.me/${number}${text ? `?text=${encodeURIComponent(text)}` : ''}`);
    } catch {
      Alert.alert('WhatsApp unavailable', 'Could not open WhatsApp on this device.');
    }
  }
};

export const openEmail = async (email?: string | null, subject?: string) => {
  const to = (email || '').trim();
  if (!to) return;
  try {
    await Linking.openURL(`mailto:${to}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`);
  } catch {
    Alert.alert('No email app', 'Could not open an email app on this device.');
  }
};

/* ------------------------------------------------------------------ */
/* Time helpers                                                        */
/* ------------------------------------------------------------------ */

const DAY = 24 * 60 * 60 * 1000;

const toTime = (value?: string | Date | null) => {
  if (!value) return NaN;
  return new Date(value).getTime();
};

/** "just now", "5m ago", "2h ago", "3d ago", then "12 Mar". */
export const timeAgo = (value?: string | Date | null) => {
  const t = toTime(value);
  if (isNaN(t)) return '—';
  const diff = Date.now() - t;
  if (diff < 60 * 1000) return 'just now';
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  const d = new Date(t);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
};

export const ageInDays = (value?: string | Date | null) => {
  const t = toTime(value);
  return isNaN(t) ? 0 : Math.max(0, Math.floor((Date.now() - t) / DAY));
};

export const isWithinHours = (value: string | Date | null | undefined, hours: number) => {
  const t = toTime(value);
  return !isNaN(t) && Date.now() - t < hours * 60 * 60 * 1000;
};

export const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

export const formatDateTime = (value?: string | Date | null) => {
  const t = toTime(value);
  if (isNaN(t)) return '—';
  return new Date(t).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
};

export const formatLongDate = (value?: string | Date | null) => {
  const t = toTime(value);
  if (isNaN(t)) return '—';
  return new Date(t).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
};

/* ------------------------------------------------------------------ */
/* Enquiry helpers                                                     */
/* ------------------------------------------------------------------ */

/** Backend stores a hostname (e.g. "www.skccaterers.in") or a free-form source. */
export const sourceLabel = (source?: string | null) => {
  const s = (source || '').trim().toLowerCase();
  if (!s || s === 'unknown') return 'Unknown';
  if (s.includes('whatsapp')) return 'WhatsApp';
  if (s.includes('instagram')) return 'Instagram';
  if (s.includes('facebook')) return 'Facebook';
  if (s === 'localhost' || s.startsWith('127.')) return 'Test site';
  return s.replace(/^www\./, '');
};

export const enquiryWhatsAppGreeting = (name?: string, subject?: string) =>
  `Hi ${(name || '').split(' ')[0] || 'there'}, thank you for contacting Srivatsasa & Koundinya Caterers${
    subject ? ` about "${subject}"` : ''
  }. We'd be happy to help — could you share the event date, venue and expected number of guests?`;

/* ------------------------------------------------------------------ */
/* Quotation helpers                                                   */
/* ------------------------------------------------------------------ */

const sessionsOf = (order: QuotationOrder) =>
  Object.values(order.mealTypeAmounts || {}).filter(
    (v): v is Exclude<typeof v, number> => typeof v === 'object' && v !== null,
  );

/** Event date: explicit eventDate, else the earliest session date. Null when unknown. */
export const quotationEventDate = (order: QuotationOrder): string | null => {
  if (order.eventDate) return order.eventDate;
  const dates = sessionsOf(order)
    .map((s) => s.date)
    .filter((d): d is string => !!d && !isNaN(new Date(d).getTime()))
    .sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
  return dates[0] || null;
};

/** Guests: order-level count, else the largest session headcount. */
export const quotationGuests = (order: QuotationOrder) => {
  if (order.numberOfMembers) return Number(order.numberOfMembers) || 0;
  return sessionsOf(order).reduce(
    (max, s) => Math.max(max, Number(s.numberOfMembers) || Number(s.numberOfPlates) || 0),
    0,
  );
};

const prettyLabel = (raw?: string) => {
  const s = String(raw || '').trim();
  if (!s || (s.length > 20 && s.includes('-'))) return '';
  if (s === 'special_order') return 'Special order';
  const cleaned = s.startsWith('session_') ? s.split('_')[1] || '' : s;
  const words = cleaned.replace(/[_-]+/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1).toLowerCase() : '';
};

/** Unique, readable session labels (Breakfast, Lunch…). */
export const quotationSessions = (order: QuotationOrder) => {
  const labels = sessionsOf(order).map((s) => prettyLabel(s.menuType || s.eventName)).filter(Boolean);
  return Array.from(new Set(labels));
};

/** Whole days until the event (negative = passed). Null when the date is unknown. */
export const daysUntil = (value?: string | null) => {
  if (!value) return null;
  const d = new Date(value);
  if (isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - startOfToday()) / DAY);
};

export const relativeDayLabel = (days: number | null) => {
  if (days === null) return 'Date to be fixed';
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days > 1) return `in ${days} days`;
  if (days === -1) return 'Yesterday';
  return `${Math.abs(days)} days ago`;
};
