import { ColorMode, CustomThemeColors, FontId, ThemePresetId, ThemeScheduleSettings } from '../types';

export type ThemeCategory = 'Light' | 'Dark' | 'Aesthetic' | 'Accessible';

export interface ThemePresetDef {
  id: Exclude<ThemePresetId, 'custom'>;
  name: string;
  category: ThemeCategory;
  isDark: boolean;
  bgTint: string;
  cardColor: string;
  textColor: string;
  accent: string;
  buttonColor: string;
  timerColor: string;
}

export const THEME_PRESETS: ThemePresetDef[] = [
  // Light (6)
  { id: 'light-paper', name: 'Paper', category: 'Light', isDark: false, bgTint: '#f8fafc', cardColor: '#ffffff', textColor: '#0f172a', accent: '#0f172a', buttonColor: '#0f172a', timerColor: '#0f172a' },
  { id: 'light-cream', name: 'Cream', category: 'Light', isDark: false, bgTint: '#fef9ef', cardColor: '#fffdf7', textColor: '#292524', accent: '#d97706', buttonColor: '#d97706', timerColor: '#292524' },
  { id: 'light-sky', name: 'Sky', category: 'Light', isDark: false, bgTint: '#f0f9ff', cardColor: '#ffffff', textColor: '#0c4a6e', accent: '#0284c7', buttonColor: '#0284c7', timerColor: '#0c4a6e' },
  { id: 'light-mint', name: 'Mint', category: 'Light', isDark: false, bgTint: '#ecfdf5', cardColor: '#ffffff', textColor: '#064e3b', accent: '#059669', buttonColor: '#059669', timerColor: '#064e3b' },
  { id: 'light-peach', name: 'Peach', category: 'Light', isDark: false, bgTint: '#fff1eb', cardColor: '#fffaf7', textColor: '#431407', accent: '#ea580c', buttonColor: '#ea580c', timerColor: '#431407' },
  { id: 'light-lavender', name: 'Lavender', category: 'Light', isDark: false, bgTint: '#f5f3ff', cardColor: '#ffffff', textColor: '#2e1065', accent: '#7c3aed', buttonColor: '#7c3aed', timerColor: '#2e1065' },

  // Dark (6)
  { id: 'dark-midnight', name: 'Midnight', category: 'Dark', isDark: true, bgTint: '#090d1f', cardColor: '#0f172a', textColor: '#f8fafc', accent: '#38bdf8', buttonColor: '#38bdf8', timerColor: '#f8fafc' },
  { id: 'dark-charcoal', name: 'Charcoal', category: 'Dark', isDark: true, bgTint: '#18181b', cardColor: '#27272a', textColor: '#fafafa', accent: '#a78bfa', buttonColor: '#a78bfa', timerColor: '#fafafa' },
  { id: 'dark-deep-ocean', name: 'Deep Ocean', category: 'Dark', isDark: true, bgTint: '#041824', cardColor: '#082638', textColor: '#e0f2fe', accent: '#22d3ee', buttonColor: '#22d3ee', timerColor: '#e0f2fe' },
  { id: 'dark-forest-night', name: 'Forest Night', category: 'Dark', isDark: true, bgTint: '#051b14', cardColor: '#092b20', textColor: '#ecfdf5', accent: '#10b981', buttonColor: '#10b981', timerColor: '#ecfdf5' },
  { id: 'dark-wine', name: 'Wine', category: 'Dark', isDark: true, bgTint: '#1f0b14', cardColor: '#31101f', textColor: '#fff1f2', accent: '#fb7185', buttonColor: '#fb7185', timerColor: '#fff1f2' },
  { id: 'dark-espresso', name: 'Espresso', category: 'Dark', isDark: true, bgTint: '#1c1411', cardColor: '#2b1e19', textColor: '#fef3c7', accent: '#f59e0b', buttonColor: '#f59e0b', timerColor: '#fef3c7' },

  // Aesthetic (8)
  { id: 'aes-sakura', name: 'Sakura', category: 'Aesthetic', isDark: false, bgTint: '#fff0f5', cardColor: '#fff8fb', textColor: '#500724', accent: '#e11d48', buttonColor: '#e11d48', timerColor: '#831843' },
  { id: 'aes-lofi-purple', name: 'Lo-fi Purple', category: 'Aesthetic', isDark: true, bgTint: '#1a102d', cardColor: '#261742', textColor: '#f3e8ff', accent: '#c084fc', buttonColor: '#c084fc', timerColor: '#f5d0fe' },
  { id: 'aes-sunset-glow', name: 'Sunset Glow', category: 'Aesthetic', isDark: true, bgTint: '#25121d', cardColor: '#371b28', textColor: '#fff7ed', accent: '#fb923c', buttonColor: '#f97316', timerColor: '#fed7aa' },
  { id: 'aes-vaporwave', name: 'Vaporwave', category: 'Aesthetic', isDark: true, bgTint: '#120726', cardColor: '#1d0d3d', textColor: '#f0fdfa', accent: '#2dd4bf', buttonColor: '#f472b6', timerColor: '#5eead4' },
  { id: 'aes-matcha', name: 'Matcha', category: 'Aesthetic', isDark: false, bgTint: '#eef5e9', cardColor: '#f8fbf5', textColor: '#1f3318', accent: '#4d7c0f', buttonColor: '#65a30d', timerColor: '#365314' },
  { id: 'aes-aurora', name: 'Aurora', category: 'Aesthetic', isDark: true, bgTint: '#071521', cardColor: '#0d2233', textColor: '#ecfeff', accent: '#34d399', buttonColor: '#38bdf8', timerColor: '#6ee7b7' },
  { id: 'aes-coffee-shop', name: 'Coffee Shop', category: 'Aesthetic', isDark: true, bgTint: '#211812', cardColor: '#33251d', textColor: '#f5ebe0', accent: '#d97706', buttonColor: '#b45309', timerColor: '#fde68a' },
  { id: 'aes-cotton-candy', name: 'Cotton Candy', category: 'Aesthetic', isDark: false, bgTint: '#f0f7ff', cardColor: '#ffffff', textColor: '#3b0764', accent: '#ec4899', buttonColor: '#38bdf8', timerColor: '#7e22ce' },

  // Contrast / Accessible (4)
  { id: 'acc-hc-dark', name: 'High Contrast Dark', category: 'Accessible', isDark: true, bgTint: '#000000', cardColor: '#09090b', textColor: '#ffffff', accent: '#fde047', buttonColor: '#fde047', timerColor: '#fde047' },
  { id: 'acc-hc-light', name: 'High Contrast Light', category: 'Accessible', isDark: false, bgTint: '#ffffff', cardColor: '#ffffff', textColor: '#000000', accent: '#1d4ed8', buttonColor: '#1d4ed8', timerColor: '#000000' },
  { id: 'acc-colorblind', name: 'Color-Blind Safe', category: 'Accessible', isDark: true, bgTint: '#0f172a', cardColor: '#1e293b', textColor: '#f8fafc', accent: '#e69f00', buttonColor: '#56b4e9', timerColor: '#f0e442' },
  { id: 'acc-dyslexia', name: 'Warm Low-Glare', category: 'Accessible', isDark: false, bgTint: '#f5eedc', cardColor: '#faf6eb', textColor: '#1c1917', accent: '#0369a1', buttonColor: '#0369a1', timerColor: '#1c1917' },
];

