/**
 * 🏠 태린이 마을 — 친구 집 '함께 있는 사람' 바 (v3.6.0).
 *
 * 친구 집(`#/taerin-home?who=닉네임&room=코드`)에 들어가면 그 집 공간(초대 방)에 함께 앉아
 * **아바타·채팅이 서로 보입니다.**
 * - 2.5초마다 그 집에 있는 사람(주인·손님)을 받아 얼굴과 이름을 보여 줍니다.
 * - 말은 파티 채팅으로 오갑니다(그 집 사람에게만).
 * - 화면 위 `← 나가기`(TaerinExit)는 페이지가 맡고, 이 바를 닫으면 자리를 비웁니다.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { AvatarParts } from "../lib/taerinAvatar";
import {
  clearWorldSeat,
  fetchWorldRoom,
  joinWorldRoom,
  leaveWorldRoom,
  readWorldSeat,
  saveWorldSeat,
  worldClientId,
  type WorldMember,
} from "../lib/taerinWorldRooms";
import { pollWorldChat, sendWorldChat, mergeMessages, type WorldChatMessage } from "../lib/taerinWorldChat";
import type { Identity } from "../lib/taerinEconomy";

export interface TaerinHomeVisitBarProps {
  code: string;
  host: string;
  nickname: string;
  avatar: AvatarParts;
  identity: Identity | null;
  onToast?: (message: string) => void;
  onLeave?: () => void;
}

export function TaerinHomeVisitBar({ code, host, nickname, avatar, identity, onToast, onLeave }: TaerinHomeVisitBarProps) {
  const [members, setMembers] = useState<WorldMember[]>([]);
  const [messages, setMessages] = useState<WorldChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState<"joining" | "joined" | "error" | "off">("joining");
  const seat = useRef<{ code: string; memberId: string; token: string } | null>(null);
  const cursor = useRef(0);
  const chatBox = useRef<HTMLDivElement | null>(null);

  const enter = useCallback(async () => {
    if (!code || !nickname) return;
    setStatus("joining");
    try {
      const stored = readWorldSeat(code);
      if (stored) {
        seat.current = { code, ...stored };
      } else {
        const joined = await joinWorldRoom({ code, nickname, avatar, clientId: worldClientId() });
        seat.current = { code: joined.code, memberId: joined.memberId, token: joined.token };
        saveWorldSeat(joined.code, seat.current);
      }
      setStatus("joined");
    } catch {
      setStatus("error");
    }
  }, [avatar, code, nickname]);

  useEffect(() => {
    void enter();
    return () => {
      const current = seat.current;
      seat.current = null;
      if (current) {
        clearWorldSeat(current.code);
        void leaveWorldRoom(current).catch(() => undefined);
      }
    };
  }, [enter]);

  /* 사람·말 받기 */
  useEffect(() => {
    if (status !== "joined" || !seat.current) return;
    let stopped = false;
    const base = seat.current;
    const tick = async () => {
      try {
        const room = await fetchWorldRoom(base.code);
        if (stopped) return;
        setMembers(room.members);
      } catch {
        /* 한 번 못 받아도 다음에 이어서 */
      }
      if (!identity) return;
      try {
        const poll = await pollWorldChat(
          { since: cursor.current, seat: { room: base.code, memberId: base.memberId, token: base.token } },
          identity,
        );
        if (stopped) return;
        // 이 바는 **그 집 사람끼리의 말(파티)** 만 보여 줍니다 — 전체·귓속말은 마을 채팅창 몫.
        const partyRows = poll.messages.filter((row) => row.channel === "party");
        if (partyRows.length) {
          setMessages((current) => mergeMessages(current, partyRows, 30));
        }
        if (poll.messages.length) {
          cursor.current = poll.messages.reduce((max, row) => Math.max(max, row.at), cursor.current);
        }
      } catch {
        /* 조용히 */
      }
    };
    void tick();
    const timer = window.setInterval(() => void tick(), 2500);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [identity, status]);

  const say = async () => {
    const text = draft.trim();
    if (!text || !identity || !seat.current) return;
    setDraft("");
    try {
      const message = await sendWorldChat(
        { channel: "party", text, seat: { room: seat.current.code, memberId: seat.current.memberId, token: seat.current.token } },
        identity,
      );
      setMessages((current) => mergeMessages(current, [{ ...message, mine: true }], 30));
      cursor.current = Math.max(cursor.current, message.at);
    } catch (error) {
      onToast?.(error instanceof Error ? `⚠️ ${error.message}` : "⚠️ 말을 보내지 못했어요");
    }
  };

  return (
    <section className="taerin-home-visit" aria-label={`${host} 님의 집에 함께 있는 사람들`}>
      <header className="taerin-home-visit-head">
        <b>🏠 {host} 님의 집</b>
        <span>
          {status === "joined"
            ? `함께 ${members.length}명`
            : status === "joining"
              ? "들어가는 중…"
              : status === "error"
                ? "집 문이 잠깐 닫혔어요"
                : "혼자 구경 중"}
        </span>
      </header>
      {members.length ? (
        <ul className="taerin-home-visit-faces" aria-label="함께 있는 사람">
          {members.map((member) => (
            <li key={member.id} className={member.nickname === nickname ? "is-me" : ""}>
              <span className="taerin-home-visit-face" aria-hidden="true">
                {member.nickname.slice(0, 1)}
              </span>
              <b>{member.nickname}</b>
              {member.nickname === host ? <em>주인</em> : member.nickname === nickname ? <em>나</em> : null}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="taerin-home-visit-chat" ref={chatBox}>
        {messages.slice(-4).map((row) => (
          <p key={row.id} className={row.from === nickname ? "is-mine" : ""}>
            <b>{row.from === nickname ? "나" : row.from}</b> {row.text}
          </p>
        ))}
        {!messages.length ? <p className="is-empty">집에 온 친구들과 한마디 나눠 보세요.</p> : null}
      </div>
      <form
        className="taerin-home-visit-form"
        onSubmit={(event) => {
          event.preventDefault();
          void say();
        }}
      >
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={60}
          placeholder="함께 있는 사람에게 한마디…"
          aria-label="집에서 한마디"
        />
        <button type="submit" disabled={!draft.trim() || status !== "joined"}>
          ↑
        </button>
        <button type="button" className="is-away" onClick={onLeave}>
          나가기
        </button>
      </form>
    </section>
  );
}
