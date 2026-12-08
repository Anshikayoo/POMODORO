import { Language } from '../types';
import { TranslationDictionary, TranslationKey } from './types';
import { en } from './locales/en';
import { hi } from './locales/hi';
import { mr } from './locales/mr';
import { gu } from './locales/gu';
import { bn } from './locales/bn';
import { ta } from './locales/ta';
import { te } from './locales/te';
import { kn } from './locales/kn';
import { ml } from './locales/ml';
import { pa } from './locales/pa';
import { ur } from './locales/ur';
import { es } from './locales/es';
import { fr } from './locales/fr';
import { de } from './locales/de';
import { pt } from './locales/pt';
import { ar } from './locales/ar';
import { ja } from './locales/ja';
import { ko } from './locales/ko';
import { zhCN } from './locales/zhCN';
import { ru } from './locales/ru';
import { id } from './locales/id';

/**
 * Modular i18n Registry (bundled offline).
 * To add a new language: copy `src/i18n/locales/en.ts`, translate keys,
 * add its code to `Language` in `src/types/index.ts`, and register it below.
 */
export interface LanguageMeta {
  code: Language;
  nativeName: string;
  englishName: string;
  dir: 'ltr' | 'rtl';
  scriptFont: string;
  bcp47: string;
}

export const LANGUAGE_LIST: LanguageMeta[] = [
  { code: 'en', nativeName: 'English', englishName: 'English', dir: 'ltr', scriptFont: '"Noto Sans", sans-serif', bcp47: 'en-US' },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', dir: 'ltr', scriptFont: '"Noto Sans Devanagari", "Noto Sans", sans-serif', bcp47: 'hi-IN' },
  { code: 'mr', nativeName: 'मराठी', englishName: 'Marathi', dir: 'ltr', scriptFont: '"Noto Sans Devanagari", "Noto Sans", sans-serif', bcp47: 'mr-IN' },
  { code: 'gu', nativeName: 'ગુજરાતી', englishName: 'Gujarati', dir: 'ltr', scriptFont: '"Noto Sans Gujarati", "Noto Sans", sans-serif', bcp47: 'gu-IN' },
  { code: 'bn', nativeName: 'বাংলা', englishName: 'Bengali', dir: 'ltr', scriptFont: '"Noto Sans Bengali", "Noto Sans", sans-serif', bcp47: 'bn-IN' },
  { code: 'ta', nativeName: 'தமிழ்', englishName: 'Tamil', dir: 'ltr', scriptFont: '"Noto Sans Tamil", "Noto Sans", sans-serif', bcp47: 'ta-IN' },
  { code: 'te', nativeName: 'తెలుగు', englishName: 'Telugu', dir: 'ltr', scriptFont: '"Noto Sans Telugu", "Noto Sans", sans-serif', bcp47: 'te-IN' },
  { code: 'kn', nativeName: 'ಕನ್ನಡ', englishName: 'Kannada', dir: 'ltr', scriptFont: '"Noto Sans Kannada", "Noto Sans", sans-serif', bcp47: 'kn-IN' },
  { code: 'ml', nativeName: 'മലയാളം', englishName: 'Malayalam', dir: 'ltr', scriptFont: '"Noto Sans Malayalam", "Noto Sans", sans-serif', bcp47: 'ml-IN' },
  { code: 'pa', nativeName: 'ਪੰਜਾਬੀ', englishName: 'Punjabi', dir: 'ltr', scriptFont: '"Noto Sans Gurmukhi", "Noto Sans", sans-serif', bcp47: 'pa-IN' },
  { code: 'ur', nativeName: 'اردو', englishName: 'Urdu', dir: 'rtl', scriptFont: '"Noto Sans Arabic", "Noto Sans", sans-serif', bcp47: 'ur-PK' },
  { code: 'es', nativeName: 'Español', englishName: 'Spanish', dir: 'ltr', scriptFont: '"Noto Sans", sans-serif', bcp47: 'es-ES' },
  { code: 'fr', nativeName: 'Français', englishName: 'French', dir: 'ltr', scriptFont: '"Noto Sans", sans-serif', bcp47: 'fr-FR' },
  { code: 'de', nativeName: 'Deutsch', englishName: 'German', dir: 'ltr', scriptFont: '"Noto Sans", sans-serif', bcp47: 'de-DE' },
  { code: 'pt', nativeName: 'Português', englishName: 'Portuguese', dir: 'ltr', scriptFont: '"Noto Sans", sans-serif', bcp47: 'pt-BR' },
  { code: 'ar', nativeName: 'العربية', englishName: 'Arabic', dir: 'rtl', scriptFont: '"Noto Sans Arabic", "Noto Sans", sans-serif', bcp47: 'ar-SA' },
  { code: 'ja', nativeName: '日本語', englishName: 'Japanese', dir: 'ltr', scriptFont: '"Noto Sans JP", "Noto Sans", sans-serif', bcp47: 'ja-JP' },
  { code: 'ko', nativeName: '한국어', englishName: 'Korean', dir: 'ltr', scriptFont: '"Noto Sans KR", "Noto Sans", sans-serif', bcp47: 'ko-KR' },
  { code: 'zh-CN', nativeName: '简体中文', englishName: 'Chinese (Simplified)', dir: 'ltr', scriptFont: '"Noto Sans SC", "Noto Sans", sans-serif', bcp47: 'zh-CN' },
  { code: 'ru', nativeName: 'Русский', englishName: 'Russian', dir: 'ltr', scriptFont: '"Noto Sans", sans-serif', bcp47: 'ru-RU' },
  { code: 'id', nativeName: 'Bahasa Indonesia', englishName: 'Indonesian', dir: 'ltr', scriptFont: '"Noto Sans", sans-serif', bcp47: 'id-ID' },
];