export interface FontDef {
  id: FontId;
  label: string;
  family: string;
}

export const FONT_OPTIONS: FontDef[] = [
  { id: 'sans', label: 'Clean Sans (Plus Jakarta)', family: '"Plus Jakarta Sans", system-ui, sans-serif' },
  { id: 'rounded', label: 'Rounded (Quicksand)', family: '"Quicksand", system-ui, sans-serif' },
  { id: 'mono', label: 'Digital Mono (JetBrains)', family: '"JetBrains Mono", ui-monospace, monospace' },
  { id: 'serif', label: 'Elegant Serif (Fraunces)', family: '"Fraunces", Georgia, serif' },
  { id: 'handwritten', label: 'Handwritten (Caveat)', family: '"Caveat", cursive' },
  { id: 'display', label: 'Bold Display (Bricolage)', family: '"Bricolage Grotesque", system-ui, sans-serif' },
  { id: 'pixel', label: 'Retro Pixel (Press Start)', family: '"Press Start 2P", monospace' },
  { id: 'thin', label: 'Thin Modern (Outfit)', family: '"Outfit", system-ui, sans-serif' },
];

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (full.length !== 6) return [15, 23, 42];
  return [
    parseInt(full.slice(0, 2), 16) || 0,
    parseInt(full.slice(2, 4), 16) || 0,
    parseInt(full.slice(4, 6), 16) || 0,
  ];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

// Exact WCAG 2.1 contrast ratio (1.0 - 21.0)
export function getContrastRatio(hex1: string, hex2: string): number {
  const l1 = relativeLuminance(parseHexRgb(hex1));
  const l2 = relativeLuminance(parseHexRgb(hex2));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
}

export function getContrastForeground(hex: string): string {
  return getContrastRatio(hex, '#0f172a') >= getContrastRatio(hex, '#ffffff') ? '#0f172a' : '#ffffff';
}

export function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHexRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

export function resolveEffectivePreset(
  presetId: ThemePresetId,
  schedule: ThemeScheduleSettings
): ThemePresetId {
  if (schedule.mode === 'system' && typeof window !== 'undefined' && window.matchMedia) {
    const sysDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    return sysDark ? schedule.nightPreset : schedule.dayPreset;
  }
  if (schedule.mode === 'time') {
    const [dh, dm] = schedule.dayStart.split(':').map(Number);
    const [nh, nm] = schedule.nightStart.split(':').map(Number);
    const now = new Date();
    const mins = now.getHours() * 60 + now.getMinutes();
    const dMins = (dh || 7) * 60 + (dm || 0);
    const nMins = (nh || 19) * 60 + (nm || 0);
    const isDay = dMins <= nMins ? mins >= dMins && mins < nMins : mins >= dMins || mins < nMins;
    return isDay ? schedule.dayPreset : schedule.nightPreset;
  }
  return presetId;
}

