import {
  AppSettings,
  CustomThemePreset,
  ExamCountdown,
  FocusSessionRecord,
  SubjectTag,
  TimerBoxLayout,
  TodoTask,
  WindowMode,
} from '../types';
import { detectBrowserLanguage } from '../i18n';

const KEYS = {
  settings: 'focusnest_settings_v3',
  tasks: 'focusnest_tasks_v2',
  subjects: 'focusnest_subjects_v2',
  exams: 'focusnest_exams_v2',
  sessions: 'focusnest_sessions_v2',
  presets: 'focusnest_presets_v2',
  onboarded: 'focusnest_onboarded_v2',
  roomTermsAccepted: 'focusnest_room_terms_v1',
};

export const DEFAULT_SUBJECTS: SubjectTag[] = [
  { id: 'math', name: 'Mathematics', color: '#38bdf8' },
  { id: 'coding', name: 'Coding', color: '#10b981' },
  { id: 'reading', name: 'Reading', color: '#f59e0b' },
  { id: 'science', name: 'Science', color: '#a78bfa' },
  { id: 'writing', name: 'Writing', color: '#fb7185' },
];

export const DEFAULT_BOX_LAYOUT: TimerBoxLayout = {
  scale: 1,
  xPercent: 50,
  yPercent: 50,
  isCustomPositioned: false,
  shape: 'rounded',
  transparency: 82,
  borderStyle: 'solid',
  shadow: 'soft',
  blur: 16,
  progressStyle: 'ring',
};

export const DEFAULT_LAYOUTS_BY_MODE: Record<WindowMode, TimerBoxLayout> = {
  normal: { ...DEFAULT_BOX_LAYOUT },
  fullscreen: { ...DEFAULT_BOX_LAYOUT, scale: 1.15, transparency: 65, blur: 20 },
  compact: { ...DEFAULT_BOX_LAYOUT, scale: 0.9, progressStyle: 'bar', transparency: 88 },
  pip: { ...DEFAULT_BOX_LAYOUT, scale: 0.85, progressStyle: 'bar', transparency: 95 },
  widget: { ...DEFAULT_BOX_LAYOUT, scale: 1.2, shape: 'none', borderStyle: 'none', shadow: 'none', progressStyle: 'dots' },
};

