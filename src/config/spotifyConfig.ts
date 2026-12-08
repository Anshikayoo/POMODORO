// Single configuration file for Spotify PKCE OAuth (no client secret is ever used in the browser).
// To enable Spotify Premium Web Playback SDK & library browsing:
// 1. Create an app at https://developer.spotify.com/dashboard
// 2. Copy your Client ID into VITE_SPOTIFY_CLIENT_ID in .env (or paste it directly below as fallback)
// 3. Add your Redirect URI: `${window.location.origin}/auth/spotify/callback`

export const SPOTIFY_CLIENT_ID: string =
  (import.meta.env.VITE_SPOTIFY_CLIENT_ID as string | undefined)?.trim() || '';

export const SPOTIFY_SCOPES = [
  'streaming',
  'user-read-email',
  'user-read-private',
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-library-read',
  'playlist-read-private',
  'playlist-read-collaborative',
].join(' ');

export function getSpotifyRedirectUri(): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}/auth/spotify/callback`;
}
