/**
 * 🌲 태린이 마을 외곽 — 3D 필드 엔진(숲·돌산·유적).
 *
 * 마을(taerinWorld.ts)과 같은 약속을 씁니다.
 * - 외부 모델(GLB) 없이 기본 도형만, 카메라는 캐릭터 뒤쪽 위에서 360도 회전·핀치 줌.
 * - 노드(나무·광맥·낚시터·상자)에 다가가면 반짝이고, 몬스터는 제자리 근처를 어슬렁거립니다.
 * - `setCooldowns` 로 서버가 알려 준 남은 초를 받아 **다시 캘 수 없는 노드/숨은 몬스터**를 흐리게 그립니다.
 * - `setGuide` 로 목표 핀과 바닥 화살표(공용 `taerinGuide3D`)를 켭니다.
 */

import * as THREE from "three";
import { addOrbit, easeOrbit, type OrbitGoal } from "./taerinInput";
import type { AvatarParts } from "./taerinAvatar";
import { AVATAR_DEFAULT_PARTS } from "./taerinAvatar";
import type { CraftZone, FieldMonster, FieldNode } from "./taerinCraft";
import { FIELD_BOUNDS, FIELD_GATE, FIELD_SPAWN } from "./taerinCraftData";
import type { RoomSpec } from "./taerinRoomData";
import { bandAt, isFishingSlotId } from "./taerinRoomData";
import { DUNGEON_BOSSES, type GearLook, type GearSlot } from "./taerinDungeon";
import {
  DOLL_FIT,
  bindGearToBones,
  boundBoneNames,
  buildBodyParts,
  buildDungeonWeapon,
  buildGloveHand,
  buildGlovesArmor,
  measureBodyFit,
  measureClothFit,
  measureLimbRadii,
  syncGearBones,
  weaponAim,
  type BodyFit,
  type FitAnchors,
} from "./taerinGear3D";
import { ACTION_SECONDS, type FieldActionId, type FieldToolKind } from "./taerinFieldAction";
import { SWING_HIT_AT, swingArmRadians, swingBodyRadians, swingPose } from "./taerinSwing";
import { createSlashArc, type SlashArcState } from "./taerinSlash3D";
import { pickAimTarget, stepInSpot, type AimPick } from "./taerinAim";
import { TOOL_ROLL, TOOL_TILT, buildFieldTool } from "./taerinFieldTools";
import { buildGearWeapon } from "./taerinDefense3D";
import { COMBAT, hpRatio, monsterMaxHp, monsterRawDamage } from "./taerinCombat";
import { createHpBarSprite, type HpBar } from "./taerinCombat3D";
import { createGuide, type Guide3D } from "./taerinGuide3D";
import { isMobileLike, scenePixelRatio } from "./taerinPerf";
import { strideForSpeed } from "./taerinWalkSpeed";
import { aimInHand, mountVrmAvatar, readVrmEnabled, type VrmRig } from "./taerinVrm";
import type { VrmLookState } from "./taerinVrmLook";
/* 🧑‍🤝‍🧑 v3.16.0 — 파티원도 자기 VRM 으로 섭니다. */
import { memberLookKey, mountMemberAvatar, type MemberAvatar } from "./taerinMemberAvatar";
import { REST_VALUES } from "./taerinPoses";
import {
  blobShadow,
  box,
  buildAvatarFigure,
  cone,
  cyl,
  makeDistantHills,
  makeSky,
  makeStars,
  paintSky,
  part,
  mergeParts,
  type Figure,
} from "./taerinWorldArt";

export type FieldHit =
  | { kind: "node"; node: FieldNode }
  | { kind: "monster"; monster: FieldMonster }
  | { kind: "player" }
  /** 🧑‍🤝‍🧑 v3.16.0 — 같은 던전에 서 있는 파티원을 눌렀을 때(파티·귓속말·친구 메뉴) */
  | { kind: "member"; id: string; nickname: string }
  | { kind: "gate" };

export interface NearInfo {
  kind: "node" | "monster";
  id: string;
  name: string;
  emoji: string;
  distance: number;
  readyIn: number;
  /** 몬스터일 때 — 지금 HP / 최대 HP (오른쪽 배지에 보여 줍니다) */
  hp?: number;
  maxHp?: number;
  /** 👑 보스인가 */
  boss?: boolean;
}

/** ⚔️ 한 대 맞은 순간 — 화면이 데미지 숫자·HP 바·보상 흐름을 이어받습니다 */
export interface FieldHitInfo {
  id: string;
  name: string;
  damage: number;
  crit: boolean;
  killed: boolean;
  boss: boolean;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  z: number;
}

/** 💔 몬스터가 나를 때린 순간 — 갑옷 감소는 화면(내 HP)이 계산합니다 */
export interface FieldHurtInfo {
  name: string;
  amount: number;
  boss: boolean;
  x: number;
  y: number;
  z: number;
}

export interface ActionTarget {
  x: number;
  z: number;
  kind: "node" | "monster";
  id: string;
}

/** 🤝 v3.13.0 — 같은 파티 던전에 들어온 파티원 한 명(서버가 내려 준 자리·장비) */
export interface PartyMateView {
  id: string;
  nickname: string;
  x: number;
  z: number;
  yaw?: number;
  walking?: boolean;
  parts: AvatarParts;
  weapon?: GearLook | null;
  armor?: GearLook | null;
  /** ⚔️ v3.14.0 — 방어구 4부위(상의·하의·장갑·신발) */
  body?: BodyGearView | null;
  /** 공격한 시각(서버 epoch ms) — 값이 바뀌면 한 번 휘두릅니다 */
  attackAt?: number;
}

/** 방어구 4부위 외형 값 — 화면이 `setBodyGear` 로 넘깁니다 */
export interface BodyGearView {
  top?: GearLook | null;
  bottom?: GearLook | null;
  gloves?: GearLook | null;
  shoes?: GearLook | null;
}

export interface TaerinField {
  frame: (dt: number) => void;
  resize: (width: number, height: number) => void;
  setMoveIntent: (right: number, forward: number) => void;
  /** 🎯 v3.9.5 — 검사(E2E)용: 그 자리에 딱 서기(관성까지 0으로) */
  stop: () => void;
  /** 🕹️ v3.9.4 — 지금 이동 입력·시점 각도(데드존·회전 한계 검사용) */
  touchState: () => {
    intent: { right: number; forward: number };
    magnitude: number;
    yaw: number;
    pitch: number;
    zoom: number;
  };
  orbit: (dx: number, dy: number) => void;
  resetOrbit: () => void;
  zoomBy: (factor: number) => void;
  playerPose: () => { x: number; z: number; heading: number; walking: boolean };
  walkTo: (x: number, z: number) => void;
  hitTest: (ndcX: number, ndcY: number) => FieldHit | null;
  near: () => NearInfo | null;
  /** 🎯 v3.9.5 — 정면 ±60° 부채꼴 안에서 지금 때릴 수 있는 가장 가까운 대상(자동 조준) */
  assistTarget: () => AimPick | null;
  /** 🎯 v3.9.5 — 타격 연출 상태(검사용): 히트 스톱·카메라 흔들림·보정 횟수 */
  fxState: () => { hitStop: number; lastHitStop: number; shake: number; sparks: number; assists: number };
  /** 🌙 v3.17.0 — 3D 반달 검기 상태(검사용) */
  slashArcState: () => SlashArcState;
  setCooldowns: (map: Record<string, number>) => void;
  setGuide: (target: { x: number; z: number } | null) => void;
  guideDistance: () => number;
  guideArrived: () => boolean;
  /** 오른손 도구 갈아 끼우기 — 주변 대상에 따라 화면이 부릅니다 */
  setTool: (kind: FieldToolKind) => void;
  /** 한 번의 3D 동작(휘두르기·내려찍기·낚시 당기기) — 팔·몸통·도구가 함께 움직입니다 */
  action: (id: FieldActionId, target?: ActionTarget | null) => void;
  /** 동작이 아직 재생 중인지 */
  acting: () => boolean;
  /** ⚔️ 무기에 따른 한 방 피해 — 장비를 바꾸면 화면이 다시 알려 줍니다 */
  setAttack: (attack: number) => void;
  /** 🎯 v3.17.0 — 치명타 확률(0~1)을 바로 갈아 끼웁니다(유물·세트가 바뀔 때) */
  setCritChance: (chance: number) => void;
  /** ⚔️ v3.13.0 — 장착한 던전 무기를 손의 3D 무기로 **바로** 갈아 끼웁니다(없으면 기본 칼). */
  setWeaponGear: (look: GearLook | null) => void;
  /** 🛡️ v3.13.0 — 던전 방어구를 몸에 덧입힙니다(없으면 원래 옷 그대로). */
  setArmorGear: (look: GearLook | null) => void;
  /**
   * ⚔️ v3.14.0 — **방어구 4부위**를 한 번에 갈아입힙니다(상의·하의·장갑·신발).
   * 몸을 재어(`BodyFit`) 정확한 높이에 붙입니다.
   */
  setBodyGear: (looks: BodyGearView | null) => void;
  /** 🧍 v3.14.0 — 검사용: 지금 잰 몸 치수(파츠가 이 위에 붙습니다) */
  bodyFit: () => BodyFit | null;
  /**
   * ⚔️ v3.13.0 — 검사용: 지금 손·몸에 붙어 있는 장비 외형 상태.
   * "무기를 착용하면 3D 에 실제로 나타나는가"를 숫자로 확인합니다.
   */
  gearState: () => {
    weapon: { baseId: string; level: number; shape: string; pieces: number; visible: boolean; aim?: { x: number; y: number; z: number } } | null;
    armor: { baseId: string; level: number; shape: string; pieces: number; attached: string } | null;
    parts: {
      slot: string;
      baseId: string;
      pieces: number;
      anchor: { minY: number; maxY: number; centerY: number };
      extra?: unknown;
    }[];
    fit: BodyFit | null;
  };
  /** 🤝 v3.13.0 — 파티원들의 3D 아바타(착용 장비·공격 모션 포함)를 이 방에 세웁니다. */
  setPartyMates: (mates: PartyMateView[]) => void;
  /** 🤝 검사용 — 지금 방에 서 있는 파티원 수·이름 */
  partyMates: () => { id: string; nickname: string; weapon: string | null; armor: string | null }[];
  /**
   * 🤝 v3.13.0 — **보스 HP 를 서버가 정하는 방**(2인 이상 파티)으로 바꿉니다.
   * 켜면 내 타격은 HP 를 깎기만 하고 **죽이지는 않습니다** — 서버가 보낸 HP(`applyBossHp`)로만 쓰러집니다.
   */
  setServerBossAuthority: (on: boolean) => void;
  /** 🤝 v3.13.0 — 서버가 정한 보스 HP 를 그대로 반영(0 이면 쓰러짐, 다시 살아나면 리젠). */
  applyBossHp: (id: string, hp: number) => void;
  /** 💔 기절·무적 중에는 몬스터가 때리지 않습니다 */
  setVulnerable: (on: boolean) => void;
  /** 3D 자리 → 화면 px — 맞은 자리에 데미지 숫자를 띄울 때 */
  screenOf: (x: number, y: number, z: number) => { x: number; y: number; visible: boolean };
  /** 서버가 사냥을 거절했을 때 — 쓰러진 몬스터를 조금 살려 둡니다 */
  reviveMonster: (id: string) => void;
  /** 👑 지금 이 구역의 보스 id (없으면 null) */
  bossId: () => string | null;
  /** 👑 v3.11.0 — 보스가 다시 나오기까지 남은 초(보스가 살아 있으면 0) */
  bossReadyIn: () => number;
  /** 🏞️ v3.11.0 — 지금 서 있는 존(사냥터 방). 방이 아니면 null */
  bandInfo: () => { id: string; label: string; short: string; emoji: string; note: string } | null;
  /** 🎣 v3.11.0 — 강가 낚시 자리(좌표 분리·NPC 여부) — 검사·HUD용 */
  fishingState: () => {
    slots: { id: string; no: number; x: number; z: number; angler: boolean }[];
    near: string | null;
    /** 🎣 v3.12.0 — 낚시 자리로 걸어가는 중인지 / 도착했는지 */
    walking: boolean;
    arrived: boolean;
    /** 지금 내가 서 있는 자리 */
    me: { x: number; z: number };
    /** 낚시 모션(`none`·`cast`·`wait`·`reel`) */
    pose: string;
  };
  /**
   * 🎣 v3.12.0 — **낚시 자리로 실제로 걸어가서 자리를 잡습니다.**
   * 제자리에서 찌만 던지던 버그를 고치는 자리 — 도착하면 `onFishingArrive` 를 부릅니다.
   * `null` 을 넘기면 걸어가던 것을 멈춥니다.
   */
  fishTo: (spot: { id: string; x: number; z: number } | null) => void;
  /** 🎣 낚시 모션 — 화면이 강 상태(casting·waiting·reeling)에 맞춰 바꿉니다. */
  setFishingPose: (pose: "none" | "cast" | "wait" | "reel") => void;
  /** 몬스터 한 마리의 남은 리스폰(초) — 던전 보스 목록이 씁니다. */
  monsterReadyIn: (id: string) => number;
  /** 🏞️ v3.12.0 — 방에 세운 3D 팻말 글자들(검사용: 존 1/2/3 표지판 확인) */
  roomSigns: () => string[];
  /** 🏞️ v3.12.0 — 바닥에 겹쳐 그린 메쉬 수(0 이어야 반짝임이 없습니다) */
  floorPatches: () => number;
  /** 🧪 v3.17.1 QA 임시 — 장식물 자리 덤프 */
  debugProps: () => { kind: string; x: number; z: number; h: number }[];
  /** 몬스터 한 마리의 지금 HP (x·z 는 어슬렁거리는 **실제** 자리) */
  monsterState: (id: string) => { hp: number; maxHp: number; boss: boolean; x: number; z: number } | null;
  /** 🎯 v3.9.5 — 채집 노드의 남은 쿨타임(초) — 검사용 */
  nodeReadyIn: (id: string) => number;
  /**
   * 채집·사냥 성공 — 대상이 쓰러지거나 쏙 사라지고(나무는 그루터기만),
   * 드롭 아이템이 바닥에 톡 떨어진 뒤 아바타 몸으로 빨려 들어옵니다.
   */
  harvest: (kind: "node" | "monster", id: string, drops?: LootDrop[]) => void;
  /** 마을 문에 닿았는지 — 화면이 마을로 돌려보냅니다 */
  atGate: () => boolean;
  /** 💔 기절했을 때 — 문 앞 안전지대로 순간이동 */
  teleport: (x: number, z: number) => void;
  /** 🧍 v3.9.1 — VRM 검사용 상태(서 있는지·보는 방향·발·손·도구 방향) */
  /** ⚔️ v3.9.3 — 검사용: 다음 프레임부터 팔 각도 최소·최대를 다시 잽니다 */
  resetArmPeak: () => void;
  probeArm: (rad: number) => unknown;
  /** 🧪 v3.16.1 — 검사용: 칼질을 진행률(0~1)에 멈춰 중간 프레임을 캡처합니다(null = 해제). */
  freezeSwing: (progress: number | null) => unknown;
  /** 🧪 v3.16.1 — 검사용: 아바타 몸을 가려 갑옷만 봅니다. */
  armorOnly: (hidden: boolean) => unknown;
  /** 🧪 v3.16.1 — 검사용: 아바타 안 메쉬 이름 목록 */
  avatarNames: () => string[];
  vrmState: () => {
    ready: boolean;
    facing: { x: number; z: number } | null;
    foot: { minY: number } | null;
    hands: { left: { x: number; y: number; z: number }; right: { x: number; y: number; z: number } } | null;
    toolAim: { x: number; y: number; z: number } | null;
    bodyVisible: boolean;
    /** 👕 v3.9.6 — 지금 입은 옷(그림 map 포함) — 옷이 유지되는지 검사합니다 */
    look: VrmLookState | null;
    /** ⚔️ v3.9.3 — 두 팔이 몸 앞(+)/뒤(-) 몇 도인지(휘두르기 검사) */
    armRaise: { left: number; right: number } | null;
    /** ⚔️ v3.9.3 — 검사용: 프레임마다 잰 팔 각도의 최소·최대 (resetArmPeak 로 초기화) */
    armPeak: { min: number; max: number } | null;
    /** ⚔️ v3.9.3 — VRM 에 넘긴 동작 값(검사용) */
    actionSent: { armX: number; playing: boolean } | null;
  };
  dispose: () => void;
}

/** 화면이 넘겨 주는 드롭 한 줄(서버 `GrantEntry` 와 같은 재료) */
export interface LootDrop {
  item: string;
  qty: number;
  rare?: boolean;
}

export interface FieldOptions {
  canvas: HTMLCanvasElement;
  zone: CraftZone;
  avatar: AvatarParts;
  reducedMotion?: boolean;
  startAt?: { x: number; z: number } | null;
  onContextLost?: () => void;
  /** 드롭 하나가 몸으로 빨려 들어올 때마다 — 가방 아이콘을 반짝이게 합니다 */
  onLoot?: (entry: { item: string; qty: number; rare: boolean }) => void;
  /**
   * 🗡️ 검은별 교환소에서 바꾼 무기 — 필드에서도 **손에 그 무기**가 보입니다(v3.2.0).
   * `sword` 면 기본 칼, `greatsword`·`thunder` 면 교환소 무기.
   */
  weapon?: "sword" | "greatsword" | "thunder";
  /** ⚔️ 무기에 따른 한 방 피해(없으면 기본검) */
  attack?: number;
  /** 🎯 v3.17.0 — 치명타 확률(0~1). 세트·유물·보유 효과가 더해진 값(없으면 20%) */
  critChance?: number;
  /**
   * ⚔️ v3.13.0 — **던전 보관함에서 장착한 무기**의 3D 외형(전투 방에서만 넘깁니다).
   * 넘기면 손에 그 무기(검·도끼·창·대검·성검)가 등급 색·광채 그대로 보입니다.
   */
  weaponGear?: GearLook | null;
  /** 🛡️ v3.13.0 / v3.14.0 — 던전 방어구의 3D 외형(상의) — 전투 방에서만. `bodyGear` 를 쓰는 것이 정석입니다. */
  armorGear?: GearLook | null;
  /** ⚔️ v3.14.0 — 방어구 4부위(상의·하의·장갑·신발)의 3D 외형 — 전투 방에서만 */
  bodyGear?: BodyGearView | null;
  /** ⚔️ 몬스터를 한 대 맞혔을 때 — 화면이 데미지 숫자·처치 보상을 이어받습니다 */
  onMonsterHit?: (info: FieldHitInfo) => void;
  /** 💔 몬스터가 나를 때렸을 때 — 화면이 내 HP를 깎습니다 */
  onPlayerHurt?: (info: FieldHurtInfo) => void;
  /**
   * 🧍 v3.9.1 — VRM 고급 아바타(기본: 기기 설정). 마을·내 집·건물 안·낚시터와 **같은 사람**이 서고,
   * 꾸민 머리색·옷·소품이 그대로 나옵니다. 로드 실패 때만 로폴리 인형으로 내려갑니다.
   */
  vrm?: boolean;
  /**
   * 🏞️ v3.11.0 — 마을과 분리된 **방**(사냥터 · 채집낚시)이면 그 지도.
   * 넘기면 구역 하나짜리 좁은 필드 대신 방의 넓은 자리·존·강가 낚시 자리를 씁니다.
   * (방의 `zone` 도 그대로 함께 넘깁니다 — 노드·몬스터는 그 안에 있습니다.)
   */
  room?: RoomSpec | null;
  /** 🎣 v3.12.0 — 낚시 자리로 걸어가 **도착한 순간** 화면에 알립니다(그때 찌를 던집니다). */
  onFishingArrive?: (slotId: string) => void;
}

/**
 * 🧍 v3.16.1 — 방어구를 붙일 뼈 이름(몸 좌표를 재고 파츠를 매다는 데 함께 씁니다).
 * VRM 사람 뼈 이름(`taerinVrm` 의 `BONE_ALIASES`)과 같은 이름입니다.
 */
const RIG_BONE_NAMES = [
  "hips",
  "spine",
  "chest",
  "upperChest",
  "neck",
  "head",
  "leftShoulder",
  "rightShoulder",
  "leftUpperArm",
  "rightUpperArm",
  "leftLowerArm",
  "rightLowerArm",
  "leftHand",
  "rightHand",
  "leftUpperLeg",
  "rightUpperLeg",
  "leftLowerLeg",
  "rightLowerLeg",
  "leftFoot",
  "rightFoot",
  "leftToes",
  "rightToes",
] as const;

const ORBIT_DEFAULT_PITCH = 0.37;
/**
 * 🕹️ v3.9.4 — 외곽 필드도 위아래 시점에 상·하한을 둡니다.
 * 하한 0.08(4.6°)은 카메라가 눈높이까지 내려와 나무·바위 뒤가 가렸습니다 → 0.15(8.6°).
 * 상한 1.12 → 1.08 — 거의 수직으로 내려다보는 각도는 캐릭터가 점처럼 보여 뺐습니다.
 */
const ORBIT_MIN_PITCH = 0.15;
const ORBIT_MAX_PITCH = 1.08;
const ORBIT_DIST = { portrait: 19.0, wide: 17.5 };
/**
 * 기본 카메라 배율 — 2026-12-12 사용자 피드백: "아바타가 행동하는 게 안 보인다".
 * 폰(세로)은 19 → 약 9.1, PC 는 17.5 → 약 9.6 으로 가까이서 본 상태로 시작합니다.
 * (손에 듬 도구·팔 스윙이 화면에서 보여야 연출이 의미가 있습니다. 0.4~1.6 사이에서 줌 가능)
 */
const ORBIT_START_ZOOM = { portrait: 0.48, wide: 0.55 };
const CAMERA_LOOK_HEIGHT = 1.45;
const CAMERA_LEAD = 4.2;
const WALK_SPEED = 4.6;
const NEAR_NODE = 2.6;
// 몬스터는 반경 1.6m 를 어슬렁거리므로, 3.4 로 두면 곁에 서 있어도 버튼이 깜빡였습니다.
const NEAR_MONSTER = 4.4;
/** 🎯 몬스터가 나를 알아채고 다가오는 거리 */
const AGGRO_RADIUS = 4.2;
/** 몬스터가 제자리에서 따라올 수 있는 최대 거리(필드를 벗어나지 않게) */
const LEASH_MONSTER = 3.4;

function clampField(
  x: number,
  z: number,
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number } = FIELD_BOUNDS,
): { x: number; z: number } {
  return {
    x: Math.min(bounds.maxX, Math.max(bounds.minX, x)),
    z: Math.min(bounds.maxZ, Math.max(bounds.minZ, z)),
  };
}

/** 캔버스에 이모지를 그려 3D 스프라이트로 — 노드·몬스터 위의 작은 이름표. */
function makeEmojiSprite(text: string, size = 0.72): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 96, 96);
    ctx.font = "64px 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 48, 52);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(size, size, 1);
  return sprite;
}

/**
 * 🏞️ v3.11.0 — 존 경계 팻말용 글자 스프라이트(`존 2 · 중급 구역`).
 * 3D 안에서 글자를 읽을 수 있게 둥근 판을 깔고 이모지·글자를 함께 그립니다.
 * 🪧 v3.17.1 — 만든 팻말은 `SIGN_SPRITES` 에 적어 두어, 카메라에서 가까워지면
 * 화면을 가리지 않게 자동으로 작아집니다(`updateDecor` 의 팻말 거리 제한).
 */
const SIGN_SPRITES = new WeakSet<THREE.Sprite>();

function makeSignSprite(text: string, accent = "#ffffff"): THREE.Sprite {
  const width = 512;
  const height = 160;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, width, height);
    const radius = 44;
    ctx.fillStyle = "rgba(38, 32, 52, 0.78)";
    ctx.beginPath();
    ctx.moveTo(radius, 12);
    ctx.lineTo(width - radius, 12);
    ctx.quadraticCurveTo(width - 12, 12, width - 12, 12 + radius);
    ctx.lineTo(width - 12, height - 12 - radius);
    ctx.quadraticCurveTo(width - 12, height - 12, width - 12 - radius, height - 12);
    ctx.lineTo(radius, height - 12);
    ctx.quadraticCurveTo(12, height - 12, 12, height - 12 - radius);
    ctx.lineTo(12, 12 + radius);
    ctx.quadraticCurveTo(12, 12, radius, 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 58px 'Apple SD Gothic Neo', 'Noto Sans KR', 'Malgun Gothic', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, width / 2, height / 2 + 2, width - 44);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  /* 🪧 실제 팻말 크기(약 2.8m) — 8m 앞에서도 화면을 가리지 않습니다. */
  sprite.scale.set(2.8, 0.9, 1);
  SIGN_SPRITES.add(sprite);
  return sprite;
}

function oreColor(node: FieldNode): string {
  const first = node.drops[0]?.item ?? "stone";
  const table: Record<string, string> = {
    "iron-ore": "#8d5a4a",
    "copper-ore": "#d9843c",
    quartz: "#bfe7ff",
    "gold-ore": "#ffcf4d",
    scrap: "#8a7d6b",
    "magic-crystal": "#b388ff",
    stone: "#9a958c",
    log: "#8a5a34",
    fish: "#7fc8f0",
    fiber: "#7fbb62",
    berry: "#e05b74",
  };
  return table[first] ?? "#9a958c";
}

