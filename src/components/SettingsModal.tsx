import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Upload,
  Trash2,
  Download,
  Smartphone,
  Volume2,
  Plus,
  Copy,
  Check,
  AlertTriangle,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import {
  AlarmSoundId,
  AppSettings,
  ButtonStyle,
  CustomThemePreset,
  FontId,
  Language,
  ProgressStyle,
  StoredMediaItem,
  StudyTechnique,
  SubjectTag,
  ThemePresetId,
  TimerBoxBorder,
  TimerBoxLayout,
  TimerBoxShape,
  WindowMode,
} from '../types';
import { ALARM_SOUNDS, playAlarmSound } from '../utils/audioEngine';
import { BUILTIN_BACKGROUNDS } from './BackgroundEngine';
import {
  clearAllMediaItems,
  compressImageFile,
  deleteMediaItem,
  formatBytes,
  getMediaStorageUsageBytes,
  listMediaItems,
  saveMediaItem,
} from '../utils/indexedDb';
import {
  FONT_OPTIONS,
  THEME_PRESETS,
  ThemeCategory,
  decodeThemeShareCode,
  encodeThemeShareCode,
  extractAccentFromBlob,
  getContrastRatio,
} from '../utils/themes';
import { DEFAULT_LAYOUTS_BY_MODE, exportAllPersonalData, importAllPersonalData } from '../utils/storage';
import { LANGUAGE_LIST, tr } from '../utils/i18n';
import { getSpotifyRedirectUri } from '../config/spotifyConfig';

export type SettingsTabId =
  | 'timer'
  | 'dnd'
  | 'appearance'
  | 'window'
  | 'backgrounds'
  | 'sounds'
  | 'data'
  | 'about';

interface SettingsModalProps {
  initialTab?: SettingsTabId;
  settings: AppSettings;
  subjects: SubjectTag[];
  customPresets: CustomThemePreset[];
  windowMode: WindowMode;
  onChangeWindowMode: (m: WindowMode) => void;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  onInstallApp: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateSubjects: (next: SubjectTag[]) => void;
  onSaveCustomPreset: (name: string) => void;
  onApplyCustomPreset: (preset: CustomThemePreset) => void;
  onDeleteCustomPreset: (id: string) => void;
  onDataImported: () => void;
  onClose: () => void;
}

const TECHNIQUE_DEFAULTS: Record<StudyTechnique, { p: number; s: number; l: number }> = {
  '25/5': { p: 25, s: 5, l: 15 },
  '50/10': { p: 50, s: 10, l: 20 },
  '90/20': { p: 90, s: 20, l: 30 },
  '52/17': { p: 52, s: 17, l: 25 },
  custom: { p: 25, s: 5, l: 15 },
  flowtime: { p: 25, s: 5, l: 15 },
};

