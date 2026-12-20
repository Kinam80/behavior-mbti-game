/**
 * 👥 태린이 마을 — 친구 창(v3.6.0 / v3.17.3 개편).
 *
 * 2026-12-13 형님 지시: *"☰ 메뉴를 거치지 말고 조이스틱 바로 위 `👥 친구` 버튼으로,
 * 전역 최상위 레이어로 펼쳐져 각 친구마다 닉네임 · 접속 여부 · 우정 OO% ·
 * [방 초대] · [집 초대] · [귓속말] 이 한눈에."*
 *
 * 2026-12-20 권기남 님 지시(v3.17.3)
 *  - "방 초대"는 파티와 헷갈립니다 → **`[친구 채널로 가기]`**(친구가 있는 공용 채널로 이동)로 정리.
 *  - "파티를 할 수 있는 데를 못 찾겠다" → **내 친구** 목록과 **지금 접속 중** 목록 양쪽 모두에
 *    **`[🤝 파티 맺기]`** 버튼(이미 같은 파티면 `[파티 중]` + `[파티 탈퇴]`)을 바로 보이게.
 *  - 지금 파티가 있으면 창 맨 위에 파티 현황(코드·인원·파티원·탈퇴)을 보여 줍니다.
 */

import { useMemo, useState } from "react";
import {
  EMPTY_FRIENDS,
  kindLabel,
  type FriendEntry,
  type FriendsState,
  type OnlineEntry,
} from "../lib/taerinFriends";
import {
  FRIENDSHIP_MAX,
  friendshipLeft,
  friendshipResetText,
  friendshipText,
  bonusOf,
  powerOf,
} from "../lib/taerinFriendship";
import { partyRowAction } from "../lib/taerinMemberActions";
import type { PartyState } from "../lib/taerinParty";
import { TaerinAvatarArt } from "./TaerinAvatarArt";

export interface TaerinFriendsWindowProps {
  open: boolean;
  state: FriendsState | null;
  me: string;
  hasAvatar: boolean;
  busy: string;
  error: string;
  onClose: () => void;
  onAddFriend: (nickname: string) => void;
  /** 🌐 v3.17.3 — 친구가 있는 공용 채널로 이동(예전 `방 초대`) */
  onGoFriendChannel: (nickname: string) => void;
  /** 🤝 v3.17.3 — 이 친구와 파티 맺기(서버 파티 초대 또는 상대 파티 참가) */
  onPartyWith: (nickname: string) => void;
  /** 🚪 v3.17.3 — 지금 파티에서 나가기 */
  onPartyLeave: () => void;
  /** 🤝 v3.17.3 — 지금 내 파티(App keeper) */
  party?: PartyState | null;
  onInviteHome: (nickname: string) => void;
  onVisitHome: (nickname: string) => void;
  onWhisper: (nickname: string) => void;
  onRemoveFriend: (nickname: string) => void;
  /** 💗 오늘 하트를 보낸 친구들 */
  heartSent?: string[];
  heartHearts?: number;
  heartStars?: number;
  heartBusy?: boolean;
  onGiftHeart?: (nickname: string) => void;
  onMergeHearts?: () => void;
  onAcceptInvite: (inviteId: string) => void;
  onDeclineInvite: (inviteId: string) => void;
  onToggleLock: (locked: boolean) => void;
  locked: boolean;
}

function powerBar(power: number): React.CSSProperties {
  const width = Math.max(0, Math.min(100, (power / FRIENDSHIP_MAX) * 100));
  return { width: `${width}%` };
}

/** 한 줄 파티 버튼 — 같은 파티면 `[파티 중]` + `[파티 탈퇴]`, 아니면 `[🤝 파티 맺기]` */
function PartyButtons({
  party,
  nickname,
  online,
  busy,
  onPartyWith,
  onPartyLeave,
}: {
  party: PartyState | null;
  nickname: string;
  online: boolean;
  busy: string;
  onPartyWith: (nickname: string) => void;
  onPartyLeave: () => void;
}) {
  const action = partyRowAction(party, nickname);
  if (action.inParty) {
    return (
      <>
        <span className="taerin-fw-party-in" role="status">
          🤝 파티 중
        </span>
        <button
          type="button"
          className="is-party-leave"
          onClick={onPartyLeave}
          disabled={Boolean(busy) || !party}
          title="지금 파티에서 나가기"
        >
          {busy === `leave:${party?.code}` ? "나가는 중…" : action.leaveLabel}
        </button>
      </>
    );
  }
  return (
    <button
      type="button"
      className="is-party"
      onClick={() => onPartyWith(nickname)}
      disabled={!online || !action.canInvite || busy === `party:${nickname}`}
      title={
        !online
          ? "접속 중일 때 파티를 맺을 수 있어요"
          : !action.canInvite
            ? `파티가 가득 찼어요 (${party?.max_members ?? 4}명)`
            : "이 친구와 파티 맺기 — 같이 던전에 가요"
      }
    >
      {busy === `party:${nickname}` ? "파티 맺는 중…" : `🤝 ${action.label}`}
    </button>
  );
}