export function resolveIsDark(
  colorMode: ColorMode,
  effectivePreset: ThemePresetId,
  customTheme: CustomThemeColors
): boolean {
  if (effectivePreset === 'custom') return customTheme.isDark;
  const preset = THEME_PRESETS.find((p) => p.id === effectivePreset);
  if (preset) return preset.isDark;
  if (colorMode === 'dark') return true;
  if (colorMode === 'light') return false;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return true;
}

export function applyThemeToDom(params: {
  themePreset: ThemePresetId;
  colorMode: ColorMode;
  accentColor: string;
  customTheme: CustomThemeColors;
  themeSchedule: ThemeScheduleSettings;
  uiFont: FontId;
  timerFont: FontId;
  uiFontSize: number;
  reducedMotion: boolean;
  cardTransparency?: number;
}) {
  const effectivePreset = resolveEffectivePreset(params.themePreset, params.themeSchedule);
  const preset = THEME_PRESETS.find((t) => t.id === effectivePreset);
  const isDark = resolveIsDark(params.colorMode, effectivePreset, params.customTheme);

  const root = document.documentElement;
  root.classList.toggle('dark', isDark);
  root.classList.toggle('reduce-motion', params.reducedMotion);

  const colors: CustomThemeColors =
    effectivePreset === 'custom'
      ? params.customTheme
      : preset
        ? {
            backgroundTint: preset.bgTint,
            cardColor: preset.cardColor,
            textColor: preset.textColor,
            accentColor: params.accentColor || preset.accent,
            buttonColor: preset.buttonColor,
            timerColor: preset.timerColor,
            isDark: preset.isDark,
          }
        : params.customTheme;

  const uiFontFamily = FONT_OPTIONS.find((f) => f.id === params.uiFont)?.family || FONT_OPTIONS[0].family;
  const timerFontFamily = FONT_OPTIONS.find((f) => f.id === params.timerFont)?.family || FONT_OPTIONS[2].family;
  const cardAlpha = (params.cardTransparency ?? 82) / 100;

  root.style.setProperty('--fn-bg-tint', colors.backgroundTint);
  root.style.setProperty('--fn-card-bg', hexToRgba(colors.cardColor, cardAlpha));
  root.style.setProperty('--fn-card-solid', colors.cardColor);
  root.style.setProperty('--fn-card-text', colors.textColor);
  root.style.setProperty('--fn-accent', colors.accentColor);
  root.style.setProperty('--fn-accent-fg', getContrastForeground(colors.accentColor));
  root.style.setProperty('--fn-btn-bg', colors.buttonColor || colors.accentColor);
  root.style.setProperty('--fn-btn-fg', getContrastForeground(colors.buttonColor || colors.accentColor));
  root.style.setProperty('--fn-timer-color', colors.timerColor || colors.textColor);
  root.style.setProperty('--fn-ui-font', uiFontFamily);
  root.style.setProperty('--fn-timer-font', timerFontFamily);
  root.style.fontSize = `${params.uiFontSize}px`;
}

// Compact theme share code (FNTH1:<base64>)
export function encodeThemeShareCode(theme: CustomThemeColors): string {
  const json = JSON.stringify(theme);
  const encoded = btoa(unescape(encodeURIComponent(json)));
  return `FNTH1:${encoded}`;
}

export function decodeThemeShareCode(raw: string): CustomThemeColors | null {
  try {
    const clean = raw.trim();
    const payload = clean.startsWith('FNTH1:') ? clean.slice(6) : clean;
    const json = decodeURIComponent(escape(atob(payload)));
    const parsed = JSON.parse(json) as Partial<CustomThemeColors>;
    const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-fA-F]{3,6}$/.test(v);
    if (!isHex(parsed.cardColor) || !isHex(parsed.textColor) || !isHex(parsed.accentColor)) {
      return null;
    }
    return {
      backgroundTint: isHex(parsed.backgroundTint) ? parsed.backgroundTint : '#0f172a',
      cardColor: parsed.cardColor,
      textColor: parsed.textColor,
      accentColor: parsed.accentColor,
      buttonColor: isHex(parsed.buttonColor) ? parsed.buttonColor : parsed.accentColor,
      timerColor: isHex(parsed.timerColor) ? parsed.timerColor : parsed.textColor,
      isDark: Boolean(parsed.isDark),
    };
  } catch {
    return null;
  }
}

// Auto-pick vibrant accent color from an uploaded background image blob
export async function extractAccentFromBlob(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas');
      canvas.width = 24;
      canvas.height = 24;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.drawImage(img, 0, 0, 24, 24);
      const data = ctx.getImageData(0, 0, 24, 24).data;
      let bestScore = -1;
      let bestHex = '#f59e0b';
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const sat = max === 0 ? 0 : (max - min) / max;
        const bright = max / 255;
        // Prefer saturated, mid-bright tones
        const score = sat * 2 + (bright > 0.35 && bright < 0.9 ? 1 : 0);
        if (score > bestScore) {
          bestScore = score;
          bestHex = `#${[r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
        }
      }
      resolve(bestHex);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}
