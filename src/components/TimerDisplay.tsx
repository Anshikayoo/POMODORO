import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  SkipForward,
  Maximize2,
  Minimize2,
  EyeOff,
  Eye,
  AlertCircle,
  CheckCircle2,
  BellOff,
  Wind,
  PictureInPicture2,
  Monitor,
  Smartphone,
  LayoutGrid,
  Move,
  Users,
} from 'lucide-react';
import {
  AppSettings,
  SubjectTag,
  TimerBoxLayout,
  TimerMode,
  TodoTask,
  WindowMode,
} from '../types';
import { formatLocalNumber, formatLocalTime, tr } from '../utils/i18n';
import { BREAK_SUGGESTIONS, getQuotesForLang } from '../utils/quotes';
import { hexToRgba } from '../utils/themes';

interface TimerDisplayProps {
  settings: AppSettings;
  windowMode: WindowMode;
  effectiveWindowMode: WindowMode;
  boxLayout: TimerBoxLayout;
  fullscreenIdle: boolean;
  onChangeWindowMode: (m: WindowMode) => void;
  onUpdateBoxLayout: (patch: Partial<TimerBoxLayout>) => void;
  onResetBoxLayout: () => void;
  mode: TimerMode;
  sessionCount: number;
  isRunning: boolean;
  displayMs: number;
  progress: number;
  isRoomMode: boolean;
  canControlTimer: boolean;
  currentTask: TodoTask | null;
  subjects: SubjectTag[];
  selectedSubjectId: string | null;
  onSelectSubject: (id: string | null) => void;
  totalFocusedMinutes: number;
  isDndActive: boolean;
  minimalMode: boolean;
  onToggleMinimal: () => void;
  onToggleDnd: () => void;
  onStartPause: () => void;
  onReset: () => void;
  onSkip: () => void;
  onSwitchMode: (mode: TimerMode) => void;
  onFinishFlowtime: () => void;
  onLogDistraction: () => void;
  distractionFeedback: string | null;
}