function FriendRow({
  friend,
  party,
  busy,
  onGoFriendChannel,
  onPartyWith,
  onPartyLeave,
  onInviteHome,
  onVisitHome,
  onWhisper,
  onRemoveFriend,
  heartSent,
  heartBusy,
  onGiftHeart,
}: {
  friend: FriendEntry;
  party: PartyState | null;
  busy: string;
  onGoFriendChannel: (nickname: string) => void;
  onPartyWith: (nickname: string) => void;
  onPartyLeave: () => void;
  onInviteHome: (nickname: string) => void;
  onVisitHome: (nickname: string) => void;
  onWhisper: (nickname: string) => void;
  onRemoveFriend: (nickname: string) => void;
  heartSent?: boolean;
  heartBusy?: boolean;
  onGiftHeart?: (nickname: string) => void;
}) {
  const power = powerOf(friend);
  const bonus = bonusOf(friend);
  const full = power >= FRIENDSHIP_MAX;
  return (
    <li className={`taerin-fw-row${friend.online ? " is-online" : ""}`}>
      <div className="taerin-fw-who">
        <span
          className={`taerin-friends-dot${friend.online ? " is-online" : ""}`}
          aria-label={friend.online ? "접속 중" : "접속 안 함"}
        />
        <b>{friend.nickname}</b>
        <em>{friend.online ? friend.where || "마을" : "오프라인"}</em>
        {friend.same_space ? <span className="taerin-fw-same">같은 곳</span> : null}
      </div>
      <div
        className={`taerin-fw-power${full ? " is-full" : ""}`}
        role="group"
        aria-label={`우정 파워 ${Math.round(power)}퍼센트`}
        title={friendshipResetText(friend)}
      >
        <div className="taerin-fw-power-top">
          <span>{friendshipText(friend)}</span>
          <em>
            {full
              ? `⚔️ +${bonus.attack} · 🛡️ +${bonus.defense}`
              : `${friendshipLeft(friend)}% 더 함께하면 +50`}
          </em>
        </div>
        <div className="taerin-fw-bar" aria-hidden="true">
          <i style={powerBar(power)} />
        </div>
      </div>
      <div className="taerin-fw-actions">
        <button
          type="button"
          className={`is-heart${heartSent ? " is-sent" : ""}`}
          onClick={() => onGiftHeart?.(friend.nickname)}
          disabled={heartSent || heartBusy}
          title={heartSent ? "오늘은 이미 하트를 보냈어요 — 내일 또 만나요" : "이 친구에게 하트 보내기 (1일 1회)"}
        >
          {heartSent ? "💗 보냄" : "💗 하트"}
        </button>
        <PartyButtons
          party={party}
          nickname={friend.nickname}
          online={friend.online}
          busy={busy}
          onPartyWith={onPartyWith}
          onPartyLeave={onPartyLeave}
        />
        <button
          type="button"
          className="is-channel"
          onClick={() => onGoFriendChannel(friend.nickname)}
          disabled={!friend.online || !friend.channel}
          title={
            friend.online
              ? friend.channel
                ? `이 친구가 있는 ${friend.channel}채널로 가기`
                : "친구가 지금은 채널에 없어요"
              : "접속 중일 때 갈 수 있어요"
          }
        >
          친구 채널로 가기
        </button>
        <button
          type="button"
          className="is-invite"
          onClick={() => onInviteHome(friend.nickname)}
          disabled={!friend.online || busy === `home:${friend.nickname}`}
          title={friend.online ? "이 친구를 내 집으로 초대" : "접속 중일 때 초대할 수 있어요"}
        >
          집 초대
        </button>
        <button
          type="button"
          className="is-home"
          onClick={() => onVisitHome(friend.nickname)}
          disabled={!friend.online || busy === `visit:${friend.nickname}`}
          title={friend.online ? "이 친구의 집에 놀러 가기" : "접속 중일 때 놀러 갈 수 있어요"}
        >
          집으로
        </button>
        <button
          type="button"
          className="is-whisper"
          onClick={() => onWhisper(friend.nickname)}
          disabled={!friend.online}
          title="귓속말 보내기"
        >
          귓속말
        </button>
        <button
          type="button"
          className="is-drop"
          onClick={() => onRemoveFriend(friend.nickname)}
          aria-label={`${friend.nickname} 님을 친구 목록에서 지우기`}
          title="친구 지우기"
        >
          ✕
        </button>
      </div>
    </li>
  );
}

