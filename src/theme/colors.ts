/**
 * SKC design tokens.
 * Brand: deep maroon + gold (from the logo), set on a clean neutral canvas
 * so content and food-style imagery stand out — the approach used by
 * modern ordering apps.
 */
export const Colors = {
  // Brand
  primary: '#8B0A1F', // SKC maroon
  primaryDark: '#5E0414',
  primaryLight: '#FCEBEE', // tint — used as a background behind primary text
  primarySoft: '#F7D4DA',
  secondary: '#C9972B', // gold (deepened for legibility on white)
  secondaryLight: '#F6E7C1',
  accent: '#C9972B',
  accentLight: '#FFF7E3',

  // Surfaces
  background: '#F5F5F7', // neutral canvas
  surface: '#FFFFFF',
  surfaceSubtle: '#F0F0F3',
  surfaceRaised: '#FFFFFF',
  dark: '#16161A', // dark hero cards

  // Text
  text: '#1C1C1E',
  textSecondary: '#5F6168',
  textTertiary: '#9A9CA3',
  textInverse: '#FFFFFF',

  // Lines
  border: '#E6E6EA',
  borderLight: '#EFEFF2',
  borderGold: '#E7CF8E',

  // Status
  error: '#E23744',
  errorLight: '#FDECEE',
  success: '#1BA672',
  successLight: '#E3F6EE',
  warning: '#E5891A',
  warningLight: '#FDF1E1',
  info: '#2F6FED',
  infoLight: '#E7EFFD',
  purple: '#7B4FD6',
  purpleLight: '#F0EAFC',

  white: '#FFFFFF',
  black: '#000000',
  glass: 'rgba(255, 255, 255, 0.92)',
  overlay: 'rgba(16, 16, 20, 0.45)',
  skeleton: '#E9E9EE',


};

export const Gradients = {
  brand: ['#A3112A', '#7A0016', '#4E0311'] as const,
  gold: ['#E2B85A', '#C9972B'] as const,
  dark: ['#26262C', '#121215'] as const,
  sunrise: ['#FFF4E8', '#FFFFFF'] as const,
};

export const Radii = {
  xs: 6,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
  pill: 9999,
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  screen: 16, // horizontal screen gutter
};

export const Typography = {
  display: { fontSize: 30, fontWeight: '800' as const, letterSpacing: -0.8 },
  h1: { fontSize: 24, fontWeight: '800' as const, letterSpacing: -0.6 },
  h2: { fontSize: 19, fontWeight: '700' as const, letterSpacing: -0.4 },
  h3: { fontSize: 16, fontWeight: '700' as const, letterSpacing: -0.2 },
  body: { fontSize: 14, fontWeight: '500' as const },
  bodyBold: { fontSize: 14, fontWeight: '700' as const },
  caption: { fontSize: 12, fontWeight: '500' as const },
  overline: { fontSize: 11, fontWeight: '700' as const, letterSpacing: 0.8, textTransform: 'uppercase' as const },
};

export const Shadows = {
  small: {
    shadowColor: '#14141A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 1,
  },
  medium: {
    shadowColor: '#14141A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  large: {
    shadowColor: '#14141A',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.14,
    shadowRadius: 28,
    elevation: 10,
  },
  brandGlow: {
    shadowColor: '#8B0A1F',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 8,
  },
  goldGlow: {
    shadowColor: '#8B0A1F',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 6,
  },
};
