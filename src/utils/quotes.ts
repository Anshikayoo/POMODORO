import { Language } from '../types';
import { TranslationKey } from '../i18n/types';

export const MOTIVATIONAL_QUOTES: Partial<Record<Language, { text: string; author: string }[]>> = {
  en: [
    { text: 'Deep work is the superpower of the distracted age.', author: 'Cal Newport' },
    { text: 'Small daily improvements over time lead to stunning results.', author: 'Robin Sharma' },
    { text: 'You do not rise to the level of your goals; you fall to the level of your systems.', author: 'James Clear' },
    { text: 'Starve your distractions and feed your focus.', author: 'Anonymous' },
    { text: 'One focused hour beats four scattered hours.', author: 'FocusNest' },
    { text: 'Discipline is choosing between what you want now and what you want most.', author: 'Abraham Lincoln' },
    { text: 'Start where you are. Use what you have. Do what you can.', author: 'Arthur Ashe' },
    { text: 'Consistency compounds quietly before it ever shows loudly.', author: 'FocusNest' },
  ],
  hi: [
    { text: 'हर दिन के छोटे-छोटे प्रयास समय के साथ बड़े परिणाम देते हैं।', author: 'रॉबिन शर्मा' },
    { text: 'एकाग्रता ही सफलता की सबसे बड़ी कुंजी है।', author: 'FocusNest' },
    { text: 'भटकाव को कम करें और अपने लक्ष्य को ऊर्जा दें।', author: 'अज्ञात' },
    { text: 'एक घंटे की गहरी पढ़ाई, चार घंटे की बिखरी पढ़ाई से बेहतर है।', author: 'FocusNest' },
    { text: 'जहाँ हैं वहीं से शुरू करें, जो है उसी का उपयोग करें।', author: 'आर्थर ऐश' },
  ],
  es: [
    { text: 'El trabajo profundo es el superpoder de la era distraída.', author: 'Cal Newport' },
    { text: 'Una hora concentrada supera a cuatro horas dispersas.', author: 'FocusNest' },
  ],
  fr: [
    { text: 'Une heure concentrée vaut mieux que quatre heures dispersées.', author: 'FocusNest' },
  ],
  ar: [
    { text: 'ساعة واحدة من التركيز العميق أفضل من أربع ساعات مشتتة.', author: 'FocusNest' },
  ],
  ja: [
    { text: '集中した1時間は、散漫な4時間に勝る。', author: 'FocusNest' },
  ],
};

export function getQuotesForLang(lang: Language): { text: string; author: string }[] {
  return MOTIVATIONAL_QUOTES[lang] || MOTIVATIONAL_QUOTES.en!;
}

export interface BreakSuggestion {
  id: string;
  type: 'stretch' | 'water' | 'eyes' | 'breath';
  titleKey: TranslationKey;
  descKey: TranslationKey;
}

export const BREAK_SUGGESTIONS: BreakSuggestion[] = [
  {
    id: 'eyes-20',
    type: 'eyes',
    titleKey: 'breakEyesTitle',
    descKey: 'breakEyesDesc',
  },
  {
    id: 'hydrate',
    type: 'water',
    titleKey: 'breakWaterTitle',
    descKey: 'breakWaterDesc',
  },
  {
    id: 'stretch',
    type: 'stretch',
    titleKey: 'breakStretchTitle',
    descKey: 'breakStretchDesc',
  },
  {
    id: 'breath',
    type: 'breath',
    titleKey: 'breakBreathTitle',
    descKey: 'breakBreathDesc',
  },
];