function buildNodeProp(node: FieldNode): THREE.Group {
  const group = new THREE.Group();
  // 몸통(나무·바위·덤불)은 따로 묶습니다 — 채집하면 이 묶음만 쓰러지거나 줄어들고,
  // 바닥 링·이름표는 그대로 남아 다시 자랄 자리를 알려 줍니다.
  const body = new THREE.Group();
  group.add(body);
  group.userData.body = body;
  const shadow = (radius: number, opacity: number) => {
    const mesh = blobShadow(radius, opacity);
    group.add(mesh);
    group.userData.shadow = mesh;
  };
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.055, 6, 32),
    new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.5 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.05;
  group.add(ring);
  group.userData.ring = ring;

  if (node.tool === "axe") {
    body.add(mergeParts([cyl(0.24, 0.32, 1.5, "#8a5a34", { y: 0.75 }, 8)], { flat: true }));
    body.add(
      mergeParts(
        [
          cone(1.15, 1.5, "#4f9a52", { y: 2.1 }, 9),
          cone(0.92, 1.25, "#67b96a", { y: 2.75 }, 9),
          cone(0.62, 1.0, "#8ed58a", { y: 3.3 }, 9),
        ],
        { flat: true },
      ),
    );
    shadow(0.9, 0.8);
  } else if (node.tool === "rod") {
    // 낚시터 — 작은 나무 부두 + 물결 링 + 찌
    body.add(
      mergeParts(
        [
          box(1.6, 0.12, 0.8, "#b98a5c", { y: 0.12 }),
          box(0.12, 0.5, 0.12, "#8a5a34", { x: -0.7, y: 0.3, z: -0.3 }),
          box(0.12, 0.5, 0.12, "#8a5a34", { x: 0.7, y: 0.3, z: -0.3 }),
          box(0.06, 0.9, 0.06, "#d8c39a", { x: 0.6, y: 0.6, z: 0.25 }),
        ],
        { flat: true },
      ),
    );
    const ripple = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1.35, 32),
      new THREE.MeshBasicMaterial({ color: "#bfe7ff", transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
    );
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.set(0, 0.02, 0.9);
    group.add(ripple);
    group.userData.ripple = ripple;
  } else if (node.tool === "hand") {
    // 덤불·상자 — 초록 덤불 또는 나무 상자
    if (node.id.includes("chest")) {
      body.add(
        mergeParts(
          [
            box(1.1, 0.7, 0.8, "#9d6b3f", { y: 0.35 }),
            box(1.16, 0.18, 0.86, "#c08a52", { y: 0.78 }),
            box(0.16, 0.24, 0.06, "#ffcf4d", { y: 0.5, z: 0.42 }),
          ],
          { flat: true },
        ),
      );
    } else {
      body.add(
        mergeParts(
          [
            part(new THREE.SphereGeometry(0.62, 10, 8), "#5a9e4c", { y: 0.5, x: -0.35 }),
            part(new THREE.SphereGeometry(0.55, 10, 8), "#6fb85b", { y: 0.62, x: 0.32, z: 0.12 }),
            part(new THREE.SphereGeometry(0.42, 10, 8), "#8ed58a", { y: 0.82, x: 0.02, z: -0.28 }),
            part(new THREE.SphereGeometry(0.1, 6, 6), "#ff8fa3", { y: 0.9, x: -0.42, z: 0.3 }),
            part(new THREE.SphereGeometry(0.09, 6, 6), "#ffd166", { y: 1.0, x: 0.3, z: 0.02 }),
          ],
          { flat: true },
        ),
      );
    }
    shadow(0.7, 0.55);
  } else {
    // 광맥·바위·수정 — 결정 덩어리
    const color = oreColor(node);
    const pieces: ReturnType<typeof part>[] = [];
    const spots = [
      [-0.45, 0.42, 0.1, 0.62],
      [0.3, 0.5, -0.18, 0.74],
      [0.02, 0.86, 0.24, 0.52],
      [-0.18, 0.3, 0.5, 0.5],
    ];
    for (const [x, y, z, radius] of spots) {
      pieces.push(
        part(new THREE.DodecahedronGeometry(radius, 0), color, {
          x: x as number,
          y: y as number,
          z: z as number,
          ry: (x as number) * 2,
          sx: 1,
          sy: 1.2,
        }),
      );
    }
    pieces.push(part(new THREE.DodecahedronGeometry(0.55, 0), "#7d786f", { y: 0.2, z: -0.3 }));
    body.add(mergeParts(pieces, { flat: true }));
    // 반짝이는 조각
    const sparkle = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16),
      new THREE.MeshBasicMaterial({ color: "#fff6c9" }),
    );
    sparkle.position.set(0.4, 1.35, 0.1);
    group.add(sparkle);
    group.userData.sparkle = sparkle;
    shadow(0.95, 0.8);
  }
  const label = makeEmojiSprite(node.emoji, 0.78);
  label.position.set(0, node.tool === "axe" ? 3.9 : 1.9, 0);
  group.add(label);
  group.userData.label = label;
  return group;
}

/**
 * 몬스터 크기 — 아바타(약 1.7m)와 마을 스케일에 맞춥니다(v3.5.0).
 * 2026-12-13 사용자 피드백: "몬스터가 너무 크고 두 마리뿐이다".
 * 생김새마다 몸집이 달라서 하나의 배율로 묶으면 큰 것만 도드라집니다.
 */
/**
 * 🏰 v3.12.0 — 생김새별 **머리끝 높이**(모델 로컬 단위).
 * 보스의 왕관·이모지·HP 게이지를 이 높이 위에 올려야 슬라임 왕처럼 낮은 보스에서도
 * 왕관이 저 하늘에 떠 보이지 않습니다.
 */
export const FIELD_MONSTER_TOP: Record<string, number> = {
  slime: 1.05,
  squirrel: 1.5,
  golem: 1.95,
  bat: 1.5,
  guardian: 2.1,
  spark: 1.7,
  boss: 2.95,
};

export const FIELD_MONSTER_SCALE: Record<string, number> = {
  slime: 0.84,
  squirrel: 0.9,
  golem: 0.62,
  bat: 0.92,
  guardian: 0.66,
  spark: 0.88,
};

function buildMonster(look: string): THREE.Group {
  const group = new THREE.Group();
  switch (look) {
    case "slime": {
      group.add(mergeParts([part(new THREE.SphereGeometry(0.62, 12, 10), "#7fd86a", { y: 0.5, sy: 0.8 })], { flat: true }));
      group.add(mergeParts([
        part(new THREE.SphereGeometry(0.12, 8, 8), "#ffffff", { y: 0.62, x: -0.2, z: 0.5 }),
        part(new THREE.SphereGeometry(0.12, 8, 8), "#ffffff", { y: 0.62, x: 0.2, z: 0.5 }),
        part(new THREE.SphereGeometry(0.055, 6, 6), "#243018", { y: 0.62, x: -0.2, z: 0.6 }),
        part(new THREE.SphereGeometry(0.055, 6, 6), "#243018", { y: 0.62, x: 0.2, z: 0.6 }),
      ]));
      break;
    }
    case "squirrel": {
      group.add(mergeParts([
        part(new THREE.SphereGeometry(0.38, 10, 8), "#b98052", { y: 0.55, sy: 1.15 }),
        part(new THREE.SphereGeometry(0.28, 10, 8), "#d6a06a", { y: 0.95, z: 0.16 }),
        cone(0.18, 0.5, "#b98052", { y: 1.18, x: -0.16, z: 0.1 }),
        cone(0.18, 0.5, "#b98052", { y: 1.18, x: 0.16, z: 0.1 }),
        part(new THREE.SphereGeometry(0.3, 10, 8), "#c98f5c", { y: 0.95, z: -0.42, sy: 1.5 }),
        part(new THREE.SphereGeometry(0.06, 6, 6), "#2a1c12", { y: 0.99, x: -0.1, z: 0.36 }),
        part(new THREE.SphereGeometry(0.06, 6, 6), "#2a1c12", { y: 0.99, x: 0.1, z: 0.36 }),
      ], { flat: true }));
      break;
    }
    case "golem": {
      group.add(mergeParts([
        box(0.86, 0.8, 0.66, "#8f8b83", { y: 0.75 }),
        box(0.56, 0.5, 0.5, "#a5a199", { y: 1.4 }),
        box(0.26, 0.24, 0.26, "#6f6b63", { y: 0.32, x: -0.36 }),
        box(0.26, 0.24, 0.26, "#6f6b63", { y: 0.32, x: 0.36 }),
        box(0.2, 0.6, 0.2, "#7d7a72", { y: 0.9, x: -0.58 }),
        box(0.2, 0.6, 0.2, "#7d7a72", { y: 0.9, x: 0.58 }),
      ], { flat: true }));
      group.add(mergeParts([
        part(new THREE.SphereGeometry(0.07, 6, 6), "#9ff5ff", { y: 1.45, x: -0.13, z: 0.26 }),
        part(new THREE.SphereGeometry(0.07, 6, 6), "#9ff5ff", { y: 1.45, x: 0.13, z: 0.26 }),
      ]));
      break;
    }
    case "bat": {
      group.add(mergeParts([
        part(new THREE.SphereGeometry(0.34, 10, 8), "#4b4459", { y: 1.1 }),
        cone(0.16, 0.34, "#4b4459", { y: 1.4, x: -0.16 }),
        cone(0.16, 0.34, "#4b4459", { y: 1.4, x: 0.16 }),
        part(new THREE.ConeGeometry(0.5, 0.12, 3), "#6a5f7f", { x: -0.6, y: 1.15, rz: Math.PI / 2 }),
        part(new THREE.ConeGeometry(0.5, 0.12, 3), "#6a5f7f", { x: 0.6, y: 1.15, rz: -Math.PI / 2 }),
        part(new THREE.SphereGeometry(0.06, 6, 6), "#ffd166", { y: 1.14, x: -0.1, z: 0.3 }),
        part(new THREE.SphereGeometry(0.06, 6, 6), "#ffd166", { y: 1.14, x: 0.1, z: 0.3 }),
      ], { flat: true }));
      break;
    }
    case "boss": {
      /* 👑 어둠의 대수호자 — 두꺼운 갑옷 몸통·뿔·보랏빛 눈·어깨 망토.
         (기존 수호자와 확실히 달라 보이게 — 사냥터 방 맨 끝의 한 마리) */
      group.add(mergeParts([
        box(1.15, 1.2, 0.85, "#4a3a68", { y: 1.05 }),
        box(0.78, 0.66, 0.66, "#5a477d", { y: 1.98 }),
        box(0.9, 0.16, 0.16, "#d8c7f0", { y: 2.2 }),
        cone(0.2, 0.62, "#3a2d52", { x: -0.32, y: 2.42, ry: 0.2, rz: 0.28 }),
        cone(0.2, 0.62, "#3a2d52", { x: 0.32, y: 2.42, ry: -0.2, rz: -0.28 }),
        box(0.3, 0.9, 0.32, "#3a2d52", { x: -0.72, y: 0.45 }),
        box(0.3, 0.9, 0.32, "#3a2d52", { x: 0.72, y: 0.45 }),
        box(0.34, 0.24, 0.66, "#6b5590", { x: -0.78, y: 1.68 }),
        box(0.34, 0.24, 0.66, "#6b5590", { x: 0.78, y: 1.68 }),
        /* 가슴 판금 — 어두운 실루엣 속에서도 몸이 보이게 */
        box(0.62, 0.36, 0.12, "#7a63a8", { y: 1.28, z: 0.44 }),
      ], { flat: true }));
      group.add(mergeParts([
        part(new THREE.ConeGeometry(1.15, 1.7, 9), "#3d3157", { y: 1.0, z: -0.16, rx: Math.PI }),
      ], { flat: true }));
      group.add(mergeParts([
        part(new THREE.SphereGeometry(0.1, 7, 6), "#c9a7ff", { x: -0.17, y: 2.02, z: 0.34 }),
        part(new THREE.SphereGeometry(0.1, 7, 6), "#c9a7ff", { x: 0.17, y: 2.02, z: 0.34 }),
        part(new THREE.OctahedronGeometry(0.16), "#b388ff", { y: 2.62 }),
      ], { glow: true }));
      break;
    }
    case "guardian": {
      group.add(mergeParts([
        box(0.7, 0.9, 0.55, "#7c6b9c", { y: 0.95 }),
        box(0.5, 0.44, 0.46, "#9a86bd", { y: 1.6 }),
        box(0.72, 0.14, 0.14, "#d8c7f0", { y: 1.86 }),
        part(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 16), "#d8c7f0", { x: -0.62, y: 1.05, rz: Math.PI / 2 }),
      ], { flat: true }));
      group.add(mergeParts([
        part(new THREE.SphereGeometry(0.07, 6, 6), "#ffd166", { y: 1.62, x: -0.11, z: 0.24 }),
        part(new THREE.SphereGeometry(0.07, 6, 6), "#ffd166", { y: 1.62, x: 0.11, z: 0.24 }),
      ]));
      break;
    }
    default: {
      // spark — 번개 정령
      const core = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.4, 1),
        new THREE.MeshBasicMaterial({ color: "#ffe066" }),
      );
      core.position.y = 1.15;
      group.add(core);
      group.add(mergeParts([
        cone(0.16, 0.5, "#fff3a8", { y: 1.15, x: -0.5, rz: 0.9 }),
        cone(0.16, 0.5, "#fff3a8", { y: 1.15, x: 0.5, rz: -0.9 }),
        cone(0.12, 0.4, "#fff3a8", { y: 1.55, rz: 0.1 }),
      ]));
      group.userData.core = core;
      break;
    }
  }
  group.add(blobShadow(0.55, 0.6));
  /*
   * 밤에도 몬스터가 묻히지 않게 살짝 자체 발광 — 다만 이 재질은 **정점 색(vertexColors)** 이라
   * `material.color` 가 흰색입니다. 그대로 0.24 를 곱하면 모든 몬스터가 회색으로 뜨고(특히 큰 보스),
   * 정점 색을 덮어 버립니다. 정점 색 재질은 발광을 **0** 으로 둡니다(색은 정점이 이미 말합니다).
   * (2026-12-15 — 보스가 회색 상자처럼 보이던 원인)
   */
  group.traverse((node) => {
    const mesh = node as THREE.Mesh;
    const material = mesh.material as THREE.MeshLambertMaterial | undefined;
    if (!material || Array.isArray(material) || !material.emissive || !material.color) return;
    if (material.vertexColors) material.emissive.setScalar(0);
    else material.emissive.copy(material.color).multiplyScalar(0.24);
  });
  return group;
}

