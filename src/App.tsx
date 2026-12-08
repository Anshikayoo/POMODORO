import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Clock,
  CheckSquare,
  BarChart3,
  Users,
  Settings as SettingsIcon,
  WifiOff,
  Download,
  HelpCircle,
  X,
} from 'lucide-react';
import {
  AppSettings,
  CustomThemePreset,
  ExamCountdown,
  FocusSessionRecord,
  SubjectTag,
  TimerMode,
  TodoTask,
} from './types';
import {
  loadCustomPresets,
  loadExams,
  loadSessions,
  loadSettings,
  loadSubjects,
  loadTasks,
  saveCustomPresets,
  saveExams,
  saveSessions,
  saveSettings,
  saveSubjects,
  saveTasks,
  isOnboarded,
  setOnboarded,
} from './utils/storage';
import { applyThemeToDom, decodeThemeShareCode } from './utils/themes';
import { formatDateKey } from './utils/badges';
import { applyLanguageToDom, tr } from './utils/i18n';
import { useTimer } from './hooks/useTimer';
import { useDnd } from './hooks/useDnd';
import { useStudyRoom } from './hooks/useStudyRoom';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import { useAudioManager } from './hooks/useAudioManager';
import { useWindowModes } from './hooks/useWindowModes';
import { BackgroundEngine } from './components/BackgroundEngine';
import { TimerDisplay, formatClockMs } from './components/TimerDisplay';
import { MusicPanel } from './components/MusicPanel';
import { MiniTimerWindow } from './components/MiniTimerWindow';
import { DndBanner, StrictConfirmModal } from './components/DndOverlay';
import { TasksAndPlanner } from './components/TasksAndPlanner';
import { StatsView } from './components/StatsView';
import { StudyRoomPanel } from './components/StudyRoomPanel';
import { SettingsModal, SettingsTabId } from './components/SettingsModal';
import {
  OnboardingTipCard,
  SessionNoteModal,
  ShortcutsModal,
  UpdatePromptToast,
} from './components/OnboardingCard';