export function TaerinFriendsWindow({
  open,
  state,
  me,
  hasAvatar,
  busy,
  error,
  onClose,
  onAddFriend,
  onGoFriendChannel,
  onPartyWith,
  onPartyLeave,
  party = null,
  onInviteHome,
  onVisitHome,
  onWhisper,
  onRemoveFriend,
  heartSent = [],
  heartHearts = 0,
  heartStars = 0,
  heartBusy = false,
  onGiftHeart,
  onMergeHearts,
  onAcceptInvite,
  onDeclineInvite,
  onToggleLock,
  locked,
}: TaerinFriendsWindowProps) {
  const [draft, setDraft] = useState("");
  const friends = state?.friends ?? EMPTY_FRIENDS.friends;
  const online = (state?.online ?? EMPTY_FRIENDS.online).filter((entry: OnlineEntry) => !entry.me);
  const invites = state?.invites ?? EMPTY_FRIENDS.invites;
  const onlineCount = friends.filter((entry) => entry.online).length;
  const fullCount = useMemo(() => friends.filter((entry) => powerOf(entry) >= FRIENDSHIP_MAX).length, [friends]);

  if (!open) return null;

  return (
    <div
      className="taerin-world-sheet-wrap taerin-fw-wrap"
      role="dialog"
      aria-modal="true"
      aria-label="친구"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="taerin-world-sheet taerin-fw">
        <header className="taerin-world-sheet-head">
          <h2>👥 친구</h2>
          <button type="button" onClick={onClose} aria-label="친구 창 닫기">
            ✕
          </button>
        </header>
        <p className="taerin-fw-lede">
          접속 중 <b>{onlineCount}</b>/{friends.length}명 · 같은 곳 <b>{friends.filter((entry) => entry.same_space).length}</b>명 ·
          우정 100% <b>{fullCount}</b>명
          <br />
          함께 사냥·제작·채팅을 하면 우정 파워가 오르고(같은 방/마을이면 2배), 100%면 <b>공격 +50 · 방어 +50</b>.
        </p>

        {party && party.member_count > 0 ? (
          <div className="taerin-fw-party" role="status" aria-label="지금 파티">
            <div className="taerin-fw-party-head">
              <b>
                🤝 파티 <em>{party.member_count}/{party.max_members}명</em>
              </b>
              <span>
                코드 <b>{party.code}</b>
              </span>
              <button
                type="button"
                className="is-party-leave"
                onClick={onPartyLeave}
                disabled={busy === `leave:${party.code}`}
              >
                {busy === `leave:${party.code}` ? "나가는 중…" : "파티 탈퇴"}
              </button>
            </div>
            <p className="taerin-fw-party-members">
              {party.members
                .map((member) => `${member.is_leader ? "👑" : "🙂"} ${member.nickname}${member.is_me ? " (나)" : ""}`)
                .join(" · ")}
            </p>
            <em className="taerin-fw-party-note">마을·사냥터·파티 던전·채집·낚시 어디로 옮겨도 파티가 유지돼요.</em>
          </div>
        ) : null}

        <div className="taerin-fw-hearts" role="group" aria-label="하트와 친구 별">
          <span>💗 하트 <b>{heartHearts}</b>/10</span>
          <span>⭐ 친구 별 <b>{heartStars}</b></span>
          <button
            type="button"
            className="is-merge"
            onClick={() => onMergeHearts?.()}
            disabled={heartHearts < 10 || heartBusy}
            title="하트 10개를 ⭐ 친구 별 1개로 합칩니다"
          >
            {heartHearts >= 10 ? "합치기" : `${10 - heartHearts}개 더`}
          </button>
        </div>

        {invites.length ? (
          <ul className="taerin-friends-invites" aria-label="받은 초대">
            {invites.map((invite) => (
              <li key={invite.id}>
                <span className="taerin-friends-invite-who">
                  💌 <b>{invite.from}</b> 님이 {kindLabel(invite.kind)}로 초대했어요
                  {invite.code ? <em> {invite.code}</em> : null}
                </span>
                <span className="taerin-friends-invite-actions">
                  <button
                    type="button"
                    className="is-primary"
                    onClick={() => onAcceptInvite(invite.id)}
                    disabled={busy === `invite:${invite.id}`}
                  >
                    바로 들어가기
                  </button>
                  <button type="button" onClick={() => onDeclineInvite(invite.id)}>
                    거절
                  </button>
                </span>
              </li>
            ))}
          </ul>
        ) : null}

        <form
          className="taerin-friends-add"
          onSubmit={(event) => {
            event.preventDefault();
            const name = draft.trim();
            if (!name) return;
            onAddFriend(name);
            setDraft("");
          }}
        >
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={hasAvatar ? "친구 닉네임으로 등록" : "아바타를 먼저 만들어 주세요"}
            aria-label="친구 닉네임"
            maxLength={12}
            readOnly={!hasAvatar}
          />
          <button type="submit" disabled={!hasAvatar || busy === "__add__"}>
            {busy === "__add__" ? "등록 중…" : "+ 친구 등록"}
          </button>
        </form>

        {error ? (
          <p className="taerin-friends-msg is-error" role="status">
            {error}
          </p>
        ) : null}

        <section className="taerin-fw-list" aria-label="내 친구">
          <h3>
            🤝 내 친구 <b>{friends.length}</b>
          </h3>
          {friends.length ? (
            <ul>
              {friends.map((friend) => (
                <FriendRow
                  key={friend.nickname}
                  friend={friend}
                  party={party}
                  busy={busy}
                  onGoFriendChannel={onGoFriendChannel}
                  onPartyWith={onPartyWith}
                  onPartyLeave={onPartyLeave}
                  onInviteHome={onInviteHome}
                  onVisitHome={onVisitHome}
                  onWhisper={onWhisper}
                  onRemoveFriend={onRemoveFriend}
                  heartSent={heartSent.includes(friend.nickname)}
                  heartBusy={heartBusy}
                  onGiftHeart={onGiftHeart}
                />
              ))}
            </ul>
          ) : (
            <p className="taerin-friends-empty">아직 친구가 없어요 — 닉네임을 적어 등록해 보세요.</p>
          )}
        </section>

        <section className="taerin-fw-list" aria-label="지금 접속 중">
          <h3>
            🟢 지금 접속 중 <b>{online.length}</b>
          </h3>
          {online.length ? (
            <ul>
              {online.slice(0, 20).map((person) => (
                <li key={person.nickname} className="taerin-fw-online">
                  <span className="taerin-friends-dot is-online" aria-label="접속 중" />
                  <b>{person.nickname}</b>
                  <em>{person.where}</em>
                  <span className="taerin-fw-online-actions">
                    <PartyButtons
                      party={party}
                      nickname={person.nickname}
                      online
                      busy={busy}
                      onPartyWith={onPartyWith}
                      onPartyLeave={onPartyLeave}
                    />
                    {person.friend ? (
                      <button type="button" className="is-whisper" onClick={() => onWhisper(person.nickname)}>
                        귓속말
                      </button>
                    ) : (
                      <button type="button" className="is-friend" onClick={() => onAddFriend(person.nickname)}>
                        + 친구
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="taerin-friends-empty">지금은 다른 사람이 없어요.</p>
          )}
        </section>

        <div className="taerin-friends-lock">
          <button
            type="button"
            role="switch"
            aria-checked={locked}
            className={`taerin-friends-lock-btn${locked ? " is-locked" : ""}`}
            onClick={() => onToggleLock(!locked)}
          >
            {locked ? "🔕 초대 안 받기 켜짐" : "🔔 초대 받기"}
          </button>
          <p>{me ? `${me} 님 · 친구 초대와 집 초대를 받을지 정합니다.` : "아바타를 만들면 친구를 맺을 수 있어요."}</p>
        </div>
      </div>
    </div>
  );
}

/** 친구 아바타 자리(방·집 초대 목록에서 재사용) */
export function FriendFaces({ members }: { members: { id: string; nickname: string; avatar: Parameters<typeof TaerinAvatarArt>[0]["parts"] }[] }) {
  return (
    <ul className="taerin-fw-faces">
      {members.map((member) => (
        <li key={member.id}>
          <TaerinAvatarArt parts={member.avatar} className="taerin-invite-face" decorative />
          <b>{member.nickname}</b>
        </li>
      ))}
    </ul>
  );
}
