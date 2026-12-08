import React, { useState } from 'react';
import { BellOff, LogOut, MessageSquare, ShieldAlert } from 'lucide-react';
import { Language } from '../types';
import { tr } from '../utils/i18n';

interface DndBannerProps {
  lang: Language;
  unreadChatCount: number;
  inRoom: boolean;
  onPanicExit: () => void;
}

export const DndBanner: React.FC<DndBannerProps> = ({
  lang,
  unreadChatCount,
  inRoom,
  onPanicExit,
}) => {
  return (
    <div className="w-full max-w-2xl mx-auto mb-4 px-4 py-3 rounded-2xl bg-slate-950/85 text-slate-100 border border-amber-500/35 backdrop-blur-md shadow-lg space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-medium text-amber-300">
          <BellOff className="w-4 h-4 shrink-0" />
          <span>{tr(lang, 'dndOn')}</span>
          {inRoom && unreadChatCount > 0 && (
            <span className="ml-2 inline-flex items-center gap-1 text-slate-200 tabular-nums">
              <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
              {unreadChatCount} queued
            </span>
          )}
        </div>

        {/* Always-visible Panic Exit button */}
        <button
          type="button"
          onClick={onPanicExit}
          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{tr(lang, 'panicExit')}</span>
        </button>
      </div>

      <p className="text-[11px] text-slate-300">{tr(lang, 'dndTip')}</p>
    </div>
  );
};

interface StrictConfirmModalProps {
  lang: Language;
  requireTypedPhrase: boolean;
  actionLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const StrictConfirmModal: React.FC<StrictConfirmModalProps> = ({
  lang,
  requireTypedPhrase,
  actionLabel,
  onConfirm,
  onCancel,
}) => {
  const [typed, setTyped] = useState('');
  const canProceed = !requireTypedPhrase || typed.trim().toUpperCase() === 'EXIT FOCUS';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl text-slate-900 dark:text-slate-100 space-y-4">
        <div className="flex items-center gap-2.5 text-amber-500 font-semibold">
          <ShieldAlert className="w-5 h-5" />
          <h3>{tr(lang, 'strictPromptTitle')}</h3>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {requireTypedPhrase
            ? tr(lang, 'strictPromptDesc')
            : `Are you sure you want to ${actionLabel} this active focus session?`}
        </p>

        {requireTypedPhrase && (
          <input
            type="text"
            autoFocus
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="EXIT FOCUS"
            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm font-mono"
          />
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[40px] px-4 py-2 rounded-xl text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {tr(lang, 'cancel')}
          </button>
          <button
            type="button"
            disabled={!canProceed}
            onClick={onConfirm}
            className="min-h-[40px] px-4 py-2 rounded-xl text-sm font-semibold bg-rose-600 text-white hover:bg-rose-500 disabled:opacity-40"
          >
            {tr(lang, 'confirm')}
          </button>
        </div>
      </div>
    </div>
  );
};