const THEME_CATEGORIES: ThemeCategory[] = ['Light', 'Dark', 'Aesthetic', 'Accessible'];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  initialTab = 'timer',
  settings,
  subjects,
  customPresets,
  windowMode,
  onChangeWindowMode,
  isInstallable,
  isInstalled,
  isIOS,
  onInstallApp,
  onUpdateSettings,
  onUpdateSubjects,
  onSaveCustomPreset,
  onApplyCustomPreset,
  onDeleteCustomPreset,
  onDataImported,
  onClose,
}) => {
  const lang = settings.language;
  const [tab, setTab] = useState<SettingsTabId>(initialTab);
  const [themeCat, setThemeCat] = useState<ThemeCategory>('Dark');
  const [editingLayoutMode, setEditingLayoutMode] = useState<WindowMode>(windowMode);

  const [uploadedMedia, setUploadedMedia] = useState<StoredMediaItem[]>([]);
  const [storageBytes, setStorageBytes] = useState(0);
  const [presetName, setPresetName] = useState('');
  const [newSubjName, setNewSubjName] = useState('');
  const [newSubjColor, setNewSubjColor] = useState('#38bdf8');
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [shareCodeInput, setShareCodeInput] = useState('');
  const [themeFeedback, setThemeFeedback] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const vidInputRef = useRef<HTMLInputElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const themeJsonInputRef = useRef<HTMLInputElement | null>(null);

  const refreshMedia = async () => {
    const imgs = await listMediaItems('image');
    const vids = await listMediaItems('video');
    setUploadedMedia([...imgs, ...vids]);
    setStorageBytes(await getMediaStorageUsageBytes());
  };

  useEffect(() => {
    refreshMedia();
  }, []);

  const handleUploadImageFiles = async (files: FileList | null) => {
    if (!files) return;
    let lastId: string | null = null;
    let pickedAccent: string | null = null;
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      const { blob, mimeType } = await compressImageFile(file);
      const id = `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      await saveMediaItem({
        id,
        kind: 'image',
        name: file.name,
        mimeType,
        sizeBytes: blob.size,
        blob,
        createdAt: Date.now(),
      });
      lastId = id;
      if (settings.autoPickAccentFromBg) {
        pickedAccent = await extractAccentFromBlob(blob);
      }
    }
    await refreshMedia();
    if (lastId) {
      onUpdateSettings({
        ...(pickedAccent ? { accentColor: pickedAccent } : {}),
        background: {
          ...settings.background,
          type: 'uploaded-image',
          uploadedMediaId: lastId,
        },
      });
    }
  };

  const handleUploadVideoFile = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    const file = files[0];
    if (!file.type.startsWith('video/')) return;
    const id = `vid-${Date.now()}`;
    await saveMediaItem({
      id,
      kind: 'video',
      name: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
      blob: file,
      createdAt: Date.now(),
    });
    await refreshMedia();
    onUpdateSettings({
      background: {
        ...settings.background,
        type: 'uploaded-video',
        uploadedMediaId: id,
      },
    });
  };

  const handleExportJson = () => {
    const json = exportAllPersonalData();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `focusnest-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const res = importAllPersonalData(text);
    if (res.ok) {
      setImportStatus('Backup restored successfully!');
      onDataImported();
    } else {
      setImportStatus(res.error || 'Import failed.');
    }
  };

  const updateBoxLayoutForMode = (modeKey: WindowMode, patch: Partial<TimerBoxLayout>) => {
    onUpdateSettings({
      windowPrefs: {
        ...settings.windowPrefs,
        layoutsByMode: {
          ...settings.windowPrefs.layoutsByMode,
          [modeKey]: {
            ...(settings.windowPrefs.layoutsByMode[modeKey] || DEFAULT_LAYOUTS_BY_MODE[modeKey]),
            ...patch,
          },
        },
      },
    });
  };

  const editingBox =
    settings.windowPrefs.layoutsByMode[editingLayoutMode] || DEFAULT_LAYOUTS_BY_MODE[editingLayoutMode];

  // WCAG Contrast calculation for Custom Theme Builder
  const cardTextContrast = getContrastRatio(settings.customTheme.cardColor, settings.customTheme.textColor);
  const timerContrast = getContrastRatio(settings.customTheme.cardColor, settings.customTheme.timerColor);

  // Live Browser Feature-Support Checklist
  const browserSupport = [
    {
      name: 'Spotify Web Playback SDK (EME)',
      ok: typeof navigator !== 'undefined' && 'requestMediaKeySystemAccess' in navigator,
      note: 'Requires Spotify Premium & modern desktop browser',
    },
    {
      name: 'Local Music Folder Access (showDirectoryPicker)',
      ok: typeof window !== 'undefined' && 'showDirectoryPicker' in window,
      note: 'Supported on desktop Chrome/Edge; file picker works everywhere',
    },
    {
      name: 'Always-on-Top Mini Window (Document PiP)',
      ok: typeof window !== 'undefined' && 'documentPictureInPicture' in window,
      note: 'Falls back to pop-up mini window in Firefox/Safari',
    },
    {
      name: 'Lock-Screen Media Keys (Media Session API)',
      ok: typeof navigator !== 'undefined' && 'mediaSession' in navigator,
      note: 'Hardware play/pause & lock screen track card',
    },
    {
      name: 'Keep Screen Awake (Wake Lock API)',
      ok: typeof navigator !== 'undefined' && 'wakeLock' in navigator,
      note: 'Keeps phone/tablet awake in DND & Desk Widget modes',
    },
    {
      name: 'Offline App Cache (Service Worker)',
      ok: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
      note: 'Allows solo mode, fonts, scenes & local audio offline',
    },
  ];

  const tabs: { id: SettingsTabId; label: string }[] = [
    { id: 'timer', label: tr(lang, 'navTimer') },
    { id: 'dnd', label: 'DND' },
    { id: 'appearance', label: 'Themes' },
    { id: 'window', label: tr(lang, 'windowModeLabel') },
    { id: 'backgrounds', label: 'Scenes' },
    { id: 'sounds', label: `${tr(lang, 'chooseLanguage')} & Audio` },
    { id: 'data', label: 'Data & Support' },
    { id: 'about', label: 'About' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-5">
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl text-slate-900 dark:text-slate-100 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-bold">
            {tr(lang, 'appName')} · {tr(lang, 'settings')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr(lang, 'close')}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                tab === t.id ? '' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              style={
                tab === t.id
                  ? { backgroundColor: 'var(--fn-accent)', color: 'var(--fn-accent-fg)' }
                  : undefined
              }
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-sm">
          {/* TAB 1: TIMER & SUBJECTS */}
          {tab === 'timer' && (
            <div className="space-y-5">
              <div>
                <label className="block text-xs font-semibold mb-2">Study Technique Preset</label>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {(['25/5', '50/10', '90/20', '52/17', 'custom', 'flowtime'] as StudyTechnique[]).map((tech) => (
                    <button
                      key={tech}
                      type="button"
                      onClick={() => {
                        const d = TECHNIQUE_DEFAULTS[tech];
                        onUpdateSettings({
                          technique: tech,
                          ...(tech !== 'custom' && tech !== 'flowtime'
                            ? {
                                pomodoroMinutes: d.p,
                                shortBreakMinutes: d.s,
                                longBreakMinutes: d.l,
                              }
                            : {}),
                        });
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                        settings.technique === tech
                          ? 'border-amber-500 bg-amber-500/15'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {tech === 'flowtime' ? tr(lang, 'flowtime') : tech === 'custom' ? 'Custom' : tech}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="text-xs space-y-1">
                  <span className="font-medium">{tr(lang, 'pomodoro')} (min)</span>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    value={settings.pomodoroMinutes}
                    onChange={(e) =>
                      onUpdateSettings({
                        technique: 'custom',
                        pomodoroMinutes: Math.max(1, Number(e.target.value) || 25),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                </label>
                <label className="text-xs space-y-1">
                  <span className="font-medium">{tr(lang, 'shortBreak')}</span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={settings.shortBreakMinutes}
                    onChange={(e) =>
                      onUpdateSettings({
                        technique: 'custom',
                        shortBreakMinutes: Math.max(1, Number(e.target.value) || 5),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                </label>
                <label className="text-xs space-y-1">
                  <span className="font-medium">{tr(lang, 'longBreak')}</span>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={settings.longBreakMinutes}
                    onChange={(e) =>
                      onUpdateSettings({
                        technique: 'custom',
                        longBreakMinutes: Math.max(1, Number(e.target.value) || 15),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                </label>
                <label className="text-xs space-y-1">
                  <span className="font-medium">Long Break Every</span>
                  <input
                    type="number"
                    min={2}
                    max={10}
                    value={settings.longBreakInterval}
                    onChange={(e) =>
                      onUpdateSettings({
                        longBreakInterval: Math.max(2, Math.min(10, Number(e.target.value) || 4)),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.autoStartBreaks}
                    onChange={(e) => onUpdateSettings({ autoStartBreaks: e.target.checked })}
                  />
                  <span>Auto-start breaks</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.autoStartNext}
                    onChange={(e) => onUpdateSettings({ autoStartNext: e.target.checked })}
                  />
                  <span>Auto-start next focus session</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.strictMode}
                    onChange={(e) => onUpdateSettings({ strictMode: e.target.checked })}
                  />
                  <span>Strict mode (confirm reset/skip)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showQuotes}
                    onChange={(e) => onUpdateSettings({ showQuotes: e.target.checked })}
                  />
                  <span>Show study quotes</span>
                </label>
              </div>

              {/* Subject tags manager */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="text-xs font-semibold">Subject Tags</div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newSubjName}
                    onChange={(e) => setNewSubjName(e.target.value)}
                    placeholder="New subject (e.g. Biology)"
                    className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                  <input
                    type="color"
                    value={newSubjColor}
                    onChange={(e) => setNewSubjColor(e.target.value)}
                    className="w-10 h-9 rounded-lg cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newSubjName.trim()) return;
                      onUpdateSubjects([
                        ...subjects,
                        { id: `sub-${Date.now()}`, name: newSubjName.trim(), color: newSubjColor },
                      ]);
                      setNewSubjName('');
                    }}
                    className="px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1"
                    style={{ backgroundColor: 'var(--fn-accent)', color: 'var(--fn-accent-fg)' }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{tr(lang, 'addBtn')}</span>
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {subjects.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                    >
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                      <span>{s.name}</span>
                      <button
                        type="button"
                        onClick={() => onUpdateSubjects(subjects.filter((x) => x.id !== s.id))}
                        className="text-slate-400 hover:text-rose-500 ms-1"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: DO NOT DISTURB */}
          {tab === 'dnd' && (
            <div className="space-y-4 text-xs sm:text-sm">
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs">
                <strong>Note:</strong> {tr(lang, 'dndTip')}
              </div>

              <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                <span>{tr(lang, 'dnd')}</span>
                <input
                  type="checkbox"
                  checked={settings.dnd.enabled}
                  onChange={(e) =>
                    onUpdateSettings({ dnd: { ...settings.dnd, enabled: e.target.checked } })
                  }
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                <span>Auto-enable during Focus, auto-disable on Breaks</span>
                <input
                  type="checkbox"
                  checked={settings.dnd.autoDuringPomodoro}
                  onChange={(e) =>
                    onUpdateSettings({
                      dnd: { ...settings.dnd, autoDuringPomodoro: e.target.checked },
                    })
                  }
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                <span>Allow session-end alarm sound during DND</span>
                <input
                  type="checkbox"
                  checked={settings.dnd.allowSessionEndAlarm}
                  onChange={(e) =>
                    onUpdateSettings({
                      dnd: { ...settings.dnd, allowSessionEndAlarm: e.target.checked },
                    })
                  }
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                <span>Strict Focus Mode (type &ldquo;EXIT FOCUS&rdquo; to pause/reset/skip)</span>
                <input
                  type="checkbox"
                  checked={settings.dnd.strictFocusMode}
                  onChange={(e) =>
                    onUpdateSettings({
                      dnd: { ...settings.dnd, strictFocusMode: e.target.checked },
                    })
                  }
                />
              </label>

              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Daily DND Schedule</span>
                  <input
                    type="checkbox"
                    checked={settings.dnd.scheduleEnabled}
                    onChange={(e) =>
                      onUpdateSettings({
                        dnd: { ...settings.dnd, scheduleEnabled: e.target.checked },
                      })
                    }
                  />
                </label>
                {settings.dnd.scheduleEnabled && (
                  <div className="flex items-center gap-3 text-xs pt-1">
                    <label className="flex items-center gap-1.5">
                      <span>From</span>
                      <input
                        type="time"
                        value={settings.dnd.scheduleStart}
                        onChange={(e) =>
                          onUpdateSettings({
                            dnd: { ...settings.dnd, scheduleStart: e.target.value },
                          })
                        }
                        className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
                      />
                    </label>
                    <label className="flex items-center gap-1.5">
                      <span>To</span>
                      <input
                        type="time"
                        value={settings.dnd.scheduleEnd}
                        onChange={(e) =>
                          onUpdateSettings({
                            dnd: { ...settings.dnd, scheduleEnd: e.target.value },
                          })
                        }
                        className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
                      />
                    </label>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: EXPANDED COLOR THEMES (24 Presets + Custom Builder + Contrast Checker + Schedule + Share Code) */}
          {tab === 'appearance' && (
            <div className="space-y-5 text-xs">
              {/* Category Filter & 24 Theme Presets */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">24 Color Theme Presets</span>
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800">
                    {THEME_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setThemeCat(cat)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium ${
                          themeCat === cat ? 'bg-white dark:bg-slate-700 shadow-sm' : 'opacity-75'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {THEME_PRESETS.filter((p) => p.category === themeCat).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          themePreset: p.id,
                          colorMode: p.isDark ? 'dark' : 'light',
                          accentColor: p.accent,
                          themeSchedule: { ...settings.themeSchedule, mode: 'manual' },
                        })
                      }
                      className={`p-2.5 rounded-xl border text-start flex items-center gap-2 transition-colors ${
                        settings.themePreset === p.id
                          ? 'border-amber-500 bg-amber-500/10 font-semibold'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <span
                        className="w-5 h-5 rounded-full shrink-0 border border-white/30 flex items-center justify-center"
                        style={{ backgroundColor: p.cardColor }}
                      >
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: p.accent }} />
                      </span>
                      <span className="truncate">{p.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Day / Night Theme Schedule */}
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">Day / Night Auto-Theme Schedule</span>
                  <select
                    value={settings.themeSchedule.mode}
                    onChange={(e) =>
                      onUpdateSettings({
                        themeSchedule: {
                          ...settings.themeSchedule,
                          mode: e.target.value as 'manual' | 'system' | 'time',
                        },
                      })
                    }
                    className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent dark:bg-slate-800"
                  >
                    <option value="manual">Manual (Selected preset)</option>
                    <option value="system">Follow System Light/Dark</option>
                    <option value="time">Schedule by Time</option>
                  </select>
                </div>

                {settings.themeSchedule.mode !== 'manual' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    <label className="space-y-1">
                      <span>Day Theme</span>
                      <select
                        value={settings.themeSchedule.dayPreset}
                        onChange={(e) =>
                          onUpdateSettings({
                            themeSchedule: {
                              ...settings.themeSchedule,
                              dayPreset: e.target.value as ThemePresetId,
                            },
                          })
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent dark:bg-slate-800"
                      >
                        {THEME_PRESETS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span>Night Theme</span>
                      <select
                        value={settings.themeSchedule.nightPreset}
                        onChange={(e) =>
                          onUpdateSettings({
                            themeSchedule: {
                              ...settings.themeSchedule,
                              nightPreset: e.target.value as ThemePresetId,
                            },
                          })
                        }
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent dark:bg-slate-800"
                      >
                        {THEME_PRESETS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    {settings.themeSchedule.mode === 'time' && (
                      <>
                        <label className="flex items-center gap-2">
                          <span>Day starts:</span>
                          <input
                            type="time"
                            value={settings.themeSchedule.dayStart}
                            onChange={(e) =>
                              onUpdateSettings({
                                themeSchedule: { ...settings.themeSchedule, dayStart: e.target.value },
                              })
                            }
                            className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
                          />
                        </label>
                        <label className="flex items-center gap-2">
                          <span>Night starts:</span>
                          <input
                            type="time"
                            value={settings.themeSchedule.nightStart}
                            onChange={(e) =>
                              onUpdateSettings({
                                themeSchedule: { ...settings.themeSchedule, nightStart: e.target.value },
                              })
                            }
                            className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent"
                          />
                        </label>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Custom Theme Builder + Contrast Checker + Share Code */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">Custom Theme Builder</span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        themePreset: 'custom',
                        accentColor: settings.customTheme.accentColor,
                        themeSchedule: { ...settings.themeSchedule, mode: 'manual' },
                      })
                    }
                    className={`px-3 py-1 rounded-lg font-semibold ${
                      settings.themePreset === 'custom'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'border border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    {settings.themePreset === 'custom' ? 'Custom Theme Active' : 'Activate Custom Theme'}
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {(
                    [
                      ['backgroundTint', 'Background Tint'],
                      ['cardColor', 'Card Surface'],
                      ['textColor', 'Text Color'],
                      ['accentColor', 'Accent'],
                      ['buttonColor', 'Primary Button'],
                      ['timerColor', 'Timer Digits'],
                    ] as const
                  ).map(([field, label]) => (
                    <label key={field} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-100 dark:bg-slate-800">
                      <span>{label}</span>
                      <input
                        type="color"
                        value={settings.customTheme[field]}
                        onChange={(e) =>
                          onUpdateSettings({
                            themePreset: 'custom',
                            ...(field === 'accentColor' ? { accentColor: e.target.value } : {}),
                            customTheme: { ...settings.customTheme, [field]: e.target.value },
                          })
                        }
                        className="w-7 h-7 rounded cursor-pointer"
                      />
                    </label>
                  ))}
                </div>

                {/* Live Mini Preview & WCAG Contrast Warning */}
                <div
                  className="p-4 rounded-xl border border-white/15 flex items-center justify-between gap-3"
                  style={{
                    backgroundColor: settings.customTheme.cardColor,
                    color: settings.customTheme.textColor,
                  }}
                >
                  <div>
                    <div className="text-[11px] opacity-75">Live Preview</div>
                    <div
                      className="text-2xl font-bold font-timer"
                      style={{ color: settings.customTheme.timerColor }}
                    >
                      25:00
                    </div>
                  </div>
                  <span
                    className="px-3 py-1.5 rounded-full text-xs font-semibold"
                    style={{
                      backgroundColor: settings.customTheme.buttonColor,
                      color:
                        getContrastRatio(settings.customTheme.buttonColor, '#0f172a') >=
                        getContrastRatio(settings.customTheme.buttonColor, '#ffffff')
                          ? '#0f172a'
                          : '#ffffff',
                    }}
                  >
                    {tr(lang, 'start')}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span
                    className={`flex items-center gap-1 font-medium ${
                      cardTextContrast < 4.5 || timerContrast < 4.5 ? 'text-amber-500' : 'text-emerald-500'
                    }`}
                  >
                    {cardTextContrast < 4.5 || timerContrast < 4.5 ? (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    <span>
                      WCAG Contrast: Text {cardTextContrast}:1 · Timer {timerContrast}:1
                      {(cardTextContrast < 4.5 || timerContrast < 4.5) && ' (Low readability! Aim for 4.5:1+)'}
                    </span>
                  </span>

                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.customTheme.isDark}
                      onChange={(e) =>
                        onUpdateSettings({
                          themePreset: 'custom',
                          customTheme: { ...settings.customTheme, isDark: e.target.checked },
                        })
                      }
                    />
                    <span>Dark theme base</span>
                  </label>
                </div>

                {/* Share Code, Link & Theme JSON */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const code = encodeThemeShareCode(settings.customTheme);
                      navigator.clipboard?.writeText(code).then(() => {
                        setCopiedCode(true);
                        setThemeFeedback('Theme share code copied!');
                        setTimeout(() => setCopiedCode(false), 2000);
                      });
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center gap-1"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>Copy Share Code</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const code = encodeURIComponent(encodeThemeShareCode(settings.customTheme));
                      const url = `${window.location.origin}/?theme=${code}`;
                      navigator.clipboard?.writeText(url).then(() => {
                        setThemeFeedback('Shareable theme link copied!');
                      });
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700"
                  >
                    Copy Theme Link
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const blob = new Blob([JSON.stringify(settings.customTheme, null, 2)], {
                        type: 'application/json',
                      });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'focusnest-theme.json';
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700"
                  >
                    Export Theme JSON
                  </button>

                  <input
                    ref={themeJsonInputRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const parsed = JSON.parse(await file.text());
                        if (parsed.cardColor && parsed.textColor && parsed.accentColor) {
                          onUpdateSettings({
                            themePreset: 'custom',
                            accentColor: parsed.accentColor,
                            customTheme: { ...settings.customTheme, ...parsed },
                          });
                          setThemeFeedback('Imported theme JSON!');
                        }
                      } catch {
                        setThemeFeedback('Invalid theme JSON file.');
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => themeJsonInputRef.current?.click()}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700"
                  >
                    Import Theme JSON
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={shareCodeInput}
                    onChange={(e) => setShareCodeInput(e.target.value)}
                    placeholder="Paste FNTH1:... theme share code"
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const decoded = decodeThemeShareCode(shareCodeInput);
                      if (decoded) {
                        onUpdateSettings({
                          themePreset: 'custom',
                          accentColor: decoded.accentColor,
                          customTheme: decoded,
                        });
                        setShareCodeInput('');
                        setThemeFeedback('Applied shared theme!');
                      } else {
                        setThemeFeedback('Invalid theme share code.');
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg font-semibold"
                    style={{ backgroundColor: 'var(--fn-accent)', color: 'var(--fn-accent-fg)' }}
                  >
                    Apply Code
                  </button>
                </div>
                {themeFeedback && <p className="text-emerald-500 font-medium">{themeFeedback}</p>}
              </div>

              {/* Fonts, Sizing & Misc */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold">UI Font (Offline Bundled)</span>
                  <select
                    value={settings.uiFont}
                    onChange={(e) => onUpdateSettings({ uiFont: e.target.value as FontId })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent dark:bg-slate-800"
                  >
                    {FONT_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold">Timer Font (Offline Bundled)</span>
                  <select
                    value={settings.timerFont}
                    onChange={(e) => onUpdateSettings({ timerFont: e.target.value as FontId })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent dark:bg-slate-800"
                  >
                    {FONT_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span>UI Font Size ({settings.uiFontSize}px)</span>
                  <input
                    type="range"
                    min={13}
                    max={18}
                    value={settings.uiFontSize}
                    onChange={(e) => onUpdateSettings({ uiFontSize: Number(e.target.value) })}
                    className="w-full accent-[var(--fn-accent)]"
                  />
                </label>
                <label className="space-y-1">
                  <span>Timer Scale ({settings.timerSize})</span>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    value={settings.timerSize}
                    onChange={(e) => onUpdateSettings({ timerSize: Number(e.target.value) })}
                    className="w-full accent-[var(--fn-accent)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Button Style</span>
                  <select
                    value={settings.buttonStyle}
                    onChange={(e) => onUpdateSettings({ buttonStyle: e.target.value as ButtonStyle })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent dark:bg-slate-800"
                  >
                    <option value="rounded">Rounded Pill</option>
                    <option value="square">Crisp Square</option>
                    <option value="minimal">Minimal Outline</option>
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.autoPickAccentFromBg}
                    onChange={(e) => onUpdateSettings({ autoPickAccentFromBg: e.target.checked })}
                  />
                  <span>Auto-pick accent from uploaded image</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.showSeconds}
                    onChange={(e) => onUpdateSettings({ showSeconds: e.target.checked })}
                  />
                  <span>Show seconds</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.clock24h}
                    onChange={(e) => onUpdateSettings({ clock24h: e.target.checked })}
                  />
                  <span>24-hour ambient clock</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.reducedMotion}
                    onChange={(e) => onUpdateSettings({ reducedMotion: e.target.checked })}
                  />
                  <span>Reduced motion</span>
                </label>
              </div>

              {/* Save Named Theme Combination */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="font-semibold">Saved Custom Presets</div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder="Preset name (e.g. Exam Midnight)"
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!presetName.trim()) return;
                      onSaveCustomPreset(presetName.trim());
                      setPresetName('');
                    }}
                    className="px-3 py-2 rounded-xl font-semibold"
                    style={{ backgroundColor: 'var(--fn-accent)', color: 'var(--fn-accent-fg)' }}
                  >
                    Save Current
                  </button>
                </div>
                {customPresets.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {customPresets.map((cp) => (
                      <div
                        key={cp.id}
                        className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700"
                      >
                        <button type="button" onClick={() => onApplyCustomPreset(cp)} className="font-medium hover:underline">
                          {cp.name}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCustomPreset(cp.id)}
                          className="text-slate-400 hover:text-rose-500"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: WINDOW MODES & CUSTOMIZABLE TIMER BOX */}
          {tab === 'window' && (
            <div className="space-y-5 text-xs">
              <div>
                <div className="font-semibold mb-2">Active Window Mode</div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {(
                    [
                      ['normal', tr(lang, 'winNormal')],
                      ['fullscreen', tr(lang, 'winFullscreen')],
                      ['compact', tr(lang, 'winCompact')],
                      ['pip', tr(lang, 'winPip')],
                      ['widget', tr(lang, 'winWidget')],
                    ] as [WindowMode, string][]
                  ).map(([m, label]) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        onChangeWindowMode(m);
                        setEditingLayoutMode(m);
                      }}
                      className={`px-3 py-2 rounded-xl border font-semibold transition-colors ${
                        windowMode === m ? 'border-amber-500 bg-amber-500/15' : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.windowPrefs.rememberWindowMode}
                    onChange={(e) =>
                      onUpdateSettings({
                        windowPrefs: { ...settings.windowPrefs, rememberWindowMode: e.target.checked },
                      })
                    }
                  />
                  <span>Remember compact/widget mode on launch</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.windowPrefs.openMiniOnStart}
                    onChange={(e) =>
                      onUpdateSettings({
                        windowPrefs: { ...settings.windowPrefs, openMiniOnStart: e.target.checked },
                      })
                    }
                  />
                  <span>Open mini window when starting focus</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.windowPrefs.autoMiniOnTabLeave}
                    onChange={(e) =>
                      onUpdateSettings({
                        windowPrefs: { ...settings.windowPrefs, autoMiniOnTabLeave: e.target.checked },
                      })
                    }
                  />
                  <span>Auto-open PiP mini when leaving tab (Chrome/Edge)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.windowPrefs.fullscreenAutoHideControls}
                    onChange={(e) =>
                      onUpdateSettings({
                        windowPrefs: {
                          ...settings.windowPrefs,
                          fullscreenAutoHideControls: e.target.checked,
                        },
                      })
                    }
                  />
                  <span>Auto-hide controls on idle in Fullscreen</span>
                </label>
              </div>

              {/* Per-mode Timer Box Customizer */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold">
                    Timer Box Style (Saved Per Mode)
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={editingLayoutMode}
                      onChange={(e) => setEditingLayoutMode(e.target.value as WindowMode)}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent dark:bg-slate-800"
                    >
                      <option value="normal">{tr(lang, 'winNormal')}</option>
                      <option value="fullscreen">{tr(lang, 'winFullscreen')}</option>
                      <option value="compact">{tr(lang, 'winCompact')}</option>
                      <option value="pip">{tr(lang, 'winPip')}</option>
                      <option value="widget">{tr(lang, 'winWidget')}</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        updateBoxLayoutForMode(editingLayoutMode, DEFAULT_LAYOUTS_BY_MODE[editingLayoutMode])
                      }
                      className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700"
                    >
                      Reset Box
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span>Scale ({Math.round(editingBox.scale * 100)}%)</span>
                    <input
                      type="range"
                      min={0.75}
                      max={1.35}
                      step={0.05}
                      value={editingBox.scale}
                      onChange={(e) => updateBoxLayoutForMode(editingLayoutMode, { scale: Number(e.target.value) })}
                      className="w-full accent-[var(--fn-accent)]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span>Card Opacity ({editingBox.transparency}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={2}
                      value={editingBox.transparency}
                      onChange={(e) =>
                        updateBoxLayoutForMode(editingLayoutMode, { transparency: Number(e.target.value) })
                      }
                      className="w-full accent-[var(--fn-accent)]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span>Glass Blur ({editingBox.blur}px)</span>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      step={2}
                      value={editingBox.blur}
                      onChange={(e) => updateBoxLayoutForMode(editingLayoutMode, { blur: Number(e.target.value) })}
                      className="w-full accent-[var(--fn-accent)]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span>Box Shape</span>
                    <select
                      value={editingBox.shape}
                      onChange={(e) =>
                        updateBoxLayoutForMode(editingLayoutMode, { shape: e.target.value as TimerBoxShape })
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent dark:bg-slate-800"
                    >
                      <option value="rounded">Rounded Card</option>
                      <option value="pill">Pill</option>
                      <option value="circle">Circle</option>
                      <option value="square">Crisp Square</option>
                      <option value="none">No Card (Transparent)</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span>Border Style</span>
                    <select
                      value={editingBox.borderStyle}
                      onChange={(e) =>
                        updateBoxLayoutForMode(editingLayoutMode, {
                          borderStyle: e.target.value as TimerBoxBorder,
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent dark:bg-slate-800"
                    >
                      <option value="solid">Solid</option>
                      <option value="dashed">Dashed</option>
                      <option value="glow">Accent Glow</option>
                      <option value="none">None</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span>Shadow Depth</span>
                    <select
                      value={editingBox.shadow}
                      onChange={(e) =>
                        updateBoxLayoutForMode(editingLayoutMode, {
                          shadow: e.target.value as TimerBoxLayout['shadow'],
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent dark:bg-slate-800"
                    >
                      <option value="soft">Soft Shadow</option>
                      <option value="deep">Deep Elevation</option>
                      <option value="none">No Shadow</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span>Progress Indicator</span>
                    <select
                      value={editingBox.progressStyle}
                      onChange={(e) =>
                        updateBoxLayoutForMode(editingLayoutMode, {
                          progressStyle: e.target.value as ProgressStyle,
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent dark:bg-slate-800"
                    >
                      <option value="ring">Circular Ring</option>
                      <option value="bar">Linear Bar</option>
                      <option value="dots">Segmented Dots</option>
                      <option value="none">Hidden</option>
                    </select>
                  </label>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={() =>
                        updateBoxLayoutForMode(editingLayoutMode, {
                          isCustomPositioned: false,
                          xPercent: 50,
                          yPercent: 50,
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700"
                    >
                      Center Timer Position
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: BACKGROUNDS */}
          {tab === 'backgrounds' && (
            <div className="space-y-5 text-xs">
              <div>
                <div className="font-semibold mb-2">14 Built-in Coded Scenes</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {BUILTIN_BACKGROUNDS.map((bg) => (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          background: {
                            ...settings.background,
                            type: 'builtin',
                            builtinId: bg.id,
                          },
                        })
                      }
                      className={`p-2.5 rounded-xl border text-start transition-colors ${
                        settings.background.type === 'builtin' && settings.background.builtinId === bg.id
                          ? 'border-amber-500 bg-amber-500/10 font-semibold'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div>{bg.label}</div>
                      <div className="text-[10px] text-slate-500">{bg.category}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Solid & Custom Gradient Builder */}
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="font-semibold">Solid Color & Custom Gradient Builder</div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ background: { ...settings.background, type: 'solid' } })}
                    className={`px-3 py-1.5 rounded-lg border ${
                      settings.background.type === 'solid' ? 'border-amber-500 font-semibold' : 'border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    Use Solid
                  </button>
                  <input
                    type="color"
                    value={settings.background.solidColor}
                    onChange={(e) =>
                      onUpdateSettings({
                        background: { ...settings.background, type: 'solid', solidColor: e.target.value },
                      })
                    }
                  />

                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ background: { ...settings.background, type: 'gradient' } })}
                    className={`px-3 py-1.5 rounded-lg border ${
                      settings.background.type === 'gradient' ? 'border-amber-500 font-semibold' : 'border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    Use Gradient
                  </button>
                  {[0, 1, 2].map((i) => (
                    <input
                      key={i}
                      type="color"
                      disabled={i === 2 && !settings.background.gradientUseThree}
                      value={settings.background.gradientColors[i]}
                      onChange={(e) => {
                        const next: [string, string, string] = [...settings.background.gradientColors];
                        next[i] = e.target.value;
                        onUpdateSettings({
                          background: { ...settings.background, type: 'gradient', gradientColors: next },
                        });
                      }}
                    />
                  ))}
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={settings.background.gradientUseThree}
                      onChange={(e) =>
                        onUpdateSettings({
                          background: { ...settings.background, gradientUseThree: e.target.checked },
                        })
                      }
                    />
                    <span>3 colors</span>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <span>Angle {settings.background.gradientAngle}°</span>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      value={settings.background.gradientAngle}
                      onChange={(e) =>
                        onUpdateSettings({
                          background: {
                            ...settings.background,
                            type: 'gradient',
                            gradientAngle: Number(e.target.value),
                          },
                        })
                      }
                    />
                  </label>
                </div>
              </div>

              {/* Upload Image / Video */}
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleUploadImageFiles(e.dataTransfer.files);
                }}
                className="p-4 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 space-y-3 text-center"
              >
                <p className="text-slate-600 dark:text-slate-300">
                  Drag & drop JPG/PNG/WebP images (auto-compressed & stored offline), or upload a looping MP4/WebM video.
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <input
                    ref={imgInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    className="hidden"
                    onChange={(e) => handleUploadImageFiles(e.target.files)}
                  />
                  <input
                    ref={vidInputRef}
                    type="file"
                    accept="video/mp4,video/webm"
                    className="hidden"
                    onChange={(e) => handleUploadVideoFile(e.target.files)}
                  />
                  <button
                    type="button"
                    onClick={() => imgInputRef.current?.click()}
                    className="px-3 py-2 rounded-xl font-semibold flex items-center gap-1.5"
                    style={{ backgroundColor: 'var(--fn-accent)', color: 'var(--fn-accent-fg)' }}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Image</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => vidInputRef.current?.click()}
                    className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-medium"
                  >
                    Upload Loop Video
                  </button>
                </div>

                {uploadedMedia.length > 0 && (
                  <div className="text-start pt-2 space-y-1.5 max-h-36 overflow-y-auto">
                    {uploadedMedia.map((m) => (
                      <div key={m.id} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-900/5 dark:bg-white/5">
                        <button
                          type="button"
                          onClick={async () => {
                            let pickedAccent: string | null = null;
                            if (m.kind === 'image' && settings.autoPickAccentFromBg) {
                              pickedAccent = await extractAccentFromBlob(m.blob);
                            }
                            onUpdateSettings({
                              ...(pickedAccent ? { accentColor: pickedAccent } : {}),
                              background: {
                                ...settings.background,
                                type: m.kind === 'video' ? 'uploaded-video' : 'uploaded-image',
                                uploadedMediaId: m.id,
                              },
                            });
                          }}
                          className={`truncate text-start flex-1 ${
                            settings.background.uploadedMediaId === m.id ? 'font-bold text-amber-500' : ''
                          }`}
                        >
                          [{m.kind}] {m.name} · {formatBytes(m.sizeBytes)}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteMediaItem(m.id);
                            refreshMedia();
                          }}
                          className="p-1 text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Optional Image URL */}
              <div className="flex gap-2">
                <input
                  type="url"
                  value={settings.background.imageUrl}
                  onChange={(e) =>
                    onUpdateSettings({
                      background: { ...settings.background, imageUrl: e.target.value },
                    })
                  }
                  placeholder="Optional image URL (online only; falls back if offline)"
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                />
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      background: { ...settings.background, type: 'image-url' },
                    })
                  }
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold"
                >
                  Apply URL
                </button>
              </div>

              {/* Adjustments */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span>Blur ({settings.background.blur}px)</span>
                  <input
                    type="range"
                    min={0}
                    max={20}
                    value={settings.background.blur}
                    onChange={(e) =>
                      onUpdateSettings({
                        background: { ...settings.background, blur: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-[var(--fn-accent)]"
                  />
                </label>
                <label className="space-y-1">
                  <span>Brightness ({settings.background.brightness}%)</span>
                  <input
                    type="range"
                    min={30}
                    max={120}
                    value={settings.background.brightness}
                    onChange={(e) =>
                      onUpdateSettings({
                        background: { ...settings.background, brightness: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-[var(--fn-accent)]"
                  />
                </label>
                <label className="space-y-1">
                  <span>Overlay Dim ({Math.round(settings.background.overlayOpacity * 100)}%)</span>
                  <input
                    type="range"
                    min={0}
                    max={0.8}
                    step={0.05}
                    value={settings.background.overlayOpacity}
                    onChange={(e) =>
                      onUpdateSettings({
                        background: { ...settings.background, overlayOpacity: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-[var(--fn-accent)]"
                  />
                </label>
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2">
                    <span>Tint</span>
                    <input
                      type="color"
                      value={settings.background.overlayColor}
                      onChange={(e) =>
                        onUpdateSettings({
                          background: { ...settings.background, overlayColor: e.target.value },
                        })
                      }
                    />
                  </label>
                  <select
                    aria-label="Image fit mode"
                    value={settings.background.fit}
                    onChange={(e) =>
                      onUpdateSettings({
                        background: {
                          ...settings.background,
                          fit: e.target.value as 'cover' | 'contain' | 'center',
                        },
                      })
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent dark:bg-slate-800"
                  >
                    <option value="cover">Fill (Cover)</option>
                    <option value="contain">Fit (Contain)</option>
                    <option value="center">Center</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.background.particlesEnabled}
                  onChange={(e) =>
                    onUpdateSettings({
                      background: { ...settings.background, particlesEnabled: e.target.checked },
                    })
                  }
                />
                <span>Subtle floating particles</span>
              </label>
            </div>
          )}

          {/* TAB 6: 21-LANGUAGE SELECTOR & ALARM SOUNDS */}
          {tab === 'sounds' && (
            <div className="space-y-5 text-xs">
              <div>
                <div className="font-semibold mb-2">{tr(lang, 'chooseLanguage')} (21 Languages · Offline Bundled)</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
                  {LANGUAGE_LIST.map((item) => {
                    const active = settings.language === item.code;
                    return (
                      <button
                        key={item.code}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({ language: item.code as Language, languageChosenManually: true })
                        }
                        className={`p-2.5 rounded-xl border text-start transition-colors ${
                          active
                            ? 'border-amber-500 bg-amber-500/15 font-semibold'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span>{item.nativeName}</span>
                          {item.dir === 'rtl' && (
                            <span className="text-[10px] px-1 rounded bg-slate-500/20">RTL</span>
                          )}
                        </div>
                        <div className="text-[11px] opacity-65">{item.englishName}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <label className="space-y-1">
                  <span className="font-semibold">Session-End Alarm Sound</span>
                  <div className="flex gap-2">
                    <select
                      value={settings.alarmSound}
                      onChange={(e) => onUpdateSettings({ alarmSound: e.target.value as AlarmSoundId })}
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent dark:bg-slate-800"
                    >
                      {ALARM_SOUNDS.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => playAlarmSound(settings.alarmSound, settings.alarmVolume)}
                      className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 flex items-center gap-1"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </button>
                  </div>
                </label>

                <label className="space-y-1">
                  <span className="font-semibold">Alarm Volume ({Math.round(settings.alarmVolume * 100)}%)</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.alarmVolume}
                    onChange={(e) => onUpdateSettings({ alarmVolume: Number(e.target.value) })}
                    className="w-full accent-[var(--fn-accent)] mt-2"
                  />
                </label>
              </div>

              <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer">
                <span>Browser Notifications on Session End</span>
                <input
                  type="checkbox"
                  checked={settings.browserNotifications}
                  onChange={async (e) => {
                    const checked = e.target.checked;
                    if (checked && 'Notification' in window && Notification.permission === 'default') {
                      await Notification.requestPermission();
                    }
                    onUpdateSettings({ browserNotifications: checked });
                  }}
                />
              </label>
            </div>
          )}

          {/* TAB 7: DATA, STORAGE, PWA & LIVE BROWSER SUPPORT CHECKLIST */}
          {tab === 'data' && (
            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="font-semibold">Backup & Restore All Personal Data (JSON)</div>
                <p className="text-slate-500 dark:text-slate-400">
                  Export your settings, tasks, planner, exams, stats, badges, and presets to move between devices.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="px-3 py-2 rounded-xl font-semibold flex items-center gap-1.5"
                    style={{ backgroundColor: 'var(--fn-accent)', color: 'var(--fn-accent-fg)' }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export JSON Backup</span>
                  </button>
                  <input
                    ref={jsonInputRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={(e) => handleImportJson(e.target.files?.[0])}
                  />
                  <button
                    type="button"
                    onClick={() => jsonInputRef.current?.click()}
                    className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-medium"
                  >
                    Import JSON Backup
                  </button>
                </div>
                {importStatus && <p className="text-emerald-500 font-medium">{importStatus}</p>}
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold">Local Uploads Storage (IndexedDB)</div>
                  <div className="text-slate-500 dark:text-slate-400">
                    Currently using {formatBytes(storageBytes)} on this device.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await clearAllMediaItems();
                    refreshMedia();
                  }}
                  className="px-3 py-2 rounded-xl bg-rose-600 text-white font-semibold hover:bg-rose-500"
                >
                  Clear All Uploads
                </button>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-semibold flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4" />
                  <span>Installable App (PWA)</span>
                </div>
                {isInstalled ? (
                  <p className="text-emerald-500 font-medium">FocusNest is installed on this device.</p>
                ) : isInstallable ? (
                  <button
                    type="button"
                    onClick={onInstallApp}
                    className="px-4 py-2 rounded-xl font-semibold"
                    style={{ backgroundColor: 'var(--fn-accent)', color: 'var(--fn-accent-fg)' }}
                  >
                    {tr(lang, 'installApp')}
                  </button>
                ) : (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setShowIOSGuide((v) => !v)}
                      className="underline font-medium"
                    >
                      {isIOS ? 'How to install on iPhone / iPad' : 'How to install on Desktop / Mobile'}
                    </button>
                    {showIOSGuide && (
                      <p className="text-slate-500 dark:text-slate-400">
                        On iPhone Safari: tap Share → Add to Home Screen. On Chrome/Edge: click the Install icon in the address bar.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Live Browser Feature-Support Checklist */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="font-semibold">Browser Feature-Support Checklist</div>
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {browserSupport.map((feat) => (
                    <div key={feat.name} className="py-2 flex items-start justify-between gap-2">
                      <div>
                        <div className="font-medium">{feat.name}</div>
                        <div className="text-[11px] opacity-70">{feat.note}</div>
                      </div>
                      {feat.ok ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 8: ABOUT & SPOTIFY / DEPLOYMENT INFO */}
          {tab === 'about' && (
            <div className="space-y-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                FocusNest · Multilingual Offline Study Sanctuary
              </h3>
              <p>
                All solo features — 21 offline languages with script fonts & RTL layout, 24+ themes, custom theme builder, timer, scenes, tasks, stats, badges, local music with ID3 metadata & cover art, and ambient soundscapes — run locally on your device via LocalStorage, IndexedDB, and Service Worker caching.
              </p>
              <div className="p-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs space-y-1.5">
                <div className="font-semibold text-slate-900 dark:text-white">Spotify PKCE Redirect URI (Current Origin)</div>
                <div className="font-mono break-all select-all">{getSpotifyRedirectUri()}</div>
                <p className="opacity-80">
                  Add this exact callback URL in your Spotify Developer Dashboard under Redirect URIs, and put your Client ID in <code className="font-mono">VITE_SPOTIFY_CLIENT_ID</code>.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