export function createTaerinField(options: FieldOptions): TaerinField {
  const { canvas, zone, avatar, reducedMotion = false } = options;
  /* 🏞️ v3.11.0 — 방(사냥터·채집낚시)이면 그 방의 넓은 지도·존·강가를 씁니다. */
  const room = options.room ?? null;
  const bounds = room?.bounds ?? FIELD_BOUNDS;
  const gateSpot = room?.gate ?? FIELD_GATE;
  const spawnSpot = room?.spawn ?? FIELD_SPAWN;
  const theme = room ? room.id : zone.id;
  const clamp = (x: number, z: number) => clampField(x, z, bounds);
  const weaponLook = options.weapon ?? "sword";
  /* ⚔️ v3.13.0 / v3.14.0 — 던전 보관함 장비 외형(전투 방에서만 넘어옵니다). */
  let weaponGear: GearLook | null = options.weaponGear ?? null;
  let bodyGear: BodyGearView = { ...(options.bodyGear ?? {}) };
  if (!bodyGear.top && options.armorGear) bodyGear.top = options.armorGear;
  let armorGear: GearLook | null = bodyGear.top ?? null;
  /** 부위별로 몸에 붙은 파츠 묶음 — 몸을 다시 잴 때(VRM 도착·배율 변경) 모두 다시 만듭니다. */
  const bodyMeshes = new Map<GearSlot, THREE.Group>();
  /** 장갑 — VRM 은 양손 뼈에 따로 붙여 두 개입니다(휘두를 때 손과 같이 움직임) */
  const gloveMeshes: THREE.Group[] = [];
  /** 몸 치수 — VRM 뼈를 재어 채우고, 뼈를 못 읽으면 인형 비율 */
  let fit: BodyFit = DOLL_FIT;
  const onLoot = options.onLoot;
  const onMonsterHit = options.onMonsterHit;
  const onPlayerHurt = options.onPlayerHurt;
  /** 🎣 v3.12.0 — 낙시 자리 도착 알림 */
  const onFishingArrive = options.onFishingArrive;
  /** ⚔️ 무기에 따른 한 방 피해 — 화면이 `setAttack` 으로 바꿉니다 */
  let attackPower = Math.max(1, options.attack ?? COMBAT.baseAttack);
  /* 🎯 v3.17.0 — 세트·유물·보유 효과가 더한 치명타 확률(기본 20%) */
  let critChance = Math.min(1, Math.max(0, options.critChance ?? COMBAT.critChance));
  /** 💔 기절·무적 중에는 몬스터가 때리지 않습니다 */
  let vulnerable = true;
  /** 🤝 v3.13.0 — 2인 이상 파티에서는 **보스 HP 를 서버가 정합니다**(내 타격은 깎기만). */
  let serverBoss = false;
  /** 여러 몬스터가 한꺼번에 때려 HP가 순식간에 녹지 않도록 — 한 대 맞은 뒤 이만큼 쉽니다 */
  let hurtCool = 0;
  /* ⚡ v3.9.0 — 폰은 pixelRatio 상한 1.5, MSAA 끔(몬스터 여럿이어도 끊기지 않게). */
  const mobile = isMobileLike();
  const ratio = scenePixelRatio(window.devicePixelRatio || 1, mobile);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile && ratio < 1.5, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(ratio);
  renderer.setSize(canvas.clientWidth || 390, canvas.clientHeight || 844, false);
  let viewWidth = canvas.clientWidth || 390;
  let viewHeight = canvas.clientHeight || 844;

  /**
   * 넓어진 필드(v3.5.0) — 장식 좌표·호수 크기를 이 배율로 늘립니다.
   * 기존 필드(±12)를 기준으로 잡았으므로, 범위가 커지면 장식도 같이 퍼집니다.
   */
  const SPREAD = Math.max(1, bounds.maxX / 12);
  /** 방(사냥터·채집낚시)의 세로 길이 — 존이 이어지므로 안쪽까지 보이게 안개를 늘립니다. */
  const roomDepth = bounds.maxZ - bounds.minZ;
  const roomWidth = bounds.maxX - bounds.minX;
  const at = (x: number, z: number): [number, number] => [x * SPREAD, z * SPREAD];

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(zone.sky);
  scene.fog = room
    ? new THREE.Fog(zone.sky, 46, Math.max(120, roomDepth * 1.15))
    : new THREE.Fog(zone.sky, 34, 62 * SPREAD);

  const aspectOf = (width: number, height: number) => width / Math.max(1, height);
  const fovFor = (aspect: number) => (aspect < 0.75 ? 72 : 60);
  const startAspect = aspectOf(canvas.clientWidth || 390, canvas.clientHeight || 844);
  const camera = new THREE.PerspectiveCamera(fovFor(startAspect), startAspect, 0.1, room ? 340 : 220);
  /* 🌙 v3.17.0 — 반달 검기(칼 궤적) — 칼을 휘두른 순간 3D 로 짧고 선명하게 띄웁니다. */
  const slashArc3d = createSlashArc(scene, camera, { color: "#fff2c4" });

  const orbit: OrbitGoal = { yaw: 0, pitch: ORBIT_DEFAULT_PITCH };
  /** 🕹️ v3.9.4 — 손가락이 만든 목표 각도(실제 각도가 여기로 부드럽게 따라갑니다) */
  const orbitGoal: OrbitGoal = { yaw: 0, pitch: ORBIT_DEFAULT_PITCH };
  const baseDist = () => (startAspect < 0.75 ? ORBIT_DIST.portrait : ORBIT_DIST.wide);
  const startZoom = () => (startAspect < 0.75 ? ORBIT_START_ZOOM.portrait : ORBIT_START_ZOOM.wide);
  let orbitDist = baseDist() * startZoom();
  let orbitDistTarget = orbitDist;
  let zoomFactor = startZoom();

  const spawn = clamp(options.startAt?.x ?? spawnSpot.x, options.startAt?.z ?? spawnSpot.z);
  const player = {
    x: spawn.x,
    z: spawn.z,
    vx: 0,
    vz: 0,
    heading: Math.PI,
    phase: 0,
    swing: 0,
    target: null as { x: number; z: number } | null,
    /** 걸어가다 멈추는 거리 — 평소 0.16m, 공격하며 다가갈 때는 한 칼 닿는 거리 */
    stopAt: 0.16,
    intent: new THREE.Vector2(),
  };
  const lookTarget = new THREE.Vector3(player.x, CAMERA_LOOK_HEIGHT, player.z - CAMERA_LEAD);
  /**
   * 🎣 v3.12.0 — 낚시 자리로 **걸어가는 중인 자리**.
   * 도착하면 그 자리에 딱 서서 강(-z)을 바라보고 `onFishingArrive` 로 알립니다.
   * (예전에는 제자리에서 찌만 던져 "낚시 존으로 가지 않는다"는 제보를 받았습니다.)
   */
  let fishWalk: { id: string; x: number; z: number } | null = null;
  /** 낚시 모션 — 기다림(wait) · 릴(reel) */
  let fishPose: "none" | "cast" | "wait" | "reel" = "none";
  let fishPoseAt = -10;
  camera.position.set(
    lookTarget.x + Math.sin(orbit.yaw) * Math.cos(orbit.pitch) * orbitDist,
    lookTarget.y + Math.sin(orbit.pitch) * orbitDist,
    lookTarget.z + Math.cos(orbit.yaw) * Math.cos(orbit.pitch) * orbitDist,
  );
  camera.lookAt(lookTarget);

  /* ---------------- 빛·하늘·땅 ---------------- */
  scene.add(new THREE.HemisphereLight(0xf4fbff, 0x8a9a7a, 1.45));
  scene.add(new THREE.AmbientLight(0xffffff, 0.32));
  const sun = new THREE.DirectionalLight(0xfff4df, 1.2);
  sun.position.set(8, 15, 9);
  scene.add(sun);

  const sky = makeSky();
  paintSky(sky, zone.sky, "#ffffff");
  scene.add(sky);
  if (zone.id === "ruins") scene.add(makeStars(160));
  scene.add(makeDistantHills());

  const ground = room
    ? new THREE.Mesh(
        new THREE.PlaneGeometry(roomWidth + 60, roomDepth + 60),
        new THREE.MeshLambertMaterial({ color: zone.ground }),
      )
    : new THREE.Mesh(
        new THREE.CircleGeometry(26 * SPREAD, 56),
        new THREE.MeshLambertMaterial({ color: zone.ground }),
      );
  ground.rotation.x = -Math.PI / 2;
  if (room) ground.position.set(0, 0, (bounds.minZ + bounds.maxZ) / 2);
  scene.add(ground);
  /* 📍 v3.11.0 — 방의 흙길: 문에서 시작해 채집 필드를 지나 강가(은/는 보스 둥지)까지 이어집니다. */
  const pathEnd = room ? (room.river ? room.river.z + 2 : bounds.minZ + 8) : bounds.minZ;
  const pathStart = bounds.maxZ - 3;
  const path = new THREE.Mesh(
    room
      ? new THREE.PlaneGeometry(6.4, Math.max(10, pathStart - pathEnd))
      : new THREE.PlaneGeometry(5.2, Math.abs(bounds.maxZ - bounds.minZ) * 0.92),
    new THREE.MeshLambertMaterial({
      color:
        theme === "mountain"
          ? "#a08b72"
          : theme === "ruins"
            ? "#8e7fae"
            : theme === "hunt"
              ? "#a99772"
              : theme === "dungeon"
                ? "#4a4060"
                : "#c9b58a",
    }),
  );
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0.012, room ? (pathStart + pathEnd) / 2 : 0);
  scene.add(path);

  /* ---------------- 필드 장식 ---------------- */
  const decor = new THREE.Group();
  scene.add(decor);

  /** 🎣 v3.11.0 — 강가에 같이 낚시하는 NPC 아바타(자리마다 좌표가 떨어져 있습니다) */
  const anglers: { slotId: string; root: THREE.Group; arm: THREE.Object3D; bobber: THREE.Mesh; phase: number }[] = [];
  /** 🏞️ v3.12.0 — 방에 세운 팻말 글자(검사용) · 바닥에 **겹쳐 그린** 판 수(반짝임 원인) */
  const roomSignLabels: string[] = [];
  let groundPatchCount = 0;

  /** 🏞️ v3.11.0 — 방의 지형: 사냥터는 존마다 땅·소품이 바뀌고, 채집터는 끝에 강이 있습니다. */
  function buildRoomScenery(): void {
    if (!room) return;
    if (room.id === "dungeon") {
      /* 🏰 v3.12.0 — 파티 던전: 돌 복도·횃불·방마다 번호 팻말과 보스 마법진 */
      const wallLength = roomDepth + 20;
      const wallBlocks = Math.max(9, Math.ceil(wallLength / 13));
      for (const side of [-1, 1]) {
        for (let index = 0; index < wallBlocks; index += 1) {
          const block = mergeParts(
            [box(1.2, 2.6 + (index % 2) * 0.4, 12.4, index % 2 ? "#2f2942" : "#3a3350", { y: 1.3 + (index % 2) * 0.2 })],
            { flat: true },
          );
          block.position.set(side * 25.6, 0, bounds.maxZ - 6 - index * (wallLength / wallBlocks));
          decor.add(block);
        }
      }
      /* 복도 기둥·횃불 — 10m 마다 좌우로(1~20번 방 전부) */
      const pillarCount = 1 + Math.ceil(roomDepth / 10) + 1;
      for (let index = 0; index < pillarCount; index += 1) {
        const z = 12 - index * 10;
        if (z < bounds.minZ + 4) break;
        for (const side of [-1, 1]) {
          const pillar = mergeParts(
            [
              cyl(0.42, 0.5, 3.4, "#544a6e", { y: 1.7 }, 8),
              box(1.0, 0.3, 1.0, "#3d3556", { y: 3.5 }),
            ],
            { flat: true },
          );
          pillar.position.set(side * 19.5, 0, z);
          decor.add(pillar);
          const flame = mergeParts([part(new THREE.OctahedronGeometry(0.24), "#ffb066", { y: 3.85 })], { glow: true });
          flame.position.set(side * 19.5, 0, z);
          decor.add(flame);
        }
      }
      /* 방마다 번호 팻말 + 보스 발밑 마법진 */
      for (const boss of DUNGEON_BOSSES) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(2.6, 2.9, 28),
          new THREE.MeshBasicMaterial({ color: boss.aura, transparent: true, opacity: 0.45, side: THREE.DoubleSide }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(boss.x, 0.04, boss.z);
        decor.add(ring);
        /* 방 번호 팻말은 **방 앞 복도**에 — 걸어가며 1→10번이 차례로 읽힙니다. */
        /* 방 번호 팻말은 **길가**(±3.6m)에 — 세로 화면에서 잘리지 않습니다.
           🪧 v3.17.1 — 보스 앞에 서면 팻말이 화면을 가득 메워 전투를 가렸습니다(제보 사진 `6956`).
           크기를 라벨 수준(1.5m)으로 줄이고, 가까이서 더 커지지 않게 거리 제한을 둡니다. */
        const signX = boss.x > 0 ? 3.6 : -3.6;
        const sign = makeSignSprite(`${boss.no}번 방 · ${boss.emoji}`, boss.aura);
        sign.position.set(signX, 2.8, boss.z + 4.4);
        sign.scale.set(1.5, 0.47, 1);
        decor.add(sign);
        roomSignLabels.push(`${boss.no}번 방`);
        const post = mergeParts([cyl(0.12, 0.16, 2.6, "#544a6e", { y: 1.3 }, 7)], { flat: true });
        post.position.set(signX, 0, boss.z + 4.4);
        decor.add(post);
      }
      const entrance = makeSignSprite("🏰 파티 던전 · 1번 방부터", "#b388ff");
      entrance.position.set(-8.0, 2.9, 12.0);
      entrance.scale.set(2.2, 0.69, 1);
      decor.add(entrance);
      roomSignLabels.push("🏰 파티 던전 · 1번 방부터");
      const stairs = new THREE.Mesh(
        new THREE.PlaneGeometry(10, 5),
        new THREE.MeshLambertMaterial({ color: "#463d5e" }),
      );
      stairs.rotation.x = -Math.PI / 2;
      stairs.position.set(0, 0.02, 13.0);
      decor.add(stairs);
      return;
    }
    if (room.id === "hunt") {
      /*
       * 🏞️ v3.12.0 — 바닥은 **단색 한 장**만 깝니다.
       * 예전에는 존마다 지면 판을 5m 씩 겹쳐(같은 y) 깔아, 경계선 뒤쪽이 Z-충돌로 번지듯 깜빡였습니다.
       * 이제 구역은 바닥 선이 아니라 **3D 표지판**으로 알립니다(땅색은 지도 한 곳에서 정합니다).
       */
      let side = 1;
      for (const band of room.bands) {
        /* 👑 보스 둥지는 따로 큰 팻말이 있어 건너뜁니다(팻말이 겹치지 않게). */
        if (band.id === "boss") continue;
        /* 길 가장자리(±3.6m)에 세웁니다. 존 2·3 은 **존이 시작되는 경계**에,
           존 1 은 입구 바로 앞(스폰에서 16m)에 두어 세로 화면에서도 잘리지 않게 합니다. */
        const signX = side * 3.2;
        side *= -1;
        const signZ = band.id === "zone1" ? band.zTo + 8 : band.zFrom;
        const post = mergeParts([cyl(0.13, 0.17, 3.0, "#8a6a4a", { y: 1.5 }, 7)], { flat: true });
        post.position.set(signX, 0, signZ);
        decor.add(post);
        const sign = makeSignSprite(`${band.emoji} ${band.label}`, "#8be0ff");
        sign.position.set(signX, 3.25, signZ);
        sign.scale.set(2.9, 0.94, 1);
        decor.add(sign);
        roomSignLabels.push(`${band.emoji} ${band.label}`);
      }
      const treeAt = (x: number, z: number, scale: number) => {
        const tree = mergeParts(
          [
            cyl(0.2 * scale, 0.26 * scale, 1.6 * scale, "#8a5a34", { y: 0.8 * scale }, 8),
            cone(1.05 * scale, 1.7 * scale, "#4f9a52", { y: 2.0 * scale }, 9),
            cone(0.82 * scale, 1.4 * scale, "#6fba69", { y: 2.7 * scale }, 9),
          ],
          { flat: true },
        );
        tree.position.set(x, 0, z);
        decor.add(tree);
      };
      /* 존 1 — 초록 들판: 나무·풀·꽃 */
      const trees: [number, number, number][] = [
        [-24, 8, 1.0], [-18, -2, 0.9], [22, 4, 1.05], [16, -6, 0.85],
        [-26, -6, 0.95], [26, 10, 0.9], [-9, 12, 0.8], [8, 13, 0.85],
      ];
      for (const [x, z, scale] of trees) treeAt(x, z, scale);
      for (let index = 0; index < 90; index += 1) {
        const angle = index * 2.399;
        const radius = 4 + (index % 11) * 2.4;
        const x = Math.cos(angle) * radius;
        const z = 6 + Math.sin(angle) * radius * 0.7;
        if (Math.abs(x) < 3.4) continue;
        const tuft = mergeParts(
          [
            part(new THREE.ConeGeometry(0.1, 0.5, 5), "#5fae55", { y: 0.24 }),
            part(new THREE.ConeGeometry(0.09, 0.42, 5), "#7cc46f", { y: 0.2, x: 0.14, ry: 0.4 }),
          ],
          { flat: true },
        );
        tuft.position.set(x, 0, z);
        tuft.rotation.y = angle;
        decor.add(tuft);
      }
      for (let index = 0; index < 26; index += 1) {
        const angle = index * 2.1;
        const radius = 4 + (index % 7) * 2.2;
        const flower = mergeParts(
          [part(new THREE.SphereGeometry(0.12, 6, 5), ["#ff8fa3", "#ffd166", "#ffffff", "#c4a3ff"][index % 4], { y: 0.14 })],
          { flat: true },
        );
        flower.position.set(Math.cos(angle) * radius, 0, 8 + Math.sin(angle) * radius * 0.6);
        decor.add(flower);
      }
      /* 존 2 — 돌협곡 */
      const crags: [number, number, number][] = [
        [-26, -14, 2.2], [-22, -30, 1.8], [25, -18, 2.0], [21, -31, 1.6],
        [-27, -24, 1.5], [27, -26, 1.4], [-14, -34, 1.2], [15, -34, 1.1],
      ];
      for (const [x, z, scale] of crags) {
        const rock = mergeParts(
          [
            part(new THREE.DodecahedronGeometry(1.5 * scale, 0), "#8f8b83", { y: 0.9 * scale, sx: 1.15 }),
            part(new THREE.DodecahedronGeometry(0.9 * scale, 0), "#a8a49a", { x: 0.6 * scale, y: 0.45 * scale, z: 0.4 * scale }),
          ],
          { flat: true },
        );
        rock.position.set(x, 0, z);
        decor.add(rock);
      }
      for (let index = 0; index < 44; index += 1) {
        const angle = index * 2.3;
        const radius = 4 + (index % 9) * 2.6;
        const stone = mergeParts(
          [part(new THREE.DodecahedronGeometry(0.2 + (index % 3) * 0.07, 0), "#a8a49a", { y: 0.12 })],
          { flat: true },
        );
        stone.position.set(Math.cos(angle) * radius, 0, -22 + Math.sin(angle) * radius * 0.6);
        decor.add(stone);
      }
      /* 존 3 — 유적·수정 */
      for (let index = 0; index < 8; index += 1) {
        const angle = index * 0.9 + 0.4;
        const height = 2.2 + (index % 3) * 0.7;
        const pillar = mergeParts(
          [
            cyl(0.4, 0.48, height, "#cfc4e2", { y: height / 2 }, 9),
            box(1.1, 0.22, 1.1, "#b9abd2", { y: height + 0.1 }),
          ],
          { flat: true },
        );
        pillar.position.set(Math.cos(angle) * 24, 0, -46 + Math.sin(angle) * 12);
        pillar.rotation.z = (index % 2 ? -1 : 1) * 0.03;
        decor.add(pillar);
      }
      for (let index = 0; index < 22; index += 1) {
        const angle = index * 2.6;
        const crystal = mergeParts(
          [part(new THREE.OctahedronGeometry(0.24 + (index % 3) * 0.06), "#b388ff", { y: 0.3 })],
          { glow: true },
        );
        crystal.position.set(Math.cos(angle) * (6 + (index % 6) * 2.6), 0, -46 + Math.sin(angle) * (5 + (index % 4) * 2));
        decor.add(crystal);
      }
      /* 보스 둥지 — 어두운 돌 고리·마법진 (존 위치는 `HUNT_BANDS` 가 정합니다) */
      const bossBand = room.bands.find((band) => band.id === "boss");
      const nestZ = bossBand ? Math.round((bossBand.zFrom + bossBand.zTo) / 2) : -100;
      const nest = new THREE.Group();
      for (let index = 0; index < 10; index += 1) {
        const angle = (index / 10) * Math.PI * 2;
        const stone = mergeParts(
          [part(new THREE.DodecahedronGeometry(0.9 + (index % 3) * 0.25, 0), "#4c4258", { y: 0.6, sy: 1.3 })],
          { flat: true },
        );
        stone.position.set(Math.cos(angle) * 10, 0, nestZ + Math.sin(angle) * 10);
        nest.add(stone);
      }
      const rune = new THREE.Mesh(
        new THREE.RingGeometry(5.4, 5.7, 8),
        new THREE.MeshBasicMaterial({ color: "#b388ff", transparent: true, opacity: 0.3, side: THREE.DoubleSide }),
      );
      rune.rotation.x = -Math.PI / 2;
      rune.position.set(0, 0.03, nestZ);
      nest.add(rune);
      for (const side of [-1, 1]) {
        const obelisk = mergeParts(
          [
            box(1.0, 4.2, 1.0, "#5d5170", { y: 2.1 }),
            part(new THREE.OctahedronGeometry(0.5), "#c9a7ff", { y: 4.6 }),
          ],
          { flat: true },
        );
        obelisk.position.set(side * 8.5, 0, nestZ + 8);
        nest.add(obelisk);
      }
      decor.add(nest);
      const bossSign = makeSignSprite("👑 보스의 둥지", "#ffd166");
      bossSign.position.set(-8.0, 2.9, nestZ + 9.0);
      decor.add(bossSign);
      /* 🌑 v3.14.0 — 존 4(심연/전장): 검보랏빛 결정 가시·갈라진 바닥 금 */
      const zone4 = room.bands.find((band) => band.id === "zone4");
      if (zone4) {
        for (let index = 0; index < 18; index += 1) {
          const angle = index * 2.35;
          const x = Math.cos(angle) * (7 + (index % 6) * 2.4);
          const z = (zone4.zFrom + zone4.zTo) / 2 + Math.sin(angle) * (zone4.zFrom - zone4.zTo) * 0.34;
          if (Math.abs(x) < 3.6) continue;
          const spike = mergeParts(
            [
              part(new THREE.ConeGeometry(0.34 + (index % 3) * 0.12, 2.0 + (index % 4) * 0.5, 5), "#4b3a78", { y: 1.0 }),
              part(new THREE.OctahedronGeometry(0.2), "#c9a7ff", { y: 2.1 + (index % 3) * 0.2 }),
            ],
            { glow: index % 2 === 0 },
          );
          spike.position.set(x, 0, z);
          spike.rotation.y = angle;
          decor.add(spike);
        }
        const crack = new THREE.Mesh(
          new THREE.PlaneGeometry(roomWidth - 8, 1.1),
          new THREE.MeshBasicMaterial({ color: "#8b5cf6", transparent: true, opacity: 0.28 }),
        );
        crack.rotation.x = -Math.PI / 2;
        crack.position.set(0, 0.03, zone4.zTo + 4);
        decor.add(crack);
      }
      return;
    }

    /* 🌾 채집·낚시 방 — 들판 + 끝의 강 */
    const river = room.river;
    if (river) {
      /* 🌊 강 — 12m 폭의 띠. 건너편에도 모래 둑과 풀밭이 이어져 '강'으로 보입니다. */
      const farBankZ = river.z - river.width;
      const water = new THREE.Mesh(
        new THREE.PlaneGeometry(roomWidth + 60, river.width),
        new THREE.MeshLambertMaterial({ color: river.color, transparent: true, opacity: 0.94 }),
      );
      water.rotation.x = -Math.PI / 2;
      water.position.set(0, 0.03, river.z - river.width / 2);
      decor.add(water);
      const bank = new THREE.Mesh(
        new THREE.PlaneGeometry(roomWidth + 60, 4.2),
        new THREE.MeshLambertMaterial({ color: "#e2d3a6" }),
      );
      bank.rotation.x = -Math.PI / 2;
      bank.position.set(0, 0.02, river.z + 1.2);
      decor.add(bank);
      const farBank = new THREE.Mesh(
        new THREE.PlaneGeometry(roomWidth + 60, 4.4),
        new THREE.MeshLambertMaterial({ color: "#e6d8ac" }),
      );
      farBank.rotation.x = -Math.PI / 2;
      farBank.position.set(0, 0.025, farBankZ - 1.4);
      decor.add(farBank);
      /* 잔물결 — 강가에 옅은 물결 고리 */
      for (let index = 0; index < 16; index += 1) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.5, 0.62, 20),
          new THREE.MeshBasicMaterial({ color: "#bfe7ff", transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(-27 + index * 3.6, 0.05, river.z - 1.6 - (index % 4) * 2.4);
        decor.add(ring);
      }
      /* 갈대·풀숲 — 물가(모래둑)에 잎이 있는 포기로. 물속에 기둥처럼 솟지 않게. */
      for (let index = 0; index < 46; index += 1) {
        const x = -28 + index * 1.28;
        const z = river.z + 0.7 + (index % 4) * 0.45;
        const blades = [
          cyl(0.045, 0.05, 1.05 + (index % 3) * 0.22, "#5f9a4a", { y: 0.52, rz: 0.12 }, 4),
          cyl(0.04, 0.045, 0.92 + (index % 4) * 0.2, "#79b45c", { y: 0.46, x: 0.15, rz: -0.18 }, 4),
          cyl(0.035, 0.04, 0.78 + (index % 2) * 0.18, "#8fc46a", { y: 0.39, x: -0.15, rz: 0.22 }, 4),
        ];
        if (index % 5 === 0) {
          /* 갈대 이삭 — 일부만 */
          blades.push(cyl(0.07, 0.07, 0.3, "#a8874f", { y: 1.2 + (index % 3) * 0.2, z: 0.02 }, 5));
        }
        const reed = mergeParts(blades, { flat: true });
        reed.position.set(x, 0, z);
        reed.rotation.y = index * 1.7;
        decor.add(reed);
      }
      /* 팻말은 **건너편 둑**에 — 이쪽 강가에 두면 카메라 바로 앞을 가립니다. */
      const bankSign = makeSignSprite("🎣 강가 낚시터 · 자리 8", "#7fd0ea");
      bankSign.position.set(-10.0, 2.6, river.z - river.width - 1.2);
      decor.add(bankSign);
    }
    /* 들판 — 나무·열매 덤불·꽃 */
    const meadowTrees: [number, number, number][] = [
      [-24, 12, 1.05], [-14, 2, 0.95], [22, 14, 1.0], [16, 2, 0.9],
      [-26, -8, 1.0], [26, -6, 0.95], [-10, 16, 0.85], [10, 18, 0.9],
      [-20, -18, 0.95], [20, -20, 0.9],
    ];
    for (const [x, z, scale] of meadowTrees) {
      const tree = mergeParts(
        [
          cyl(0.2 * scale, 0.26 * scale, 1.6 * scale, "#8a5a34", { y: 0.8 * scale }, 8),
          cone(1.05 * scale, 1.7 * scale, "#4f9a52", { y: 2.0 * scale }, 9),
          cone(0.82 * scale, 1.4 * scale, "#6fba69", { y: 2.7 * scale }, 9),
        ],
        { flat: true },
      );
      tree.position.set(x, 0, z);
      decor.add(tree);
    }
    for (let index = 0; index < 70; index += 1) {
      const angle = index * 2.399;
      const radius = 4 + (index % 9) * 2.5;
      const x = Math.cos(angle) * radius;
      const z = 4 + Math.sin(angle) * radius * 0.8;
      if (Math.abs(x) < 3.2) continue;
      const tuft = mergeParts(
        [part(new THREE.ConeGeometry(0.1, 0.46, 5), index % 2 ? "#5fae55" : "#7cc46f", { y: 0.22 })],
        { flat: true },
      );
      tuft.position.set(x, 0, z);
      decor.add(tuft);
    }
    for (let index = 0; index < 30; index += 1) {
      const angle = index * 2.1;
      const radius = 5 + (index % 8) * 2.2;
      const flower = mergeParts(
        [part(new THREE.SphereGeometry(0.11, 6, 5), ["#ff8fa3", "#ffd166", "#ffffff", "#c4a3ff"][index % 4], { y: 0.13 })],
        { flat: true },
      );
      flower.position.set(Math.cos(angle) * radius, 0, 2 + Math.sin(angle) * radius * 0.7);
      decor.add(flower);
    }
    /* 🎣 강가 NPC 낚시꾼 — 자리마다 따로 서서 같이 낚시하는 분위기 */
    const outfits = ["tee", "hoodie", "jersey", "tee", "hoodie"] as const;
    for (const slot of room.fishingSlots) {
      if (!slot.angler) continue;
      const index = anglers.length;
      const parts: AvatarParts = {
        ...AVATAR_DEFAULT_PARTS,
        gender: index % 2 === 0 ? "girl" : "boy",
        hair: index % 2 === 0 ? "long" : "short",
        hairColor: ["brown", "black", "blonde", "pink", "ash"][index % 5] ?? "brown",
        outfit: outfits[index % outfits.length] ?? "tee",
        outfitColor: ["#3b82f6", "#f97316", "#22c55e", "#a855f7", "#ef4444"][index % 5] ?? "#3b82f6",
      };
      const figure = buildAvatarFigure(parts, false);
      figure.root.position.set(slot.x, 0, slot.z);
      figure.root.rotation.y = Math.PI; // 강(북쪽, -z)을 바라봅니다
      const rod = buildFieldTool("rod");
      rod.position.set(0, -0.34, 0.03);
      rod.rotation.x = TOOL_TILT.rod;
      rod.rotation.z = TOOL_ROLL.rod;
      figure.arms[1].add(rod);
      decor.add(figure.root);
      /* 찌 — 물 위에 떠서 천천히 오르내립니다 */
      const bobber = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 8, 7),
        new THREE.MeshBasicMaterial({ color: index % 2 ? "#ff5f6d" : "#ffd166" }),
      );
      bobber.position.set(slot.x, 0.16, river ? river.z - 3.4 : slot.z - 3.4);
      decor.add(bobber);
      anglers.push({ slotId: slot.id, root: figure.root, arm: figure.arms[1], bobber, phase: index * 1.7 });
    }
  }

  if (room) buildRoomScenery();
  const treeSpots: [number, number, number][] = [
    [-10.5, -7.5, 1.2], [-9.4, 2.0, 1.0], [-8.6, 6.6, 0.9], [-10.2, -1.5, 1.1],
    [10.6, -6.4, 1.1], [9.8, 1.4, 1.0], [10.4, 5.8, 0.95], [-6.2, 8.6, 0.85],
    [7.4, 8.2, 0.9], [11.2, -10.0, 1.0], [-11.0, -10.4, 1.0],
    // 넓어진 필드의 바깥쪽 숲(v3.5.0) — 걸어가며 둘러볼 거리를 늘립니다
    [-17.0, 3.0, 1.15], [16.8, -2.6, 1.1], [-15.6, -12.0, 1.0], [15.2, 12.4, 1.05],
    [-19.4, 14.0, 0.95], [19.6, 15.2, 1.0], [-21.0, -16.0, 1.1], [21.4, -15.0, 1.05],
    [-4.0, -18.4, 0.95], [5.2, -19.2, 1.0], [-1.0, 17.0, 0.9], [3.0, -13.0, 0.85],
  ];
  if (!room && zone.id === "forest") {
    for (const [x, z, scale] of treeSpots) {
      const tree = mergeParts(
        [
          cyl(0.2 * scale, 0.26 * scale, 1.6 * scale, "#8a5a34", { y: 0.8 * scale }, 8),
          cone(1.05 * scale, 1.7 * scale, "#4f9a52", { y: 2.0 * scale }, 9),
          cone(0.82 * scale, 1.4 * scale, "#6fba69", { y: 2.7 * scale }, 9),
        ],
        { flat: true },
      );
      // 넓어진 좌표는 그대로, 기존 좌표만 배율을 곱합니다(새 숲은 이미 넓은 자리).
      const outsideOld = Math.abs(x) > 12.5 || Math.abs(z) > 11;
      const [px, pz] = outsideOld ? [x, z] : at(x, z);
      tree.position.set(px, 0, pz);
      decor.add(tree);
    }
    // 호수 — 낚시 노드 곁의 넓은 물
    const lake = new THREE.Mesh(
      new THREE.CircleGeometry(3.0 * SPREAD, 48),
      new THREE.MeshLambertMaterial({ color: "#6fc7e8", transparent: true, opacity: 0.92 }),
    );
    lake.rotation.x = -Math.PI / 2;
    lake.position.set(6.4 * SPREAD, 0.02, 6.2 * SPREAD);
    decor.add(lake);
    const shore = new THREE.Mesh(
      new THREE.RingGeometry(3.0 * SPREAD, 3.45 * SPREAD, 48),
      new THREE.MeshLambertMaterial({ color: "#d9cda2" }),
    );
    shore.rotation.x = -Math.PI / 2;
    shore.position.set(6.4 * SPREAD, 0.016, 6.2 * SPREAD);
    decor.add(shore);
    for (let index = 0; index < 34; index += 1) {
      const angle = index * 2.399;
      const radius = (3 + (index % 7) * 1.2) * SPREAD;
      const flowers = mergeParts(
        [
          part(new THREE.SphereGeometry(0.1, 6, 5), ["#ff8fa3", "#ffd166", "#ffffff", "#c4a3ff"][index % 4], { y: 0.12 }),
        ],
        { flat: true },
      );
      flowers.position.set(
        6.4 * SPREAD + Math.cos(angle) * radius,
        0,
        6.2 * SPREAD + Math.sin(angle) * radius * 0.8,
      );
      decor.add(flowers);
    }
  } else if (!room && zone.id === "mountain") {
    const cliffs: [number, number, number][] = [
      [-10.0, -8.0, 2.6], [-8.0, -10.0, 2.0], [9.6, -9.0, 2.4], [11.0, -5.0, 1.8],
      [-11.2, 3.5, 1.6], [10.8, 6.5, 1.7], [-5.5, 9.6, 1.3], [6.0, 9.8, 1.4],
    ];
    for (const [x, z, scale] of cliffs) {
      const rock = mergeParts(
        [
          part(new THREE.DodecahedronGeometry(1.5 * scale, 0), "#8f8b83", { y: 0.9 * scale, sx: 1.15, sy: 1.0 }),
          part(new THREE.DodecahedronGeometry(0.9 * scale, 0), "#a8a49a", { x: 0.6 * scale, y: 0.4 * scale, z: 0.5 * scale }),
        ],
        { flat: true },
      );
      const [px, pz] = at(x, z);
      rock.position.set(px, 0, pz);
      decor.add(rock);
    }
    // 광산 입구
    const mine = new THREE.Group();
    mine.add(mergeParts([
      box(0.5, 2.2, 0.6, "#6f5b47", { x: -1.3, y: 1.1 }),
      box(0.5, 2.2, 0.6, "#6f5b47", { x: 1.3, y: 1.1 }),
      box(3.2, 0.45, 0.7, "#6f5b47", { y: 2.35 }),
      box(2.4, 1.9, 0.2, "#2f2a26", { y: 0.95, z: -0.2 }),
    ], { flat: true }));
    mine.position.set(4.5 * SPREAD, 0, -9.8 * SPREAD);
    decor.add(mine);
    for (let index = 0; index < 26; index += 1) {
      const angle = index * 2.1;
      const stone = mergeParts([part(new THREE.DodecahedronGeometry(0.18 + (index % 3) * 0.06, 0), "#a8a49a", { y: 0.1 })], { flat: true });
      stone.position.set(
        Math.cos(angle) * (4 + (index % 5) * 1.5) * SPREAD,
        0,
        (Math.sin(angle) * 4 + 1) * SPREAD,
      );
      decor.add(stone);
    }
  } else if (!room) {
    // 유적 — 부서진 기둥과 아치, 마법진
    const pillars: [number, number, number][] = [
      [-9.5, -7.5, 2.4], [-8.2, -3.4, 1.6], [9.2, -7.0, 2.2], [10.4, -2.6, 1.5],
      [-10.6, 4.2, 1.8], [10.0, 4.8, 1.9], [-5.2, 9.4, 1.2], [6.6, 9.2, 1.3],
    ];
    for (const [x, z, height] of pillars) {
      const pillar = mergeParts(
        [
          cyl(0.42, 0.5, height, "#cfc4e2", { y: height / 2 }, 10),
          box(1.2, 0.24, 1.2, "#b9abd2", { y: height + 0.1 }),
          box(1.3, 0.2, 1.3, "#b9abd2", { y: 0.1 }),
        ],
        { flat: true },
      );
      const [px, pz] = at(x, z);
      pillar.position.set(px, 0, pz);
      pillar.rotation.z = (x > 0 ? -1 : 1) * 0.02;
      decor.add(pillar);
    }
    const rune = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 1.6, 6),
      new THREE.MeshBasicMaterial({ color: "#c9a7ff", transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
    );
    rune.rotation.x = -Math.PI / 2;
    rune.position.set(0, 0.03, 0.4);
    decor.add(rune);
    const arch = mergeParts(
      [
        box(0.6, 2.6, 0.8, "#cfc4e2", { x: -1.8, y: 1.3 }),
        box(0.6, 2.6, 0.8, "#cfc4e2", { x: 1.8, y: 1.3 }),
        box(4.2, 0.6, 0.8, "#b9abd2", { y: 2.85 }),
      ],
      { flat: true },
    );
    arch.position.set(0, 0, -9.6 * SPREAD);
    decor.add(arch);
    for (let index = 0; index < 16; index += 1) {
      const angle = index * 2.6;
      const crystal = mergeParts(
        [part(new THREE.OctahedronGeometry(0.22 + (index % 3) * 0.05), "#b388ff", { y: 0.24 })],
        { glow: true },
      );
      crystal.position.set(
        Math.cos(angle) * (4.5 + (index % 4)) * SPREAD,
        0,
        (Math.sin(angle) * 4.5 + 1) * SPREAD,
      );
      decor.add(crystal);
    }
  }

  // 울타리 — 걸을 수 있는 범위를 눈으로 알 수 있게
  const fence = new THREE.Group();
  const posts: number[][] = [];
  /** 방은 넓어서 기둥 간격을 띄웁니다(폰에서 드로우콜을 아끼려고). */
  const fenceStep = room ? 6 : 2.4;
  for (let x = bounds.minX; x <= bounds.maxX; x += fenceStep) {
    posts.push([x, bounds.minZ]);
    posts.push([x, bounds.maxZ]);
  }
  for (let z = bounds.minZ; z <= bounds.maxZ; z += fenceStep) {
    posts.push([bounds.minX, z]);
    posts.push([bounds.maxX, z]);
  }
  const fencePosts = mergeParts(
    posts.map(([x, z]) => cyl(0.1, 0.12, 0.8, "#8a6a4a", { x, y: 0.4, z }, 6)),
    { flat: true },
  );
  fence.add(fencePosts);
  // 가로대 두 줄 — 기둥만 있으면 울타리로 보이지 않습니다.
  const spanX = bounds.maxX - bounds.minX;
  const spanZ = bounds.maxZ - bounds.minZ;
  const midZ = (bounds.minZ + bounds.maxZ) / 2;
  for (const height of [0.38, 0.68]) {
    for (const z of [bounds.minZ, bounds.maxZ]) {
      fence.add(mergeParts([box(spanX, 0.06, 0.06, "#a8835c", { x: 0, y: height, z }, )], { flat: true }));
    }
    for (const x of [bounds.minX, bounds.maxX]) {
      fence.add(mergeParts([box(0.06, 0.06, spanZ, "#a8835c", { x, y: height, z: midZ })], { flat: true }));
    }
  }
  decor.add(fence);

  /* ------------- 구역마다 작은 소품을 흩뿌립니다(길·노드·문 앞은 비웁니다) ------------- */
  const occupied: { x: number; z: number; r: number }[] = [
    ...zone.nodes.map((node) => ({ x: node.x, z: node.z, r: 1.8 })),
    ...zone.monsters.map((monster) => ({ x: monster.x, z: monster.z, r: 1.6 })),
    { x: gateSpot.x, z: gateSpot.z, r: 2.4 },
    { x: spawnSpot.x, z: spawnSpot.z, r: 1.6 },
  ];
  let seed = zone.id.length * 977 + 31;
  const nextRandom = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const freeSpot = (): { x: number; z: number } | null => {
    for (let tries = 0; tries < 12; tries += 1) {
      // 넓어진 필드 안쪽(울타리에서 1.6m 안)에 흩뿌립니다 — 바깥 들판은 따로 채웁니다.
      const x = bounds.minX + 1.6 + nextRandom() * (bounds.maxX - bounds.minX - 3.2);
      const z = bounds.minZ + 1.6 + nextRandom() * (bounds.maxZ - bounds.minZ - 3.2);
      // 가운데 흙길은 비워 둡니다.
      if (Math.abs(x) < 2.7) continue;
      let ok = true;
      for (const spot of occupied) {
        if (Math.hypot(x - spot.x, z - spot.z) < spot.r) {
          ok = false;
          break;
        }
      }
      if (ok) return { x, z };
    }
    return null;
  };
  const scatter = (count: number, build: (index: number) => THREE.Object3D) => {
    for (let index = 0; index < count; index += 1) {
      const spot = freeSpot();
      if (!spot) continue;
      const prop = build(index);
      prop.position.set(spot.x, 0, spot.z);
      prop.rotation.y = nextRandom() * Math.PI * 2;
      decor.add(prop);
    }
  };
  if (!room && zone.id === "forest") {
    scatter(52, () =>
      mergeParts(
        [
          part(new THREE.ConeGeometry(0.12, 0.55, 5), "#5fae55", { y: 0.26, x: -0.08 }),
          part(new THREE.ConeGeometry(0.12, 0.62, 5), "#6fbe62", { y: 0.3, x: 0.1, ry: 0.4 }),
        ],
        { flat: true },
      ),
    );
    scatter(24, (index) =>
      mergeParts(
        [
          part(new THREE.SphereGeometry(0.16, 6, 5), ["#ff8fa3", "#ffd166", "#ffffff", "#c4a3ff"][index % 4], {
            y: 0.16,
          }),
          cyl(0.02, 0.02, 0.24, "#4f8f3f", { y: 0.1 }, 4),
        ],
        { flat: true },
      ),
    );
    scatter(16, (index) =>
      mergeParts(
        [
          cyl(0.16, 0.18, 0.9, "#8a5a34", { y: 0.18, rz: Math.PI / 2 }, 7),
          part(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 7), "#a87b52", {
            x: index % 2 ? 0.42 : -0.42,
            y: 0.2,
            z: 0.02,
            rz: Math.PI / 2,
          }),
        ],
        { flat: true },
      ),
    );
    scatter(20, () =>
      mergeParts(
        [
          part(new THREE.SphereGeometry(0.2, 7, 6), "#e05b74", { y: 0.06, sx: 1.3, sy: 0.45 }),
          part(new THREE.SphereGeometry(0.12, 6, 5), "#ffffff", { x: 0.16, y: 0.09, sx: 1.2, sy: 0.4 }),
        ],
        { flat: true },
      ),
    );
  } else if (!room && zone.id === "mountain") {
    scatter(48, (index) =>
      mergeParts(
        [
          part(new THREE.DodecahedronGeometry(0.22 + (index % 3) * 0.08, 0), "#8f8b83", { y: 0.14 }),
          part(new THREE.DodecahedronGeometry(0.12, 0), "#b3aea4", { x: 0.2, y: 0.08 }),
        ],
        { flat: true },
      ),
    );
    scatter(14, () =>
      mergeParts(
        [
          cyl(0.28, 0.3, 0.7, "#8a5a34", { y: 0.35 }, 8),
          cyl(0.3, 0.3, 0.08, "#6f4a2c", { y: 0.7 }, 8),
          cyl(0.3, 0.3, 0.08, "#6f4a2c", { y: 0.25 }, 8),
        ],
        { flat: true },
      ),
    );
    scatter(12, () =>
      mergeParts(
        [
          box(0.9, 0.34, 0.55, "#7b6a58", { y: 0.28 }),
          box(0.7, 0.2, 0.4, "#9c8a72", { y: 0.5 }),
          part(new THREE.CylinderGeometry(0.09, 0.09, 0.09, 8), "#3f3a33", {
            x: -0.26,
            y: 0.14,
            z: 0.28,
            rz: Math.PI / 2,
          }),
          part(new THREE.CylinderGeometry(0.09, 0.09, 0.09, 8), "#3f3a33", {
            x: 0.26,
            y: 0.14,
            z: 0.28,
            rz: Math.PI / 2,
          }),
        ],
        { flat: true },
      ),
    );
  } else if (!room) {
    scatter(34, (index) =>
      mergeParts(
        [
          box(0.7 + (index % 3) * 0.2, 0.28, 0.4, "#cfc4e2", { y: 0.14, rz: 0.06 }),
          box(0.3, 0.2, 0.3, "#b9abd2", { x: 0.3, y: 0.3 }),
        ],
        { flat: true },
      ),
    );
    scatter(24, (index) =>
      mergeParts(
        [part(new THREE.OctahedronGeometry(0.16 + (index % 3) * 0.04), "#b388ff", { y: 0.18 })],
        { glow: true },
      ),
    );
    scatter(14, () =>
      mergeParts(
        [
          cyl(0.3, 0.34, 0.9, "#d8cdea", { y: 0.45, rz: 0.5 }, 8),
          cyl(0.3, 0.34, 0.9, "#c2b3d8", { y: 0.3, z: 0.5, rz: 1.2 }, 8),
        ],
        { flat: true },
      ),
    );
  }

  /* ------------- 울타리 바깥 — 빈 들판이 아니라 숲/바위/기둥이 이어지게 ------------- */
  const outer = new THREE.Group();
  for (let index = 0; index < 34; index += 1) {
    const angle = (index / 34) * Math.PI * 2 + 0.3;
    const radius = (14.5 + ((index * 37) % 50) / 10) * SPREAD;
    let x = Math.cos(angle) * radius;
    let z = Math.sin(angle) * radius * 0.8;
    /* 🏞️ 방은 세로로 길어서 원이 아니라 좌우 가장자리를 따라 둘러 놓습니다. */
    if (room) {
      const step = (bounds.maxZ - bounds.minZ) / 12;
      const row = Math.floor(index / 2);
      x = index % 2 === 0 ? bounds.minX - 3 - ((index * 7) % 5) : bounds.maxX + 3 + ((index * 7) % 5);
      z = bounds.maxZ + 5 - row * step;
    }
    let prop: THREE.Object3D;
    if (!room && zone.id === "forest") {
      const scale = 0.8 + ((index * 13) % 40) / 100;
      prop = mergeParts(
        [
          cyl(0.2 * scale, 0.26 * scale, 1.5 * scale, "#7d5230", { y: 0.75 * scale }, 7),
          cone(1.0 * scale, 1.6 * scale, "#458a48", { y: 1.9 * scale }, 8),
          cone(0.78 * scale, 1.3 * scale, "#5aa855", { y: 2.6 * scale }, 8),
        ],
        { flat: true },
      );
    } else if (!room && zone.id === "mountain") {
      const scale = 0.9 + ((index * 17) % 50) / 100;
      prop = mergeParts(
        [
          part(new THREE.DodecahedronGeometry(1.3 * scale, 0), "#7d7a72", { y: 0.9 * scale, sy: 1.1 }),
          part(new THREE.DodecahedronGeometry(0.8 * scale, 0), "#948f86", {
            x: 0.7 * scale,
            y: 0.5 * scale,
            z: 0.4 * scale,
          }),
        ],
        { flat: true },
      );
    } else if (!room) {
      prop = mergeParts(
        [
          cyl(0.34, 0.4, 2.0, "#b8a9d0", { y: 1.0 }, 8),
          box(0.95, 0.2, 0.95, "#a494bf", { y: 2.05 }),
        ],
        { flat: true },
      );
    } else {
      // 방(사냥터·채집낚시) 바깥 — 지평선이 비지 않게 나무·바위만 둘러 놓습니다
      const scale = 0.85 + ((index * 19) % 45) / 100;
      prop = mergeParts(
        [
          cyl(0.2 * scale, 0.26 * scale, 1.5 * scale, "#7d5230", { y: 0.75 * scale }, 7),
          cone(1.0 * scale, 1.6 * scale, theme === "hunt" ? "#4a8a4e" : "#5aa855", { y: 1.9 * scale }, 8),
        ],
        { flat: true },
      );
    }
    prop.position.set(x, 0, z);
    prop.rotation.y = angle;
    outer.add(prop);
  }
  decor.add(outer);

  /* ---------------- 마을로 가는 문 ---------------- */
  const gate = new THREE.Group();
  gate.add(mergeParts([
    box(0.5, 2.6, 0.6, "#b98a5c", { x: -1.9, y: 1.3 }),
    box(0.5, 2.6, 0.6, "#b98a5c", { x: 1.9, y: 1.3 }),
    box(4.6, 0.5, 0.7, "#a87b52", { y: 2.85 }),
  ], { flat: true }));
  gate.position.set(gateSpot.x, 0, gateSpot.z);
  scene.add(gate);
  const gateLabel = makeEmojiSprite("🏘️", 0.9);
  gateLabel.position.set(gateSpot.x, 3.7, gateSpot.z);
  scene.add(gateLabel);
  if (room) {
    /* 🏞️ 방 이름 팻말 — 어느 방에 왔는지 문 위에 그대로 보입니다. */
    const roomSign = makeSignSprite(`${room.emoji} ${room.name}`, "#8be0ff");
    roomSign.position.set(gateSpot.x, 4.1, gateSpot.z);
    scene.add(roomSign);
  }

  /* 🪧 v3.17.1 — 팻말 거리 제한: 가까이서 다가가도 팻말이 화면을 가득 메우지 않게
     (2026-12-18 제보 사진 `6956` — 던전 14번 방 팻말이 보스 전투를 가렸습니다).
     바닥에 세운 팻말 스프라이트를 모아, 매 프레임 카메라 거리에 따라
     **화면에서 차지하는 세로 각도(0.16rad ≈ 화면 높이의 13%)를 넘지 않게** 줄입니다. */
  const signScales: { sprite: THREE.Sprite; height: number }[] = [];
  for (const root of [decor, scene]) {
    root.traverse((node) => {
      if (node instanceof THREE.Sprite && SIGN_SPRITES.has(node)) {
        signScales.push({ sprite: node, height: node.scale.y });
      }
    });
  }

  /* ---------------- 노드·몬스터 ---------------- */
  interface NodeEntry {
    node: FieldNode;
    group: THREE.Group;
    readyIn: number;
    /** 마지막으로 맞은 때(초) — 도끼·곰광이로 칠 때 노드가 흔들립니다 */
    hitAt: number;
    /** 채집돼서 자리를 비운 상태(리스폰 전) */
    harvested: boolean;
    /** 채집돤 때(초) — 쓰러지거나 줄어드는 연출의 시작 */
    goneAt: number;
    /** 다시 자라나기 시작한 때(초) — 쑥 올라오는 등장 */
    popAt: number;
    /** 나무 노드의 그루터기(채집 후 빈 자리에 남습니다) */
    stump: THREE.Mesh | null;
  }
  const nodeEntries: NodeEntry[] = [];
  for (const node of zone.nodes) {
    const group = buildNodeProp(node);
    group.position.set(node.x, 0, node.z);
    group.userData.hit = { kind: "node", node } satisfies FieldHit;
    scene.add(group);
    let stump: THREE.Mesh | null = null;
    if (node.tool === "axe") {
      // 잘린 나무 자리 — 납작한 그루터기만 남깁니다
      stump = mergeParts(
        [
          cyl(0.26, 0.34, 0.36, "#8a5a34", { y: 0.18 }, 9),
          part(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 9), "#d8b98c", { y: 0.37 }),
          part(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 8), "#b08a5e", { y: 0.39, x: 0.08, z: 0.04 }),
        ],
        { flat: true },
      );
      stump.position.set(node.x, 0, node.z);
      stump.visible = false;
      scene.add(stump);
    }
    nodeEntries.push({ node, group, readyIn: 0, hitAt: -10, harvested: false, goneAt: 0, popAt: 0, stump });
  }

  interface MonsterEntry {
    monster: FieldMonster;
    group: THREE.Group;
    readyIn: number;
    home: { x: number; z: number };
    phase: number;
    hitAt: number;
    /** 쓰러져 사라진 상태(리스폰 전) */
    harvested: boolean;
    /** 쓰러진 때(초) */
    goneAt: number;
    /** 다시 나타나기 시작한 때(초) */
    popAt: number;
    /** ⚔️ 지금 HP / 최대 HP — 여러 번 때려야 쓰러집니다 */
    hp: number;
    maxHp: number;
    /** 👑 보스(구역에서 가장 단단한 몬스터 한 마리) */
    boss: boolean;
    /** 보스 몸집 배율 */
    scaleBase: number;
    /** 머리 위 HP 게이지 */
    hpBar: HpBar | null;
    /** 맞은 뒤 뒤로 밀린 거리 */
    knock: number;
    /** 피격 번쩍임 남은 시간 */
    flash: number;
    /** 다음에 나를 때릴 수 있는 시각까지(초) */
    hitCool: number;
    /** 서버 확인을 기다리며 주저앉은 상태(공격·이동 멈춤) */
    beaten: boolean;
    /** 👑 v3.11.0 — 보스가 다시 나오는 시각(초). 0 이면 서버 리스폰을 따릅니다. */
    respawnAt: number;
    /** 🌳 v3.17.1 — 제자리 배회 반경(m). 보스는 둥지를 크게 벗어나지 않습니다(통로 겹침 방지). */
    roam: number;
  }
  const monsterEntries: MonsterEntry[] = [];
  /* 👑 보스 — `boss: true` 로 표시된 몬스터(던전 10마리), 없으면 가장 단단한 한 마리(사냥터). */
  let bossEntry: MonsterEntry | null = null;
  {
    const flagged = zone.monsters.filter((monster) => monster.boss);
    let best: FieldMonster | null = null;
    for (const monster of zone.monsters) {
      if (!best || monster.hp > best.hp) best = monster;
    }
    for (const monster of zone.monsters) {
      const isBoss = flagged.length ? Boolean(monster.boss) : Boolean(best && monster.id === best.id);
      const group = buildMonster(monster.look);
      // 2026-12-13: "몬스터가 아바타보다 너무 크다" — 생김새별로 아바타(약 1.7m)에 맞춰 줄입니다.
      // 🏞️ v3.12.0 — 존·보스마다 `scale` 로 위협도를 더 벌립니다.
      const baseScale = (FIELD_MONSTER_SCALE[monster.look] ?? 0.9) * (monster.scale ?? 1) * (isBoss ? 1.55 : 1);
      group.scale.setScalar(baseScale);
      /* 🏞️ v3.12.0 — 몸 색 기운(곱하기) — 깊은 존·높은 보스일수록 진하고 어둡게 보입니다. */
      /* 어두운 생김새(보스·박쥐)는 곱하기 색이 검게 죽습니다 — 크기·오라로만 구분합니다. */
      if (monster.tint && monster.look !== "boss" && monster.look !== "bat") {
        const tint = new THREE.Color(monster.tint);
        group.traverse((node) => {
          if (!(node instanceof THREE.Mesh)) return;
          const material = node.material as THREE.MeshLambertMaterial | THREE.MeshBasicMaterial | undefined;
          if (!material || Array.isArray(material)) return;
          if (!(material as THREE.MeshLambertMaterial).vertexColors) return;
          material.color.copy(tint);
        });
      }
      group.position.set(monster.x, 0, monster.z);
      group.userData.hit = { kind: "monster", monster } satisfies FieldHit;
      group.userData.baseScale = baseScale;
      /* 🏞️ v3.12.0 — 이모지·왕관·HP 게이지는 **화면에서 늘 같은 높이·크기**로 보이게
         부모 배율(`baseScale`)을 나눠 겁니다. (몸집 배율을 준 보스에서 게이지가 몸속에 박히던 문제) */
      /* 🏞️ v3.12.0 — 이모지·왕관·HP 게이지는 **몸높이를 따라** 올라가고(위치는 그대로 두고 몸집과 함께 커짐),
         화면에서 보이는 **크기만** 몸집 배율만큼 줄여 다른 몬스터와 비슷하게 읽히게 합니다.
         (예전에는 위치까지 고정 높이로 줄여, 커진 보스의 게이지가 몸속에 박혔습니다.) */
      const scaleFactor = FIELD_MONSTER_SCALE[monster.look] ?? 0.9;
      const top = FIELD_MONSTER_TOP[monster.look] ?? 2.2;
      /* 이모지가 👑 인 보스는 머리 위 글자를 생략합니다(왕관과 겹쳐 보이던 문제). */
      const showLabel = !(isBoss && monster.emoji === "👑");
      const label = makeEmojiSprite(monster.emoji, isBoss ? 0.85 : 0.6);
      label.position.y = isBoss ? top + 0.55 : 2.15;
      label.visible = showLabel;
      group.add(label);
      let crown: THREE.Sprite | null = null;
      /* 이모지가 이미 👑 이면 왕관을 한 번만 답니다(왕관 두 개 방지). */
      if (isBoss && monster.emoji !== "👑") {
        crown = makeEmojiSprite("👑", 0.85);
        crown.position.y = top + 1.0;
        group.add(crown);
      }
      const hpBar = createHpBarSprite(isBoss);
      hpBar.sprite.position.set(0, isBoss ? top + 0.2 : 1.86, 0);
      group.add(hpBar.sprite);
      if (baseScale !== scaleFactor) {
        for (const adornment of [hpBar.sprite, crown, label].filter(Boolean) as THREE.Sprite[]) {
          adornment.scale.multiplyScalar(scaleFactor / baseScale);
        }
      }
      /* 피격 번쩍임 — 몸을 감싸는 하얀 구 */
      const flashOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.72, 12, 10),
        new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false }),
      );
      flashOrb.position.y = 0.92;
      flashOrb.visible = false;
      group.add(flashOrb);
      group.userData.flashOrb = flashOrb;
      scene.add(group);
      const maxHp = monster.maxHp ?? monsterMaxHp(monster.hp, isBoss);
      const entry: MonsterEntry = {
        monster,
        group,
        readyIn: 0,
        home: { x: monster.x, z: monster.z },
        phase: Math.random() * Math.PI * 2,
        hitAt: -10,
        harvested: false,
        goneAt: 0,
        popAt: 0,
        hp: maxHp,
        maxHp,
        boss: isBoss,
        scaleBase: baseScale,
        hpBar,
        knock: 0,
        flash: 0,
        hitCool: 1.5 + Math.random(),
        beaten: false,
        respawnAt: 0,
        /* 🌳 v3.17.1 — 보스는 둥지 안에서만 어슬렁거립니다. 예전 1.6m 는 커서
           던전 보스가 복도 가운데(길)까지 나와 캐릭터·팻말과 겹쳐 보였습니다(제보 사진 `6955`). */
        roam: isBoss ? 0.7 : 1.6,
      };
      monsterEntries.push(entry);
      if (isBoss) bossEntry = entry;
    }
  }

  /* ---------------- 내 캐릭터 ---------------- */
  const figure: Figure = buildAvatarFigure(avatar, false);
  figure.root.position.set(player.x, 0, player.z);
  figure.root.rotation.y = player.heading;
  figure.root.userData.hit = { kind: "player" } satisfies FieldHit;
  scene.add(figure.root);

  /* 🧍 v3.9.1 — 사냥터(유적·돌산·들판)도 마을과 **같은 VRM 한 사람**을 씁니다.
     VRM 을 쓰면 처음부터 인형 몸을 감추고(깜빡임 없음), 로드 실패 때만 인형을 보입니다. */
  const useVrm = options.vrm ?? readVrmEnabled();
  let vrm: VrmRig | null = null;
  let vrmTool: THREE.Group | null = null;
  gate.userData.hit = { kind: "gate" } satisfies FieldHit;

  /* ---------------- 길 안내 ---------------- */
  const guide: Guide3D = createGuide();
  scene.add(guide.group);

  /* ---------------- 입력·충돌 ---------------- */
  /* 🎣 v3.12.0 — 낙시 자리는 **걸어 들어가 서는 자리**라 막지 않습니다(예전엔 발판에 막혀 자리에 닿지 못했습니다). */
  const blockers = nodeEntries
    .filter((entry) => !isFishingSlotId(entry.node.id))
    .map((entry) => ({ x: entry.node.x, z: entry.node.z, r: 1.0 }));
  /* 🎣 강가 NPC 낚시꾼 — 같은 자리로 걸어 들어가 몸이 뚫리지 않게 작게 밀어냅니다. */
  for (const angler of anglers) blockers.push({ x: angler.root.position.x, z: angler.root.position.z, r: 0.55 });

  function slideStep(wantX: number, wantZ: number): { x: number; z: number } {
    const bounds = clamp(wantX, wantZ);
    let nextX = bounds.x;
    let nextZ = bounds.z;
    /* 🌊 강물에는 들어가지 않습니다 — 강가(물가 +0.9m)에서 멈춥니다(물 위에 뜨거나 잠기는 일 방지). */
    if (room?.river && nextZ < room.river.z + 0.9) nextZ = room.river.z + 0.9;
    for (const blocker of blockers) {
      const dx = nextX - blocker.x;
      const dz = nextZ - blocker.z;
      const distance = Math.hypot(dx, dz);
      const min = blocker.r + 0.36;
      if (distance < min && distance > 0.0001) {
        nextX = blocker.x + (dx / distance) * min;
        nextZ = blocker.z + (dz / distance) * min;
      }
    }
    // 문 기둥
    for (const side of [-1.9, 1.9]) {
      const dx = nextX - (gateSpot.x + side);
      const dz = nextZ - gateSpot.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 0.75 && distance > 0.0001) {
        nextX = gateSpot.x + side + (dx / distance) * 0.75;
        nextZ = gateSpot.z + (dz / distance) * 0.75;
      }
    }
    return { x: nextX, z: nextZ };
  }

  let elapsed = 0;
  const walkPose = { legLX: 0, legRX: 0, armLX: 0, armRX: 0 };

  /* ---------------- 오른손 3D 도구 4종 ---------------- */
  const toolMeshes = new Map<FieldToolKind, THREE.Group>();
  /**
   * ⚔️ v3.13.0 — 손에 쥘 검.
   *  ① 던전 보관함에서 장착한 무기가 있으면 **그 무기**(검·도끼·창·대검·성검)
   *  ② 없으면 검은별 교환소 무기(대검·번개) / ③ 그것도 없으면 기본 칼.
   */
  function buildSwordMesh(): THREE.Group {
    if (weaponGear) return buildDungeonWeapon(weaponGear);
    return weaponLook !== "sword" ? buildGearWeapon(weaponLook) : buildFieldTool("sword");
  }
  for (const kind of ["sword", "pickaxe", "axe", "rod", "hand"] as const) {
    const tool = kind === "sword" ? buildSwordMesh() : buildFieldTool(kind);
    // 손(팔 로컬 -0.34)에 그대로 쥐여 줍니다 — 팔이 돌면 도구도 같이 휩니다.
    tool.position.set(0, -0.34, 0.03);
    tool.rotation.x = TOOL_TILT[kind];
    tool.rotation.z = TOOL_ROLL[kind];
    tool.visible = false;
    tool.userData.baseScale = tool.scale.x;
    figure.arms[1].add(tool);
    toolMeshes.set(kind, tool);
  }
  let equipped: FieldToolKind = "sword";
  let equipAt = -10;

  /** 3D 그룹의 기하·재질을 반납합니다(장비를 갈아 끼울 때마다 쌓이지 않게). */
  function disposeGroup(root: THREE.Object3D): void {
    root.traverse((node) => {
      const mesh = node as THREE.Mesh;
      mesh.geometry?.dispose?.();
      const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
      for (const entry of Array.isArray(material) ? material : material ? [material] : []) entry.dispose();
    });
  }

  /** ⚔️ v3.13.0 — 던전 무기를 손에 갈아 끼웁니다(장착·해제·강화 모두 이 한 곳). */
  function applyWeaponGear(next: GearLook | null): void {
    weaponGear = next;
    const old = toolMeshes.get("sword");
    if (old) {
      figure.arms[1].remove(old);
      disposeGroup(old);
    }
    const mesh = buildSwordMesh();
    // 손(팔 로컬 -0.34)에 그대로 쥐여 줍니다 — 다른 도구와 같은 규칙.
    mesh.position.set(0, -0.34, 0.03);
    mesh.rotation.x = TOOL_TILT["sword"];
    mesh.rotation.z = TOOL_ROLL["sword"];
    mesh.visible = equipped === "sword";
    mesh.userData.baseScale = mesh.scale.x;
    figure.arms[1].add(mesh);
    toolMeshes.set("sword", mesh);
    syncVrmTool();
  }

  /** 🛡️ v3.13.0 — 던전 방어구를 몸에 덧입힙니다(흉갑·견갑·망토·보호대). */
  /**
   * 🧍 v3.14.0 — **몸을 실제로 잽니다.** VRM 뼈(가슴·어깨·골반·무릎·발목·손)의 월드 좌표를
   * `figure.root` 로컬(발밑 0)로 바꿔 `BodyFit` 을 만듭니다. 뼈가 없으면 인형 비율(`DOLL_FIT`).
   *
   * 이렇게 재야 파츠가 **모델마다 다른 키·어깨 높이**에 맞습니다
   * (2026-12-16 제보: 갑옷이 허리로 처지고 견갑이 팔꿈치에 붙음 — 고정 좌표 때문).
   */
  function measureFit(): BodyFit {
    return measureFitFrom(vrm, figure.root);
  }

  /**
   * 🧑‍🤝‍🧑 v3.16.0 — **아무 VRM 이나** 그 root 기준으로 몸을 잽니다.
   * 내 아바타(`measureFit`)와 **파티원 아바타**가 같은 옷·갑옷 규칙을 쓰도록 하나로 모았습니다.
   */
  function measureFitFrom(rig: VrmRig | null, root: THREE.Object3D): BodyFit {
    if (!rig?.ready()) return DOLL_FIT;
    const allBones = rig.bones();
    const bone = (name: string): THREE.Vector3 | null => {
      const object = allBones[name];
      if (!object) return null;
      object.updateWorldMatrix(true, false);
      const world = new THREE.Vector3().setFromMatrixPosition(object.matrixWorld);
      return root.worldToLocal(world);
    };
    const head = bone("head");
    /* 어깨 **관절** — VRM 의 `shoulder` 뼈는 목에 가까운 빗장뼈라 폭이 좁습니다(실기 2026-12-17).
       팔이 시작되는 `upperArm` 을 먼저 쓰고, 없을 때만 shoulder 로 내려갑니다. */
    const leftShoulder = bone("leftUpperArm") ?? bone("leftShoulder");
    const rightShoulder = bone("rightUpperArm") ?? bone("rightShoulder");
    const hips = bone("hips");
    const leftLeg = bone("leftUpperLeg");
    const rightLeg = bone("rightUpperLeg");
    const leftKnee = bone("leftLowerLeg");
    const leftFoot = bone("leftFoot");
    const leftHand = bone("leftHand");
    const rightHand = bone("rightHand");
    const shoulderY = leftShoulder && rightShoulder ? (leftShoulder.y + rightShoulder.y) / 2 : undefined;
    const shoulderHalfW =
      leftShoulder && rightShoulder ? Math.max(0.1, Math.abs(rightShoulder.x - leftShoulder.x) / 2) : undefined;
    const hipY = hips ? hips.y : leftLeg && rightLeg ? (leftLeg.y + rightLeg.y) / 2 : undefined;
    const hipHalfW =
      leftLeg && rightLeg ? Math.max(0.05, Math.abs(rightLeg.x - leftLeg.x) / 2) : undefined;
    /* 키 — 머리뼈 위로 머리 반지름만큼 더합니다(측정 박스보다 가볍고 흔들리지 않음) */
    const height = head ? head.y + Math.max(0.1, (head.y - (shoulderY ?? head.y)) * 0.9) : undefined;
    /* 🧍 v3.16.1 — 파츠를 **뼈에 붙이기 위해** 뼈 위치를 모두 모으고,
       VRM 스킨 정점에서 팔다리 두께를 실측합니다(각진 상자 → 몸에 붙는 곡면). */
    const pos: Record<string, { x: number; y: number; z: number }> = {};
    for (const name of RIG_BONE_NAMES) {
      const at = bone(name);
      if (at) pos[name] = { x: at.x, y: at.y, z: at.z };
    }
    const avatarRoot = rig.root?.() ?? null;
    const radius = measureLimbRadii(avatarRoot, (name) => allBones[name] ?? null, root);
    /* 입고 있는 옷(3D 의상)의 바깥 크기 — 흉갑·골반 띠가 옷 밖을 덮게 합니다. */
    const cloth = measureClothFit(avatarRoot, root);
    const anchors: FitAnchors = {
      height,
      shoulderY,
      shoulderHalfW,
      hipY,
      hipHalfW,
      kneeY: leftKnee ? leftKnee.y : undefined,
      ankleY: leftFoot ? leftFoot.y : undefined,
      handL: leftHand ? { x: leftHand.x, y: leftHand.y, z: leftHand.z } : null,
      handR: rightHand ? { x: rightHand.x, y: rightHand.y, z: rightHand.z } : null,
      rig: { pos, radius, cloth: { ...radius, ...cloth } },
    };
    return measureBodyFit(anchors);
  }

  /**
   * 🧍 v3.16.1 — 파츠를 붙일 **뼈를 찾습니다**.
   * VRM 이면 사람 뼈(`chest`·`upperLeg`·`foot` …), 아직/실패면 로폴리 인형의 팔·다리 묶음입니다.
   * (인형도 같은 규칙으로 묶어 두면, VRM 이 도착했을 때 그대로 옮겨 달기만 하면 됩니다.)
   */
  const gearBoneOf = (name: string): THREE.Object3D | null => {
    if (vrm?.ready()) {
      const bone = vrm.bones()[name];
      if (bone) return bone;
    }
    if (name === "hips" || name === "spine" || name === "chest" || name === "upperChest" || name === "neck") {
      return figure.body;
    }
    const left = name.startsWith("left");
    if (/Leg|Foot|Toes/.test(name)) return left ? figure.legs[0] : figure.legs[1];
    if (/Arm|Hand|Shoulder/.test(name)) return left ? figure.arms[0] : figure.arms[1];
    return null;
  };

  /** ⚔️ v3.16.1 — 붙인 방어구를 **지금 뼈 자세**에 맞춰 다시 놓습니다(매 프레임, VRM update 뒤). */
  function syncBodyGear(): void {
    for (const mesh of bodyMeshes.values()) syncGearBones(mesh, figure.root);
  }

  /** 붙어 있는 방어구 파츠를 모두 떼고 반납합니다 */
  function clearBodyGear(): void {
    for (const [slot, mesh] of bodyMeshes) {
      mesh.parent?.remove(mesh);
      disposeGroup(mesh);
      bodyMeshes.delete(slot);
    }
    for (const glove of gloveMeshes) {
      glove.parent?.remove(glove);
      disposeGroup(glove);
    }
    gloveMeshes.length = 0;
  }

  /**
   * 방어구 4부위를 **지금 잰 몸** 위에 다시 얹습니다(착용 변경·VRM 도착).
   *  - 상의·하의·신발 — `figure.root` 아래 **몸 좌표 그대로**(발밑 0)
   *  - 장갑 — VRM 은 **양손 뼈에 직접**(휘두를 때 같이 움직입니다), 인형은 잰 손 좌표에
   */
  function applyBodyGear(next: BodyGearView | null): void {
    bodyGear = { ...(next ?? {}) };
    armorGear = bodyGear.top ?? null;
    clearBodyGear();
    fit = measureFit();
    for (const slot of ["top", "bottom", "shoes"] as const) {
      const look = bodyGear[slot];
      if (!look) continue;
      const mesh = buildBodyParts(slot, look, fit);
      mesh.position.set(0, 0, 0);
      mesh.scale.setScalar(1);
      figure.root.add(mesh);
      /* ⚔️ v3.16.1 — 파츠를 **뼈에 붙입니다**(흉갑→chest, 각반→upperLeg/lowerLeg, 부츠→foot). */
      bindGearToBones(mesh, gearBoneOf, figure.root);
      bodyMeshes.set(slot, mesh);
    }
    const gloves = bodyGear.gloves ?? null;
    if (gloves) {
      if (vrm?.ready()) {
        for (const [side, hand] of [
          [-1, vrm.leftHand()],
          [1, vrm.rightHand()],
        ] as const) {
          if (!hand) continue;
          const glove = buildGloveHand(gloves, fit, side);
          /* 손뼈는 모델 배율 안에 있습니다 — 몸 좌표와 같은 크기로 보이게 배율을 나눕니다. */
          glove.scale.setScalar(1 / Math.max(0.001, vrm.scale()));
          hand.add(glove);
          gloveMeshes.push(glove);
        }
      } else {
        const mesh = buildGlovesArmor(gloves, fit);
        figure.body.add(mesh);
        bodyMeshes.set("gloves", mesh);
      }
    }
  }

  /** 🛡️ 상의 하나만 — 예전 호출(`setArmorGear`)과의 호환 */
  function applyArmorGear(next: GearLook | null): void {
    applyBodyGear({ ...bodyGear, top: next });
  }

  /** 손 도구 갈아 끼우기 — 새 도구는 작게 튀어나오며 등장합니다 */
  function equipTool(kind: FieldToolKind): void {
    if (kind === equipped && toolMeshes.get(kind)?.visible) return;
    equipped = kind;
    equipAt = elapsed;
    for (const [key, mesh] of toolMeshes) mesh.visible = key === kind;
    syncVrmTool();
  }

  /* ---------------- 🧍 v3.9.1 — VRM 아바타·손 도구 ---------------- */

  /** 지금 동작(휘두르기) 각도 — VRM 팔·도구가 인형과 **같은 순간**에 움직이도록 나눠 씁니다. */
  const actionPose = {
    armX: 0,
    armZ: 0,
    elbow: 0,
    shoulder: 0,
    wrist: 0,
    yaw: 0,
    pitch: 0,
    /* 🆕 v3.17.0 — 전신(무릎 굽힘·골반 내려앉기·몸 앞으로 실리기·반대팔·검기 세기) */
    knee: 0,
    crouch: 0,
    lunge: 0,
    leftArm: 0,
    arc: 0,
    playing: false,
  };

  /* ---------------- ⚔️ 칼 궤적 — v3.17.1 부터 3D 반달 검기 하나만 ----------------
     예전에는 화면(DOM)에 얇은 호를 **추가로** 그려 검기가 두 겹으로 겹쳤고(제보 영상 `6957`),
     빌보드라 칼이 내려베는 방향과 어긋났습니다. 이제 `taerinSlash3D` 의 반달 검기 하나만 남기고
     화면(DOM) 궤적·좌표 계산은 지웠습니다. */
  /** ⚔️ v3.9.3 — 검사용 팔 각도 기록(프레임마다). resetArmPeak() 로 켜고 초기화합니다. */
  let armPeak: { min: number; max: number } | null = null;

  function syncVrmTool(): void {
    if (!vrm?.ready()) return;
    const hand = vrm.rightHand();
    if (!hand) return;
    if (vrmTool) {
      hand.remove(vrmTool);
      vrmTool = null;
    }
    const source = toolMeshes.get(equipped);
    if (!source) return;
    const clone = source.clone(true);
    clone.position.set(0, 0, 0);
    clone.rotation.set(0, 0, 0);
    clone.visible = true;
    // 도구는 모델 단위가 아니라 **손 크기**에 맞춥니다(미리보기·마을과 같은 규칙).
    clone.scale.setScalar(0.9 / Math.max(0.001, vrm.scale()));
    hand.add(clone);
    vrmTool = clone;
    aimVrmTool();
  }

  /**
   * 손에 쥔 도구의 방향 — 칼날이 **몸 밖·앞 대각선**을 향하게.
   *
   * 2026-12-16 제보(#19681): “손에 든 검이 몸통과 갑옷 안쪽으로 파묻혀 겹친다.”
   * 예전엔 위(+Y)+앞(0.32)뿐이라 칼이 몸 앞을 수직으로 지나갔습니다.
   * 이제 `weaponAim` 이 **바깥(+손 쪽)** 으로도 기울여, 칼날이 몸에서 떨어집니다.
   */
  function aimVrmTool(): void {
    if (!vrmTool || !vrm?.ready()) return;
    const hand = vrm.rightHand();
    if (!hand) return;
    const yaw = figure.root.rotation.y;
    /* ⚔️ v3.16.1 — 내려친 정도(0 = 머리 위로 치켜든 순간, 1 = 내려찍은 순간).
       이 값으로 칼끝이 **위 → 앞·아래**로 따라 돌아, 내려베는 궤적이 칼날과 함께 보입니다. */
    const chop = actionPose.playing ? Math.min(1, Math.max(0, (2.2 - actionPose.armX) / 1.8)) : 0;
    const aim = weaponAim(yaw, rightHandSide(), chop);
    aimInHand(vrmTool, hand, new THREE.Vector3(aim.x, aim.y, aim.z));
  }

  /**
   * 오른손이 몸의 어느 쪽에 있는지(-1 / +1) — 아바타 로컬 x 로 판단합니다.
   * VRM 모델마다 좌표계가 달라도 "몸 중심에서 손이 있는 쪽"을 그대로 써서 칼이 몸 밖으로 나갑니다.
   */
  function rightHandSide(): number {
    if (!vrm?.ready()) return 1;
    const hand = vrm.rightHand();
    if (!hand) return 1;
    hand.updateWorldMatrix(true, false);
    const local = figure.root.worldToLocal(new THREE.Vector3().setFromMatrixPosition(hand.matrixWorld));
    return local.x >= 0 ? 1 : -1;
  }

  if (useVrm) {
    figure.body.visible = false;
    vrm = mountVrmAvatar({
      parent: figure.root,
      gender: avatar.gender === "boy" ? "boy" : "girl",
      delayMs: 0,
      onReady: () => {
        figure.body.visible = false;
        syncVrmTool();
        /* 🛡️ v3.14.0 — VRM 이 도착하면 **뼈를 재서** 방어구 4부위를 다시 붙입니다. */
        applyBodyGear(bodyGear);
      },
      onFail: () => {
        // 로드 실패 — 인형이 그대로 서서 사냥을 계속할 수 있습니다.
        figure.body.visible = true;
        applyBodyGear(bodyGear);
      },
    });
  }

  /* 🛡️ v3.14.0 — 처음부터 방어구 4부위를 입고 시작합니다(VRM 이 늦게 오면 그때 다시 잽니다). */
  if (bodyGear.top || bodyGear.bottom || bodyGear.gloves || bodyGear.shoes) applyBodyGear(bodyGear);

  /* ---------------- 🤝 v3.13.0 — 같은 파티 던전에 들어온 파티원 3D 아바타 ---------------- */
  interface MateEntry {
    view: PartyMateView;
    figure: Figure;
    /** 🧑‍🤝‍🧑 v3.16.0 — 그 파티원의 VRM(없으면 블록 인형) */
    vrm: MemberAvatar | null;
    key: string;
    x: number;
    z: number;
    yaw: number;
    tx: number;
    tz: number;
    tyaw: number;
    walking: boolean;
    phase: number;
    lastAttackAt: number;
    swingAt: number;
    weapon: THREE.Group | null;
    armor: THREE.Group | null;
    /** ⚔️ v3.14.0 — 방어구 4부위 묶음 */
    body: THREE.Group | null;
    /** 🧑‍🤝‍🧑 v3.16.0 — 손 뼈에 붙인 장갑(VRM) */
    gloves: THREE.Object3D[];
  }
  const mateEntries = new Map<string, MateEntry>();
  const MATE_SWING_SEC = ACTION_SECONDS.attack;

  /** 파츠·장비가 같으면 인형을 새로 만들지 않습니다(매 폴링마다 만드는 비용 방지). */
  function mateKeyOf(view: PartyMateView): string {
    const body = view.body ?? (view.armor ? { top: view.armor } : null);
    const bodyKey = (["top", "bottom", "gloves", "shoes"] as const)
      .map((slot) => (body?.[slot] ? `${slot}:${body[slot]!.baseId}+${body[slot]!.level}` : ""))
      .join(",");
    return [
      memberLookKey(view.parts),
      view.weapon ? `${view.weapon.baseId}+${view.weapon.level}` : "",
      bodyKey,
    ].join("|");
  }

  function removeMateEntry(id: string): void {
    const entry = mateEntries.get(id);
    if (!entry) return;
    /* 🧑‍🤝‍🧑 v3.16.0 — VRM 을 **먼저** 떼어낸 뒤에 기하를 정리합니다.
     * (순서를 바꾸면 템플릿과 함께 쓰는 VRM 기하를 지워 다른 사람 아바타까지 깨집니다.) */
    entry.vrm?.dispose();
    scene.remove(entry.figure.root);
    entry.figure.root.traverse((node) => {
      const mesh = node as THREE.Mesh;
      mesh.geometry?.dispose?.();
    });
    mateEntries.delete(id);
  }

  function buildMate(view: PartyMateView): MateEntry {
    const mateFigure = buildAvatarFigure(view.parts, false);
    mateFigure.root.position.set(view.x, 0, view.z);
    mateFigure.root.rotation.y = view.yaw ?? 0;
    /* 🧑‍🤝‍🧑 v3.16.0 — 파티원을 누르면 파티·귓속말·친구 메뉴가 열립니다. */
    const hit = { kind: "member", id: view.id, nickname: view.nickname } as FieldHit;
    mateFigure.root.userData.hit = hit;
    /* ☔ 우산은 `body` 안에 있어 VRM 으로 바꾸면 같이 숨습니다 — root 로 옮깁니다. */
    if (mateFigure.umbrella.parent === mateFigure.body) {
      mateFigure.body.remove(mateFigure.umbrella);
      mateFigure.umbrella.position.set(0.31, 0, 0.06);
      mateFigure.root.add(mateFigure.umbrella);
    }
    scene.add(mateFigure.root);
    const entry: MateEntry = {
      view,
      figure: mateFigure,
      vrm: null,
      key: mateKeyOf(view),
      x: view.x,
      z: view.z,
      yaw: view.yaw ?? 0,
      tx: view.x,
      tz: view.z,
      tyaw: view.yaw ?? 0,
      walking: false,
      phase: 0,
      lastAttackAt: view.attackAt ?? 0,
      swingAt: -10,
      weapon: null,
      armor: null,
      body: null,
      gloves: [],
    };
    /* 로폴리 몸에 장비를 먼저 걸어 둡니다 — VRM 이 서면 그때 옮겨 답니다. */
    applyMateGear(entry);
    entry.vrm = mountMemberAvatar({
      parent: mateFigure.root,
      parts: view.parts,
      blockBody: mateFigure.body,
      hit: { kind: "member", id: view.id, nickname: view.nickname },
      onReady: () => {
        /* 🧑‍🤝‍🧑 VRM 이 섰으니 장비를 **VRM 손·몸**에 다시 답니다. */
        applyMateGear(entry);
      },
      onFail: () => {
        /* 실패 — 블록 인형에 걸어 둔 장비 그대로 같이 싸웁니다. */
        applyMateGear(entry);
      },
    });
    return entry;
  }

  /** 파티원 장비를 지웁니다(블록 인형·VRM 어느 쪽에 붙어 있어도). */
  function clearMateGear(entry: MateEntry): void {
    for (const piece of [entry.weapon, entry.armor, entry.body]) {
      if (!piece) continue;
      piece.parent?.remove(piece);
      disposeGroup(piece);
    }
    for (const glove of entry.gloves) {
      glove.parent?.remove(glove);
      disposeGroup(glove);
    }
    entry.gloves.length = 0;
    entry.weapon = null;
    entry.armor = null;
    entry.body = null;
  }

  /**
   * 🧑‍🤝‍🧑 v3.16.0 — 파티원의 **무기·방어구 4부위**를 지금 몸(VRM 또는 인형)에 맞춰 답니다.
   *
   * VRM 이면 뼈를 재어(`measureFitFrom`) 갑옷을 정확한 높이에 붙이고, 무기는 **오른손 뼈**에
   * 쥐여 줘 "옆에 선 파티원이 나와 같은 장비를 입고 있는" 모습이 됩니다.
   */
  function applyMateGear(entry: MateEntry): void {
    clearMateGear(entry);
    const view = entry.view;
    const rig = entry.vrm?.rig() ?? null;
    if (rig) {
      const fit = measureFitFrom(rig, entry.figure.root);
      const body = view.body ?? (view.armor ? { top: view.armor } : null);
      if (body) {
        const group = new THREE.Group();
        for (const slot of ["top", "bottom", "shoes"] as const) {
          const look = body[slot];
          if (!look) continue;
          const piece = buildBodyParts(slot, look, fit);
          piece.position.set(0, 0, 0);
          piece.scale.setScalar(1);
          group.add(piece);
        }
        /* ⚔️ v3.16.1 — 파티원 갑옷도 **그 사람 뼈**에 붙입니다(나와 같은 규칙). */
        const mateBones = rig.bones();
        bindGearToBones(group, (name) => mateBones[name] ?? null, entry.figure.root);
        const gloves = body.gloves ?? null;
        if (gloves) {
          for (const [side, hand] of [
            [-1, rig.leftHand()],
            [1, rig.rightHand()],
          ] as const) {
            if (!hand) continue;
            const glove = buildGloveHand(gloves, fit, side);
            glove.scale.setScalar(1 / Math.max(0.001, rig.scale()));
            hand.add(glove);
            /* 손 장갑은 손 뼈에 붙으므로 따로 모아 두었다가 함께 지웁니다. */
            entry.gloves.push(glove);
          }
        }
        if (group.children.length) entry.figure.root.add(group);
        entry.armor = group;
        entry.body = group;
      }
      if (view.weapon) {
        const hand = rig.rightHand();
        const weapon = buildDungeonWeapon(view.weapon);
        if (hand) {
          weapon.scale.setScalar(0.9 / Math.max(0.001, rig.scale()));
          hand.add(weapon);
          const aim = weaponAim(entry.yaw, 1, 0);
          aimInHand(weapon, hand, new THREE.Vector3(aim.x, aim.y, aim.z));
        } else {
          weapon.position.set(0, -0.34, 0.03);
          weapon.rotation.x = TOOL_TILT["sword"];
          weapon.rotation.z = TOOL_ROLL["sword"];
          entry.figure.arms[1].add(weapon);
        }
        entry.weapon = weapon;
      }
      return;
    }
    /* VRM 이 아직/실패 — 로폴리 인형에 그대로 답니다. */
    if (view.weapon) {
      const weapon = buildDungeonWeapon(view.weapon);
      weapon.position.set(0, -0.34, 0.03);
      weapon.rotation.x = TOOL_TILT["sword"];
      weapon.rotation.z = TOOL_ROLL["sword"];
      entry.figure.arms[1].add(weapon);
      entry.weapon = weapon;
    }
    const mateBody = view.body ?? (view.armor ? { top: view.armor } : null);
    if (mateBody) {
      const group = new THREE.Group();
      for (const slot of ["top", "bottom", "gloves", "shoes"] as const) {
        const look = mateBody[slot];
        if (!look) continue;
        /* 파티원 로폴리 인형 — 인형 비율(`DOLL_FIT`)로 몸에 맞춰 붙입니다. */
        const part = buildBodyParts(slot, look, DOLL_FIT);
        part.position.set(0, 0, 0);
        group.add(part);
      }
      if (group.children.length) {
        entry.figure.body.add(group);
        const dollBones: Record<string, THREE.Object3D> = {
          hips: entry.figure.body,
          chest: entry.figure.body,
          spine: entry.figure.body,
          leftUpperLeg: entry.figure.legs[0],
          rightUpperLeg: entry.figure.legs[1],
          leftLowerLeg: entry.figure.legs[0],
          rightLowerLeg: entry.figure.legs[1],
          leftFoot: entry.figure.legs[0],
          rightFoot: entry.figure.legs[1],
          leftUpperArm: entry.figure.arms[0],
          rightUpperArm: entry.figure.arms[1],
        };
        bindGearToBones(group, (name) => dollBones[name] ?? null, entry.figure.root);
        entry.armor = group;
        entry.body = group;
      }
    }
  }

  /** 파티원 손 장갑(손 뼈에 붙은 것) — 장비를 갈아입을 때 함께 반납합니다. */

  function setPartyMates(list: PartyMateView[]): void {
    const seen = new Set<string>();
    for (const view of list) {
      if (!view?.id) continue;
      seen.add(view.id);
      let entry = mateEntries.get(view.id);
      if (entry && entry.key !== mateKeyOf(view)) {
        removeMateEntry(view.id);
        entry = undefined;
      }
      if (!entry) {
        entry = buildMate(view);
        mateEntries.set(view.id, entry);
      }
      entry.view = view;
      entry.tx = view.x;
      entry.tz = view.z;
      entry.tyaw = view.yaw ?? entry.tyaw;
      entry.walking = Boolean(view.walking);
      if (view.attackAt && view.attackAt !== entry.lastAttackAt) {
        entry.lastAttackAt = view.attackAt;
        entry.swingAt = elapsed;
      }
    }
    for (const id of [...mateEntries.keys()]) {
      if (!seen.has(id)) removeMateEntry(id);
    }
  }

  /** 파티원 걷기·공격을 부드럽게 — 내 아바타와 같은 곡선(`swingPose`)을 씁니다. */
  function updateMates(dt: number): void {
    for (const entry of mateEntries.values()) {
      const root = entry.figure.root;
      const k = Math.min(1, dt * 8);
      const moving = Math.hypot(entry.tx - entry.x, entry.tz - entry.z) > 0.06 || entry.walking;
      entry.x += (entry.tx - entry.x) * k;
      entry.z += (entry.tz - entry.z) * k;
      root.position.set(entry.x, 0, entry.z);
      let diff = entry.tyaw - entry.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      entry.yaw += diff * k;
      root.rotation.y = entry.yaw;
      entry.phase += dt * (moving ? 7.2 : 1.5);
      const walkSwing = moving ? Math.sin(entry.phase) : 0;
      entry.figure.legs[0].rotation.x = walkSwing * 0.55;
      entry.figure.legs[1].rotation.x = -walkSwing * 0.55;
      const since = elapsed - entry.swingAt;
      const pose = since >= 0 && since < MATE_SWING_SEC ? swingPose(since, MATE_SWING_SEC) : null;
      if (pose) {
        const arm = swingArmRadians(pose);
        entry.figure.arms[1].rotation.x = -arm.armX;
        entry.figure.arms[1].rotation.z = arm.armZ;
        entry.figure.arms[0].rotation.x = 0.4 * Math.sin(Math.min(1, pose.phase) * Math.PI);
        entry.figure.body.rotation.y = pose.yaw;
        entry.figure.body.rotation.x = pose.pitch;
      } else {
        entry.figure.arms[1].rotation.x = -walkSwing * 0.5;
        entry.figure.arms[1].rotation.z = 0.06;
        entry.figure.arms[0].rotation.x = walkSwing * 0.5;
        entry.figure.body.rotation.y *= 1 - k;
        entry.figure.body.rotation.x *= 1 - k;
      }
      if (entry.weapon) entry.weapon.rotation.x = TOOL_TILT["sword"] + (pose ? pose.elbow * 0.4 : 0);

      /* 🧑‍🤝‍🧑 v3.16.0 — 파티원의 VRM 에도 같은 걷기·공격을 겁니다(인형과 같은 박자). */
      if (entry.vrm?.ready()) {
        const arm = pose ? swingArmRadians(pose) : null;
        entry.vrm.update({
          swing: walkSwing,
          walking: moving,
          walkPhase: entry.phase,
          walkWeight: moving ? Math.min(1, Math.max(0, walkSwing / 0.38 + 0.15)) : 0,
          idle: elapsed + entry.phase,
          pose: REST_VALUES,
          poseWeight: 0,
          action: arm
            ? {
                armX: -arm.armX,
                armZ: arm.armZ,
                elbow: pose ? pose.elbow : 0,
                bodyYaw: pose ? pose.yaw : 0,
                bodyPitch: pose ? pose.pitch : 0,
              }
            : undefined,
        });
        /* ⚔️ v3.16.1 — 파티원 갑옷도 그 사람 뼈 자세에 맞춰 다시 놓습니다. */
        if (entry.body) syncGearBones(entry.body, entry.figure.root);
      }
    }
  }

  interface SwipeState {
    id: FieldActionId | null;
    t: number;
    dur: number;
    hitAt: number;
    hitDone: boolean;
    target: ActionTarget | null;
    /** ⚔️ v3.9.3 — 연타로 들어온 다음 동작(지금 스윙이 끝난 뒤 이어서 시작) */
    queued: { id: FieldActionId; target: ActionTarget | null } | null;
  }
  const swipe: SwipeState = {
    id: null,
    t: 0,
    dur: 0.5,
    hitAt: SWING_HIT_AT * 0.5,
    hitDone: true,
    target: null,
    queued: null,
  };
  const pendingHarvest: { kind: "node" | "monster"; id: string; drops: LootDrop[] }[] = [];
  equipTool("sword");

  /* ---------------- 🎯 v3.9.5 — 타격감(히트 스톱 · 카메라 흔들림 · 자동 보정) ---------------- */
  /** 히트 스톱 남은 시간(초) — 내려치는 순간 35~50ms 만큼 세상을 거의 멈춥니다. */
  let hitStop = 0;
  /** 마지막으로 걸린 히트 스톱 길이 — E2E 가 읽습니다. */
  let lastHitStop = 0;
  /** 카메라 미세 흔들림 크기 — 한 대 맞힐 때 잠깐 튀고 지수로 잦아듭니다. */
  let shake = 0;
  /** 터진 스파크 묶음 수 — E2E 가 읽습니다(파티클이 실제로 떴는지). */
  let sparkBursts = 0;
  /** 자동 조준으로 때린 횟수 — E2E 가 읽습니다. */
  let assistHits = 0;

  /* ---------------- 파티클 — 스파크·돌가루·나뭇잎·물방울 ---------------- */
  type ParticleKind = "spark" | "dust" | "leaf" | "water";
  const particleGeometry: Record<ParticleKind, THREE.BufferGeometry> = {
    spark: new THREE.OctahedronGeometry(0.07, 0),
    dust: new THREE.BoxGeometry(0.085, 0.085, 0.085),
    leaf: new THREE.BoxGeometry(0.11, 0.02, 0.07),
    water: new THREE.SphereGeometry(0.045, 6, 5),
  };
  const particleColors: Record<ParticleKind, string[]> = {
    spark: ["#fff3a8", "#ffd166", "#ffffff"],
    dust: ["#c9bda6", "#a89b84", "#ded3bf"],
    leaf: ["#7fbb62", "#4f9a52", "#a8d47a"],
    water: ["#bfe7ff", "#8fd0f0", "#e6f7ff"],
  };
  interface Particle {
    mesh: THREE.Mesh;
    material: THREE.MeshBasicMaterial;
    vel: THREE.Vector3;
    spin: THREE.Vector3;
    life: number;
    max: number;
  }
  const particles: Particle[] = [];
  for (let index = 0; index < 48; index += 1) {
    const material = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false });
    const mesh = new THREE.Mesh(particleGeometry.spark, material);
    mesh.visible = false;
    mesh.frustumCulled = false;
    scene.add(mesh);
    particles.push({ mesh, material, vel: new THREE.Vector3(), spin: new THREE.Vector3(), life: 0, max: 1 });
  }

  interface HitRing {
    mesh: THREE.Mesh;
    material: THREE.MeshBasicMaterial;
    life: number;
    max: number;
  }
  const hitRings: HitRing[] = [];
  for (let index = 0; index < 3; index += 1) {
    const material = new THREE.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.28, 22), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    scene.add(mesh);
    hitRings.push({ mesh, material, life: 0, max: 0.32 });
  }

  function spawnBurst(kind: ParticleKind, at: { x: number; y: number; z: number }, count: number): void {
    if (reducedMotion) return;
    sparkBursts += 1;
    let spawned = 0;
    for (const particle of particles) {
      if (spawned >= count) break;
      if (particle.life > 0) continue;
      spawned += 1;
      const palette = particleColors[kind];
      particle.material.color.set(palette[Math.floor(Math.random() * palette.length)]);
      particle.mesh.geometry = particleGeometry[kind];
      particle.mesh.position.set(
        at.x + (Math.random() - 0.5) * 0.5,
        at.y + Math.random() * 0.3,
        at.z + (Math.random() - 0.5) * 0.5,
      );
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.8 + Math.random() * 1.9;
      particle.vel.set(Math.cos(angle) * speed, 1.7 + Math.random() * 2.1, Math.sin(angle) * speed);
      particle.spin.set(Math.random() * 7, Math.random() * 7, Math.random() * 7);
      particle.max = 0.5 + Math.random() * 0.35;
      particle.life = particle.max;
      particle.mesh.scale.setScalar(0.85 + Math.random() * 0.5);
      particle.material.opacity = 1;
      particle.mesh.visible = true;
    }
  }

  function flashRing(at: { x: number; y: number; z: number }, color: string): void {
    if (reducedMotion) return;
    const ring = hitRings.find((candidate) => candidate.life <= 0) ?? hitRings[0];
    ring.material.color.set(color);
    ring.life = ring.max;
    ring.mesh.position.set(at.x, 0.06, at.z);
    ring.mesh.scale.setScalar(0.6);
    ring.mesh.visible = true;
  }

  function updateParticles(dt: number): void {
    for (const particle of particles) {
      if (particle.life <= 0) continue;
      particle.life -= dt;
      if (particle.life <= 0) {
        particle.mesh.visible = false;
        continue;
      }
      particle.vel.y -= 7.4 * dt;
      particle.mesh.position.addScaledVector(particle.vel, dt);
      if (particle.mesh.position.y < 0.04) {
        particle.mesh.position.y = 0.04;
        particle.vel.set(particle.vel.x * 0.6, 0, particle.vel.z * 0.6);
      }
      particle.mesh.rotation.x += particle.spin.x * dt;
      particle.mesh.rotation.y += particle.spin.y * dt;
      particle.mesh.rotation.z += particle.spin.z * dt;
      particle.material.opacity = Math.min(1, (particle.life / particle.max) * 1.5);
    }
    for (const ring of hitRings) {
      if (ring.life <= 0) continue;
      ring.life -= dt;
      if (ring.life <= 0) {
        ring.mesh.visible = false;
        continue;
      }
      const k = 1 - ring.life / ring.max;
      ring.mesh.scale.setScalar(0.6 + k * 2.8);
      ring.material.opacity = (1 - k) * 0.85;
    }
  }

  /* ---------------- 드롭 아이템 — 바닥에 톡 떨어졌다가 몸으로 슈욱 빨려 들어옵니다 ---------------- */
  const LOOT_ARC = 0.22; // 포물선으로 튕겨 나오는 시간
  const LOOT_REST = 0.45; // 바닥에 잠깐 머무는 시간
  const LOOT_MAGNET = 0.8; // 아바타 몸으로 빨려 들어와 사라지는 시간
  const lootColors: Record<string, string> = {
    log: "#8a5a34",
    branch: "#a87b52",
    plank: "#c8a97c",
    fiber: "#7fbb62",
    cotton: "#f4f1e4",
    berry: "#e05b74",
    fish: "#7fc8f0",
    stone: "#9a958c",
    brick: "#b8876a",
    "iron-ore": "#8d5a4a",
    "iron-ingot": "#9aa3ae",
    "copper-ore": "#d9843c",
    "copper-wire": "#e79b52",
    quartz: "#bfe7ff",
    glass: "#d8f2ff",
    "gold-ore": "#ffcf4d",
    "gold-ingot": "#ffd977",
    "magic-crystal": "#b388ff",
    scrap: "#8a7d6b",
    "circuit-board": "#4fae7a",
    "glow-core": "#9ff5ff",
    "cooling-core": "#8fd0f0",
    "precision-gear": "#c8d0da",
  };

  interface LootItem {
    mesh: THREE.Mesh;
    material: THREE.MeshLambertMaterial;
    active: boolean;
    t: number;
    delay: number;
    from: THREE.Vector3;
    land: THREE.Vector3;
    spin: THREE.Vector3;
    item: string;
    qty: number;
    rare: boolean;
  }
  const lootPool: LootItem[] = [];
  for (let index = 0; index < 28; index += 1) {
    const material = new THREE.MeshLambertMaterial({ color: "#ffd166", flatShading: true });
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), material);
    mesh.visible = false;
    mesh.frustumCulled = false;
    scene.add(mesh);
    lootPool.push({
      mesh,
      material,
      active: false,
      t: 0,
      delay: 0,
      from: new THREE.Vector3(),
      land: new THREE.Vector3(),
      spin: new THREE.Vector3(),
      item: "",
      qty: 1,
      rare: false,
    });
  }
  const lootGeometryCache = new Map<string, THREE.BufferGeometry>();
  function lootGeometryFor(item: string): THREE.BufferGeometry {
    const cached = lootGeometryCache.get(item);
    if (cached) return cached;
    let made: THREE.BufferGeometry;
    if (["log", "branch", "plank"].includes(item)) made = new THREE.BoxGeometry(0.13, 0.13, 0.28);
    else if (["fish", "berry"].includes(item)) made = new THREE.SphereGeometry(0.11, 8, 6);
    else if (["fiber", "cotton"].includes(item)) made = new THREE.IcosahedronGeometry(0.13, 0);
    else made = new THREE.OctahedronGeometry(0.15, 0);
    lootGeometryCache.set(item, made);
    return made;
  }

  function chestPoint(): { x: number; y: number; z: number } {
    return { x: player.x, y: 0.86, z: player.z };
  }

  /** 드롭을 노드·몹 자리에서 바닥으로 톡 튕겨 내보냅니다(잠시 뒤 아바타로 빨려 갑니다) */
  function spawnLoot(drops: LootDrop[], origin: { x: number; z: number }): void {
    let delay = 0;
    for (const drop of drops) {
      const count = Math.max(1, Math.min(3, Math.round(drop.qty || 1)));
      for (let index = 0; index < count; index += 1) {
        const entry = lootPool.find((candidate) => !candidate.active);
        if (!entry) return;
        const angle = Math.random() * Math.PI * 2;
        const radius = 0.5 + Math.random() * 0.7;
        entry.active = true;
        entry.t = 0;
        entry.delay = delay;
        entry.item = drop.item;
        entry.qty = drop.qty;
        entry.rare = drop.rare === true;
        entry.from.set(origin.x + (Math.random() - 0.5) * 0.3, 0.75, origin.z + (Math.random() - 0.5) * 0.3);
        entry.land.set(origin.x + Math.cos(angle) * radius, 0.14, origin.z + Math.sin(angle) * radius);
        entry.spin.set(2 + Math.random() * 4, 3 + Math.random() * 5, 2 + Math.random() * 4);
        entry.material.color.set(lootColors[drop.item] ?? (drop.rare ? "#fff3a8" : "#ffd166"));
        entry.mesh.geometry = lootGeometryFor(drop.item);
        entry.mesh.scale.setScalar(drop.rare ? 1.35 : 1);
        entry.mesh.position.copy(entry.from);
        entry.mesh.rotation.set(0, 0, 0);
        entry.mesh.visible = true;
        delay += 0.06;
      }
    }
  }

  function updateLoot(dt: number): void {
    for (const entry of lootPool) {
      if (!entry.active) continue;
      entry.t += dt;
      const t = entry.t - entry.delay;
      if (t < 0) {
        entry.mesh.visible = false;
        continue;
      }
      entry.mesh.visible = true;
      if (t < LOOT_ARC) {
        // 톡 튕겨 나와 바닥에 닿는 짧은 포물선
        const k = t / LOOT_ARC;
        entry.mesh.position.set(
          THREE.MathUtils.lerp(entry.from.x, entry.land.x, k),
          THREE.MathUtils.lerp(entry.from.y, entry.land.y, k) + Math.sin(Math.PI * k) * 0.55,
          THREE.MathUtils.lerp(entry.from.z, entry.land.z, k),
        );
        entry.mesh.rotation.x += entry.spin.x * dt;
        entry.mesh.rotation.z += entry.spin.z * dt;
      } else if (t < LOOT_REST) {
        // 바닥에 살짝 튕기며 머뭅니다
        const k = (t - LOOT_ARC) / (LOOT_REST - LOOT_ARC);
        entry.mesh.position.set(entry.land.x, entry.land.y + Math.sin(k * Math.PI) * 0.1, entry.land.z);
        entry.mesh.rotation.x += entry.spin.x * 0.3 * dt;
      } else if (t < LOOT_MAGNET) {
        // 아바타 몸으로 슈욱 — 점점 빠르게
        const k = (t - LOOT_REST) / (LOOT_MAGNET - LOOT_REST);
        const eased = k * k;
        const target = chestPoint();
        entry.mesh.position.set(
          THREE.MathUtils.lerp(entry.land.x, target.x, eased),
          THREE.MathUtils.lerp(entry.land.y, target.y, eased) + Math.sin(Math.PI * k) * 0.45,
          THREE.MathUtils.lerp(entry.land.z, target.z, eased),
        );
        entry.mesh.scale.setScalar((entry.rare ? 1.35 : 1) * (1 - 0.72 * k));
        entry.mesh.rotation.y += entry.spin.y * 2.4 * dt;
      } else {
        // 몸에 닿음 — 반짝하고 사라집니다
        entry.active = false;
        entry.mesh.visible = false;
        if (!reducedMotion) spawnBurst("spark", chestPoint(), 3);
        onLoot?.({ item: entry.item, qty: entry.qty, rare: entry.rare });
      }
    }
  }

  /** 채집·사냥 성공 — 대상이 쓰러지고 드롭이 튀어 나와 몸으로 빨려 들어옵니다.
   *  아직 도구를 휘두르는 중이면 **내려치는 순간**에 맞춰 시작합니다(나무가 먼저 쓰러지지 않게). */
  function harvest(kind: "node" | "monster", id: string, drops: LootDrop[] = []): void {
    if (swipe.id && !swipe.hitDone) {
      pendingHarvest.push({ kind, id, drops });
      return;
    }
    startHarvest(kind, id, drops);
  }

  function startHarvest(kind: "node" | "monster", id: string, drops: LootDrop[] = []): void {
    if (kind === "monster") {
      const entry = monsterEntries.find((candidate) => candidate.monster.id === id);
      if (!entry) return;
      entry.harvested = true;
      entry.goneAt = elapsed;
      entry.popAt = 0;
      /* 👑 v3.11.0 — 보스는 **3~5분** 뒤에 다시 나옵니다(방 지도가 정한 초).
         그동안 서버 쿨타임(20초)이 끝나도 보스는 나오지 않고, 화면에 남은 시간을 띄웁니다. */
      if (entry.boss && room?.bossRespawn) {
        entry.respawnAt = elapsed + room.bossRespawn;
        entry.readyIn = Math.round(room.bossRespawn);
      }
      spawnLoot(drops, { x: entry.group.position.x, z: entry.group.position.z });
      return;
    }
    const entry = nodeEntries.find((candidate) => candidate.node.id === id);
    if (!entry) return;
    entry.harvested = true;
    entry.goneAt = elapsed;
    entry.popAt = 0;
    spawnLoot(drops, { x: entry.node.x, z: entry.node.z });
  }

  function flushHarvest(): void {
    while (pendingHarvest.length) {
      const next = pendingHarvest.shift();
      if (next) startHarvest(next.kind, next.id, next.drops);
    }
  }

  function forwardPoint(): { x: number; y: number; z: number } {
    return {
      x: player.x + Math.sin(player.heading) * 0.95,
      y: 0.9,
      z: player.z + Math.cos(player.heading) * 0.95,
    };
  }

  function impactPoint(target: ActionTarget | null): { x: number; y: number; z: number } {
    if (target?.kind === "monster") {
      const entry = monsterEntries.find((candidate) => candidate.monster.id === target.id);
      if (entry) return { x: entry.group.position.x, y: 0.9, z: entry.group.position.z };
    }
    if (target?.kind === "node") {
      const entry = nodeEntries.find((candidate) => candidate.node.id === target.id);
      if (entry) {
        const height = entry.node.tool === "axe" ? 1.1 : entry.node.tool === "rod" ? 0.4 : 0.75;
        return { x: entry.node.x, y: height, z: entry.node.z };
      }
    }
    return forwardPoint();
  }

  function shakeTarget(target: ActionTarget): void {
    if (target.kind === "node") {
      const entry = nodeEntries.find((candidate) => candidate.node.id === target.id);
      if (entry) entry.hitAt = elapsed;
    } else {
      const entry = monsterEntries.find((candidate) => candidate.monster.id === target.id);
      if (entry) entry.hitAt = elapsed;
    }
  }

  /** ⚔️ 한 대 맞혔을 때 — HP를 깎고 번쩍임·넉백·게이지를 갱신하고 화면에 알립니다. */
  function damageMonster(entry: MonsterEntry, amount: number, crit: boolean): boolean {
    if (entry.harvested || entry.beaten) return false;
    const damage = Math.max(1, Math.round(amount));
    entry.hp = Math.max(0, entry.hp - damage);
    /* 🤝 v3.13.0 — 서버가 HP 를 정하는 방(2인 이상 파티)에서는 **내 화면에서 먼저 죽이지 않습니다.**
       서버 응답(applyBossHp)이 0 을 주는 순간에만 쓰러지므로, 파티원 화면과 항상 같은 HP 입니다. */
    const authoritative = serverBoss && entry.boss;
    if (authoritative && entry.hp <= 0) entry.hp = 1;
    entry.hitAt = elapsed;
    entry.flash = 0.26;
    // 🎯 v3.9.5 — 더 크게 튕겨 나가고(넉백), 맞는 순간 세상이 아주 잠깐 멈칫합니다.
    entry.knock = crit ? 0.62 : 0.5;
    hitStop = crit ? COMBAT.hitStopCrit : COMBAT.hitStop;
    lastHitStop = hitStop;
    shake = Math.min(0.3, (crit ? COMBAT.hitShake * 1.7 : COMBAT.hitShake));
    entry.hpBar?.set(hpRatio(entry.hp, entry.maxHp), entry.boss);
    const killed = entry.hp <= 0 && !authoritative;
    if (killed) entry.beaten = true;
    onMonsterHit?.({
      id: entry.monster.id,
      name: entry.boss ? `👑 ${entry.monster.name}` : entry.monster.name,
      damage,
      crit,
      killed,
      boss: entry.boss,
      hp: entry.hp,
      maxHp: entry.maxHp,
      x: entry.group.position.x,
      y: 1.4,
      z: entry.group.position.z,
    });
    return killed;
  }

  /** 내려치는 순간의 한 방 — 파티클·링·흔들림 */
  function strike(): void {
    const at = impactPoint(swipe.target);
    const kind: ParticleKind =
      swipe.id === "mine"
        ? "dust"
        : swipe.id === "chop" || swipe.id === "gather"
          ? "leaf"
          : swipe.id === "fish"
            ? "water"
            : "spark";
    spawnBurst(kind, at, swipe.id === "mine" ? 12 : 9);
    if (swipe.id === "mine" || swipe.id === "chop") {
      spawnBurst("spark", at, 3);
      // 🎯 v3.9.5 — 곡괭이·도끼는 손맛이 느껴지게 아주 짧게 멈칫 + 살짝 흔들림
      hitStop = Math.max(hitStop, 0.03);
      lastHitStop = hitStop;
      shake = Math.max(shake, 0.07);
    }
    flashRing(at, kind === "water" ? "#bfe7ff" : kind === "leaf" ? "#a8d47a" : kind === "dust" ? "#e2d6bd" : "#fff0b8");
    /* 🌙 v3.17.1 — 칼질 검기는 **3D 반달 검기 하나만** — 화면(DOM) 호는 겹침·방향 어긋님 때문에 지웠습니다.
       검기는 칼이 실제로 지나가는 위→아래 대각선 앞궤적에 맞춰 뜹니다(`taerinSlash3D`). */
    if (swipe.id === "attack" || swipe.id === "swing") {
      slashArc3d.play({
        x: player.x,
        z: player.z,
        heading: player.heading,
        y: 1.0,
        color: "#fff2c4",
        scale: 1.05,
      });
    }
    if (swipe.target) shakeTarget(swipe.target);
    /* ⚔️ 몬스터를 베었다면 — 이 순간에 실제로 HP가 깎입니다(무기 한 방 + 치명타). */
    if (swipe.target?.kind === "monster" && (swipe.id === "attack" || swipe.id === "swing")) {
      const entry = monsterEntries.find((candidate) => candidate.monster.id === swipe.target!.id);
      if (entry && !entry.harvested && !entry.beaten) {
        const swingScale = 0.88 + Math.random() * 0.24;
        const crit = Math.random() < critChance;
        const damage = Math.round(attackPower * swingScale * (crit ? COMBAT.critMul : 1));
        damageMonster(entry, damage, crit);
        spawnBurst("spark", { x: at.x, y: 1.1, z: at.z }, crit ? 16 : 10);
        flashRing({ x: at.x, y: 1.0, z: at.z }, crit ? "#ffd166" : "#fff0b8");
      }
    }
    flushHarvest();
  }

  function easeInOut(t: number): number {
    const clamped = Math.min(1, Math.max(0, t));
    return clamped * clamped * (3 - 2 * clamped);
  }

  /**
   * ⚔️ v3.9.3 — 한 번의 몸동작.
   * 예전에는 3구간을 툭툭 끊어 그려 팔이 끊겨 보였습니다. 이제 `taerinSwing.swingPose()` 의
   * **한 곡선**(위 +65° → 아래 -35° → 복귀 · easeInOut)을 인형과 VRM 이 함께 그립니다.
   * 연타는 `swipe.queued` 에 예약해 두었다가 끝난 순간 이어서 시작합니다(0 에서 뚝 끊기지 않음).
   */
  /** 🧪 v3.16.1 — 실기 검사용: 칼질을 특정 진행률에 **멈춰** 그립니다(중간 프레임 캡처). null 이면 해제. */
  let poseFreeze: number | null = null;

  function updateAction(dt: number): void {
    const rest = Math.min(1, dt * 12);
    const tool = toolMeshes.get(equipped);
    if (!swipe.id) {
      figure.body.rotation.y += (0 - figure.body.rotation.y) * rest;
      figure.body.rotation.x += (0 - figure.body.rotation.x) * rest;
      figure.arms[1].rotation.z += (0 - figure.arms[1].rotation.z) * rest;
      if (tool) tool.rotation.x += (TOOL_TILT[equipped] - tool.rotation.x) * rest;
      actionPose.armX *= 1 - rest;
      actionPose.armZ *= 1 - rest;
      actionPose.elbow *= 1 - rest;
      actionPose.shoulder *= 1 - rest;
      actionPose.wrist *= 1 - rest;
      actionPose.yaw *= 1 - rest;
      actionPose.pitch *= 1 - rest;
      /* 🆕 v3.17.0 — 전신 값도 함께 제자리로 돌아옵니다. */
      actionPose.knee *= 1 - rest;
      actionPose.crouch *= 1 - rest;
      actionPose.lunge *= 1 - rest;
      actionPose.leftArm *= 1 - rest;
      actionPose.arc *= 1 - rest;
      actionPose.playing = Math.abs(actionPose.armX) > 0.02;
      /* 🎣 v3.12.0 — 낙시 중 자세: 강 쪽으로 낙싯대를 내밀고 기다리거나(wait), 릴을 감습니다(reel). */
      if (fishPose === "wait" || fishPose === "reel") {
        const bob = Math.sin(elapsed * 2.2);
        const reel = fishPose === "reel" ? Math.sin((elapsed - fishPoseAt) * 11) : 0;
        const armX = fishPose === "reel" ? -1.0 + reel * 0.2 : -1.24 + bob * 0.05;
        figure.arms[1].rotation.x = armX;
        figure.arms[1].rotation.z = 0.08;
        figure.arms[0].rotation.x = fishPose === "reel" ? -0.5 - reel * 0.28 : -0.3 + bob * 0.04;
        figure.body.rotation.x = fishPose === "reel" ? -0.06 + reel * 0.02 : 0.06;
        if (tool) tool.rotation.x = TOOL_TILT.rod + (fishPose === "reel" ? reel * 0.14 : -0.06);
        actionPose.armX = -armX;
        actionPose.armZ = 0;
        actionPose.elbow = 0.28;
        actionPose.shoulder = 0;
        actionPose.wrist = fishPose === "reel" ? reel * 0.18 : 0;
        actionPose.pitch = figure.body.rotation.x;
        actionPose.yaw = 0;
        actionPose.playing = true;
      }
      return;
    }
    swipe.t += dt;
    if (poseFreeze !== null) swipe.t = poseFreeze;
    const heavy = !(swipe.id === "attack" || swipe.id === "swing");
    const pose = swingPose(swipe.t, swipe.dur, heavy);
    const p = pose.phase;
    let armX = 0;
    let armZ = 0;
    let toolX = TOOL_TILT[equipped];
    let vrmArmX = 0;
    let vrmArmZ = 0;
    let vrmElbow = 0;
    let vrmShoulder = 0;
    let vrmWrist = 0;
    if (swipe.id === "fish") {
      // 낚시 — 앞으로 내밀이고 잠시 기다렸다가 당겨 냅니다(부드러운 곡선 유지).
      if (p < 0.28) armX = -1.45 * easeInOut(p / 0.28);
      else if (p < 0.6) armX = -1.45 - 0.09 * Math.sin((p - 0.28) * 26);
      else armX = -1.45 + 1.95 * easeInOut((p - 0.6) / 0.4);
      toolX += 0.26 * Math.sin(p * Math.PI);
      vrmArmX = -armX;
    } else {
      // ⚔️ 인형 팔은 회전 부호가 반대(−가 앞으로 들기) — 같은 곡선을 부호만 뒤집어 씁니다.
      const arm = swingArmRadians(pose);
      vrmArmX = arm.armX;
      vrmArmZ = arm.armZ;
      vrmElbow = arm.elbow;
      vrmShoulder = arm.shoulder;
      vrmWrist = arm.wrist;
      armX = -arm.armX;
      armZ = arm.armZ;
      toolX += arm.elbow * 0.4 - arm.wrist * 0.5;
    }
    figure.arms[1].rotation.x = armX;
    figure.arms[1].rotation.z = armZ;
    /* 🆕 v3.17.0 —전신: 반대팔 균형 · 상체 비틀기 · 무게가 앞으로 실리며 골반이 내려앉습니다. */
    const body = swingBodyRadians(pose);
    figure.arms[0].rotation.x += body.leftArm * 0.5;
    figure.body.rotation.y = body.chestYaw * 0.8;
    figure.body.rotation.x = body.spine;
    figure.body.position.z = body.lunge * 0.55;
    figure.body.position.y -= body.crouch * 0.6;
    if (tool) tool.rotation.x = toolX;
    // 🧍 VRM — 인형과 같은 동작 값을 뼈에 겁니다(팔을 들고 내려찍기 · 전신).
    actionPose.armX = vrmArmX;
    actionPose.armZ = vrmArmZ;
    actionPose.elbow = vrmElbow;
    actionPose.shoulder = vrmShoulder;
    actionPose.wrist = vrmWrist;
    actionPose.yaw = body.chestYaw;
    actionPose.pitch = body.spine;
    actionPose.knee = body.knee;
    actionPose.crouch = body.crouch;
    actionPose.lunge = body.lunge;
    actionPose.leftArm = body.leftArm;
    actionPose.arc = body.arc;
    actionPose.playing = true;

    if (!swipe.hitDone && swipe.t >= swipe.hitAt) {
      swipe.hitDone = true;
      strike();
    }
    if (pose.done) {
      const next = swipe.queued;
      swipe.queued = null;
      swipe.t = 0;
      swipe.hitDone = true;
      if (next) {
        // 예약된 다음 한 방 — 곡선이 0° 로 돌아온 순간이라 이어 붙여도 끊기지 않습니다.
        swipe.id = next.id;
        swipe.target = next.target;
        swipe.dur = ACTION_SECONDS[next.id] ?? 0.5;
        swipe.hitAt = swipe.dur * (next.id === "fish" ? 0.55 : SWING_HIT_AT);
        swipe.hitDone = false;
      } else {
        swipe.id = null;
        swipe.target = null;
      }
    }
  }

  function turnToward(current: number, target: number, k: number): number {
    let diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * k;
  }

  function updatePlayer(dt: number): void {
    let wantX = 0;
    let wantZ = 0;
    if (player.target) {
      const dx = player.target.x - player.x;
      const dz = player.target.z - player.z;
      const distance = Math.hypot(dx, dz);
      if (distance < Math.max(0.16, player.stopAt)) player.target = null;
      else {
        const ease = Math.min(1, distance / 0.9);
        wantX = (dx / distance) * WALK_SPEED * ease;
        wantZ = (dz / distance) * WALK_SPEED * ease;
      }
    } else if (player.intent.lengthSq() > 0.004) {
      const { yaw } = orbit;
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const magnitude = Math.min(1, player.intent.length());
      const right = player.intent.x / Math.max(0.0001, player.intent.length());
      const forward = player.intent.y / Math.max(0.0001, player.intent.length());
      wantX = (right * cos - forward * sin) * WALK_SPEED * magnitude;
      wantZ = (-right * sin - forward * cos) * WALK_SPEED * magnitude;
    }
    const ease = 1 - Math.exp(-5.5 * dt);
    player.vx += (wantX - player.vx) * ease;
    player.vz += (wantZ - player.vz) * ease;
    if (Math.abs(player.vx) < 0.004) player.vx = 0;
    if (Math.abs(player.vz) < 0.004) player.vz = 0;

    const speed = Math.hypot(player.vx, player.vz);
    let moved = 0;
    if (speed > 0.001) {
      const next = slideStep(player.x + player.vx * dt, player.z + player.vz * dt);
      moved = Math.hypot(next.x - player.x, next.z - player.z);
      player.x = next.x;
      player.z = next.z;
      if (moved > 0.0004) {
        player.heading = turnToward(player.heading, Math.atan2(player.vx, player.vz), 1 - Math.exp(-9 * dt));
      }
    }
    const targetSwing = reducedMotion ? 0 : Math.min(1, speed / WALK_SPEED + 0.08);
    player.swing += (targetSwing - player.swing) * Math.min(1, dt * 7);
    /* 🚶 v3.16.2 — 보폭을 **속도에 맞춰** 늘립니다(4.6m/s 인데 0.62m 보폭이면 1초에 7걸음 = 다리 휘저음). */
    player.phase += moved * (Math.PI / strideForSpeed(WALK_SPEED));
    const swing = Math.sin(player.phase) * 0.62 * player.swing;
    figure.legs[0].rotation.x = swing;
    figure.legs[1].rotation.x = -swing;
    figure.arms[0].rotation.x = -swing * 0.62;
    figure.arms[1].rotation.x = swing * 0.62;
    walkPose.legLX = swing;
    walkPose.legRX = -swing;
    walkPose.armLX = -swing * 0.62;
    walkPose.armRX = swing * 0.62;
    figure.body.position.y =
      Math.abs(Math.sin(player.phase)) * 0.028 * player.swing +
      (player.swing < 0.2 ? Math.sin(elapsed * 1.3) * 0.008 : 0);
    figure.root.position.set(player.x, 0, player.z);
    figure.root.rotation.y = player.heading;

    /* 🎣 v3.12.0 — 낙시 자리에 **도착**했는지 — 자리에 맞춰 서서 강을 바라봅니다. */
    if (fishWalk) {
      const gap = Math.hypot(fishWalk.x - player.x, fishWalk.z - player.z);
      if (gap < 0.36) {
        player.x = fishWalk.x;
        player.z = fishWalk.z;
        player.vx = 0;
        player.vz = 0;
        player.target = null;
        player.heading = Math.PI; // 강(북쪽, -z)을 향해 섭니다
        figure.root.position.set(player.x, 0, player.z);
        figure.root.rotation.y = player.heading;
        const arrived = fishWalk.id;
        fishWalk = null;
        onFishingArrive?.(arrived);
      }
    }
  }

  function updateCamera(dt: number, shakeDt: number = dt): void {
    // 🕹️ v3.9.4 — 시점 회전을 지수 감속으로 부드럽게(손가락이 끊겨도 뚝 끊기지 않게)
    easeOrbit(orbit, orbitGoal, dt);
    const k = 1 - Math.exp(-4.2 * dt);
    orbitDist += (orbitDistTarget - orbitDist) * (1 - Math.exp(-9 * dt));
    const lead = CAMERA_LEAD * Math.min(1, zoomFactor);
    const follow = new THREE.Vector3(
      player.x - Math.sin(orbit.yaw) * lead,
      CAMERA_LOOK_HEIGHT,
      player.z - Math.cos(orbit.yaw) * lead,
    );
    const eye = new THREE.Vector3(
      follow.x + Math.sin(orbit.yaw) * Math.cos(orbit.pitch) * orbitDist,
      follow.y + Math.sin(orbit.pitch) * orbitDist,
      follow.z + Math.cos(orbit.yaw) * Math.cos(orbit.pitch) * orbitDist,
    );
    camera.position.lerp(eye, k);
    lookTarget.lerp(follow, k);
    /* 🎯 v3.9.5 — 맞히는 순간의 아주 작은 카메라 흔들림(데스크톱·폰 같은 값).
       흔들림은 화면이 아니라 카메라 자리에만 더하고, 다음 프레임에 제자리로 돌아갑니다. */
    if (shake > 0.0005) {
      camera.position.x += (Math.random() - 0.5) * shake;
      camera.position.y += (Math.random() - 0.5) * shake * 0.7;
      camera.position.z += (Math.random() - 0.5) * shake;
      shake *= Math.max(0, 1 - Math.min(1, shakeDt * 14));
    } else {
      shake = 0;
    }
    camera.lookAt(lookTarget);
    camera.position.y += Math.sin(player.phase) * 0.012 * player.swing;
  }

  function easeOutBack(t: number): number {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    const k = Math.min(1, Math.max(0, t));
    return 1 + c3 * (k - 1) ** 3 + c1 * (k - 1) ** 2;
  }

  function updateDecor(dt: number): void {
    /* 🪧 v3.17.1 — 가까운 팻말은 화면을 가리지 않게(거리 × 0.16m 이상으로 커지지 않음) */
    for (const sign of signScales) {
      const dist = camera.position.distanceTo(sign.sprite.position);
      const height = Math.min(sign.height, Math.max(0.25, dist * 0.16));
      sign.sprite.scale.set(height * 3.2, height, 1);
    }
    for (const entry of nodeEntries) {
      const ring = entry.group.userData.ring as THREE.Mesh | undefined;
      const sparkle = entry.group.userData.sparkle as THREE.Mesh | undefined;
      const ripple = entry.group.userData.ripple as THREE.Mesh | undefined;
      const label = entry.group.userData.label as THREE.Sprite | undefined;
      const shadow = entry.group.userData.shadow as THREE.Mesh | undefined;
      const body = entry.group.userData.body as THREE.Group | undefined;
      const ready = entry.readyIn <= 0;
      if (ring) {
        const material = ring.material as THREE.MeshBasicMaterial;
        material.color.set(ready ? "#ffffff" : "#8d8d8d");
        material.opacity = ready ? 0.35 + Math.sin(elapsed * 2 + entry.node.x) * 0.16 : 0.14;
      }
      if (sparkle) {
        sparkle.rotation.y += dt * 1.6;
        sparkle.position.y = 1.35 + Math.sin(elapsed * 2 + entry.node.x) * 0.08;
        sparkle.visible = ready;
      }
      if (ripple) {
        const scale = 0.9 + ((elapsed * 0.5) % 1) * 0.5;
        ripple.scale.setScalar(scale);
        (ripple.material as THREE.MeshBasicMaterial).opacity = ready ? 0.5 - ((elapsed * 0.5) % 1) * 0.35 : 0.12;
      }
      if (label) label.visible = !entry.harvested;
      if (shadow) shadow.visible = !entry.harvested;
      if (!body) continue;

      if (entry.harvested) {
        // 채집됨 — 나무는 쓰러지고(그루터기만), 광맥·덤불은 깨져 쏙 작아집니다
        const since = Math.max(0, elapsed - entry.goneAt);
        if (entry.node.tool === "axe") {
          body.rotation.z = -1.4 * easeInOut(Math.min(1, since / 0.45));
          body.scale.setScalar(1);
          body.visible = since < 0.62;
          if (entry.stump) entry.stump.visible = since > 0.22;
        } else if (entry.node.tool === "rod") {
          // 낚시터는 자리를 비우지 않습니다 — 반짝이는 링만 잠잠해집니다
          body.rotation.z = 0;
          body.scale.setScalar(1);
          body.visible = true;
        } else {
          const shrink = Math.min(1, since / 0.42);
          body.scale.setScalar(Math.max(0.04, 1 - 0.96 * easeInOut(shrink)));
          body.rotation.z = 0;
          body.visible = since < 0.6;
        }
        continue;
      }

      // 다시 살아 있음 — 리스폰 뒤 쑥 올라오는 등장
      body.visible = true;
      body.rotation.z = 0;
      body.rotation.x = 0;
      if (entry.stump) entry.stump.visible = false;
      if (entry.popAt > 0) {
        const k = Math.min(1, (elapsed - entry.popAt) / 0.45);
        body.scale.setScalar(0.2 + 0.8 * easeOutBack(k));
        if (k >= 1) entry.popAt = 0;
      } else {
        body.scale.setScalar(1);
      }
      // 도끼·곰광이가 닿은 순간 — 노드가 좌우로 흔들립니다
      const sinceHit = elapsed - entry.hitAt;
      if (sinceHit >= 0 && sinceHit < 0.45) {
        const decay = 1 - sinceHit / 0.45;
        body.rotation.z = Math.sin(sinceHit * 46) * 0.1 * decay;
        body.rotation.x = Math.cos(sinceHit * 38) * 0.05 * decay;
      }
    }
    for (const angler of anglers) {
      /* 🎣 강가 낚시꾼 — 팔을 살짝 흔들며 찌를 물끄러미 봅니다. */
      const bob = Math.sin(elapsed * 1.1 + angler.phase);
      angler.arm.rotation.x = -0.72 + bob * 0.05;
      angler.root.position.y = Math.abs(bob) * 0.01;
      angler.bobber.position.y = 0.14 + bob * 0.07;
    }
    for (const entry of monsterEntries) {
      const group = entry.group;
      // 몬스터마다 정해 둔 기본 몸집(v3.5.0) — 연출 배율은 여기에 곱합니다.
      const base = (group.userData.baseScale as number | undefined) ?? 1;
      const hpBar = entry.hpBar;
      /* 👑 v3.11.0 — 보스는 쓰러진 뒤 방 지도가 정한 3~5분이 지나야 다시 나옵니다. */
      if (entry.boss && entry.respawnAt > 0) {
        if (elapsed >= entry.respawnAt) {
          entry.harvested = false;
          entry.respawnAt = 0;
          entry.beaten = false;
          entry.hp = entry.maxHp;
          entry.readyIn = 0;
          entry.popAt = elapsed;
          entry.flash = 0;
          entry.knock = 0;
          entry.hitCool = 1.5;
          hpBar?.set(1, entry.boss);
        } else {
          entry.readyIn = Math.max(1, Math.ceil(entry.respawnAt - elapsed));
        }
      }
      if (entry.harvested) {
        // 쓰러져 쏙 사라집니다(리스폰 대기)
        const since = Math.max(0, elapsed - entry.goneAt);
        const k = Math.min(1, since / 0.4);
        const eased = easeInOut(k);
        group.visible = since < 0.55;
        group.scale.set(
          base * (1 - 0.85 * eased),
          base * Math.max(0.08, 1 - 1.05 * eased),
          base * (1 - 0.85 * eased),
        );
        group.rotation.z = 1.4 * eased;
        if (hpBar) hpBar.sprite.visible = false;
        continue;
      }
      group.visible = true;
      entry.phase += dt * 0.9;
      entry.flash = Math.max(0, entry.flash - dt);
      entry.knock = Math.max(0, entry.knock - dt * 2.4);
      entry.hitCool = Math.max(0, entry.hitCool - dt);
      /* 🎯 가까이 오면 **나를 향해 다가옵니다**(맞으면 반격) — 제자리 배회만 하지 않습니다. */
      const gapNow = Math.hypot(entry.group.position.x - player.x, entry.group.position.z - player.z);
      const aggro = !entry.beaten && gapNow < AGGRO_RADIUS;
      let x = entry.home.x + Math.cos(entry.phase) * entry.roam;
      let z = entry.home.z + Math.sin(entry.phase * 0.8) * entry.roam;
      if (aggro) {
        // 집(제자리)에서 LEASH_MONSTER 안까지만 따라옵니다.
        const dx = player.x - entry.home.x;
        const dz = player.z - entry.home.z;
        const away = Math.hypot(dx, dz);
        const room = Math.min(1, LEASH_MONSTER / Math.max(0.001, away));
        const target = { x: entry.home.x + dx * room, z: entry.home.z + dz * room };
        const toward = Math.hypot(target.x - entry.group.position.x, target.z - entry.group.position.z);
        const step = Math.min(toward, (entry.boss ? 1.5 : 2.1) * dt);
        if (toward > 0.001) {
          x = entry.group.position.x + ((target.x - entry.group.position.x) / toward) * step;
          z = entry.group.position.z + ((target.z - entry.group.position.z) / toward) * step;
        }
      }
      /* 💔 코앞이면 나를 때립니다 — 갑옷으로 줄어드는 계산은 화면이 합니다. */
      const nextGap = Math.hypot(x - player.x, z - player.z);
      if (vulnerable && hurtCool <= 0 && !entry.beaten && entry.readyIn <= 0 && nextGap <= COMBAT.monsterReach && entry.hitCool <= 0) {
        entry.hitCool = entry.boss ? COMBAT.bossHitGap : COMBAT.monsterHitGap;
        hurtCool = 0.9;
        // 🎯 v3.9.5 — 맞을 때도 화면이 살짝 흔들립니다(내가 맞은 게 보이게)
        shake = Math.max(shake, 0.19);
        onPlayerHurt?.({
          name: entry.boss ? `👑 ${entry.monster.name}` : entry.monster.name,
          amount: entry.monster.damage ?? monsterRawDamage(entry.monster.hp, entry.boss),
          boss: entry.boss,
          x,
          y: 1.3,
          z,
        });
      }
      // 맞은 쪽(나) 반대 방향으로 살짝 밀립니다 — 넉백
      const push = entry.knock;
      const awayX = entry.group.position.x - player.x;
      const awayZ = entry.group.position.z - player.z;
      const awayLen = Math.max(0.001, Math.hypot(awayX, awayZ));
      group.position.set(
        x + (awayX / awayLen) * push,
        Math.abs(Math.sin(entry.phase * 2.2)) * (entry.monster.look === "bat" ? 0.35 : 0.12),
        z + (awayZ / awayLen) * push,
      );
      group.rotation.y = aggro
        ? Math.atan2(player.x - x, player.z - z)
        : Math.atan2(entry.home.x - x, entry.home.z - z);
      const core = group.userData.core as THREE.Mesh | undefined;
      if (core) core.rotation.y += dt * 2.4;
      group.rotation.z = 0;
      // 서버 확인을 기다리는 동안(beaten) — 주저앉아 공격을 멈춥니다.
      if (entry.beaten) {
        group.rotation.x = 0.42;
        group.position.y = 0;
      } else {
        group.rotation.x = 0;
      }
      // 리스폰 뒤 다시 나타날 때 쑥
      if (entry.popAt > 0) {
        const k = Math.min(1, (elapsed - entry.popAt) / 0.45);
        group.scale.setScalar(base * (0.2 + 0.8 * easeOutBack(k)));
        if (k >= 1) entry.popAt = 0;
      } else {
        group.scale.setScalar(base);
      }
      const sinceHit = elapsed - entry.hitAt;
      if (sinceHit >= 0 && sinceHit < 0.42) {
        const decay = 1 - sinceHit / 0.42;
        group.scale.set(
          base * (1 + Math.sin(sinceHit * 44) * 0.14 * decay),
          base * (1 - 0.32 * decay),
          base * (1 + Math.sin(sinceHit * 44) * 0.14 * decay),
        );
        group.rotation.z = Math.sin(sinceHit * 52) * 0.16 * decay;
      }
      /* 피격 번쩍임 — 하얀 구가 번쩍 */
      const orb = group.userData.flashOrb as THREE.Mesh | undefined;
      if (orb) {
        const material = orb.material as THREE.MeshBasicMaterial;
        material.opacity = entry.flash > 0 ? Math.min(0.42, entry.flash * 1.9) : 0;
        orb.visible = entry.flash > 0;
      }
      if (hpBar) {
        hpBar.sprite.visible = entry.hp > 0;
        if (entry.flash > 0 || entry.beaten) hpBar.set(entry.hp / entry.maxHp, entry.boss);
      }
    }
  }

  /**
   * 🎯 v3.9.5 — 지금 때릴 수 있는 **정면 부채꼴(±60°) 안의 가장 가까운 대상**.
   * 폰에서 조이스틱을 미세하게 맞추지 못해도 한 칸 앞의 나무·몬스터에 손이 닿게 합니다.
   * (`near()` 는 배지·버튼 이름을 정하고, 이것은 "살짝 향해 때리기" 보정입니다.)
   */
  function assistTarget(): AimPick | null {
    const spots = [
      ...nodeEntries
        .filter((entry) => !entry.harvested && entry.readyIn <= 0)
        .map((entry) => ({ kind: "node" as const, id: entry.node.id, x: entry.node.x, z: entry.node.z })),
      ...monsterEntries
        .filter((entry) => !entry.harvested && !entry.beaten && entry.hp > 0 && entry.readyIn <= 0)
        .map((entry) => ({
          kind: "monster" as const,
          id: entry.monster.id,
          x: entry.group.position.x,
          z: entry.group.position.z,
          hp: entry.hp,
        })),
    ];
    return pickAimTarget({ x: player.x, z: player.z, heading: player.heading }, spots);
  }

  function near(): NearInfo | null {
    let best: NearInfo | null = null;
    for (const entry of nodeEntries) {
      const distance = Math.hypot(entry.node.x - player.x, entry.node.z - player.z);
      if (distance <= NEAR_NODE && (!best || distance < best.distance)) {
        best = {
          kind: "node",
          id: entry.node.id,
          name: entry.node.name,
          emoji: entry.node.emoji,
          distance,
          readyIn: entry.readyIn,
        };
      }
    }
    for (const entry of monsterEntries) {
      if (entry.harvested || entry.readyIn > 0) continue;
      const position = entry.group.position;
      const distance = Math.hypot(position.x - player.x, position.z - player.z);
      if (distance <= NEAR_MONSTER && (!best || distance < best.distance)) {
        best = {
          kind: "monster",
          id: entry.monster.id,
          name: entry.boss ? `👑 ${entry.monster.name}` : entry.monster.name,
          emoji: entry.monster.emoji,
          distance,
          readyIn: entry.readyIn,
          hp: entry.hp,
          maxHp: entry.maxHp,
          boss: entry.boss,
        };
      }
    }
    return best;
  }

  function bandInfo(): { id: string; label: string; short: string; emoji: string; note: string } | null {
    if (!room || !room.bands.length) return null;
    const band = bandAt(room, player.z);
    if (!band) return null;
    return { id: band.id, label: band.label, short: band.short, emoji: band.emoji, note: band.note };
  }

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  return {
    vrmState() {
      return {
        ready: Boolean(vrm?.ready()),
        facing: vrm?.facing() ?? null,
        foot: vrm?.foot() ? { minY: vrm!.foot()!.minY } : null,
        hands: vrm?.hands() ?? null,
        toolAim: (() => {
          if (!vrmTool) return null;
          const world = new THREE.Quaternion();
          vrmTool.getWorldQuaternion(world);
          const dir = new THREE.Vector3(0, 1, 0).applyQuaternion(world).normalize();
          return { x: Number(dir.x.toFixed(3)), y: Number(dir.y.toFixed(3)), z: Number(dir.z.toFixed(3)) };
        })(),
        bodyVisible: figure.body.visible,
        look: vrm?.look() ?? null,
        armRaise: vrm?.armRaise() ?? null,
        /* 🚶 v3.16.1 — 걷기 자세(무릎·팔꿈치 굽힘·골반 이동) — 실기 검사용 */
        gait: vrm?.gait() ?? null,
        armPeak: armPeak ? { min: Number(armPeak.min.toFixed(1)), max: Number(armPeak.max.toFixed(1)) } : null,
        actionSent: { armX: Number(actionPose.armX.toFixed(3)), playing: actionPose.playing },
      };
    },
    resetArmPeak() {
      armPeak = { min: 999, max: -999 };
    },
    /* 🧪 v3.16.1 — 칼질을 진행률(0~1)에 멈춰 세웁니다. 실기 캡처가 **애니메이션 중간 프레임**을
       정확히 찍기 위한 검사용 손잡이입니다(화면 동작에는 영향 없음). */
    /* 🧪 v3.16.1 — 검사용: 아바타 안의 메쉬 이름(장비·의상 정렬을 실기에서 확인) */
    avatarNames() {
      const out: string[] = [];
      vrm?.root?.()?.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (mesh.isMesh && node.name) out.push(node.name);
      });
      return out.slice(0, 80);
    },
    /* 🧪 v3.16.1 — 검사용: 아바타 몸을 잠시 가려 **갑옷만** 보이게 합니다(밀착 확인). */
    armorOnly(hidden: boolean) {
      const avatar = vrm?.root?.() ?? null;
      if (avatar) avatar.visible = !hidden;
      return { hidden, avatar: Boolean(avatar) };
    },
    freezeSwing(progress: number | null) {
      if (progress === null) {
        poseFreeze = null;
        swipe.id = null;
        swipe.queued = null;
        swipe.target = null;
        actionPose.playing = false;
        return { frozen: null, armRaise: vrm?.armRaise() ?? null };
      }
      const dur = ACTION_SECONDS.attack;
      const clamped = Math.min(0.995, Math.max(0, progress));
      poseFreeze = clamped * dur;
      swipe.id = "attack";
      swipe.dur = dur;
      swipe.target = null;
      swipe.hitAt = dur * SWING_HIT_AT;
      swipe.hitDone = true;
      swipe.queued = null;
      swipe.t = poseFreeze;
      figure.root.rotation.y = player.heading;
      updateAction(0);
      if (vrm?.ready()) {
        vrm.update({
          swing: 0,
          walking: false,
          idle: elapsed,
          pose: REST_VALUES,
          poseWeight: 0,
          action: {
            armX: actionPose.armX,
            armZ: actionPose.armZ,
            elbow: actionPose.elbow,
            shoulder: actionPose.shoulder,
            wrist: actionPose.wrist,
            leftArm: actionPose.leftArm,
            bodyPitch: actionPose.pitch,
            bodyYaw: actionPose.yaw,
            knee: actionPose.knee,
            crouch: actionPose.crouch,
            lunge: actionPose.lunge,
          },
        });
        aimVrmTool();
      }
      return { frozen: Number(clamped.toFixed(3)), armRaise: vrm?.armRaise() ?? null, sent: { armX: Number(actionPose.armX.toFixed(3)) } };
    },
    /** 🌙 v3.17.0 — 3D 반달 검기 상태(검사용: 실제로 떴는지) */
    slashArcState() {
      return slashArc3d.state();
    },
    probeArm(rad: number) {
      if (!vrm?.ready()) return null;
      const before = vrm.armRaise();
      vrm.update({
        swing: 0,
        walking: false,
        idle: 0,
        pose: REST_VALUES,
        poseWeight: 0,
        action: { armX: rad, armZ: 0, elbow: 0, shoulder: 0 },
      });
      return { before, after: vrm.armRaise() };
    },
    frame(dt) {
      /* 🎯 v3.9.5 — 히트 스톱: 내려치는 순간 40ms 동안 세상을 15% 속도로 늦춥니다.
         프레임을 건너뛰지 않고 시간만 늦춰 그리므로 60fps 가 그대로 유지됩니다. */
      let step = dt;
      if (hitStop > 0) {
        hitStop = Math.max(0, hitStop - dt);
        step = dt * 0.15;
      }
      elapsed += step;
      hurtCool = Math.max(0, hurtCool - step);
      updatePlayer(step);
      updateAction(step);
      slashArc3d.update(step);
      /* 🤝 v3.13.0 — 파티원 걷기·공격 모션 */
      updateMates(step);
      /* 🧍 VRM — 걷기 스윙과 동작을 뼈에 겁니다(다리·팔이 함께 움직입니다). */
      if (vrm?.ready()) {
        vrm.update({
          swing: Math.sin(player.phase) * 0.62 * player.swing,
          walking: player.swing > 0.12,
          /* 🚶 v3.16.1 — 이동 거리로 쌓은 다리 위상과 걷기 세기를 그대로 넘깁니다(자연스러운 보행). */
          walkPhase: player.phase,
          walkWeight: player.swing,
          idle: elapsed,
          pose: REST_VALUES,
          poseWeight: 0,
          action: actionPose.playing || Math.abs(actionPose.armX) > 0.02
            ? {
                armX: actionPose.armX,
                armZ: actionPose.armZ,
                elbow: actionPose.elbow,
                shoulder: actionPose.shoulder,
                wrist: actionPose.wrist,
                leftArm: actionPose.leftArm,
                bodyPitch: actionPose.pitch,
                bodyYaw: actionPose.yaw,
                /* 🆕 v3.17.0 — 전신: 무릎 굽힘·골반 내려앉기·몸 앞으로 실리기 */
                knee: actionPose.knee,
                crouch: actionPose.crouch,
                lunge: actionPose.lunge,
              }
            : undefined,
        });
        aimVrmTool();
        if (armPeak) {
          const raise = vrm.armRaise();
          if (raise) {
            armPeak.max = Math.max(armPeak.max, raise.right);
            armPeak.min = Math.min(armPeak.min, raise.right);
          }
        }
      }
      /* ⚔️ v3.16.1 — 뼈가 다 움직인 **뒤에** 갑옷을 뼈 자세에 맞춰 다시 놓습니다(한 프레임도 안 어긋나게). */
      syncBodyGear();
      updateCamera(dt, step);
      updateDecor(step);
      updateParticles(step);
      updateLoot(step);
      // 갈아 낀 도구가 작게 튀어나오며 나타납니다
      const equippedTool = toolMeshes.get(equipped);
      if (equippedTool?.visible) {
        const base = (equippedTool.userData.baseScale as number | undefined) ?? 1;
        const k = Math.min(1, Math.max(0, (elapsed - equipAt) / 0.22));
        equippedTool.scale.setScalar(base * (0.82 + 0.18 * easeInOut(k)));
      }
      guide.update(step, { x: player.x, z: player.z });
      renderer.render(scene, camera);
    },
    resize(width, height) {
      if (!width || !height) return;
      viewWidth = width;
      viewHeight = height;
      camera.aspect = width / height;
      camera.fov = fovFor(camera.aspect);
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      orbitDistTarget = baseDist() * zoomFactor;
    },
    setAttack(attack: number) {
      attackPower = Math.max(1, Math.round(attack));
    },
    setCritChance(chance: number) {
      critChance = Math.min(1, Math.max(0, chance));
    },
    /* ⚔️ v3.13.0 — 장착한 던전 무기·방어구 외형(장착·해제·강제 강화 모두 이 두 길로) */
    setWeaponGear(look: GearLook | null) {
      if (
        (look?.baseId ?? "") === (weaponGear?.baseId ?? "") &&
        (look?.level ?? -1) === (weaponGear?.level ?? -1)
      ) {
        return;
      }
      applyWeaponGear(look);
    },
    setArmorGear(look: GearLook | null) {
      if (
        (look?.baseId ?? "") === (armorGear?.baseId ?? "") &&
        (look?.level ?? -1) === (armorGear?.level ?? -1)
      ) {
        return;
      }
      applyArmorGear(look);
    },
    /* ⚔️ v3.14.0 — 방어구 4부위를 한 번에(상의·하의·장갑·신발) */
    setBodyGear(looks: BodyGearView | null) {
      const next = looks ?? {};
      const same = (["top", "bottom", "gloves", "shoes"] as const).every((slot) => {
        const before = bodyGear[slot];
        const after = next[slot] ?? null;
        return (before?.baseId ?? "") === (after?.baseId ?? "") && (before?.level ?? -1) === (after?.level ?? -1);
      });
      if (same) return;
      applyBodyGear(next);
    },
    bodyFit() {
      return fit;
    },
    gearState() {
      const sword = toolMeshes.get("sword");
      /** 장갑(VRM) — 손뼈는 손 좌표에 붙어 있어, 손의 몸 좌표를 그대로 알려 줍니다. */
      function handAnchor(): { minY: number; maxY: number; centerY: number } {
        const hand = vrm?.rightHand() ?? null;
        if (!hand) return { minY: 0, maxY: 0, centerY: 0 };
        hand.updateWorldMatrix(true, false);
        const local = figure.root.worldToLocal(new THREE.Vector3().setFromMatrixPosition(hand.matrixWorld));
        return {
          minY: Number((local.y - 0.08).toFixed(3)),
          maxY: Number((local.y + 0.1).toFixed(3)),
          centerY: Number(local.y.toFixed(3)),
        };
      }
      const topMesh = bodyMeshes.get("top") ?? null;
      const swordAim = (() => {
        if (!vrmTool) return undefined;
        const world = new THREE.Quaternion();
        vrmTool.getWorldQuaternion(world);
        const dir = new THREE.Vector3(0, 1, 0).applyQuaternion(world).normalize();
        return { x: Number(dir.x.toFixed(3)), y: Number(dir.y.toFixed(3)), z: Number(dir.z.toFixed(3)) };
      })();
      const parts = (["top", "bottom", "gloves", "shoes"] as const)
        .map((slot) => {
          const look = bodyGear[slot];
          if (!look) return null;
          const meshes = slot === "gloves" && gloveMeshes.length ? gloveMeshes : ([bodyMeshes.get(slot)].filter(Boolean) as THREE.Group[]);
          if (!meshes.length) return null;
          const anchor =
            (meshes[0].userData.anchor as { minY: number; maxY: number; centerY: number } | undefined) ??
            (slot === "gloves" && vrm?.ready()
              ? handAnchor()
              : { minY: 0, maxY: 0, centerY: 0 });
          return {
            slot,
            baseId: look.baseId,
            pieces: meshes.reduce((sum, mesh) => sum + mesh.children.length, 0),
            anchor,
            extra: meshes[0].userData.cape ?? null,
            /* ⚔️ v3.16.1 — 이 파츠가 **어떤 뼈에 붙었는지**(실기 검사용). */
            bones: boundBoneNames(meshes[0]),
            /* 실기 검사용 — 몸 좌표에서 갑옷이 차지하는 범위(몸보다 바깥인지 확인) */
            box: (() => {
              const world = new THREE.Box3().setFromObject(meshes[0]);
              const min = figure.root.worldToLocal(world.min.clone());
              const max = figure.root.worldToLocal(world.max.clone());
              const round = (v: number) => Number(v.toFixed(3));
              return {
                x: [round(Math.min(min.x, max.x)), round(Math.max(min.x, max.x))],
                y: [round(Math.min(min.y, max.y)), round(Math.max(min.y, max.y))],
                z: [round(Math.min(min.z, max.z)), round(Math.max(min.z, max.z))],
              };
            })(),
          };
        })
        .filter(Boolean) as { slot: string; baseId: string; pieces: number; anchor: { minY: number; maxY: number; centerY: number } }[];
      return {
        weapon: weaponGear
          ? {
              baseId: weaponGear.baseId,
              level: weaponGear.level,
              shape: String(sword?.userData.shape ?? "sword"),
              pieces: sword?.children.length ?? 0,
              visible: Boolean(sword?.visible),
              aim: swordAim,
            }
          : null,
        armor:
          armorGear && topMesh
            ? {
                baseId: armorGear.baseId,
                level: armorGear.level,
                shape: String(topMesh.userData.shape ?? "plate"),
                pieces: topMesh.children.length,
                attached: topMesh.parent === figure.root ? "vrm-body" : "figure-body",
              }
            : null,
        parts,
        fit,
        /* 🧍 v3.16.1 — 입고 있는 옷(3D 의상) 바깥 크기 실측값(검사용) */
        cloth: fit.rig?.cloth ?? {},
      };
    },
    setPartyMates,
    partyMates() {
      return [...mateEntries.values()].map((entry) => ({
        id: entry.view.id,
        nickname: entry.view.nickname,
        weapon: entry.weapon ? String(entry.view.weapon?.baseId ?? "") : null,
        armor: entry.armor ? String(entry.view.armor?.baseId ?? "") : null,
      }));
    },
    /* 🤝 v3.13.0 — 파티 던전: 보스 HP 권한을 서버로 넘기고, 서버 HP 를 그대로 반영 */
    setServerBossAuthority(on: boolean) {
      serverBoss = Boolean(on);
    },
    applyBossHp(id: string, hp: number) {
      const entry = monsterEntries.find((candidate) => candidate.monster.id === id);
      if (!entry) return;
      const next = Math.max(0, Math.min(entry.maxHp, Math.round(hp)));
      entry.hp = next;
      entry.hpBar?.set(hpRatio(next, entry.maxHp), entry.boss);
      if (next <= 0) {
        if (!entry.harvested) {
          entry.beaten = true;
          startHarvest("monster", id, []);
        }
        return;
      }
      /* 서버가 다시 살렸으면(리젠·복구) 다시 세웁니다. */
      if (entry.harvested || entry.beaten) {
        entry.harvested = false;
        entry.beaten = false;
        entry.respawnAt = 0;
        entry.readyIn = 0;
        entry.goneAt = 0;
        entry.popAt = elapsed;
      }
    },
    setVulnerable(on: boolean) {
      vulnerable = on;
    },
    screenOf(x: number, y: number, z: number) {
      const point = new THREE.Vector3(x, y, z).project(camera);
      return {
        x: (point.x * 0.5 + 0.5) * viewWidth,
        y: (-point.y * 0.5 + 0.5) * viewHeight,
        visible: point.z < 1 && Math.abs(point.x) < 1.2 && Math.abs(point.y) < 1.2,
      };
    },
    reviveMonster(id: string) {
      const entry = monsterEntries.find((candidate) => candidate.monster.id === id);
      if (!entry) return;
      entry.beaten = false;
      entry.harvested = false;
      entry.respawnAt = 0;
      entry.hp = Math.max(1, Math.round(entry.maxHp * 0.25));
      entry.hpBar?.set(hpRatio(entry.hp, entry.maxHp), entry.boss);
      entry.hitCool = 1.2;
    },
    bossId: () => bossEntry?.monster.id ?? null,
    bossReadyIn: () =>
      bossEntry && bossEntry.respawnAt > 0 ? Math.max(0, Math.ceil(bossEntry.respawnAt - elapsed)) : 0,
    bandInfo,
    fishingState: () => ({
      slots: (room?.fishingSlots ?? []).map((slot) => ({
        id: slot.id,
        no: slot.no,
        x: slot.x,
        z: slot.z,
        angler: Boolean(slot.angler),
      })),
      near: (() => {
        const found = near();
        if (!found || found.kind !== "node") return null;
        return (room?.fishingSlots ?? []).some((slot) => slot.id === found.id) ? found.id : null;
      })(),
      walking: Boolean(fishWalk),
      arrived: fishWalk === null && fishPose !== "none",
      me: { x: Number(player.x.toFixed(2)), z: Number(player.z.toFixed(2)) },
      pose: fishPose,
    }),
    monsterState: (id: string) => {
      const entry = monsterEntries.find((candidate) => candidate.monster.id === id);
      if (!entry) return null;
      return {
        hp: entry.hp,
        maxHp: entry.maxHp,
        boss: entry.boss,
        x: entry.group.position.x,
        z: entry.group.position.z,
      };
    },
    nodeReadyIn: (id: string) => nodeEntries.find((candidate) => candidate.node.id === id)?.readyIn ?? 0,
    setMoveIntent(right, forward) {
      player.intent.set(right, forward);
      if (Math.abs(right) + Math.abs(forward) > 0.01) {
        player.target = null;
        /* 🎣 낙시 자리로 걸어가던 중 손가락으로 움직이면 그대로 둡니다(내 의도 우선). */
        fishWalk = null;
      }
    },
    stop() {
      player.intent.set(0, 0);
      player.target = null;
      player.vx = 0;
      player.vz = 0;
      fishWalk = null;
    },
    /** 🎣 v3.12.0 — 낙시 자리로 걸어가 자리 잡기(도착하면 onFishingArrive) */
    fishTo(spot) {
      if (!spot) {
        fishWalk = null;
        return;
      }
      fishWalk = { id: spot.id, x: spot.x, z: spot.z };
      player.target = clamp(spot.x, spot.z);
      player.stopAt = 0.12;
      player.intent.set(0, 0);
    },
    setFishingPose(pose) {
      if (fishPose === pose) return;
      fishPose = pose;
      fishPoseAt = elapsed;
    },
    monsterReadyIn(id) {
      return monsterEntries.find((entry) => entry.monster.id === id)?.readyIn ?? 0;
    },
    roomSigns: () => [...roomSignLabels],
    floorPatches: () => groundPatchCount,
    debugProps() {
      const out: { kind: string; x: number; z: number; h: number }[] = [];
      for (const child of decor.children) {
        const box = new THREE.Box3().setFromObject(child);
        const size = new THREE.Vector3();
        box.getSize(size);
        out.push({
          kind: `${child.type}:${(child.children[0] as THREE.Mesh | undefined)?.geometry?.type ?? ""}`,
          x: Math.round((box.min.x + box.max.x) / 2),
          z: Math.round((box.min.z + box.max.z) / 2),
          h: Math.round(size.y),
        });
      }
      return out;
    },
    orbit(dx, dy) {
      addOrbit(orbitGoal, dx, dy, {
        yawSpeed: 0.006,
        pitchSpeed: 0.0045,
        minPitch: ORBIT_MIN_PITCH,
        maxPitch: ORBIT_MAX_PITCH,
      });
    },
    resetOrbit() {
      orbit.yaw = 0;
      orbit.pitch = ORBIT_DEFAULT_PITCH;
      orbitGoal.yaw = orbit.yaw;
      orbitGoal.pitch = orbit.pitch;
      zoomFactor = startZoom();
      orbitDistTarget = baseDist() * zoomFactor;
    },
    touchState: () => ({
      intent: { right: player.intent.x, forward: player.intent.y },
      magnitude: player.intent.length(),
      yaw: orbit.yaw,
      pitch: orbit.pitch,
      zoom: zoomFactor,
    }),
    zoomBy(factor) {
      zoomFactor = Math.min(1.6, Math.max(0.4, zoomFactor * factor));
      orbitDistTarget = baseDist() * zoomFactor;
    },
    playerPose: () => ({ x: player.x, z: player.z, heading: player.heading, walking: player.swing > 0.15 }),
    assistTarget,
    fxState: () => ({
      hitStop: Number(hitStop.toFixed(3)),
      lastHitStop: Number(lastHitStop.toFixed(3)),
      shake: Number(shake.toFixed(3)),
      sparks: sparkBursts,
      assists: assistHits,
    }),
    walkTo(x, z) {
      player.target = clamp(x, z);
      player.stopAt = 0.16;
    },
    hitTest(ndcX, ndcY) {
      pointer.set(ndcX, ndcY);
      raycaster.setFromCamera(pointer, camera);
      const objects: THREE.Object3D[] = [figure.root, gate];
      for (const entry of nodeEntries) objects.push(entry.group);
      for (const entry of monsterEntries) if (!entry.harvested && entry.readyIn <= 0) objects.push(entry.group);
      /* 🧑‍🤝‍🧑 v3.16.0 — 같은 던전에 서 있는 파티원도 눌러서 파티·귓속말·친구 메뉴를 엽니다. */
      for (const entry of mateEntries.values()) objects.push(entry.figure.root);
      const hits = raycaster.intersectObjects(objects, true);
      for (const hit of hits) {
        let object: THREE.Object3D | null = hit.object;
        while (object) {
          const data = object.userData?.hit as FieldHit | undefined;
          if (data) return data;
          object = object.parent;
        }
      }
      return null;
    },
    near,
    setCooldowns(map) {
      // 아직 내려치는 중이면(서버가 빨리 답해도) 나무가 먼저 사라지지 않게 미룹니다.
      const deferVisual = swipe.id !== null || pendingHarvest.length > 0;
      for (const entry of nodeEntries) {
        const next = Math.max(0, Math.round(map[`node:${entry.node.id}`] ?? 0));
        if (next > 0 && !entry.harvested && !deferVisual) {
          // 화면을 새로 열었는데 이미 쿨타임 — 연출 없이 빈 자리로 보입니다
          entry.harvested = true;
          entry.goneAt = -10;
        }
        if (entry.harvested && next === 0) {
          entry.harvested = false;
          entry.popAt = elapsed;
        }
        entry.readyIn = next;
      }
      for (const entry of monsterEntries) {
        /* 👑 보스는 서버 쿨타임(20초)이 아니라 방 지도(3~5분)가 다시 나오는 때를 정합니다. */
        if (entry.boss && room?.bossRespawn) continue;
        const next = Math.max(0, Math.round(map[`monster:${entry.monster.id}`] ?? 0));
        if (next > 0 && !entry.harvested && !deferVisual) {
          entry.harvested = true;
          entry.goneAt = -10;
        }
        if (entry.harvested && next === 0) {
          entry.harvested = false;
          entry.popAt = elapsed;
          // 다시 나오면 HP가 가득 찬 새 몬스터입니다(보통 몬스터·보스 모두).
          entry.hp = entry.maxHp;
          entry.beaten = false;
          entry.flash = 0;
          entry.knock = 0;
          entry.hpBar?.set(1, entry.boss);
        }
        entry.readyIn = next;
      }
    },
    setGuide(target) {
      guide.set(target ? { x: target.x, z: target.z } : null);
    },
    guideDistance: () => guide.distance({ x: player.x, z: player.z }),
    guideArrived: () => guide.arrived({ x: player.x, z: player.z }),
    setTool(kind) {
      equipTool(kind);
    },
    action(id, target) {
      const seconds = ACTION_SECONDS[id] ?? 0.5;
      /* 🎯 v3.9.5 — 대상 없이 누른 공격·휘두르기도 **정면 부채꼴 안에 대상이 있으면**
         그쪽으로 살짝 돌아가 때립니다(헛스윙 스트레스 줄이기). */
      let aim = target ?? null;
      if (!aim && (id === "attack" || id === "swing")) {
        const assisted = assistTarget();
        if (assisted) {
          aim = { x: assisted.x, z: assisted.z, kind: assisted.kind, id: assisted.id };
        }
      }
      /* 🎯 보정으로 때린 횟수 — 평소 사거리(4.4m) 밖의 몬스터에 손이 닿은 경우입니다(검사용). */
      if (aim && aim.kind === "monster" && Math.hypot(aim.x - player.x, aim.z - player.z) > NEAR_MONSTER) {
        assistHits += 1;
      }
      /* ⚔️ v3.9.3 — 연타해도 팔이 0에서 뚝 끊기지 않게.
         지금 스윙이 돌고 있으면 바로 t=0 으로 되돌리지 않고 **한 번 예약**해 두었다가,
         이번 스윙이 0° 로 돌아오는 순간 이어서 다음 스윙을 시작합니다. */
      if (swipe.id) {
        swipe.queued = { id, target: aim };
        if (aim) {
          player.heading = Math.atan2(aim.x - player.x, aim.z - player.z);
        }
        return;
      }
      swipe.id = id;
      swipe.t = 0;
      swipe.dur = seconds;
      swipe.hitAt = seconds * (id === "fish" ? 0.55 : SWING_HIT_AT);
      swipe.hitDone = false;
      swipe.queued = null;
      swipe.target = aim;
      // 걸어가며 미끄러지듯 때리지 않게 — 그 자리에 서서 휘두릅니다
      player.target = null;
      player.vx = 0;
      player.vz = 0;
      player.stopAt = 0.16;
      /* 🎣 v3.12.0 — 낙시는 **자리에 도착한 뒤** 던지는 동작만 합니다.
         (대상 쪽으로 돌아서거나 디디면 강을 등지게 되어 자리가 틀어졌습니다.) */
      if (aim && id !== "fish") {
        player.heading = Math.atan2(aim.x - player.x, aim.z - player.z);
        figure.root.rotation.y = player.heading;
        /* 대상이 한 칼 닿는 거리보다 멀면 앞으로 살짝 디딥니다(순간이동 아님). */
        const stepIn = stepInSpot({ x: player.x, z: player.z }, aim);
        if (stepIn) {
          player.target = clamp(stepIn.x, stepIn.z);
          player.stopAt = 0.16;
        }
      }
    },
    acting: () => swipe.id !== null,
    harvest,
    atGate() {
      return Math.hypot(player.x - gateSpot.x, player.z - gateSpot.z) < 1.6;
    },
    teleport(x: number, z: number) {
      const spot = clamp(x, z);
      player.x = spot.x;
      player.z = spot.z;
      player.target = null;
      player.vx = 0;
      player.vz = 0;
      fishWalk = null;
      figure.root.position.set(player.x, 0, player.z);
    },
    dispose() {
      vrm?.dispose();
      vrm = null;
      /* 🧑‍🤝‍🧑 v3.16.0 — 파티원 VRM 을 **먼저** 씬에서 떼어 냅니다.
       * (아래 scene 순회가 템플릿과 함께 쓰는 VRM 기하까지 지우는 것을 막습니다.) */
      for (const entry of mateEntries.values()) entry.vrm?.dispose();
      mateEntries.clear();
      guide.dispose();
      renderer.dispose();
      scene.traverse((node) => {
        if (node instanceof THREE.Mesh || node instanceof THREE.Sprite) {
          node.geometry?.dispose?.();
          const material = node.material as THREE.Material | THREE.Material[] | undefined;
          const list = Array.isArray(material) ? material : material ? [material] : [];
          for (const entry of list) {
            /* 🧹 v3.11.0 — 글자·이모지 스프라이트의 캔버스 텍스처도 함께 버립니다
               (방을 여러 번 오갈 때 텍스처가 GPU 에 남지 않게). */
            const map = (entry as THREE.MeshBasicMaterial).map;
            map?.dispose?.();
            entry.dispose();
          }
        }
      });
      renderer.forceContextLoss?.();
    },
  };
}
