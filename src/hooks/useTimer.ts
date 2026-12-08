import { useCallback, useEffect, useRef, useState } from 'react';
import { AppSettings, TimerMode } from '../types';
import { playAlarmSound } from '../utils/audioEngine';

interface UseTimerOptions {
  settings: AppSettings;
  isDndActive: boolean;
  onSessionComplete: (completedMode: TimerMode, actualMinutes: number) => void;
}

export function useTimer({ settings, isDndActive, onSessionComplete }: UseTimerOptions) {
  const [mode, setMode] = useState<TimerMode>(
    settings.technique === 'flowtime' ? 'flowtime' : 'pomodoro'
  );
  const [sessionCount, setSessionCount] = useState<number>(1);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [remainingMs, setRemainingMs] = useState<number>(settings.pomodoroMinutes * 60 * 1000);
  const [elapsedMs, setElapsedMs] = useState<number>(0);

  const endTimestampRef = useRef<number | null>(null);
  const flowStartTimestampRef = useRef<number | null>(null);
  const pausedRemainingRef = useRef<number>(settings.pomodoroMinutes * 60 * 1000);
  const pausedElapsedRef = useRef<number>(0);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  const getModeDurationMs = useCallback(
    (m: TimerMode) => {
      if (m === 'pomodoro') return settings.pomodoroMinutes * 60 * 1000;
      if (m === 'shortBreak') return settings.shortBreakMinutes * 60 * 1000;
      if (m === 'longBreak') return settings.longBreakMinutes * 60 * 1000;
      return 0;
    },
    [settings.pomodoroMinutes, settings.shortBreakMinutes, settings.longBreakMinutes]
  );

  // Sync duration when settings change while paused
  useEffect(() => {
    if (!isRunning && mode !== 'flowtime') {
      const target = getModeDurationMs(mode);
      pausedRemainingRef.current = target;
      setRemainingMs(target);
    }
  }, [
    settings.pomodoroMinutes,
    settings.shortBreakMinutes,
    settings.longBreakMinutes,
    mode,
    isRunning,
    getModeDurationMs,
  ]);

  // Switch to/from flowtime if technique changes while idle
  useEffect(() => {
    if (isRunning) return;
    if (settings.technique === 'flowtime' && mode !== 'flowtime') {
      setMode('flowtime');
      pausedElapsedRef.current = 0;
      setElapsedMs(0);
    } else if (settings.technique !== 'flowtime' && mode === 'flowtime') {
      setMode('pomodoro');
      const target = getModeDurationMs('pomodoro');
      pausedRemainingRef.current = target;
      setRemainingMs(target);
    }
  }, [settings.technique, mode, isRunning, getModeDurationMs]);

  // Wake Lock management while timer is running
  useEffect(() => {
    let active = true;
    const manageWakeLock = async () => {
      if (isRunning && 'wakeLock' in navigator) {
        try {
          if (!wakeLockRef.current && active) {
            wakeLockRef.current = await navigator.wakeLock.request('screen');
          }
        } catch {
          // Ignore wake lock rejection
        }
      } else if (!isRunning && wakeLockRef.current) {
        try {
          await wakeLockRef.current.release();
        } catch {}
        wakeLockRef.current = null;
      }
    };
    manageWakeLock();

    const handleVis = () => {
      if (document.visibilityState === 'visible' && isRunning) {
        manageWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVis);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', handleVis);
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [isRunning]);

  const notifyAndRing = useCallback(
    (completedMode: TimerMode) => {
      const shouldRing = !isDndActive || settings.dnd.allowSessionEndAlarm;
      if (shouldRing) {
        playAlarmSound(settings.alarmSound, settings.alarmVolume);
      }
      if (!isDndActive && settings.browserNotifications && 'Notification' in window && Notification.permission === 'granted') {
        const label =
          completedMode === 'pomodoro'
            ? 'Focus session complete! Time for a break.'
            : 'Break finished! Ready to focus?';
        try {
          new Notification('FocusNest', { body: label, icon: '/pwa-192x192.png' });
        } catch {}
      }
    },
    [isDndActive, settings.dnd.allowSessionEndAlarm, settings.alarmSound, settings.alarmVolume, settings.browserNotifications]
  );

  const switchMode = useCallback(
    (nextMode: TimerMode, autoStart = false) => {
      setMode(nextMode);
      if (nextMode === 'flowtime') {
        pausedElapsedRef.current = 0;
        setElapsedMs(0);
        flowStartTimestampRef.current = autoStart ? Date.now() : null;
        endTimestampRef.current = null;
        setIsRunning(autoStart);
      } else {
        const dur = getModeDurationMs(nextMode);
        pausedRemainingRef.current = dur;
        setRemainingMs(dur);
        flowStartTimestampRef.current = null;
        endTimestampRef.current = autoStart ? Date.now() + dur : null;
        setIsRunning(autoStart);
      }
    },
    [getModeDurationMs]
  );

  const completeCountdown = useCallback(() => {
    const finished = mode;
    const mins =
      finished === 'pomodoro'
        ? settings.pomodoroMinutes
        : finished === 'shortBreak'
          ? settings.shortBreakMinutes
          : settings.longBreakMinutes;

    notifyAndRing(finished);
    onSessionComplete(finished, mins);

    if (finished === 'pomodoro') {
      const isLong = sessionCount >= settings.longBreakInterval;
      const nextMode: TimerMode = isLong ? 'longBreak' : 'shortBreak';
      setSessionCount((c) => (isLong ? 1 : c + 1));
      switchMode(nextMode, settings.autoStartBreaks);
    } else {
      switchMode('pomodoro', settings.autoStartNext);
    }
  }, [
    mode,
    settings.pomodoroMinutes,
    settings.shortBreakMinutes,
    settings.longBreakMinutes,
    settings.longBreakInterval,
    settings.autoStartBreaks,
    settings.autoStartNext,
    sessionCount,
    notifyAndRing,
    onSessionComplete,
    switchMode,
  ]);

  // High-accuracy timestamp tick (works accurately in background tabs / locked screens)
  useEffect(() => {
    if (!isRunning) return;
    const tick = () => {
      const now = Date.now();
      if (mode === 'flowtime') {
        if (flowStartTimestampRef.current !== null) {
          const el = now - flowStartTimestampRef.current;
          pausedElapsedRef.current = el;
          setElapsedMs(el);
        }
      } else if (endTimestampRef.current !== null) {
        const rem = Math.max(0, endTimestampRef.current - now);
        pausedRemainingRef.current = rem;
        setRemainingMs(rem);
        if (rem <= 0) {
          completeCountdown();
        }
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => clearInterval(id);
  }, [isRunning, mode, completeCountdown]);

  const start = useCallback(() => {
    if (isRunning) return;
    const now = Date.now();
    if (mode === 'flowtime') {
      flowStartTimestampRef.current = now - pausedElapsedRef.current;
    } else {
      endTimestampRef.current = now + pausedRemainingRef.current;
    }
    setIsRunning(true);
  }, [isRunning, mode]);

  const pause = useCallback(() => {
    if (!isRunning) return;
    const now = Date.now();
    if (mode === 'flowtime' && flowStartTimestampRef.current !== null) {
      const el = now - flowStartTimestampRef.current;
      pausedElapsedRef.current = el;
      setElapsedMs(el);
      flowStartTimestampRef.current = null;
    } else if (endTimestampRef.current !== null) {
      const rem = Math.max(0, endTimestampRef.current - now);
      pausedRemainingRef.current = rem;
      setRemainingMs(rem);
      endTimestampRef.current = null;
    }
    setIsRunning(false);
  }, [isRunning, mode]);

  const toggle = useCallback(() => {
    if (isRunning) pause();
    else start();
  }, [isRunning, start, pause]);

  const reset = useCallback(() => {
    setIsRunning(false);
    endTimestampRef.current = null;
    flowStartTimestampRef.current = null;
    if (mode === 'flowtime') {
      pausedElapsedRef.current = 0;
      setElapsedMs(0);
    } else {
      const dur = getModeDurationMs(mode);
      pausedRemainingRef.current = dur;
      setRemainingMs(dur);
    }
  }, [mode, getModeDurationMs]);

  const skip = useCallback(() => {
    setIsRunning(false);
    endTimestampRef.current = null;
    flowStartTimestampRef.current = null;
    if (mode === 'pomodoro') {
      const isLong = sessionCount >= settings.longBreakInterval;
      setSessionCount((c) => (isLong ? 1 : c + 1));
      switchMode(isLong ? 'longBreak' : 'shortBreak', false);
    } else if (mode === 'flowtime') {
      const mins = Math.max(1, Math.round(elapsedMs / 60000));
      if (elapsedMs >= 60000) {
        onSessionComplete('flowtime', mins);
      }
      pausedElapsedRef.current = 0;
      setElapsedMs(0);
    } else {
      switchMode('pomodoro', false);
    }
  }, [mode, sessionCount, settings.longBreakInterval, switchMode, elapsedMs, onSessionComplete]);

  const finishFlowtime = useCallback(() => {
    if (mode !== 'flowtime') return;
    const mins = Math.max(1, Math.round(elapsedMs / 60000));
    notifyAndRing('flowtime');
    onSessionComplete('flowtime', mins);
    setIsRunning(false);
    flowStartTimestampRef.current = null;
    pausedElapsedRef.current = 0;
    setElapsedMs(0);
  }, [mode, elapsedMs, notifyAndRing, onSessionComplete]);

  const totalMs = mode === 'flowtime' ? Math.max(1, elapsedMs) : Math.max(1, getModeDurationMs(mode));
  const progress =
    mode === 'flowtime'
      ? ((elapsedMs % (25 * 60 * 1000)) / (25 * 60 * 1000))
      : 1 - remainingMs / totalMs;

  return {
    mode,
    sessionCount,
    isRunning,
    remainingMs,
    elapsedMs,
    progress: Math.max(0, Math.min(1, progress)),
    start,
    pause,
    toggle,
    reset,
    skip,
    switchMode,
    finishFlowtime,
  };
}
