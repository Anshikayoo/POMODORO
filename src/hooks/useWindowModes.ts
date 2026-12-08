import { useCallback, useEffect, useRef, useState } from 'react';
import { AppSettings, TimerBoxLayout, WindowMode } from '../types';
import { DEFAULT_LAYOUTS_BY_MODE } from '../utils/storage';
import { tr } from '../utils/i18n';

interface DocumentPictureInPictureApi {
  requestWindow(opts?: { width?: number; height?: number }): Promise<Window>;
  window?: Window | null;
}

function copyStylesToWindow(targetWin: Window) {
  const doc = targetWin.document;
  doc.head.innerHTML = '';
  const title = doc.createElement('title');
  title.textContent = 'FocusNest Mini';
  doc.head.appendChild(title);

  document.querySelectorAll('link[rel="stylesheet"], style').forEach((node) => {
    try {
      doc.head.appendChild(node.cloneNode(true));
    } catch {}
  });

  // Sync root classes and CSS custom properties
  doc.documentElement.className = document.documentElement.className;
  doc.documentElement.dir = document.documentElement.dir;
  doc.documentElement.style.cssText = document.documentElement.style.cssText;
  doc.body.style.margin = '0';
  doc.body.style.overflow = 'hidden';
  doc.body.style.background = 'var(--fn-bg-tint, #0f172a)';
  doc.body.style.color = 'var(--fn-card-text, #f8fafc)';
}

interface UseWindowModesOptions {
  settings: AppSettings;
  isTimerRunning: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
}