const LOCALES: Record<Language, TranslationDictionary> = {
  en, hi, mr, gu, bn, ta, te, kn, ml, pa, ur, es, fr, de, pt, ar, ja, ko, 'zh-CN': zhCN, ru, id,
};

export function getLanguageMeta(lang: Language): LanguageMeta {
  return LANGUAGE_LIST.find((l) => l.code === lang) || LANGUAGE_LIST[0];
}

export function detectBrowserLanguage(): Language {
  if (typeof navigator === 'undefined') return 'en';
  const langs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language];
  for (const raw of langs) {
    const lower = raw.toLowerCase();
    if (lower.startsWith('zh')) return 'zh-CN';
    const base = lower.split('-')[0] as Language;
    if (LOCALES[base]) return base;
  }
  return 'en';
}

export function tr(lang: Language, key: TranslationKey, vars?: Record<string, string | number>): string {
  const dict = LOCALES[lang] || en;
  let text = dict[key] || en[key] || key;
  if (vars) {
    Object.entries(vars).forEach(([k, v]) => {
      text = text.replace(`{${k}}`, String(v));
    });
  }
  return text;
}

export function applyLanguageToDom(lang: Language) {
  const meta = getLanguageMeta(lang);
  document.documentElement.dir = meta.dir;
  document.documentElement.lang = meta.bcp47;
  document.documentElement.style.setProperty('--fn-script-font', meta.scriptFont);
}

// Intl API localization helpers for numbers, dates, times, and week start day
export function formatLocalNumber(lang: Language, num: number, opts?: Intl.NumberFormatOptions): string {
  const meta = getLanguageMeta(lang);
  try {
    return new Intl.NumberFormat(meta.bcp47, opts).format(num);
  } catch {
    return String(num);
  }
}

export function formatLocalDate(lang: Language, date: Date, opts?: Intl.DateTimeFormatOptions): string {
  const meta = getLanguageMeta(lang);
  try {
    return new Intl.DateTimeFormat(meta.bcp47, opts).format(date);
  } catch {
    return date.toLocaleDateString();
  }
}

export function formatLocalTime(lang: Language, date: Date, hour24: boolean): string {
  const meta = getLanguageMeta(lang);
  try {
    return new Intl.DateTimeFormat(meta.bcp47, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: !hour24,
    }).format(date);
  } catch {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: !hour24 });
  }
}

export function getFirstDayOfWeek(lang: Language): number {
  const meta = getLanguageMeta(lang);
  try {
    const loc = new Intl.Locale(meta.bcp47) as unknown as { weekInfo?: { firstDay: number }; getWeekInfo?: () => { firstDay: number } };
    const info = loc.getWeekInfo ? loc.getWeekInfo() : loc.weekInfo;
    if (info && typeof info.firstDay === 'number') {
      // Intl weekInfo: 1 = Monday ... 7 = Sunday; convert to JS getDay() (0 = Sunday, 1 = Monday, 6 = Saturday)
      return info.firstDay === 7 ? 0 : info.firstDay;
    }
  } catch {}
  if (lang === 'ar') return 6; // Saturday
  if (lang === 'en' || lang === 'ja' || lang === 'ko') return 0; // Sunday
  return 1; // Monday default
}
