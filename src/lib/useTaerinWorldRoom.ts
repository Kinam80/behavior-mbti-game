/**
 * 💌 태린이 지도 — 초대 방에 함께 있는 동안의 연결을 맡는 훅.
 *
 * - 방에 들어가면 0.8초마다 내 자리·걷기·아바타를 올리고(`state`), 같은 응답으로
 *   방 안 모든 사람의 지금 모습을 받아 화면(3D)에 넘깁니다.
 * - 말·감정표현은 보내는 즉시 한 번 더 올려서 친구 화면에 빨리 뜨게 합니다.
 * - 창을 닫거나 방을 나가면 서버에서 자리를 비웁니다(15초 안에 다른 친구가 들어올 수 있음).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { AvatarParts } from "./taerinAvatar";
import { startPollLoop } from "./taerinPerf";
import {
  WORLD_SYNC_MS,
  WorldRoomError,
  clearWorldSeat,
  createWorldRoom,
  joinWorldRoom,
  leaveWorldRoom,
  readWorldSeat,
  saveWorldSeat,
  syncWorldRoom,
  worldClientId,
  type WorldPose,
  type WorldRoomState,
} from "./taerinWorldRooms";

export type WorldRoomStatus = "off" | "joining" | "joined" | "error";

export interface WorldRoomOptions {
  /** 지금 주소에 붙은 방 코드(없으면 null) */
  code: string | null;
  /** 아바타가 있고 3D 화면이 준비됐는지 */
  ready: boolean;
  nickname: string;
  avatar: AvatarParts;
  getPose: () => WorldPose | null;
  /**
   * 🌐 v3.9.9 — 공용 채널 자리(부모가 채널 서버에서 받아 온 값).
   * 있으면 저장소(sessionStorage) 대신 이 자리로 바로 동기화합니다.
   */
  seat?: { memberId: string; token: string } | null;
  /** 자리가 서버에서 사라졌을 때(403/404) — 부모가 다시 배정받습니다 */
  onLost?: () => void;
  /** 🌐 지금 맵 — 채널이면 이 값으로 "어디 있는지"만 알립니다(기본 "world") */
  place?: string;
  /** 🌐 화면을 떠날 때 자리를 남길지(채널은 남기고, 초대 방은 나감) */
  keepOnUnmount?: boolean;
  /** 🐞 v3.17.3 — 채널을 옮기는 동안 잠시 동기화를 멈춥니다(옛 자리로 403 경합 방지) */
  paused?: boolean;
  /** 방 안 사람들이 바뀔 때마다 — 3D 가 친구 인형을 맞춥니다 */
  onSnapshot?: (state: WorldRoomState, youId: string) => void;
  /** "○○ 님이 들어왔어요" 같은 가벼운 안내 */
  onNotice?: (text: string) => void;
}

export interface WorldRoomController {
  status: WorldRoomStatus;
  state: WorldRoomState | null;
  youId: string | null;
  error: string | null;
  /** 방을 새로 만들고 코드를 돌려줍니다(실패하면 null) */
  create: () => Promise<string | null>;
  /** 방을 나갑니다(서버 자리도 비움) */
  leave: () => void;
  /** 지금 코드로 다시 들어가기(연결이 끊겼을 때) */
  retry: () => void;
  /** 한마디 — 다음 동기화에 말풍선으로 실려 갑니다 */
  say: (text: string) => void;
  /** 감정표현 — 친구 화면에도 같은 동작이 재생됩니다 */
  emote: (id: string) => void;
  /** 지금 보내고 있는 동기화 요청이 끝날 때까지 잠깐 기다립니다(채널 이동 전 경합 방지) */
  awaitIdle: () => Promise<void>;
}

const DEFAULT_POSE: WorldPose = { x: 0, z: 20.4, yaw: Math.PI, walking: false };

