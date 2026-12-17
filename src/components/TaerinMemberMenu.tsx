/**
 * 🧑‍🤝‍🧑 v3.16.0 — **다른 사람을 눌렀을 때 뜨는 작은 메뉴** (파티 · 귓속말 · 친구).
 *
 * 2026-12-17 권기남 님 요청(#20702):
 *   "상대 캐릭터를 터치하면 그 사람한테 할 수 있는 게 떠야지 — 파티 맺기·귓속말하기·친구하기."
 *
 * 규칙
 * - 화면 **아래에서 올라오는 시트** 하나로 마을·사냥터·던전이 똑같이 씁니다(화면마다 다른 위치 계산 없음).
 * - 이미 파티원·친구면 버튼이 **상태 안내**로 바뀝니다(눌러도 아무 일도 없는 죽은 버튼을 만들지 않음).
 * - 결과·실패는 시트 안 한 줄(`note`/`error`)로 알려 줍니다 — 토스트만 띄우고 사라지지 않습니다.
 * - 귓속말은 화면이 `whisper.onSend` 를 주면 **시트 안에서 바로** 보냅니다(던전처럼 채팅창이 없는 곳).
 */

import { useEffect, useRef, useState } from "react";

export type MemberMenuBusy = "" | "party" | "friend" | "whisper";

export interface TaerinMemberMenuProps {
  /** 그 사람 닉네임(빈 문자열이면 닫힘) */
  target: string;
  /** 이미 친구인가 */
  isFriend: boolean;
  /** 파티 버튼 글자 — "파티 맺기" · "파티 초대" · "이미 파티원" */
  partyLabel: string;
  /** 파티 버튼을 눌러도 되는가(이미 파티원이면 false) */
  partyEnabled: boolean;
  /** 친구 버튼 글자 — "친구하기" · "이미 친구" */
  friendLabel: string;
  friendEnabled: boolean;
  busy?: MemberMenuBusy;
  /** 결과 안내 한 줄(초록) */
  note?: string;
  /** 실패 안내 한 줄(빨강) */
  error?: string;
  /** 있으면 시트 안에 귓속말 입력칸을 엽니다 */
  whisper?: { placeholder: string; onSend: (text: string) => void } | null;
  onClose: () => void;
  onParty: () => void;
  onFriend: () => void;
  /** 귓속말을 다른 화면(채팅창)에서 여는 경우 — 있으면 "귓속말하기"가 이걸 부릅니다 */
  onWhisper?: () => void;
}

/** 귓속말 최대 글자 — 서버(400자)·말풍선 규칙 안에서 짧게 */
export const MEMBER_WHISPER_MAX = 120;

export function TaerinMemberMenu({
  target,
  isFriend,
  partyLabel,
  partyEnabled,
  friendLabel,
  friendEnabled,
  busy = "",
  note = "",
  error = "",
  whisper = null,
  onClose,
  onParty,
  onFriend,
  onWhisper,
}: TaerinMemberMenuProps) {
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  /* 다른 사람을 누르면 입력칸을 비우고, 귓속말 칸이 있으면 바로 커서를 둡니다. */
  useEffect(() => {
    setDraft("");
    if (!whisper) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [target, whisper]);

  if (!target) return null;

  const send = () => {
    const text = draft.trim();
    if (!text || !whisper) return;
    whisper.onSend(text.slice(0, MEMBER_WHISPER_MAX));
    setDraft("");
  };

  return (
    <div
      className="taerin-member-menu"
      role="dialog"
      aria-modal="true"
      aria-label={`${target} 님에게`}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="taerin-member-sheet">
        <header className="taerin-member-head">
          <span className="taerin-member-avatar" aria-hidden="true">
            🧑‍🤝‍🧑
          </span>
          <div>
            <b>{target}</b>
            <em>{isFriend ? "친구" : "마을 사람"}</em>
          </div>
          <button type="button" className="taerin-member-close" onClick={onClose} aria-label="닫기">
            ✕
          </button>
        </header>

        <div className="taerin-member-actions">
          <button
            type="button"
            className="is-party"
            onClick={onParty}
            disabled={!partyEnabled || busy === "party"}
            aria-label={`${partyLabel} — ${target} 님`}
          >
            <span aria-hidden="true">🤝</span>
            <b>{busy === "party" ? "처리 중…" : partyLabel}</b>
            <em>같이 던전에 가요</em>
          </button>

          <button
            type="button"
            className="is-whisper"
            onClick={() => {
              if (onWhisper) {
                onWhisper();
                return;
              }
              inputRef.current?.focus();
            }}
            disabled={busy === "whisper"}
            aria-label={`귓속말하기 — ${target} 님에게만`}
          >
            <span aria-hidden="true">🤫</span>
            <b>귓속말하기</b>
            <em>이 사람에게만</em>
          </button>

          <button
            type="button"
            className="is-friend"
            onClick={onFriend}
            disabled={!friendEnabled || busy === "friend"}
            aria-label={`${friendLabel} — ${target} 님`}
          >
            <span aria-hidden="true">💛</span>
            <b>{busy === "friend" ? "처리 중…" : friendLabel}</b>
            <em>{isFriend ? "이미 친구예요" : "친구로 등록해요"}</em>
          </button>
        </div>

        {whisper ? (
          <form
            className="taerin-member-whisper"
            onSubmit={(event) => {
              event.preventDefault();
              send();
            }}
          >
            <input
              ref={inputRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value.slice(0, MEMBER_WHISPER_MAX))}
              placeholder={whisper.placeholder}
              aria-label={`${target} 님에게 귓속말`}
              maxLength={MEMBER_WHISPER_MAX}
              enterKeyHint="send"
            />
            <button type="submit" disabled={!draft.trim() || busy === "whisper"}>
              {busy === "whisper" ? "…" : "보내기"}
            </button>
          </form>
        ) : null}

        {note ? (
          <p className="taerin-member-note" role="status">
            {note}
          </p>
        ) : null}
        {error ? (
          <p className="taerin-member-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
