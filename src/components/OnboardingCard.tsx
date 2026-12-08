import React, { useState } from 'react';
import { Sparkles, X, RefreshCw, Keyboard } from 'lucide-react';
import { Language } from '../types';
import { LANGUAGE_LIST, formatLocalNumber, tr } from '../utils/i18n';

export const OnboardingTipCard: React.FC<{
  lang: Language;
  onSelectLanguage: (lang: Language) => void;
  onDismiss: () => void;
  onOpenThemes: () => void;
}> = ({ lang, onSelectLanguage, onDismiss, onOpenThemes }) => (
  <div className="w-full max-w-2xl mx-auto mt-4 p-4 rounded-2xl backdrop-blur-xl bg-white/85 dark:bg-slate-900/80 border border-slate-900/10 dark:border-white/15 shadow-lg text-slate-900 dark:text-slate-100 flex items-start justify-between gap-3">
    <div className="space-y-2.5 text-xs sm:text-sm flex-1 min-w-0">
      <div className="font-semibold flex items-center gap-1.5">
        <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
        <span>{tr(lang, 'welcomeTitle')}</span>
      </div>
      <p className="text-slate-600 dark:text-slate-300">{tr(lang, 'welcomeDesc')}</p>

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <label className="flex items-center gap-2 text-xs">
          <span className="font-semibold">{tr(lang, 'chooseLanguage')}:</span>
          <select
            value={lang}
            onChange={(e) => onSelectLanguage(e.target.value as Language)}
            className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs"
          >
            {LANGUAGE_LIST.map((item) => (
              <option key={item.code} value={item.code}>
                {item.nativeName} ({item.englishName})
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={onOpenThemes}
          className="text-xs font-semibold underline underline-offset-4 hover:opacity-80"
          style={{ color: 'var(--fn-accent)' }}
        >
          {tr(lang, 'exploreThemes')}
        </button>

        <button
          type="button"
          onClick={onDismiss}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold"
          style={{ backgroundColor: 'var(--fn-btn-bg)', color: 'var(--fn-btn-fg)' }}
        >
          {tr(lang, 'getStarted')}
        </button>
      </div>
    </div>

    <button
      type="button"
      onClick={onDismiss}
      aria-label={tr(lang, 'close')}
      className="p-1.5 rounded-lg hover:bg-slate-900/10 dark:hover:bg-white/10 shrink-0"
    >
      <X className="w-4 h-4" />
    </button>
  </div>
);

export const UpdatePromptToast: React.FC<{
  lang: Language;
  onRefresh: () => void;
  onDismiss: () => void;
}> = ({ lang, onRefresh, onDismiss }) => (
  <div className="fixed bottom-20 sm:bottom-5 end-4 z-50 flex items-center gap-3 px-4 py-3 rounded-xl bg-slate-900 text-white border border-white/15 shadow-2xl text-xs">
    <RefreshCw className="w-4 h-4 text-amber-400 shrink-0" />
    <span>{tr(lang, 'updateReady')}</span>
    <button
      type="button"
      onClick={onRefresh}
      className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-semibold hover:bg-amber-400"
    >
      {tr(lang, 'refreshUpdate')}
    </button>
    <button type="button" onClick={onDismiss} aria-label={tr(lang, 'close')}>
      <X className="w-4 h-4 text-slate-400" />
    </button>
  </div>
);

export const SessionNoteModal: React.FC<{
  lang: Language;
  durationMinutes: number;
  onSave: (note: string) => void;
  onSkip: () => void;
}> = ({ lang, durationMinutes, onSave, onSkip }) => {
  const [note, setNote] = useState('');
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl text-slate-900 dark:text-slate-100 space-y-4">
        <div>
          <h3 className="text-lg font-bold">{tr(lang, 'sessionCompleteTitle')}</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr(lang, 'sessionRecorded', { minutes: formatLocalNumber(lang, durationMinutes) })}
          </p>
        </div>
        <textarea
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={tr(lang, 'sessionNotePlaceholder')}
          className="w-full px-3 py-2 text-sm rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onSkip}
            className="px-4 py-2 rounded-xl text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {tr(lang, 'close')}
          </button>
          <button
            type="button"
            onClick={() => onSave(note.trim())}
            className="px-4 py-2 rounded-xl text-sm font-semibold"
            style={{ backgroundColor: 'var(--fn-accent)', color: 'var(--fn-accent-fg)' }}
          >
            {tr(lang, 'saveNote')}
          </button>
        </div>
      </div>
    </div>
  );
};

export const ShortcutsModal: React.FC<{ lang: Language; onClose: () => void }> = ({ lang, onClose }) => {
  const keys = [
    ['Space', `${tr(lang, 'start')} / ${tr(lang, 'pause')}`],
    ['R', tr(lang, 'reset')],
    ['S', tr(lang, 'skip')],
    ['F', tr(lang, 'fullscreen')],
    ['M', 'Mute / Unmute music'],
    ['T', 'Themes & Appearance'],
    ['?', tr(lang, 'shortcuts')],
  ];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl text-slate-900 dark:text-slate-100 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold flex items-center gap-2">
            <Keyboard className="w-4 h-4" />
            <span>{tr(lang, 'shortcuts')}</span>
          </h3>
          <button type="button" onClick={onClose} aria-label={tr(lang, 'close')}>
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {keys.map(([k, desc]) => (
            <div key={k} className="py-2 flex items-center justify-between text-sm">
              <span className="text-slate-600 dark:text-slate-300">{desc}</span>
              <kbd className="px-2 py-0.5 text-xs font-mono rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700">
                {k}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
