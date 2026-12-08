import { SPOTIFY_CLIENT_ID, SPOTIFY_SCOPES, getSpotifyRedirectUri } from '../config/spotifyConfig';

const TOKEN_STORAGE_KEY = 'focusnest_spotify_tokens_v1';
const PKCE_VERIFIER_KEY = 'focusnest_spotify_pkce_verifier';
const PKCE_STATE_KEY = 'focusnest_spotify_pkce_state';

export interface SpotifyTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

export interface SpotifyProfile {
  id: string;
  displayName: string;
  isPremium: boolean;
  product: string;
}

export interface SpotifyTrackItem {
  id: string;
  uri: string;
  name: string;
  artists: string;
  album: string;
  coverUrl?: string;
  durationMs: number;
}

export interface SpotifyPlaylistItem {
  id: string;
  uri: string;
  name: string;
  trackCount: number;
  coverUrl?: string;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let str = '';
  for (let i = 0; i < bytes.length; i++) {
    str += String.fromCharCode(bytes[i]);
  }
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function generatePkcePair(): Promise<{ verifier: string; challenge: string }> {
  const bytes = new Uint8Array(48);
  crypto.getRandomValues(bytes);
  const verifier = base64UrlEncode(bytes);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = base64UrlEncode(new Uint8Array(digest));
  return { verifier, challenge };
}

export function isSpotifyConfigured(): boolean {
  return Boolean(SPOTIFY_CLIENT_ID && SPOTIFY_CLIENT_ID.length >= 10);
}

export function loadSpotifyTokens(): SpotifyTokens | null {
  try {
    const raw = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SpotifyTokens;
    if (!parsed.accessToken) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveSpotifyTokens(tokens: SpotifyTokens) {
  localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens));
}

export function disconnectSpotify() {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(PKCE_VERIFIER_KEY);
  localStorage.removeItem(PKCE_STATE_KEY);
}

export async function refreshSpotifyAccessToken(): Promise<SpotifyTokens | null> {
  const current = loadSpotifyTokens();
  if (!current?.refreshToken || !isSpotifyConfigured()) return null;
  try {
    const body = new URLSearchParams({
      client_id: SPOTIFY_CLIENT_ID,
      grant_type: 'refresh_token',
      refresh_token: current.refreshToken,
    });
    const res = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!res.ok) {
      disconnectSpotify();
      return null;
    }
    const data = await res.json();
    const updated: SpotifyTokens = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || current.refreshToken,
      expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
    };
    saveSpotifyTokens(updated);
    return updated;
  } catch {
    return null;
  }
}

export async function getValidSpotifyToken(): Promise<string | null> {
  const tokens = loadSpotifyTokens();
  if (!tokens) return null;
  if (Date.now() < tokens.expiresAt - 60_000) {
    return tokens.accessToken;
  }
  const refreshed = await refreshSpotifyAccessToken();
  return refreshed?.accessToken || null;
}

export async function exchangeSpotifyCode(code: string, state?: string): Promise<SpotifyTokens> {
  const expectedState = localStorage.getItem(PKCE_STATE_KEY);
  const verifier = localStorage.getItem(PKCE_VERIFIER_KEY);
  if (!verifier) {
    throw new Error('Missing PKCE code verifier. Please try connecting Spotify again.');
  }
  if (expectedState && state && expectedState !== state) {
    throw new Error('Spotify OAuth state mismatch.');
  }

  const body = new URLSearchParams({
    client_id: SPOTIFY_CLIENT_ID,
    grant_type: 'authorization_code',
    code,
    redirect_uri: getSpotifyRedirectUri(),
    code_verifier: verifier,
  });

  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Spotify token exchange failed (${res.status}): ${errText}`);
  }
  const data = await res.json();
  const tokens: SpotifyTokens = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || '',
    expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
  };
  saveSpotifyTokens(tokens);
  localStorage.removeItem(PKCE_VERIFIER_KEY);
  localStorage.removeItem(PKCE_STATE_KEY);
  return tokens;
}

export async function startSpotifyLoginPopup(): Promise<SpotifyTokens> {
  if (!isSpotifyConfigured()) {
    throw new Error('Spotify Client ID is not configured.');
  }
  const { verifier, challenge } = await generatePkcePair();
  const stateBytes = new Uint8Array(16);
  crypto.getRandomValues(stateBytes);
  const state = base64UrlEncode(stateBytes);

  localStorage.setItem(PKCE_VERIFIER_KEY, verifier);
  localStorage.setItem(PKCE_STATE_KEY, state);

  const authParams = new URLSearchParams({
    client_id: SPOTIFY_CLIENT_ID,
    response_type: 'code',
    redirect_uri: getSpotifyRedirectUri(),
    scope: SPOTIFY_SCOPES,
    code_challenge_method: 'S256',
    code_challenge: challenge,
    state,
    show_dialog: 'true',
  });

  const authUrl = `https://accounts.spotify.com/authorize?${authParams.toString()}`;
  const popup = window.open(
    authUrl,
    'focusnest_spotify_auth',
    'width=480,height=680,menubar=no,toolbar=no,location=yes'
  );

  if (!popup) {
    throw new Error('Popup blocked by browser. Please allow popups for FocusNest to sign in with Spotify.');
  }

  return new Promise<SpotifyTokens>((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      window.removeEventListener('message', onMessage);
      window.clearInterval(pollTimer);
    };

    const onMessage = async (event: MessageEvent) => {
      const data = event.data;
      if (!data || data.type !== 'SPOTIFY_OAUTH_CODE') return;
      settled = true;
      cleanup();
      if (data.error) {
        reject(new Error(`Spotify login declined: ${data.error}`));
        return;
      }
      if (!data.code) {
        reject(new Error('No authorization code returned from Spotify.'));
        return;
      }
      try {
        const tokens = await exchangeSpotifyCode(String(data.code), String(data.state || ''));
        resolve(tokens);
      } catch (err) {
        reject(err);
      }
    };

    window.addEventListener('message', onMessage);

    const pollTimer = window.setInterval(() => {
      if (popup.closed && !settled) {
        settled = true;
        cleanup();
        reject(new Error('Spotify login window was closed before completing authorization.'));
      }
    }, 500);
  });
}

