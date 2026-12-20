/**
 * 🤝 v3.17.3 — **파티 유지 keeper** (마을·사냥터·파티 던전·채집/낚시 어디서나 한 곳에서).
 *
 * 2026-12-20 권기남 님 제보
 *  - "파티 맺고 던전 들어가려는데 파티가 안 뜬다"
 *  - "한 번 파티를 맺으면 어디로 방을 이동하든 파티가 끊기지 않고 계속 유지되게"
 *
 * 왜 끊겼나
 *  - 파티 상태는 화면(`TaerinField`) 안의 `useState` 에만 있었습니다. 마을에서 파티를 맺고
 *    던전 방으로 넘어가면 새 화면은 `party = null` 에서 시작했고, 저장해 둔 코드는 파티 창의
 *    입력칸에만 채워졌습니다(자동으로 다시 불러오지 않음).
 *  - 서버는 **20초 안에 heartbeat 한 사람**만 "파티에 있음"으로 봅니다. 그런데 heartbeat 를
 *    보내는 곳이 파티 던전 화면 하나뿐이라, 마을·사냥터·채집에서는 20초 만에 파티원이 사라졌습니다.
 *
 * 이제 App 한 곳의 `<TaerinPartyKeeper>` 가 화면과 상관없이 1.2초마다
 *  ① 저장해 둔 코드로 파티를 **자동으로 다시 불러오고**(던전 입장 즉시 인식),
 *  ② 파티가 있으면 **하트비트**(내 자리·장비 — 사냥터 화면이 `setPartyPoseSource` 로 넘겨줌),
 *  ③ 파티가 없으면 **받은 파티 초대**를 확인합니다.
 * 화면들은 `usePartyState()` 로 같은 상태를 읽고, `setPartyState()` 로 바꿉니다.
 */

import { useSyncExternalStore } from "react";
import type { Identity } from "./taerinFriends";
import {
  PARTY_POLL_MS,
  PartyError,
  fetchParty,
  fetchPartyInvites,
  forgetPartyCode,
  pushPartyState,
  readPartyCode,
  rememberPartyCode,
  type BodyGearPayload,
  type PartyGear,
  type PartyInvite,
  type PartyState,
} from "./taerinParty";

/** 사냥터 화면(`TaerinField`)이 넘겨주는 내 자리·장비 — 파티원 화면에 그대로 그려집니다. */
export interface PartyPoseInput {
  x: number;
  z: number;
  yaw: number;
  walking: boolean;
  attackAt?: number;
  weapon?: PartyGear | null;
  armor?: PartyGear | null;
  body?: BodyGearPayload | null;
  mythic?: boolean;
  /** 지금 화면 — 사냥터 화면이 "hunt"·"gather"·"dungeon", 마을은 "village" */
  place?: string;
}

type PoseSource = () => Partial<PartyPoseInput>;

let poseSource: PoseSource | null = null;

/** 필드 화면이 자기 위치·장비를 keeper 에게 넘깁니다. 돌려받는 함수로 해제합니다. */
export function setPartyPoseSource(source: PoseSource): () => void {
  poseSource = source;
  return () => {
    if (poseSource === source) poseSource = null;
  };
}

export interface PartySnapshot {
  state: PartyState | null;
  invites: PartyInvite[];
  /** 초대를 수락해 방금 파티에 들어갔을 때의 한 줄 안내 */
  notice: string;
}

let snapshot: PartySnapshot = { state: null, invites: [], notice: "" };
const listeners = new Set<() => void>();

function emit(next: Partial<PartySnapshot>): void {
  snapshot = { ...snapshot, ...next };
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch {
      /* 구독자 하나가 실패해도 나머지는 그대로 */
    }
  }
}

