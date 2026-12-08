import React from 'react';
import { Play, Pause, SkipForward, Music, BellOff, Users, Maximize2 } from 'lucide-react';
import { Language, TimerMode } from '../types';
import { tr } from '../utils/i18n';
import { formatClockMs } from './TimerDisplay';

interface MiniTimerWindowProps {
  lang: Language;
  mode: TimerMode;
  displayMs: number;
  progress: number;
  isRunning: boolean;
  isDndActive: boolean;
  isRoomMode: boolean;
  musicPlaying: boolean;
  musicTitle: string;
  onStartPause: () => void;
  onSkip: () => void;
  onToggleMusic: () => void;
  onReturnMain: () => void;
}

export const MiniTimerWindow: React.FC<MiniTimerWindowProps> = ({
  lang,
  mode,
  displayMs,
  progress,
  isRunning,
  isDndActive,
  isRoomMode,
  musicPlaying,
  musicTitle,
  onStartPause,
  onSkip,
  onToggleMusic,
  onReturnMain,
}) => {
  return (
    <div
      className="w-full h-full flex flex-col justify-between p-4 select-none"
      style={{
        backgroundColor: 'var(--fn-bg-tint, #0f172a)',
        color: 'var(--fn-card-text, #f8fafc)',
      }}
    >
      {/* Header row with DND / Room status */}
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 font-semibold truncate">
          <span style={{ color: 'var(--fn-accent, #38bdf8)' }}>{tr(lang, mode)}</span>
          {isDndActive && (
            <span title={tr(lang, 'dndOn')} aria-label={tr(lang, 'dndOn')} className="inline-flex">
              <BellOff className="w-3.5 h-3.5 text-amber-400" />
            </span>
          )}
          {isRoomMode && (
            <span title={tr(lang, 'syncedRoom')} aria-label={tr(lang, 'syncedRoom')} className="inline-flex">
              <Users className="w-3.5 h-3.5 text-sky-400" />
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onReturnMain}
          title={tr(lang, 'winNormal')}
          className="p-1 rounded hover:bg-white/10"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Countdown */}
      <div className="text-center my-1">
        <div
          className="font-timer font-bold text-5xl tabular-nums tracking-tight"
          style={{ color: 'var(--fn-timer-color, #f8fafc)' }}
        >
          {formatClockMs(displayMs, true)}
        </div>
        <div className="mt-2 h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${Math.round(progress * 100)}%`, backgroundColor: 'var(--fn-accent, #38bdf8)' }}
          />
        </div>
      </div>

      {/* Quick Actions */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleMusic}
          className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 max-w-[130px]"
        >
          <Music className="w-3.5 h-3.5 shrink-0" style={{ color: musicPlaying ? 'var(--fn-accent)' : undefined }} />
          <span className="truncate">{musicPlaying ? musicTitle : tr(lang, 'start')}</span>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onStartPause}
            className="px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1"
            style={{ backgroundColor: 'var(--fn-btn-bg, #38bdf8)', color: 'var(--fn-btn-fg, #0f172a)' }}
          >
            {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isRunning ? tr(lang, 'pause') : tr(lang, 'start')}</span>
          </button>
          <button
            type="button"
            onClick={onSkip}
            aria-label={tr(lang, 'skip')}
            className="p-1.5 rounded-full bg-white/10 hover:bg-white/15"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