async function spotifyFetch<T>(endpoint: string, init?: RequestInit): Promise<T> {
  const token = await getValidSpotifyToken();
  if (!token) throw new Error('Spotify is not connected.');
  const res = await fetch(`https://api.spotify.com/v1${endpoint}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (res.status === 204) return undefined as T;
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Spotify API error (${res.status}): ${text}`);
  }
  return (await res.json()) as T;
}

export async function fetchSpotifyProfile(): Promise<SpotifyProfile> {
  const data = await spotifyFetch<{ id: string; display_name?: string; product?: string }>('/me');
  const product = (data.product || 'free').toLowerCase();
  return {
    id: data.id,
    displayName: data.display_name || 'Spotify User',
    isPremium: product === 'premium',
    product,
  };
}

export async function fetchSpotifyPlaylists(): Promise<SpotifyPlaylistItem[]> {
  const data = await spotifyFetch<{
    items: Array<{
      id: string;
      uri: string;
      name: string;
      tracks?: { total: number };
      images?: Array<{ url: string }>;
    }>;
  }>('/me/playlists?limit=25');
  return (data.items || []).map((p) => ({
    id: p.id,
    uri: p.uri,
    name: p.name,
    trackCount: p.tracks?.total || 0,
    coverUrl: p.images?.[0]?.url,
  }));
}

interface RawSpotifyTrack {
  id: string;
  uri: string;
  name: string;
  duration_ms?: number;
  artists?: Array<{ name: string }>;
  album?: { name: string; images?: Array<{ url: string }> };
}

function mapTrack(t: RawSpotifyTrack): SpotifyTrackItem {
  return {
    id: t.id,
    uri: t.uri,
    name: t.name,
    artists: (t.artists || []).map((a) => a.name).join(', '),
    album: t.album?.name || '',
    coverUrl: t.album?.images?.[0]?.url,
    durationMs: t.duration_ms || 0,
  };
}

export async function fetchSpotifyLikedTracks(): Promise<SpotifyTrackItem[]> {
  const data = await spotifyFetch<{ items: Array<{ track: RawSpotifyTrack | null }> }>('/me/tracks?limit=30');
  return (data.items || [])
    .map((item) => item.track)
    .filter((t): t is RawSpotifyTrack => Boolean(t && t.uri))
    .map(mapTrack);
}

export async function fetchSpotifyPlaylistTracks(playlistId: string): Promise<SpotifyTrackItem[]> {
  const data = await spotifyFetch<{ items: Array<{ track: RawSpotifyTrack | null }> }>(
    `/playlists/${encodeURIComponent(playlistId)}/tracks?limit=40`
  );
  return (data.items || [])
    .map((item) => item.track)
    .filter((t): t is RawSpotifyTrack => Boolean(t && t.uri))
    .map(mapTrack);
}

export async function searchSpotifyTracks(query: string): Promise<SpotifyTrackItem[]> {
  if (!query.trim()) return [];
  const data = await spotifyFetch<{ tracks?: { items: RawSpotifyTrack[] } }>(
    `/search?type=track&limit=20&q=${encodeURIComponent(query.trim())}`
  );
  return (data.tracks?.items || []).map(mapTrack);
}

export async function startSpotifyPlayback(
  deviceId: string,
  opts: { uris?: string[]; contextUri?: string; offsetUri?: string }
): Promise<void> {
  const body: Record<string, unknown> = {};
  if (opts.contextUri) {
    body.context_uri = opts.contextUri;
    if (opts.offsetUri) body.offset = { uri: opts.offsetUri };
  } else if (opts.uris && opts.uris.length > 0) {
    body.uris = opts.uris;
  }
  await spotifyFetch(`/me/player/play?device_id=${encodeURIComponent(deviceId)}`, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

// Spotify Web Playback SDK global types
export interface SpotifySdkPlayer {
  connect(): Promise<boolean>;
  disconnect(): void;
  addListener(event: string, cb: (payload: unknown) => void): void;
  togglePlay(): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  previousTrack(): Promise<void>;
  nextTrack(): Promise<void>;
  seek(positionMs: number): Promise<void>;
  setVolume(volume: number): Promise<void>;
}

declare global {
  interface Window {
    onSpotifyWebPlaybackSDKReady?: () => void;
    Spotify?: {
      Player: new (opts: {
        name: string;
        getOAuthToken: (cb: (token: string) => void) => void;
        volume?: number;
      }) => SpotifySdkPlayer;
    };
  }
}

let sdkLoadPromise: Promise<void> | null = null;

export function loadSpotifyWebPlaybackSdk(): Promise<void> {
  if (window.Spotify?.Player) return Promise.resolve();
  if (sdkLoadPromise) return sdkLoadPromise;

  sdkLoadPromise = new Promise<void>((resolve, reject) => {
    window.onSpotifyWebPlaybackSDKReady = () => resolve();
    const script = document.createElement('script');
    script.src = 'https://sdk.scdn.co/spotify-player.js';
    script.async = true;
    script.onerror = () => {
      sdkLoadPromise = null;
      reject(new Error('Could not load Spotify Web Playback SDK.'));
    };
    document.head.appendChild(script);
  });

  return sdkLoadPromise;
}
