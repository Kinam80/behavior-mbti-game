/**
 * 🤝 v3.13.0 — **파티 창** (파티 만들기 · 코드로 참가 · 열린 파티 목록 · 초대 링크).
 *
 * 2026-12-16 권기남 님 지시
 *  - 마을·던전 입구에서 친구와 파티를 맺는다(코드 또는 목록).
 *  - **일반 유저는 2명 이상이어야 파티 던전에 들어갈 수 있고**, 혼자면 이 창이 그 이유를
 *    분명히 말해 줍니다. 관리자만 `관리자 1인 테스트 입장`이 보입니다.
 *
 * 3D·전투는 `TaerinField` 가 맡고, 이 파일은 그 위에 얹히는 창만 그립니다.
 */

import { useCallback, useEffect, useState } from "react";
import {
  canEnterDungeon,
  createParty,
  forgetPartyCode,
  joinParty,
  leaveParty,
  listOpenParties,
  normalizePartyCode,
  type OpenParty,
  type PartyState,
} from "../lib/taerinParty";
import { WORLD_SITE_URL } from "../lib/taerinWorldRooms";

export interface PartySheetProps {
  open: boolean;
  onClose: () => void;
  identity: { nickname: string; key: string } | null;
  isAdmin: boolean;
  state: PartyState | null;
  onState: (state: PartyState | null) => void;
  onToast: (text: string) => void;
  /** 파티 코드로 들어왔을 때(주소 `?party=CODE`) — 화면이 자동으로 참가를 시도합니다. */
  initialCode?: string;
}

/** 친구에게 보낼 초대 링크 — 누르면 던전 입구에서 그 파티로 바로 들어옵니다. */
export function partyInviteLink(code: string): string {
  return `${WORLD_SITE_URL}#/taerin-dungeon?party=${encodeURIComponent(code.trim().toUpperCase())}`;
}

