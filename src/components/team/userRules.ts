/**
 * Client-side mirror of the permission rules in the backend's /api/users handlers.
 *
 * Important: apiSlice signs the user out on ANY 403, so the UI must never send a request the
 * backend would reject with 403. Every action is gated with these helpers first.
 */
import { APP_USER_ROLES, AppUserRole } from '../../services/teamApi';

export const normalizeRole = (role?: string | null) =>
  (role || '')
    .toLowerCase()
    .trim()
    .replace('superadmin', 'super_admin')
    .replace('transportadmin', 'transport_admin');

/** Who can open the create form at all (POST /users). */
export const canCreateUsers = (currentRole?: string | null) => {
  const r = normalizeRole(currentRole);
  return r === 'super_admin' || r === 'admin' || r === 'transport_admin';
};

/** Roles the current user may assign on create/edit. */
export const assignableRoles = (currentRole?: string | null): AppUserRole[] => {
  const r = normalizeRole(currentRole);
  if (r === 'transport_admin') return ['transport'];
  if (r === 'super_admin' || r === 'admin') return [...APP_USER_ROLES];
  return [];
};

/** PUT /users/:id — transport_admin only on transport users; admin & super_admin on anyone. */
export const canEditUser = (currentRole: string | null | undefined, target: { role?: string }) => {
  const r = normalizeRole(currentRole);
  if (r === 'super_admin' || r === 'admin') return true;
  if (r === 'transport_admin') return normalizeRole(target.role) === 'transport';
  return false;
};

/**
 * DELETE /users/:id — super_admin may delete anyone except super_admins;
 * transport_admin may delete transport users; nobody deletes their own account here.
 */
export const canDeleteUser = (
  currentRole: string | null | undefined,
  currentUserId: string | null | undefined,
  target: { id: string; role?: string }
) => {
  if (currentUserId && target.id === currentUserId) return false;
  const r = normalizeRole(currentRole);
  const t = normalizeRole(target.role);
  if (t === 'super_admin') return false;
  if (r === 'super_admin') return true;
  if (r === 'transport_admin') return t === 'transport';
  return false;
};

export const PIN_LENGTH = 6;
export const isValidPin = (pin: string) => /^\d{6}$/.test(pin);
export const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
