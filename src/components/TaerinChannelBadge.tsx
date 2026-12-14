/**
 * 🌐 태린이 마을 — 상단 채널 표시 + 채널 고르기 (v3.9.9).
 *
 * - `1채널 (3/10명)` 처럼 지금 내 채널과 인원을 보여 줍니다.
 * - 누르면 열려 있는 채널 목록이 뜨고, 원하는 번호를 누르면 **바로 그 채널로 이동**합니다
 *   ("우리 3번 방에서 만나자"). 가득 찬 채널은 눌리지 않고 `10/10명` 으로 보입니다.
 * - `TaerinChannelBar` 는 건물·사냥터처럼 3D 마을 밖 화면에서 스스로 자리를 지키는(heartbeat)
 *   채널 표시입니다. 마을에서는 3D 방 동기화가 자리를 맡으므로 `TaerinChannelBadge` 만 씁니다.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CHANNEL_BEAT_MS,
  CHANNEL_MAX_MEMBERS,
  ChannelError,
  channelLabel,
  channelRowCount,
  channelRowLabel,
  enterChannel,
  fetchChannels,
  heartbeatChannel,
  leaveChannel,
  moveChannel,
  readChannelPick,
  readChannelSeat,
  saveChannelSeat,
  type ChannelRow,
  type ChannelSeat,
} from "../lib/taerinChannels";
import { worldClientId } from "../lib/taerinWorldRooms";

export interface TaerinChannelBadgeProps {
  channel: number;
  memberCount: number;
  max?: number;
  /** 열 때 목록을 받아 오는 함수(없으면 목록 없이 표시만) */
  loadChannels?: () => Promise<ChannelRow[]>;
  /** 목록에서 채널을 골랐을 때 */
  onPick?: (channel: number) => void | Promise<void>;
  busy?: boolean;
  className?: string;
}