export function TaerinPartySheet({
  open,
  onClose,
  identity,
  isAdmin,
  state,
  onState,
  onToast,
  initialCode = "",
}: PartySheetProps) {
  const [codeInput, setCodeInput] = useState(initialCode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rooms, setRooms] = useState<OpenParty[] | null>(null);
  const [listBusy, setListBusy] = useState(false);

  useEffect(() => {
    if (open && initialCode) setCodeInput(initialCode);
  }, [open, initialCode]);

  const run = useCallback(
    async (work: () => Promise<PartyState | null | void>, successText: string) => {
      if (!identity) {
        setError("먼저 내 아바타를 만들어 주세요 — 마을에서 만들 수 있어요");
        return;
      }
      setBusy(true);
      setError(null);
      try {
        const next = await work();
        if (next) onState(next as PartyState);
        onToast(successText);
      } catch (caught) {
        const message = caught instanceof Error ? caught.message : "파티 작업에 실패했어요";
        setError(message);
        onToast(message);
      } finally {
        setBusy(false);
      }
    },
    [identity, onState, onToast],
  );

  const makeParty = () => void run(() => createParty(identity!), "🤝 파티를 만들었어요 — 코드를 친구에게 보내세요");
  const joinWithCode = () =>
    void run(() => joinParty(normalizePartyCode(codeInput), identity!), "🤝 파티에 들어왔어요");
  const leave = () =>
    void run(async () => {
      if (state) await leaveParty(state.code, identity!);
      /* v3.17.3 — 나가면 기억한 코드도 지워 keeper 가 다시 불러오지 않게 */
      forgetPartyCode();
      return null;
    }, "파티에서 나왔어요");

  const loadRooms = () => {
    setListBusy(true);
    void listOpenParties()
      .then((rows) => setRooms(rows))
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "목록을 못 받았어요"))
      .finally(() => setListBusy(false));
  };

  const copy = (text: string, message: string) => {
    if (!navigator.clipboard?.writeText) {
      onToast(text);
      return;
    }
    void navigator.clipboard.writeText(text).then(
      () => onToast(message),
      () => onToast(text),
    );
  };

  if (!open) return null;
  const entry = canEnterDungeon(state, isAdmin);
  const joined = Boolean(state && state.member_count > 0);
  const gearOf = (member: { weapon: { level: number } | null; armor: { level: number } | null }) =>
    [member.weapon ? `무기 +${member.weapon.level}` : "", member.armor ? `방어구 +${member.armor.level}` : ""]
      .filter(Boolean)
      .join(" · ");

  return (
    <div className="taerin-craft-backdrop" role="presentation" onClick={onClose}>
      <div
        className="taerin-craft-sheet taerin-party-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="파티"
        data-party-code={state?.code ?? ""}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="taerin-dungeon-head">
          <h2>🤝 파티</h2>
          <button type="button" onClick={onClose} aria-label="닫기">
            ✕
          </button>
        </div>

        {joined && state ? (
          <>
            <div className="taerin-party-code" aria-label={`파티 코드 ${state.code}`}>
              <span>파티 코드</span>
              <b>{state.code}</b>
              <button type="button" onClick={() => copy(state.code, "🔗 파티 코드를 복사했어요")}>
                복사
              </button>
            </div>
            <div className="taerin-party-actions">
              <button type="button" onClick={() => copy(partyInviteLink(state.code), "🔗 초대 링크를 복사했어요")}>
                🔗 초대 링크
              </button>
              <button type="button" onClick={leave} disabled={busy}>
                🚪 나가기
              </button>
            </div>
            <p className="taerin-party-note">
              친구가 링크를 열거나 던전 입구에서 <b>코드 {state.code}</b> 를 넣으면 이 파티에 들어옵니다.
            </p>
            <ul className="taerin-party-members" aria-label="파티원">
              {state.members.map((member) => (
                <li key={member.id} data-member={member.nickname}>
                  <span className="taerin-party-face" aria-hidden="true">
                    {member.is_leader ? "👑" : "🙂"}
                  </span>
                  <span className="taerin-party-who">
                    <b>
                      {member.nickname}
                      {member.is_me ? <em> (나)</em> : null}
                    </b>
                    <small>{gearOf(member) || "장비 없음"}</small>
                  </span>
                  <span className={`taerin-party-state${member.boss_no ? " is-in" : ""}`}>
                    {member.boss_no ? `${member.boss_no}번 방` : "입구"}
                  </span>
                </li>
              ))}
            </ul>
            <p className={`taerin-party-entry${entry.ok ? " is-ok" : " is-wait"}`} role="status">
              {entry.ok ? `✅ ${entry.reason}` : `⏳ ${entry.reason}`}
            </p>
          </>
        ) : (
          <>
            <p className="taerin-party-note">
              파티 던전은 <b>친구와 2명 이상</b> 함께 들어가야 합니다. 파티를 만들고 코드를 보내거나,
              친구 코드를 넣어 들어오세요.
              {isAdmin ? " (관리자는 1인 테스트 입장이 열려 있어요)" : ""}
            </p>
            <button type="button" className="taerin-party-make" onClick={makeParty} disabled={busy}>
              🤝 파티 만들기
            </button>
            <div className="taerin-party-join">
              <input
                value={codeInput}
                onChange={(event) => setCodeInput(normalizePartyCode(event.target.value))}
                placeholder="파티 코드 6자리"
                aria-label="파티 코드"
                inputMode="text"
                autoCapitalize="characters"
                maxLength={6}
              />
              <button type="button" onClick={joinWithCode} disabled={busy || codeInput.length < 4}>
                참가
              </button>
            </div>
            {isAdmin ? (
              <button
                type="button"
                className="taerin-party-admin"
                onClick={makeParty}
                disabled={busy}
              >
                🛡️ 관리자 1인 테스트 입장
              </button>
            ) : null}
            <button type="button" className="taerin-party-list-btn" onClick={loadRooms} disabled={listBusy}>
              🔍 열린 파티 찾기
            </button>
            {rooms ? (
              rooms.length ? (
                <ul className="taerin-party-rooms" aria-label="열린 파티">
                  {rooms.map((room) => (
                    <li key={room.code}>
                      <span>
                        <b>{room.leader}</b> 의 파티
                        <small>
                          {room.members}/{room.max_members}명{room.boss_no ? ` · ${room.boss_no}번 방` : ""}
                        </small>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setCodeInput(room.code);
                          void run(() => joinParty(room.code, identity!), "🤝 파티에 들어왔어요");
                        }}
                        disabled={busy}
                      >
                        참가
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="taerin-party-empty">지금 열려 있는 파티가 없어요 — 먼저 만들어 보세요!</p>
              )
            ) : null}
          </>
        )}

        {error ? (
          <p className="taerin-party-error" role="alert">
            {error}
          </p>
        ) : null}
        <button type="button" className="taerin-sheet-close" onClick={onClose}>
          닫기
        </button>
      </div>
    </div>
  );
}