export const DEFAULT_SETTINGS: AppSettings = {
  language: detectBrowserLanguage(),
  languageChosenManually: false,
  technique: '25/5',
  pomodoroMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  longBreakInterval: 4,
  autoStartNext: false,
  autoStartBreaks: false,
  strictMode: false,
  alarmSound: 'chime',
  alarmVolume: 0.75,
  browserNotifications: false,
  dailyGoalMinutes: 120,
  showQuotes: true,
  showAmbientClock: true,
  clock24h: false,
  showSeconds: true,
  progressStyle: 'ring',
  reducedMotion: false,
  themePreset: 'dark-midnight',
  colorMode: 'dark',
  accentColor: '#38bdf8',
  autoPickAccentFromBg: false,
  customTheme: {
    backgroundTint: '#090d1f',
    cardColor: '#0f172a',
    textColor: '#f8fafc',
    accentColor: '#38bdf8',
    buttonColor: '#38bdf8',
    timerColor: '#f8fafc',
    isDark: true,
  },
  themeSchedule: {
    mode: 'manual',
    dayStart: '07:00',
    nightStart: '19:00',
    dayPreset: 'light-paper',
    nightPreset: 'dark-midnight',
  },
  uiFont: 'sans',
  timerFont: 'mono',
  uiFontSize: 15,
  timerSize: 3,
  timerPosition: 'center',
  glassmorphism: true,
  buttonStyle: 'rounded',
  background: {
    type: 'builtin',
    builtinId: 'starry-night',
    solidColor: '#0f172a',
    gradientColors: ['#0f172a', '#1e1b4b', '#312e81'],
    gradientUseThree: true,
    gradientAngle: 135,
    uploadedMediaId: null,
    imageUrl: '',
    blur: 0,
    brightness: 90,
    overlayColor: '#000000',
    overlayOpacity: 0.25,
    fit: 'cover',
    particlesEnabled: true,
  },
  windowPrefs: {
    rememberWindowMode: true,
    lastWindowMode: 'normal',
    openMiniOnStart: false,
    autoMiniOnTabLeave: false,
    fullscreenAutoHideControls: true,
    layoutsByMode: DEFAULT_LAYOUTS_BY_MODE,
  },
  dnd: {
    enabled: false,
    allowSessionEndAlarm: true,
    autoDuringPomodoro: false,
    scheduleEnabled: false,
    scheduleStart: '18:00',
    scheduleEnd: '21:00',
    strictFocusMode: false,
  },
  activeMusicSource: 'ambient',
  pauseMusicOnBreak: false,
  duckMusicOnBreak: true,
  musicVolume: 0.7,
  ambientOverlayEnabled: false,
  ambientMix: {},
  embedMediaUrl: '',
  youtubeUrl: '',
};

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadSettings(): AppSettings {
  const parsed = safeParse<Partial<AppSettings>>(
    localStorage.getItem(KEYS.settings) || localStorage.getItem('focusnest_settings_v2'),
    {}
  );
  const layoutsByMode: Record<WindowMode, TimerBoxLayout> = {
    normal: { ...DEFAULT_LAYOUTS_BY_MODE.normal, ...(parsed.windowPrefs?.layoutsByMode?.normal || {}) },
    fullscreen: { ...DEFAULT_LAYOUTS_BY_MODE.fullscreen, ...(parsed.windowPrefs?.layoutsByMode?.fullscreen || {}) },
    compact: { ...DEFAULT_LAYOUTS_BY_MODE.compact, ...(parsed.windowPrefs?.layoutsByMode?.compact || {}) },
    pip: { ...DEFAULT_LAYOUTS_BY_MODE.pip, ...(parsed.windowPrefs?.layoutsByMode?.pip || {}) },
    widget: { ...DEFAULT_LAYOUTS_BY_MODE.widget, ...(parsed.windowPrefs?.layoutsByMode?.widget || {}) },
  };
  return {
    ...DEFAULT_SETTINGS,
    ...parsed,
    language: parsed.languageChosenManually ? (parsed.language || DEFAULT_SETTINGS.language) : detectBrowserLanguage(),
    background: { ...DEFAULT_SETTINGS.background, ...(parsed.background || {}) },
    dnd: { ...DEFAULT_SETTINGS.dnd, ...(parsed.dnd || {}) },
    ambientMix: { ...DEFAULT_SETTINGS.ambientMix, ...(parsed.ambientMix || {}) },
    customTheme: { ...DEFAULT_SETTINGS.customTheme, ...(parsed.customTheme || {}) },
    themeSchedule: { ...DEFAULT_SETTINGS.themeSchedule, ...(parsed.themeSchedule || {}) },
    windowPrefs: {
      ...DEFAULT_SETTINGS.windowPrefs,
      ...(parsed.windowPrefs || {}),
      layoutsByMode,
    },
  };
}

export function saveSettings(settings: AppSettings) {
  localStorage.setItem(KEYS.settings, JSON.stringify(settings));
}

export function loadTasks(): TodoTask[] {
  return safeParse<TodoTask[]>(localStorage.getItem(KEYS.tasks), []);
}

export function saveTasks(tasks: TodoTask[]) {
  localStorage.setItem(KEYS.tasks, JSON.stringify(tasks));
}

export function loadSubjects(): SubjectTag[] {
  return safeParse<SubjectTag[]>(localStorage.getItem(KEYS.subjects), DEFAULT_SUBJECTS);
}

export function saveSubjects(subjects: SubjectTag[]) {
  localStorage.setItem(KEYS.subjects, JSON.stringify(subjects));
}

