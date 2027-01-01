/**
 * SKC design tokens — Royal Ivory, Crimson-Maroon & Burnished Gold.
 * Directly matched to the Srivatsasa & Koundinya Caterers official brand crest
 * and heritage print identity (Pure Vegetarian Catering · Estd. 1989).
 */
export const Colors = {
  // Brand (matched to official poster)
  primary: '#7A0518', // Rich royal crimson-maroon
  primaryDark: '#4D0310',
  primaryLight: '#F9ECEF',
  primarySoft: '#EAC5CC',
  secondary: '#C48D24', // Burnished antique gold
  secondaryLight: '#F3DFB0',
  accent: '#C48D24',
  accentLight: '#FBF4E2',

  // Warm Heritage Surfaces (ivory canvas + crisp white cards)
  background: '#FAF4E8', // Warm ivory cream from the brand poster
  surface: '#FFFFFF',
  surfaceSubtle: '#F3ECE0', // Soft parchment tint
  surfaceRaised: '#FFFDF9',
  dark: '#2A1418', // Warm espresso-maroon ink

  // Text (warm dark harmony — never cold grey-blue)
  text: '#2A1418',
  textSecondary: '#665255',
  textTertiary: '#938083',
  textInverse: '#FFFFFF',

  // Champagne-gold hairline borders
  border: '#E6DAC4',
  borderLight: '#EFE6D5',
  borderGold: '#DFC17D',

  // Refined semantic tones (harmonized with warm canvas)
  error: '#B91C2C',
  errorLight: '#FCECEE',
  success: '#177854',
  successLight: '#E8F5EF',
  warning: '#B86E0A',
  warningLight: '#FDF2E0',
  info: '#2458A6',
  infoLight: '#EBF1FA',
  purple: '#673EA8',
  purpleLight: '#F2ECFA',

  white: '#FFFFFF',
  black: '#000000',
  glass: 'rgba(255, 253, 249, 0.94)',
  overlay: 'rgba(42, 20, 24, 0.48)',
  skeleton: '#EDE5D6',
};

export const Gradients = {
  brand: ['#87071C', '#6A0415', '#4A020F'] as const,
  gold: ['#DFB24D', '#C48D24'] as const,
  dark: ['#3A181F', '#1F0C10'] as const,
  sunrise: ['#FCF6EB', '#FFFFFF'] as const,
};

export const Radii = {
  xs: 4,
  sm: 6,
  md: 10,
  lg: 12,
  xl: 14,
  xxl: 20,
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
  screen: 16,
};

export const Fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semiBold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  extraBold: 'Inter_800ExtraBold',
} as const;

export const TabularNums = {
  fontVariant: ['tabular-nums'] as ('tabular-nums')[],
};

export const Typography = {
  display: { fontFamily: Fonts.bold, fontSize: 30, letterSpacing: -0.7, fontVariant: ['tabular-nums'] as ('tabular-nums')[] },
  h1: { fontFamily: Fonts.bold, fontSize: 22, letterSpacing: -0.45 },
  h2: { fontFamily: Fonts.bold, fontSize: 18, letterSpacing: -0.3 },
  h3: { fontFamily: Fonts.semiBold, fontSize: 15, letterSpacing: -0.2 },
  body: { fontFamily: Fonts.medium, fontSize: 14 },
  bodyBold: { fontFamily: Fonts.semiBold, fontSize: 14 },
  caption: { fontFamily: Fonts.medium, fontSize: 12 },
  overline: { fontFamily: Fonts.bold, fontSize: 10.5, letterSpacing: 0.8, textTransform: 'uppercase' as const },
};

export const Shadows = {
  small: {
    shadowColor: '#2A1418',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 0, // Flat crisp hairline border on Android (prevents smeared grey box artifacts)
  },
  medium: {
    shadowColor: '#2A1418',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 0,
  },
  large: {
    shadowColor: '#2A1418',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 18,
    elevation: 3,
  },
  brandGlow: {
    shadowColor: '#560210',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 2,
  },
  goldGlow: {
    shadowColor: '#C48D24',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 2,
  },
};