export function formatClockMs(ms: number, showSeconds: boolean): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (!showSeconds) {
    const totalMins = Math.ceil(ms / 60000);
    return `${totalMins}m`;
  }
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const TimerDisplay: React.FC<TimerDisplayProps> = ({
  settings,
  windowMode,
  effectiveWindowMode,
  boxLayout,
  fullscreenIdle,
  onChangeWindowMode,
  onUpdateBoxLayout,
  onResetBoxLayout,
  mode,
  sessionCount,
  isRunning,
  displayMs,
  progress,
  isRoomMode,
  canControlTimer,
  currentTask,
  subjects,
  selectedSubjectId,
  onSelectSubject,
  totalFocusedMinutes,
  isDndActive,
  minimalMode,
  onToggleMinimal,
  onToggleDnd,
  onStartPause,
  onReset,
  onSkip,
  onSwitchMode,
  onFinishFlowtime,
  onLogDistraction,
  distractionFeedback,
}) => {
  const [clockText, setClockText] = useState('');
  const [quoteIdx] = useState(() => Math.floor(Math.random() * 100));
  const [breakTipIdx, setBreakTipIdx] = useState(() => Math.floor(Math.random() * BREAK_SUGGESTIONS.length));
  const [dragging, setDragging] = useState(false);
  const dragOriginRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const lang = settings.language;

  useEffect(() => {
    const updateClock = () => {
      setClockText(formatLocalTime(lang, new Date(), settings.clock24h));
    };
    updateClock();
    const id = window.setInterval(updateClock, 15000);
    return () => clearInterval(id);
  }, [lang, settings.clock24h]);

  useEffect(() => {
    if (mode === 'shortBreak' || mode === 'longBreak') {
      setBreakTipIdx((i) => (i + 1) % BREAK_SUGGESTIONS.length);
    }
  }, [mode]);

  // Drag-to-position handler with corner & center magnetic snap
  useEffect(() => {
    if (!dragging) return;
    const onMove = (e: PointerEvent) => {
      if (!dragOriginRef.current) return;
      const dxPct = ((e.clientX - dragOriginRef.current.startX) / window.innerWidth) * 100;
      const dyPct = ((e.clientY - dragOriginRef.current.startY) / window.innerHeight) * 100;
      let nx = Math.max(12, Math.min(88, dragOriginRef.current.origX + dxPct));
      let ny = Math.max(15, Math.min(85, dragOriginRef.current.origY + dyPct));

      // Magnetic snap to 18%, 50%, 82%
      const snapPoints = [18, 50, 82];
      for (const s of snapPoints) {
        if (Math.abs(nx - s) < 4) nx = s;
        if (Math.abs(ny - s) < 4) ny = s;
      }

      onUpdateBoxLayout({
        xPercent: Math.round(nx),
        yPercent: Math.round(ny),
        isCustomPositioned: true,
      });
    };
    const onUp = () => {
      setDragging(false);
      dragOriginRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [dragging, onUpdateBoxLayout]);

  const startDrag = (e: React.PointerEvent) => {
    e.preventDefault();
    dragOriginRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: boxLayout.xPercent,
      origY: boxLayout.yPercent,
    };
    setDragging(true);
  };

  const isBreak = mode === 'shortBreak' || mode === 'longBreak';
  const isCompact = effectiveWindowMode === 'compact';
  const isWidget = effectiveWindowMode === 'widget';
  const hideChrome = minimalMode || (windowMode === 'fullscreen' && fullscreenIdle);

  const breakTip = BREAK_SUGGESTIONS[breakTipIdx];
  const quotes = getQuotesForLang(lang);
  const quote = quotes[quoteIdx % quotes.length];

  const timerSizeClasses: Record<number, string> = {
    1: 'text-5xl sm:text-6xl',
    2: 'text-6xl sm:text-7xl',
    3: 'text-7xl sm:text-8xl',
    4: 'text-7xl sm:text-9xl',
    5: 'text-8xl sm:text-[9.5rem]',
  };

  const btnShapeClass =
    settings.buttonStyle === 'square'
      ? 'rounded-md'
      : settings.buttonStyle === 'minimal'
        ? 'rounded-lg bg-transparent border border-current/25'
        : 'rounded-full';

  const shapeClass =
    boxLayout.shape === 'none'
      ? 'rounded-none'
      : boxLayout.shape === 'square'
        ? 'rounded-lg'
        : boxLayout.shape === 'pill'
          ? 'rounded-[3rem]'
          : boxLayout.shape === 'circle'
            ? 'rounded-full aspect-square flex flex-col items-center justify-center'
            : 'rounded-3xl';

  const shadowClass =
    boxLayout.shadow === 'none'
      ? 'shadow-none'
      : boxLayout.shadow === 'deep'
        ? 'shadow-2xl'
        : 'shadow-xl';

  const borderStyleObj: React.CSSProperties =
    boxLayout.shape === 'none' || boxLayout.borderStyle === 'none'
      ? { borderWidth: 0 }
      : boxLayout.borderStyle === 'dashed'
        ? { borderWidth: 2, borderStyle: 'dashed', borderColor: hexToRgba(settings.accentColor, 0.5) }
        : boxLayout.borderStyle === 'glow'
          ? {
              borderWidth: 1,
              borderStyle: 'solid',
              borderColor: hexToRgba(settings.accentColor, 0.65),
              boxShadow: `0 0 32px ${hexToRgba(settings.accentColor, 0.28)}`,
            }
          : { borderWidth: 1, borderStyle: 'solid', borderColor: 'rgba(148,163,184,0.22)' };

  const cardSurfaceStyle: React.CSSProperties = {
    backgroundColor:
      boxLayout.shape === 'none'
        ? 'transparent'
        : `color-mix(in srgb, var(--fn-card-solid, #0f172a) ${boxLayout.transparency}%, transparent)`,
    color: 'var(--fn-card-text)',
    backdropFilter: boxLayout.shape === 'none' || boxLayout.blur === 0 ? 'none' : `blur(${boxLayout.blur}px)`,
    transform: `scale(${boxLayout.scale})`,
    transformOrigin: 'center center',
    ...borderStyleObj,
    ...(boxLayout.isCustomPositioned && !isCompact && !isWidget
      ? {
          position: 'fixed',
          left: `${boxLayout.xPercent}%`,
          top: `${boxLayout.yPercent}%`,
          transform: `translate(-50%, -50%) scale(${boxLayout.scale})`,
          zIndex: 25,
          maxWidth: '40rem',
          width: 'calc(100% - 2rem)',
        }
      : {}),
  };

  const ringRadius = isCompact ? 76 : 112;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const dashOffset = ringCircumference * (1 - progress);
  const effectiveProgressStyle = boxLayout.progressStyle || settings.progressStyle;

  // DEDICATED PHONE DESK CLOCK WIDGET MODE
  if (isWidget) {
    return (
      <section
        aria-label="Desk Clock Widget"
        className="w-full min-h-[75vh] flex flex-col items-center justify-center p-6 text-center select-none transition-all"
        style={{ color: 'var(--fn-card-text)' }}
      >
        <div className="flex items-center gap-3 text-xs font-semibold opacity-80 mb-3">
          <span>{clockText}</span>
          {isDndActive && (
            <span className="inline-flex items-center gap-1 text-amber-400">
              <BellOff className="w-3.5 h-3.5" /> {tr(lang, 'dndOn')}
            </span>
          )}
          {isRoomMode && (
            <span className="inline-flex items-center gap-1 text-sky-400">
              <Users className="w-3.5 h-3.5" /> {tr(lang, 'syncedRoom')}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onStartPause}
          className="font-timer font-bold text-[20vw] sm:text-[9rem] leading-none tracking-tight tabular-nums"
          style={{ color: 'var(--fn-timer-color)' }}
        >
          {formatClockMs(displayMs, settings.showSeconds)}
        </button>

        <div className="mt-4 text-sm font-medium opacity-80">
          {tr(lang, mode)} {currentTask ? `· ${currentTask.title}` : ''}
        </div>

        {/* Dots progress */}
        <div className="mt-5 flex items-center gap-2">
          {Array.from({ length: 10 }, (_, idx) => {
            const filled = progress >= (idx + 1) / 10;
            return (
              <span
                key={idx}
                className="w-2.5 h-2.5 rounded-full transition-all"
                style={{
                  backgroundColor: filled ? 'var(--fn-accent)' : 'currentColor',
                  opacity: filled ? 1 : 0.2,
                }}
              />
            );
          })}
        </div>

        <div className="mt-8 flex items-center gap-3">
          <button
            type="button"
            onClick={onStartPause}
            className="px-6 py-2.5 rounded-full text-sm font-semibold flex items-center gap-2"
            style={{ backgroundColor: 'var(--fn-btn-bg)', color: 'var(--fn-btn-fg)' }}
          >
            {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isRunning ? tr(lang, 'pause') : tr(lang, 'start')}</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeWindowMode('normal')}
            className="px-4 py-2.5 rounded-full text-xs font-medium border border-current/25 hover:bg-white/10"
          >
            {tr(lang, 'winNormal')}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Focus Timer"
      style={cardSurfaceStyle}
      className={`mx-auto transition-all duration-300 ${
        isCompact ? 'max-w-sm p-4' : 'w-full max-w-2xl p-6 sm:p-8'
      } ${shapeClass} ${shadowClass}`}
    >
      {/* Top micro row: Clock + Total Focused + Drag Handle + Window Mode Switcher + DND / Minimal */}
      {!hideChrome && (
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-slate-500/20 text-xs">
          <div className="flex items-center gap-2 tabular-nums opacity-85">
            {settings.showAmbientClock && <span>{clockText}</span>}
            {settings.showAmbientClock && !isCompact && <span aria-hidden="true">·</span>}
            {!isCompact && (
              <span>
                {tr(lang, 'totalFocusedHours')}: {formatLocalNumber(lang, Math.round((totalFocusedMinutes / 60) * 10) / 10)}h
              </span>
            )}
            {isRoomMode && (
              <span className="inline-flex items-center gap-1 text-sky-400 font-semibold">
                <Users className="w-3.5 h-3.5" />
                <span>{tr(lang, 'syncedRoom')}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 flex-wrap">
            {!isCompact && (
              <button
                type="button"
                onPointerDown={startDrag}
                onDoubleClick={onResetBoxLayout}
                title="Drag to position timer (double-click to center)"
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-slate-500/15 cursor-grab active:cursor-grabbing"
              >
                <Move className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={onToggleDnd}
              className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                isDndActive ? 'bg-amber-500 text-slate-950' : 'hover:bg-slate-500/15'
              }`}
              title={tr(lang, 'dnd')}
            >
              <BellOff className="w-3.5 h-3.5" />
              <span>{isDndActive ? tr(lang, 'dndOn') : isCompact ? '' : tr(lang, 'dnd')}</span>
            </button>

            {/* Window Modes Switcher */}
            {!isDndActive && (
              <div className="flex items-center gap-0.5 px-1 py-0.5 rounded-lg bg-slate-500/10">
                {(
                  [
                    ['normal', LayoutGrid, tr(lang, 'winNormal')],
                    ['compact', Monitor, tr(lang, 'winCompact')],
                    ['pip', PictureInPicture2, tr(lang, 'winPip')],
                    ['widget', Smartphone, tr(lang, 'winWidget')],
                  ] as [WindowMode, typeof Monitor, string][]
                ).map(([wm, Icon, label]) => (
                  <button
                    key={wm}
                    type="button"
                    onClick={() => onChangeWindowMode(wm)}
                    title={label}
                    aria-label={label}
                    className={`p-1.5 rounded-md transition-colors ${
                      windowMode === wm ? 'bg-white/20 font-bold' : 'opacity-70 hover:opacity-100'
                    }`}
                    style={windowMode === wm ? { color: 'var(--fn-accent)' } : undefined}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={onToggleMinimal}
              aria-label={tr(lang, 'minimalMode')}
              title={tr(lang, 'minimalMode')}
              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-slate-500/15"
            >
              <EyeOff className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => onChangeWindowMode(windowMode === 'fullscreen' ? 'normal' : 'fullscreen')}
              aria-label={tr(lang, 'fullscreen')}
              title={`${tr(lang, 'fullscreen')} (F)`}
              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-slate-500/15"
            >
              {windowMode === 'fullscreen' ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      )}

      {minimalMode && (
        <div className="flex justify-end mb-2">
          <button
            type="button"
            onClick={onToggleMinimal}
            className="min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 hover:bg-slate-500/15"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{tr(lang, 'exitMinimal')}</span>
          </button>
        </div>
      )}

      {/* Mode Switcher */}
      {!hideChrome && !isDndActive && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-1 p-1 rounded-xl bg-slate-500/10">
          {(['pomodoro', 'shortBreak', 'longBreak', ...(isRoomMode ? [] : ['flowtime'])] as TimerMode[]).map(
            (m) => {
              const active = mode === m;
              return (
                <button
                  key={m}
                  type="button"
                  disabled={isRoomMode && !canControlTimer}
                  onClick={() => onSwitchMode(m)}
                  className={`min-h-[36px] px-3 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-all whitespace-nowrap shrink-0 ${
                    active ? 'shadow-sm' : 'opacity-75 hover:opacity-100'
                  } ${isRoomMode && !canControlTimer ? 'opacity-60 cursor-not-allowed' : ''}`}
                  style={
                    active
                      ? { backgroundColor: 'var(--fn-btn-bg)', color: 'var(--fn-btn-fg)' }
                      : undefined
                  }
                >
                  {tr(lang, m)}
                </button>
              );
            }
          )}
        </div>
      )}

      {/* Session counter */}
      <div className="mt-3 text-center text-xs font-medium opacity-75 tabular-nums">
        {mode === 'flowtime' ? (
          <span>{tr(lang, 'flowtimeSubtitle')}</span>
        ) : (
          <span>
            {tr(lang, 'sessionOf', {
              current: formatLocalNumber(lang, sessionCount),
              total: formatLocalNumber(lang, settings.longBreakInterval),
            })}
            {' · '}
            {isRoomMode ? tr(lang, 'syncedRoom') : settings.technique.toUpperCase()}
          </span>
        )}
      </div>

      {/* Main Timer Display (Ring / Bar / Dots / None) */}
      <div className="relative my-4 flex flex-col items-center justify-center">
        {effectiveProgressStyle === 'ring' ? (
          <div className={`relative flex items-center justify-center ${isCompact ? 'w-44 h-44' : 'w-64 h-64 sm:w-72 sm:h-72'}`}>
            <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox={isCompact ? '0 0 180 180' : '0 0 260 260'}>
              <circle
                cx={isCompact ? 90 : 130}
                cy={isCompact ? 90 : 130}
                r={ringRadius}
                fill="none"
                stroke="currentColor"
                strokeOpacity="0.14"
                strokeWidth="8"
              />
              <circle
                cx={isCompact ? 90 : 130}
                cy={isCompact ? 90 : 130}
                r={ringRadius}
                fill="none"
                stroke="var(--fn-accent)"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={dashOffset}
                className="transition-all duration-300"
              />
            </svg>
            <div
              role="timer"
              aria-live="polite"
              style={{ color: 'var(--fn-timer-color)' }}
              className={`font-timer font-bold tracking-tight select-none tabular-nums ${
                isCompact ? 'text-4xl' : 'text-5xl sm:text-6xl'
              }`}
            >
              {formatClockMs(displayMs, settings.showSeconds)}
            </div>
          </div>
        ) : (
          <div className="w-full text-center py-2">
            <div
              role="timer"
              aria-live="polite"
              style={{ color: 'var(--fn-timer-color)' }}
              className={`font-timer font-bold tracking-tight select-none tabular-nums ${
                isCompact ? 'text-5xl' : timerSizeClasses[settings.timerSize] || timerSizeClasses[3]
              }`}
            >
              {formatClockMs(displayMs, settings.showSeconds)}
            </div>
            {effectiveProgressStyle === 'bar' && (
              <div className="mt-4 w-full max-w-md mx-auto h-2 rounded-full bg-slate-500/20 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${Math.round(progress * 100)}%`, backgroundColor: 'var(--fn-accent)' }}
                />
              </div>
            )}
            {effectiveProgressStyle === 'dots' && (
              <div className="mt-4 flex items-center justify-center gap-2">
                {Array.from({ length: 12 }, (_, idx) => {
                  const filled = progress >= (idx + 1) / 12;
                  return (
                    <span
                      key={idx}
                      className="w-2.5 h-2.5 rounded-full transition-all"
                      style={{
                        backgroundColor: filled ? 'var(--fn-accent)' : 'currentColor',
                        opacity: filled ? 1 : 0.2,
                      }}
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Primary Action Controls */}
      {!(windowMode === 'fullscreen' && fullscreenIdle) && (
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onStartPause}
            disabled={isRoomMode && !canControlTimer}
            className={`${isCompact ? 'min-h-[40px] px-5 py-2 text-sm' : 'min-h-[48px] px-8 py-3 text-base'} font-semibold flex items-center gap-2 transition-transform active:scale-[0.98] whitespace-nowrap shrink-0 ${btnShapeClass} ${
              isRoomMode && !canControlTimer ? 'opacity-60 cursor-not-allowed' : 'hover:opacity-95'
            }`}
            style={
              settings.buttonStyle === 'minimal'
                ? { borderColor: 'var(--fn-btn-bg)', color: 'var(--fn-btn-bg)' }
                : { backgroundColor: 'var(--fn-btn-bg)', color: 'var(--fn-btn-fg)' }
            }
          >
            {isRunning ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
            <span>{isRunning ? tr(lang, 'pause') : tr(lang, 'start')}</span>
          </button>

          {mode === 'flowtime' ? (
            <button
              type="button"
              onClick={onFinishFlowtime}
              disabled={displayMs < 60000}
              className={`min-h-[44px] px-5 py-2.5 font-medium text-sm flex items-center gap-2 border border-current/20 hover:bg-slate-500/10 disabled:opacity-40 whitespace-nowrap shrink-0 ${btnShapeClass}`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{tr(lang, 'finishSession')}</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onReset}
                disabled={isRoomMode && !canControlTimer}
                aria-label={tr(lang, 'reset')}
                title={`${tr(lang, 'reset')} (R)`}
                className={`${isCompact ? 'min-h-[40px] px-3' : 'min-h-[48px] px-4 py-3'} flex items-center justify-center gap-1.5 text-sm font-medium border border-current/20 hover:bg-slate-500/10 disabled:opacity-50 ${btnShapeClass}`}
              >
                <RotateCcw className="w-4 h-4" />
                {!isCompact && <span className="hidden sm:inline">{tr(lang, 'reset')}</span>}
              </button>

              <button
                type="button"
                onClick={onSkip}
                disabled={isRoomMode && !canControlTimer}
                aria-label={tr(lang, 'skip')}
                title={`${tr(lang, 'skip')} (S)`}
                className={`${isCompact ? 'min-h-[40px] px-3' : 'min-h-[48px] px-4 py-3'} flex items-center justify-center gap-1.5 text-sm font-medium border border-current/20 hover:bg-slate-500/10 disabled:opacity-50 ${btnShapeClass}`}
              >
                <SkipForward className="w-4 h-4" />
                {!isCompact && <span className="hidden sm:inline">{tr(lang, 'skip')}</span>}
              </button>
            </>
          )}
        </div>
      )}

      {/* Current Task, Subject Tag, and Distraction Log */}
      {!hideChrome && !isCompact && (
        <div className="mt-5 pt-4 border-t border-slate-500/20 space-y-3">
          <div className="flex items-center justify-between gap-3 text-sm">
            <div className="min-w-0">
              <span className="text-xs opacity-70 me-2">{tr(lang, 'currentTask')}:</span>
              <span className="font-medium truncate">
                {currentTask ? currentTask.title : tr(lang, 'noTaskSelected')}
              </span>
            </div>
            {currentTask && (
              <span className="text-xs tabular-nums opacity-70 shrink-0">
                {formatLocalNumber(lang, currentTask.completedPomodoros)}/
                {formatLocalNumber(lang, currentTask.estimatedPomodoros)}
              </span>
            )}
          </div>

          {!isDndActive && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onSelectSubject(null)}
                  className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                    selectedSubjectId === null ? 'font-bold underline underline-offset-4' : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  {tr(lang, 'generalSubject')}
                </button>
                {subjects.map((sub) => {
                  const active = selectedSubjectId === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => onSelectSubject(sub.id)}
                      className={`px-2.5 py-1 text-xs rounded-md flex items-center gap-1.5 transition-colors ${
                        active ? 'font-semibold ring-1 ring-current' : 'opacity-80 hover:opacity-100'
                      }`}
                      style={active ? { color: sub.color } : undefined}
                    >
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: sub.color }} />
                      <span>{sub.name}</span>
                    </button>
                  );
                })}
              </div>

              {(mode === 'pomodoro' || mode === 'flowtime') && isRunning && (
                <button
                  type="button"
                  onClick={onLogDistraction}
                  className="min-h-[34px] px-3 py-1 text-xs font-medium rounded-lg border border-amber-500/40 text-amber-500 hover:bg-amber-500/10 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <AlertCircle className="w-3.5 h-3.5" />
                  <span>{tr(lang, 'gotDistracted')}</span>
                </button>
              )}
            </div>
          )}

          {distractionFeedback && (
            <p className="text-xs text-amber-400 text-center">{distractionFeedback}</p>
          )}
        </div>
      )}

      {/* Break Suggestion */}
      {isBreak && !hideChrome && !isCompact && !isDndActive && (
        <div className="mt-4 p-3.5 rounded-2xl bg-slate-500/10 flex flex-col sm:flex-row items-center gap-3.5">
          {breakTip.type === 'breath' ? (
            <div className="w-14 h-14 shrink-0 flex items-center justify-center">
              <div
                className="w-11 h-11 rounded-full animate-breathe"
                style={{ backgroundColor: 'var(--fn-accent)', opacity: 0.75 }}
              />
            </div>
          ) : (
            <div className="w-11 h-11 rounded-full shrink-0 flex items-center justify-center bg-slate-500/15">
              <Wind className="w-5 h-5" />
            </div>
          )}
          <div className="text-center sm:text-start">
            <div className="text-xs font-semibold opacity-75">
              {tr(lang, 'breakSuggestion')} · {tr(lang, breakTip.titleKey)}
            </div>
            <p className="text-sm mt-0.5">{tr(lang, breakTip.descKey)}</p>
          </div>
        </div>
      )}

      {/* Motivational Quote */}
      {settings.showQuotes && !hideChrome && !isCompact && !isDndActive && !isBreak && (
        <p className="mt-4 text-center text-xs sm:text-sm italic opacity-80">
          “{quote.text}” — {quote.author}
        </p>
      )}
    </section>
  );
};
