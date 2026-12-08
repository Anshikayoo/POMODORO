import { useCallback, useEffect, useRef, useState } from 'react';
import { AppSettings, LocalTrackMeta, MusicSourceType, TimerMode } from '../types';
import { ambientEngine } from '../utils/audioEngine';
import { extractAudioTags } from '../utils/audioTags';
import {
  StoredDirHandleRecord,
  checkDirPermission,
  deleteDirHandle,
  deleteMediaItem,
  listAudioTrackMeta,
  listDirHandles,
  listMediaItems,
  requestDirPermission,
  saveAudioTrackMeta,
  saveDirHandle,
  saveMediaItem,
  scanAudioDirectory,
} from '../utils/indexedDb';
import {
  SpotifyPlaylistItem,
  SpotifyProfile,
  SpotifySdkPlayer,
  SpotifyTrackItem,
  disconnectSpotify,
  exchangeSpotifyCode,
  fetchSpotifyLikedTracks,
  fetchSpotifyPlaylistTracks,
  fetchSpotifyPlaylists,
  fetchSpotifyProfile,
  getValidSpotifyToken,
  isSpotifyConfigured,
  loadSpotifyWebPlaybackSdk,
  searchSpotifyTracks,
  startSpotifyLoginPopup,
  startSpotifyPlayback,
} from '../services/spotifyService';
import { YTPlayerInstance, loadYouTubeIframeApi, parseYouTubeInput } from '../utils/youtubePlayer';
import { tr } from '../utils/i18n';

const AUDIO_PERSIST_KEY = 'focusnest_audio_state_v1';

interface PersistedAudioState {
  source: MusicSourceType;
  lastLocalTrackId: string | null;
  lastPositionSec: number;
  shuffle: boolean;
  repeat: 'off' | 'all' | 'one';
}

function loadPersistedAudio(): PersistedAudioState {
  try {
    const raw = localStorage.getItem(AUDIO_PERSIST_KEY);
    if (!raw) throw new Error('empty');
    const parsed = JSON.parse(raw) as Partial<PersistedAudioState>;
    return {
      source: parsed.source || 'ambient',
      lastLocalTrackId: parsed.lastLocalTrackId || null,
      lastPositionSec: Number(parsed.lastPositionSec) || 0,
      shuffle: Boolean(parsed.shuffle),
      repeat: parsed.repeat || 'all',
    };
  } catch {
    return { source: 'ambient', lastLocalTrackId: null, lastPositionSec: 0, shuffle: false, repeat: 'all' };
  }
}

export interface UnifiedNowPlaying {
  title: string;
  artist: string;
  album: string;
  coverUrl?: string;
  source: MusicSourceType;
}

interface UseAudioManagerOptions {
  settings: AppSettings;
  mode: TimerMode;
  isOnline: boolean;
  muteToggleSignal: number;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
}

