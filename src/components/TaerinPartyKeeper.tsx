/**
 * 🤝 v3.17.3 — **파티 유지 keeper + 받은 파티 초대 팝업** (App 한 곳에만).
 *
 * 2026-12-20 권기남 님 제보
 *  - "파티 맺고 던전 들어가려는데 파티가 안 뜬다" → 화면과 무관하게 파티를 자동으로 불러오고
 *    1.2초마다 하트비트를 보내, 마을·사냥터·던전·채집/낚시 어디로 옮겨도 파티가 유지됩니다.
 *  - "친구 모달에 [파티 맺기]가 없다" → 친구 창의 [🤝 파티 맺기] 한 번으로 보낸 서버 초대가
 *    상대 화면에 **바로**(1.2초 안에) 이 팝업으로 뜹니다 — 예전처럼 귓속말 코드를 적지 않아도 됩니다.
 *
 * 레이어: 받은 초대 팝업과 같은 최상위(`--tw-z-alert` 70 보다 위, 고정 300).
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { myFriendIdentity } from "../lib/taerinFriends";
import { acceptPartyInvite, declinePartyInvite } from "../lib/taerinParty";
import {
  clearPartyNotice,
  dismissPartyInvite,
  setPartyNotice,
  setPartyState,
  startPartyKeeper,
  usePartyStore,
} from "../lib/taerinPartyKeeper";

export interface TaerinPartyKeeperProps {
  /** 태린이 마을 계열 화면(마을·집·필드·던전·건물)에 있는 동안만 돕니다. */
  active: boolean;
  /** 화면 주소(route) — 아바타를 새로 만들고 돌아와도 내 닉네임·키를 다시 읽도록 */
  routeKey?: string;
}

export function TaerinPartyKeeper({ active, routeKey = "" }: TaerinPartyKeeperProps) {
  const { state, invites, notice } = usePartyStore();
  /* 아바타를 만든 직후처럼 화면이 바뀌면 identity 를 다시 읽습니다(없으면 손님 — keeper 꺼짐). */
  const identity = useMemo(() => (active ? myFriendIdentity() : null), [active, routeKey]);
  const identityRef = useRef(identity);
  identityRef.current = identity;
  const identityKey = identity ? `${identity.nickname}\n${identity.key}` : "";
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const who = identityRef.current;
    if (!active || !who) return;
    return startPartyKeeper(who);
  }, [active, identityKey]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => clearPartyNotice(), 2600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!invites.length) setError("");
  }, [invites.length]);

  const invite = state ? null : invites[0] ?? null;

  const accept = async () => {
    if (!invite || !identity || busy) return;
    setBusy(invite.id);
    setError("");
    try {
      const next = await acceptPartyInvite(identity, invite.id);
      setPartyState(next);
      setPartyNotice(`🤝 ${invite.from} 님의 파티에 들어왔어요 — 코드 ${next.code}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "파티에 들어가지 못했어요");
      dismissPartyInvite(invite.id);
    } finally {
      setBusy("");
    }
  };

  const decline = async () => {
    if (!invite || !identity || busy) return;
    setBusy(invite.id);
    setError("");
    dismissPartyInvite(invite.id);
    try {
      await declinePartyInvite(identity, invite.id);
    } catch {
      /* 서버가 잠시 쉬어도 다음 tick 에 다시 맞춰집니다 */
    } finally {
      setBusy("");
    }
  };

  if (!active && !notice) return null;

  return (
    <>
      {invite ? (
        <div
          className="taerin-party-invite-wrap"
          role="alertdialog"
          aria-modal="true"
          aria-label="받은 파티 초대"
          data-party-invite={invite.id}
        >
          <div className="taerin-party-invite">
            <span className="taerin-party-invite-emoji" aria-hidden="true">
              🤝
            </span>
            <h3>
              <b>{invite.from}</b> 님이 파티에 초대했어요
            </h3>
            <p>
              파티 코드 <b>{invite.code}</b> · {invite.member_count}/{invite.max_members}명 — 들어가면
              마을·사냥터·던전 어디서든 함께해요
            </p>
            {error ? (
              <p className="taerin-party-invite-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="taerin-party-invite-actions">
              <button
                type="button"
                className="is-primary"
                onClick={() => void accept()}
                disabled={busy === invite.id}
              >
                {busy === invite.id ? "들어가는 중…" : "파티 들어가기"}
              </button>
              <button type="button" onClick={() => void decline()} disabled={busy === invite.id}>
                거절
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {notice ? (
        <div className="taerin-party-notice" role="status">
          {notice}
        </div>
      ) : null}
    </>
  );
}