type NavTab = 'timer' | 'tasks' | 'stats' | 'room';

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [tasks, setTasks] = useState<TodoTask[]>(() => loadTasks());
  const [subjects, setSubjects] = useState<SubjectTag[]>(() => loadSubjects());
  const [exams, setExams] = useState<ExamCountdown[]>(() => loadExams());
  const [sessions, setSessions] = useState<FocusSessionRecord[]>(() => loadSessions());
  const [customPresets, setCustomPresets] = useState<CustomThemePreset[]>(() => loadCustomPresets());

  const [initialRoomCode] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  });

  const [activeNav, setActiveNav] = useState<NavTab>(initialRoomCode ? 'room' : 'timer');
  const [currentTaskId, setCurrentTaskId] = useState<string | null>(null);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [minimalMode, setMinimalMode] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(() => !isOnboarded());
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [settingsTab, setSettingsTab] = useState<null | SettingsTabId>(null);

  const [sessionDistractions, setSessionDistractions] = useState(0);
  const [distractionFeedback, setDistractionFeedback] = useState<string | null>(null);
  const [pendingNoteSessionId, setPendingNoteSessionId] = useState<{
    id: string;
    mins: number;
  } | null>(null);
  const [strictPendingAction, setStrictPendingAction] = useState<{
    label: string;
    run: () => void;
  } | null>(null);
  const [muteSignal, setMuteSignal] = useState(0);

  const isOnline = useOnlineStatus();
  const {
    isInstallable,
    isInstalled,
    isIOS,
    install,
    needRefresh,
    applyUpdate,
    dismissUpdate,
  } = usePWAInstall();

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next: AppSettings = {
        ...prev,
        ...patch,
        background: patch.background ? patch.background : prev.background,
        dnd: patch.dnd ? patch.dnd : prev.dnd,
        customTheme: patch.customTheme ? patch.customTheme : prev.customTheme,
        themeSchedule: patch.themeSchedule ? patch.themeSchedule : prev.themeSchedule,
        windowPrefs: patch.windowPrefs ? patch.windowPrefs : prev.windowPrefs,
      };
      saveSettings(next);
      return next;
    });
  }, []);

  const updateDnd = useCallback(
    (patch: Partial<AppSettings['dnd']>) => {
      setSettings((prev) => {
        const next = { ...prev, dnd: { ...prev.dnd, ...patch } };
        saveSettings(next);
        return next;
      });
    },
    []
  );

  // Import shared theme from ?theme= link on initial mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const themeParam = params.get('theme');
    if (themeParam) {
      const decoded = decodeThemeShareCode(themeParam);
      if (decoded) {
        updateSettings({
          themePreset: 'custom',
          customTheme: decoded,
          accentColor: decoded.accentColor,
        });
      }
      params.delete('theme');
      const nextSearch = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`);
    }
  }, [updateSettings]);

  // Apply language direction (LTR / RTL), HTML lang attribute, and script font stack
  useEffect(() => {
    applyLanguageToDom(settings.language);
  }, [settings.language]);

  const currentTask = tasks.find((t) => t.id === currentTaskId) || null;

  const handleSessionComplete = useCallback(
    (completedMode: TimerMode, actualMinutes: number) => {
      if (completedMode !== 'pomodoro' && completedMode !== 'flowtime') return;
      const now = new Date();
      const id = `sess-${Date.now()}`;
      const record: FocusSessionRecord = {
        id,
        timestamp: now.getTime(),
        dateKey: formatDateKey(now),
        hour: now.getHours(),
        durationMinutes: actualMinutes,
        mode: completedMode,
        subjectId: selectedSubjectId || currentTask?.subjectId || null,
        taskTitle: currentTask?.title,
        distractions: sessionDistractions,
      };
      setSessions((prev) => {
        const next = [record, ...prev];
        saveSessions(next);
        return next;
      });
      if (currentTaskId) {
        setTasks((prev) => {
          const next = prev.map((t) =>
            t.id === currentTaskId
              ? { ...t, completedPomodoros: t.completedPomodoros + 1 }
              : t
          );
          saveTasks(next);
          return next;
        });
      }
      setSessionDistractions(0);
      if (!settings.dnd.enabled) {
        setPendingNoteSessionId({ id, mins: actualMinutes });
      }
    },
    [selectedSubjectId, currentTask, currentTaskId, sessionDistractions, settings.dnd.enabled]
  );

  const soloTimer = useTimer({
    settings,
    isDndActive: settings.dnd.enabled,
    onSessionComplete: handleSessionComplete,
  });

  const studyRoom = useStudyRoom(isOnline, settings.dnd.enabled);
  const isRoomMode = Boolean(studyRoom.room);

  const activeMode: TimerMode = studyRoom.room ? studyRoom.room.timer.mode : soloTimer.mode;
  const activeIsRunning = studyRoom.room ? studyRoom.room.timer.isRunning : soloTimer.isRunning;
  const activeDisplayMs = studyRoom.room
    ? studyRoom.roomRemainingMs
    : soloTimer.mode === 'flowtime'
      ? soloTimer.elapsedMs
      : soloTimer.remainingMs;

  const activeTotalMs = studyRoom.room
    ? (studyRoom.room.timer.mode === 'pomodoro'
        ? studyRoom.room.timer.pomodoroMinutes
        : studyRoom.room.timer.mode === 'shortBreak'
          ? studyRoom.room.timer.shortBreakMinutes
          : studyRoom.room.timer.longBreakMinutes) *
      60 *
      1000
    : 1;

  const activeProgress = studyRoom.room
    ? Math.max(0, Math.min(1, 1 - studyRoom.roomRemainingMs / Math.max(1, activeTotalMs)))
    : soloTimer.progress;

  const activeSessionCount = studyRoom.room
    ? studyRoom.room.timer.sessionCount
    : soloTimer.sessionCount;

  const { isDndActive, panicExit } = useDnd({
    dnd: settings.dnd,
    mode: activeMode,
    isTimerRunning: activeIsRunning,
    onUpdateDnd: updateDnd,
  });

  const audio = useAudioManager({
    settings,
    mode: activeMode,
    isOnline,
    muteToggleSignal: muteSignal,
    onUpdateSettings: updateSettings,
  });

  const windowModes = useWindowModes({
    settings,
    isTimerRunning: activeIsRunning,
    onUpdateSettings: updateSettings,
  });

  // Apply theme, custom colors, schedule, fonts & per-mode transparency live
  const applyCurrentTheme = useCallback(() => {
    applyThemeToDom({
      themePreset: settings.themePreset,
      colorMode: settings.colorMode,
      accentColor: settings.accentColor,
      customTheme: settings.customTheme,
      themeSchedule: settings.themeSchedule,
      uiFont: settings.uiFont,
      timerFont: settings.timerFont,
      uiFontSize: settings.uiFontSize,
      reducedMotion: settings.reducedMotion,
      cardTransparency: windowModes.activeBoxLayout.transparency,
    });
  }, [
    settings.themePreset,
    settings.colorMode,
    settings.accentColor,
    settings.customTheme,
    settings.themeSchedule,
    settings.uiFont,
    settings.timerFont,
    settings.uiFontSize,
    settings.reducedMotion,
    windowModes.activeBoxLayout.transparency,
  ]);

  useEffect(() => {
    applyCurrentTheme();
  }, [applyCurrentTheme]);

  // Listen to OS dark mode / time schedule transitions
  useEffect(() => {
    if (settings.themeSchedule.mode === 'system' || settings.colorMode === 'auto') {
      const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
      if (mq) {
        mq.addEventListener('change', applyCurrentTheme);
        return () => mq.removeEventListener('change', applyCurrentTheme);
      }
    }
    if (settings.themeSchedule.mode === 'time') {
      const id = window.setInterval(applyCurrentTheme, 60000);
      return () => clearInterval(id);
    }
    return undefined;
  }, [settings.themeSchedule.mode, settings.colorMode, applyCurrentTheme]);

  // Update browser tab title with live remaining time
  useEffect(() => {
    const timeStr = formatClockMs(activeDisplayMs, true);
    const label = tr(settings.language, activeMode);
    document.title = `${timeStr} - ${label} · FocusNest`;
  }, [activeDisplayMs, activeMode, settings.language]);

  // Guard Pause / Reset / Skip with Strict Mode or DND Strict Focus Mode
  const runWithStrictGuard = useCallback(
    (actionName: 'pause' | 'reset' | 'skip', fn: () => void) => {
      const requireTyped = isDndActive && settings.dnd.strictFocusMode;
      const requireSimpleConfirm =
        settings.strictMode && (actionName === 'reset' || actionName === 'skip');
      if (activeIsRunning && (requireTyped || requireSimpleConfirm)) {
        setStrictPendingAction({ label: actionName, run: fn });
      } else {
        fn();
      }
    },
    [activeIsRunning, isDndActive, settings.dnd.strictFocusMode, settings.strictMode]
  );

  const handleStartPause = useCallback(() => {
    const starting = !activeIsRunning;
    if (isRoomMode) {
      if (activeIsRunning) {
        runWithStrictGuard('pause', () => studyRoom.controlTimer('pause'));
      } else {
        studyRoom.controlTimer('start');
      }
    } else {
      if (soloTimer.isRunning) {
        runWithStrictGuard('pause', soloTimer.pause);
      } else {
        soloTimer.start();
      }
    }
    if (starting && settings.windowPrefs.openMiniOnStart && windowModes.windowMode !== 'pip') {
      windowModes.openPipWindow().catch(() => {});
    }
  }, [
    activeIsRunning,
    isRoomMode,
    studyRoom,
    soloTimer,
    runWithStrictGuard,
    settings.windowPrefs.openMiniOnStart,
    windowModes,
  ]);

  const handleReset = useCallback(() => {
    if (isRoomMode) {
      runWithStrictGuard('reset', () => studyRoom.controlTimer('reset'));
    } else {
      runWithStrictGuard('reset', soloTimer.reset);
    }
  }, [isRoomMode, studyRoom, soloTimer, runWithStrictGuard]);

  const handleSkip = useCallback(() => {
    if (isRoomMode) {
      runWithStrictGuard('skip', () => studyRoom.controlTimer('skip'));
    } else {
      runWithStrictGuard('skip', soloTimer.skip);
    }
  }, [isRoomMode, studyRoom, soloTimer, runWithStrictGuard]);

  const handleSwitchMode = useCallback(
    (nextMode: TimerMode) => {
      if (isRoomMode) {
        if (nextMode !== 'flowtime') {
          studyRoom.controlTimer('setMode', { mode: nextMode });
        }
      } else {
        soloTimer.switchMode(nextMode, false);
      }
    },
    [isRoomMode, studyRoom, soloTimer]
  );

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        handleStartPause();
      } else if (e.key === 'r' || e.key === 'R') {
        handleReset();
      } else if (e.key === 's' || e.key === 'S') {
        handleSkip();
      } else if (e.key === 'f' || e.key === 'F') {
        windowModes.setWindowMode(
          windowModes.windowMode === 'fullscreen' ? 'normal' : 'fullscreen'
        );
      } else if (e.key === 'm' || e.key === 'M') {
        setMuteSignal((c) => c + 1);
      } else if (e.key === 't' || e.key === 'T') {
        setSettingsTab('appearance');
      } else if (e.key === '?') {
        setShowShortcuts((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleStartPause, handleReset, handleSkip, windowModes]);

  const totalFocusedMinutes = sessions.reduce((sum, s) => sum + s.durationMinutes, 0);
  const canControlRoomTimer = !studyRoom.room || studyRoom.isHost || studyRoom.room.anyoneCanControl;

  const isCompactMode = windowModes.effectiveMode === 'compact';
  const isWidgetMode = windowModes.effectiveMode === 'widget';
  const hideChromeForFs = windowModes.windowMode === 'fullscreen' && windowModes.fullscreenIdle;
  const hideGlobalChrome = minimalMode || isDndActive || hideChromeForFs || isWidgetMode;

  const timerPositionClass =
    settings.timerPosition === 'top'
      ? 'justify-start pt-4'
      : settings.timerPosition === 'bottom'
        ? 'justify-end pb-12'
        : settings.timerPosition === 'left'
          ? 'items-start'
          : settings.timerPosition === 'right'
            ? 'items-end'
            : 'justify-center';

  return (
    <div className="min-h-screen flex flex-col relative text-slate-900 dark:text-slate-100">
      <BackgroundEngine
        settings={settings.background}
        isDndActive={isDndActive}
        reducedMotion={settings.reducedMotion}
        isOnline={isOnline}
      />

      {/* Persistent Root Media Hosts (kept mounted across tab/layout/window switches) */}
      <audio
        ref={audio.localAudioElRef}
        onTimeUpdate={audio.onLocalTimeUpdate}
        onLoadedMetadata={audio.onLocalLoadedMeta}
        onEnded={audio.onLocalTrackEnded}
        className="hidden"
      />
      <div
        ref={audio.ytHostRef}
        aria-hidden={audio.activeSource !== 'youtube'}
        className={
          activeNav === 'timer' &&
          audio.activeSource === 'youtube' &&
          !minimalMode &&
          !isCompactMode &&
          !isWidgetMode &&
          !hideChromeForFs
            ? 'fixed bottom-16 md:bottom-4 end-4 z-20 w-72 h-40 rounded-xl overflow-hidden shadow-2xl border border-white/15 bg-black'
            : 'w-px h-px opacity-0 pointer-events-none fixed bottom-0 end-0 overflow-hidden'
        }
      />

      {/* Top Navigation Bar (Strict 3-zone contract; hidden in Minimal, DND, Fullscreen Idle, or Desk Widget) */}
      {!hideGlobalChrome && !isCompactMode && (
        <header className="w-full px-4 sm:px-8 py-3.5 flex items-center justify-between gap-6 backdrop-blur-md bg-white/70 dark:bg-slate-950/60 border-b border-slate-900/10 dark:border-white/10 sticky top-0 z-30">
          {/* Zone 1: Brand Title */}
          <button
            type="button"
            onClick={() => setActiveNav('timer')}
            className="text-lg font-bold tracking-tight whitespace-nowrap shrink-0 flex items-center gap-2"
          >
            <img src="/icon.svg" alt={tr(settings.language, 'appName')} className="w-6 h-6 rounded-md" />
            <span>{tr(settings.language, 'appName')}</span>
          </button>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(
              [
                ['timer', tr(settings.language, 'navTimer')],
                ['tasks', tr(settings.language, 'navTasks')],
                ['stats', tr(settings.language, 'navStats')],
                ['room', tr(settings.language, 'navRooms')],
              ] as [NavTab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveNav(id)}
                className={`whitespace-nowrap shrink-0 transition-colors hover:underline underline-offset-4 ${
                  activeNav === id ? 'font-bold' : 'text-slate-600 dark:text-slate-300'
                }`}
                style={activeNav === id ? { color: 'var(--fn-accent)' } : undefined}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            {isInstallable && !isInstalled && (
              <button
                type="button"
                onClick={install}
                className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border border-slate-900/15 dark:border-white/20 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{tr(settings.language, 'installApp')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSettingsTab('timer')}
              className="min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
              style={{ backgroundColor: 'var(--fn-accent)', color: 'var(--fn-accent-fg)' }}
            >
              <SettingsIcon className="w-4 h-4" />
              <span>{tr(settings.language, 'settings')}</span>
            </button>
          </div>
        </header>
      )}

      {/* Main Content */}
      <main
        className={`flex-1 w-full px-4 sm:px-6 py-6 pb-24 md:pb-10 flex flex-col ${
          activeNav === 'timer' ? timerPositionClass : ''
        }`}
      >
        {/* DND Banner (always visible when DND is active, includes Panic Exit) */}
        {isDndActive && (
          <DndBanner
            lang={settings.language}
            unreadChatCount={studyRoom.unreadDndCount}
            inRoom={isRoomMode}
            onPanicExit={panicExit}
          />
        )}

        {/* PiP Fallback Notice if Document PiP was unavailable or popup blocked */}
        {windowModes.pipNotice && (
          <div className="w-full max-w-2xl mx-auto mb-3 p-3 rounded-xl bg-amber-500/15 border border-amber-500/35 text-xs flex items-center justify-between gap-2 backdrop-blur-md">
            <span>{windowModes.pipNotice}</span>
            <button
              type="button"
              onClick={windowModes.clearPipNotice}
              aria-label={tr(settings.language, 'close')}
              className="p-1 rounded hover:bg-white/10 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Timer View (Always mounted in DND or when activeNav === 'timer' or inside active Study Room) */}
        {(activeNav === 'timer' || isDndActive || (activeNav === 'room' && isRoomMode)) && (
          <div className="w-full space-y-4">
            <TimerDisplay
              settings={settings}
              windowMode={windowModes.windowMode}
              effectiveWindowMode={windowModes.effectiveMode}
              boxLayout={windowModes.activeBoxLayout}
              fullscreenIdle={windowModes.fullscreenIdle}
              onChangeWindowMode={windowModes.setWindowMode}
              onUpdateBoxLayout={(patch) => windowModes.updateBoxLayout(patch)}
              onResetBoxLayout={() => windowModes.resetBoxLayout()}
              mode={activeMode}
              sessionCount={activeSessionCount}
              isRunning={activeIsRunning}
              displayMs={activeDisplayMs}
              progress={activeProgress}
              isRoomMode={isRoomMode}
              canControlTimer={canControlRoomTimer}
              currentTask={currentTask}
              subjects={subjects}
              selectedSubjectId={selectedSubjectId}
              onSelectSubject={setSelectedSubjectId}
              totalFocusedMinutes={totalFocusedMinutes}
              isDndActive={isDndActive}
              minimalMode={minimalMode}
              onToggleMinimal={() => setMinimalMode((m) => !m)}
              onToggleDnd={() => updateDnd({ enabled: !settings.dnd.enabled })}
              onStartPause={handleStartPause}
              onReset={handleReset}
              onSkip={handleSkip}
              onSwitchMode={handleSwitchMode}
              onFinishFlowtime={soloTimer.finishFlowtime}
              onLogDistraction={() => {
                setSessionDistractions((d) => d + 1);
                setDistractionFeedback(tr(settings.language, 'distractionLogged'));
                setTimeout(() => setDistractionFeedback(null), 3000);
              }}
              distractionFeedback={distractionFeedback}
            />

            {/* Unified Music Panel stays accessible in DND, hidden in Minimal/Compact/Widget/FS-Idle */}
            {!minimalMode && !isCompactMode && !isWidgetMode && !hideChromeForFs && (
              <MusicPanel
                settings={settings}
                isDndActive={isDndActive}
                isOnline={isOnline}
                audio={audio}
                onUpdateSettings={updateSettings}
              />
            )}

            {showOnboarding && !hideGlobalChrome && !isCompactMode && activeNav === 'timer' && (
              <OnboardingTipCard
                lang={settings.language}
                onSelectLanguage={(language) =>
                  updateSettings({ language, languageChosenManually: true })
                }
                onDismiss={() => {
                  setOnboarded();
                  setShowOnboarding(false);
                }}
                onOpenThemes={() => setSettingsTab('appearance')}
              />
            )}
          </div>
        )}

        {/* Tasks & Weekly Planner View */}
        {!hideGlobalChrome && !isCompactMode && activeNav === 'tasks' && (
          <TasksAndPlanner
            lang={settings.language}
            tasks={tasks}
            currentTaskId={currentTaskId}
            subjects={subjects}
            exams={exams}
            onSetCurrentTask={setCurrentTaskId}
            onAddTask={(t) => {
              const next: TodoTask[] = [
                {
                  ...t,
                  id: `task-${Date.now()}`,
                  completed: false,
                  completedPomodoros: 0,
                  createdAt: Date.now(),
                },
                ...tasks,
              ];
              setTasks(next);
              saveTasks(next);
            }}
            onUpdateTask={(id, patch) => {
              const next = tasks.map((t) => (t.id === id ? { ...t, ...patch } : t));
              setTasks(next);
              saveTasks(next);
            }}
            onDeleteTask={(id) => {
              const next = tasks.filter((t) => t.id !== id);
              setTasks(next);
              saveTasks(next);
              if (currentTaskId === id) setCurrentTaskId(null);
            }}
            onReorderTasks={(next) => {
              setTasks(next);
              saveTasks(next);
            }}
            onAddExam={(exam) => {
              const next = [...exams, { ...exam, id: `exam-${Date.now()}` }];
              setExams(next);
              saveExams(next);
            }}
            onDeleteExam={(id) => {
              const next = exams.filter((e) => e.id !== id);
              setExams(next);
              saveExams(next);
            }}
          />
        )}

        {/* Stats & Badges View */}
        {!hideGlobalChrome && !isCompactMode && activeNav === 'stats' && (
          <StatsView
            sessions={sessions}
            subjects={subjects}
            dailyGoalMinutes={settings.dailyGoalMinutes}
            lang={settings.language}
            onUpdateDailyGoal={(mins) => updateSettings({ dailyGoalMinutes: mins })}
          />
        )}

        {/* Study Room View */}
        {!hideGlobalChrome && !isCompactMode && activeNav === 'room' && (
          <div className={isRoomMode ? 'mt-5' : ''}>
            <StudyRoomPanel
              settings={settings}
              isOnline={isOnline}
              isDndActive={isDndActive}
              initialRoomCode={initialRoomCode}
              currentTaskTitle={currentTask?.title || ''}
              room={studyRoom.room}
              memberId={studyRoom.memberId}
              isHost={studyRoom.isHost}
              reconnecting={studyRoom.reconnecting}
              waitingApproval={studyRoom.waitingApproval}
              errorMsg={studyRoom.errorMsg}
              cheers={studyRoom.cheers}
              alerts={studyRoom.alerts}
              goalCelebration={studyRoom.goalCelebration}
              mutedChatUserIds={studyRoom.mutedChatUserIds}
              chatMutedLocally={studyRoom.chatMutedLocally}
              onClearError={studyRoom.clearError}
              onToggleChatMutedLocally={studyRoom.setChatMutedLocally}
              onToggleMuteMember={studyRoom.toggleMuteMemberLocally}
              onCreateRoom={studyRoom.createRoom}
              onJoinRoom={studyRoom.joinRoom}
              onLeaveRoom={studyRoom.leaveRoom}
              onUpdateMemberState={studyRoom.updateMemberState}
              onSendChat={studyRoom.sendChat}
              onSendCheer={studyRoom.sendCheer}
              onReportMessage={studyRoom.reportMessage}
              onHostAction={studyRoom.hostAction}
            />
          </div>
        )}
      </main>

      {/* Quiet Footer Metadata (Offline / Shortcuts) */}
      {!hideGlobalChrome && !isCompactMode && (
        <footer className="hidden md:flex items-center justify-between px-8 py-3 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            {!isOnline && <WifiOff className="w-3.5 h-3.5 text-amber-500" />}
            <span>
              {isOnline
                ? `${tr(settings.language, 'onlineMode')} · ${tr(settings.language, 'worksOffline')}`
                : `${tr(settings.language, 'offlineMode')} · ${tr(settings.language, 'worksOffline')}`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowShortcuts(true)}
            className="flex items-center gap-1 hover:underline"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>{tr(settings.language, 'shortcuts')} (?)</span>
          </button>
        </footer>
      )}

      {/* Mobile Bottom Navigation Bar (<= 56px height) */}
      {!hideGlobalChrome && !isCompactMode && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 backdrop-blur-lg bg-white/90 dark:bg-slate-950/90 border-t border-slate-900/10 dark:border-white/10 grid grid-cols-4"
        >
          {(
            [
              ['timer', Clock, tr(settings.language, 'navTimer')],
              ['tasks', CheckSquare, tr(settings.language, 'navTasks')],
              ['stats', BarChart3, tr(settings.language, 'navStats')],
              ['room', Users, tr(settings.language, 'navRooms')],
            ] as [NavTab, typeof Clock, string][]
          ).map(([id, Icon, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveNav(id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                activeNav === id ? 'font-bold' : 'text-slate-500 dark:text-slate-400'
              }`}
              style={activeNav === id ? { color: 'var(--fn-accent)' } : undefined}
            >
              <Icon className="w-5 h-5" />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      )}

      {/* Picture-in-Picture / Floating Mini Window Portal */}
      {windowModes.pipContainer &&
        createPortal(
          <MiniTimerWindow
            lang={settings.language}
            mode={activeMode}
            displayMs={activeDisplayMs}
            progress={activeProgress}
            isRunning={activeIsRunning}
            isDndActive={isDndActive}
            isRoomMode={isRoomMode}
            musicPlaying={audio.isPlaying}
            musicTitle={audio.nowPlaying.title}
            onStartPause={handleStartPause}
            onSkip={handleSkip}
            onToggleMusic={audio.togglePlay}
            onReturnMain={() => {
              windowModes.closePipWindow();
              windowModes.setWindowMode('normal');
              window.focus();
            }}
          />,
          windowModes.pipContainer
        )}

      {/* Modals & Toasts */}
      {settingsTab && (
        <SettingsModal
          initialTab={settingsTab}
          settings={settings}
          subjects={subjects}
          customPresets={customPresets}
          windowMode={windowModes.windowMode}
          onChangeWindowMode={windowModes.setWindowMode}
          isInstallable={isInstallable}
          isInstalled={isInstalled}
          isIOS={isIOS}
          onInstallApp={install}
          onUpdateSettings={updateSettings}
          onUpdateSubjects={(next) => {
            setSubjects(next);
            saveSubjects(next);
          }}
          onSaveCustomPreset={(name) => {
            const next: CustomThemePreset[] = [
              ...customPresets,
              {
                id: `cp-${Date.now()}`,
                name,
                themePreset: settings.themePreset,
                colorMode: settings.colorMode,
                accentColor: settings.accentColor,
                customColors: settings.customTheme,
                uiFont: settings.uiFont,
                timerFont: settings.timerFont,
                glassmorphism: settings.glassmorphism,
                buttonStyle: settings.buttonStyle,
                timerPosition: settings.timerPosition,
              },
            ];
            setCustomPresets(next);
            saveCustomPresets(next);
          }}
          onApplyCustomPreset={(cp) =>
            updateSettings({
              themePreset: cp.themePreset,
              colorMode: cp.colorMode,
              accentColor: cp.accentColor,
              ...(cp.customColors ? { customTheme: cp.customColors } : {}),
              uiFont: cp.uiFont,
              timerFont: cp.timerFont,
              glassmorphism: cp.glassmorphism,
              buttonStyle: cp.buttonStyle,
              timerPosition: cp.timerPosition,
            })
          }
          onDeleteCustomPreset={(id) => {
            const next = customPresets.filter((p) => p.id !== id);
            setCustomPresets(next);
            saveCustomPresets(next);
          }}
          onDataImported={() => {
            setSettings(loadSettings());
            setTasks(loadTasks());
            setSubjects(loadSubjects());
            setExams(loadExams());
            setSessions(loadSessions());
            setCustomPresets(loadCustomPresets());
          }}
          onClose={() => setSettingsTab(null)}
        />
      )}

      {strictPendingAction && (
        <StrictConfirmModal
          lang={settings.language}
          requireTypedPhrase={isDndActive && settings.dnd.strictFocusMode}
          actionLabel={strictPendingAction.label}
          onConfirm={() => {
            strictPendingAction.run();
            setStrictPendingAction(null);
          }}
          onCancel={() => setStrictPendingAction(null)}
        />
      )}

      {pendingNoteSessionId && (
        <SessionNoteModal
          lang={settings.language}
          durationMinutes={pendingNoteSessionId.mins}
          onSave={(note) => {
            if (note) {
              setSessions((prev) => {
                const next = prev.map((s) =>
                  s.id === pendingNoteSessionId.id ? { ...s, note } : s
                );
                saveSessions(next);
                return next;
              });
            }
            setPendingNoteSessionId(null);
          }}
          onSkip={() => setPendingNoteSessionId(null)}
        />
      )}

      {showShortcuts && (
        <ShortcutsModal lang={settings.language} onClose={() => setShowShortcuts(false)} />
      )}

      {needRefresh && (
        <UpdatePromptToast
          lang={settings.language}
          onRefresh={applyUpdate}
          onDismiss={dismissUpdate}
        />
      )}
    </div>
  );
}
