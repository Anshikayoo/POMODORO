import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const ROOM_EXPIRY_MS = 24 * 60 * 60 * 1000; // 24 hours of inactivity
const CHAT_COOLDOWN_MS = 5000; // 1 message every 5s
const CHEER_COOLDOWN_MS = 3000;
const MAX_CHAT_HISTORY = 50;

// Server-side safety filters (mirror client validation so API cannot be bypassed)
const BLOCKED_WORDS = [
  'fuck', 'shit', 'bitch', 'asshole', 'bastard', 'dick', 'pussy', 'cunt',
  'slut', 'whore', 'faggot', 'nigger', 'nigga', 'retard', 'kys', 'kill yourself',
  'porn', 'nude', 'sexting', 'scam', 'phishing',
];
const URL_REGEX = /(https?:\/\/[^\s]+|www\.[^\s]+|[a-zA-Z0-9-]+\.(com|net|org|io|co|me|ly|gg|xyz|in|uk|info|biz)(\/[^\s]*)?)/gi;

function stripUnsafeChars(str: string): string {
  return String(str || '').replace(/[<>]/g, '').trim().replace(/\s+/g, ' ');
}

function hasProfanity(str: string): boolean {
  const normalized = str.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
  return BLOCKED_WORDS.some((w) => {
    const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(normalized);
  });
}

function hasUrl(str: string): boolean {
  URL_REGEX.lastIndex = 0;
  return URL_REGEX.test(str);
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return code;
}

interface ServerMember {
  id: string;
  nickname: string;
  avatarEmoji: string;
  avatarColor: string;
  status: 'Focusing' | 'On break' | 'Away' | 'DND';
  currentTask: string;
  focusedMinutes: number;
  pomodorosCompleted: number;
  isHost: boolean;
  joinedAt: number;
  lastMessageAt: number;
  lastCheerAt: number;
  recentTexts: string[];
  ws: WebSocket | null;
}

interface ServerPendingRequest {
  id: string;
  nickname: string;
  avatarEmoji: string;
  avatarColor: string;
  requestedAt: number;
  ws: WebSocket;
}

interface ServerMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderEmoji: string;
  text: string;
  isPreset?: boolean;
  createdAt: number;
}

interface ServerRoom {
  code: string;
  name: string;
  goalMinutes: number;
  totalFocusedMinutes: number;
  capacity: number;
  locked: boolean;
  passwordHash: string | null;
  requireApproval: boolean;
  anyoneCanControl: boolean;
  chatDuringFocus: boolean;
  hostId: string;
  timer: {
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
  };
  members: Map<string, ServerMember>;
  pendingRequests: Map<string, ServerPendingRequest>;
  messages: ServerMessage[];
  lastActivityAt: number;
  goalCelebrated: boolean;
}

const rooms = new Map<string, ServerRoom>();

function hashPassword(pwd: string): string {
  return crypto.createHash('sha256').update(pwd).digest('hex');
}

function serializeRoom(room: ServerRoom) {
  return {
    code: room.code,
    name: room.name,
    goalMinutes: room.goalMinutes,
    totalFocusedMinutes: room.totalFocusedMinutes,
    capacity: room.capacity,
    locked: room.locked,
    hasPassword: Boolean(room.passwordHash),
    requireApproval: room.requireApproval,
    anyoneCanControl: room.anyoneCanControl,
    chatDuringFocus: room.chatDuringFocus,
    hostId: room.hostId,
    timer: room.timer,
    members: Array.from(room.members.values()).map((m) => ({
      id: m.id,
      nickname: m.nickname,
      avatarEmoji: m.avatarEmoji,
      avatarColor: m.avatarColor,
      status: m.status,
      currentTask: m.currentTask,
      focusedMinutes: m.focusedMinutes,
      pomodorosCompleted: m.pomodorosCompleted,
      isHost: m.isHost,
      joinedAt: m.joinedAt,
    })),
    pendingRequests: Array.from(room.pendingRequests.values()).map((p) => ({
      id: p.id,
      nickname: p.nickname,
      avatarEmoji: p.avatarEmoji,
      avatarColor: p.avatarColor,
      requestedAt: p.requestedAt,
    })),
    messages: room.messages,
    lastActivityAt: room.lastActivityAt,
  };
}

