import React, { useEffect, useState } from 'react';
import {
  Users,
  Copy,
  Check,
  LogOut,
  Lock,
  Unlock,
  Send,
  Sparkles,
  Shield,
  Crown,
  UserX,
  VolumeX,
  Volume2,
  Flag,
  Trash2,
  WifiOff,
  Trophy,
  Eye,
  EyeOff,
} from 'lucide-react';
import { AppSettings, MemberStatus, StudyRoomState } from '../types';
import { CheerEvent, RoomAlert } from '../hooks/useStudyRoom';
import { sanitizeNickname, validateChatMessage } from '../utils/moderation';
import { isRoomTermsAccepted, setRoomTermsAccepted } from '../utils/storage';
import { formatLocalNumber, tr } from '../utils/i18n';

const AVATAR_EMOJIS = ['📚', '🎧', '☕', '🦉', '🌿', '🚀', '✨', '🧠', '🎨', '🌙'];
const AVATAR_COLORS = ['#f59e0b', '#38bdf8', '#10b981', '#fb7185', '#a78bfa', '#f97316'];

interface StudyRoomPanelProps {
  settings: AppSettings;
  isOnline: boolean;
  isDndActive: boolean;
  initialRoomCode: string;
  currentTaskTitle: string;
  room: StudyRoomState | null;
  memberId: string | null;
  isHost: boolean;
  reconnecting: boolean;
  waitingApproval: boolean;
  errorMsg: string | null;
  cheers: CheerEvent[];
  alerts: RoomAlert[];
  goalCelebration: boolean;
  mutedChatUserIds: string[];
  chatMutedLocally: boolean;
  onClearError: () => void;
  onToggleChatMutedLocally: (v: boolean) => void;
  onToggleMuteMember: (id: string) => void;
  onCreateRoom: (opts: {
    nickname: string;
    avatarEmoji: string;
    avatarColor: string;
    roomName: string;
    goalMinutes: number;
    capacity: number;
    password?: string;
    requireApproval: boolean;
    anyoneCanControl: boolean;
    chatDuringFocus: boolean;
    pomodoroMinutes: number;
    shortBreakMinutes: number;
    longBreakMinutes: number;
    longBreakInterval: number;
    currentTask?: string;
  }) => void;
  onJoinRoom: (opts: {
    code: string;
    nickname: string;
    avatarEmoji: string;
    avatarColor: string;
    password?: string;
    currentTask?: string;
  }) => void;
  onLeaveRoom: () => void;
  onUpdateMemberState: (status: MemberStatus, currentTask: string) => void;
  onSendChat: (text: string, isPreset?: boolean) => void;
  onSendCheer: (emoji?: string) => void;
  onReportMessage: (id: string) => void;
  onHostAction: (action: string, extra?: Record<string, unknown>) => void;
}

