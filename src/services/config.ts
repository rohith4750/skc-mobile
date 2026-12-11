// Production API by default. For local backend testing, set EXPO_PUBLIC_API_URL in .env.local
// (gitignored), e.g. EXPO_PUBLIC_API_URL=http://192.168.1.10:3100/api, then restart Metro with `npx expo start -c`.
export const BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://www.skccaterers.in/api';