export function useTaerinWorldRoom(options: WorldRoomOptions): WorldRoomController {
  const { code, ready, nickname } = options;
  /* 🐞 v3.14.1 — 부모가 `{ memberId, token }` 객체를 매 렌더마다 새로 만들어도
   * 방 입장 effect 가 다시 돌지 않게 **문자열 값**으로만 의존합니다.
   * (예전엔 객체 identity 가 바뀔 때마다 cleanup→재입장이 반복되어 `/state` 를
   *  초당 7번(6초에 42번) 보내고 429 로 끊기며 인원이 1/10명으로 흔들렸습니다.) */
  const seatMemberId = options.seat?.memberId ?? "";
  const seatToken = options.seat?.token ?? "";
  const hasSeatOverride = Boolean(seatMemberId && seatToken);
  const place = options.place ?? "world";
  const keepOnUnmount = Boolean(options.keepOnUnmount);
  const paused = Boolean(options.paused);
  const [status, setStatus] = useState<WorldRoomStatus>("off");
  const [state, setState] = useState<WorldRoomState | null>(null);
  const [youId, setYouId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const avatar = useRef(options.avatar);
  avatar.current = options.avatar;
  const pose = useRef(options.getPose);
  pose.current = options.getPose;
  const snapshot = useRef(options.onSnapshot);
  snapshot.current = options.onSnapshot;
  const notice = useRef(options.onNotice);
  notice.current = options.onNotice;

  const seat = useRef<{ code: string; memberId: string; token: string } | null>(null);
  const pendingChat = useRef<{ text: string } | null>(null);
  const pendingEmote = useRef<{ id: string } | null>(null);
  const inFlight = useRef(false);
  const misses = useRef(0);
  const known = useRef<Map<string, string>>(new Map());
  const tickRef = useRef<() => void>(() => undefined);

  const apply = useCallback((next: WorldRoomState, mine: string) => {
    setState(next);
    setYouId(mine);
    snapshot.current?.(next, mine);
    const names = new Map(next.members.map((member) => [member.id, member.nickname]));
    if (known.current.size > 0) {
      for (const [id, name] of names) {
        if (!known.current.has(id) && id !== mine) notice.current?.(`💌 ${name} 님이 들어왔어요`);
      }
      for (const [id, name] of known.current) {
        if (!names.has(id) && id !== mine) notice.current?.(`👋 ${name} 님이 나갔어요`);
      }
    }
    known.current = names;
  }, []);

  /* ---------------- 방 들어가기 ---------------- */
  useEffect(() => {
    if (!code || !ready || !nickname) {
      return;
    }
    let cancelled = false;
    setStatus("joining");
    setError(null);

    const stored = readWorldSeat(code);
    const enter = async () => {
      // 🌐 v3.9.9 — 공용 채널이면 부모가 받아 온 자리로 바로 동기화합니다(저장소 안 씀).
      if (hasSeatOverride) {
        const nextSeat = { code, memberId: seatMemberId, token: seatToken };
        try {
          const next = await syncWorldRoom(nextSeat, {
            ...(pose.current() ?? DEFAULT_POSE),
            avatar: avatar.current,
            place,
          });
          if (cancelled) return;
          seat.current = nextSeat;
          known.current = new Map();
          apply(next, nextSeat.memberId);
          misses.current = 0;
          setStatus("joined");
        } catch (caught) {
          if (cancelled) return;
          setStatus("error");
          setError(caught instanceof WorldRoomError ? caught.message : "채널 자리를 찾지 못했어요.");
          options.onLost?.();
        }
        return;
      }
      try {
        if (stored) {
          const nextSeat = { code, memberId: stored.memberId, token: stored.token };
          const next = await syncWorldRoom(nextSeat, {
            ...(pose.current() ?? DEFAULT_POSE),
            avatar: avatar.current,
          });
          if (cancelled) return;
          seat.current = nextSeat;
          apply(next, nextSeat.memberId);
        } else {
          const joined = await joinWorldRoom({
            code,
            nickname,
            avatar: avatar.current,
            clientId: worldClientId(),
          });
          if (cancelled) return;
          const nextSeat = { code: joined.code, memberId: joined.memberId, token: joined.token };
          seat.current = nextSeat;
          saveWorldSeat(nextSeat.code, nextSeat);
          known.current = new Map();
          apply(joined.state, nextSeat.memberId);
        }
        misses.current = 0;
        setStatus("joined");
      } catch (caught) {
        if (cancelled) return;
        // 저장해 둔 자리가 이미 정리됐으면(서버가 새로 시작 등) 새 자리로 다시 들어갑니다.
        if (stored) {
          clearWorldSeat(code);
          try {
            const joined = await joinWorldRoom({
              code,
              nickname,
              avatar: avatar.current,
              clientId: worldClientId(),
            });
            if (cancelled) return;
            const nextSeat = { code: joined.code, memberId: joined.memberId, token: joined.token };
            seat.current = nextSeat;
            saveWorldSeat(nextSeat.code, nextSeat);
            apply(joined.state, nextSeat.memberId);
            setStatus("joined");
            return;
          } catch (retry) {
            if (cancelled) return;
            setStatus("error");
            setError(retry instanceof WorldRoomError ? retry.message : "방에 들어가지 못했어요.");
            return;
          }
        }
        setStatus("error");
        setError(caught instanceof WorldRoomError ? caught.message : "방에 들어가지 못했어요.");
      }
    };
    void enter();

    return () => {
      cancelled = true;
      const current = seat.current;
      seat.current = null;
      known.current = new Map();
      // 🌐 채널은 화면을 떠나도 자리를 남깁니다 — 건물·사냥터에 다녀와도 같은 채널.
      if (keepOnUnmount) return;
      if (current) {
        clearWorldSeat(current.code);
        void leaveWorldRoom(current).catch(() => undefined);
      }
    };
  }, [apply, attempt, code, hasSeatOverride, keepOnUnmount, nickname, place, ready, seatMemberId, seatToken]);

  /* ---------------- 0.8초마다 자리 올리기 ----------------
   * 💓 v3.9.0 — 창이 가려지면 쉬고(`document.hidden`), 429 면 간격을 늘리며 안내합니다.
   * 걷기·회전은 클라이언트에서 즉시(60fps) 움직이고, 이 요청은 남에게 보여 주기만 합니다. */
  useEffect(() => {
    if (status !== "joined" || !code || paused) return;

    const tick = async () => {
      const mine = seat.current;
      if (!mine || inFlight.current) return;
      inFlight.current = true;
      const chat = pendingChat.current;
      const emote = pendingEmote.current;
      pendingChat.current = null;
      pendingEmote.current = null;
      try {
        const next = await syncWorldRoom(mine, {
          ...(pose.current() ?? DEFAULT_POSE),
          avatar: avatar.current,
          place,
          chat: chat ? { text: chat.text } : null,
          emote: emote ? { id: emote.id } : null,
        });
        misses.current = 0;
        /* 🐞 v3.17.3 — 보내는 사이 채널을 옮겼으면(자리가 바뀌었으면) 옛 응답은 버립니다. */
        if (seat.current !== mine) return;
        apply(next, mine.memberId);
      } catch (caught) {
        // 못 보낸 말·동작은 다음 차례에 다시 실어 보냅니다.
        if (chat && !pendingChat.current) pendingChat.current = chat;
        if (emote && !pendingEmote.current) pendingEmote.current = emote;
        /* 🐞 v3.17.3 — 채널을 옮긴 직후 **옛 자리**로 보내던 요청이 404 를 받아도
         * 새 자리를 잃지 않습니다(예전엔 onLost 가 새 좌석까지 지워 2채널로 다시 들어왔습니다). */
        if (seat.current !== mine) throw caught;
        // 429(요청 과다)는 "끊김"이 아닙니다 — 폴링 루프가 간격을 늘리고, 여기서는 세지 않습니다.
        const limited = caught instanceof WorldRoomError && caught.status === 429;
        if (!limited) misses.current += 1;
        if (caught instanceof WorldRoomError && (caught.status === 403 || caught.status === 404)) {
          setStatus("error");
          setError("방에서 잠시 끊겼어요. 나갔다가 다시 들어와 주세요.");
          // 🌐 채널이면 부모가 새 자리를 받아 오게 합니다(같은 번호·빈자리).
          options.onLost?.();
        } else if (!limited && misses.current >= 3) {
          setStatus("error");
          setError(caught instanceof WorldRoomError ? caught.message : "친구들과 연결이 끊겼어요.");
        }
        throw caught;
      } finally {
        inFlight.current = false;
      }
    };

    const loop = startPollLoop({
      baseMs: WORLD_SYNC_MS,
      tick,
      onRateLimit: (detail) => notice.current?.(`⏳ ${detail}`),
    });
    tickRef.current = () => loop.kick();
    return () => {
      loop.stop();
      tickRef.current = () => undefined;
    };
  }, [apply, code, place, status, paused]);

  const awaitIdle = useCallback(async () => {
    /* 최대 1초 — 보내던 요청 하나가 끝나기를 기다립니다 */
    for (let i = 0; i < 25 && inFlight.current; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
  }, []);

  const create = useCallback(async (): Promise<string | null> => {
    const current = seat.current;
    if (current) {
      seat.current = null;
      clearWorldSeat(current.code);
      void leaveWorldRoom(current).catch(() => undefined);
    }
    setStatus("joining");
    setError(null);
    try {
      const made = await createWorldRoom({
        nickname,
        avatar: avatar.current,
        clientId: worldClientId(),
      });
      const nextSeat = { code: made.code, memberId: made.memberId, token: made.token };
      seat.current = nextSeat;
      saveWorldSeat(nextSeat.code, nextSeat);
      known.current = new Map();
      apply(made.state, nextSeat.memberId);
      setStatus("joined");
      return made.code;
    } catch (caught) {
      setStatus("error");
      setError(caught instanceof WorldRoomError ? caught.message : "방을 만들지 못했어요.");
      return null;
    }
  }, [apply, nickname]);

  const retry = useCallback(() => {
    setError(null);
    setAttempt((count) => count + 1);
  }, []);

  const leave = useCallback(() => {
    const current = seat.current;
    seat.current = null;
    known.current = new Map();
    setStatus("off");
    setState(null);
    setYouId(null);
    setError(null);
    if (current) {
      clearWorldSeat(current.code);
      void leaveWorldRoom(current).catch(() => undefined);
    }
  }, []);

  const say = useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    pendingChat.current = { text: trimmed };
    tickRef.current();
  }, []);

  const emote = useCallback((id: string) => {
    if (!id) return;
    pendingEmote.current = { id };
    tickRef.current();
  }, []);

  return { status, state, youId, error, create, leave, retry, say, emote, awaitIdle };
}
