import { Linking } from 'react-native';

/**
 * Small helpers for "reach this person / place" actions used by the
 * Customers and Delivery screens. Each returns true when something opened,
 * so callers can show a toast when it didn't.
 */

/** Keep only the characters a dialer understands. */
export const cleanPhone = (phone?: string | null) => (phone || '').replace(/[^\d+]/g, '');

/**
 * WhatsApp wants the full international number without "+" or spaces.
 * Indian numbers are usually saved as 10 digits, so we prefix 91 for those.
 */
export const toWhatsAppNumber = (phone?: string | null) => {
  let digits = (phone || '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 10) digits = `91${digits}`;
  return digits;
};

export const openDialer = async (phone?: string | null) => {
  const number = cleanPhone(phone);
  if (!number) return false;
  try {
    await Linking.openURL(`tel:${number}`);
    return true;
  } catch {
    return false;
  }
};

export const openWhatsApp = async (phone?: string | null, message?: string) => {
  const number = toWhatsAppNumber(phone);
  if (!number) return false;
  const text = message ? `&text=${encodeURIComponent(message)}` : '';
  try {
    await Linking.openURL(`whatsapp://send?phone=${number}${text}`);
    return true;
  } catch {
    // WhatsApp not installed (or the scheme is not visible) — the web link
    // opens the browser, which hands over to WhatsApp / WhatsApp Business if present.
    try {
      await Linking.openURL(`https://wa.me/${number}${message ? `?text=${encodeURIComponent(message)}` : ''}`);
      return true;
    } catch {
      return false;
    }
  }
};

/** Opens Google Maps directions to an address (falls back to a search URL). */
export const openDirections = async (address?: string | null) => {
  const dest = (address || '').trim();
  if (!dest) return false;
  const encoded = encodeURIComponent(dest);
  try {
    await Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${encoded}`);
    return true;
  } catch {
    try {
      await Linking.openURL(`https://maps.google.com/?q=${encoded}`);
      return true;
    } catch {
      return false;
    }
  }
};
