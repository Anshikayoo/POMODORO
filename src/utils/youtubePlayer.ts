export interface ParsedYouTubeTarget {
  kind: 'video' | 'playlist';
  id: string;
  label: string;
}

export function parseYouTubeInput(raw: string): ParsedYouTubeTarget | null {
  try {
    const url = new URL(raw.trim());
    const host = url.hostname.toLowerCase();
    if (!host.includes('youtube.com') && !host.includes('youtu.be')) {
      return null;
    }
    const listId = url.searchParams.get('list');
    let videoId = url.searchParams.get('v');
    if (!videoId && host.includes('youtu.be')) {
      videoId = url.pathname.slice(1).split('/')[0];
    }
    if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      return { kind: 'video', id: videoId, label: `YouTube · ${videoId}` };
    }
    if (listId && /^[a-zA-Z0-9_-]{6,60}$/.test(listId)) {
      return { kind: 'playlist', id: listId, label: `YouTube Playlist · ${listId.slice(0, 10)}` };
    }
    return null;
  } catch {
    return null;
  }
}

export interface YTPlayerInstance {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  setVolume(vol: number): void;
  nextVideo?(): void;
  previousVideo?(): void;
  getCurrentTime(): number;
  getDuration(): number;
  getVideoData?(): { title?: string; author?: string; video_id?: string };
  destroy(): void;
}

declare global {
  interface Window {
    onYouTubeIframeAPIReady?: () => void;
    YT?: {
      Player: new (
        element: HTMLElement | string,
        opts: {
          height?: string | number;
          width?: string | number;
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (e: { target: YTPlayerInstance }) => void;
            onStateChange?: (e: { data: number; target: YTPlayerInstance }) => void;
            onError?: () => void;
          };
        }
      ) => YTPlayerInstance;
    };
  }
}

let ytPromise: Promise<void> | null = null;

export function loadYouTubeIframeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (ytPromise) return ytPromise;

  ytPromise = new Promise<void>((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      resolve();
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => {
      ytPromise = null;
      reject(new Error('Could not load YouTube IFrame Player API.'));
    };
    document.head.appendChild(script);
  });

  return ytPromise;
}
