export interface TranslationDictionary {
  // Navigation & App
  appName: string;
  navTimer: string;
  navTasks: string;
  navStats: string;
  navRooms: string;
  settings: string;
  installApp: string;
  updateReady: string;
  refreshUpdate: string;
  shortcuts: string;
  worksOffline: string;
  offlineMode: string;
  onlineMode: string;

  // Timer & Modes
  pomodoro: string;
  shortBreak: string;
  longBreak: string;
  flowtime: string;
  start: string;
  pause: string;
  reset: string;
  skip: string;
  finishSession: string;
  sessionOf: string;
  flowtimeSubtitle: string;
  syncedRoom: string;
  currentTask: string;
  noTaskSelected: string;
  generalSubject: string;
  totalFocusedHours: string;
  gotDistracted: string;
  distractionLogged: string;
  minimalMode: string;
  exitMinimal: string;
  fullscreen: string;

  // DND & Strict
  dnd: string;
  dndOn: string;
  dndTip: string;
  panicExit: string;
  strictPromptTitle: string;
  strictPromptDesc: string;
  strictSimpleDesc: string;
  confirm: string;
  cancel: string;
  close: string;

  // Session Complete & Onboarding
  sessionCompleteTitle: string;
  sessionRecorded: string;
  sessionNotePlaceholder: string;
  saveNote: string;
  welcomeTitle: string;
  welcomeDesc: string;
  chooseLanguage: string;
  exploreThemes: string;
  getStarted: string;

  // Break Suggestions
  breakSuggestion: string;
  breakEyesTitle: string;
  breakEyesDesc: string;
  breakWaterTitle: string;
  breakWaterDesc: string;
  breakStretchTitle: string;
  breakStretchDesc: string;
  breakBreathTitle: string;
  breakBreathDesc: string;

  // Window Modes
  windowModeLabel: string;
  winNormal: string;
  winFullscreen: string;
  winCompact: string;
  winPip: string;
  winWidget: string;
  pipFallbackNotice: string;

  // Unified Music Panel
  musicTitle: string;
  tabSpotify: string;
  tabDeviceMusic: string;
  tabYoutube: string;
  tabAmbient: string;
  connectSpotify: string;
  disconnectSpotify: string;
  spotifyNeedsOnline: string;
  spotifyPremiumNote: string;
  spotifyNoConfigNote: string;
  addDeviceMusic: string;
  chooseFolder: string;
  uploadFiles: string;
  reauthorizeFolder: string;
  deviceMusicHonestNote: string;
  backgroundAudioNote: string;
  searchLibrary: string;
  mixAmbientOverlay: string;
  pauseOnBreak: string;
  duckOnBreak: string;
  sleepTimerOff: string;
  youtubeOnlineOnly: string;

  // Tasks, Planner & Stats
  tasksTitle: string;
  todoList: string;
  weeklyPlanner: string;
  addTaskPlaceholder: string;
  addBtn: string;
  examCountdown: string;
  statsTitle: string;
  today: string;
  thisWeek: string;
  thisMonth: string;
  streaks: string;
  distractions7d: string;
  dailyGoal: string;
  exportCsv: string;
  shareWeeklyCard: string;

  // Badges
  badgeFirstTitle: string;
  badgeFirstDesc: string;
  badgeStreakTitle: string;
  badgeStreakDesc: string;
  badgeHoursTitle: string;
  badgeHoursDesc: string;
  badgeEarlyTitle: string;
  badgeEarlyDesc: string;
  badgeNightTitle: string;
  badgeNightDesc: string;
  badgeDeepTitle: string;
  badgeDeepDesc: string;
  badgeLaserTitle: string;
  badgeLaserDesc: string;

  // Study Rooms & Chat
  roomsTitle: string;
  roomNeedsInternet: string;
  reconnecting: string;
  createRoom: string;
  joinRoom: string;
  leaveRoom: string;
  cheerBtn: string;
  chatTitle: string;
  chatPausedFocus: string;
  presetFocus: string;
  presetBreak: string;
  presetGoodJob: string;
  presetFiveMin: string;
  presetBrb: string;
  errInvalidCode: string;
  errRoomNotFound: string;
  errNickname: string;
  errChatLinks: string;
  errChatProfanity: string;
}

export type TranslationKey = keyof TranslationDictionary;
