import { useCallback, useEffect, useRef, useState } from 'react';
import { MemberStatus, StudyRoomState } from '../types';

export interface CheerEvent {
  id: string;
  senderName: string;
  emoji: string;
}

export interface RoomAlert {
  id: string;
  text: string;
}

export function useStudyRoom(isOnline: boolean, isDndActive: boolean) {
  const [room, setRoom] = useState<StudyRoomState | null>(null);
  const [memberId, setMemberId] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [waitingApproval, setWaitingApproval] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cheers, setCheers] = useState<CheerEvent[]>([]);
  const [alerts, setAlerts] = useState<RoomAlert[]>([]);
  const [unreadDndCount, setUnreadDndCount] = useState(0);
  const [goalCelebration, setGoalCelebration] = useState(false);
  const [mutedChatUserIds, setMutedChatUserIds] = useState<string[]>([]);
  const [chatMutedLocally, setChatMutedLocally] = useState(false);

  // Synced display remaining ms for room timer
  const [roomRemainingMs, setRoomRemainingMs] = useState<number>(25 * 60 * 1000);

  const wsRef = useRef<WebSocket | null>(null);
  const serverOffsetRef = useRef<number>(0);
  const reconnectParamsRef = useRef<{ code: string; memberId: string } | null>(null);
  const prevMsgCountRef = useRef<number>(0);
  const lastRoomCodeRef = useRef<string | null>(null);

  const pushAlert = useCallback((text: string) => {
    const id = `${Date.now()}-${Math.random()}`;
    setAlerts((prev) => [...prev.slice(-3), { id, text }]);
    setTimeout(() => {
      setAlerts((prev) => prev.filter((a) => a.id !== id));
    }, 4500);
  }, []);

  const connectSocket = useCallback((): Promise<WebSocket> => {
    return new Promise((resolve, reject) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        resolve(wsRef.current);
        return;
      }
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
        setReconnecting(false);
        resolve(ws);
      };

      ws.onerror = () => {
        reject(new Error('Could not connect to study room server.'));
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (reconnectParamsRef.current) {
          setReconnecting(true);
        }
      };

      ws.onmessage = (evt) => {
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(evt.data);
        } catch {
          return;
        }
        const type = String(data.type || '');
        if (typeof data.serverTime === 'number') {
          serverOffsetRef.current = data.serverTime - Date.now();
        }

        if (type === 'error') {
          setErrorMsg(String(data.message || 'Room error occurred.'));
          return;
        }

        if (type === 'room:waiting_approval') {
          setWaitingApproval(true);
          setMemberId(String(data.memberId || ''));
          return;
        }

        if (type === 'room:joined') {
          const nextRoom = data.room as StudyRoomState;
          const nextMemberId = String(data.memberId || '');
          setWaitingApproval(false);
          setErrorMsg(null);
          setRoom(nextRoom);
          setMemberId(nextMemberId);
          prevMsgCountRef.current = nextRoom.messages.length;
          lastRoomCodeRef.current = nextRoom.code;
          reconnectParamsRef.current = { code: nextRoom.code, memberId: nextMemberId };
          return;
        }

        if (type === 'room:state') {
          const nextRoom = data.room as StudyRoomState;
          setRoom(nextRoom);
          if (nextRoom.messages.length > prevMsgCountRef.current && isDndActive) {
            setUnreadDndCount((c) => c + (nextRoom.messages.length - prevMsgCountRef.current));
          }
          prevMsgCountRef.current = nextRoom.messages.length;

          const ev = data.event as Record<string, unknown> | null;
          if (ev) {
            if (ev.kind === 'cheer') {
              const cid = `${Date.now()}-${Math.random()}`;
              setCheers((prev) => [
                ...prev.slice(-6),
                { id: cid, senderName: String(ev.senderName || 'Someone'), emoji: String(ev.emoji || '✨') },
              ]);
              setTimeout(() => {
                setCheers((prev) => prev.filter((c) => c.id !== cid));
              }, 2600);
            } else if (ev.kind === 'session_completed' && ev.goalHit) {
              setGoalCelebration(true);
              setTimeout(() => setGoalCelebration(false), 6000);
            } else if (ev.kind === 'host_transferred') {
              pushAlert(`Host passed to ${String(ev.newHostName)}`);
            } else if (ev.kind === 'join_request') {
              pushAlert(`${String(ev.nickname)} wants to join the room`);
            }
          }
          return;
        }

        if (type === 'room:report_alert') {
          pushAlert(
            `Report from ${String(data.reporter)}: "${String(data.text)}" by ${String(data.senderName)}`
          );
          return;
        }

        if (type === 'room:left' || type === 'room:ended' || type === 'room:kicked') {
          if (data.reason) setErrorMsg(String(data.reason));
          setRoom(null);
          setMemberId(null);
          setWaitingApproval(false);
          reconnectParamsRef.current = null;
          lastRoomCodeRef.current = null;
        }
      };
    });
  }, [isDndActive, pushAlert]);

  // Clear unread badge when DND turns off
  useEffect(() => {
    if (!isDndActive) setUnreadDndCount(0);
  }, [isDndActive]);

  // Reconnection loop when internet returns or socket drops while in a room
  useEffect(() => {
    if (!reconnecting || !isOnline || !reconnectParamsRef.current) return;
    const timer = window.setInterval(async () => {
      const params = reconnectParamsRef.current;
      if (!params) return;
      try {
        const ws = await connectSocket();
        ws.send(
          JSON.stringify({
            type: 'room:join',
            code: params.code,
            memberId: params.memberId,
          })
        );
      } catch {}
    }, 3000);
    return () => clearInterval(timer);
  }, [reconnecting, isOnline, connectSocket]);

  // Smooth local countdown tick derived from authoritative server endTime + serverOffset
  // Even if offline temporarily, keeps ticking cleanly from the cached endTime!
  useEffect(() => {
    if (!room) return;
    const updateClock = () => {
      const t = room.timer;
      if (!t.isRunning || !t.endTime) {
        setRoomRemainingMs(t.remainingMsOnPause);
      } else {
        const serverNow = Date.now() + serverOffsetRef.current;
        setRoomRemainingMs(Math.max(0, t.endTime - serverNow));
      }
    };
    updateClock();
    const id = window.setInterval(updateClock, 250);
    return () => clearInterval(id);
  }, [room]);

  // Cleanup socket on unmount
  useEffect(() => {
    return () => {
      wsRef.current?.close();
    };
  }, []);

  const sendPayload = useCallback(
    async (payload: Record<string, unknown>) => {
      setErrorMsg(null);
      try {
        const ws = await connectSocket();
        ws.send(JSON.stringify(payload));
      } catch {
        setErrorMsg('Group rooms need an internet connection.');
      }
    },
    [connectSocket]
  );

  const createRoom = useCallback(
    (opts: {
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
    }) => {
      sendPayload({ type: 'room:create', ...opts });
    },
    [sendPayload]
  );

  const joinRoom = useCallback(
    (opts: {
      code: string;
      nickname: string;
      avatarEmoji: string;
      avatarColor: string;
      password?: string;
      currentTask?: string;
    }) => {
      sendPayload({ type: 'room:join', ...opts });
    },
    [sendPayload]
  );

  const leaveRoom = useCallback(() => {
    reconnectParamsRef.current = null;
    lastRoomCodeRef.current = null;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'room:leave' }));
    }
    setRoom(null);
    setMemberId(null);
    setWaitingApproval(false);
    setReconnecting(false);
  }, []);

  const controlTimer = useCallback(
    (action: 'start' | 'pause' | 'reset' | 'skip' | 'setMode' | 'setDurations', extra?: Record<string, unknown>) => {
      sendPayload({ type: 'timer:control', action, ...extra });
    },
    [sendPayload]
  );

  const updateMemberState = useCallback(
    (status: MemberStatus, currentTask: string) => {
      if (!room) return;
      sendPayload({ type: 'member:update', status, currentTask });
    },
    [room, sendPayload]
  );

  const sendChat = useCallback(
    (text: string, isPreset = false) => {
      sendPayload({ type: 'chat:send', text, isPreset });
    },
    [sendPayload]
  );

  const sendCheer = useCallback(
    (emoji = '✨') => {
      sendPayload({ type: 'room:cheer', emoji });
    },
    [sendPayload]
  );

  const reportMessage = useCallback(
    (messageId: string) => {
      sendPayload({ type: 'chat:report', messageId });
      pushAlert('Message reported to the room host.');
    },
    [sendPayload, pushAlert]
  );

  const hostAction = useCallback(
    (action: string, extra?: Record<string, unknown>) => {
      sendPayload({ type: 'host:action', action, ...extra });
    },
    [sendPayload]
  );

  const toggleMuteMemberLocally = useCallback((id: string) => {
    setMutedChatUserIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }, []);

  return {
    room,
    memberId,
    isHost: Boolean(room && memberId && room.hostId === memberId),
    wsConnected,
    reconnecting,
    waitingApproval,
    errorMsg,
    clearError: () => setErrorMsg(null),
    cheers,
    alerts,
    unreadDndCount,
    goalCelebration,
    roomRemainingMs,
    mutedChatUserIds,
    chatMutedLocally,
    setChatMutedLocally,
    toggleMuteMemberLocally,
    createRoom,
    joinRoom,
    leaveRoom,
    controlTimer,
    updateMemberState,
    sendChat,
    sendCheer,
    reportMessage,
    hostAction,
  };
}