export function TaerinChannelBadge({
  channel,
  memberCount,
  max = CHANNEL_MAX_MEMBERS,
  loadChannels,
  onPick,
  busy = false,
  className = "",
}: TaerinChannelBadgeProps) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<ChannelRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const refresh = useCallback(async () => {
    if (!loadChannels) return;
    try {
      setRows(await loadChannels());
      setError(null);
    } catch (caught) {
      setError(caught instanceof ChannelError ? caught.message : "채널 목록을 받지 못했어요");
    }
  }, [loadChannels]);

  useEffect(() => {
    if (!open) return;
    void refresh();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, refresh]);

  const pick = async (number: number) => {
    if (!onPick || busy || working) return;
    if (number === channel) {
      setOpen(false);
      return;
    }
    setWorking(true);
    setError(null);
    try {
      await onPick(number);
      setOpen(false);
    } catch (caught) {
      setError(caught instanceof ChannelError ? caught.message : "채널을 옮기지 못했어요");
      void refresh();
    } finally {
      setWorking(false);
    }
  };

  const rowsForList = rows.length ? rows : [];
  return (
    <div className={`taerin-channel${className ? ` ${className}` : ""}`} ref={wrapRef}>
      <button
        type="button"
        className={`taerin-channel-pill${open ? " is-open" : ""}`}
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`${channelLabel(channel, memberCount, max)} — 눌러서 채널 바꾸기`}
        title="채널 — 눌러서 다른 채널로 이동"
        data-channel={channel}
        data-channel-count={memberCount}
      >
        <span aria-hidden="true">🌐</span>
        <b>{channel ? `${channel}채널` : "채널"}</b>
        <em>{`(${memberCount}/${max}명)`}</em>
      </button>

      {open ? (
        <div
          className="taerin-channel-backdrop"
          role="presentation"
          onClick={(event) => {
            event.stopPropagation();
            setOpen(false);
          }}
        >
          <div
            className="taerin-channel-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="채널 고르기"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="taerin-channel-head">
              <b>🌐 채널 고르기</b>
              <button type="button" onClick={() => setOpen(false)} aria-label="채널 창 닫기">
                ✕
              </button>
            </header>
            <p className="taerin-channel-lede">
              같은 번호 채널에 있는 사람과 광장에서 만나요. 우리끼리 정한 번호로 옮겨 보세요.
            </p>
            {error ? (
              <p className="taerin-channel-error" role="status">
                {error}
              </p>
            ) : null}
            <ul className="taerin-channel-list">
              {rowsForList.map((row) => {
                const mine = row.number === channel;
                const blocked = row.full && !mine;
                return (
                  <li key={row.number}>
                    <button
                      type="button"
                      className={`taerin-channel-row${mine ? " is-mine" : ""}${blocked ? " is-full" : ""}`}
                      onClick={() => void pick(row.number)}
                      disabled={blocked || working || !onPick}
                      aria-current={mine}
                      aria-label={`${channelRowLabel(row)} ${channelRowCount(row)}${mine ? " — 지금 내 채널" : blocked ? " — 가득 참" : ""}`}
                    >
                      <span className="taerin-channel-row-name">{channelRowLabel(row)}</span>
                      <span className="taerin-channel-row-count">{channelRowCount(row)}</span>
                      <span className="taerin-channel-row-tag">
                        {mine ? "지금 여기" : blocked ? "가득 참" : "이동 →"}
                      </span>
                    </button>
                  </li>
                );
              })}
              {rowsForList.length === 0 ? (
                <li className="taerin-channel-empty">채널 목록을 받아 오는 중…</li>
              ) : null}
            </ul>
            <p className="taerin-channel-note">
              한 채널은 <b>{max}명</b>까지예요. 다 차면 다음 번호 채널이 새로 열립니다.
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ *\
 * 건물·사냥터용 — 스스로 자리를 지키는 채널 표시
\* ------------------------------------------------------------------ */

export interface TaerinChannelBarProps {
  /** 지금 화면의 자리 이름("shop"·"school"·"field"·"lake" …) */
  place: string;
  nickname: string;
  avatar?: Record<string, string> | null;
  /** 맨 위 오른쪽에 붙일지(기본) — 화면별로 위치를 옮길 때 */
  className?: string;
  /** 채널이 바뀌었을 때 화면이 알아야 하면 */
  onChannel?: (channel: number, code: string) => void;
}

/**
 * 마을 밖(건물·사냥터)에서 채널 번호를 유지합니다.
 * - 12초마다 heartbeat — 번호가 풀리지 않고, 같은 채널 친구들에게 "지금 어디"만 알립니다.
 * - 자리가 오래돼 사라졌으면(60초) 스스로 다시 배정받습니다(기억해 둔 번호 우선).
 */
export function TaerinChannelBar({ place, nickname, avatar, className = "", onChannel }: TaerinChannelBarProps) {
  const [seat, setSeat] = useState<ChannelSeat | null>(() => readChannelSeat());
  const [channel, setChannel] = useState(() => readChannelSeat()?.channel ?? readChannelPick());
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const seatRef = useRef<ChannelSeat | null>(seat);
  seatRef.current = seat;
  const avatarRef = useRef(avatar ?? null);
  avatarRef.current = avatar ?? null;

  const apply = useCallback(
    (next: { channel: number; member_count: number; code: string; members?: { place?: string }[] }) => {
      setChannel(next.channel);
      setCount(next.member_count);
      onChannel?.(next.channel, next.code);
    },
    [onChannel],
  );

  /* ---------------- 자리 잡기 / 지키기 ---------------- */
  useEffect(() => {
    let stopped = false;
    const beat = async () => {
      const current = seatRef.current;
      try {
        if (!current) throw new ChannelError("새 자리", 404);
        const next = await heartbeatChannel(current, place, {
          nickname,
          clientId: worldClientId(),
          avatar: avatarRef.current,
        });
        if (stopped) return;
        setSeat((previous) => {
          const fresh = { ...current, channel: next.channel, code: next.code };
          return fresh.channel === previous?.channel && fresh.code === previous?.code ? previous : fresh;
        });
        apply(next);
      } catch (caught) {
        if (stopped) return;
        if (caught instanceof ChannelError && caught.status === 0) return; // 잠깐 끊김 — 다음 차례에
        // 자리가 사라졌거나 처음 접속 — 다시 배정받습니다(기억해 둔 번호 우선).
        try {
          const next = await enterChannel({
            nickname,
            avatar: avatarRef.current,
            clientId: worldClientId(),
            channel: readChannelPick(),
            place,
          });
          if (stopped) return;
          setSeat({
            channel: next.channel,
            code: next.code,
            memberId: next.member_id,
            token: next.token,
            at: Date.now(),
          });
          apply(next);
        } catch {
          /* 서버가 쉬는 중이면 다음 heartbeat 에서 다시 시도합니다. */
        }
      }
    };
    void beat();
    const timer = setInterval(() => void beat(), CHANNEL_BEAT_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [apply, nickname, place]);

  /* ---------------- 다른 채널로 이동 ---------------- */
  const move = useCallback(
    async (number: number) => {
      const current = seatRef.current;
      setBusy(true);
      try {
        if (!current) {
          const next = await enterChannel({
            nickname,
            avatar: avatarRef.current,
            clientId: worldClientId(),
            channel: number,
            place,
          });
          setSeat({
            channel: next.channel,
            code: next.code,
            memberId: next.member_id,
            token: next.token,
            at: Date.now(),
          });
          apply(next);
          return;
        }
        const next = await moveChannel(current, number);
        const fresh = saveChannelSeat({
          channel: next.channel,
          code: next.code,
          memberId: next.member_id,
          token: next.token,
        });
        setSeat(fresh);
        apply(next);
      } finally {
        setBusy(false);
      }
    },
    [apply, nickname, place],
  );

  if (!nickname) return null;

  return (
    <div className={`taerin-channel-bar${className ? ` ${className}` : ""}`}>
      <TaerinChannelBadge
        channel={channel}
        memberCount={count}
        loadChannels={fetchChannels}
        onPick={move}
        busy={busy}
      />
    </div>
  );
}

/** 내 집처럼 개인 공간에 들어갈 때 — 채널 자리를 비웁니다(번호는 기억). */
export function releaseChannelSeat(): void {
  const seat = readChannelSeat();
  if (!seat) return;
  void leaveChannel(seat);
}