export function useWindowModes({ settings, isTimerRunning, onUpdateSettings }: UseWindowModesOptions) {
  const [windowMode, setWindowModeState] = useState<WindowMode>(() => {
    if (settings.windowPrefs.rememberWindowMode) {
      const saved = settings.windowPrefs.lastWindowMode;
      // Fullscreen and PiP cannot auto-open without user gesture on cold page load
      if (saved === 'compact' || saved === 'widget') return saved;
    }
    return 'normal';
  });

  const [isNarrowWindow, setIsNarrowWindow] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 480 || window.innerHeight <= 480 : false
  );
  const [fullscreenIdle, setFullscreenIdle] = useState(false);
  const [pipContainer, setPipContainer] = useState<HTMLElement | null>(null);
  const [pipNotice, setPipNotice] = useState<string | null>(null);

  const pipWindowRef = useRef<Window | null>(null);
  const widgetWakeLockRef = useRef<WakeLockSentinel | null>(null);

  // Detect compact browser window resizes
  useEffect(() => {
    const onResize = () => {
      setIsNarrowWindow(window.innerWidth <= 480 || window.innerHeight <= 480);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Fullscreen event listener
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement && windowMode === 'fullscreen') {
        setWindowModeState('normal');
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [windowMode]);

  // Idle auto-hide UI in fullscreen mode
  useEffect(() => {
    if (windowMode !== 'fullscreen' || !settings.windowPrefs.fullscreenAutoHideControls) {
      setFullscreenIdle(false);
      return;
    }
    let timer = window.setTimeout(() => setFullscreenIdle(true), 3500);
    const wake = () => {
      setFullscreenIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setFullscreenIdle(true), 3500);
    };
    window.addEventListener('mousemove', wake);
    window.addEventListener('touchstart', wake);
    window.addEventListener('keydown', wake);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('mousemove', wake);
      window.removeEventListener('touchstart', wake);
      window.removeEventListener('keydown', wake);
    };
  }, [windowMode, settings.windowPrefs.fullscreenAutoHideControls]);

  // Wake Lock in Desk Widget mode
  useEffect(() => {
    let active = true;
    const syncWakeLock = async () => {
      if (windowMode === 'widget' && 'wakeLock' in navigator) {
        try {
          if (!widgetWakeLockRef.current && active) {
            widgetWakeLockRef.current = await navigator.wakeLock.request('screen');
          }
        } catch {}
      } else if (windowMode !== 'widget' && widgetWakeLockRef.current) {
        widgetWakeLockRef.current.release().catch(() => {});
        widgetWakeLockRef.current = null;
      }
    };
    syncWakeLock();
    return () => {
      active = false;
      if (widgetWakeLockRef.current) {
        widgetWakeLockRef.current.release().catch(() => {});
        widgetWakeLockRef.current = null;
      }
    };
  }, [windowMode]);

  const closePipWindow = useCallback(() => {
    if (pipWindowRef.current && !pipWindowRef.current.closed) {
      try {
        pipWindowRef.current.close();
      } catch {}
    }
    pipWindowRef.current = null;
    setPipContainer(null);
  }, []);

  const openPipWindow = useCallback(async () => {
    setPipNotice(null);
    if (pipWindowRef.current && !pipWindowRef.current.closed) {
      pipWindowRef.current.focus();
      return true;
    }

    const docPip = (window as unknown as { documentPictureInPicture?: DocumentPictureInPictureApi })
      .documentPictureInPicture;

    let win: Window | null = null;
    let usedFallback = false;

    if (docPip && typeof docPip.requestWindow === 'function') {
      try {
        win = await docPip.requestWindow({ width: 340, height: 220 });
      } catch {
        win = null;
      }
    }

    if (!win) {
      usedFallback = true;
      win = window.open('', 'focusnest_mini_window', 'width=340,height=220,menubar=no,toolbar=no,resizable=yes');
      if (!win) {
        setPipNotice(tr(settings.language, 'pipFallbackNotice'));
        return false;
      }
      setPipNotice(tr(settings.language, 'pipFallbackNotice'));
    }

    copyStylesToWindow(win);
    win.document.body.innerHTML = '';
    const rootDiv = win.document.createElement('div');
    rootDiv.id = 'focusnest-pip-root';
    rootDiv.style.width = '100%';
    rootDiv.style.height = '100%';
    win.document.body.appendChild(rootDiv);

    pipWindowRef.current = win;
    setPipContainer(rootDiv);

    win.addEventListener('pagehide', () => {
      pipWindowRef.current = null;
      setPipContainer(null);
      setWindowModeState((curr) => (curr === 'pip' ? 'normal' : curr));
    });
    win.addEventListener('beforeunload', () => {
      pipWindowRef.current = null;
      setPipContainer(null);
      setWindowModeState((curr) => (curr === 'pip' ? 'normal' : curr));
    });

    if (!usedFallback) {
      setPipNotice(null);
    }
    return true;
  }, [settings.language]);

  // Keep PiP styles synchronized when theme or language changes
  useEffect(() => {
    if (pipWindowRef.current && !pipWindowRef.current.closed) {
      pipWindowRef.current.document.documentElement.className = document.documentElement.className;
      pipWindowRef.current.document.documentElement.dir = document.documentElement.dir;
      pipWindowRef.current.document.documentElement.style.cssText = document.documentElement.style.cssText;
    }
  }, [settings.themePreset, settings.customTheme, settings.language, settings.accentColor]);

  const setWindowMode = useCallback(
    async (next: WindowMode) => {
      if (next !== 'fullscreen' && document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
      if (next !== 'pip') {
        closePipWindow();
      }

      if (next === 'fullscreen') {
        try {
          await document.documentElement.requestFullscreen?.();
        } catch {}
      } else if (next === 'pip') {
        const opened = await openPipWindow();
        if (!opened) return;
      }

      setWindowModeState(next);
      onUpdateSettings({
        windowPrefs: {
          ...settings.windowPrefs,
          lastWindowMode: next,
        },
      });
    },
    [closePipWindow, openPipWindow, onUpdateSettings, settings.windowPrefs]
  );

  // Auto-open Mini when switching away from tab (best-effort if Document PiP allows)
  useEffect(() => {
    if (!settings.windowPrefs.autoMiniOnTabLeave || !isTimerRunning) return;
    const onVis = () => {
      if (document.visibilityState === 'hidden' && windowMode !== 'pip') {
        const docPip = (window as unknown as { documentPictureInPicture?: DocumentPictureInPictureApi })
          .documentPictureInPicture;
        if (docPip) {
          openPipWindow().catch(() => {});
        }
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [settings.windowPrefs.autoMiniOnTabLeave, isTimerRunning, windowMode, openPipWindow]);

  const effectiveMode: WindowMode =
    windowMode === 'normal' && isNarrowWindow ? 'compact' : windowMode;

  const activeBoxLayout: TimerBoxLayout =
    settings.windowPrefs.layoutsByMode[effectiveMode] || DEFAULT_LAYOUTS_BY_MODE[effectiveMode];

  const updateBoxLayout = useCallback(
    (patch: Partial<TimerBoxLayout>, targetMode: WindowMode = effectiveMode) => {
      onUpdateSettings({
        windowPrefs: {
          ...settings.windowPrefs,
          layoutsByMode: {
            ...settings.windowPrefs.layoutsByMode,
            [targetMode]: {
              ...(settings.windowPrefs.layoutsByMode[targetMode] || DEFAULT_LAYOUTS_BY_MODE[targetMode]),
              ...patch,
            },
          },
        },
      });
    },
    [effectiveMode, onUpdateSettings, settings.windowPrefs]
  );

  const resetBoxLayout = useCallback(
    (targetMode: WindowMode = effectiveMode) => {
      updateBoxLayout(DEFAULT_LAYOUTS_BY_MODE[targetMode], targetMode);
    },
    [effectiveMode, updateBoxLayout]
  );

  return {
    windowMode,
    effectiveMode,
    setWindowMode,
    fullscreenIdle,
    pipContainer,
    pipNotice,
    clearPipNotice: () => setPipNotice(null),
    openPipWindow,
    closePipWindow,
    activeBoxLayout,
    updateBoxLayout,
    resetBoxLayout,
  };
}
