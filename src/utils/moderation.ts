// Client & shared moderation helpers for nicknames, chat messages, and URL safety.

const BLOCKED_WORDS = [
  'fuck', 'shit', 'bitch', 'asshole', 'bastard', 'dick', 'pussy', 'cunt',
  'slut', 'whore', 'faggot', 'nigger', 'nigga', 'retard', 'kys', 'kill yourself',
  'porn', 'nude', 'sexting', 'scam', 'phishing',
];

const URL_REGEX = /(https?:\/\/[^\s]+|www\.[^\s]+|[a-zA-Z0-9-]+\.(com|net|org|io|co|me|ly|gg|xyz|in|uk|info|biz)(\/[^\s]*)?)/gi;

export function stripHtmlTags(input: string): string {
  return input.replace(/[<>]/g, '');
}

export function containsUrl(input: string): boolean {
  URL_REGEX.lastIndex = 0;
  return URL_REGEX.test(input);
}

export function containsProfanity(input: string): boolean {
  const normalized = input.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
  return BLOCKED_WORDS.some((word) => {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b${escaped}\\b`, 'i');
    return re.test(normalized);
  });
}

export function sanitizeNickname(raw: string): { valid: boolean; value: string; error?: string } {
  const cleaned = stripHtmlTags(raw).trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return { valid: false, value: '', error: 'Please enter a nickname.' };
  }
  if (cleaned.length > 20) {
    return { valid: false, value: cleaned.slice(0, 20), error: 'Nickname must be 20 characters or less.' };
  }
  if (containsProfanity(cleaned)) {
    return { valid: false, value: '', error: 'Please choose a respectful nickname.' };
  }
  if (containsUrl(cleaned)) {
    return { valid: false, value: '', error: 'Links are not allowed in nicknames.' };
  }
  return { valid: true, value: cleaned };
}

export function validateChatMessage(
  raw: string,
  recentMessages: string[]
): { valid: boolean; value: string; error?: string } {
  const cleaned = stripHtmlTags(raw).trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return { valid: false, value: '', error: 'Message cannot be empty.' };
  }
  if (cleaned.length > 140) {
    return { valid: false, value: '', error: 'Messages are limited to 140 characters.' };
  }
  if (containsUrl(cleaned)) {
    return { valid: false, value: '', error: 'Links and URLs are blocked in study chat to keep everyone focused.' };
  }
  if (containsProfanity(cleaned)) {
    return { valid: false, value: '', error: 'Message blocked by the study room safety filter.' };
  }
  // Repeated message spam check (last 3 messages)
  const lower = cleaned.toLowerCase();
  const repeatCount = recentMessages.slice(-3).filter((m) => m.toLowerCase() === lower).length;
  if (repeatCount >= 2) {
    return { valid: false, value: '', error: 'Please avoid sending the exact same message repeatedly.' };
  }
  return { valid: true, value: cleaned };
}

export function validateSafeImageUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function parseMediaEmbedUrl(raw: string): { provider: 'youtube' | 'spotify'; embedUrl: string } | null {
  try {
    const parsed = new URL(raw.trim());
    const host = parsed.hostname.toLowerCase();
    // YouTube watch / playlist / youtu.be
    if (host.includes('youtube.com') || host.includes('youtu.be')) {
      const listId = parsed.searchParams.get('list');
      if (listId && /^[a-zA-Z0-9_-]+$/.test(listId)) {
        return {
          provider: 'youtube',
          embedUrl: `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(listId)}`,
        };
      }
      let videoId = parsed.searchParams.get('v');
      if (!videoId && host.includes('youtu.be')) {
        videoId = parsed.pathname.slice(1).split('/')[0];
      }
      if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
        return {
          provider: 'youtube',
          embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(videoId)}`,
        };
      }
    }
    // Spotify playlist / album / track
    if (host === 'open.spotify.com') {
      const parts = parsed.pathname.split('/').filter(Boolean);
      const validTypes = ['playlist', 'album', 'track', 'episode'];
      if (parts.length >= 2 && validTypes.includes(parts[0]) && /^[a-zA-Z0-9]+$/.test(parts[1])) {
        return {
          provider: 'spotify',
          embedUrl: `https://open.spotify.com/embed/${parts[0]}/${parts[1]}`,
        };
      }
    }
    return null;
  } catch {
    return null;
  }
}
