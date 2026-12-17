/**
 * 🏞️ v3.11.0 — 마을과 분리된 **두 방**의 3D 화면.
 *
 *  - `room="hunt"`   ⚔️ **사냥터 방** — 하나로 이어진 큰 야외 필드를 걸어 들어가며
 *    존 1(초급) → 존 2(중급) → 존 3(상급) → **보스의 둥지**. 보스는 처치 후 3~5분 뒤 다시 나옵니다.
 *  - `room="gather"` 🌾 **채집·낚시 방** — 나무·돌·약초를 모으는 채집 필드와, 필드 끝 강가의
 *    **다인원 낚시 자리 8곳**(6m 간격, NPC 낚시꾼 포함). 낚시는 찌·입질·릴 손맛 그대로입니다.
 *
 * 마을과 주고받는 것은 **딱 두 가지**뿐입니다(`taerinRoomLog.ts`):
 *  ① 획득·선택한 아이템 ② 사냥/채집/낚시를 했다는 행동 기록.
 * 방 안의 존·몬스터·타이머는 마을이 알지 못합니다.
 *
 * WebGL 을 못 쓰는 기기에서는 같은 일을 하는 **2D 목록**으로 조용히 내려갑니다.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { recallAvatarName } from "../lib/taerinAvatar";
import { readStick, stickTravel } from "../lib/taerinInput";
import { loadStoredAvatar } from "../lib/taerinAvatar";
import { fetchWallet, myIdentity, setCachedWallet, EconomyError, type Identity } from "../lib/taerinEconomy";
import { harvestNode } from "../lib/taerinWorldSync";
import {
  fetchCraftState,
  huntMonster,
  loadCraftMaster,
  parseFieldQuery,
  villageGuideHref,
  type CraftMaster,
  type CraftState,
  type CraftZone,
  type FieldMonster,
  type FieldNode,
  type GrantEntry,
  type GuideTarget,
} from "../lib/taerinCraft";
import { FIELD_GATE } from "../lib/taerinCraftData";
import {
  createTaerinField,
  type FieldHit,
  type FieldHitInfo,
  type FieldHurtInfo,
  type NearInfo,
  type TaerinField,
} from "../lib/taerinField3D";
import { recallEquipment, weaponLook } from "../lib/taerinDefense";
import { readVrmEnabled } from "../lib/taerinVrm";
import {
  COMBAT,
  combatProfile,
  damageText,
  monsterMaxHp,
  reduceDamage,
} from "../lib/taerinCombat";
import { TaerinDamagePops, TaerinFaint, TaerinVitals, type DamagePop } from "./TaerinCombatHud";
import {
  actionCaption,
  actionIdForNodeTool,
  fieldAction,
  type FieldAction,
} from "../lib/taerinFieldAction";
import { playTownSound } from "../lib/taerinTownAudio";
import { TaerinCraftSheet } from "./TaerinCraftSheet";
import { TaerinItemDetail } from "./TaerinItemDetail";
import { TaerinExit } from "./TaerinExit";
import { TaerinVersionBadge } from "./TaerinVersionBadge";
import {
  fishingSlotOf,
  isFishingSlotId,
  roomSpecOf,
  type FishingSlot,
  type RoomId,
} from "../lib/taerinRoomData";
import {
  DUNGEON_BOSSES,
  addItem,
  bossById,
  bodyGearLooks,
  dropSummary,
  dungeonPower,
  gearById,
  gearLookOf,
  readInventory,
  recordKill,
  rollDrop,
  saveInventory,
  type BodyGearLooks,
  type DungeonInventory,
  type GearLook,
} from "../lib/taerinDungeon";
import { bossChallengeText } from "../lib/taerinBalance";
/* 🪬 v3.17.0 — 유물(일반 사냥터 드롭) · 보유 효과 · 사냥터/던전 전투 보너스 한 줄기 */
import {
  addRelic,
  noteRelicMiss,
  readRelics,
  relicBandOf,
  rollRelicDrop,
  saveRelics,
  type RelicBand,
  type RelicDef,
  type RelicInventory,
} from "../lib/taerinRelic";
import { critChanceOf, loadoutBonus, regenOf } from "../lib/taerinLoadout";
import {
  TaerinBossList,
  TaerinDropCard,
  TaerinDungeonBag,
  type BossRow,
  type DropCardInfo,
} from "./TaerinDungeonHud";
import { rememberRoomRecord, roomReturnLine, roomSummary } from "../lib/taerinRoomLog";
import {
  cast as castFishing,
  catchReward,
  newFishing,
  strike as strikeFishing,
  tick as tickFishing,
  type FishingState,
} from "../lib/taerinFishing";
import { catchFish } from "../lib/taerinHearts";
/* 🤝 v3.13.0 — 친구와 파티 · 파티 던전 동시 입장(보스 HP 서버 공유) */
import {
  PARTY_ATTACK_GAP_MS,
  PARTY_POLL_MS,
  attackBoss,
  bodyLooksFrom,
  canEnterDungeon,
  enterDungeon,
  gearLookFrom,
  gearPayload,
  joinParty,
  pushPartyState,
  type PartyState,
} from "../lib/taerinParty";
import { TaerinPartySheet } from "./TaerinPartySheet";
import { canManageVillage } from "../lib/taerinAvatar";
/* 🧑‍🤝‍🧑 v3.16.0 — 같은 던전의 파티원을 눌러 파티·귓속말·친구 */
import { TaerinMemberMenu, type MemberMenuBusy } from "./TaerinMemberMenu";
import { befriendMember, inSameParty, partyWithMember, whisperMember } from "../lib/taerinMemberActions";
import { readPartyCode, rememberPartyCode } from "../lib/taerinParty";

const ZONE_KEY = "taerin:field:zone";
const POS_KEY = "taerin:field:pos";
/** 🎣 낚시 게이지 갱신 간격(ms) — 호수 낚시터와 같은 값 */
const FISH_TICK_MS = 50;

