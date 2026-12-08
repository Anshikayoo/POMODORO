import React, { useMemo, useRef, useState } from 'react';
import {
  Music,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Trash2,
  Upload,
  FolderOpen,
  Volume2,
  VolumeX,
  ChevronDown,
  ChevronUp,
  WifiOff,
  Clock,
  Search,
  LogOut,
  Disc,
  RefreshCw,
} from 'lucide-react';
import { AppSettings, MusicSourceType } from '../types';
import { AMBIENT_SOUNDS } from '../utils/audioEngine';
import { formatBytes } from '../utils/indexedDb';
import { tr } from '../utils/i18n';
import { parseMediaEmbedUrl } from '../utils/moderation';
import type { useAudioManager } from '../hooks/useAudioManager';

interface MusicPanelProps {
  settings: AppSettings;
  isDndActive: boolean;
  isOnline: boolean;
  audio: ReturnType<typeof useAudioManager>;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
}

const ROW_HEIGHT = 52;
const VIEWPORT_ROWS = 5;

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const MusicPanel: React.FC<MusicPanelProps> = ({
  settings,
  isDndActive,
  isOnline,
  audio,
  onUpdateSettings,
}) => {
  const lang = settings.language;
  const [collapsed, setCollapsed] = useState(true);
  const [activeTab, setActiveTab] = useState<MusicSourceType>(settings.activeMusicSource || 'ambient');
  const [libraryQuery, setLibraryQuery] = useState('');
  const [selectedAlbumFilter, setSelectedAlbumFilter] = useState<string>('ALL');
  const [scrollTop, setScrollTop] = useState(0);

  const [spotifyEmbedInput, setSpotifyEmbedInput] = useState(settings.embedMediaUrl || '');
  const [spotifySearchQuery, setSpotifySearchQuery] = useState('');
  const [selectedPlaylistName, setSelectedPlaylistName] = useState('Liked Songs');
  const [youtubeInput, setYoutubeInput] = useState(settings.youtubeUrl || '');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canPickFolder =
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';

  // Unique albums/folders for local library filter
  const albumOptions = useMemo(() => {
    const set = new Set<string>();
    audio.localTracks.forEach((t) => {
      if (t.album) set.add(t.album);
    });
    return Array.from(set).sort();
  }, [audio.localTracks]);

  const filteredLocalTracks = useMemo(() => {
    const q = libraryQuery.trim().toLowerCase();
    return audio.localTracks.filter((t) => {
      if (selectedAlbumFilter !== 'ALL' && t.album !== selectedAlbumFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q) ||
        t.name.toLowerCase().includes(q)
      );
    });
  }, [audio.localTracks, libraryQuery, selectedAlbumFilter]);

  // Virtualized slice for large local music libraries
  const totalHeight = filteredLocalTracks.length * ROW_HEIGHT;
  const startIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - 2);
  const visibleSlice = filteredLocalTracks.slice(startIdx, startIdx + VIEWPORT_ROWS + 5);

  const parsedSpotifyEmbed = settings.embedMediaUrl ? parseMediaEmbedUrl(settings.embedMediaUrl) : null;

  const tabs: { id: MusicSourceType; label: string; hideInDnd?: boolean }[] = [
    { id: 'ambient', label: tr(lang, 'tabAmbient') },
    { id: 'local', label: `${tr(lang, 'tabDeviceMusic')} (${audio.localTracks.length})` },
    { id: 'spotify', label: tr(lang, 'tabSpotify'), hideInDnd: true },
    { id: 'youtube', label: tr(lang, 'tabYoutube'), hideInDnd: true },
  ];

  const handleTabSwitch = (t: MusicSourceType) => {
    setActiveTab(t);
    audio.switchSource(t);
  };

  return (
    <div
      className="w-full max-w-2xl mx-auto mt-4 rounded-2xl border border-slate-500/20 shadow-lg overflow-hidden"
      style={{
        backgroundColor: 'var(--fn-card-bg)',
        color: 'var(--fn-card-text)',
        backdropFilter: 'blur(16px)',
      }}
    >
      {/* Compact Header + Shared Transport Bar (Always accessible even in DND) */}
      <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="flex items-center gap-2.5 text-sm font-semibold min-h-[38px] hover:opacity-85 min-w-0"
        >
          {audio.nowPlaying.coverUrl ? (
            <img
              src={audio.nowPlaying.coverUrl}
              alt=""
              className="w-7 h-7 rounded-md object-cover shrink-0"
            />
          ) : (
            <Music className="w-4 h-4 shrink-0" style={{ color: 'var(--fn-accent)' }} />
          )}
          <div className="text-start min-w-0">
            <div className="truncate max-w-[190px] sm:max-w-[260px] text-xs sm:text-sm font-semibold">
              {audio.nowPlaying.title}
            </div>
            <div className="text-[11px] opacity-70 truncate max-w-[190px] sm:max-w-[260px]">
              {audio.nowPlaying.artist}
            </div>
          </div>
          {collapsed ? <ChevronDown className="w-4 h-4 shrink-0" /> : <ChevronUp className="w-4 h-4 shrink-0" />}
        </button>

        {/* Quick Shared Transport Controls in Header */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={audio.previous}
            aria-label="Previous track"
            className="p-2 rounded-lg hover:bg-slate-500/15"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={audio.togglePlay}
            aria-label={audio.isPlaying ? tr(lang, 'pause') : tr(lang, 'start')}
            className="w-9 h-9 rounded-full flex items-center justify-center"
            style={{ backgroundColor: 'var(--fn-btn-bg)', color: 'var(--fn-btn-fg)' }}
          >
            {audio.isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={audio.next}
            aria-label="Next track"
            className="p-2 rounded-lg hover:bg-slate-500/15"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => audio.setIsMuted((m) => !m)}
            aria-label={audio.isMuted ? 'Unmute' : 'Mute'}
            title="Mute (M)"
            className="p-2 rounded-lg hover:bg-slate-500/15"
          >
            {audio.isMuted ? <VolumeX className="w-4 h-4 text-rose-500" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <input
            type="range"
            aria-label="Music volume"
            min={0}
            max={1}
            step={0.02}
            value={settings.musicVolume}
            onChange={(e) => onUpdateSettings({ musicVolume: Number(e.target.value) })}
            className="w-16 sm:w-20 accent-[var(--fn-accent)]"
          />
        </div>
      </div>

      {/* Collapsible Unified Music Workspace */}
      {!collapsed && (
        <div className="px-4 pb-4 pt-2 border-t border-slate-500/20 space-y-4">
          {audio.audioNotice && (
            <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-xs flex items-center justify-between gap-2">
              <span>{audio.audioNotice}</span>
              <button type="button" onClick={audio.clearAudioNotice} className="font-bold px-1.5">
                ×
              </button>
            </div>
          )}

          {/* Shared Seek, Shuffle, Repeat, and Sleep Timer Bar */}
          <div className="p-3 rounded-xl bg-slate-500/10 space-y-2">
            <div className="flex items-center gap-3 text-xs tabular-nums">
              <span className="w-10 text-end opacity-75">{formatSec(audio.currentTime)}</span>
              <input
                type="range"
                aria-label="Seek audio"
                min={0}
                max={Math.max(1, audio.duration)}
                value={Math.min(audio.currentTime, Math.max(1, audio.duration))}
                onChange={(e) => audio.seek(Number(e.target.value))}
                className="flex-1 accent-[var(--fn-accent)]"
              />
              <span className="w-10 opacity-75">{formatSec(audio.duration)}</span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => audio.setShuffle((s) => !s)}
                  className={`px-2 py-1 rounded-lg flex items-center gap-1 ${
                    audio.shuffle ? 'font-semibold' : 'opacity-70'
                  }`}
                  style={audio.shuffle ? { color: 'var(--fn-accent)' } : undefined}
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>Shuffle</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    audio.setRepeat((r) => (r === 'all' ? 'one' : r === 'one' ? 'off' : 'all'))
                  }
                  className={`px-2 py-1 rounded-lg flex items-center gap-1 ${
                    audio.repeat !== 'off' ? 'font-semibold' : 'opacity-70'
                  }`}
                  style={audio.repeat !== 'off' ? { color: 'var(--fn-accent)' } : undefined}
                >
                  <Repeat className="w-3.5 h-3.5" />
                  <span>{audio.repeat === 'one' ? 'One' : audio.repeat === 'all' ? 'All' : 'Off'}</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 opacity-70" />
                <select
                  aria-label="Sleep timer"
                  value={audio.sleepMinutes}
                  onChange={(e) => audio.setSleepMinutes(Number(e.target.value))}
                  className="bg-transparent border border-slate-500/30 rounded-md px-2 py-1 text-xs"
                >
                  <option value={0}>{tr(lang, 'sleepTimerOff')}</option>
                  <option value={15}>15 min</option>
                  <option value={30}>30 min</option>
                  <option value={60}>60 min</option>
                </select>
              </div>
            </div>
          </div>

          {/* 4 Unified Source Tabs */}
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-500/10">
            {tabs
              .filter((t) => !(isDndActive && t.hideInDnd))
              .map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleTabSwitch(t.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    activeTab === t.id ? 'shadow-sm font-semibold' : 'opacity-75 hover:opacity-100'
                  }`}
                  style={
                    activeTab === t.id
                      ? { backgroundColor: 'var(--fn-btn-bg)', color: 'var(--fn-btn-fg)' }
                      : undefined
                  }
                >
                  {t.label}
                </button>
              ))}
          </div>

          {/* TAB 1: AMBIENT SOUNDSCAPES */}
          {activeTab === 'ambient' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {AMBIENT_SOUNDS.map((sound) => {
                const state = settings.ambientMix[sound.id] || { enabled: false, volume: 0.6 };
                return (
                  <div
                    key={sound.id}
                    className={`flex items-center justify-between gap-3 px-3 py-2 rounded-xl border transition-colors ${
                      state.enabled ? 'border-amber-500/50 bg-amber-500/10' : 'border-slate-500/20'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ambientMix: {
                            ...settings.ambientMix,
                            [sound.id]: { ...state, enabled: !state.enabled },
                          },
                        })
                      }
                      className="flex items-center gap-2 text-xs font-medium text-start min-w-0 flex-1"
                    >
                      <span aria-hidden="true">{sound.icon}</span>
                      <span className="truncate">{sound.label}</span>
                    </button>
                    <input
                      type="range"
                      aria-label={`${sound.label} volume`}
                      min={0}
                      max={1}
                      step={0.05}
                      value={state.volume}
                      onChange={(e) =>
                        onUpdateSettings({
                          ambientMix: {
                            ...settings.ambientMix,
                            [sound.id]: { enabled: true, volume: Number(e.target.value) },
                          },
                        })
                      }
                      className="w-20 accent-[var(--fn-accent)]"
                    />
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 2: MY DEVICE MUSIC (Folder Picker + Drag/Drop IDB + Virtualized List + ID3 Tags) */}
          {activeTab === 'local' && (
            <div
              className="space-y-3"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                audio.addDeviceFiles(e.dataTransfer.files);
              }}
            >
              <div className="p-3 rounded-xl bg-slate-500/10 text-xs space-y-2">
                <p className="opacity-85">{tr(lang, 'deviceMusicHonestNote')}</p>
                <p className="opacity-70">{tr(lang, 'backgroundAudioNote')}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {canPickFolder && (
                    <button
                      type="button"
                      onClick={audio.pickMusicFolder}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5"
                      style={{ backgroundColor: 'var(--fn-btn-bg)', color: 'var(--fn-btn-fg)' }}
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>{tr(lang, 'chooseFolder')}</span>
                    </button>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac,.aac"
                    multiple
                    className="hidden"
                    onChange={(e) => audio.addDeviceFiles(e.target.files)}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-500/30 hover:bg-slate-500/10 flex items-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{tr(lang, 'uploadFiles')}</span>
                  </button>
                </div>
              </div>

              {/* Remembered Folders & Re-authorization */}
              {audio.dirHandles.length > 0 && (
                <div className="flex flex-wrap gap-2 text-xs">
                  {audio.dirHandles.map((dh) => {
                    const needsReauth = audio.needsReauthHandles.some((n) => n.id === dh.id);
                    return (
                      <div
                        key={dh.id}
                        className="flex items-center gap-2 px-2.5 py-1 rounded-lg border border-slate-500/25"
                      >
                        <FolderOpen className="w-3.5 h-3.5 opacity-75" />
                        <span>{dh.name}</span>
                        {needsReauth && (
                          <button
                            type="button"
                            onClick={() => audio.reauthorizeFolder(dh)}
                            className="text-amber-400 underline flex items-center gap-1"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>{tr(lang, 'reauthorizeFolder')}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => audio.removeFolder(dh.id)}
                          aria-label={`Remove folder ${dh.name}`}
                          className="opacity-60 hover:text-rose-500"
                        >
                          ×
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Search & Album/Folder Filter */}
              {audio.localTracks.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  <div className="flex-1 min-w-[160px] relative">
                    <Search className="w-3.5 h-3.5 absolute start-2.5 top-2.5 opacity-60" />
                    <input
                      type="text"
                      value={libraryQuery}
                      onChange={(e) => {
                        setLibraryQuery(e.target.value);
                        setScrollTop(0);
                      }}
                      placeholder={tr(lang, 'searchLibrary')}
                      className="w-full ps-8 pe-3 py-1.5 text-xs rounded-lg bg-slate-500/10 border border-slate-500/20"
                    />
                  </div>
                  {albumOptions.length > 1 && (
                    <select
                      aria-label="Filter by album or folder"
                      value={selectedAlbumFilter}
                      onChange={(e) => {
                        setSelectedAlbumFilter(e.target.value);
                        setScrollTop(0);
                      }}
                      className="px-2.5 py-1.5 text-xs rounded-lg bg-slate-500/10 border border-slate-500/20 max-w-[160px]"
                    >
                      <option value="ALL">All ({audio.localTracks.length})</option>
                      {albumOptions.map((alb) => (
                        <option key={alb} value={alb}>
                          {alb}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {/* Virtualized Song List */}
              {filteredLocalTracks.length > 0 && (
                <div
                  onScroll={(e) => setScrollTop((e.target as HTMLDivElement).scrollTop)}
                  style={{ height: Math.min(ROW_HEIGHT * VIEWPORT_ROWS, totalHeight) }}
                  className="overflow-y-auto relative rounded-xl border border-slate-500/20"
                >
                  <div style={{ height: totalHeight, position: 'relative' }}>
                    {visibleSlice.map((track, localIdx) => {
                      const realIndex = startIdx + localIdx;
                      const active = track.id === audio.currentLocalTrackId;
                      return (
                        <div
                          key={track.id}
                          style={{
                            position: 'absolute',
                            top: realIndex * ROW_HEIGHT,
                            left: 0,
                            right: 0,
                            height: ROW_HEIGHT,
                          }}
                          className={`flex items-center justify-between gap-2.5 px-3 border-b border-slate-500/10 text-xs ${
                            active ? 'bg-amber-500/15 font-semibold' : 'hover:bg-slate-500/10'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => audio.selectLocalTrack(track.id)}
                            className="flex items-center gap-2.5 min-w-0 flex-1 text-start"
                          >
                            {track.coverDataUrl ? (
                              <img
                                src={track.coverDataUrl}
                                alt=""
                                className="w-8 h-8 rounded object-cover shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded bg-slate-500/20 flex items-center justify-center shrink-0">
                                <Disc className="w-4 h-4 opacity-60" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="truncate">{track.title}</div>
                              <div className="text-[11px] opacity-65 truncate">
                                {track.artist}
                                {track.album ? ` · ${track.album}` : ''}
                                {track.sizeBytes ? ` · ${formatBytes(track.sizeBytes)}` : ''}
                              </div>
                            </div>
                          </button>

                          {track.sourceKind === 'indexeddb' && (
                            <button
                              type="button"
                              aria-label={`Remove ${track.title}`}
                              onClick={() => audio.removeLocalTrack(track.id)}
                              className="p-1.5 opacity-60 hover:text-rose-500"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: SPOTIFY (Official PKCE + Web Playback SDK for Premium, Embed fallback for Free) */}
          {activeTab === 'spotify' && (
            <div className="space-y-3 text-xs">
              {!isOnline ? (
                <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center gap-2">
                  <WifiOff className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>{tr(lang, 'spotifyNeedsOnline')}</span>
                </div>
              ) : (
                <>
                  {audio.spotifyConfigured ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-500/10">
                      {audio.spotifyConnected && audio.spotifyProfile ? (
                        <>
                          <div>
                            <div className="font-semibold">
                              Spotify · {audio.spotifyProfile.displayName} (
                              {audio.spotifyProfile.isPremium ? 'Premium SDK Active' : 'Free Plan'})
                            </div>
                            {!audio.spotifyProfile.isPremium && (
                              <div className="opacity-75 mt-0.5">{tr(lang, 'spotifyPremiumNote')}</div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={audio.disconnectSpotifyAccount}
                            className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold flex items-center gap-1"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            <span>{tr(lang, 'disconnectSpotify')}</span>
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="opacity-85">{tr(lang, 'spotifyPremiumNote')}</span>
                          <button
                            type="button"
                            disabled={audio.spotifyBusy}
                            onClick={audio.connectSpotify}
                            className="px-3.5 py-2 rounded-lg font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                          >
                            {tr(lang, 'connectSpotify')}
                          </button>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-slate-500/10 opacity-85">
                      {tr(lang, 'spotifyNoConfigNote')}
                    </div>
                  )}

                  {/* Premium Spotify Browser & Search */}
                  {audio.spotifyConnected && audio.spotifyProfile?.isPremium && (
                    <div className="space-y-3">
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (!spotifySearchQuery.trim()) return;
                          const res = await audio.searchSpotify(spotifySearchQuery);
                          setSelectedPlaylistName(`Search: ${spotifySearchQuery}`);
                          audio.setSpotifyTracks(res);
                        }}
                        className="flex gap-2"
                      >
                        <input
                          type="text"
                          value={spotifySearchQuery}
                          onChange={(e) => setSpotifySearchQuery(e.target.value)}
                          placeholder="Search Spotify songs..."
                          className="flex-1 px-3 py-1.5 rounded-lg bg-slate-500/10 border border-slate-500/20"
                        />
                        <button
                          type="submit"
                          className="px-3 py-1.5 rounded-lg font-semibold"
                          style={{ backgroundColor: 'var(--fn-btn-bg)', color: 'var(--fn-btn-fg)' }}
                        >
                          Search
                        </button>
                      </form>

                      {audio.spotifyPlaylists.length > 0 && (
                        <div className="flex gap-1.5 overflow-x-auto pb-1">
                          {audio.spotifyPlaylists.map((pl) => (
                            <button
                              key={pl.id}
                              type="button"
                              onClick={async () => {
                                const tracks = await audio.loadPlaylistTracks(pl.id);
                                setSelectedPlaylistName(pl.name);
                                audio.setSpotifyTracks(tracks);
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-500/25 whitespace-nowrap shrink-0 hover:bg-slate-500/10"
                            >
                              {pl.name} ({pl.trackCount})
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="text-[11px] font-semibold opacity-75">{selectedPlaylistName}</div>
                      <div className="max-h-44 overflow-y-auto divide-y divide-slate-500/15">
                        {audio.spotifyTracks.map((trItem) => (
                          <button
                            key={trItem.id}
                            type="button"
                            onClick={() => audio.playSpotifyItem({ uris: [trItem.uri] })}
                            className="w-full py-2 flex items-center gap-2.5 text-start hover:bg-slate-500/10 px-2 rounded-lg"
                          >
                            {trItem.coverUrl && (
                              <img src={trItem.coverUrl} alt="" className="w-8 h-8 rounded object-cover shrink-0" />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="font-medium truncate">{trItem.name}</div>
                              <div className="text-[11px] opacity-65 truncate">
                                {trItem.artists} · {trItem.album}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Fallback Embed Player for Free accounts or pasted Spotify playlist/track links */}
                  {(!audio.spotifyConnected || !audio.spotifyProfile?.isPremium) && (
                    <div className="space-y-2.5">
                      <div className="flex gap-2">
                        <input
                          type="url"
                          value={spotifyEmbedInput}
                          onChange={(e) => setSpotifyEmbedInput(e.target.value)}
                          placeholder="https://open.spotify.com/playlist/..."
                          className="flex-1 px-3 py-2 rounded-lg bg-slate-500/10 border border-slate-500/20"
                        />
                        <button
                          type="button"
                          onClick={() => onUpdateSettings({ embedMediaUrl: spotifyEmbedInput })}
                          className="px-3 py-2 rounded-lg font-semibold"
                          style={{ backgroundColor: 'var(--fn-btn-bg)', color: 'var(--fn-btn-fg)' }}
                        >
                          Load
                        </button>
                      </div>
                      {parsedSpotifyEmbed?.provider === 'spotify' && (
                        <iframe
                          title="Spotify embedded player"
                          src={parsedSpotifyEmbed.embedUrl}
                          className="w-full h-40 rounded-xl border border-slate-500/20"
                          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                        />
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* TAB 4: YOUTUBE / YOUTUBE MUSIC (Official IFrame Player API) */}
          {activeTab === 'youtube' && (
            <div className="space-y-3 text-xs">
              <div className="opacity-75">{tr(lang, 'youtubeOnlineOnly')}</div>
              {!isOnline ? (
                <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center gap-2">
                  <WifiOff className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>YouTube requires an internet connection.</span>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    audio.loadYouTubeTarget(youtubeInput);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="url"
                    value={youtubeInput}
                    onChange={(e) => setYoutubeInput(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=... or playlist URL"
                    className="flex-1 px-3 py-2 rounded-lg bg-slate-500/10 border border-slate-500/20"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-lg font-semibold"
                    style={{ backgroundColor: 'var(--fn-btn-bg)', color: 'var(--fn-btn-fg)' }}
                  >
                    Load
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Break behavior & Soft Ambient Overlay toggle */}
          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-500/20 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.ambientOverlayEnabled}
                onChange={(e) => onUpdateSettings({ ambientOverlayEnabled: e.target.checked })}
              />
              <span>{tr(lang, 'mixAmbientOverlay')}</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.pauseMusicOnBreak}
                onChange={(e) => onUpdateSettings({ pauseMusicOnBreak: e.target.checked })}
              />
              <span>{tr(lang, 'pauseOnBreak')}</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.duckMusicOnBreak}
                onChange={(e) => onUpdateSettings({ duckMusicOnBreak: e.target.checked })}
              />
              <span>{tr(lang, 'duckOnBreak')}</span>
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