function sendJson(ws: WebSocket | null, payload: unknown) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: ServerRoom, extraEvent?: unknown) {
  const roomState = serializeRoom(room);
  const msg = JSON.stringify({
    type: 'room:state',
    serverTime: Date.now(),
    room: roomState,
    event: extraEvent || null,
  });
  for (const m of room.members.values()) {
    if (m.ws && m.ws.readyState === WebSocket.OPEN) {
      m.ws.send(msg);
    }
  }
}

function makeUniqueNickname(room: ServerRoom, rawNickname: string): string {
  const existing = new Set(Array.from(room.members.values()).map((m) => m.nickname.toLowerCase()));
  if (!existing.has(rawNickname.toLowerCase())) return rawNickname;
  let counter = 2;
  while (counter < 100) {
    const suffix = ` #${counter}`;
    const base = rawNickname.slice(0, 20 - suffix.length);
    const candidate = `${base}${suffix}`;
    if (!existing.has(candidate.toLowerCase())) return candidate;
    counter++;
  }
  return `${rawNickname.slice(0, 15)} #${crypto.randomInt(10, 99)}`;
}

function getModeDurationMs(timer: ServerRoom['timer'], mode: ServerRoom['timer']['mode']): number {
  if (mode === 'pomodoro') return timer.pomodoroMinutes * 60 * 1000;
  if (mode === 'shortBreak') return timer.shortBreakMinutes * 60 * 1000;
  return timer.longBreakMinutes * 60 * 1000;
}

function transferHostIfNeeded(room: ServerRoom) {
  if (room.members.size === 0) return;
  if (room.members.has(room.hostId)) return;
  const sorted = Array.from(room.members.values()).sort((a, b) => a.joinedAt - b.joinedAt);
  const nextHost = sorted[0];
  if (nextHost) {
    room.hostId = nextHost.id;
    nextHost.isHost = true;
    broadcastRoom(room, { kind: 'host_transferred', newHostName: nextHost.nickname });
  }
}

function advanceTimerIfExpired(room: ServerRoom) {
  if (!room.timer.isRunning || !room.timer.endTime) return false;
  const now = Date.now();
  if (now < room.timer.endTime) return false;

  const finishedMode = room.timer.mode;
  if (finishedMode === 'pomodoro') {
    const mins = room.timer.pomodoroMinutes;
    for (const member of room.members.values()) {
      if (member.status === 'Focusing' || member.status === 'DND') {
        member.focusedMinutes += mins;
        member.pomodorosCompleted += 1;
        room.totalFocusedMinutes += mins;
      }
    }
    const isLong = room.timer.sessionCount >= room.timer.longBreakInterval;
    room.timer.mode = isLong ? 'longBreak' : 'shortBreak';
    if (isLong) room.timer.sessionCount = 1;
    else room.timer.sessionCount += 1;
  } else {
    room.timer.mode = 'pomodoro';
  }

  room.timer.isRunning = false;
  room.timer.endTime = null;
  room.timer.remainingMsOnPause = getModeDurationMs(room.timer, room.timer.mode);
  room.timer.updatedAt = now;
  room.lastActivityAt = now;

  let goalHit = false;
  if (!room.goalCelebrated && room.totalFocusedMinutes >= room.goalMinutes) {
    room.goalCelebrated = true;
    goalHit = true;
  }

  broadcastRoom(room, {
    kind: 'session_completed',
    finishedMode,
    goalHit,
  });
  return true;
}

// Periodically check expired timers (1s) and clean up inactive 24h rooms (5m)
setInterval(() => {
  for (const room of rooms.values()) {
    advanceTimerIfExpired(room);
  }
}, 1000);