export function loadExams(): ExamCountdown[] {
  return safeParse<ExamCountdown[]>(localStorage.getItem(KEYS.exams), []);
}

export function saveExams(exams: ExamCountdown[]) {
  localStorage.setItem(KEYS.exams, JSON.stringify(exams));
}

export function loadSessions(): FocusSessionRecord[] {
  return safeParse<FocusSessionRecord[]>(localStorage.getItem(KEYS.sessions), []);
}

export function saveSessions(sessions: FocusSessionRecord[]) {
  localStorage.setItem(KEYS.sessions, JSON.stringify(sessions));
}

export function loadCustomPresets(): CustomThemePreset[] {
  return safeParse<CustomThemePreset[]>(localStorage.getItem(KEYS.presets), []);
}

export function saveCustomPresets(presets: CustomThemePreset[]) {
  localStorage.setItem(KEYS.presets, JSON.stringify(presets));
}

export function isOnboarded(): boolean {
  return localStorage.getItem(KEYS.onboarded) === '1';
}

export function setOnboarded() {
  localStorage.setItem(KEYS.onboarded, '1');
}

export function isRoomTermsAccepted(): boolean {
  return localStorage.getItem(KEYS.roomTermsAccepted) === '1';
}

export function setRoomTermsAccepted() {
  localStorage.setItem(KEYS.roomTermsAccepted, '1');
}

export function exportAllPersonalData(): string {
  return JSON.stringify(
    {
      version: 3,
      exportedAt: new Date().toISOString(),
      settings: loadSettings(),
      tasks: loadTasks(),
      subjects: loadSubjects(),
      exams: loadExams(),
      sessions: loadSessions(),
      customPresets: loadCustomPresets(),
    },
    null,
    2
  );
}

export function importAllPersonalData(jsonText: string): { ok: boolean; error?: string } {
  try {
    const data = JSON.parse(jsonText);
    if (!data || typeof data !== 'object') {
      return { ok: false, error: 'Invalid JSON backup structure.' };
    }
    if (data.settings && typeof data.settings === 'object') {
      saveSettings({
        ...DEFAULT_SETTINGS,
        ...data.settings,
        background: { ...DEFAULT_SETTINGS.background, ...(data.settings.background || {}) },
        dnd: { ...DEFAULT_SETTINGS.dnd, ...(data.settings.dnd || {}) },
        customTheme: { ...DEFAULT_SETTINGS.customTheme, ...(data.settings.customTheme || {}) },
        themeSchedule: { ...DEFAULT_SETTINGS.themeSchedule, ...(data.settings.themeSchedule || {}) },
      });
    }
    if (Array.isArray(data.tasks)) saveTasks(data.tasks);
    if (Array.isArray(data.subjects)) saveSubjects(data.subjects);
    if (Array.isArray(data.exams)) saveExams(data.exams);
    if (Array.isArray(data.sessions)) saveSessions(data.sessions);
    if (Array.isArray(data.customPresets)) saveCustomPresets(data.customPresets);
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not parse JSON file.' };
  }
}

export function exportSessionsAsCsv(sessions: FocusSessionRecord[], subjects: SubjectTag[]) {
  const header = ['Date', 'Time', 'Mode', 'Duration (min)', 'Subject', 'Task', 'Distractions', 'Note'];
  const rows = sessions.map((s) => {
    const subj = subjects.find((x) => x.id === s.subjectId)?.name || 'General';
    const timeStr = new Date(s.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const escape = (v: string) => `"${String(v || '').replace(/"/g, '""')}"`;
    return [
      s.dateKey,
      timeStr,
      s.mode,
      String(s.durationMinutes),
      escape(subj),
      escape(s.taskTitle || ''),
      String(s.distractions || 0),
      escape(s.note || ''),
    ].join(',');
  });
  const csv = [header.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `focusnest-study-history-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
