export type TimerMode = 'pomodoro' | 'shortBreak' | 'longBreak' | 'flowtime';

export type StudyTechnique = '25/5' | '50/10' | '90/20' | '52/17' | 'custom' | 'flowtime';

export type AlarmSoundId = 'chime' | 'crystal' | 'gong' | 'marimba' | 'pulse';

export type Language =
  | 'en'
  | 'hi'
  | 'mr'
  | 'gu'
  | 'bn'
  | 'ta'
  | 'te'
  | 'kn'
  | 'ml'
  | 'pa'
  | 'ur'
  | 'es'
  | 'fr'
  | 'de'
  | 'pt'
  | 'ar'
  | 'ja'
  | 'ko'
  | 'zh-CN'
  | 'ru'
  | 'id';

export type WindowMode = 'normal' | 'fullscreen' | 'compact' | 'pip' | 'widget';

export type TimerBoxShape = 'rounded' | 'circle' | 'pill' | 'square' | 'none';
export type TimerBoxBorder = 'solid' | 'dashed' | 'glow' | 'none';
export type ProgressStyle = 'ring' | 'bar' | 'dots' | 'none';

export interface TimerBoxLayout {
  scale: number; // 0.7 - 1.4
  xPercent: number; // 0 - 100 or 50 for center
  yPercent: number; // 0 - 100 or 50 for center
  isCustomPositioned: boolean;
  shape: TimerBoxShape;
  transparency: number; // 0 - 100 (card opacity %)
  borderStyle: TimerBoxBorder;
  shadow: 'none' | 'soft' | 'deep';
  blur: number; // 0 - 24
  progressStyle: ProgressStyle;
}

export type ThemePresetId =
  // Light
  | 'light-paper'
  | 'light-cream'
  | 'light-sky'
  | 'light-mint'
  | 'light-peach'
  | 'light-lavender'
  // Dark
  | 'dark-midnight'
  | 'dark-charcoal'
  | 'dark-deep-ocean'
  | 'dark-forest-night'
  | 'dark-wine'
  | 'dark-espresso'
  // Aesthetic
  | 'aes-sakura'
  | 'aes-lofi-purple'
  | 'aes-sunset-glow'
  | 'aes-vaporwave'
  | 'aes-matcha'
  | 'aes-aurora'
  | 'aes-coffee-shop'
  | 'aes-cotton-candy'
  // Contrast / Accessible
  | 'acc-hc-dark'
  | 'acc-hc-light'
  | 'acc-colorblind'
  | 'acc-dyslexia'
  | 'custom';

export interface CustomThemeColors {
  backgroundTint: string;
  cardColor: string;
  textColor: string;
  accentColor: string;
  buttonColor: string;
  timerColor: string;
  isDark: boolean;
}

export interface ThemeScheduleSettings {
  mode: 'manual' | 'system' | 'time';
  dayStart: string; // HH:MM
  nightStart: string; // HH:MM
  dayPreset: ThemePresetId;
  nightPreset: ThemePresetId;
}

export type FontId =
  | 'sans'
  | 'rounded'
  | 'mono'
  | 'serif'
  | 'handwritten'
  | 'display'
  | 'pixel'
  | 'thin';

export type ColorMode = 'light' | 'dark' | 'auto';
export type TimerPosition = 'center' | 'top' | 'bottom' | 'left' | 'right';
export type ButtonStyle = 'rounded' | 'square' | 'minimal';

export type BuiltinBgId =
  | 'sunset-city'
  | 'starry-night'
  | 'rainy-window'
  | 'cozy-cafe'
  | 'forest-mist'
  | 'ocean-waves'
  | 'lofi-dusk'
  | 'snowfall'
  | 'cherry-blossom'
  | 'northern-lights'
  | 'desert-dunes'
  | 'minimal-pastel'
  | 'library-study'
  | 'dawn-horizon';

export type BackgroundType = 'builtin' | 'solid' | 'gradient' | 'uploaded-image' | 'image-url' | 'uploaded-video';

export interface BackgroundSettings {
  type: BackgroundType;
  builtinId: BuiltinBgId;
  solidColor: string;
  gradientColors: [string, string, string];
  gradientUseThree: boolean;
  gradientAngle: number;
  uploadedMediaId: string | null;
  imageUrl: string;
  blur: number;
  brightness: number;
  overlayColor: string;
  overlayOpacity: number;
  fit: 'cover' | 'contain' | 'center';
  particlesEnabled: boolean;
}

export interface DndSettings {
  enabled: boolean;
  allowSessionEndAlarm: boolean;
  autoDuringPomodoro: boolean;
  scheduleEnabled: boolean;
  scheduleStart: string;
  scheduleEnd: string;
  strictFocusMode: boolean;
}

export interface SubjectTag {
  id: string;
  name: string;
  color: string;
}

export interface TodoTask {
  id: string;
  title: string;
  completed: boolean;
  estimatedPomodoros: number;
  completedPomodoros: number;
  subjectId: string | null;
  scheduledDay?: string;
  createdAt: number;
}

