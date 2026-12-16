export type ThemeMode = 'light' | 'dark';

export interface ColorTokens {
  readonly bgCanvas: string;
  readonly bgSurface: string;
  readonly bgSubtle: string;
  readonly textPrimary: string;
  readonly textSecondary: string;
  readonly textMuted: string;
  readonly textInverse: string;
  readonly borderDefault: string;
  readonly borderStrong: string;
  readonly accentPrimary: string;
  readonly accentPrimaryHover: string;
  readonly accentPrimaryText: string;
  readonly focusRing: string;
  readonly statusSuccessBg: string;
  readonly statusSuccessText: string;
  readonly statusSuccessBorder: string;
  readonly statusWarningBg: string;
  readonly statusWarningText: string;
  readonly statusWarningBorder: string;
  readonly statusErrorBg: string;
  readonly statusErrorText: string;
  readonly statusErrorBorder: string;
  readonly statusInfoBg: string;
  readonly statusInfoText: string;
  readonly statusInfoBorder: string;
  readonly dangerBg: string;
  readonly dangerHoverBg: string;
  readonly dangerText: string;
}

export const LIGHT_THEME_COLORS: ColorTokens = {
  bgCanvas: '#F8FAFC',
  bgSurface: '#FFFFFF',
  bgSubtle: '#F1F5F9',
  textPrimary: '#0F172A',
  textSecondary: '#334155',
  textMuted: '#475569',
  textInverse: '#FFFFFF',
  borderDefault: '#CBD5E1',
  borderStrong: '#64748B',
  accentPrimary: '#1D4ED8',
  accentPrimaryHover: '#1E40AF',
  accentPrimaryText: '#FFFFFF',
  focusRing: '#1D4ED8',
  statusSuccessBg: '#ECFDF5',
  statusSuccessText: '#065F46',
  statusSuccessBorder: '#059669',
  statusWarningBg: '#FFFBEB',
  statusWarningText: '#92400E',
  statusWarningBorder: '#B45309',
  statusErrorBg: '#FEF2F2',
  statusErrorText: '#991B1B',
  statusErrorBorder: '#DC2626',
  statusInfoBg: '#EFF6FF',
  statusInfoText: '#1E40AF',
  statusInfoBorder: '#2563EB',
  dangerBg: '#B91C1C',
  dangerHoverBg: '#991B1B',
  dangerText: '#FFFFFF',
};

export const DARK_THEME_COLORS: ColorTokens = {
  bgCanvas: '#090D16',
  bgSurface: '#111827',
  bgSubtle: '#1E293B',
  textPrimary: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  textInverse: '#0F172A',
  borderDefault: '#334155',
  borderStrong: '#94A3B8',
  accentPrimary: '#60A5FA',
  accentPrimaryHover: '#93C5FD',
  accentPrimaryText: '#0F172A',
  focusRing: '#60A5FA',
  statusSuccessBg: '#052E16',
  statusSuccessText: '#86EFAC',
  statusSuccessBorder: '#22C55E',
  statusWarningBg: '#451A03',
  statusWarningText: '#FCD34D',
  statusWarningBorder: '#F59E0B',
  statusErrorBg: '#450A0A',
  statusErrorText: '#FCA5A5',
  statusErrorBorder: '#EF4444',
  statusInfoBg: '#172554',
  statusInfoText: '#93C5FD',
  statusInfoBorder: '#3B82F6',
  dangerBg: '#EF4444',
  dangerHoverBg: '#F87171',
  dangerText: '#090D16',
};

export const THEME_COLORS: Record<ThemeMode, ColorTokens> = {
  light: LIGHT_THEME_COLORS,
  dark: DARK_THEME_COLORS,
};

export const TYPOGRAPHY_TOKENS = {
  fontFamilySans: "'Inter', ui-sans-serif, system-ui, -apple-system, sans-serif",
  fontFamilyMono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
  fontSize: {
    xs: '0.75rem',
    sm: '0.875rem',
    base: '1rem',
    lg: '1.125rem',
    xl: '1.25rem',
    '2xl': '1.5rem',
    '3xl': '1.875rem',
  },
  lineHeight: {
    tight: '1.25',
    normal: '1.5',
    relaxed: '1.625',
  },
  fontWeight: {
    regular: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
  },
} as const;