export function TaerinField({ room = null }: { room?: RoomId | null } = {}) {
  /** 🏞️ 방 지도 — 사냥터/채집낚시. 방이 아니면 null(옛 구역 화면) */
  const roomSpec = useMemo(() => roomSpecOf(room), [room]);
  /* 주소(#/taerin-field?zone=…)가 바뀌면 화면도 따라갑니다 — 같은 화면에서 구역만 옮겨갈 때 */
  const [hash, setHash] = useState(() => window.location.hash);
  const query = useMemo(() => parseFieldQuery(hash), [hash]);
  const [master, setMaster] = useState<CraftMaster | null>(null);
  const [zoneId, setZoneId] = useState<string>(room ?? query.zone);
  const [state, setState] = useState<CraftState | null>(null);
  const [identity] = useState<Identity | null>(() => myIdentity());
  const [toast, setToast] = useState<string | null>(null);
  const [drops, setDrops] = useState<GrantEntry[]>([]);
  const [near, setNear] = useState<NearInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [flat, setFlat] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetTab, setSheetTab] = useState<"process" | "build" | "snack" | "bag" | "book">("bag");
  const [detail, setDetail] = useState<string | null>(null);
  const [zonePickerOpen, setZonePickerOpen] = useState(false);
  const [guide, setGuide] = useState<{ x: number; z: number; label: string; distance: number } | null>(
    query.target ? { x: 0, z: 0, label: query.label, distance: 0 } : null,
  );
  const guideId = useRef(query.target);
  const [atGate, setAtGate] = useState(false);
  /** 드롭이 몸에 빨려 들어올 때마다 +1 — 가방 아이콘이 반짝입니다 */
  const [lootPoke, setLootPoke] = useState(0);
  /** ⚔️ v3.9.7 — 칼 궤적: 휘두를 때마다 숫자가 오르고, 그 좌표(0~100%)에 호를 그립니다. */
  const [slash, setSlash] = useState<{ seq: number; x: number; y: number } | null>(null);
  const slashSeqRef = useRef(0);
  /** 검사·튜닝용 — `localStorage['taerin:debug:slash'] = 'slow'` 이면 궤적을 천천히 남깁니다(스크린샷 확인용) */
  const slowSlash = useMemo(
    () => typeof localStorage !== "undefined" && localStorage.getItem("taerin:debug:slash") === "slow",
    [],
  );

  /* ---------------- 🏞️ v3.11.0 — 방 HUD(존 · 보스 리젠) ---------------- */
  /** 지금 서 있는 존(사냥터 방) — 걸어 들어가면 배지가 바뀝니다 */
  const [band, setBand] = useState<{ id: string; label: string; short: string; emoji: string; note: string } | null>(null);
  /** 존이 바뀐 직후 잠깐 — "여기서부터 중급" 안내를 띄웁니다 */
  const [bandFlash, setBandFlash] = useState(false);
  /** 👑 보스가 다시 나오기까지 남은 초 */
  const [bossLeft, setBossLeft] = useState(0);

  /* 존이 바뀌면 잠깐 안내 — 걸어 들어가는 느낌을 줍니다. */
  useEffect(() => {
    if (!band) return;
    setBandFlash(true);
    const timer = window.setTimeout(() => setBandFlash(false), 2800);
    return () => window.clearTimeout(timer);
  }, [band?.id]);

  /* ---------------- 🎣 v3.11.0 — 강가 낚시 ---------------- */
  /** 낚시 규칙 상태(순수 함수 `taerinFishing`) — 3D 낚싯대 + 이 화면 HUD 가 함께 씁니다 */
  const fishRef = useRef<FishingState>(newFishing());
  const [fishView, setFishView] = useState<FishingState>(() => fishRef.current);
  const [fishActive, setFishActive] = useState(false);
  /** 🎣 v3.12.0 — 낚시 자리로 걸어가는 중(도착하면 찌를 던집니다) */
  const [fishWalking, setFishWalking] = useState(false);
  const pullingRef = useRef(false);
  const landedFor = useRef(0);
  const fishingSlotRef = useRef<FishingSlot | null>(null);
  /** 🎣 v3.12.0 — 3D 가 "자리 도착"을 알릴 때 부를 함수(선언 순서 때문에 ref 로 잇습니다) */
  const onFishArriveRef = useRef<(slotId: string) => void>(() => undefined);
  /** 검사용 거울 — effect 안에서 최신 낚시 상태를 읽습니다 */
  const fishTimers = useRef({ active: false, walking: false });
  const [catchCard, setCatchCard] = useState<{ name: string; emoji: string; kg: number; stars: number; message: string } | null>(null);
  fishTimers.current.active = fishActive;
  fishTimers.current.walking = fishWalking;

  /* ---------------- 🏰 v3.12.0 — 파티 던전 ---------------- */
  const isDungeon = room === "dungeon";
  /** ⚔️ v3.13.0 — 던전 장비(외형·스탯)가 적용되는 방: 사냥터 · 파티 던전 */
  const combatRoom = room === "hunt" || room === "dungeon";
  /** 🛡️ 관리자 계정인가 — 관리자만 파티 던전을 1인으로 들어갈 수 있습니다 */
  const isAdmin = useMemo(() => canManageVillage(), []);
  const [dungeonInv, setDungeonInv] = useState<DungeonInventory>(() => readInventory());
  const [dropCard, setDropCard] = useState<DropCardInfo | null>(null);
  const dropCardRef = useRef<DropCardInfo | null>(null);
  dropCardRef.current = dropCard;
  const [bagOpen, setBagOpen] = useState(false);
  const [bossListOpen, setBossListOpen] = useState(false);
  const [dungeonRev, setDungeonRev] = useState(0);
  const dungeonInvRef = useRef(dungeonInv);
  dungeonInvRef.current = dungeonInv;
  const dungeonPowerNow = useMemo(() => dungeonPower(dungeonInv), [dungeonInv]);
  /** 🪬 v3.17.0 — 보유 유물(기기 저장 · 사냥터·던전에서만 적용) */
  const [relics, setRelics] = useState<RelicInventory>(() => readRelics());
  const relicsRef = useRef(relics);
  relicsRef.current = relics;
  const writeRelics = useCallback((next: RelicInventory) => {
    relicsRef.current = next;
    setRelics(next);
    saveRelics(next);
  }, []);
  /** ⚔️ 전투 보너스 한 줄기 — 9부위 장비 + 세트 + 유물 + 보유 효과 */
  const bonus = useMemo(() => loadoutBonus(dungeonInv, relics), [dungeonInv, relics]);
  /**
   * 🪬 v3.17.0 — 처치 한 번의 유물 뽑기.
   * 나오면 보관함에 넣고, 꽝이면 연속 꽝 횟수만 올립니다(6연속 꽝 → 다음은 반드시).
   */
  const rollRelicFor = useCallback(
    (band: RelicBand, now = Date.now()): RelicDef | null => {
      const current = relicsRef.current;
      const relic = rollRelicDrop(band, current.dry);
      if (!relic) {
        writeRelics(noteRelicMiss(current));
        return null;
      }
      const result = addRelic(current, relic.id, now);
      writeRelics(result.inventory);
      return result.relic;
    },
    [writeRelics],
  );
  /** ⚔️🛡️ v3.14.0 — 장착한 던전 장비의 **3D 외형**(전투 방에서만). 강화 단계까지 그대로 넘깁니다. */
  const weaponGear = useMemo<GearLook | null>(
    () => (combatRoom ? gearLookOf(dungeonInv, "weapon") : null),
    [combatRoom, dungeonInv],
  );
  /** 방어구 4부위(상의·하의·장갑·신발) — 장신구 4부위는 3D 외형이 없습니다. */
  const bodyGear = useMemo<BodyGearLooks | null>(() => (combatRoom ? bodyGearLooks(dungeonInv) : null), [combatRoom, dungeonInv]);
  /** 상의 하나 — 서버 파티 동기화·이전 이름과의 호환 */
  /** 👑 v3.14.0 — 내가 [신화 전장 세트] 9/9 를 입고 있는가(파티 버프 판정) */
  const mythicNow = dungeonPowerNow.mythicFull;
  /** 👑 보스 목록을 열 때 그 순간의 보스 상태를 담아 둡니다(3D 는 ref 라 렌더 밖에서 읽어야 함) */
  const [bossRows, setBossRows] = useState<BossRow[]>([]);
  const writeDungeonInventory = useCallback((next: DungeonInventory) => {
    setDungeonInv(next);
    saveInventory(next);
    setDungeonRev((count) => count + 1);
  }, []);

  /* ---------------- 🤝 v3.13.0 — 파티 던전 동시 입장(보스 HP 서버 공유) ----------------
     (v3.14.0 — 신화 세트 파티 버프를 profile 계산보다 먼저 읽으려고 이 블록을 위로 올렸습니다) */
  const [party, setParty] = useState<PartyState | null>(null);
  const [partySheetOpen, setPartySheetOpen] = useState(false);
  /** 지금 함께 서 있는 보스 방 번호(0 = 아직) */
  const [partyBoss, setPartyBoss] = useState(0);
  const partyBossRef = useRef(0);
  const partyRef = useRef<PartyState | null>(null);
  partyRef.current = party;
  const lastServerAttackRef = useRef(0);
  /** 검사용 — 지금 서 있는 존(room3 …)과 마지막 입장 오류 */
  const bandRef = useRef<string | null>(null);
  const enterErrorRef = useRef<string>("");
  const lastAttackAtRef = useRef(0);
  /** 이미 보여 준 드롭 — `보스번호:처치수` 로 기억해 한 번만 보관함에 넣습니다. */
  const dropSeenRef = useRef<Set<string>>(new Set());
  /** 주소 `?party=CODE` — 친구가 보낸 초대 링크로 들어온 경우 */
  const partyCodeFromLink = useMemo(() => {
    const search = hash.includes("?") ? hash.slice(hash.indexOf("?") + 1) : "";
    return (new URLSearchParams(search).get("party") ?? "").trim().toUpperCase();
  }, [hash]);

  /* 🧑‍🤝‍🧑 v3.16.0 — 파티원을 눌렀을 때 뜨는 메뉴(파티·귓속말·친구) */
  const [memberTarget, setMemberTarget] = useState<{ id: string; nickname: string } | null>(null);
  const [memberBusy, setMemberBusy] = useState<MemberMenuBusy>("");
  const [memberNote, setMemberNote] = useState("");
  const [memberError, setMemberError] = useState("");

  /* ---------------- ⚔️ 내 HP · 타격감 (v3.5.2) ---------------- */
  /** 장비(9부위)를 반영한 내 전투 값 — 무기가 세면 한 방이 커지고, 방어구가 좋으면 덜 아프며 HP가 늘어납니다 */
  const profile = useMemo(() => {
    const base = combatProfile(recallEquipment());
    /* 🎯 v3.17.0 — 세트·유물·보유 효과의 치명타는 사냥터·던전에서만 */
    if (!combatRoom) return { ...base, attackMul: 1, worn: 0, mythicFull: false };
    /* 👑 v3.14.0 — [신화 전장 세트] 9/9 면 **파티원 전원 공격 +100%**.
       서버가 파티 버프를 알려 주면 그 값을 쓰고(2명이 입어도 ×2 한 번), 아니면 내 세트로 판단합니다. */
    const serverMul = Number(partyRef.current?.attack_buff ?? 0) || 1;
    const mul = Math.max(dungeonPowerNow.partyAttackMul, serverMul);
    /* 🪬 v3.17.0 — 9부위 기본+강화 + 세트 + **유물 + 보유 효과**가 실제 피해·방어·HP 에 합산 */
    const attack = Math.round((base.attack + bonus.attack) * mul);
    return {
      ...base,
      attack,
      guard: base.guard + bonus.guard,
      maxHp: base.maxHp + bonus.hp,
      weaponName: dungeonPowerNow.weaponName,
      armorName: dungeonPowerNow.armorName,
      attackMul: mul,
      worn: dungeonPowerNow.worn,
      mythicFull: dungeonPowerNow.mythicFull,
      critChance: critChanceOf(bonus),
    };
  }, [combatRoom, dungeonPowerNow, bonus, party?.attack_buff, party?.member_count]);
  const [hp, setHp] = useState(() => profile.maxHp);
  const hpRef = useRef(profile.maxHp);
  const [faint, setFaint] = useState(false);
  const faintRef = useRef(false);
  const lastHurtRef = useRef(0);
  const popIdRef = useRef(0);
  const [pops, setPops] = useState<DamagePop[]>([]);
  const huntingRef = useRef(new Set<string>());
  const identityRef = useRef(identity);
  identityRef.current = identity;
  const profileRef = useRef(profile);
  profileRef.current = profile;

  useEffect(() => {
    const onHash = () => setHash(window.location.hash);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  /* 🧹 v3.12.0 — 방(사냥터·채집·던전)을 옮기면 앞 방의 낚시·드롭·창 상태를 모두 지웁니다.
     같은 `TaerinField` 가 room 만 바꿔 다시 그려져, 낚시 카드가 던전 화면에 남아 보였습니다. */
  useEffect(() => {
    fishRef.current = newFishing();
    setFishView(fishRef.current);
    setFishActive(false);
    setFishWalking(false);
    setCatchCard(null);
    fishingSlotRef.current = null;
    setDrops([]);
    setDropCard(null);
    setBagOpen(false);
    setBossListOpen(false);
    setDetail(null);
  }, [room]);

  useEffect(() => {
    if (query.zone && query.zone !== zoneId) setZoneId(query.zone);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.zone]);

  /* 🏰 v3.12.0 — 던전 장비를 바꾸면 3D 무기 한 방도 바로 바뀝니다.
     최대 HP 는 늘어난 만큼만 허용하고, 줄었으면 그만큼만 내립니다. */
  useEffect(() => {
    worldRef.current?.setAttack(profile.attack);
    worldRef.current?.setCritChance(profile.critChance ?? COMBAT.critChance);
    setHp((current) => {
      const next = Math.min(profile.maxHp, Math.max(1, current));
      if (next === current) return current;
      hpRef.current = next;
      return next;
    });
  }, [profile.attack, profile.maxHp, dungeonRev]);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<TaerinField | null>(null);
  const cooldownsRef = useRef<Record<string, number>>({});
  const toastTimer = useRef<number | null>(null);

  const zone: CraftZone | null = useMemo(
    () =>
      roomSpec?.zone ??
      master?.zones.find((entry) => entry.id === zoneId) ??
      master?.zones[0] ??
      null,
    [master, zoneId, roomSpec],
  );

  /** 오른쪽 액션 버튼 — 주변 대상에 따라 공격・채굴・채집・낚시・휘두르기 */
  const action: FieldAction = useMemo(() => fieldAction(near, zone), [near, zone]);
  const actionRef = useRef(action);
  actionRef.current = action;
  const nearRef = useRef(near);
  nearRef.current = near;
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const runActionRef = useRef<(auto?: boolean) => void>(() => {});

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  /** 서버가 준 드롭 하나를 내 보관함에 넣고 결과 카드를 띄웁니다. */
  const awardPartyDrop = useCallback(
    (bossNo: number, drop: { outcome: "weapon" | "armor" | "none"; gear: string | null } | null) => {
      if (!drop) return;
      const boss = DUNGEON_BOSSES.find((entry) => entry.no === bossNo);
      const gear = drop.gear ? gearById(drop.gear) : null;
      if (gear) {
        const next = addItem(dungeonInvRef.current, gear).inventory;
        dungeonInvRef.current = next;
        writeDungeonInventory(next);
      }
      setDropCard({
        bossNo,
        bossName: boss?.name ?? `${bossNo}번 보스`,
        outcome: drop.outcome,
        gear: gear ?? null,
        message:
          drop.outcome === "none" || !gear
            ? `💨 ${boss?.name ?? "보스"} — 이번엔 아무것도 나오지 않았어요 (꽝)`
            : `${gear.emoji} ${gear.name} 을(를) 얻었어요!`,
      });
      rememberRoomRecord({
        room: "dungeon",
        action: "dungeon",
        items: gear ? [{ item: gear.id, name: gear.name, emoji: gear.emoji, qty: 1, rare: gear.grade !== "기본" }] : [],
        where: `${bossNo}번 방`,
        note: `${boss?.name ?? "보스"} 처치(파티)${gear ? ` · ${gear.name}` : " · 꽝"}`,
      });
      playTownSound("sparkle");
    },
    [writeDungeonInventory],
  );

  /** 서버 상태를 화면(3D 파티원·보스 HP·내 드롭)에 반영합니다. */
  const applyPartyView = useCallback(
    (state: PartyState | null) => {
      if (!state) {
        worldRef.current?.setPartyMates([]);
        return;
      }
      const mates = state.members
        .filter((member) => !member.is_me)
        .map((member) => ({
          id: member.id,
          nickname: member.nickname,
          x: member.x,
          z: member.z,
          yaw: member.yaw,
          walking: member.walking,
          attackAt: member.attack_at,
          parts: { ...loadStoredAvatar().parts, ...(member.avatar as Record<string, string>) },
          weapon: gearLookFrom(member, "weapon"),
          armor: gearLookFrom(member, "top"),
          /* ⚔️ v3.14.0 — 파티원의 방어구 4부위(상의·하의·장갑·신발)를 그대로 그립니다. */
          body: bodyLooksFrom(member) ?? (gearLookFrom(member, "top") ? { top: gearLookFrom(member, "top"), bottom: null, gloves: null, shoes: null } : null),
        }));
      worldRef.current?.setPartyMates(mates);
      const me = state.members.find((member) => member.is_me);
      const bossNo = state.dungeon.boss_no;
      if (bossNo && bossNo === partyBossRef.current) {
        const boss = DUNGEON_BOSSES.find((entry) => entry.no === bossNo);
        if (boss) worldRef.current?.applyBossHp(boss.id, state.dungeon.hp);
      }
      if (me?.last_drop && bossNo) {
        const key = `${bossNo}:${state.dungeon.kills}`;
        if (!dropSeenRef.current.has(key)) {
          dropSeenRef.current.add(key);
          awardPartyDrop(bossNo, me.last_drop);
        }
      }
    },
    [awardPartyDrop],
  );

  /** 보스 한 대 — 파티(2인 이상)에서는 **서버가 HP 를 정합니다**. */
  const sendServerAttack = useCallback(
    async (bossNo: number, bossId: string, damage: number) => {
      const who = identityRef.current;
      const current = partyRef.current;
      if (!who || !current) return;
      const now = performance.now();
      if (now - lastServerAttackRef.current < PARTY_ATTACK_GAP_MS) return;
      lastServerAttackRef.current = now;
      lastAttackAtRef.current = Date.now();
      try {
        const result = await attackBoss(current.code, who, bossNo, Math.max(1, Math.round(damage)));
        worldRef.current?.applyBossHp(bossId, result.hp);
        if (result.killed) {
          showToast(`🏰 ${bossNo}번 보스 처치! 모두에게 보상이 갑니다`);
        }
      } catch {
        /* 서버가 잠시 쉬면 HP 는 마지막 값 그대로 — 다음 타격에 다시 시도합니다 */
      }
    },
    [showToast],
  );

  /* 친구 초대 링크(`?party=CODE`)로 들어오면 바로 그 파티에 참가합니다. */
  useEffect(() => {
    if (!isDungeon || !partyCodeFromLink || !identity || partyRef.current) return;
    let alive = true;
    void joinParty(partyCodeFromLink, identity)
      .then((state) => {
        if (!alive) return;
        setParty(state);
        applyPartyView(state);
        showToast(`🤝 ${state.code} 파티에 들어왔어요`);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [isDungeon, partyCodeFromLink, identity, applyPartyView, showToast]);

  /* 🧑‍🤝‍🧑 v3.16.0 — 파티원을 눌러서 하는 일(파티·귓속말·친구) */
  const memberPartyNow = useCallback(async () => {
    if (!memberTarget) return;
    if (!identity) {
      showToast("아바타를 먼저 만들어 주세요");
      return;
    }
    setMemberBusy("party");
    setMemberError("");
    setMemberNote("");
    try {
      const outcome = await partyWithMember(identity, memberTarget.nickname, partyRef.current);
      if (outcome.state) {
        setParty(outcome.state);
        applyPartyView(outcome.state);
        rememberPartyCode(outcome.state.code);
      }
      setMemberNote(outcome.message);
      showToast(outcome.message);
    } catch (error) {
      setMemberError(error instanceof Error ? error.message : "파티를 맺지 못했어요");
    } finally {
      setMemberBusy("");
    }
  }, [applyPartyView, identity, memberTarget, showToast]);

  const memberFriendNow = useCallback(async () => {
    if (!memberTarget) return;
    if (!identity) {
      showToast("아바타를 먼저 만들어 주세요");
      return;
    }
    setMemberBusy("friend");
    setMemberError("");
    setMemberNote("");
    try {
      const result = await befriendMember(identity, memberTarget.nickname, null);
      setMemberNote(result.message);
      showToast(result.message);
    } catch (error) {
      setMemberError(error instanceof Error ? error.message : "친구로 등록하지 못했어요");
    } finally {
      setMemberBusy("");
    }
  }, [identity, memberTarget, showToast]);

  const memberWhisperNow = useCallback(
    async (text: string) => {
      if (!memberTarget) return;
      if (!identity) {
        showToast("아바타를 먼저 만들어 주세요");
        return;
      }
      setMemberBusy("whisper");
      setMemberError("");
      try {
        const message = await whisperMember(identity, memberTarget.nickname, text);
        setMemberNote(message);
        showToast(message);
      } catch (error) {
        setMemberError(error instanceof Error ? error.message : "귓속말을 보내지 못했어요");
      } finally {
        setMemberBusy("");
      }
    },
    [identity, memberTarget, showToast],
  );

  /* 파티가 있으면 1.2초마다 내 자리·장비·공격을 올리고, 멤버·보스 HP 를 받아 옵니다. */
  const partyCode = party?.code ?? "";
  /** 파티 인원 — 1명 → 2명으로 늘면 그때 다시 입장을 시도해야 합니다(2026-12-16 실기). */
  const partyMembers = party?.member_count ?? 0;
  const partyGearKey = [
    weaponGear?.baseId ?? "",
    weaponGear?.level ?? -1,
    bodyGear?.top?.baseId ?? "",
    bodyGear?.top?.level ?? -1,
    bodyGear?.bottom?.baseId ?? "",
    bodyGear?.bottom?.level ?? -1,
    bodyGear?.gloves?.baseId ?? "",
    bodyGear?.gloves?.level ?? -1,
    bodyGear?.shoes?.baseId ?? "",
    bodyGear?.shoes?.level ?? -1,
    mythicNow ? "mythic" : "",
  ].join(":");
  useEffect(() => {
    if (!isDungeon || !partyCode || !identity) return;
    let alive = true;
    let busy = false;
    const tick = async () => {
      if (busy || document.hidden) return;
      busy = true;
      const pose = worldRef.current?.playerPose();
      try {
        const state = await pushPartyState(partyCode, identity, {
          x: pose?.x ?? 0,
          z: pose?.z ?? 0,
          yaw: pose?.heading ?? 0,
          walking: Boolean(pose?.walking),
          attackAt: lastAttackAtRef.current,
          weapon: gearPayload(weaponGear),
          armor: gearPayload(bodyGear?.top ?? null),
          body: {
            top: gearPayload(bodyGear?.top ?? null),
            bottom: gearPayload(bodyGear?.bottom ?? null),
            gloves: gearPayload(bodyGear?.gloves ?? null),
            shoes: gearPayload(bodyGear?.shoes ?? null),
          },
          mythic: mythicNow,
        });
        if (!alive) return;
        setParty(state);
        applyPartyView(state);
      } catch {
        /* 서버가 잠시 쉬어도 화면은 그대로 둡니다 */
      } finally {
        busy = false;
      }
    };
    void tick();
    const timer = window.setInterval(() => void tick(), PARTY_POLL_MS);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDungeon, partyCode, identity, partyGearKey, applyPartyView]);

  bandRef.current = band?.id ?? null;

  /* 파티 던전: 지금 서 있는 보스 방을 서버에 알립니다(파티장·파티원 같은 방). */
  useEffect(() => {
    if (!isDungeon || !partyCode || !identity) return;
    const match = /^room(\d+)$/.exec(band?.id ?? "");
    const bossNo = match ? Number(match[1]) : 0;
    if (!bossNo || bossNo === partyBossRef.current) return;
    const soloBlocked = partyRef.current ? canEnterDungeon(partyRef.current, isAdmin).ok === false : true;
    if (soloBlocked) return;
    partyBossRef.current = bossNo;
    setPartyBoss(bossNo);
    void enterDungeon(partyCode, identity, bossNo)
      .then((state) => {
        setParty(state);
        applyPartyView(state);
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : "파티 던전에 들어가지 못했어요";
        enterErrorRef.current = message;
        showToast(`⏳ ${message}`);
        partyBossRef.current = 0;
        setPartyBoss(0);
      });
  }, [isDungeon, partyCode, partyMembers, identity, band?.id, isAdmin, applyPartyView, showToast]);

  /* 2인 이상 파티면 보스 HP 는 서버 권한 — 내 화면에서 먼저 죽이지 않습니다. */
  const partyMode = Boolean(party && (party.member_count >= 2 || isAdmin));
  /** 실제로 파티 보스 방에 들어간 뒤에만 서버가 HP 를 정합니다(입구에서는 그대로). */
  const serverBossMode = partyMode && partyBoss > 0;
  useEffect(() => {
    worldRef.current?.setServerBossAuthority(serverBossMode);
  }, [serverBossMode, zone, flat]);

  /* ---------------- 마스터·가방 ---------------- */
  useEffect(() => {
    let alive = true;
    void loadCraftMaster().then((loaded) => {
      if (alive) setMaster(loaded);
    });
    return () => {
      alive = false;
    };
  }, []);

  const refreshState = useCallback(async (who: Identity | null) => {
    if (!who) return;
    try {
      const next = await fetchCraftState(who);
      setState(next);
      cooldownsRef.current = { ...next.cooldowns };
      worldRef.current?.setCooldowns(next.cooldowns);
    } catch {
      /* 서버가 잠시 쉬어도 화면은 그대로 둡니다 */
    }
  }, []);

  useEffect(() => {
    void refreshState(identity);
  }, [identity, refreshState]);

  /* ---------------- ⚔️ 타격감·내 HP — 3D 보다 먼저 자리를 잡아 둡니다 ---------------- */
  const addPop = useCallback(
    (x: number, y: number, text: string, crit: boolean, tone: "hit" | "hurt", big = false) => {
      const id = (popIdRef.current += 1);
      setPops((previous) => [...previous.slice(-6), { id, x, y, text, crit, tone, big }]);
      window.setTimeout(() => setPops((previous) => previous.filter((pop) => pop.id !== id)), 1050);
    },
    [],
  );

  /** 💫 HP 0 — 잠시 기절하고 입구(안전지대)에서 HP를 채워 일어납니다(게임 오버로 갇히지 않게). */
  const faintNow = useCallback(() => {
    if (faintRef.current) return;
    faintRef.current = true;
    setFaint(true);
    const world = worldRef.current;
    world?.setMoveIntent(0, 0);
    world?.setVulnerable(false);
    world?.teleport(FIELD_GATE.x, FIELD_GATE.z - 0.9);
    window.setTimeout(() => {
      const target = Math.round(profileRef.current.maxHp * COMBAT.reviveRatio);
      faintRef.current = false;
      setFaint(false);
      hpRef.current = target;
      setHp(target);
      lastHurtRef.current = performance.now();
      worldRef.current?.setVulnerable(true);
      showToast("💫 정신을 차렸어요 — HP가 회복됐습니다");
    }, COMBAT.faintSeconds * 1000);
  }, [showToast]);

  /** 💔 몬스터에게 맞았다 — 갑옷 등급만큼 덜 아픕니다. */
  const hurtMe = useCallback(
    (info: FieldHurtInfo) => {
      if (faintRef.current) return;
      const damage = reduceDamage(info.amount, profileRef.current.guard);
      const next = Math.max(0, hpRef.current - damage);
      hpRef.current = next;
      setHp(next);
      lastHurtRef.current = performance.now();
      const screen = worldRef.current?.screenOf(info.x, info.y, info.z);
      if (screen?.visible) addPop(screen.x, screen.y, `💔 -${damage}`, false, "hurt");
      if (next <= 0) faintNow();
    },
    [addPop, faintNow],
  );

  const finishHuntRef = useRef<(info: FieldHitInfo) => Promise<void>>(async () => undefined);

  /** 🏰 v3.12.0 — 던전 보스 처치 — 드롭(무기·방어구·꽝)은 방 안에서만 정해집니다(서버 X). */
  const onDungeonBossDown = useCallback(
    (info: FieldHitInfo) => {
      const boss = bossById(info.id);
      const world = worldRef.current;
      if (!boss) return;
      const roll = rollDrop(boss);
      /* 🪬 v3.17.0 — 던전 보스는 유물도 잘 줍니다(50%). */
      const relic = rollRelicFor("dungeon");
      let next = recordKill(dungeonInvRef.current, boss.no);
      if (roll.gear) next = addItem(next, roll.gear).inventory;
      dungeonInvRef.current = next;
      writeDungeonInventory(next);
      world?.harvest("monster", info.id, roll.gear ? [{ item: roll.gear.id, qty: 1, rare: true }] : []);
      setDropCard({
        bossNo: boss.no,
        bossName: boss.name,
        outcome: roll.outcome,
        gear: roll.gear,
        message: `${roll.message}${relic ? `\n🪬 유물 — ${relic.emoji} ${relic.name}` : ""}`,
      });
      if (relic) {
        showToast(`🪬 유물 발견! ${relic.emoji} ${relic.name}`);
        playTownSound("sparkle");
      }
      /* 🧾 마을로는 **아이템 + 행동 기록** 두 가지만 — 집 TV '1일 행동 MBTI'가 읽습니다. */
      rememberRoomRecord({
        room: "dungeon",
        action: "dungeon",
        items: [
          ...(roll.gear
            ? [{ item: roll.gear.id, name: roll.gear.name, emoji: roll.gear.emoji, qty: 1, rare: roll.gear.grade !== "기본" }]
            : []),
          ...(relic ? [{ item: relic.id, name: relic.name, emoji: relic.emoji, qty: 1, rare: true }] : []),
        ],
        where: `${boss.no}번 방`,
        note: `${boss.name} 처치${roll.gear ? ` · ${roll.gear.name}` : " · 꽝"}${relic ? ` · 유물 ${relic.name}` : ""}`,
      });
      playTownSound("sparkle");
    },
    [writeDungeonInventory, rollRelicFor, showToast],
  );

  /** ⚔️ 몬스터를 때렸다 — 데미지 숫자를 띄우고, HP가 0이면 서버에 사냥을 알립니다. */
  const onMonsterHit = useCallback(
    (info: FieldHitInfo) => {
      const screen = worldRef.current?.screenOf(info.x, info.y, info.z);
      if (screen?.visible) addPop(screen.x, screen.y, damageText(info.damage, info.crit), info.crit, "hit", info.boss);
      /* 🤝 v3.13.0 — 파티 던전에서는 이 한 방을 **서버에 알려** 모두의 보스 HP 를 함께 깎습니다. */
      if (isDungeon && info.boss && serverBossMode) {
        const boss = bossById(info.id);
        if (boss && partyBoss === boss.no) void sendServerAttack(boss.no, boss.id, info.damage);
      }
      if (info.killed) void finishHuntRef.current(info);
    },
    [addPop, isDungeon, serverBossMode, partyBoss, sendServerAttack],
  );

  finishHuntRef.current = async (info: FieldHitInfo) => {
    const who = identityRef.current;
    const world = worldRef.current;
    /* 🏰 던전 — 아이디 없이도 혼자 도전할 수 있게 서버를 부르지 않습니다. */
    if (isDungeon) {
      if (huntingRef.current.has(info.id)) return;
      huntingRef.current.add(info.id);
      try {
        onDungeonBossDown(info);
      } finally {
        window.setTimeout(() => huntingRef.current.delete(info.id), 900);
      }
      return;
    }
    if (!who || huntingRef.current.has(info.id)) return;
    huntingRef.current.add(info.id);
    try {
      // 👑 보스 — 서버가 보스 보너스를 줄 수 있게 함께 알립니다(모르는 서버는 무시).
      /* 🏞️ 사냥터 방 — 몬스터가 가진 구역을 그대로 보냅니다(존 1·2·3 이 한 필드에 섞여 있어도). */
      const target = zone?.monsters.find((entry) => entry.id === info.id);
      const result = await huntMonster(who, target?.zone || zoneId, info.id, { boss: info.boss });
      /* 🎯 v3.9.5 — 서버가 예상과 다른 모양(빈 응답·필드 누락)을 돌려줘도 화면이 멈추지 않게. */
      const granted = Array.isArray(result?.granted) ? result.granted : [];
      const starsAwarded = Number(result?.stars_awarded) || 0;
      /* 🪬 v3.17.0 — **일반 몹에서도 유물**이 떨어집니다(보스만 기다리지 않게). */
      const relic = rollRelicFor(relicBandOf(target?.zone || zoneId, info.boss));
      const relicEntry = relic
        ? [{ item: relic.id, name: relic.name, emoji: relic.emoji, qty: 1, rare: true }]
        : [];
      setDrops([...granted, ...relicEntry]);
      const extra = starsAwarded > 0 ? ` · ⭐+${starsAwarded}` : "";
      const relicText = relic ? ` · 🪬 ${relic.name}!` : "";
      const bossTag = info.boss && !info.name.startsWith("👑") ? "👑 보스 처치! " : "";
      showToast(
        granted.length || relic
          ? `${bossTag}${info.name} 처치! ${granted.map((entry) => `${entry.emoji}${entry.name} ×${entry.qty}`).join(" · ")}${relicText}${extra}`
          : `${bossTag}${info.name} 처치! 이번엔 아무것도 떨어지지 않았어요${extra}`,
      );
      if (relic) playTownSound("sparkle");
      /* 🧾 아이템(전리품) + 사냥 행동 기록 — 마을 집 TV 가 이 두 가지만 받습니다. */
      rememberRoomRecord({
        room: roomSpec?.id ?? "hunt",
        action: "hunt",
        items: [...granted, ...relicEntry].map((entry) => ({
          item: entry.item,
          name: entry.name,
          emoji: entry.emoji,
          qty: entry.qty,
          rare: entry.rare,
        })),
        where: band?.label ?? roomSpec?.name ?? zone?.name,
        note: `${info.name} 처치${relic ? ` · 유물 ${relic.name}` : ""}`,
      });
      cooldownsRef.current[`monster:${info.id}`] = Number(result?.cooldown) || 0;
      world?.setCooldowns(cooldownsRef.current);
      world?.harvest(
        "monster",
        info.id,
        [...granted, ...relicEntry].map((entry) => ({ item: entry.item, qty: entry.qty, rare: entry.rare })),
      );
      await refreshState(who);
      void syncWallet(who);
    } catch (error) {
      // 서버가 거절하면(쿨타임 등) 몬스터를 조금 살려 둡니다 — 공짜 처치가 되지 않게.
      world?.reviveMonster(info.id);
      showToast(error instanceof EconomyError ? error.message : "사냥하지 못했어요");
      await refreshState(who);
    } finally {
      huntingRef.current.delete(info.id);
    }
  };

  const hitRef = useRef<(info: FieldHitInfo) => void>(onMonsterHit);
  const hurtRef = useRef<(info: FieldHurtInfo) => void>(hurtMe);
  hitRef.current = onMonsterHit;
  hurtRef.current = hurtMe;

  /* HP는 마지막 피격 뒤 5초가 지나면 저절로 찹니다 — 💚 v3.17.0 최대 HP 비례(유물 회복력 포함) */
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (faintRef.current) return;
      if (performance.now() - lastHurtRef.current < COMBAT.regenDelay * 1000) return;
      if (hpRef.current >= profile.maxHp) return;
      hpRef.current = Math.min(profile.maxHp, hpRef.current + regenOf(profile.maxHp, bonus));
      setHp(hpRef.current);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [profile.maxHp, bonus]);

  /* ---------------- 3D 필드 ---------------- */
  useEffect(() => {
    if (!zone) return;
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    let world: TaerinField;
    try {
      world = createTaerinField({
        canvas,
        zone,
        /* 🏞️ v3.11.0 — 방이면 넓은 지도·존·강가 낚시 자리를 함께 넘깁니다. */
        room: roomSpec,
        avatar: loadStoredAvatar().parts,
        reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false,
        startAt: readSavedPosition(zone.id),
        onContextLost: () => setFlat(true),
        onLoot: () => setLootPoke((count) => count + 1),
        weapon: weaponLook(recallEquipment()),
        /* ⚔️🛡️ v3.13.0 — 던전 보관함에서 장착한 무기·방어구가 **손과 몸에 실제로** 나타납니다. */
        weaponGear,
        bodyGear,
        // 🧍 v3.9.1 — 사냥터도 마을·내 집과 같은 VRM 아바타(꾸민 모습 그대로)
        vrm: readVrmEnabled(),
        // ⚔️ 전투(v3.5.2) — 무기 한 방·몬스터 반격·타격감
        attack: profile.attack,
        /* 🎯 v3.17.0 — 세트·유물·보유 효과가 더한 치명타 확률 */
        critChance: profile.critChance,
        onMonsterHit: (info) => hitRef.current(info),
        onPlayerHurt: (info) => hurtRef.current(info),
        /* 🎣 v3.12.0 — 낚시 자리에 도착한 순간 찌를 던집니다. */
        onFishingArrive: (slotId) => onFishArriveRef.current(slotId),
      });
    } catch {
      setFlat(true);
      return;
    }
    worldRef.current = world;
    /* 🧪 v3.17.0 — 검사용: 3D 반달 검기 상태(실제로 떳는지 · 몇 번 그렸는지) */
    (window as unknown as { __taerinSlash3d?: () => unknown }).__taerinSlash3d = () => world.slashArcState();
    world.setCooldowns(cooldownsRef.current);
    /*
     * 검사(E2E) 스크립트가 읽는 작은 손잡이 — 화면 동작에는 영향이 없습니다.
     * "몬스터 HP 가 남았는지 · 보스가 어디 있는지 · 데미지가 들어갔는지"를 실제 크롬에서 재기 위해 둡니다.
     */
    (window as unknown as { __taerinField?: () => unknown }).__taerinField = () => {
      const pose = world.playerPose();
      const monsters = (zone?.monsters ?? []).map((monster) => {
        const state = world.monsterState(monster.id);
        return {
          id: monster.id,
          name: monster.name,
          x: state?.x ?? monster.x,
          z: state?.z ?? monster.z,
          hp: state?.hp ?? 0,
          maxHp: state?.maxHp ?? 0,
          boss: state?.boss ?? false,
          bossNo: monster.bossNo ?? 0,
          damage: monster.damage ?? null,
        };
      });
      /* 🎯 v3.9.5 — 노드 좌표·쿨타임도 넘겨 "정면 보정으로 채집이 닿는지"를 실기에서 잽니다. */
      const nodes = (zone?.nodes ?? []).map((node) => ({
        id: node.id,
        name: node.name,
        tool: node.tool,
        x: node.x,
        z: node.z,
        readyIn: world.nodeReadyIn(node.id),
      }));
      // 🕹️ v3.9.4 — touch: 조이스틱 입력·시점 각도(데드존·회전 한계 검사)
      // 🎯 v3.9.5 — assist: 정면 부채꼴 자동 보정 대상, fx: 타격감 상태(검사용)
      return {
        pose,
        near: world.near(),
        assist: world.assistTarget(),
        fx: world.fxState(),
        nodes,
        bossId: world.bossId(),
        monsters,
        vrm: world.vrmState(),
        touch: world.touchState(),
        /* ⚔️🛡️ v3.13.0 — 장착 장비 외형·파티원(검사용) */
        gear: world.gearState(),
        mates: world.partyMates(),
        attack: profileRef.current.attack,
        guard: profileRef.current.guard,
        maxHp: profileRef.current.maxHp,
      };
    };
    /* ⚔️ v3.9.3 — 검사용: 프레임마다 잰 팔 각도(최소·최대)를 0 으로 되돌립니다. */
    (window as unknown as { __taerinFieldResetArm?: () => void }).__taerinFieldResetArm = () => world.resetArmPeak();
    /* 🎯 v3.9.5 — 검사용: 관성까지 0으로 그 자리에 서기(자동 보정 거리 창을 정확히 재기 위해) */
    (window as unknown as { __taerinFieldStop?: () => void }).__taerinFieldStop = () => world.stop();
    /* 🎯 v3.9.5 — 검사용: 자리만 옮기기(보정 사거리 창을 정확히 만들기 위해) */
    (window as unknown as { __taerinFieldTeleport?: (x: number, z: number) => void }).__taerinFieldTeleport = (x, z) =>
      world.teleport(x, z);
    /* 🧪 v3.13.0 — 검사용: 카메라를 가까이/멀리(장비 외형을 크게 찍기 위해) */
    (window as unknown as { __taerinFieldZoom?: (factor: number) => void }).__taerinFieldZoom = (factor: number) =>
      world.zoomBy(factor);
    /* 🧪 v3.13.0 — 검사용: 카메라를 좌우로 돌려(앞모습 확인) */
    (window as unknown as { __taerinFieldOrbit?: (dx: number, dy: number) => void }).__taerinFieldOrbit = (dx, dy) =>
      world.orbit(dx, dy);
    (window as unknown as { __taerinFieldArmProbe?: (rad: number) => unknown }).__taerinFieldArmProbe = (rad: number) =>
      world.probeArm(rad);
    /* 🧪 v3.16.1 — 검사용: 칼질을 진행률(0~1)에 멈춰 중간 프레임을 캡처합니다. */
    (window as unknown as { __taerinFieldFreezeSwing?: (p: number | null) => unknown }).__taerinFieldFreezeSwing = (
      p: number | null,
    ) => world.freezeSwing(p);
    (window as unknown as { __taerinFieldArmorOnly?: (v: boolean) => unknown }).__taerinFieldArmorOnly = (v: boolean) =>
      world.armorOnly(v);
    (window as unknown as { __taerinFieldNames?: () => string[] }).__taerinFieldNames = () => world.avatarNames();
    /* 🏞️ v3.11.0 — 검사용: 방 HUD(존·보스 리젠·낚시·기록)를 실제 크롬에서 읽습니다. */
    (window as unknown as { __taerinRoom?: () => unknown }).__taerinRoom = () => ({
      room: roomSpec?.id ?? null,
      band: world.bandInfo(),
      bossId: world.bossId(),
      bossLeft: world.bossReadyIn(),
      fishing: world.fishingState(),
      fishPhase: fishRef.current.phase,
      fishTension: fishRef.current.tension,
      fishProgress: fishRef.current.progress,
      fishActive: fishTimers.current.active,
      fishWalking: fishTimers.current.walking,
      fishSlot: fishingSlotRef.current?.id ?? null,
      records: roomSummary(),
      /* 🏞️ v3.12.0 — 바닥 겹침·존 표지판(실기 확인) */
      signs: world.roomSigns(),
      floorPatches: world.floorPatches(),
      /* ⚔️🛡️ v3.13.0 — 손·몸에 붙은 장비 외형(무기 모양·갑옷 종류) */
      gear: world.gearState(),
      mates: world.partyMates(),
      stats: {
        attack: profileRef.current.attack,
        guard: profileRef.current.guard,
        maxHp: profileRef.current.maxHp,
        weapon: profileRef.current.weaponName,
        armor: profileRef.current.armorName,
        /* 👑 v3.14.0 — 9부위 착용 수·신화 세트·파티 공격 배율(검사용) */
        worn: (profileRef.current as { worn?: number }).worn ?? 0,
        mythicFull: Boolean((profileRef.current as { mythicFull?: boolean }).mythicFull),
        attackMul: (profileRef.current as { attackMul?: number }).attackMul ?? 1,
      },
      /* 🤝 v3.13.0 — 파티 던전(멤버·공유 보스 HP·입장 가능 여부) */
      party: isDungeon
        ? {
            code: partyRef.current?.code ?? null,
            members: partyRef.current?.member_count ?? 0,
            bossNo: partyRef.current?.dungeon.boss_no ?? 0,
            hp: partyRef.current?.dungeon.hp ?? 0,
            maxHp: partyRef.current?.dungeon.max_hp ?? 0,
            respawnIn: partyRef.current?.dungeon.respawn_in ?? 0,
            kills: partyRef.current?.dungeon.kills ?? 0,
            canEnter: isAdmin || (partyRef.current?.member_count ?? 0) >= 2,
            attackBuff: partyRef.current?.attack_buff ?? 1,
            mythicCount: partyRef.current?.mythic_count ?? 0,
            isAdmin,
            partyBoss: partyBossRef.current,
            bandId: bandRef.current,
            enterError: enterErrorRef.current,
            memberList: (partyRef.current?.members ?? []).map((member) => ({
              nickname: member.nickname,
              me: member.is_me,
              bossNo: member.boss_no,
              weapon: member.weapon?.baseId ?? null,
              armor: member.armor?.baseId ?? null,
            })),
          }
        : null,
      /* 🏰 던전 — 10보스 상태·보관함 */
      dungeon: isDungeon
        ? {
            bosses: DUNGEON_BOSSES.map((boss) => {
              const state = world.monsterState(boss.id);
              return {
                no: boss.no,
                id: boss.id,
                name: boss.name,
                hp: state?.hp ?? boss.maxHp,
                maxHp: boss.maxHp,
                damage: boss.damage,
                readyIn: state && state.hp <= 0 ? world.monsterReadyIn(boss.id) : 0,
                kills: dungeonInvRef.current.kills[String(boss.no)] ?? 0,
              };
            }),
            inventory: dungeonInvRef.current,
            power: dungeonPower(dungeonInvRef.current),
            drop: dropCardRef.current,
          }
        : null,
    });
    /* 검사용: 보스가 쓰러진 상황을 실제 엔진 경로로 만듭니다(리젠 타이머 확인). */
    /* 🧪 검사용: 이 방 화면이 떠 있는지(스크립트가 방 전환을 기다립니다) */
    (window as unknown as { __taerinRoomPage?: () => boolean }).__taerinRoomPage = () => true;
    (window as unknown as { __taerinRoomBossDown?: () => void }).__taerinRoomBossDown = () => {
      const id = world.bossId();
      if (!id) return;
      if (isDungeon) {
        void finishHuntRef.current({
          id,
          name: "던전 보스",
          damage: 0,
          crit: false,
          killed: true,
          boss: true,
          hp: 0,
          maxHp: 1,
          x: 0,
          y: 1.4,
          z: 0,
        });
        return;
      }
      world.harvest("monster", id, []);
    };
    /* 🏰 검사용: n번 보스를 실제 처치 경로로 쓰러뜨립니다(드롭 → 보관함 → 기록). */
    (window as unknown as { __taerinDungeonKill?: (no: number) => void }).__taerinDungeonKill = (no: number) => {
      const boss = DUNGEON_BOSSES.find((entry) => entry.no === no);
      if (!boss) return;
      void finishHuntRef.current({
        id: boss.id,
        name: boss.name,
        damage: boss.maxHp,
        crit: false,
        killed: true,
        boss: true,
        hp: 0,
        maxHp: boss.maxHp,
        x: boss.x,
        y: 1.4,
        z: boss.z,
      });
    };
    /* 🏰 검사용: 드롭 확률표를 그대로 뽑아 봅니다(강제 결과 — 모달·보관함 확인). */
    (window as unknown as { __taerinDungeonRoll?: (no: number, force?: string) => unknown }).__taerinDungeonRoll = (
      no: number,
      force?: string,
    ) => {
      const boss = DUNGEON_BOSSES.find((entry) => entry.no === no);
      if (!boss) return null;
      const outcome = force === "weapon" || force === "armor" || force === "none" ? force : undefined;
      const roll = rollDrop(boss, Math.random, outcome);
      return { outcome: roll.outcome, gear: roll.gear ? { id: roll.gear.id, name: roll.gear.name, kind: roll.gear.kind } : null };
    };

    const resize = () => world.resize(wrap.clientWidth, wrap.clientHeight);
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(wrap);

    /* 길 안내 — 주소로 받은 목표(노드/몬스터) */
    const target = guideId.current;
    if (target) {
      if (target.kind === "node") {
        const node = zone.nodes.find((entry) => entry.id === target.id);
        if (node) {
          world.setGuide({ x: node.x, z: node.z });
          setGuide({ x: node.x, z: node.z, label: query.label || node.name, distance: 0 });
        }
      } else {
        const monster = zone.monsters.find((entry) => entry.id === target.id);
        if (monster) {
          world.setGuide({ x: monster.x, z: monster.z });
          setGuide({ x: monster.x, z: monster.z, label: query.label || monster.name, distance: 0 });
        }
      }
    }

    let raf = 0;
    let last = performance.now();
    let alive = true;
    const loop = (time: number) => {
      if (!alive) return;
      const dt = Math.min(0.05, (time - last) / 1000);
      last = time;
      world.frame(dt);
      const pose = world.playerPose();
      const found = world.near();
      setNear((previous) => {
        if (!previous && !found) return previous;
        if (
          previous &&
          found &&
          previous.kind === found.kind &&
          previous.id === found.id &&
          previous.readyIn === found.readyIn &&
          // ⚔️ 몬스터 HP 가 바뀌면 배지도 다시 그립니다(맞은 직후 숫자가 멈추지 않게)
          previous.hp === found.hp &&
          previous.maxHp === found.maxHp
        ) {
          return previous;
        }
        return found;
      });
      setAtGate(world.atGate());
      /* ⚔️ v3.9.7 — 휘두른 순간이면 궤적을 한 번 그립니다(좌표는 씬이 계산). */
      const slashNow = world.slashState();
      if (slashNow.count !== slashSeqRef.current) {
        slashSeqRef.current = slashNow.count;
        setSlash({ seq: slashNow.count, x: slashNow.at.x, y: slashNow.at.y });
      }
      /* 🏞️ 존 배지 — 존이 바뀔 때만 다시 그립니다. */
      const bandNow = world.bandInfo();
      setBand((previous) => (previous?.id === bandNow?.id ? previous : bandNow));
      /* 👑 보스 리젠 타이머 — 초가 바뀔 때만 갱신 */
      const bossNow = world.bossReadyIn();
      setBossLeft((previous) => (previous === bossNow ? previous : bossNow));
      const guideNow = world.guideDistance();
      setGuide((previous) => {
        if (!previous) return previous;
        const distance = Number.isFinite(guideNow) ? guideNow : 0;
        return Math.abs(previous.distance - distance) < 0.4 ? previous : { ...previous, distance };
      });
      savePosition(zone.id, pose);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    /* ---------------- 입력 ---------------- */
    const pointer = { id: -1, x: 0, y: 0, moved: false, startX: 0, startY: 0 };
    const toNdc = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
        y: -(((event.clientY - rect.top) / rect.height) * 2 - 1),
      };
    };
    const onDown = (event: PointerEvent) => {
      if (event.button !== undefined && event.button !== 0) return;
      // 🕹️ v3.9.4 — 시점 회전은 **한 손가락만** 받습니다. 두 번째 손가락(오른손 다른 곳)이
      // 캔버스를 스치면 첫 손가락의 회전이 끊기던 문제를 막습니다.
      if (pointer.id !== -1) return;
      pointer.id = event.pointerId;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.startX = event.clientX;
      pointer.startY = event.clientY;
      pointer.moved = false;
      canvas.setPointerCapture(event.pointerId);
    };
    const onMove = (event: PointerEvent) => {
      if (pointer.id !== event.pointerId) return;
      const dx = event.clientX - pointer.x;
      const dy = event.clientY - pointer.y;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      if (Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY) > 6) pointer.moved = true;
      if (pointer.moved) world.orbit(dx, dy);
    };
    const onUp = (event: PointerEvent) => {
      if (pointer.id !== event.pointerId) return;
      pointer.id = -1;
      if (pointer.moved) return;
      const ndc = toNdc(event);
      const hit: FieldHit | null = world.hitTest(ndc.x, ndc.y);
      if (hit?.kind === "node") {
        world.walkTo(hit.node.x, hit.node.z + 1.6);
        guideId.current = null;
        world.setGuide(null);
        setGuide(null);
      } else if (hit?.kind === "monster") {
        world.walkTo(hit.monster.x, hit.monster.z + 1.8);
      } else if (hit?.kind === "gate") {
        world.walkTo(FIELD_GATE.x, FIELD_GATE.z - 0.6);
      } else if (hit?.kind === "member") {
        /* 🧑‍🤝‍🧑 v3.16.0 — 같은 던전의 파티원을 누르면 메뉴(파티·귓속말·친구) */
        setMemberTarget({ id: hit.id, nickname: hit.nickname });
        setMemberNote("");
        setMemberError("");
        setMemberBusy("");
      }
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      world.zoomBy(event.deltaY > 0 ? 1.08 : 0.94);
    };
    /** 캡처가 풀릴 때(창 가림·전화) — 탭으로 오해해 걷지 않도록 id 만 놓습니다. */
    const onLost = (event: PointerEvent) => {
      if (pointer.id !== event.pointerId) return;
      pointer.id = -1;
      pointer.moved = false;
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("lostpointercapture", onLost);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    /* 키보드 — WASD·방향키. 입력창에 포커스가 있으면 무시합니다. */
    const pressed = new Set<string>();
    const isTyping = () => {
      const element = document.activeElement;
      return (
        element instanceof HTMLInputElement ||
        element instanceof HTMLTextAreaElement ||
        (element instanceof HTMLElement && element.isContentEditable)
      );
    };
    const keys = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);
    const applyKeys = () => {
      let right = 0;
      let forward = 0;
      if (pressed.has("KeyD") || pressed.has("ArrowRight")) right += 1;
      if (pressed.has("KeyA") || pressed.has("ArrowLeft")) right -= 1;
      if (pressed.has("KeyW") || pressed.has("ArrowUp")) forward += 1;
      if (pressed.has("KeyS") || pressed.has("ArrowDown")) forward -= 1;
      world.setMoveIntent(right, forward);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping()) return;
      // PC — 스페이스바도 오른쪽 액션 버튼과 똑같이 동작합니다
      if (event.code === "Space") {
        event.preventDefault();
        runActionRef.current();
        return;
      }
      if (!keys.has(event.code)) return;
      pressed.add(event.code);
      applyKeys();
      event.preventDefault();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (!keys.has(event.code)) return;
      pressed.delete(event.code);
      applyKeys();
    };
    const clearKeys = () => {
      pressed.clear();
      world.setMoveIntent(0, 0);
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", clearKeys);
    document.addEventListener("visibilitychange", clearKeys);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("lostpointercapture", onLost);
      canvas.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", clearKeys);
      document.removeEventListener("visibilitychange", clearKeys);
      world.dispose();
      worldRef.current = null;
    };
    /* `master` 도 함께 — 방은 처음 렌더에 `zone` 이 이미 있어서, 마스터(가방·아이템 표)가
       늦게 도착해도 캔버스가 실제로 그려진 뒤 3D 를 세우도록 한 번 더 확인합니다. */
  }, [zone, query.label, roomSpec, master]);

  /* 손 도구 — 주변 대상이 바뀌면 오른손 도구를 갈아 낍니다(몬스터→칼, 광맥→곰광이…) */
  useEffect(() => {
    worldRef.current?.setTool(action.tool);
  }, [action.tool, zone, flat]);

  /* ⚔️🛡️ v3.13.0 — 보관함에서 장비를 갈아입으면 **그 자리에서** 3D 외형이 바뀝니다. */
  useEffect(() => {
    worldRef.current?.setWeaponGear(weaponGear);
  }, [weaponGear, zone, flat]);
  useEffect(() => {
    worldRef.current?.setBodyGear(bodyGear);
  }, [bodyGear, zone, flat]);

  /* ---------------- 주소로 받은 목표 — 바뀔 때마다 길 안내를 다시 겁니다 ---------------- */
  useEffect(() => {
    guideId.current = query.target;
    const world = worldRef.current;
    if (!query.target) {
      world?.setGuide(null);
      setGuide(null);
      return;
    }
    if (!zone) return;
    const node = query.target.kind === "node" ? zone.nodes.find((entry) => entry.id === query.target!.id) : undefined;
    const monster =
      query.target.kind === "monster" ? zone.monsters.find((entry) => entry.id === query.target!.id) : undefined;
    const spot = node ?? monster;
    if (!spot) return;
    world?.setGuide({ x: spot.x, z: spot.z });
    setGuide({ x: spot.x, z: spot.z, label: query.label || spot.name, distance: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.target?.kind, query.target?.id, query.label, zone, flat]);

  /* ---------------- 리스폰 타이머(1초) ---------------- */
  useEffect(() => {
    const timer = window.setInterval(() => {
      const map = cooldownsRef.current;
      let changed = false;
      for (const key of Object.keys(map)) {
        if (map[key] > 0) {
          map[key] = Math.max(0, map[key] - 1);
          changed = true;
        }
      }
      if (changed) {
        worldRef.current?.setCooldowns(map);
        setNear((previous) => (previous ? { ...previous } : previous));
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  /* ---------------- 🎣 v3.11.0 — 강가 낚시 (찌 · 입질 · 릴) ---------------- */
  /** 낚시 자리로 걸어간 뒤 찌를 던집니다 — 3D 는 낚싯대를 내밀고, 규칙은 `taerinFishing` 이 맡습니다. */
  const beginFishingCast = (slot: FishingSlot) => {
    fishingSlotRef.current = slot;
    setFishWalking(false);
    landedFor.current = 0;
    setCatchCard(null);
    const next = castFishing(fishRef.current, performance.now());
    fishRef.current = next;
    setFishView(next);
    setFishActive(true);
    worldRef.current?.action("fish", { x: slot.x, z: slot.z, kind: "node", id: slot.id });
    playTownSound("sparkle");
  };

  /**
   * 🎣 v3.12.0 — **낚시 자리로 실제로 걸어가 자리를 잡습니다.**
   * 예전에는 서 있던 자리에서 찌만 던져 "낚시 존으로 가지 않는다"는 제보를 받았습니다.
   * 도착은 3D 가 `onFishingArrive` 로 알려 주고, 그때 `beginFishingCast` 로 찌를 던집니다.
   */
  const startFishingAt = (slot: FishingSlot) => {
    fishingSlotRef.current = slot;
    setCatchCard(null);
    if (flat || !worldRef.current) {
      beginFishingCast(slot);
      return;
    }
    const me = worldRef.current.playerPose();
    const gap = Math.hypot(slot.x - me.x, slot.z - me.z);
    if (gap < 0.5) {
      beginFishingCast(slot);
      return;
    }
    setFishWalking(true);
    worldRef.current?.setFishingPose("none");
    worldRef.current?.fishTo({ id: slot.id, x: slot.x, z: slot.z });
  };

  onFishArriveRef.current = (slotId: string) => {
    const slot = fishingSlotOf(slotId) ?? (fishingSlotRef.current?.id === slotId ? fishingSlotRef.current : null);
    if (!slot) {
      setFishWalking(false);
      return;
    }
    beginFishingCast(slot);
  };

  /** 입질 순간 — 1.15초 안에 눌러야 잡힙니다. */
  const strikeNow = () => {
    const next = strikeFishing(fishRef.current, performance.now());
    fishRef.current = next;
    setFishView(next);
    if (next.phase === "reeling") playTownSound("sparkle");
  };

  /** 물고기를 낚아 올렸을 때 — 아이템·행동 기록 + 서버 별/도감 */
  const onFishingLanded = async (state: FishingState) => {
    const fish = state.caught;
    if (!fish) return;
    const reward = catchReward(fish);
    setCatchCard({ name: fish.name, emoji: fish.emoji, kg: state.sizeKg, stars: reward.stars, message: "" });
    const slot = fishingSlotRef.current;
    rememberRoomRecord({
      room: "gather",
      action: "fish",
      items: [{ item: `fish:${fish.id}`, name: fish.name, emoji: fish.emoji, qty: 1 }],
      where: slot ? `강가 ${slot.name}` : "강가",
      note: `${fish.name} ${state.sizeKg}kg 낚음`,
    });
    if (landedFor.current === state.castCount) return;
    landedFor.current = state.castCount;
    const who = identity;
    if (!who) return;
    try {
      const result = await catchFish(who, fish.id, state.sizeKg);
      setCatchCard((current) =>
        current ? { ...current, stars: result.stars_awarded, message: result.message } : current,
      );
    } catch {
      setCatchCard((current) =>
        current ? { ...current, message: "별은 서버가 잠시 쉬어서 못 받았어요 — 다음에 다시 해요" } : current,
      );
    }
  };

  /* 낚시 게이지 — 낚시 중일 때만 50ms 마다 돌립니다(끝나면 스스로 멈춤). */
  useEffect(() => {
    if (!fishActive) return;
    const timer = window.setInterval(() => {
      const now = performance.now();
      const next = tickFishing(fishRef.current, now, FISH_TICK_MS / 1000, pullingRef.current);
      fishRef.current = next;
      setFishView(next);
      if (next.phase === "landed") {
        setFishActive(false);
        void onFishingLanded(next);
      } else if (next.phase === "missed") {
        setFishActive(false);
        playTownSound("sparkle");
      }
    }, FISH_TICK_MS);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fishActive]);

  /* 🎣 v3.12.0 — 낚시 단계에 맞춰 3D 자세를 바꿉니다(기다림·릴 감기). */
  useEffect(() => {
    const world = worldRef.current;
    if (!world) return;
    if (!fishActive) {
      world.setFishingPose("none");
      return;
    }
    const phase = fishView.phase;
    world.setFishingPose(
      phase === "reeling" ? "reel" : phase === "waiting" || phase === "bite" ? "wait" : phase === "casting" ? "cast" : "none",
    );
  }, [fishActive, fishView.phase]);

  /* ---------------- 채집·사냥 ---------------- */
  const doGather = async (node: FieldNode) => {
    /* 🎣 낚시 자리면 채집이 아니라 낚시(찌·입질·릴)로 이어집니다. */
    if (isFishingSlotId(node.id)) {
      const slot = fishingSlotOf(node.id) ?? { id: node.id, no: 0, name: node.name, x: node.x, z: node.z };
      startFishingAt(slot);
      return;
    }
    if (!identity) {
      showToast("먼저 내 아바타를 만들어 주세요 — 마을에서 만들 수 있어요");
      return;
    }
    if (busy) return;
    setBusy(true);
    // 3D 동작 먼저 — 곰광이・도끼・낚싯대를 들고 내려찍습니다(서버 응답을 기다리지 않음)
    worldRef.current?.action(actionIdForNodeTool(node.tool), {
      x: node.x,
      z: node.z,
      kind: "node",
      id: node.id,
    });
    playTownSound("sparkle");
    try {
      // 🌍 v3.6.0 — 필드 노드도 **공용**입니다. 누가 캐면 12~20초 동안 모두에게 사라집니다.
      /* 🏞️ 방에서는 노드가 가진 구역을 그대로 보냅니다(서버가 아는 zone·id). */
      const result = await harvestNode(node.zone || zoneId, node.id, identity);
      const label = (itemId: string) => master?.items?.find((entry) => entry.id === itemId);
      /* 🎯 v3.9.5 — 서버가 빈 응답·필드 누락을 돌려줘도 채집 화면이 멈추지 않게 기본값을 씁니다. */
      const grantedRows = Array.isArray(result?.granted) ? result.granted : [];
      const nodeRows = Array.isArray(result?.nodes) ? result.nodes : [];
      const granted = grantedRows.map((entry) => {
        const found = label(entry.item);
        return {
          item: entry.item,
          qty: entry.qty,
          emoji: found?.emoji ?? "📦",
          name: found?.name ?? entry.item,
          rare: false,
        };
      });
      setDrops(granted);
      const word = { axe: "채집", hand: "채집", pickaxe: "채굴", rod: "낚시" }[node.tool];
      showToast(`${node.emoji} ${node.name} ${word}! ${granted.map((entry) => `${entry.emoji}${entry.name} ×${entry.qty}`).join(" · ")}`);
      // 공용 노드 상태(다른 사람이 캔 자리 포함)를 그대로 쿨타임에 반영합니다.
      const shared = new Map(nodeRows.map((row) => [row.id, row.remaining_sec]));
      for (const [id, remaining] of shared) {
        if (remaining > 0) cooldownsRef.current[`node:${id}`] = remaining;
      }
      cooldownsRef.current[`node:${node.id}`] = nodeRows.find((row) => row.id === node.id)?.remaining_sec ?? node.respawn;
      worldRef.current?.setCooldowns(cooldownsRef.current);
      // 나무가 쓰러지고 돌이 깨지며, 드롭이 바닥에 톡 떨어진 뒤 몸으로 빨려 들어옵니다
      worldRef.current?.harvest(
        "node",
        node.id,
        granted.map((entry) => ({ item: entry.item, qty: entry.qty, rare: entry.rare })),
      );
      /* 🧾 마을로 넘기는 두 가지 중 하나 — 획득 아이템 + 채집 행동 기록 */
      rememberRoomRecord({
        room: roomSpec?.id ?? "gather",
        action: "gather",
        items: granted.map((entry) => ({
          item: entry.item,
          name: entry.name,
          emoji: entry.emoji,
          qty: entry.qty,
          rare: entry.rare,
        })),
        where: roomSpec?.name ?? zone?.name,
        note: `${node.name} ${word}`,
      });
      await refreshState(identity);
      void syncWallet(identity);
    } catch (error) {
      const message = error instanceof EconomyError ? error.message : "채집하지 못했어요";
      showToast(message);
      await refreshState(identity);
    } finally {
      setBusy(false);
    }
  };

  const doHunt = (monster: FieldMonster) => {
    if (!identity && !isDungeon) {
      showToast("먼저 내 아바타를 만들어 주세요 — 마을에서 만들 수 있어요");
      return;
    }
    if (huntingRef.current.has(monster.id)) return;
    if ((cooldownsRef.current[`monster:${monster.id}`] ?? 0) > 0) {
      showToast(`${monster.emoji} ${monster.name} — ${cooldownsRef.current[`monster:${monster.id}`]}초 뒤에 다시 나와요`);
      return;
    }
    const state = worldRef.current?.monsterState(monster.id);
    // 이미 쓰러져 서버 확인을 기다리는 중이면 더 때리지 않습니다.
    if (state && state.hp <= 0) return;
    // 3D 를 못 켜는 기기(2D 목록) — 한 번에 처치하고 서버 보상을 받습니다.
    if (flat || !worldRef.current) {
      void finishHuntRef.current({
        id: monster.id,
        name: monster.name,
        damage: 0,
        crit: false,
        killed: true,
        boss: false,
        hp: 0,
        maxHp: monsterMaxHp(monster.hp, false),
        x: monster.x,
        y: 1.4,
        z: monster.z,
      });
      return;
    }
    // 칼을 휘두르는 3D 동작 — 내려치는 순간 HP가 깎이고 데미지 숫자가 뜨고,
    // HP가 0 이 되면 `onMonsterHit` 이 서버 사냥(보상)을 부릅니다.
    worldRef.current?.action("attack", {
      x: monster.x,
      z: monster.z,
      kind: "monster",
      id: monster.id,
    });
    playTownSound("sparkle");
  };

  /** 오른쪽 액션 버튼과 스페이스바가 함께 쓰는 한 번의 동작
   *  `auto` = 버튼을 누르고 있을 때(자동 연타) — 안내 토스트를 울리지 않습니다. */
  const runAction = (auto = false) => {
    if (!recallAvatarName().trim()) {
      if (!auto) showToast("먼저 내 아바타를 만들어 주세요 — 마을에서 만들 수 있어요");
      return;
    }
    if (busyRef.current) return;
    let found: NearInfo | null = nearRef.current;
    /* 🎯 v3.9.5 — 가까운 대상이 없어도 정면 ±60° 안에 있으면 그쪽으로 손이 닿습니다. */
    if (!found) {
      const assist = worldRef.current?.assistTarget() ?? null;
      if (assist) {
        found = {
          kind: assist.kind,
          id: assist.id,
          name: "",
          emoji: "",
          distance: assist.distance,
          readyIn: 0,
        };
      }
    }
    if (found && found.kind === "node") {
      const node = zone?.nodes.find((entry) => entry.id === found!.id);
      if (!node) return;
      if (found.readyIn > 0) {
        if (!auto) showToast(`${node.emoji} ${node.name} — ${found.readyIn}초 뒤에 다시 캘 수 있어요`);
        return;
      }
      void doGather(node);
      return;
    }
    if (found && found.kind === "monster") {
      const monster = zone?.monsters.find((entry) => entry.id === found!.id);
      if (monster) doHunt(monster);
      return;
    }
    // 빈 곳 — 허공에 한 번 휘두릅니다(아무것도 잃지 않습니다)
    worldRef.current?.action("swing");
    playTownSound("sparkle");
  };
  runActionRef.current = runAction;

  /* ---------------- 🎯 v3.9.5 — 누르고 있으면 계속 (hold-to-attack) ----------------
   * 짧게 두드리면 한 번(지금까지와 같음), 260ms 이상 누르고 있으면 150ms 간격으로
   * 쿨타임마다 자동 공격·채집이 이어집니다. 손을 떼거나 화면을 벗어나면 즉시 멈춥니다. */
  const HOLD_DELAY_MS = 260;
  const HOLD_EVERY_MS = 150;
  const holdDelay = useRef<number | null>(null);
  const holdTimer = useRef<number | null>(null);
  const holdFiredAt = useRef(0);
  /** 🎣 낚시 중인지 — 버튼을 누르고 있어도 연타(자동 공격)가 나가지 않게 */
  const fishActiveRef = useRef(false);
  fishActiveRef.current = fishActive;

  const stopHold = useCallback(() => {
    if (holdDelay.current !== null) {
      window.clearTimeout(holdDelay.current);
      holdDelay.current = null;
    }
    if (holdTimer.current !== null) {
      window.clearInterval(holdTimer.current);
      holdTimer.current = null;
    }
    /* 🎣 릴을 잡고 있다가 손을 떼면 줄이 느슨해집니다. */
    pullingRef.current = false;
  }, []);
  const startHold = useCallback(() => {
    stopHold();
    /* 🎣 낚시 중 — 입질·릴 단계에서는 누르고 있기를 '릴 감기'로 씁니다(연타 아님). */
    if (fishActiveRef.current) {
      if (fishRef.current.phase === "reeling") pullingRef.current = true;
      return;
    }
    holdDelay.current = window.setTimeout(() => {
      holdFiredAt.current = performance.now();
      runActionRef.current(true);
      holdTimer.current = window.setInterval(() => {
        holdFiredAt.current = performance.now();
        runActionRef.current(true);
      }, HOLD_EVERY_MS);
    }, HOLD_DELAY_MS);
  }, [stopHold]);
  useEffect(() => stopHold, [stopHold]);
  /** 짧은 두드림 — 누르고 있던 것이 이미 동작했으면 클릭이 한 번 더 겹치지 않게 합니다. */
  const tapAction = () => {
    if (performance.now() - holdFiredAt.current < 420) return;
    runAction();
  };

  /* ---------------- 🏰 v3.12.0 — 던전 보스 목록 ---------------- */
  /** 목록을 열 때 그 순간의 보스 HP·리스폰·드롭을 담습니다(3D 는 ref 라 렌더 중에 못 읽습니다). */
  const openBossList = () => {
    const world = worldRef.current;
    setBossRows(
      DUNGEON_BOSSES.map((boss) => {
        const state = world?.monsterState(boss.id) ?? null;
        const down = (state?.hp ?? 1) <= 0;
        return {
          no: boss.no,
          id: boss.id,
          name: boss.name,
          emoji: boss.emoji,
          hp: state?.hp ?? boss.maxHp,
          maxHp: boss.maxHp,
          damage: boss.damage,
          readyIn: down ? (world?.monsterReadyIn(boss.id) ?? 0) : 0,
          kills: dungeonInvRef.current.kills[String(boss.no)] ?? 0,
          weapon: gearById(boss.weapon) ?? null,
          armor: gearById(boss.armor) ?? null,
          summary: `${dropSummary(boss)}${bossChallengeText(boss.no) ? ` · ${bossChallengeText(boss.no)}` : ""}`,
        };
      }),
    );
    setBossListOpen(true);
  };

  /** 목록에서 고른 방으로 걸어가듯 이동 — 보스 앞 4.2m에 섭니다. */
  const goBoss = (no: number) => {
    const boss = DUNGEON_BOSSES.find((entry) => entry.no === no);
    if (!boss) return;
    worldRef.current?.teleport(boss.x, boss.z + 4.2);
    setBossListOpen(false);
    showToast(`🏰 ${no}번 방 — ${boss.name}`);
  };

  const goZone = (nextZone: string) => {    setZonePickerOpen(false);
    setZoneId(nextZone);
    guideId.current = null;
    setGuide(null);
    saveZone(nextZone);
    window.history.replaceState(null, "", `#/taerin-field?zone=${nextZone}`);
  };

  const goVillage = () => {
    window.location.hash = "#/";
  };

  const onGuideTarget = (target: GuideTarget) => {
    if (target.place) {
      setDetail(null);
      window.location.hash = villageGuideHref(target.place);
      return;
    }
    if (!target.zone || target.zone === zoneId) {
      const node = target.node ? zone?.nodes.find((entry) => entry.id === target.node) : undefined;
      const monster = target.monster ? zone?.monsters.find((entry) => entry.id === target.monster) : undefined;
      if (node) {
        worldRef.current?.setGuide({ x: node.x, z: node.z });
        setGuide({ x: node.x, z: node.z, label: target.label, distance: 0 });
        setDetail(null);
        return;
      }
      if (monster) {
        worldRef.current?.setGuide({ x: monster.x, z: monster.z });
        setGuide({ x: monster.x, z: monster.z, label: target.label, distance: 0 });
        setDetail(null);
        return;
      }
    }
    const params = new URLSearchParams();
    if (target.zone) params.set("zone", target.zone);
    if (target.node) params.set("target", `node:${target.node}`);
    else if (target.monster) params.set("target", `monster:${target.monster}`);
    if (target.label) params.set("label", target.label);
    window.location.hash = `#/taerin-field?${params.toString()}`;
    setDetail(null);
  };

  /* 조이스틱 — 🕹️ v3.9.4: 데드존 9%(최소 3px) · 최대 반경 클램프 · smoothstep · pointerId 하나만 추적 */
  const joystick = useRef<{ id: number | null }>({ id: null });
  const knobRef = useRef<HTMLSpanElement | null>(null);
  const stickBaseRef = useRef<HTMLDivElement | null>(null);
  const moveStick = (event: React.PointerEvent<HTMLDivElement>) => {
    const base = stickBaseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const travel = stickTravel(rect.width, knobRef.current?.offsetWidth || 0);
    const read = readStick(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
      travel,
      event.clientX,
      event.clientY,
    );
    if (knobRef.current) {
      knobRef.current.style.transform = `translate(-50%, -50%) translate(${read.knobX}px, ${read.knobY}px)`;
    }
    worldRef.current?.setMoveIntent(read.right, read.forward);
  };
  const releaseStick = () => {
    joystick.current.id = null;
    if (knobRef.current) knobRef.current.style.transform = "translate(-50%, -50%)";
    worldRef.current?.setMoveIntent(0, 0);
  };

  (window as unknown as { __taerinRoomPage?: () => unknown }).__taerinRoomPage = () => ({
    room: roomSpec?.id ?? null,
    flat,
    records: roomSummary(),
    version: "v3.11.0",
  });

  const zoneName = roomSpec?.name ?? zone?.name ?? master?.zones.find((entry) => entry.id === zoneId)?.name ?? "마을 외곽";
  /** 🤝 v3.13.0 — 던전에 들어갈 수 있는가(관리자는 1인, 일반 유저는 2명 이상) */
  const entryAllowed = isAdmin || Boolean(party && party.member_count >= 2);
  const counts = state?.counts ?? {};
  const hasAvatar = Boolean(recallAvatarName().trim());
  /* 🎣 낚시 버튼 글자 — 입질 순간에는 크게 "낚아채기" 로 바뀝니다. */
  const fishPhase = fishView.phase;
  const fishLabel = fishWalking
    ? "🎣 자리로 이동 중…"
    : fishPhase === "bite"
      ? "‼️ 낚아채기!"
      : fishPhase === "reeling"
        ? "🎣 릴 감기"
        : fishPhase === "casting"
          ? "찌가 날아가는 중…"
          : fishPhase === "waiting"
            ? "입질 기다리는 중…"
            : "🎣 찌 던지기";
  /** 👑 보스 리젠 남은 시간 `3:12` */
  const bossClock = (() => {
    if (bossLeft <= 0) return "";
    const minutes = Math.floor(bossLeft / 60);
    const seconds = bossLeft % 60;
    return `${minutes}:${String(seconds).padStart(2, "0")}`;
  })();
  /** 오늘 방 기록 한 줄 — 방을 나가기 전에 "무엇을 남겼는지" 보여 줍니다. */
  const todayRecord = roomSpec ? roomSummary() : null;

  if (!master) {
    return (
      <div className="taerin-field is-loading">
        <p>🌲 마을 외곽으로 가는 길을 준비하는 중…</p>
      </div>
    );
  }

  return (
    <div className="taerin-field" data-zone={zoneId} data-hud="battle">
      <div className="taerin-field-stage" ref={wrapRef}>
        {flat ? (
          <div className="taerin-field-flat">
            <h2>
              {zone?.emoji} {zoneName}
            </h2>
            <p>이 기기에서는 3D 를 켤 수 없어 목록으로 보여 드려요. 채집·사냥은 그대로 됩니다.</p>
            <h3>채집</h3>
            <ul>
              {zone?.nodes.map((node) => (
                <li key={node.id}>
                  <button type="button" onClick={() => void doGather(node)} disabled={!hasAvatar || busy}>
                    {node.emoji} {node.name}
                    <em>
                      {cooldownsRef.current[`node:${node.id}`] > 0
                        ? ` · ${cooldownsRef.current[`node:${node.id}`]}초`
                        : ""}
                    </em>
                  </button>
                </li>
              ))}
            </ul>
            <h3>사냥</h3>
            <ul>
              {zone?.monsters.map((monster) => (
                <li key={monster.id}>
                  <button type="button" onClick={() => void doHunt(monster)} disabled={!hasAvatar || busy}>
                    {monster.emoji} {monster.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          /* 🏞️ v3.11.0 — 방이 바뀌면 **새 캔버스**로 갈아 끼웁니다.
             (이전 방은 dispose 에서 WebGL 컨텍스트까지 놓아 주므로, 같은 캔버스를 다시 쓰면
              두 번째 방이 화면을 열지 못합니다. key 로 DOM 노드를 새로 만듭니다.) */
          <canvas
            key={`stage-${roomSpec?.id ?? zoneId}`}
            ref={canvasRef}
            className="taerin-field-canvas"
            aria-label={`${zoneName} 3D 필드`}
          />
        )}

        <div className="taerin-field-top">
          {/* 🚪 공통 나가기(v3.5.0) — 필드 어디서든 맨 위 왼쪽 한 번에 마을로 */}
          <TaerinExit onClick={goVillage} />
          {!roomSpec ? (
            <button type="button" className="taerin-field-zone" onClick={() => {
              setSheetOpen(false);
              setZonePickerOpen(true);
            }}>
              <span aria-hidden="true">{zone?.emoji}</span>
              <b>{zone?.short ?? "외곽"}</b>
              <em>{zone?.difficulty ?? ""}</em>
            </button>
          ) : (
            /* 🏞️ 방에서는 구역 고르기가 없습니다 — 지금 존(또는 낚시 자리)을 보여 줍니다. */
            <div className="taerin-field-zone is-room" data-band={band?.id ?? roomSpec.id}>
              <span aria-hidden="true">{band ? band.emoji : roomSpec.emoji}</span>
              <b>{band ? band.short : roomSpec.short}</b>
              <em>
                {bossLeft > 0
                  ? `👑 보스 ${bossClock}`
                  : roomSpec.id === "gather"
                    ? "🎣 자리 8"
                    : band?.id === "boss"
                      ? "👑 보스"
                      : "걸어 들어가기"}
              </em>
            </div>
          )}
          {isDungeon ? (
            <button
              type="button"
              className="taerin-glass-btn is-icon taerin-dungeon-boss-btn"
              onClick={openBossList}
              aria-label="보스 1~10번 목록"
              title="보스 목록"
            >
              👑
            </button>
          ) : null}
          {isDungeon ? (
            <button
              type="button"
              className="taerin-glass-btn is-icon taerin-party-btn"
              onClick={() => setPartySheetOpen(true)}
              aria-label="파티"
              title="파티"
              data-party-count={party?.member_count ?? 0}
            >
              🤝
              {party ? <em className="taerin-party-pill">{party.member_count}</em> : null}
            </button>
          ) : null}
          <span className="taerin-field-tools" aria-hidden="true">
            {[...new Set(zone?.nodes.map((node) => node.tool) ?? [])]
              .map((tool) => ({ axe: "🪓", pickaxe: "⛏️", rod: "🎣", hand: "✋" })[tool] ?? "")
              .join(" ")}
          </span>
          {/* 🎒·📖 는 v3.5.3 부터 **하단**(조이스틱·공격 버튼 위)에 있습니다.
              3D 를 못 켜 2D 목록으로 떨어졌을 때(하단 HUD 없음)만 여기에 남겨 둡니다. */}
          {flat ? (
            <>
              <button
                type="button"
                key={`bag-${lootPoke}`}
                className={`taerin-glass-btn is-icon${lootPoke > 0 ? " is-poke" : ""}`}
                onClick={() => {
                  setZonePickerOpen(false);
                  setSheetTab("bag");
                  setSheetOpen(true);
                }}
                aria-label="가방 열기"
              >
                🎒
              </button>
              <button
                type="button"
                className="taerin-glass-btn is-icon"
                onClick={() => {
                  setZonePickerOpen(false);
                  setSheetTab("book");
                  setSheetOpen(true);
                }}
                aria-label="도감 열기"
              >
                📖
              </button>
            </>
          ) : null}
          <TaerinVersionBadge className="is-field" />
        </div>

        {/* 🤝 v3.13.0 — 일반 유저는 혼자 파티 던전에 들어갈 수 없습니다(관리자만 1인 테스트). */}
        {isDungeon && !entryAllowed ? (
          <div
            className="taerin-party-guard"
            role="dialog"
            aria-modal="true"
            aria-label="파티 던전 입장 안내"
            data-party-guard="1"
          >
            <div className="taerin-party-guard-card">
              <span aria-hidden="true">🤝</span>
              <h2>파티 던전은 함께!</h2>
              <p>
                친구와 <b>2명 이상</b> 파티를 맺어야 들어갈 수 있어요. 파티를 만들고 코드를 보내거나,
                친구 코드를 넣어 참가하세요.
              </p>
              <div className="taerin-party-guard-actions">
                <button type="button" className="is-main" onClick={() => setPartySheetOpen(true)}>
                  🤝 파티 만들기 · 참가
                </button>
                <button type="button" className="is-ghost" onClick={goVillage}>
                  🏘️ 마을로
                </button>
              </div>
              {party ? (
                <em className="taerin-party-wait">
                  {party.member_count}/2명 — 친구를 기다리는 중… (코드 {party.code})
                </em>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* 🏞️ 존 안내 — 존이 바뀐 순간 잠깐 */}
        {roomSpec && band && bandFlash ? (
          <div className={`taerin-field-band is-${band.id}`} role="status">
            <b>
              {band.emoji} {band.label}
            </b>
            <em>{band.note}</em>
          </div>
        ) : null}

        {/* 👑 보스 리젠 — 보스가 쓰러진 동안 남은 시간(3~5분) */}
        {roomSpec && bossLeft > 0 ? (
          <div className="taerin-field-boss" role="status" data-boss-left={bossLeft}>
            <span aria-hidden="true">👑</span>
            <b>보스 리젠</b>
            <em>{bossClock}</em>
          </div>
        ) : null}

        {/* ⚔️ v3.9.7 — 칼이 지나간 호: 내려치는 순간 아바타 위에 한 번 그립니다. */}
        {slash ? (
          <div
            key={`slash-${slash.seq}`}
            className={`taerin-field-slash${slowSlash ? " is-slow" : ""}`}
            style={{ left: `${slash.x}%`, top: `${slash.y}%` }}
            aria-hidden="true"
            data-slash={slash.seq}
          >
            <svg viewBox="0 0 200 120" focusable="false">
              <defs>
                <linearGradient id="taerinSlashGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="rgba(255,255,255,0)" />
                  <stop offset="45%" stopColor="rgba(255,250,225,0.95)" />
                  <stop offset="100%" stopColor="rgba(255,214,120,0)" />
                </linearGradient>
              </defs>
              <path
                d="M18 108 C 40 24, 120 6, 190 34"
                fill="none"
                stroke="url(#taerinSlashGrad)"
                strokeWidth="16"
                strokeLinecap="round"
              />
              <path
                d="M18 108 C 40 24, 120 6, 190 34"
                fill="none"
                stroke="rgba(255,255,255,0.9)"
                strokeWidth="5"
                strokeLinecap="round"
              />
            </svg>
          </div>
        ) : null}

        {guide ? (
          <div className="taerin-field-guide" role="status">
            <span aria-hidden="true">🧭</span>
            <b>{guide.label || "목표"}</b>
            <em>{guide.distance > 0 ? `${Math.round(guide.distance)}m` : "도착!"}</em>
            <button
              type="button"
              onClick={() => {
                guideId.current = null;
                worldRef.current?.setGuide(null);
                setGuide(null);
              }}
              aria-label="길 안내 끄기"
            >
              ✕
            </button>
          </div>
        ) : null}

        {drops.length > 0 ? (
          <div
            key={`drops-${lootPoke}`}
            className={`taerin-field-drops${lootPoke > 0 ? " is-poke" : ""}`}
            role="status"
          >
            {drops.map((entry) => (
              <span key={entry.item} className={entry.rare ? "is-rare" : ""}>
                {entry.emoji} {entry.name} ×{entry.qty}
              </span>
            ))}
            <button type="button" onClick={() => setDrops([])} aria-label="획득 목록 닫기">
              ✕
            </button>
          </div>
        ) : null}

        {toast ? (
          <p className="taerin-field-toast" role="status">
            {toast}
          </p>
        ) : null}

        {/* ⚔️ 내 HP · 무기/갑옷 — 왼쪽 위(top bar 아래), 몬스터 HP는 3D 머리 위 게이지 */}
        <TaerinVitals hp={hp} maxHp={profile.maxHp} profile={profile} faint={faint} className="is-field" />
        {/* 👑 v3.14.0 — [신화 전장 세트] 9/9 파티 버프 안내 */}
        {combatRoom && profile.mythicFull ? (
          <div className="taerin-mythic-banner" role="status" data-mythic-mul={profile.attackMul} data-worn={profile.worn}>
            👑 신화 전장 세트 9/9 — 파티원 전원 공격력 ×{profile.attackMul}
          </div>
        ) : null}
        <TaerinDamagePops pops={pops} className="is-field" />
        <TaerinFaint show={faint} where="마을 문 앞" />

        {atGate && !near ? (
          <div className="taerin-field-return-wrap">
            <button type="button" className="taerin-field-return" onClick={goVillage}>
              🏘️ 마을로 돌아가기
            </button>
            {roomSpec && todayRecord && todayRecord.total > 0 ? (
              <em className="taerin-field-return-note">
                오늘 남긴 기록 · {roomReturnLine(todayRecord)}
              </em>
            ) : null}
          </div>
        ) : null}

        {!hasAvatar ? (
          <div className="taerin-field-guest">
            <b>아직 내 아바타가 없어요</b>
            <p>아바타를 만들면 채집·사냥한 재료가 내 가방에 쌓입니다.</p>
            <button type="button" onClick={() => (window.location.hash = "#/taerin-avatar")}>
              🧑‍🎨 아바타 만들기
            </button>
          </div>
        ) : null}

        {!flat ? (
          /* 양손 조작 — 왼쪽 아래는 이동, 오른쪽 아래는 상황별 액션 */
          <div className="taerin-field-hud">
            <div className="taerin-field-side is-left">
              {/* 🎒 가방 — 왼쪽 조이스틱 바로 위 (v3.5.3) */}
              <button
                type="button"
                key={`bag-${lootPoke}`}
                className={`taerin-field-tool${lootPoke > 0 ? " is-poke" : ""}`}
                onClick={() => {
                  if (isDungeon) {
                    setBagOpen(true);
                    return;
                  }
                  setZonePickerOpen(false);
                  setSheetTab("bag");
                  setSheetOpen(true);
                }}
                aria-label={isDungeon ? "던전 보관함 열기" : "가방 열기"}
                title={isDungeon ? "던전 보관함" : "가방"}
              >
                🎒
              </button>
              <div className="taerin-field-stick">
              <div
                ref={stickBaseRef}
                className="taerin-field-stick-base"
                role="application"
                aria-label="이동 조이스틱"
                onPointerDown={(event) => {
                  // 두 번째 손가락이 조이스틱으로 미끄러져 와도 잡고 있던 손가락을 그대로 따릅니다.
                  if (joystick.current.id !== null && joystick.current.id !== event.pointerId) return;
                  joystick.current.id = event.pointerId;
                  event.currentTarget.setPointerCapture?.(event.pointerId);
                  moveStick(event);
                }}
                onPointerMove={(event) => {
                  if (joystick.current.id !== event.pointerId) return;
                  moveStick(event);
                }}
                onPointerUp={(event) => {
                  if (joystick.current.id !== event.pointerId) return;
                  releaseStick();
                }}
                onPointerCancel={(event) => {
                  if (joystick.current.id !== event.pointerId) return;
                  releaseStick();
                }}
                onLostPointerCapture={(event) => {
                  // 창이 가려지거나 전화가 와서 캡처가 풀려도 캐릭터가 계속 걷지 않게
                  if (joystick.current.id !== event.pointerId) return;
                  releaseStick();
                }}
              >
                <span ref={knobRef} className="taerin-field-stick-knob" aria-hidden="true">
                  ✥
                </span>
              </div>
              </div>
            </div>

            <div className="taerin-field-actions">
              {fishWalking ? (
                <div className="taerin-field-fish is-walk" role="status">
                  <span className="taerin-field-fish-wait">🎣 낚시 자리로 걸어가는 중…</span>
                </div>
              ) : null}
              {fishActive ? (
                <div className={`taerin-field-fish is-${fishPhase}`} role="status" aria-label="낚시 게이지">
                  {fishPhase === "bite" ? (
                    <span className="taerin-field-fish-bite">‼️ 입질! 1.15초 안에!</span>
                  ) : null}
                  {fishPhase === "reeling" ? (
                    <>
                      <div className="taerin-lake-gauge is-tension">
                        <span>줄 긴장</span>
                        <i style={{ width: `${Math.round(fishView.tension * 100)}%` }} />
                        <em>{fishView.tension > 0.82 ? "⚠️ 놓아요!" : fishView.tension < 0.2 ? "감아요!" : ""}</em>
                      </div>
                      <div className="taerin-lake-gauge is-progress">
                        <span>끌어올리기</span>
                        <i style={{ width: `${Math.round(fishView.progress * 100)}%` }} />
                        <em>{Math.round(fishView.progress * 100)}%</em>
                      </div>
                    </>
                  ) : (
                    <span className="taerin-field-fish-wait">
                      {fishPhase === "casting" ? "찌가 날아가는 중…" : "…찌가 조용히 떠 있어요"}
                    </span>
                  )}
                </div>
              ) : null}
              {catchCard ? (
                <div className="taerin-field-catch" role="status">
                  <span aria-hidden="true">{catchCard.emoji}</span>
                  <div>
                    <b>{catchCard.name}</b>
                    <em>
                      {catchCard.kg}kg · ⭐ {catchCard.stars}개
                    </em>
                    {catchCard.message ? <small>{catchCard.message}</small> : null}
                  </div>
                  <button type="button" onClick={() => setCatchCard(null)} aria-label="획득 안내 닫기">
                    ✕
                  </button>
                </div>
              ) : null}
              <span className={`taerin-field-target is-${near ? near.kind : "empty"}${near?.boss ? " is-boss" : ""}`} role="status">
                {near ? (
                  <>
                    <span aria-hidden="true">{near.emoji}</span>
                    <b>{near.name}</b>
                    {near.kind === "monster" && near.maxHp ? (
                      <em>
                        HP {near.hp ?? near.maxHp}/{near.maxHp}
                      </em>
                    ) : near.readyIn > 0 ? (
                      <em>{near.readyIn}초</em>
                    ) : null}
                  </>
                ) : (
                  <b>{action.hint}</b>
                )}
              </span>
              {/* 📖 도감 — 오른쪽 공격 버튼 바로 위 (v3.5.3) */}
              <button
                type="button"
                className="taerin-field-tool"
                onClick={() => {
                  if (isDungeon) {
                    openBossList();
                    return;
                  }
                  setZonePickerOpen(false);
                  setSheetTab("book");
                  setSheetOpen(true);
                }}
                aria-label={isDungeon ? "보스 목록 열기" : "도감 열기"}
                title={isDungeon ? "보스 목록" : "도감"}
              >
                {isDungeon ? "👑" : "📖"}
              </button>
              <button
                type="button"
                className={`taerin-field-action is-${fishActive ? "fish" : action.tone}${fishPhase === "bite" ? " is-bite" : ""}`}
                onClick={
                  fishActive
                    ? () => {
                        /* 🎣 입질이면 낚아채기 — 릴 중에는 손을 떼는 순간(pointerup)만 봅니다. */
                        if (fishRef.current.phase === "bite") strikeNow();
                      }
                    : tapAction
                }
                onPointerDown={startHold}
                onPointerUp={stopHold}
                onPointerLeave={stopHold}
                onPointerCancel={stopHold}
                onLostPointerCapture={stopHold}
                onContextMenu={(event) => event.preventDefault()}
                disabled={
                  !hasAvatar || fishWalking || (fishActive && (fishPhase === "casting" || fishPhase === "waiting"))
                }
                title={fishActive ? fishLabel : actionCaption(action, near)}
                aria-label={fishActive ? fishLabel : `${action.label}${near ? ` — ${near.name}` : ""}`}
              >
                <span className="taerin-field-action-emoji" aria-hidden="true">
                  {fishActive ? (fishPhase === "bite" ? "‼️" : "🎣") : action.emoji}
                </span>
                <span className="taerin-field-action-label">
                  {fishWalking ? "이동 중" : fishActive ? fishLabel : action.label}
                </span>
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {zonePickerOpen ? (
        <div className="taerin-craft-backdrop" role="presentation" onClick={() => setZonePickerOpen(false)}>
          <div
            className="taerin-zone-picker"
            role="dialog"
            aria-modal="true"
            aria-label="마을 외곽 구역 고르기"
            onClick={(event) => event.stopPropagation()}
          >
            <h2>🌲 마을 외곽</h2>
            <p>구역마다 나오는 재료가 달라요. 입문 → 중급 → 상급 순서로 넓어집니다.</p>
            <ul>
              {master.zones.map((entry) => (
                <li key={entry.id}>
                  <button
                    type="button"
                    className={entry.id === zoneId ? "is-on" : ""}
                    onClick={() => goZone(entry.id)}
                  >
                    <span className="taerin-zone-emoji" aria-hidden="true">
                      {entry.emoji}
                    </span>
                    <span>
                      <b>{entry.name}</b>
                      <em>
                        {entry.difficulty} · 채집 {entry.nodes.length}곳 · 몬스터 {entry.monsters.length}종
                      </em>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className="taerin-sheet-close" onClick={() => setZonePickerOpen(false)}>
              닫기
            </button>
          </div>
        </div>
      ) : null}

      <TaerinCraftSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        master={master}
        state={state}
        identity={identity}
        onRefresh={() => void refreshState(identity)}
        onToast={showToast}
        onGuide={onGuideTarget}
        initialTab={sheetTab}
        initialItem={detail}
      />

      {/* 🏰 v3.12.0 — 파티 던전: 1~10번 보스 목록 · 드롭 결과 · 보관함/합성 */}
      {isDungeon ? (
        <>
          <TaerinBossList
            open={bossListOpen}
            bosses={bossRows}
            onClose={() => setBossListOpen(false)}
            onGo={goBoss}
          />
          <TaerinDropCard
            info={dropCard}
            onClose={() => setDropCard(null)}
            onOpenBag={() => {
              setDropCard(null);
              setBagOpen(true);
            }}
            onAgain={() => setDropCard(null)}
          />
          <TaerinDungeonBag
            open={bagOpen}
            inventory={dungeonInv}
            onClose={() => setBagOpen(false)}
            onChange={writeDungeonInventory}
            onToast={showToast}
            onMergeResult={(result) => {
              rememberRoomRecord({
                room: "dungeon",
                action: "dungeon",
                items: [],
                where: "던전 합성소",
                note: result.message,
              });
            }}
          />
          <TaerinPartySheet
            open={partySheetOpen}
            onClose={() => setPartySheetOpen(false)}
            identity={identity}
            isAdmin={isAdmin}
            state={party}
            onState={(next) => {
              setParty(next);
              applyPartyView(next);
              if (next?.code) rememberPartyCode(next.code);
            }}
            onToast={showToast}
            initialCode={partyCodeFromLink || readPartyCode()}
          />
          {/* 🧑‍🤝‍🧑 v3.16.0 — 파티원을 눌렀을 때: 파티 맺기 · 귓속말하기 · 친구하기 */}
          <TaerinMemberMenu
            target={memberTarget?.nickname ?? ""}
            isFriend={false}
            partyLabel={inSameParty(party, memberTarget?.nickname ?? "") ? "이미 파티원" : party ? "파티 초대" : "파티 맺기"}
            partyEnabled={!inSameParty(party, memberTarget?.nickname ?? "")}
            friendLabel="친구하기"
            friendEnabled
            busy={memberBusy}
            note={memberNote}
            error={memberError}
            whisper={{
              placeholder: `${memberTarget?.nickname ?? ""} 님에게 귓속말…`,
              onSend: (text) => void memberWhisperNow(text),
            }}
            onClose={() => setMemberTarget(null)}
            onParty={() => void memberPartyNow()}
            onFriend={() => void memberFriendNow()}
          />
        </>
      ) : null}

      {detail ? (
        <div className="taerin-craft-backdrop" role="presentation" onClick={() => setDetail(null)}>
          <div className="taerin-craft-sheet is-detail" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
            <TaerinItemDetail
              itemId={detail}
              master={master}
              counts={counts}
              qty={state?.inventory.find((entry) => entry.id === detail)?.qty}
              onClose={() => setDetail(null)}
              onGuide={onGuideTarget}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}

async function syncWallet(identity: Identity) {
  try {
    const wallet = await fetchWallet(identity);
    setCachedWallet(wallet);
  } catch {
    /* 별 지갑은 다음 화면에서 다시 받습니다 */
  }
}

function saveZone(zone: string) {
  try {
    window.sessionStorage.setItem(ZONE_KEY, zone);
  } catch {
    /* 저장하지 못해도 이번 화면은 그대로 */
  }
}

function readSavedPosition(zone: string): { x: number; z: number } | null {
  try {
    const raw = window.sessionStorage.getItem(`${POS_KEY}:${zone}`);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && typeof (parsed as { x: number }).x === "number") {
      return { x: (parsed as { x: number }).x, z: (parsed as { z: number }).z };
    }
  } catch {
    /* 무시 */
  }
  return null;
}

function savePosition(zone: string, pose: { x: number; z: number }) {
  try {
    window.sessionStorage.setItem(`${POS_KEY}:${zone}`, JSON.stringify({ x: pose.x, z: pose.z }));
  } catch {
    /* 무시 */
  }
}

export default TaerinField;