export interface ExamCountdown {
  id: string;
  name: string;
  date: string;
  subjectId?: string | null;
}

export interface FocusSessionRecord {
  id: string;
  timestamp: number;
  dateKey: string;
  hour: number;
  durationMinutes: number;
  mode: 'pomodoro' | 'flowtime';
  subjectId: string | null;
  taskTitle?: string;
  note?: string;
  distractions: number;
}

export interface CustomThemePreset {
  id: string;
  name: string;
  themePreset: ThemePresetId;
  colorMode: ColorMode;
  accentColor: string;
  customColors?: CustomThemeColors;
  uiFont: FontId;
  timerFont: FontId;
  glassmorphism: boolean;
  buttonStyle: ButtonStyle;
  timerPosition: TimerPosition;
}

export interface AmbientMixState {
  [soundId: string]: {
    enabled: boolean;
    volume: number;
  };
}

export type MusicSourceType = 'spotify' | 'local' | 'youtube' | 'ambient';

export interface LocalTrackMeta {
  id: string;
  sourceKind: 'indexeddb' | 'fs-handle';
  name: string;
  title: string;
  artist: string;
  album: string;
  coverDataUrl?: string;
  sizeBytes?: number;
  mimeType?: string;
  folderHandleId?: string;
  filePath?: string;
}

export interface WindowModePreferences {
  rememberWindowMode: boolean;
  lastWindowMode: WindowMode;
  openMiniOnStart: boolean;
  autoMiniOnTabLeave: boolean;
  fullscreenAutoHideControls: boolean;
  layoutsByMode: Record<WindowMode, TimerBoxLayout>;
}

export interface AppSettings {
  language: Language;
  languageChosenManually: boolean;
  technique: StudyTechnique;
  pomodoroMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakInterval: number;
  autoStartNext: boolean;
  autoStartBreaks: boolean;
  strictMode: boolean;
  alarmSound: AlarmSoundId;
  alarmVolume: number;
  browserNotifications: boolean;
  dailyGoalMinutes: number;
  showQuotes: boolean;
  showAmbientClock: boolean;
  clock24h: boolean;
  showSeconds: boolean;
  progressStyle: ProgressStyle;
  reducedMotion: boolean;
  // Appearance & Themes
  themePreset: ThemePresetId;
  colorMode: ColorMode;
  accentColor: string;
  autoPickAccentFromBg: boolean;
  customTheme: CustomThemeColors;
  themeSchedule: ThemeScheduleSettings;
  uiFont: FontId;
  timerFont: FontId;
  uiFontSize: number;
  timerSize: number;
  timerPosition: TimerPosition;
  glassmorphism: boolean;
  buttonStyle: ButtonStyle;
  background: BackgroundSettings;
  windowPrefs: WindowModePreferences;
  // DND
  dnd: DndSettings;
  // Music & Unified Audio
  activeMusicSource: MusicSourceType;
  pauseMusicOnBreak: boolean;
  duckMusicOnBreak: boolean;
  musicVolume: number;
  ambientOverlayEnabled: boolean;
  ambientMix: AmbientMixState;
  embedMediaUrl: string;
  youtubeUrl: string;
}

export interface StoredMediaItem {
  id: string;
  kind: 'image' | 'video' | 'audio';
  name: string;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
  createdAt: number;
}

export type BadgeId =
  | 'first-pomodoro'
  | 'streak-7'
  | 'hours-100'
  | 'early-bird'
  | 'night-owl'
  | 'deep-worker'
  | 'distraction-fighter';

export interface BadgeDef {
  id: BadgeId;
  titleKey: string;
  descKey: string;
  icon: string;
}

export type MemberStatus = 'Focusing' | 'On break' | 'Away' | 'DND';

export interface RoomMember {
  id: string;
  nickname: string;
  avatarEmoji: string;
  avatarColor: string;
  status: MemberStatus;
  currentTask: string;
  focusedMinutes: number;
  pomodorosCompleted: number;
  isHost: boolean;
  joinedAt: number;
}

export interface RoomTimerState {
  mode: 'pomodoro' | 'shortBreak' | 'longBreak';
  pomodoroMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakInterval: number;
  sessionCount: number;
  isRunning: boolean;
  endTime: number | null;
  remainingMsOnPause: number;
  updatedAt: number;
}

export interface RoomChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderEmoji: string;
  text: string;
  isPreset?: boolean;
  createdAt: number;
}

export interface PendingJoinRequest {
  id: string;
  nickname: string;
  avatarEmoji: string;
  avatarColor: string;
  requestedAt: number;
}

export interface StudyRoomState {
  code: string;
  name: string;
  goalMinutes: number;
  totalFocusedMinutes: number;
  capacity: number;
  locked: boolean;
  hasPassword: boolean;
  requireApproval: boolean;
  anyoneCanControl: boolean;
  chatDuringFocus: boolean;
  hostId: string;
  timer: RoomTimerState;
  members: RoomMember[];
  pendingRequests: PendingJoinRequest[];
  messages: RoomChatMessage[];
  lastActivityAt: number;
}
