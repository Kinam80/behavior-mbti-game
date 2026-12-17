/**
 * 🧑‍🤝‍🧑 v3.16.0 — **다른 사람을 눌러서 하는 일**(파티 맺기 · 귓속말 · 친구) 을 한곳에 모았습니다.
 *
 * 2026-12-17 권기남 님 요청(#20702): "마을·사냥터·던전 어디서든 상대를 누르면
 * 파티 맺기·귓속말하기·친구하기가 뜨고 **실제로 동작**해야 한다."
 *
 * 화면(마을 `TaerinWorld3D` · 사냥터/던전 `TaerinField`)이 같은 규칙을 쓰도록 여기에 둡니다.
 * - 파티: 이미 같은 파티면 안내만, 내 파티가 있으면 **코드를 귓속말로** 보내고,
 *   상대가 연 파티가 있으면 **그 파티에 들어갑니다**. 아무것도 없으면 만들고 코드를 보냅니다.
 * - 귓속말: 기존 `/world-chat` 의 `whisper` 를 그대로 씁니다(서버에 이미 있음).
 * - 친구: 기존 `friends` API(`addFriend`)를 그대로 씁니다.
 */

import { addFriend, type FriendsState, type Identity } from "./taerinFriends";
import {
  createParty,
  joinParty,
  listOpenParties,
  rememberPartyCode,
  type PartyState,
} from "./taerinParty";
import { sendWorldChat } from "./taerinWorldChat";

export interface MemberPartyOutcome {
  /** 새 파티 상태(들어갔거나 만들었을 때) — 없으면 null */
  state: PartyState | null;
  /** 사용자에게 보여 줄 한 줄 */
  message: string;
  /** 상대에게 코드를 귓속말로 보냈는가 */
  whispered: boolean;
}

/** 이미 같은 파티에 있는가(이름 기준) */
export function inSameParty(state: PartyState | null, target: string): boolean {
  if (!state) return false;
  const name = target.trim();
  if (!name) return false;
  return (state.members ?? []).some((member) => member.nickname === name);
}

/**
 * 🤝 `파티 맺기` 한 번 — 상대와 같은 파티가 되도록 **가능한 가장 짧은 길**로 갑니다.
 *
 * 1. 이미 같은 파티원 → 그대로 안내
 * 2. 내 파티가 있음 → 상대에게 코드를 귓속말로 보냄
 * 3. 상대가 연 파티가 있음 → 그 파티에 들어감
 * 4. 아무 파티도 없음 → 내가 만들고 코드를 귓속말로 보냄
 */
export async function partyWithMember(
  identity: Identity,
  target: string,
  current: PartyState | null,
): Promise<MemberPartyOutcome> {
  const name = target.trim();
  if (!name) throw new Error("파티를 맺을 사람을 찾지 못했어요");
  if (name === identity.nickname) throw new Error("나와는 파티를 맺을 수 없어요");

  if (inSameParty(current, name)) {
    return { state: current, message: `🤝 ${name} 님과 이미 같은 파티예요`, whispered: false };
  }

  const invite = async (code: string): Promise<boolean> => {
    try {
      await sendWorldChat(
        { channel: "whisper", text: `🤝 파티 초대 — 코드 ${code} · 같이 던전에 가요!`, to: name },
        identity,
      );
      return true;
    } catch {
      /* 귓속말이 막혀도 파티 자체는 살아 있어야 합니다(코드는 화면에 보여 줍니다). */
      return false;
    }
  };

  if (current && current.member_count > 0) {
    rememberPartyCode(current.code);
    const whispered = await invite(current.code);
    return {
      state: current,
      message: whispered
        ? `🎉 ${name} 님에게 파티 코드 ${current.code} 를 보냈어요`
        : `🎉 파티 코드 ${current.code} — ${name} 님에게 직접 알려 주세요`,
      whispered,
    };
  }

  /* 상대가 열어 둔 파티가 있으면 그리로 들어갑니다(서버 목록은 방장 이름을 줍니다). */
  try {
    const open = await listOpenParties();
    const theirs = open.find((row) => row.leader === name && row.members < row.max_members);
    if (theirs) {
      const state = await joinParty(theirs.code, identity);
      rememberPartyCode(state.code);
      return {
        state,
        message: `🤝 ${name} 님의 파티(${state.code})에 들어왔어요`,
        whispered: false,
      };
    }
  } catch {
    /* 목록을 못 받아도 파티 만들기로 계속합니다. */
  }

  const made = await createParty(identity);
  rememberPartyCode(made.code);
  const whispered = await invite(made.code);
  return {
    state: made,
    message: whispered
      ? `🤝 파티를 만들고 ${name} 님에게 코드 ${made.code} 를 보냈어요`
      : `🤝 파티 코드 ${made.code} — ${name} 님에게 직접 알려 주세요`,
    whispered,
  };
}

/** 💛 `친구하기` — 이미 친구면 서버를 부르지 않고 그대로 알려 줍니다. */
export async function befriendMember(
  identity: Identity,
  target: string,
  friends: FriendsState | null,
): Promise<{ isFriend: boolean; message: string; state: FriendsState | null }> {
  const name = target.trim();
  if (!name) throw new Error("친구로 맺을 사람을 찾지 못했어요");
  if (name === identity.nickname) throw new Error("나 자신은 친구로 등록할 수 없어요");
  const already = (friends?.friends ?? []).some((entry) => entry.nickname === name);
  if (already) return { isFriend: true, message: `💛 ${name} 님은 이미 친구예요`, state: friends };
  const result = await addFriend(identity, name);
  return {
    isFriend: true,
    message: result.message || `💛 ${name} 님과 친구가 됐어요`,
    state: result.state,
  };
}

/** 🤫 `귓속말하기` — 던전처럼 채팅창이 없는 화면에서 시트 안에서 바로 보냅니다. */
export async function whisperMember(
  identity: Identity,
  target: string,
  text: string,
): Promise<string> {
  const message = await sendWorldChat({ channel: "whisper", text, to: target.trim() }, identity);
  void message;
  return `🤫 ${target.trim()} 님에게 귓속말을 보냈어요`;
}