export const StudyRoomPanel: React.FC<StudyRoomPanelProps> = ({
  settings,
  isOnline,
  isDndActive,
  initialRoomCode,
  currentTaskTitle,
  room,
  memberId,
  isHost,
  reconnecting,
  waitingApproval,
  errorMsg,
  cheers,
  alerts,
  goalCelebration,
  mutedChatUserIds,
  chatMutedLocally,
  onClearError,
  onToggleChatMutedLocally,
  onToggleMuteMember,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onUpdateMemberState,
  onSendChat,
  onSendCheer,
  onReportMessage,
  onHostAction,
}) => {
  const lang = settings.language;
  const presetMessages = [
    tr(lang, 'presetFocus'),
    tr(lang, 'presetBreak'),
    tr(lang, 'presetGoodJob'),
    tr(lang, 'presetFiveMin'),
    tr(lang, 'presetBrb'),
  ];

  const [termsAccepted, setTermsAccepted] = useState(() => isRoomTermsAccepted());
  const [pendingAction, setPendingAction] = useState<'create' | 'join' | null>(null);
  const [modeTab, setModeTab] = useState<'join' | 'create'>(initialRoomCode ? 'join' : 'create');

  const [nickname, setNickname] = useState('');
  const [avatarEmoji, setAvatarEmoji] = useState('📚');
  const [avatarColor, setAvatarColor] = useState('#f59e0b');
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [joinPassword, setJoinPassword] = useState('');

  const [roomName, setRoomName] = useState('Late Night Focus');
  const [goalHours, setGoalHours] = useState(6);
  const [capacity, setCapacity] = useState(10);
  const [createPassword, setCreatePassword] = useState('');
  const [requireApproval, setRequireApproval] = useState(false);
  const [anyoneCanControl, setAnyoneCanControl] = useState(false);
  const [chatDuringFocus, setChatDuringFocus] = useState(false);

  const [copiedLink, setCopiedLink] = useState(false);
  const [showHostTools, setShowHostTools] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showAmbientScene, setShowAmbientScene] = useState(true);
  const [myStatus, setMyStatus] = useState<MemberStatus>('Focusing');
  const [sharedTask, setSharedTask] = useState(currentTaskTitle);
  const [chatInput, setChatInput] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const [hostNewName, setHostNewName] = useState('');
  const [hostNewGoalHours, setHostNewGoalHours] = useState(6);
  const [hostNewPassword, setHostNewPassword] = useState('');

  useEffect(() => {
    if (initialRoomCode) {
      setJoinCode(initialRoomCode);
      setModeTab('join');
    }
  }, [initialRoomCode]);

  useEffect(() => {
    if (room) {
      setHostNewName(room.name);
      setHostNewGoalHours(Math.round((room.goalMinutes / 60) * 10) / 10);
    }
  }, [room?.name, room?.goalMinutes]);

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const id = window.setInterval(() => {
      setCooldownLeft((c) => Math.max(0, c - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [cooldownLeft]);

  const executeJoinOrCreate = (kind: 'create' | 'join') => {
    const nickCheck = sanitizeNickname(nickname);
    if (!nickCheck.valid) {
      setLocalError(tr(lang, 'errNickname'));
      return;
    }
    setLocalError(null);
    onClearError();

    if (kind === 'create') {
      onCreateRoom({
        nickname: nickCheck.value,
        avatarEmoji,
        avatarColor,
        roomName: roomName.trim() || 'Study Session',
        goalMinutes: Math.max(30, Math.round(goalHours * 60)),
        capacity: Math.min(30, Math.max(2, capacity)),
        password: createPassword.trim() || undefined,
        requireApproval,
        anyoneCanControl,
        chatDuringFocus,
        pomodoroMinutes: settings.pomodoroMinutes,
        shortBreakMinutes: settings.shortBreakMinutes,
        longBreakMinutes: settings.longBreakMinutes,
        longBreakInterval: settings.longBreakInterval,
        currentTask: currentTaskTitle,
      });
    } else {
      const cleanedCode = joinCode.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (cleanedCode.length !== 6) {
        setLocalError(tr(lang, 'errInvalidCode'));
        return;
      }
      onJoinRoom({
        code: cleanedCode,
        nickname: nickCheck.value,
        avatarEmoji,
        avatarColor,
        password: joinPassword.trim() || undefined,
        currentTask: currentTaskTitle,
      });
    }
  };

  const handleActionClick = (kind: 'create' | 'join') => {
    if (!termsAccepted) {
      setPendingAction(kind);
      return;
    }
    executeJoinOrCreate(kind);
  };

  const handleAcceptTerms = () => {
    setRoomTermsAccepted();
    setTermsAccepted(true);
    const act = pendingAction;
    setPendingAction(null);
    if (act) executeJoinOrCreate(act);
  };

  const handleSendText = (text: string, isPreset = false) => {
    if (!room) return;
    const recentSelf = room.messages.filter((m) => m.senderId === memberId).map((m) => m.text);
    const check = validateChatMessage(text, recentSelf);
    if (!check.valid) {
      setLocalError(
        check.error?.includes('Links')
          ? tr(lang, 'errChatLinks')
          : check.error?.includes('safety')
            ? tr(lang, 'errChatProfanity')
            : check.error || 'Invalid message'
      );
      return;
    }
    if (cooldownLeft > 0) {
      setLocalError(`Slow mode: ${cooldownLeft}s`);
      return;
    }
    setLocalError(null);
    onSendChat(check.value, isPreset);
    if (!isPreset) setChatInput('');
    setCooldownLeft(5);
  };

  const copyShareUrl = () => {
    if (!room) return;
    const url = `${window.location.origin}/?room=${room.code}`;
    navigator.clipboard?.writeText(url).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    });
  };

  if (pendingAction && !termsAccepted) {
    return (
      <div className="w-full max-w-xl mx-auto rounded-2xl backdrop-blur-xl bg-white/90 dark:bg-slate-900/85 border border-slate-900/10 dark:border-white/15 p-6 shadow-xl text-slate-900 dark:text-slate-100 space-y-4">
        <div className="flex items-center gap-2 text-amber-500 font-bold">
          <Shield className="w-5 h-5" />
          <h3>Study Room Community Rules & Privacy</h3>
        </div>
        <div className="text-xs sm:text-sm space-y-2.5 text-slate-700 dark:text-slate-300">
          <p>
            <strong>Community Rules:</strong> Be respectful, keep chat brief and study-focused, and never share links, spam, or inappropriate language.
          </p>
          <p className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 font-medium">
            Do not share personal information such as phone numbers, addresses, or passwords.
          </p>
          <p>
            <strong>Privacy Notice:</strong> No phone number, email, or IP address is collected or stored. Rooms and messages are permanently deleted after 24 hours of inactivity or when ended.
          </p>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setPendingAction(null)}
            className="px-4 py-2 rounded-xl text-xs font-medium hover:bg-slate-900/5 dark:hover:bg-white/10"
          >
            {tr(lang, 'cancel')}
          </button>
          <button
            type="button"
            onClick={handleAcceptTerms}
            className="px-4 py-2 rounded-xl text-xs font-semibold"
            style={{ backgroundColor: 'var(--fn-accent)', color: 'var(--fn-accent-fg)' }}
          >
            {tr(lang, 'confirm')}
          </button>
        </div>
      </div>
    );
  }

  if (waitingApproval) {
    return (
      <div className="w-full max-w-md mx-auto rounded-2xl backdrop-blur-xl bg-white/85 dark:bg-slate-900/75 border border-slate-900/10 dark:border-white/15 p-6 shadow-lg text-center space-y-4 text-slate-900 dark:text-slate-100">
        <h3 className="text-base font-bold">Waiting for Host Approval</h3>
        <p className="text-xs text-slate-600 dark:text-slate-300">
          Room <span className="font-mono font-bold">{joinCode.toUpperCase()}</span>
        </p>
        <button
          type="button"
          onClick={onLeaveRoom}
          className="px-4 py-2 rounded-xl text-xs font-medium border border-slate-900/15 dark:border-white/20"
        >
          {tr(lang, 'cancel')}
        </button>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="w-full max-w-2xl mx-auto rounded-2xl backdrop-blur-xl bg-white/85 dark:bg-slate-900/75 border border-slate-900/10 dark:border-white/15 p-6 shadow-lg text-slate-900 dark:text-slate-100 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Users className="w-5 h-5" style={{ color: 'var(--fn-accent)' }} />
              <span>{tr(lang, 'roomsTitle')}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{tr(lang, 'roomNeedsInternet')}</p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-900/5 dark:bg-white/10">
            <button
              type="button"
              onClick={() => setModeTab('create')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                modeTab === 'create' ? 'bg-white dark:bg-slate-800 shadow-sm' : ''
              }`}
            >
              {tr(lang, 'createRoom')}
            </button>
            <button
              type="button"
              onClick={() => setModeTab('join')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                modeTab === 'join' ? 'bg-white dark:bg-slate-800 shadow-sm' : ''
              }`}
            >
              {tr(lang, 'joinRoom')}
            </button>
          </div>
        </div>

        {!isOnline && (
          <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center gap-2 text-xs">
            <WifiOff className="w-4 h-4 text-amber-500 shrink-0" />
            <span>{tr(lang, 'roomNeedsInternet')}</span>
          </div>
        )}

        {(errorMsg || localError) && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-600 dark:text-rose-300">
            {localError || errorMsg}
          </div>
        )}

        <div className="space-y-3 p-4 rounded-xl bg-slate-900/5 dark:bg-white/5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Nickname (max 20 chars)</label>
              <input
                type="text"
                maxLength={20}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="e.g. StudyOwl"
                className="w-full px-3 py-2 text-sm rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-900/10 dark:border-white/15"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Avatar Emoji & Color</label>
              <div className="flex flex-wrap items-center gap-1.5">
                {AVATAR_EMOJIS.slice(0, 6).map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setAvatarEmoji(em)}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center text-base border ${
                      avatarEmoji === em ? 'border-amber-500 bg-amber-500/15' : 'border-transparent'
                    }`}
                  >
                    {em}
                  </button>
                ))}
                {AVATAR_COLORS.slice(0, 4).map((col) => (
                  <button
                    key={col}
                    type="button"
                    aria-label={`Color ${col}`}
                    onClick={() => setAvatarColor(col)}
                    className={`w-5 h-5 rounded-full border-2 ${
                      avatarColor === col ? 'border-white scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: col }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {modeTab === 'create' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Room Name</label>
                <input
                  type="text"
                  maxLength={40}
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl bg-slate-900/5 dark:bg-white/10 border border-slate-900/10 dark:border-white/15"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Group Goal (hours)</label>
                <input
                  type="number"
                  min={0.5}
                  max={40}
                  step={0.5}
                  value={goalHours}
                  onChange={(e) => setGoalHours(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm rounded-xl bg-slate-900/5 dark:bg-white/10 border border-slate-900/10 dark:border-white/15 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Capacity (2–30)</label>
                <input
                  type="number"
                  min={2}
                  max={30}
                  value={capacity}
                  onChange={(e) => setCapacity(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm rounded-xl bg-slate-900/5 dark:bg-white/10 border border-slate-900/10 dark:border-white/15 tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Optional Room Password</label>
                <input
                  type="password"
                  value={createPassword}
                  onChange={(e) => setCreatePassword(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900/5 dark:bg-white/10 border border-slate-900/10 dark:border-white/15"
                />
              </div>
              <div className="flex flex-col justify-center gap-2 pt-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={anyoneCanControl}
                    onChange={(e) => setAnyoneCanControl(e.target.checked)}
                  />
                  <span>Anyone can control timer</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requireApproval}
                    onChange={(e) => setRequireApproval(e.target.checked)}
                  />
                  <span>Host approves join requests</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={chatDuringFocus}
                    onChange={(e) => setChatDuringFocus(e.target.checked)}
                  />
                  <span>Allow chat during focus sessions</span>
                </label>
              </div>
            </div>

            <button
              type="button"
              disabled={!isOnline}
              onClick={() => handleActionClick('create')}
              className="w-full min-h-[44px] py-2.5 rounded-xl text-sm font-semibold disabled:opacity-40"
              style={{ backgroundColor: 'var(--fn-accent)', color: 'var(--fn-accent-fg)' }}
            >
              {tr(lang, 'createRoom')}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">6-Character Room Code</label>
                <input
                  type="text"
                  maxLength={6}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="K7M2QX"
                  className="w-full px-3 py-2 text-sm font-mono uppercase tracking-widest rounded-xl bg-slate-900/5 dark:bg-white/10 border border-slate-900/10 dark:border-white/15"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Room Password</label>
                <input
                  type="password"
                  value={joinPassword}
                  onChange={(e) => setJoinPassword(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 text-sm rounded-xl bg-slate-900/5 dark:bg-white/10 border border-slate-900/10 dark:border-white/15"
                />
              </div>
            </div>
            <button
              type="button"
              disabled={!isOnline}
              onClick={() => handleActionClick('join')}
              className="w-full min-h-[44px] py-2.5 rounded-xl text-sm font-semibold disabled:opacity-40"
              style={{ backgroundColor: 'var(--fn-accent)', color: 'var(--fn-accent-fg)' }}
            >
              {tr(lang, 'joinRoom')}
            </button>
          </div>
        )}
      </div>
    );
  }

  const goalPct = Math.min(100, Math.round((room.totalFocusedMinutes / Math.max(1, room.goalMinutes)) * 100));
  const isChatLockedForFocus = room.timer.mode === 'pomodoro' && room.timer.isRunning && !room.chatDuringFocus;
  const visibleMessages = room.messages.filter((m) => !mutedChatUserIds.includes(m.senderId));
  const sortedLeaderboard = [...room.members].sort((a, b) => b.focusedMinutes - a.focusedMinutes);

  return (
    <div className="w-full max-w-4xl mx-auto space-y-4 text-slate-900 dark:text-slate-100 relative">
      {reconnecting && (
        <div className="p-3 rounded-xl bg-amber-500 text-slate-950 text-xs font-semibold flex items-center justify-center gap-2 shadow-lg">
          <WifiOff className="w-4 h-4" />
          <span>{tr(lang, 'reconnecting')}</span>
        </div>
      )}

      {goalCelebration && (
        <div className="p-4 rounded-2xl bg-emerald-500 text-white text-sm font-bold text-center shadow-lg">
          🎉 {formatLocalNumber(lang, Math.round((room.totalFocusedMinutes / 60) * 10) / 10)} hrs focused!
        </div>
      )}

      {alerts.map((al) => (
        <div key={al.id} className="p-3 rounded-xl bg-sky-500/20 border border-sky-500/40 text-xs font-medium">
          {al.text}
        </div>
      ))}

      {(errorMsg || localError) && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-600 dark:text-rose-300">
          {localError || errorMsg}
        </div>
      )}

      {cheers.length > 0 && (
        <div className="pointer-events-none fixed bottom-24 end-8 z-40 flex flex-col items-end gap-2">
          {cheers.map((c) => (
            <div key={c.id} className="animate-cheer px-3 py-1.5 rounded-full bg-slate-900/90 text-white text-xs font-medium shadow-lg">
              {c.emoji} {c.senderName}
            </div>
          ))}
        </div>
      )}

      <div className="rounded-2xl backdrop-blur-xl bg-white/85 dark:bg-slate-900/75 border border-slate-900/10 dark:border-white/15 p-5 shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold">{room.name}</h2>
              {room.locked && <Lock className="w-4 h-4 text-amber-500" />}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2 tabular-nums">
              <span>
                Code: <strong className="font-mono text-slate-900 dark:text-white">{room.code}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {formatLocalNumber(lang, room.members.length)}/{formatLocalNumber(lang, room.capacity)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={copyShareUrl}
              className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium border border-slate-900/15 dark:border-white/20 flex items-center gap-1.5"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? '✓' : 'Share Link'}</span>
            </button>

            <button
              type="button"
              onClick={() => onSendCheer('✨')}
              className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5"
              style={{ backgroundColor: 'var(--fn-accent)', color: 'var(--fn-accent-fg)' }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{tr(lang, 'cheerBtn')}</span>
            </button>

            {isHost && (
              <button
                type="button"
                onClick={() => setShowHostTools((v) => !v)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-medium border border-amber-500/40 text-amber-600 dark:text-amber-300 flex items-center gap-1.5"
              >
                <Crown className="w-3.5 h-3.5" />
                <span>Host</span>
              </button>
            )}

            <button
              type="button"
              onClick={onLeaveRoom}
              className="min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-600 text-white hover:bg-rose-500 flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{tr(lang, 'leaveRoom')}</span>
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs font-medium tabular-nums">
            <span>
              {(room.totalFocusedMinutes / 60).toFixed(1)} / {(room.goalMinutes / 60).toFixed(1)} hrs
            </span>
            <span>{formatLocalNumber(lang, goalPct)}%</span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden">
            <div className="h-full rounded-full transition-all duration-500" style={{ width: `${goalPct}%`, backgroundColor: 'var(--fn-accent)' }} />
          </div>
        </div>

        {isHost && showHostTools && (
          <div className="p-4 rounded-xl bg-slate-900/5 dark:bg-white/5 border border-slate-900/10 dark:border-white/10 space-y-3 text-xs">
            <div className="font-bold flex items-center justify-between">
              <span>Host Controls</span>
              <button
                type="button"
                onClick={() => onHostAction('endRoom')}
                className="px-3 py-1 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-500"
              >
                End Room
              </button>
            </div>

            {room.pendingRequests.length > 0 && (
              <div className="space-y-1.5 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30">
                {room.pendingRequests.map((req) => (
                  <div key={req.id} className="flex items-center justify-between gap-2">
                    <span>
                      {req.avatarEmoji} {req.nickname}
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => onHostAction('approveJoin', { targetId: req.id })}
                        className="px-2 py-1 rounded bg-emerald-600 text-white"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => onHostAction('rejectJoin', { targetId: req.id })}
                        className="px-2 py-1 rounded bg-rose-600 text-white"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={hostNewName}
                onChange={(e) => setHostNewName(e.target.value)}
                placeholder="Room name"
                className="px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-slate-900/10 dark:border-white/15"
              />
              <input
                type="number"
                min={0.5}
                max={40}
                step={0.5}
                value={hostNewGoalHours}
                onChange={(e) => setHostNewGoalHours(Number(e.target.value))}
                className="px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-slate-900/10 dark:border-white/15"
              />
              <div className="flex gap-1">
                <input
                  type="password"
                  value={hostNewPassword}
                  onChange={(e) => setHostNewPassword(e.target.value)}
                  placeholder="Password"
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-slate-900/10 dark:border-white/15"
                />
                <button
                  type="button"
                  onClick={() =>
                    onHostAction('updateSettings', {
                      roomName: hostNewName,
                      goalMinutes: Math.round(hostNewGoalHours * 60),
                      newPassword: hostNewPassword,
                    })
                  }
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold"
                >
                  Save
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() => onHostAction('updateSettings', { locked: !room.locked })}
                className="px-3 py-1.5 rounded-lg border border-slate-900/15 dark:border-white/20 flex items-center gap-1"
              >
                {room.locked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                <span>{room.locked ? 'Unlock' : 'Lock'}</span>
              </button>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={room.anyoneCanControl}
                  onChange={(e) => onHostAction('updateSettings', { anyoneCanControl: e.target.checked })}
                />
                <span>Anyone can control</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={room.chatDuringFocus}
                  onChange={(e) => onHostAction('updateSettings', { chatDuringFocus: e.target.checked })}
                />
                <span>Chat during focus</span>
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Cozy Ambient Study Table */}
      <div className="rounded-2xl backdrop-blur-xl bg-white/85 dark:bg-slate-900/75 border border-slate-900/10 dark:border-white/15 p-4 shadow-lg">
        <div className="flex items-center justify-between text-xs font-semibold mb-2">
          <span>Study Table</span>
          <button
            type="button"
            onClick={() => setShowAmbientScene((s) => !s)}
            className="text-slate-500 hover:text-slate-900 dark:hover:text-white flex items-center gap-1"
          >
            {showAmbientScene ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
        </div>
        {showAmbientScene && (
          <div className="relative rounded-xl bg-gradient-to-b from-slate-900/80 to-indigo-950/90 p-5 overflow-hidden border border-white/10">
            <div className="flex flex-wrap items-center justify-center gap-5">
              {room.members.map((m) => (
                <div key={m.id} className="flex flex-col items-center gap-1.5 text-center w-20">
                  <div
                    className="w-11 h-11 rounded-full flex items-center justify-center text-xl shadow-md border-2 border-white/30"
                    style={{ backgroundColor: m.avatarColor }}
                  >
                    {m.avatarEmoji}
                  </div>
                  <div className="text-[11px] font-semibold text-white truncate max-w-full">{m.nickname}</div>
                  <div className="text-[10px] text-slate-300">{m.status}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Members */}
        <div className="rounded-2xl backdrop-blur-xl bg-white/85 dark:bg-slate-900/75 border border-slate-900/10 dark:border-white/15 p-5 shadow-lg space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Members</h3>
            <button
              type="button"
              onClick={() => setShowLeaderboard((v) => !v)}
              className="text-xs font-medium flex items-center gap-1 text-amber-500 hover:underline"
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>{showLeaderboard ? 'Members' : 'Leaderboard'}</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2 p-2.5 rounded-xl bg-slate-900/5 dark:bg-white/5 text-xs">
            <select
              aria-label="Your room status"
              value={myStatus}
              onChange={(e) => {
                const st = e.target.value as MemberStatus;
                setMyStatus(st);
                onUpdateMemberState(st, sharedTask);
              }}
              className="px-2 py-1.5 rounded-lg bg-white/80 dark:bg-slate-800 border border-slate-900/10 dark:border-white/15"
            >
              <option value="Focusing">Focusing</option>
              <option value="On break">On break</option>
              <option value="Away">Away</option>
              <option value="DND">DND</option>
            </select>
            <input
              type="text"
              maxLength={80}
              value={sharedTask}
              onChange={(e) => setSharedTask(e.target.value)}
              placeholder={tr(lang, 'currentTask')}
              className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-slate-800 border border-slate-900/10 dark:border-white/15"
            />
            <button
              type="button"
              onClick={() => onUpdateMemberState(myStatus, sharedTask)}
              className="px-3 py-1.5 rounded-lg font-medium bg-slate-900 text-white dark:bg-white dark:text-slate-900"
            >
              ✓
            </button>
          </div>

          <div className="divide-y divide-slate-900/10 dark:divide-white/10 max-h-72 overflow-y-auto">
            {(showLeaderboard ? sortedLeaderboard : room.members).map((m, idx) => (
              <div key={m.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  {showLeaderboard && <span className="font-mono font-bold w-4 text-slate-400">{idx + 1}</span>}
                  <span
                    className="w-8 h-8 rounded-full flex items-center justify-center text-sm shrink-0"
                    style={{ backgroundColor: m.avatarColor }}
                  >
                    {m.avatarEmoji}
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold truncate flex items-center gap-1">
                      <span>{m.nickname}</span>
                      {m.isHost && <Crown className="w-3 h-3 text-amber-500 shrink-0" />}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {m.status}
                      {m.currentTask ? ` · ${m.currentTask}` : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="tabular-nums text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    {formatLocalNumber(lang, m.focusedMinutes)}m · {formatLocalNumber(lang, m.pomodorosCompleted)}p
                  </span>
                  {m.id !== memberId && (
                    <button
                      type="button"
                      onClick={() => onToggleMuteMember(m.id)}
                      className="p-1 text-slate-400 hover:text-amber-500"
                    >
                      {mutedChatUserIds.includes(m.id) ? (
                        <VolumeX className="w-3.5 h-3.5 text-rose-500" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                  {isHost && m.id !== memberId && (
                    <button
                      type="button"
                      onClick={() => onHostAction('kick', { targetId: m.id })}
                      className="p-1 text-slate-400 hover:text-rose-500"
                    >
                      <UserX className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Limited Study Chat */}
        <div className="rounded-2xl backdrop-blur-xl bg-white/85 dark:bg-slate-900/75 border border-slate-900/10 dark:border-white/15 p-5 shadow-lg flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold">{tr(lang, 'chatTitle')}</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">140 chars · 5s slow mode</p>
            </div>
            <button
              type="button"
              onClick={() => onToggleChatMutedLocally(!chatMutedLocally)}
              className="px-2.5 py-1 rounded-lg text-xs border border-slate-900/15 dark:border-white/20"
            >
              {chatMutedLocally ? 'Unmute' : 'Mute'}
            </button>
          </div>

          {isDndActive ? (
            <div className="flex-1 flex items-center justify-center p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              {tr(lang, 'dndOn')}
            </div>
          ) : chatMutedLocally ? (
            <div className="flex-1 flex items-center justify-center p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Chat muted
            </div>
          ) : (
            <>
              <div className="h-52 overflow-y-auto space-y-2 pe-1">
                {visibleMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className="p-2.5 rounded-xl bg-slate-900/5 dark:bg-white/5 text-xs flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold me-1.5">
                        {msg.senderEmoji} {msg.senderName}:
                      </span>
                      <span className="break-words">{msg.text}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {msg.senderId !== memberId && (
                        <button
                          type="button"
                          onClick={() => onReportMessage(msg.id)}
                          className="p-1 text-slate-400 hover:text-amber-500"
                        >
                          <Flag className="w-3 h-3" />
                        </button>
                      )}
                      {isHost && (
                        <button
                          type="button"
                          onClick={() => onHostAction('deleteMessage', { messageId: msg.id })}
                          className="p-1 text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {presetMessages.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={isChatLockedForFocus || cooldownLeft > 0}
                    onClick={() => handleSendText(preset, true)}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-900/5 dark:bg-white/10 hover:bg-amber-500/20 disabled:opacity-40"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              {isChatLockedForFocus ? (
                <p className="text-xs text-center text-slate-500 dark:text-slate-400 py-1.5">
                  {tr(lang, 'chatPausedFocus')}
                </p>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendText(chatInput, false);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    maxLength={140}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder={cooldownLeft > 0 ? `${cooldownLeft}s...` : tr(lang, 'chatTitle')}
                    className="flex-1 px-3 py-2 text-xs rounded-xl bg-slate-900/5 dark:bg-white/10 border border-slate-900/10 dark:border-white/15"
                  />
                  <button
                    type="submit"
                    disabled={cooldownLeft > 0 || !chatInput.trim()}
                    className="px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1 disabled:opacity-40"
                    style={{ backgroundColor: 'var(--fn-accent)', color: 'var(--fn-accent-fg)' }}
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