setInterval(() => {
  const cutoff = Date.now() - ROOM_EXPIRY_MS;
  for (const [code, room] of rooms.entries()) {
    if (room.lastActivityAt < cutoff) {
      for (const m of room.members.values()) {
        sendJson(m.ws, { type: 'room:ended', reason: 'Room expired after 24 hours of inactivity.' });
      }
      rooms.delete(code);
    }
  }
}, 5 * 60 * 1000);

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size, serverTime: Date.now() });
  });

  // Spotify PKCE OAuth popup callback (posts code safely back to opener iframe)
  app.get(['/auth/spotify/callback', '/auth/spotify/callback/'], (req, res) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const error = typeof req.query.error === 'string' ? req.query.error : '';

    const payload = JSON.stringify({
      type: 'SPOTIFY_OAUTH_CODE',
      code,
      state,
      error,
    });

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html>
  <head><title>Spotify Connection · FocusNest</title></head>
  <body style="font-family:system-ui,sans-serif;background:#0f172a;color:#f8fafc;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
    <p>Completing Spotify connection...</p>
    <script>
      (function () {
        var msg = ${payload};
        if (window.opener) {
          window.opener.postMessage(msg, '*');
          window.close();
        } else {
          var q = new URLSearchParams();
          if (msg.code) q.set('spotify_code', msg.code);
          if (msg.state) q.set('spotify_state', msg.state);
          if (msg.error) q.set('spotify_error', msg.error);
          window.location.replace('/?' + q.toString());
        }
      })();
    </script>
  </body>
</html>`);
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = String(req.params.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ exists: false, message: 'Study room not found or expired.' });
      return;
    }
    res.json({
      exists: true,
      code: room.code,
      name: room.name,
      memberCount: room.members.size,
      capacity: room.capacity,
      locked: room.locked,
      hasPassword: Boolean(room.passwordHash),
      requireApproval: room.requireApproval,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    let currentRoomCode: string | null = null;
    let currentMemberId: string | null = null;

    sendJson(ws, { type: 'server:hello', serverTime: Date.now() });

    const leaveCurrentRoom = (explicitLeave: boolean) => {
      if (!currentRoomCode || !currentMemberId) return;
      const room = rooms.get(currentRoomCode);
      if (room) {
        room.pendingRequests.delete(currentMemberId);
        const member = room.members.get(currentMemberId);
        if (member) {
          if (explicitLeave) {
            room.members.delete(currentMemberId);
            transferHostIfNeeded(room);
            room.lastActivityAt = Date.now();
            broadcastRoom(room, { kind: 'member_left', nickname: member.nickname });
          } else {
            // Keep member briefly for reconnects, or mark away and transfer host if needed
            member.ws = null;
            member.status = 'Away';
            setTimeout(() => {
              const latestRoom = rooms.get(currentRoomCode || '');
              const latestMember = latestRoom?.members.get(currentMemberId || '');
              if (latestRoom && latestMember && latestMember.ws === null) {
                latestRoom.members.delete(latestMember.id);
                transferHostIfNeeded(latestRoom);
                broadcastRoom(latestRoom, { kind: 'member_left', nickname: latestMember.nickname });
              }
            }, 12000);
          }
        }
      }
      currentRoomCode = null;
      currentMemberId = null;
    };

    ws.on('message', (rawBuf) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(rawBuf.toString());
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'ping') {
        sendJson(ws, { type: 'pong', serverTime: Date.now() });
        return;
      }

      if (type === 'room:create') {
        const nick = stripUnsafeChars(String(msg.nickname || ''));
        if (!nick || nick.length > 20 || hasProfanity(nick) || hasUrl(nick)) {
          sendJson(ws, { type: 'error', message: 'Invalid nickname (max 20 chars, no links or profanity).' });
          return;
        }
        const roomName = stripUnsafeChars(String(msg.roomName || 'Study Session')).slice(0, 40) || 'Study Session';
        const emoji = stripUnsafeChars(String(msg.avatarEmoji || '📚')).slice(0, 8) || '📚';
        const color = /^#[0-9a-fA-F]{6}$/.test(String(msg.avatarColor || '')) ? String(msg.avatarColor) : '#f59e0b';
        const capacity = Math.min(30, Math.max(2, Number(msg.capacity) || 10));
        const goalMinutes = Math.min(2400, Math.max(30, Number(msg.goalMinutes) || 360));
        const password = String(msg.password || '').trim();

        let code = generateRoomCode();
        while (rooms.has(code)) code = generateRoomCode();

        const hostId = crypto.randomUUID();
        const now = Date.now();
        const pomoMins = Math.min(120, Math.max(1, Number(msg.pomodoroMinutes) || 25));
        const shortMins = Math.min(60, Math.max(1, Number(msg.shortBreakMinutes) || 5));
        const longMins = Math.min(90, Math.max(1, Number(msg.longBreakMinutes) || 15));
        const interval = Math.min(10, Math.max(2, Number(msg.longBreakInterval) || 4));

        const room: ServerRoom = {
          code,
          name: roomName,
          goalMinutes,
          totalFocusedMinutes: 0,
          capacity,
          locked: false,
          passwordHash: password ? hashPassword(password) : null,
          requireApproval: Boolean(msg.requireApproval),
          anyoneCanControl: Boolean(msg.anyoneCanControl),
          chatDuringFocus: Boolean(msg.chatDuringFocus),
          hostId,
          timer: {
            mode: 'pomodoro',
            pomodoroMinutes: pomoMins,
            shortBreakMinutes: shortMins,
            longBreakMinutes: longMins,
            longBreakInterval: interval,
            sessionCount: 1,
            isRunning: false,
            endTime: null,
            remainingMsOnPause: pomoMins * 60 * 1000,
            updatedAt: now,
          },
          members: new Map(),
          pendingRequests: new Map(),
          messages: [],
          lastActivityAt: now,
          goalCelebrated: false,
        };

        room.members.set(hostId, {
          id: hostId,
          nickname: nick,
          avatarEmoji: emoji,
          avatarColor: color,
          status: 'Focusing',
          currentTask: stripUnsafeChars(String(msg.currentTask || '')).slice(0, 80),
          focusedMinutes: 0,
          pomodorosCompleted: 0,
          isHost: true,
          joinedAt: now,
          lastMessageAt: 0,
          lastCheerAt: 0,
          recentTexts: [],
          ws,
        });

        rooms.set(code, room);
        currentRoomCode = code;
        currentMemberId = hostId;
        sendJson(ws, {
          type: 'room:joined',
          memberId: hostId,
          serverTime: now,
          room: serializeRoom(room),
        });
        return;
      }

      if (type === 'room:join') {
        const code = String(msg.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, { type: 'error', message: 'Room not found or expired. Please check the 6-character code.' });
          return;
        }
        if (room.locked) {
          sendJson(ws, { type: 'error', message: 'This study room is currently locked by the host.' });
          return;
        }

        // Reconnect support if memberId matches an existing disconnected member
        const existingId = String(msg.memberId || '');
        if (existingId && room.members.has(existingId)) {
          const m = room.members.get(existingId)!;
          m.ws = ws;
          m.status = 'Focusing';
          currentRoomCode = code;
          currentMemberId = existingId;
          room.lastActivityAt = Date.now();
          sendJson(ws, {
            type: 'room:joined',
            memberId: existingId,
            serverTime: Date.now(),
            room: serializeRoom(room),
          });
          broadcastRoom(room);
          return;
        }

        if (room.members.size >= room.capacity) {
          sendJson(ws, { type: 'error', message: `Room is full (${room.capacity}/${room.capacity} members).` });
          return;
        }

        if (room.passwordHash) {
          const supplied = String(msg.password || '').trim();
          if (!supplied || hashPassword(supplied) !== room.passwordHash) {
            sendJson(ws, { type: 'error', code: 'PASSWORD_REQUIRED', message: 'Incorrect or missing room password.' });
            return;
          }
        }

        const nick = stripUnsafeChars(String(msg.nickname || ''));
        if (!nick || nick.length > 20 || hasProfanity(nick) || hasUrl(nick)) {
          sendJson(ws, { type: 'error', message: 'Invalid nickname (max 20 chars, no links or profanity).' });
          return;
        }

        const emoji = stripUnsafeChars(String(msg.avatarEmoji || '🎧')).slice(0, 8) || '🎧';
        const color = /^#[0-9a-fA-F]{6}$/.test(String(msg.avatarColor || '')) ? String(msg.avatarColor) : '#38bdf8';
        const memberId = crypto.randomUUID();
        const now = Date.now();

        if (room.requireApproval) {
          room.pendingRequests.set(memberId, {
            id: memberId,
            nickname: nick,
            avatarEmoji: emoji,
            avatarColor: color,
            requestedAt: now,
            ws,
          });
          currentRoomCode = code;
          currentMemberId = memberId;
          sendJson(ws, { type: 'room:waiting_approval', code, memberId });
          broadcastRoom(room, { kind: 'join_request', nickname: nick });
          return;
        }

        const finalNick = makeUniqueNickname(room, nick);
        room.members.set(memberId, {
          id: memberId,
          nickname: finalNick,
          avatarEmoji: emoji,
          avatarColor: color,
          status: room.timer.mode === 'pomodoro' ? 'Focusing' : 'On break',
          currentTask: stripUnsafeChars(String(msg.currentTask || '')).slice(0, 80),
          focusedMinutes: 0,
          pomodorosCompleted: 0,
          isHost: false,
          joinedAt: now,
          lastMessageAt: 0,
          lastCheerAt: 0,
          recentTexts: [],
          ws,
        });

        currentRoomCode = code;
        currentMemberId = memberId;
        room.lastActivityAt = now;
        sendJson(ws, {
          type: 'room:joined',
          memberId,
          serverTime: now,
          room: serializeRoom(room),
        });
        broadcastRoom(room, { kind: 'member_joined', nickname: finalNick });
        return;
      }

      if (type === 'room:leave') {
        leaveCurrentRoom(true);
        sendJson(ws, { type: 'room:left' });
        return;
      }

      // All subsequent actions require active room membership
      if (!currentRoomCode || !currentMemberId) return;
      const room = rooms.get(currentRoomCode);
      if (!room) return;
      const member = room.members.get(currentMemberId);
      if (!member) return;

      const isHost = room.hostId === member.id;
      const canControlTimer = isHost || room.anyoneCanControl;
      const now = Date.now();
      room.lastActivityAt = now;

      if (type === 'member:update') {
        const status = msg.status as ServerMember['status'];
        if (['Focusing', 'On break', 'Away', 'DND'].includes(status)) {
          member.status = status;
        }
        if (typeof msg.currentTask === 'string') {
          member.currentTask = stripUnsafeChars(msg.currentTask).slice(0, 80);
        }
        broadcastRoom(room);
        return;
      }

      if (type === 'timer:control') {
        if (!canControlTimer) {
          sendJson(ws, { type: 'error', message: 'Only the host can control the room timer.' });
          return;
        }
        const action = String(msg.action || '');
        if (action === 'start') {
          if (room.timer.isRunning) return; // Idempotent guard against simultaneous start clicks
          room.timer.isRunning = true;
          room.timer.endTime = now + Math.max(1000, room.timer.remainingMsOnPause);
          room.timer.updatedAt = now;
        } else if (action === 'pause') {
          if (!room.timer.isRunning) return;
          const rem = room.timer.endTime ? Math.max(0, room.timer.endTime - now) : room.timer.remainingMsOnPause;
          room.timer.isRunning = false;
          room.timer.endTime = null;
          room.timer.remainingMsOnPause = rem;
          room.timer.updatedAt = now;
        } else if (action === 'reset') {
          room.timer.isRunning = false;
          room.timer.endTime = null;
          room.timer.remainingMsOnPause = getModeDurationMs(room.timer, room.timer.mode);
          room.timer.updatedAt = now;
        } else if (action === 'skip') {
          const wasFocus = room.timer.mode === 'pomodoro';
          if (wasFocus) {
            const isLong = room.timer.sessionCount >= room.timer.longBreakInterval;
            room.timer.mode = isLong ? 'longBreak' : 'shortBreak';
            if (isLong) room.timer.sessionCount = 1;
            else room.timer.sessionCount += 1;
          } else {
            room.timer.mode = 'pomodoro';
          }
          room.timer.isRunning = false;
          room.timer.endTime = null;
          room.timer.remainingMsOnPause = getModeDurationMs(room.timer, room.timer.mode);
          room.timer.updatedAt = now;
        } else if (action === 'setMode') {
          const mode = msg.mode as ServerRoom['timer']['mode'];
          if (['pomodoro', 'shortBreak', 'longBreak'].includes(mode)) {
            room.timer.mode = mode;
            room.timer.isRunning = false;
            room.timer.endTime = null;
            room.timer.remainingMsOnPause = getModeDurationMs(room.timer, mode);
            room.timer.updatedAt = now;
          }
        } else if (action === 'setDurations') {
          const p = Math.min(120, Math.max(1, Number(msg.pomodoroMinutes) || room.timer.pomodoroMinutes));
          const s = Math.min(60, Math.max(1, Number(msg.shortBreakMinutes) || room.timer.shortBreakMinutes));
          const l = Math.min(90, Math.max(1, Number(msg.longBreakMinutes) || room.timer.longBreakMinutes));
          const iv = Math.min(10, Math.max(2, Number(msg.longBreakInterval) || room.timer.longBreakInterval));
          room.timer.pomodoroMinutes = p;
          room.timer.shortBreakMinutes = s;
          room.timer.longBreakMinutes = l;
          room.timer.longBreakInterval = iv;
          if (!room.timer.isRunning) {
            room.timer.remainingMsOnPause = getModeDurationMs(room.timer, room.timer.mode);
          }
          room.timer.updatedAt = now;
        }
        broadcastRoom(room);
        return;
      }

      if (type === 'chat:send') {
        const isFocusBlocked = room.timer.mode === 'pomodoro' && room.timer.isRunning && !room.chatDuringFocus;
        if (isFocusBlocked) {
          sendJson(ws, { type: 'error', message: 'Chat is paused during focus sessions so everyone stays deep in study.' });
          return;
        }
        if (now - member.lastMessageAt < CHAT_COOLDOWN_MS) {
          const waitSec = Math.ceil((CHAT_COOLDOWN_MS - (now - member.lastMessageAt)) / 1000);
          sendJson(ws, { type: 'error', message: `Slow mode: wait ${waitSec}s before sending another message.` });
          return;
        }
        const text = stripUnsafeChars(String(msg.text || ''));
        if (!text || text.length > 140) {
          sendJson(ws, { type: 'error', message: 'Message must be between 1 and 140 characters.' });
          return;
        }
        if (hasUrl(text)) {
          sendJson(ws, { type: 'error', message: 'Links are blocked in study chat.' });
          return;
        }
        if (hasProfanity(text)) {
          sendJson(ws, { type: 'error', message: 'Message blocked by study room safety filter.' });
          return;
        }
        const repeatCount = member.recentTexts.slice(-3).filter((t) => t.toLowerCase() === text.toLowerCase()).length;
        if (repeatCount >= 2) {
          sendJson(ws, { type: 'error', message: 'Please avoid repeating the same message.' });
          return;
        }

        member.lastMessageAt = now;
        member.recentTexts.push(text);
        if (member.recentTexts.length > 6) member.recentTexts.shift();

        room.messages.push({
          id: crypto.randomUUID(),
          senderId: member.id,
          senderName: member.nickname,
          senderEmoji: member.avatarEmoji,
          text,
          isPreset: Boolean(msg.isPreset),
          createdAt: now,
        });
        if (room.messages.length > MAX_CHAT_HISTORY) {
          room.messages = room.messages.slice(-MAX_CHAT_HISTORY);
        }
        broadcastRoom(room, { kind: 'chat_new', senderId: member.id });
        return;
      }

      if (type === 'room:cheer') {
        if (now - member.lastCheerAt < CHEER_COOLDOWN_MS) return;
        member.lastCheerAt = now;
        broadcastRoom(room, {
          kind: 'cheer',
          senderName: member.nickname,
          emoji: stripUnsafeChars(String(msg.emoji || '✨')).slice(0, 6) || '✨',
        });
        return;
      }

      if (type === 'chat:report') {
        const messageId = String(msg.messageId || '');
        const reportedMsg = room.messages.find((m) => m.id === messageId);
        const host = room.members.get(room.hostId);
        if (reportedMsg && host) {
          sendJson(host.ws, {
            type: 'room:report_alert',
            reporter: member.nickname,
            senderName: reportedMsg.senderName,
            text: reportedMsg.text,
            messageId: reportedMsg.id,
          });
        }
        return;
      }

      // Host-only controls
      if (type === 'host:action') {
        if (!isHost) {
          sendJson(ws, { type: 'error', message: 'Host privileges required.' });
          return;
        }
        const action = String(msg.action || '');
        if (action === 'kick') {
          const targetId = String(msg.targetId || '');
          const target = room.members.get(targetId);
          if (target && target.id !== member.id) {
            sendJson(target.ws, { type: 'room:kicked', reason: 'You were removed from the room by the host.' });
            room.members.delete(targetId);
            broadcastRoom(room, { kind: 'member_left', nickname: target.nickname });
          }
        } else if (action === 'deleteMessage') {
          const messageId = String(msg.messageId || '');
          room.messages = room.messages.filter((m) => m.id !== messageId);
          broadcastRoom(room);
        } else if (action === 'approveJoin') {
          const targetId = String(msg.targetId || '');
          const reqItem = room.pendingRequests.get(targetId);
          if (reqItem) {
            room.pendingRequests.delete(targetId);
            if (room.members.size >= room.capacity) {
              sendJson(reqItem.ws, { type: 'error', message: 'Room reached capacity.' });
            } else {
              const finalNick = makeUniqueNickname(room, reqItem.nickname);
              room.members.set(targetId, {
                id: targetId,
                nickname: finalNick,
                avatarEmoji: reqItem.avatarEmoji,
                avatarColor: reqItem.avatarColor,
                status: room.timer.mode === 'pomodoro' ? 'Focusing' : 'On break',
                currentTask: '',
                focusedMinutes: 0,
                pomodorosCompleted: 0,
                isHost: false,
                joinedAt: now,
                lastMessageAt: 0,
                lastCheerAt: 0,
                recentTexts: [],
                ws: reqItem.ws,
              });
              sendJson(reqItem.ws, {
                type: 'room:joined',
                memberId: targetId,
                serverTime: now,
                room: serializeRoom(room),
              });
              broadcastRoom(room, { kind: 'member_joined', nickname: finalNick });
            }
          }
        } else if (action === 'rejectJoin') {
          const targetId = String(msg.targetId || '');
          const reqItem = room.pendingRequests.get(targetId);
          if (reqItem) {
            room.pendingRequests.delete(targetId);
            sendJson(reqItem.ws, { type: 'error', message: 'Your join request was declined by the host.' });
            broadcastRoom(room);
          }
        } else if (action === 'updateSettings') {
          if (typeof msg.locked === 'boolean') room.locked = msg.locked;
          if (typeof msg.anyoneCanControl === 'boolean') room.anyoneCanControl = msg.anyoneCanControl;
          if (typeof msg.chatDuringFocus === 'boolean') room.chatDuringFocus = msg.chatDuringFocus;
          if (typeof msg.requireApproval === 'boolean') room.requireApproval = msg.requireApproval;
          if (typeof msg.roomName === 'string') {
            room.name = stripUnsafeChars(msg.roomName).slice(0, 40) || room.name;
          }
          if (typeof msg.goalMinutes === 'number') {
            room.goalMinutes = Math.min(2400, Math.max(30, msg.goalMinutes));
          }
          if (typeof msg.newPassword === 'string') {
            const p = msg.newPassword.trim();
            room.passwordHash = p ? hashPassword(p) : null;
          }
          broadcastRoom(room);
        } else if (action === 'transferHost') {
          const targetId = String(msg.targetId || '');
          const target = room.members.get(targetId);
          if (target && target.id !== member.id) {
            member.isHost = false;
            target.isHost = true;
            room.hostId = target.id;
            broadcastRoom(room, { kind: 'host_transferred', newHostName: target.nickname });
          }
        } else if (action === 'endRoom') {
          for (const m of room.members.values()) {
            sendJson(m.ws, { type: 'room:ended', reason: 'The host ended this study room.' });
          }
          for (const p of room.pendingRequests.values()) {
            sendJson(p.ws, { type: 'room:ended', reason: 'The host ended this study room.' });
          }
          rooms.delete(room.code);
        }
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(false);
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`FocusNest server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