export function subscribeParty(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPartySnapshot(): PartySnapshot {
  return snapshot;
}

export function getPartyState(): PartyState | null {
  return snapshot.state;
}

export function usePartyStore(): PartySnapshot {
  return useSyncExternalStore(subscribeParty, getPartySnapshot, getPartySnapshot);
}

export function usePartyState(): PartyState | null {
  return usePartyStore().state;
}

export function usePartyInvites(): PartyInvite[] {
  return usePartyStore().invites;
}

/** 파티 상태를 바꾸고 코드를 기기에 남깁니다(다른 화면·다음 방문에도 이어지게). */
export function setPartyState(state: PartyState | null): void {
  if (state?.code) rememberPartyCode(state.code);
  emit({ state });
}

export function setPartyNotice(notice: string): void {
  emit({ notice });
}

export function clearPartyNotice(): void {
  if (snapshot.notice) emit({ notice: "" });
}

/** 거절한 초대를 화면에서 바로 치웁니다(다음 tick 에 서버 목록과 다시 맞춥니다). */
export function dismissPartyInvite(inviteId: string): void {
  emit({ invites: snapshot.invites.filter((row) => row.id !== inviteId) });
}

/** 테스트용 — 모듈 상태를 비웁니다. */
export function resetPartyKeeperForTests(): void {
  snapshot = { state: null, invites: [], notice: "" };
  poseSource = null;
  listeners.clear();
}

/**
 * keeper 한 번 —
 *  - 저장해 둔 파티가 있는데 아직 안 불러왔으면 불러옵니다(던전 입장 즉시 인식).
 *  - 파티가 있으면 하트비트(자리·장비)와 상태 갱신.
 *  - 파티가 없으면 받은 파티 초대를 확인합니다.
 */
export async function partyKeeperTick(identity: Identity): Promise<void> {
  const current = snapshot.state;
  const saved = current?.code ?? readPartyCode();

  if (!current && saved) {
    try {
      const loaded = await fetchParty(saved, identity);
      emit({ state: loaded });
      /* 불러온 파티는 이번 tick 에서 바로 하트비트까지 보내 "파티에 있음"을 알립니다. */
    } catch (error) {
      /* 사라진 파티(서버 재시작·30분 만료·내가 나감) → 기억한 코드를 지웁니다. */
      if (error instanceof PartyError && error.status === 404) forgetPartyCode();
    }
  }

  const party = snapshot.state;
  if (party) {
    const pose = poseSource?.() ?? {};
    try {
      const next = await pushPartyState(party.code, identity, {
        x: pose.x ?? 0,
        z: pose.z ?? 0,
        yaw: pose.yaw ?? 0,
        walking: Boolean(pose.walking),
        attackAt: pose.attackAt ?? 0,
        weapon: pose.weapon ?? null,
        armor: pose.armor ?? null,
        body: pose.body ?? null,
        mythic: Boolean(pose.mythic),
        place: pose.place ?? "village",
      });
      const now = snapshot.state;
      if (!now || now.code === next.code) emit({ state: next, invites: [] });
    } catch (error) {
      if (error instanceof PartyError && error.status === 404 && snapshot.state?.code === party.code) {
        forgetPartyCode();
        emit({ state: null });
      }
    }
    return;
  }

  try {
    const list = await fetchPartyInvites(identity);
    const before = snapshot.invites;
    const changed =
      before.length !== list.length ||
      before.some(
        (row, index) =>
          row.id !== list[index]?.id ||
          row.member_count !== list[index]?.member_count ||
          row.from !== list[index]?.from,
      );
    if (changed) emit({ invites: list });
  } catch {
    /* 서버가 잠시 쉬어도 화면은 그대로 */
  }
}

/** `document.hidden` 이면 요청을 보내지 않습니다(폰 배터리·요청 절약). */
function isHidden(): boolean {
  return typeof document !== "undefined" && Boolean(document.hidden);
}

/**
 * keeper 를 시작합니다 — 돌려받는 함수를 부르면 멈춥니다.
 * `PARTY_POLL_MS`(1.2초)마다 `partyKeeperTick` 을 돌리고, 화면이 다시 보이면 바로 한 번 더 돕니다.
 */
export function startPartyKeeper(identity: Identity): () => void {
  let stopped = false;
  let running = false;
  const tick = async () => {
    if (stopped || running || isHidden()) return;
    running = true;
    try {
      await partyKeeperTick(identity);
    } finally {
      running = false;
    }
  };
  void tick();
  const timer = setInterval(() => void tick(), PARTY_POLL_MS);
  const onVisible = () => {
    if (!isHidden()) void tick();
  };
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisible);
  return () => {
    stopped = true;
    clearInterval(timer);
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisible);
  };
}