export function useAudioManager({
  settings,
  mode,
  isOnline,
  muteToggleSignal,
  onUpdateSettings,
}: UseAudioManagerOptions) {
  const persisted = useRef<PersistedAudioState>(loadPersistedAudio());

  const [isPlaying, setIsPlaying] = useState(false);
  const [shuffle, setShuffle] = useState(persisted.current.shuffle);
  const [repeat, setRepeat] = useState<'off' | 'all' | 'one'>(persisted.current.repeat);
  const [currentTime, setCurrentTime] = useState(persisted.current.lastPositionSec);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [sleepMinutes, setSleepMinutes] = useState(0);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);

  // Device Music library state
  const [localTracks, setLocalTracks] = useState<LocalTrackMeta[]>([]);
  const [currentLocalTrackId, setCurrentLocalTrackId] = useState<string | null>(persisted.current.lastLocalTrackId);
  const [dirHandles, setDirHandles] = useState<StoredDirHandleRecord[]>([]);
  const [needsReauthHandles, setNeedsReauthHandles] = useState<StoredDirHandleRecord[]>([]);
  const fsFileMapRef = useRef<Map<string, FileSystemFileHandle>>(new Map());
  const localAudioElRef = useRef<HTMLAudioElement | null>(null);
  const activeBlobUrlRef = useRef<string | null>(null);
  const pendingSeekSecRef = useRef<number | null>(persisted.current.lastPositionSec || null);

  // Spotify state
  const [spotifyConnected, setSpotifyConnected] = useState(false);
  const [spotifyProfile, setSpotifyProfile] = useState<SpotifyProfile | null>(null);
  const [spotifyPlaylists, setSpotifyPlaylists] = useState<SpotifyPlaylistItem[]>([]);
  const [spotifyTracks, setSpotifyTracks] = useState<SpotifyTrackItem[]>([]);
  const [spotifyDeviceId, setSpotifyDeviceId] = useState<string | null>(null);
  const [spotifyNowPlaying, setSpotifyNowPlaying] = useState<UnifiedNowPlaying | null>(null);
  const [spotifyBusy, setSpotifyBusy] = useState(false);
  const spotifyPlayerRef = useRef<SpotifySdkPlayer | null>(null);

  // YouTube IFrame API state
  const ytHostRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const [ytNowPlaying, setYtNowPlaying] = useState<UnifiedNowPlaying | null>(null);

  const activeSource = settings.activeMusicSource;
  const isBreak = mode === 'shortBreak' || mode === 'longBreak';
  const pausedByBreak = isBreak && settings.pauseMusicOnBreak;
  const duckedByBreak = isBreak && !settings.pauseMusicOnBreak && settings.duckMusicOnBreak;
  const effectiveVolume = isMuted ? 0 : settings.musicVolume * (duckedByBreak ? 0.25 : 1);

  // Persist playback preferences
  useEffect(() => {
    localStorage.setItem(
      AUDIO_PERSIST_KEY,
      JSON.stringify({
        source: activeSource,
        lastLocalTrackId: currentLocalTrackId,
        lastPositionSec: Math.floor(currentTime),
        shuffle,
        repeat,
      } satisfies PersistedAudioState)
    );
  }, [activeSource, currentLocalTrackId, Math.floor(currentTime / 3), shuffle, repeat]);

  // Mute toggle shortcut ('M')
  useEffect(() => {
    if (muteToggleSignal > 0) setIsMuted((m) => !m);
  }, [muteToggleSignal]);

  // Offline auto-switch away from Spotify / YouTube to local music
  useEffect(() => {
    if (!isOnline && activeSource === 'spotify') {
      setAudioNotice(tr(settings.language, 'spotifyNeedsOnline'));
      onUpdateSettings({ activeMusicSource: localTracks.length > 0 ? 'local' : 'ambient' });
    } else if (!isOnline && activeSource === 'youtube') {
      onUpdateSettings({ activeMusicSource: localTracks.length > 0 ? 'local' : 'ambient' });
    }
  }, [isOnline, activeSource, localTracks.length, settings.language, onUpdateSettings]);

  // Ambient engine sync (runs as main source OR as soft background overlay)
  useEffect(() => {
    const ambientActive = activeSource === 'ambient' || settings.ambientOverlayEnabled;
    const overlayVol = activeSource === 'ambient' ? (isMuted ? 0 : settings.musicVolume) : (isMuted ? 0 : settings.musicVolume * 0.45);
    ambientEngine.setMasterSettings(ambientActive ? overlayVol : 0, duckedByBreak);
    ambientEngine.syncMix(settings.ambientMix, !ambientActive || pausedByBreak);
  }, [activeSource, settings.ambientOverlayEnabled, settings.ambientMix, settings.musicVolume, isMuted, pausedByBreak, duckedByBreak]);

  // Refresh device library from IndexedDB + granted FS directory handles
  const refreshLocalLibrary = useCallback(async () => {
    const [mediaList, metaCache, handles] = await Promise.all([
      listMediaItems('audio'),
      listAudioTrackMeta(),
      listDirHandles(),
    ]);

    const metaById = new Map(metaCache.map((m) => [m.id, m]));
    const idbTracks: LocalTrackMeta[] = [];

    for (const item of mediaList) {
      let meta = metaById.get(item.id);
      if (!meta) {
        const tags = await extractAudioTags(item.blob, item.name);
        meta = {
          id: item.id,
          sourceKind: 'indexeddb',
          name: item.name,
          title: tags.title,
          artist: tags.artist,
          album: tags.album,
          coverDataUrl: tags.coverDataUrl,
          sizeBytes: item.sizeBytes,
          mimeType: item.mimeType,
        };
        await saveAudioTrackMeta(meta);
      }
      idbTracks.push(meta);
    }

    const grantedTracks: LocalTrackMeta[] = [];
    const needReauth: StoredDirHandleRecord[] = [];
    const nextFileMap = new Map<string, FileSystemFileHandle>();

    for (const h of handles) {
      const perm = await checkDirPermission(h.handle);
      if (perm === 'granted') {
        try {
          const { tracks, fileMap } = await scanAudioDirectory(h);
          grantedTracks.push(...tracks);
          fileMap.forEach((fh, k) => nextFileMap.set(k, fh));
        } catch {
          needReauth.push(h);
        }
      } else {
        needReauth.push(h);
      }
    }

    fsFileMapRef.current = nextFileMap;
    setDirHandles(handles);
    setNeedsReauthHandles(needReauth);
    const merged = [...idbTracks, ...grantedTracks];
    setLocalTracks(merged);
    if (!currentLocalTrackId && merged.length > 0) {
      setCurrentLocalTrackId(merged[0].id);
    }
  }, [currentLocalTrackId]);

  useEffect(() => {
    refreshLocalLibrary();
  }, [refreshLocalLibrary]);

  const addDeviceFiles = useCallback(
    async (files: FileList | null) => {
      if (!files) return;
      let firstNewId: string | null = null;
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('audio/') && !/\.(mp3|wav|ogg|m4a|flac|aac|opus)$/i.test(file.name)) continue;
        const id = `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const tags = await extractAudioTags(file, file.name);
        await saveMediaItem({
          id,
          kind: 'audio',
          name: file.name,
          mimeType: file.type || 'audio/mpeg',
          sizeBytes: file.size,
          blob: file,
          createdAt: Date.now(),
        });
        await saveAudioTrackMeta({
          id,
          sourceKind: 'indexeddb',
          name: file.name,
          title: tags.title,
          artist: tags.artist,
          album: tags.album,
          coverDataUrl: tags.coverDataUrl,
          sizeBytes: file.size,
          mimeType: file.type || 'audio/mpeg',
        });
        if (!firstNewId) firstNewId = id;
      }
      await refreshLocalLibrary();
      if (firstNewId) {
        setCurrentLocalTrackId(firstNewId);
        onUpdateSettings({ activeMusicSource: 'local' });
      }
    },
    [refreshLocalLibrary, onUpdateSettings]
  );

  const pickMusicFolder = useCallback(async () => {
    const picker = (window as unknown as { showDirectoryPicker?: (opts?: { mode?: 'read' }) => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker;
    if (typeof picker !== 'function') {
      setAudioNotice('Folder picker is supported in desktop Chrome and Edge. Use "Pick Audio Files" below instead.');
      return;
    }
    try {
      const handle = await picker({ mode: 'read' });
      await saveDirHandle(handle);
      await refreshLocalLibrary();
      onUpdateSettings({ activeMusicSource: 'local' });
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setAudioNotice('Could not read selected folder.');
      }
    }
  }, [refreshLocalLibrary, onUpdateSettings]);

  const reauthorizeFolder = useCallback(
    async (record: StoredDirHandleRecord) => {
      const ok = await requestDirPermission(record.handle);
      if (ok) await refreshLocalLibrary();
    },
    [refreshLocalLibrary]
  );

  const removeFolder = useCallback(
    async (id: string) => {
      await deleteDirHandle(id);
      await refreshLocalLibrary();
    },
    [refreshLocalLibrary]
  );

  const removeLocalTrack = useCallback(
    async (id: string) => {
      await deleteMediaItem(id);
      await refreshLocalLibrary();
    },
    [refreshLocalLibrary]
  );

  // Load selected local track into persistent <audio> element
  const loadAndPlayLocalTrack = useCallback(
    async (trackId: string, autoplay: boolean) => {
      const el = localAudioElRef.current;
      const meta = localTracks.find((t) => t.id === trackId);
      if (!el || !meta) return;

      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
        activeBlobUrlRef.current = null;
      }

      try {
        let blob: Blob | null = null;
        if (meta.sourceKind === 'indexeddb') {
          const list = await listMediaItems('audio');
          blob = list.find((m) => m.id === meta.id)?.blob || null;
        } else {
          const fh = fsFileMapRef.current.get(meta.id);
          if (fh) {
            const file = await fh.getFile();
            blob = file;
            if (!meta.coverDataUrl && meta.artist === meta.album) {
              const tags = await extractAudioTags(file, file.name);
              setLocalTracks((prev) =>
                prev.map((t) => (t.id === meta.id ? { ...t, ...tags, sizeBytes: file.size } : t))
              );
            }
          }
        }

        if (!blob) {
          throw new Error('File unavailable');
        }

        const url = URL.createObjectURL(blob);
        activeBlobUrlRef.current = url;
        el.src = url;
        el.volume = effectiveVolume;
        if (pendingSeekSecRef.current && pendingSeekSecRef.current > 1) {
          el.onloadedmetadata = () => {
            if (pendingSeekSecRef.current && el.duration > pendingSeekSecRef.current) {
              el.currentTime = pendingSeekSecRef.current;
            }
            pendingSeekSecRef.current = null;
            setDuration(el.duration || 0);
          };
        }
        if (autoplay && !pausedByBreak) {
          await el.play();
          setIsPlaying(true);
        }
      } catch {
        setAudioNotice(`Skipped unplayable file: ${meta.name}`);
        // Auto-advance if possible
        const idx = localTracks.findIndex((t) => t.id === trackId);
        if (localTracks.length > 1 && idx >= 0) {
          const next = localTracks[(idx + 1) % localTracks.length];
          setCurrentLocalTrackId(next.id);
        } else {
          setIsPlaying(false);
        }
      }
    },
    [localTracks, effectiveVolume, pausedByBreak]
  );

  // Sync volume & break pause on <audio>
  useEffect(() => {
    const el = localAudioElRef.current;
    if (!el) return;
    el.volume = effectiveVolume;
    if (pausedByBreak && !el.paused) {
      el.pause();
      setIsPlaying(false);
    }
  }, [effectiveVolume, pausedByBreak]);

  // Handle track selection change for local audio
  useEffect(() => {
    if (activeSource === 'local' && currentLocalTrackId && localTracks.length > 0) {
      loadAndPlayLocalTrack(currentLocalTrackId, isPlaying);
    }
  }, [currentLocalTrackId, activeSource]);

  // Spotify bootstrap (check URL ?spotify_code= fallback + existing token + SDK)
  const initSpotifySession = useCallback(async () => {
    if (!isOnline || !isSpotifyConfigured()) return;
    const token = await getValidSpotifyToken();
    if (!token) {
      setSpotifyConnected(false);
      setSpotifyProfile(null);
      return;
    }
    try {
      setSpotifyBusy(true);
      const [profile, playlists, liked] = await Promise.all([
        fetchSpotifyProfile(),
        fetchSpotifyPlaylists(),
        fetchSpotifyLikedTracks(),
      ]);
      setSpotifyConnected(true);
      setSpotifyProfile(profile);
      setSpotifyPlaylists(playlists);
      setSpotifyTracks(liked);

      if (profile.isPremium && !spotifyPlayerRef.current) {
        await loadSpotifyWebPlaybackSdk();
        if (window.Spotify?.Player) {
          const player = new window.Spotify.Player({
            name: 'FocusNest Study Player',
            getOAuthToken: async (cb) => {
              const t = await getValidSpotifyToken();
              if (t) cb(t);
            },
            volume: effectiveVolume,
          });
          player.addListener('ready', (payload: unknown) => {
            const dev = (payload as { device_id?: string }).device_id;
            if (dev) setSpotifyDeviceId(dev);
          });
          player.addListener('player_state_changed', (rawState: unknown) => {
            const st = rawState as {
              paused?: boolean;
              position?: number;
              duration?: number;
              track_window?: {
                current_track?: {
                  name?: string;
                  artists?: Array<{ name: string }>;
                  album?: { name?: string; images?: Array<{ url: string }> };
                };
              };
            } | null;
            if (!st) return;
            const ct = st.track_window?.current_track;
            if (ct) {
              setSpotifyNowPlaying({
                title: ct.name || 'Spotify',
                artist: (ct.artists || []).map((a) => a.name).join(', '),
                album: ct.album?.name || '',
                coverUrl: ct.album?.images?.[0]?.url,
                source: 'spotify',
              });
            }
            if (activeSource === 'spotify') {
              setIsPlaying(!st.paused);
              setCurrentTime((st.position || 0) / 1000);
              setDuration((st.duration || 0) / 1000);
            }
          });
          await player.connect();
          spotifyPlayerRef.current = player;
        }
      }
    } catch (err) {
      setAudioNotice((err as Error).message || 'Could not initialize Spotify.');
    } finally {
      setSpotifyBusy(false);
    }
  }, [isOnline, effectiveVolume, activeSource]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('spotify_code');
    const state = params.get('spotify_state') || '';
    if (code) {
      window.history.replaceState({}, '', window.location.pathname);
      exchangeSpotifyCode(code, state)
        .then(() => initSpotifySession())
        .catch((err) => setAudioNotice((err as Error).message));
    } else {
      initSpotifySession();
    }
  }, []);

  const connectSpotify = useCallback(async () => {
    try {
      setSpotifyBusy(true);
      await startSpotifyLoginPopup();
      await initSpotifySession();
      onUpdateSettings({ activeMusicSource: 'spotify' });
    } catch (err) {
      setAudioNotice((err as Error).message);
    } finally {
      setSpotifyBusy(false);
    }
  }, [initSpotifySession, onUpdateSettings]);

  const disconnectSpotifyAccount = useCallback(() => {
    spotifyPlayerRef.current?.disconnect();
    spotifyPlayerRef.current = null;
    disconnectSpotify();
    setSpotifyConnected(false);
    setSpotifyProfile(null);
    setSpotifyDeviceId(null);
    setSpotifyPlaylists([]);
    setSpotifyTracks([]);
    setSpotifyNowPlaying(null);
    if (activeSource === 'spotify') setIsPlaying(false);
  }, [activeSource]);

  const playSpotifyItem = useCallback(
    async (opts: { uris?: string[]; contextUri?: string; offsetUri?: string }) => {
      if (!spotifyDeviceId) {
        setAudioNotice('Spotify Web Player is still initializing. Try again in a moment.');
        return;
      }
      try {
        await startSpotifyPlayback(spotifyDeviceId, opts);
        onUpdateSettings({ activeMusicSource: 'spotify' });
        setIsPlaying(true);
      } catch (err) {
        setAudioNotice((err as Error).message);
      }
    },
    [spotifyDeviceId, onUpdateSettings]
  );

  // Sync Spotify volume & break pause
  useEffect(() => {
    spotifyPlayerRef.current?.setVolume(effectiveVolume).catch(() => {});
    if (activeSource === 'spotify' && pausedByBreak) {
      spotifyPlayerRef.current?.pause().catch(() => {});
    }
  }, [effectiveVolume, pausedByBreak, activeSource]);

  // YouTube IFrame API initialization
  const loadYouTubeTarget = useCallback(
    async (rawUrl: string) => {
      const parsed = parseYouTubeInput(rawUrl);
      if (!parsed || !isOnline || !ytHostRef.current) return;
      onUpdateSettings({ youtubeUrl: rawUrl, activeMusicSource: 'youtube' });

      await loadYouTubeIframeApi();
      if (!window.YT?.Player || !ytHostRef.current) return;

      ytPlayerRef.current?.destroy();
      ytHostRef.current.innerHTML = '';
      const slot = document.createElement('div');
      ytHostRef.current.appendChild(slot);

      const playerVars: Record<string, string | number> = {
        autoplay: 1,
        controls: 1,
        rel: 0,
        modestbranding: 1,
      };
      if (parsed.kind === 'playlist') {
        playerVars.listType = 'playlist';
        playerVars.list = parsed.id;
      }

      ytPlayerRef.current = new window.YT.Player(slot, {
        width: '100%',
        height: '180',
        videoId: parsed.kind === 'video' ? parsed.id : undefined,
        playerVars,
        events: {
          onReady: (e) => {
            e.target.setVolume(Math.round(effectiveVolume * 100));
            const data = e.target.getVideoData?.();
            setYtNowPlaying({
              title: data?.title || parsed.label,
              artist: data?.author || 'YouTube',
              album: 'YouTube Player',
              source: 'youtube',
            });
            setDuration(e.target.getDuration() || 0);
            setIsPlaying(true);
          },
          onStateChange: (e) => {
            // 1 = playing, 2 = paused, 0 = ended
            const data = e.target.getVideoData?.();
            if (data?.title) {
              setYtNowPlaying({
                title: data.title,
                artist: data.author || 'YouTube',
                album: 'YouTube Player',
                source: 'youtube',
              });
            }
            if (e.data === 1) {
              setIsPlaying(true);
              setDuration(e.target.getDuration() || 0);
            } else if (e.data === 2 || e.data === 0) {
              setIsPlaying(false);
            }
          },
        },
      });
    },
    [isOnline, effectiveVolume, onUpdateSettings]
  );

  // Sync YouTube volume & time polling
  useEffect(() => {
    if (ytPlayerRef.current) {
      ytPlayerRef.current.setVolume(Math.round(effectiveVolume * 100));
      if (activeSource === 'youtube' && pausedByBreak) {
        ytPlayerRef.current.pauseVideo();
      }
    }
  }, [effectiveVolume, pausedByBreak, activeSource]);

  useEffect(() => {
    if (activeSource !== 'youtube' || !isPlaying) return;
    const id = window.setInterval(() => {
      if (ytPlayerRef.current) {
        setCurrentTime(ytPlayerRef.current.getCurrentTime() || 0);
        setDuration(ytPlayerRef.current.getDuration() || 0);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [activeSource, isPlaying]);

  // Unified Transport Controls
  const pauseNonActiveSources = useCallback((targetSource: MusicSourceType) => {
    if (targetSource !== 'local' && localAudioElRef.current && !localAudioElRef.current.paused) {
      localAudioElRef.current.pause();
    }
    if (targetSource !== 'spotify') {
      spotifyPlayerRef.current?.pause().catch(() => {});
    }
    if (targetSource !== 'youtube') {
      ytPlayerRef.current?.pauseVideo();
    }
  }, []);

  const switchSource = useCallback(
    (src: MusicSourceType) => {
      pauseNonActiveSources(src);
      onUpdateSettings({ activeMusicSource: src });
    },
    [pauseNonActiveSources, onUpdateSettings]
  );

  const play = useCallback(() => {
    pauseNonActiveSources(activeSource);
    if (activeSource === 'local') {
      if (!currentLocalTrackId && localTracks.length > 0) {
        setCurrentLocalTrackId(localTracks[0].id);
        setIsPlaying(true);
        return;
      }
      localAudioElRef.current?.play().then(() => setIsPlaying(true)).catch(() => {});
    } else if (activeSource === 'spotify') {
      spotifyPlayerRef.current?.resume().then(() => setIsPlaying(true)).catch(() => {});
    } else if (activeSource === 'youtube') {
      ytPlayerRef.current?.playVideo();
      setIsPlaying(true);
    } else if (activeSource === 'ambient') {
      // Enable Rain if nothing is active in ambient mix
      const anyEnabled = Object.values(settings.ambientMix).some((s) => s.enabled);
      if (!anyEnabled) {
        onUpdateSettings({
          ambientMix: { ...settings.ambientMix, rain: { enabled: true, volume: 0.6 } },
        });
      }
      setIsPlaying(true);
    }
  }, [activeSource, currentLocalTrackId, localTracks, pauseNonActiveSources, settings.ambientMix, onUpdateSettings]);

  const pause = useCallback(() => {
    if (activeSource === 'local') {
      localAudioElRef.current?.pause();
    } else if (activeSource === 'spotify') {
      spotifyPlayerRef.current?.pause().catch(() => {});
    } else if (activeSource === 'youtube') {
      ytPlayerRef.current?.pauseVideo();
    } else if (activeSource === 'ambient') {
      const nextMix = { ...settings.ambientMix };
      Object.keys(nextMix).forEach((k) => {
        nextMix[k] = { ...nextMix[k], enabled: false };
      });
      onUpdateSettings({ ambientMix: nextMix });
    }
    setIsPlaying(false);
  }, [activeSource, settings.ambientMix, onUpdateSettings]);

  const togglePlay = useCallback(() => {
    if (isPlaying) pause();
    else play();
  }, [isPlaying, play, pause]);

  const next = useCallback(() => {
    if (activeSource === 'local' && localTracks.length > 0) {
      const idx = localTracks.findIndex((t) => t.id === currentLocalTrackId);
      const nextIdx = shuffle
        ? Math.floor(Math.random() * localTracks.length)
        : (idx + 1) % localTracks.length;
      setCurrentLocalTrackId(localTracks[nextIdx].id);
      setIsPlaying(true);
    } else if (activeSource === 'spotify') {
      spotifyPlayerRef.current?.nextTrack().catch(() => {});
    } else if (activeSource === 'youtube') {
      ytPlayerRef.current?.nextVideo?.();
    }
  }, [activeSource, localTracks, currentLocalTrackId, shuffle]);

  const previous = useCallback(() => {
    if (activeSource === 'local' && localTracks.length > 0) {
      const idx = localTracks.findIndex((t) => t.id === currentLocalTrackId);
      const prevIdx = (idx - 1 + localTracks.length) % localTracks.length;
      setCurrentLocalTrackId(localTracks[prevIdx].id);
      setIsPlaying(true);
    } else if (activeSource === 'spotify') {
      spotifyPlayerRef.current?.previousTrack().catch(() => {});
    } else if (activeSource === 'youtube') {
      ytPlayerRef.current?.previousVideo?.();
    }
  }, [activeSource, localTracks, currentLocalTrackId]);

  const seek = useCallback(
    (sec: number) => {
      setCurrentTime(sec);
      if (activeSource === 'local' && localAudioElRef.current) {
        localAudioElRef.current.currentTime = sec;
      } else if (activeSource === 'spotify') {
        spotifyPlayerRef.current?.seek(Math.round(sec * 1000)).catch(() => {});
      } else if (activeSource === 'youtube') {
        ytPlayerRef.current?.seekTo(sec, true);
      }
    },
    [activeSource]
  );

  // Sleep timer countdown
  useEffect(() => {
    if (sleepMinutes <= 0) return;
    const id = window.setTimeout(() => {
      pause();
      const nextMix = { ...settings.ambientMix };
      Object.keys(nextMix).forEach((k) => {
        nextMix[k] = { ...nextMix[k], enabled: false };
      });
      onUpdateSettings({ ambientMix: nextMix });
      setSleepMinutes(0);
    }, sleepMinutes * 60 * 1000);
    return () => clearTimeout(id);
  }, [sleepMinutes, pause, settings.ambientMix, onUpdateSettings]);

  const currentLocalMeta = localTracks.find((t) => t.id === currentLocalTrackId) || null;
  const nowPlaying: UnifiedNowPlaying =
    activeSource === 'spotify' && spotifyNowPlaying
      ? spotifyNowPlaying
      : activeSource === 'youtube' && ytNowPlaying
        ? ytNowPlaying
        : activeSource === 'local' && currentLocalMeta
          ? {
              title: currentLocalMeta.title,
              artist: currentLocalMeta.artist,
              album: currentLocalMeta.album,
              coverUrl: currentLocalMeta.coverDataUrl,
              source: 'local',
            }
          : {
              title: tr(settings.language, 'tabAmbient'),
              artist: 'FocusNest Soundscape',
              album: 'Offline Web Audio',
              source: 'ambient',
            };

  // Lock-screen & hardware media key integration (Media Session API)
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: nowPlaying.title,
        artist: nowPlaying.artist,
        album: nowPlaying.album,
        artwork: nowPlaying.coverUrl ? [{ src: nowPlaying.coverUrl }] : [{ src: '/pwa-192x192.png' }],
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', play);
      navigator.mediaSession.setActionHandler('pause', pause);
      navigator.mediaSession.setActionHandler('previoustrack', previous);
      navigator.mediaSession.setActionHandler('nexttrack', next);
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') seek(details.seekTime);
      });
    } catch {
      // Ignore Media Session errors on partial implementations
    }
  }, [nowPlaying.title, nowPlaying.artist, nowPlaying.album, nowPlaying.coverUrl, isPlaying, play, pause, previous, next, seek]);

  return {
    activeSource,
    switchSource,
    isPlaying,
    play,
    pause,
    togglePlay,
    next,
    previous,
    seek,
    shuffle,
    setShuffle,
    repeat,
    setRepeat,
    currentTime,
    duration,
    isMuted,
    setIsMuted,
    sleepMinutes,
    setSleepMinutes,
    nowPlaying,
    audioNotice,
    clearAudioNotice: () => setAudioNotice(null),
    // Local
    localAudioElRef,
    localTracks,
    currentLocalTrackId,
    selectLocalTrack: (id: string) => {
      setCurrentLocalTrackId(id);
      onUpdateSettings({ activeMusicSource: 'local' });
      setIsPlaying(true);
    },
    addDeviceFiles,
    pickMusicFolder,
    dirHandles,
    needsReauthHandles,
    reauthorizeFolder,
    removeFolder,
    removeLocalTrack,
    onLocalTimeUpdate: () => setCurrentTime(localAudioElRef.current?.currentTime || 0),
    onLocalLoadedMeta: () => setDuration(localAudioElRef.current?.duration || 0),
    onLocalTrackEnded: () => {
      if (repeat === 'one' && localAudioElRef.current) {
        localAudioElRef.current.currentTime = 0;
        localAudioElRef.current.play().catch(() => {});
      } else if (repeat === 'all') {
        next();
      } else {
        const idx = localTracks.findIndex((t) => t.id === currentLocalTrackId);
        if (idx >= 0 && idx < localTracks.length - 1) next();
        else setIsPlaying(false);
      }
    },
    // Spotify
    spotifyConfigured: isSpotifyConfigured(),
    spotifyConnected,
    spotifyProfile,
    spotifyPlaylists,
    spotifyTracks,
    spotifyBusy,
    connectSpotify,
    disconnectSpotifyAccount,
    playSpotifyItem,
    loadPlaylistTracks: fetchSpotifyPlaylistTracks,
    searchSpotify: searchSpotifyTracks,
    setSpotifyTracks,
    // YouTube
    ytHostRef,
    loadYouTubeTarget,
  };
}
