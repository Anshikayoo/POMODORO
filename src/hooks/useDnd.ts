import { useEffect, useRef, useState } from 'react';
import { DndSettings, TimerMode } from '../types';

function isWithinSchedule(start: string, end: string): boolean {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  if (Number.isNaN(sh) || Number.isNaN(sm) || Number.isNaN(eh) || Number.isNaN(em)) return false;
  const now = new Date();
  const mins = now.getHours() * 60 + now.getMinutes();
  const startMins = sh * 60 + sm;
  const endMins = eh * 60 + em;
  if (startMins <= endMins) {
    return mins >= startMins && mins < endMins;
  }
  // Overnight schedule e.g. 22:00 to 06:00
  return mins >= startMins || mins < endMins;
}

interface UseDndOptions {
  dnd: DndSettings;
  mode: TimerMode;
  isTimerRunning: boolean;
  onUpdateDnd: (next: Partial<DndSettings>) => void;
}

export function useDnd({ dnd, mode, isTimerRunning, onUpdateDnd }: UseDndOptions) {
  const [scheduledActive, setScheduledActive] = useState(false);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  // Evaluate daily schedule every 20 seconds
  useEffect(() => {
    const check = () => {
      if (dnd.scheduleEnabled) {
        setScheduledActive(isWithinSchedule(dnd.scheduleStart, dnd.scheduleEnd));
      } else {
        setScheduledActive(false);
      }
    };
    check();
    const id = window.setInterval(check, 20000);
    return () => clearInterval(id);
  }, [dnd.scheduleEnabled, dnd.scheduleStart, dnd.scheduleEnd]);

  // Auto-enable during Pomodoro focus, auto-disable during breaks
  useEffect(() => {
    if (!dnd.autoDuringPomodoro) return;
    const isFocusMode = mode === 'pomodoro' || mode === 'flowtime';
    if (isFocusMode && isTimerRunning && !dnd.enabled) {
      onUpdateDnd({ enabled: true });
    } else if (!isFocusMode && dnd.enabled) {
      onUpdateDnd({ enabled: false });
    }
  }, [dnd.autoDuringPomodoro, dnd.enabled, mode, isTimerRunning, onUpdateDnd]);

  const isDndActive = dnd.enabled || scheduledActive;

  // Keep screen awake when DND is active
  useEffect(() => {
    let mounted = true;
    const syncWakeLock = async () => {
      if (isDndActive && 'wakeLock' in navigator) {
        try {
          if (!wakeLockRef.current && mounted) {
            wakeLockRef.current = await navigator.wakeLock.request('screen');
          }
        } catch {}
      } else if (!isDndActive && wakeLockRef.current) {
        try {
          await wakeLockRef.current.release();
        } catch {}
        wakeLockRef.current = null;
      }
    };
    syncWakeLock();
    return () => {
      mounted = false;
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [isDndActive]);

  // Warn before closing tab/leaving page when DND is active or session is running
  useEffect(() => {
    if (!isDndActive && !isTimerRunning) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDndActive, isTimerRunning]);

  const panicExit = () => {
    onUpdateDnd({ enabled: false, scheduleEnabled: false, autoDuringPomodoro: false });
    setScheduledActive(false);
  };

  return {
    isDndActive,
    scheduledActive,
    panicExit,
  };
}