export const SPACING_TOKENS = {
  0: '0px',
  1: '0.25rem',
  2: '0.5rem',
  3: '0.75rem',
  4: '1rem',
  5: '1.25rem',
  6: '1.5rem',
  8: '2rem',
  10: '2.5rem',
  11: '2.75rem',
  12: '3rem',
  16: '4rem',
} as const;

export const RADIUS_TOKENS = {
  none: '0px',
  sm: '0.25rem',
  md: '0.5rem',
  lg: '0.75rem',
  xl: '1rem',
  full: '9999px',
} as const;

export const ELEVATION_TOKENS = {
  none: 'none',
  sm: '0 1px 2px 0 rgb(15 23 42 / 0.06)',
  md: '0 4px 12px -2px rgb(15 23 42 / 0.12)',
  lg: '0 12px 28px -6px rgb(15 23 42 / 0.18)',
} as const;

export const ACCESSIBILITY_TOKENS = {
  minTouchTargetPx: 44,
  focusRingWidthPx: 2,
  focusRingOffsetPx: 2,
  reducedMotionMediaQuery: '(prefers-reduced-motion: reduce)',
} as const;

export const DESIGN_TOKENS = {
  themes: THEME_COLORS,
  typography: TYPOGRAPHY_TOKENS,
  spacing: SPACING_TOKENS,
  radius: RADIUS_TOKENS,
  elevation: ELEVATION_TOKENS,
  accessibility: ACCESSIBILITY_TOKENS,
} as const;

/** Generate CSS custom properties for a given theme mode. */
export function getThemeCssVars(mode: ThemeMode): Record<string, string> {
  const colors = THEME_COLORS[mode];
  return {
    '--bizzos-bg-canvas': colors.bgCanvas,
    '--bizzos-bg-surface': colors.bgSurface,
    '--bizzos-bg-subtle': colors.bgSubtle,
    '--bizzos-text-primary': colors.textPrimary,
    '--bizzos-text-secondary': colors.textSecondary,
    '--bizzos-text-muted': colors.textMuted,
    '--bizzos-text-inverse': colors.textInverse,
    '--bizzos-border-default': colors.borderDefault,
    '--bizzos-border-strong': colors.borderStrong,
    '--bizzos-accent-primary': colors.accentPrimary,
    '--bizzos-accent-primary-hover': colors.accentPrimaryHover,
    '--bizzos-accent-primary-text': colors.accentPrimaryText,
    '--bizzos-focus-ring': colors.focusRing,
    '--bizzos-status-success-bg': colors.statusSuccessBg,
    '--bizzos-status-success-text': colors.statusSuccessText,
    '--bizzos-status-success-border': colors.statusSuccessBorder,
    '--bizzos-status-warning-bg': colors.statusWarningBg,
    '--bizzos-status-warning-text': colors.statusWarningText,
    '--bizzos-status-warning-border': colors.statusWarningBorder,
    '--bizzos-status-error-bg': colors.statusErrorBg,
    '--bizzos-status-error-text': colors.statusErrorText,
    '--bizzos-status-error-border': colors.statusErrorBorder,
    '--bizzos-status-info-bg': colors.statusInfoBg,
    '--bizzos-status-info-text': colors.statusInfoText,
    '--bizzos-status-info-border': colors.statusInfoBorder,
    '--bizzos-font-sans': TYPOGRAPHY_TOKENS.fontFamilySans,
    '--bizzos-font-mono': TYPOGRAPHY_TOKENS.fontFamilyMono,
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) {
    throw new Error(`Expected 6-digit hex color, received "${hex}"`);
  }
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return [r, g, b];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Compute WCAG 2.2 relative contrast ratio between two hex colors. */
export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

/** Check whether foreground/background hex colors satisfy WCAG 2.2 AA contrast. */
export function meetsWcagAA(
  foregroundHex: string,
  backgroundHex: string,
  options?: { largeTextOrUi?: boolean },
): boolean {
  const threshold = options?.largeTextOrUi ? 3 : 4.5;
  return getContrastRatio(foregroundHex, backgroundHex) >= threshold;
}
