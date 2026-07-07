import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#17211B',
    background: '#F7F8F3',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#E6ECE2',
    textSecondary: '#667064',
    border: '#DDE5D8',
    accent: '#2F6F5E',
    accentSoft: '#DCECE5',
    warning: '#B66A22',
    danger: '#B84A4A',
    success: '#3D7D53',
    shadow: '#17211B',
  },
  dark: {
    text: '#EEF3EC',
    background: '#111611',
    backgroundElement: '#1B231C',
    backgroundSelected: '#263428',
    textSecondary: '#AEB9AD',
    border: '#344034',
    accent: '#8BC7AE',
    accentSoft: '#20382F',
    warning: '#E2A35B',
    danger: '#E07A7A',
    success: '#8CCF96',
    shadow: '#000000',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const Radius = {
  small: 8,
  medium: 12,
  large: 18,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
