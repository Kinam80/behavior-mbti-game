/**
 * 🌳 태린이 지도 — 3D 마을 길.
 *
 * 카메라는 내 캐릭터 **뒤쪽 위**에서 길을 내려다봅니다. 길을 누르면 그 자리로 아장아장
 * 걸어가고, 위아래로 끌면 앞뒤로 걸어갑니다. 길 양옆 건물·동물을 누르면 각자 할 일을 합니다.
 *
 * 가볍게 돌도록
 * - 외부 모델(GLB) 없이 기본 도형만, 정적인 것은 정점 색을 구워 한 메시로 합칩니다.
 * - 진짜 그림자 맵 대신 발밑 동그란 그림자를 씁니다.
 * - 픽셀 비율은 **폰 1.5 · PC 1.75** 를 넘기지 않고(v3.9.0), 프레임이 계속 느리면 스스로 더 낮춥니다.
 * - 발밑 높이는 그 자리의 바닥(돌길 0.12 · 차도 0.18 · 잔디 0.02)을 **실제로 재서** 맞춥니다(v3.9.0).
 */

import * as THREE from "three";
import { addOrbit, easeOrbit, type OrbitGoal } from "./taerinInput";
import {
  CLOUD_SPOTS,
  CROSSWALK_Z,
  DOOR_NEAR_RADIUS,
  PLACE_BLOCKERS,
  START_POSITION,
  VILLAGE_FAR_Z,
  VILLAGE_NEAR_Z,
  WORLD_BOUNDS,
  WORLD_PLACES,
  clampWalk,
  doorPointFor,
  type WorldPlace,
} from "./taerinWorldPlaces";
import {
  cameraClearance,
  slideStep,
  type Blockers,
  type CircleBlocker,
} from "./taerinWorldCollision";
import {
  CAR_FOLLOW_GAP,
  PEDESTRIAN_GAP,
  PEDESTRIAN_RADIUS,
  anybodyOnCrosswalk,
  crosswalkStopX,
  pedestrianInLane,
  stepCar,
  type CarObstacle,
  type PointLike,
} from "./taerinTraffic";
import {
  DEFAULT_WALK_STEP,
  legSwingForSpeed,
  strideForSpeed,
  walkSpeedOf,
} from "./taerinWalkSpeed";
import { emoteById, type EmoteDef, type EmotePose } from "./taerinEmotes";
import { blendPose, figurePose, poseById, REST_VALUES, type PoseValues } from "./taerinPoses";
import { mountVrmAvatar, readVrmScale, type VrmRig } from "./taerinVrm";
import type { GaitPose } from "./taerinGait";
import type { VrmLookState } from "./taerinVrmLook";
/* 🧑‍🤝‍🧑 v3.16.0 — 친구도 **자기 VRM**으로 섭니다(블록 인형은 로드 실패 때만). */
import { memberLookKey, mountMemberAvatar, type MemberAvatar } from "./taerinMemberAvatar";
import { buildEditorProp, propDef, type WorldPropKind } from "./taerinProps3D";
import {
  buildTransformAura,
  createDefenseLayer,
  type DefenseEvent,
} from "./taerinDefense3D";
import { createSharedHunt, type SharedWaveInput } from "./taerinSharedHunt3D";
import { createTowerLayer, type TowerEvent } from "./taerinTower3D";
import type { DefenseLevels, Equipment, TransformForm, WaveMonster } from "./taerinDefense";
import { combatProfile, type CombatProfile } from "./taerinCombat";
import { createHeroLayer, type HeroEvent } from "./taerinHeroes3D";
import {
  buildAvatarFigure,
  buildArchGate,
  buildCar,
  buildCloud,
  buildCritter,
  buildCrossingSignals,
  buildKid,
  buildPlace,
  makeCelestial,
  makeUmbrella,
  makeCrossing,
  makeDistantHills,
  makeDoorPaths,
  makeFence,
  makeFlowers,
  makeFurniture,
  makeGround,
  makeLampHalos,
  makeLamps,
  makeNightWindows,
  makePath,
  makeRain,
  makeSky,
  makeStars,
  makeTrees,
  paintSky,
  paintSign,
  TREE_SPOTS,
  type BuiltCloud,
  type CarKind,
  type CritterId,
  type Figure,
  type MulboraLook,
} from "./taerinWorldArt";
import type { SkyLook } from "./taerinSky";
import type { AvatarParts } from "./taerinAvatar";
import { createGuide, type Guide3D } from "./taerinGuide3D";
import { createQualityWatch, isMobileLike, scenePixelRatio } from "./taerinPerf";
import { RUN_SPEED, runBlend, speedWithRun } from "./taerinWalkSpeed";
import { SWING_SECONDS, swingArmRadians, swingBodyRadians, swingPose } from "./taerinSwing";
import { createSlashArc } from "./taerinSlash3D";

export type WorldHitData =
  | { kind: "place"; place: WorldPlace }
  | { kind: "critter"; id: CritterId }
  /** 내 캐릭터를 직접 눌렀을 때 — 캐릭터 창을 엽니다 */
  | { kind: "player" }
  /** 🧑‍🤝‍🧑 v3.16.0 — 다른 사람의 VRM·이름표를 눌렀을 때 — 파티·귓속말·친구 메뉴 */
  | { kind: "member"; id: string; nickname: string }
  /** 입구 현판을 눌렀을 때 — 주인이면 글자를 고칩니다 */
  | { kind: "gate" }
  /** 🏰 v3.15.0 — 방어 타워(또는 옆의 경찰 NPC)를 눌렀을 때 — `[방어 타워 강화]` 를 엽니다 */
  | { kind: "tower" };

export interface WorldBeat {
  key: string;
  x: number;
  y: number;
  visible: boolean;
  /** 가까울수록 진하게 — 멀리 있는 이름표가 화면을 덮지 않게 */
  opacity: number;
}

/** 초대 방으로 함께 걷는 친구 한 명 — 서버가 준 자리·아바타·걷기·이모트 */
export interface FriendPose {
  id: string;
  nickname: string;
  avatar: AvatarParts;
  x: number;
  z: number;
  yaw: number;
  walking: boolean;
  /** 이모트를 시작한 지 지난 시간(ms). 없으면 동작을 멈춥니다. */
  emote?: { id: string; ageMs: number } | null;
}

interface FriendEntry {
  id: string;
  /** 아바타 모습이 바뀌면 인형을 다시 만드는 데 쓰는 지문 */
  key: string;
  figure: Figure;
  /** 🧑‍🤝‍🧑 v3.16.0 — 그 사람이 꾸민 VRM(없으면 null — 블록 인형이 보입니다) */
  vrm: MemberAvatar | null;
  /** 이름표·말풍선에서 눌렀을 때 그 사람 메뉴를 열기 위한 이름 */
  nickname: string;
  /** 우산을 펴면 이름표·말풍선도 우산 위로 올라갑니다 */
  labelAnchor: THREE.Object3D;
  sayAnchor: THREE.Object3D;
  /** 손 소품으로 우산을 골랐으면 비가 안 와도 펴 둡니다 */
  umbrellaProp: boolean;
  x: number;
  z: number;
  yaw: number;
  tx: number;
  tz: number;
  tyaw: number;
  walking: boolean;
  phase: number;
  swing: number;
  /** ⚡ v3.9.0 — 그 자리의 바닥 높이(발이 길에 묻하지 않게) */
  groundY: number;
  emote: { def: EmoteDef; start: number } | null;
  walk: { legLX: number; legRX: number; armLX: number; armRX: number };
}

/** 3D 인형에 보이는 파츠만 — 이 값이 바뀌면 친구를 다시 그립니다. */
function avatarLookKey(parts: AvatarParts): string {
  return memberLookKey(parts);
}

/** 🎨 편집기에서 놓은 3D 소품 하나 */
export interface WorldEditorProp {
  id: string;
  kind: WorldPropKind;
  x: number;
  z: number;
  /** 회전(도) — 기본 0, `↻ 45°` 로 45도씩 */
  rot: number;
  /** 크기 배율 */
  scale: number;
}

/** 🎨 3D 배치 편집기 — 화면이 소품을 놓고·옮기고·지웁니다. */
export interface WorldEditorApi {
  /** 땅 좌표에 소품 하나를 만듭니다 */
  add: (kind: WorldPropKind, x: number, z: number) => WorldEditorProp;
  /** 소품 값 바꾸기(자리·회전·크기) */
  update: (id: string, patch: Partial<Pick<WorldEditorProp, "x" | "z" | "rot" | "scale">>) => void;
  remove: (id: string) => void;
  /** 📑 복제 — 조금 옆에 하나 더 */
  duplicate: (id: string) => WorldEditorProp | null;
  list: () => WorldEditorProp[];
  /** 저장해 둔 배치를 한 번에 되살립니다(불러오기·초기화) */
  setAll: (props: WorldEditorProp[]) => void;
  select: (id: string | null) => void;
  selected: () => string | null;
  /** 화면 좌표(NCD)에서 소품 찾기 — 없으면 null */
  pick: (ndcX: number, ndcY: number) => string | null;
  /** 화면 좌표(NCD) → 땅 위 자리 */
  ground: (ndcX: number, ndcY: number) => { x: number; z: number } | null;
}

export interface TaerinWorld {
  anchors: { key: string; object: THREE.Object3D }[];
  frame: (dt: number) => void;
  resize: (width: number, height: number) => void;
  hitTest: (ndcX: number, ndcY: number) => WorldHitData | null;
  walkToPointer: (ndcX: number, ndcY: number) => void;
  nudge: (id: CritterId) => void;
  walkTo: (x: number, z: number) => void;
  playerPosition: () => { x: number; z: number };
  /** 미니맵·전체 지도·초대 방 동기화가 쓰는 내 자리·방향·걷는 중 여부 */
  playerPose: () => { x: number; z: number; heading: number; walking: boolean };
  /** 화면 드래그 — 360도 좌우 회전 + 상하 시점(땅 아래로 내려가지 않게) */
  orbit: (dx: number, dy: number) => void;
  /** 시점을 내 캐릭터 뒤(처음 각도)로 되돌립니다 */
  resetOrbit: () => void;
  /** 두 손가락 벌리기·마우스 휠 — 1보다 작으면 클로즈업, 크면 멀리 */
  zoomBy: (factor: number) => void;
  /** 지금 줌 배율 (1 = 기본) */
  zoomLevel: () => number;
  /** 조이스틱·키보드 이동 — 카메라가 보는 방향 기준 (right 오른쪽, forward 앞) */
  setMoveIntent: (right: number, forward: number) => void;
  /** 초대 방 친구들 — 들어오고 나가는 사람을 맞춰 그립니다 */
  setFriends: (friends: FriendPose[]) => void;
  /** 방에 함께 있는 동안 길의 장식 아이들(지나가는 아이·어른)을 잠시 감춥니다 */
  setCrowd: (joined: boolean) => void;
  /** 걷기 속도 바꾸기 (1·2·3단계 버튼) */
  setSpeed: (speed: number) => void;
  /** 지금 걷기 속도 */
  speed: () => number;
  /** 지금 문 앞에 서 있는 건물 id (없으면 null) */
  doorNear: () => string | null;
  /** 감정표현 시작 — 모르는 이름이면 false */
  playEmote: (id: string) => boolean;
  /** 🪑 공용 자세(서기·앉기·눕기·포옹) — 걷기 시작하면 서기로 돌아옵니다 */
  setPose: (id: string) => boolean;
  pose: () => string;
  /** 🧍 VRM 아바타가 로드됐는지(검사·화면 안내) */
  vrmState: () => { loaded: boolean; scale: number; look: VrmLookState | null };
  /** 🎨 VRM 아바타 크기 배율 실시간 조절(편집기) */
  setVrmScale: (mult: number) => void;
  vrmScale: () => number;
  /** 🧍 VRM 팔 방향 — T포즈(양팔 벌림) 여부를 검사합니다 */
  vrmArms: () => { left: { x: number; y: number; z: number }; right: { x: number; y: number; z: number } } | null;
  /** 🎨 3D 배치 편집기 */
  editor: WorldEditorApi;
  /** 현판 글자 바꾸기 (주인 전용 편집) */
  setGateTitle: (title: string, subtitle?: string) => void;
  /** 지금 시각에 맞는 하늘·조명으로 바꿉니다 (분: 0~1440) */
  setLook: (look: SkyLook, minutes: number) => void;
  /** 비·바람의 세기 (0~1) — 빗줄기와 구름 흐름이 따라갑니다 */
  setWeather: (rain: number, wind: number) => void;
  /** 내 자리에서 가장 가까운 차가 얼마나 가까운지 0(멀리)~1(바로 옆) */
  trafficNear: () => number;
  /** 지금 걷는 속도(초당 거리) — 발자국 소리 빠르기에 씁니다 */
  speedNow: () => number;
  /** 🏃 v3.17.0 — 자동 달리기 상태(0 걷기~1 달리기 · 계속 이동한 시간 · 실제 속도) */
  runState: () => { run: number; hold: number; speed: number; base: number; moving: boolean };
  syncLabels: (width: number, height: number, emit: (beat: WorldBeat) => void) => void;
  /** 3D 자리 → 화면 px — 맞은 자리에 데미지 숫자를 띄울 때 씁니다 */
  screenOf: (x: number, y: number, z: number) => { x: number; y: number; visible: boolean };
  /** 🧭 목표 핀 + 바닥 화살표 — 아이템 [획득 경로] 의 길 안내 */
  setGuide: (target: { x: number; z: number } | null) => void;
  /**
   * ⚔️ v3.17.0 — **소굴 토벌 전용 내려베기**(전신 칼질). 이미 휘두르는 중이면 무시.
   * 타격 순간은 `WorldOptions.onLairStrikeHit` 으로 알립니다.
   */
  lairStrike: () => boolean;
  /** 지금 토벌 칼질이 재생 중인가 */
  lairSwinging: () => boolean;
  /** 검기(반달 호) 상태 — 검사용 */
  slashArcState: () => { count: number; visible: boolean; life: number; at: { x: number; y: number; z: number } };
  /** 목표까지 남은 거리(없으면 Infinity) */
  guideDistance: () => number;
  /** ⚡ v3.9.0 — 지금 화질(pixelRatio)·초당 프레임·폰 여부 (검사·안내용) */
  perf: () => { pixelRatio: number; fps: number; mobile: boolean; cap: number };
  /** 🕹️ v3.9.4 — 지금 이동 입력·시점 각도(데드존·회전 한계 검사용) */
  touchState: () => {
    intent: { right: number; forward: number };
    magnitude: number;
    yaw: number;
    pitch: number;
    zoom: number;
  };
  /** 🎥 v3.9.5 — 건물 가림 보정 정도(1 = 그대로, 작을수록 카메라가 캐릭터 쪽으로 당겨짐) */
  cameraClearance: () => number;
  /** 🧍 v3.9.0 — VRM 발이 바닥에 닿는지(실기 검사용): 발밑 경계와 지금 바닥 높이 */
  vrmFoot: () => {
    ready: boolean;
    minY: number | null;
    leftFootY: number | null;
    rightFootY: number | null;
    groundY: number;
  };
  /** 🗡️ v3.9.0 — 검날이 향하는 월드 방향(역수 그립 검사용). 위(+y)·앞이어야 정상 */
  vrmWeaponAim: () => { x: number; y: number; z: number } | null;
  /** 🞞 v3.9.0 — VRM 이 보는 방향과 인형(이동)이 보는 방향 — 같아야 앞으로 걸어갑니다 */
  vrmFacing: () => { vrm: { x: number; z: number } | null; body: { x: number; z: number }; dot: number } | null;
  /** 🞞 v3.9.1 — 두 손의 월드 좌표(걷기 때 양팔이 앞뒤로 교차하는지 검사) */
  vrmHands: () => { left: { x: number; y: number; z: number }; right: { x: number; y: number; z: number } } | null;
  /** ⚔️ v3.9.3 — 두 팔이 몸 앞(+)/뒤(-) 몇 도인지(마을 휘두르기 검사) */
  vrmArmRaise: () => { left: number; right: number } | null;
  /** 🚶 v3.16.2 — 지금 걷기 자세(무릎·발목·몸통) — 라이브에서 무릎이 뒤로 굽는지 숫자로 확인 */
  vrmGait: () => (GaitPose & { weight: number; phase: number }) | null;
  /** 🧑‍🤝‍🧑 v3.16.0 — 검사용: 지금 카메라 거리·화각(줌이 실제로 걸렸는지) */
  cameraState: () => { dist: number; target: number; aspect: number; fov: number; clear: number; zoom: number };
  /**
   * 🧑‍🤝‍🧑 v3.16.0 — 검사용: 지금 씬에 서 있는 **다른 사람**의 아바타 상태.
   * "그 사람이 블록 인형이 아니라 VRM 으로 서 있는가"를 숫자로 확인합니다(실기 스크린샷과 함께).
   */
  friendAvatars: () => {
    id: string;
    nickname: string;
    /** 그 사람 VRM 이 섰는가 */
    vrm: boolean;
    /** 블록 인형 몸이 보이는가(VRM 이 서면 false) */
    block: boolean;
    /** 그 사람이 고른 모습(성별·머리·옷) — 서버가 준 그대로 */
    look: string;
    x: number;
    z: number;
  }[];
  /** 🎨 v3.9.1 — 마을 VRM 이 입은 꾸미기 상태 */
  vrmLook: () => { hairColor: string; outfit: string; outfitColor: string; decorNames: string[] } | null;
  /** 🛡️ 10분 웨이브 방어 — 방어선·몬스터·발사·드롭 */
  defense: {
    setLevels: (levels: DefenseLevels) => void;
    startWave: (
      monsters: WaveMonster[],
      waveNumber: number,
      allyPoliceLevel?: number,
      spawn?: { x?: number; z?: number },
    ) => void;
    stopWave: () => void;
    active: () => boolean;
    kills: () => number;
    alive: () => number;
    total: () => number;
    /** 아바타가 검을 휘두른다 — 앞쪽 3.6m 안의 몬스터를 벱니다 */
    attack: () => void;
    /**
     * ⚔️ v3.17.0 — **소굴 토벌 타격**: `reach` 안 가장 가까운 몬스터 한 마리를 벱니다(방향 무관).
     * 처치는 `player` 로 세어 보상에 들어갑니다.
     */
    strikeNearest: (
      x: number,
      z: number,
      reach: number,
      amount: number,
      crit?: boolean,
    ) => { hit: boolean; killed: boolean; name: string; x: number; z: number; hp: number; maxHp: number; boss: boolean } | null;
    /** 🦸 히어로·타워 **총공격** — 반경 안 몬스터를 한 번에 때립니다 */
    strikeArea: (x: number, z: number, radius: number, amount: number, by?: "hero" | "player") => number;
    /** 지금 살아 있는 몬스터 자리(검사·미니맵) */
    spots: () => { x: number; z: number; hp: number; maxHp: number; boss: boolean; name: string }[];
    /** 💔 기절·무적 중에는 몬스터가 때리지 않습니다 */
    setVulnerable: (on: boolean) => void;
    /** 내 전투 값(무기·갑옷 반영) — 화면이 HP 바에 보여 줍니다 */
    profile: () => CombatProfile;
    /** 지금 서 있는 방어 유닛(경찰·특공대·포탑) — 교전을 검사합니다 */
    defenders: () => { x: number; z: number; kind: keyof DefenseLevels; level: number }[];
  };
  /**
   * 🏰 v3.15.0 — **방어 타워 한 개(1~5단계)**. 마을 방어는 이것 하나뿐입니다.
   * 타워는 늘 마을에 서 있고, 습격이 열리면 몬스터 5마리를 스스로 쏘아 막습니다.
   */
  tower: {
    setLevel: (level: number) => void;
    level: () => number;
    startRaid: (level?: number) => boolean;
    stopRaid: () => void;
    active: () => boolean;
    kills: () => number;
    shots: () => number;
    alive: () => number;
    total: () => number;
    remaining: () => number;
    spots: () => { name: string; x: number; z: number; hp: number; maxHp: number; dead: boolean }[];
    base: () => { x: number; z: number };
    top: () => { x: number; y: number; z: number };
    units: () => { kind: "tower" | "police"; x: number; z: number; level: number }[];
    /** 이 타워 겹이 만들어진 시각(검사용) */
    createdAt: () => number;
  };
  /**
   * 🌍 공용 웨이브(v3.6.0) — **서버가 준** 몬스터·포탑을 그대로 그립니다.
   * 웨이브가 끝나면(`active:false`) 남은 몬스터를 즉시 전부 지웁니다.
   * (v3.15.0 마을 습격은 방어 타워가 맡으므로 마을에서는 쓰지 않습니다 — 사냥터 방·던전은 그대로)
   */
  hunt: {
    set: (wave: SharedWaveInput | null) => void;
    active: () => boolean;
    spots: () => { id: string; x: number; z: number; hp: number; maxHp: number; boss: boolean; name: string }[];
    turretSpots: () => { id: string; x: number; z: number }[];
    hit: (id: string, damage: number, crit?: boolean) => { kind: string; hp: number; maxHp: number } | null;
  };
  /** 🛡️ 습격 때 방어선 앞으로 순간이동(카메라도 함께) — 마을 입구 현판에 가리지 않게 */
  teleport: (x: number, z: number) => void;
  /** 🗡️ 검은별 교환소 무기·갑옷 — 아바타 모습에 바로 반영 */
  setEquipment: (equipment: Equipment) => void;
  /** ✨ 10분 변신 — 오라·날개·왕관 */
  setTransform: (form: TransformForm | null) => void;
  /** 🦸 동네 주민 히어로 5종 — 영입한 사람만 서고, 각성하면 길로 달려 나갑니다 */
  heroes: {
    setUnlocked: (ids: string[]) => void;
    summon: (heroId: string) => boolean;
    active: () => boolean;
    spots: () => { id: string; name: string; x: number; z: number; state: string }[];
    stateOf: (heroId: string) => string;
    effects: () => number;
  };
  dispose: () => void;
}

export interface WorldOptions {
  canvas: HTMLCanvasElement;
  avatar: AvatarParts;
  star?: boolean;
  mulboraLook?: MulboraLook;
  reducedMotion?: boolean;
  /** 🧍 v3.7.0 — VRoid `.vrm` 고퀄 아바타 쓰기(로드 전·실패 시 로폴리) */
  vrm?: boolean;
  /** 마지막으로 서 있던 자리 — 건물에 들어갔다 돌아와도 그 자리에 섭니다 */
  startAt?: { x: number; z: number } | null;
  /** 걷기 속도 — 고른 단계의 값(없으면 2단계) */
  speed?: number;
  /** 현판에 쓸 제목·한 줄 (주인이 바꿨으면 그 글자로) */
  gateTitle?: string;
  gateSubtitle?: string;
  /** 내 아바타가 아직 없는 신규 방문자 — 인형은 세우지 않고 마을만 둘러봄 */
  hidePlayer?: boolean;
  /** 🛡️ 웨이브 전투 — 몬스터 쓰러짐·돌파·드롭 (화면이 토스트·보상에 씁니다) */
  onDefenseEvent?: (event: DefenseEvent) => void;
  /** 처음부터 입고 있는 무기·갑옷 (검은별 교환소에서 바꾼 것) */
  equipment?: Equipment;
  /** 처음부터 변신 중이면 그 모습 */
  transform?: TransformForm | null;
  /** 🦸 처음부터 영입해 둔 히어로 id */
  heroes?: string[];
  /** 🦸 히어로 각성·필살기·복귀 (화면이 각성 컷인·긴급 속보를 띄웁니다) */
  onHeroEvent?: (event: HeroEvent) => void;
  /** 🏰 v3.15.0 — 방어 타워 단계(1~5)와 타워 연출(발사·피해·처치·습격 종료) */
  towerLevel?: number;
  onTowerEvent?: (event: TowerEvent) => void;
  /**
   * ⚔️ v3.17.0 — **소굴 토벌 전용 내려베기**의 타격 순간.
   * 화면이 이 순간에 실제 피해(`defense.strikeNearest`)를 넣어, 기다리지 않고 우두머리를 직접 잡습니다.
   */
  onLairStrikeHit?: (info: { x: number; z: number; heading: number }) => void;
  onContextLost?: () => void;
}

/**
 * 카메라 — 내 캐릭터를 중심으로 **360도 둘러보는** 궤도 카메라입니다.
 * - yaw: 좌우 회전(라디안). 0 이면 캐릭터 뒤(입구 쪽)에서 길을 내려다봅니다.
 * - pitch: 상하 시점. 땅 아래로 내려가지 않게 최소값을 둡니다.
 */
const ORBIT_DEFAULT_PITCH = 0.32;
/**
 * 🕹️ v3.9.4 — 위아래 시점의 상·하한.
 * 하한을 0.06(3°)에서 0.14(8°)로 올렸습니다 — 예전에는 시점을 끝까지 내리면 카메라가
 * 사람 눈높이에 붙어 **건물·울타리 뒤가 통째로 가렸습니다**. 이제는 항상 조금 위에서
 * 내려다보므로 벽 뒤에 서도 발밑과 길이 보입니다. 상한은 1.10(63°) — 더 올리면
 * 거의 수직이라 캐릭터가 점처럼 보였습니다.
 */
const ORBIT_MIN_PITCH = 0.14;
const ORBIT_MAX_PITCH = 1.1;
/** 세로로 긴 폰 화면은 조금 더 멀리서 — 넓어진 길 양옆 건물까지 한눈에 */
const ORBIT_DIST = { portrait: 23.5, wide: 21.0 };
/** 줌 한계 — 너무 가까이(바닥 뚫기)도, 너무 멀리도 가지 않게 */
const ORBIT_ZOOM_MIN = 0.3;
const ORBIT_ZOOM_MAX = 1.6;
const ORBIT_FOV_PORTRAIT = 74;
const CAMERA_LOOK_HEIGHT = 1.5;
/**
 * 캐릭터보다 조금 앞을 바라봐 캐릭터가 화면 가운데보다 살짝 아래에 서게 합니다.
 *
 * 폰(390px) 세로 화면 실측: 이 값이 5.0 일 때 아바타는 머리 54.8% ~ 발 60.3% 에 서고,
 * 하단 조이스틱 원은 77~86% 에 있습니다(간격 약 143px). 예전 값 11.0 은 발이 74% 라
 * 조이스틱 원 안으로 들어가 캐릭터가 가려졌습니다. 값을 키우면 아바타가 화면 아래로
 * 내려가므로, 조이스틱·하단 카드와 겹치지 않는 55~62% 범위를 넘기지 마세요.
 * (시점을 360도로 돌려도 아바타는 카메라가 도는 중심이라 화면 위치가 그대로입니다.)
 */
const CAMERA_LEAD = 5.0;
const ORBIT_KEY_SPEED = 0.006;
const ORBIT_PITCH_SPEED = 0.0045;
const LABEL_FADE_START = 26;
const LABEL_FADE_END = 50;

/** 위아래로 오가는 값(장식 아이가 걷는 데 씁니다) */
function pingPong(value: number, span: number): { distance: number; forward: boolean } {
  const cycle = ((value % (span * 2)) + span * 2) % (span * 2);
  return { distance: cycle < span ? cycle : span * 2 - cycle, forward: cycle < span };
}

export function createTaerinWorld(options: WorldOptions): TaerinWorld {
  const { canvas, avatar, star = false, reducedMotion = false } = options;

  /* ⚡ v3.9.0 — 폰은 pixelRatio 상한 1.5. dpr 3 폰이 3.0 으로 그리면 픽셀이 4배라 프레임이 반으로 떨어집니다. */
  const mobile = isMobileLike();
  const ratio = scenePixelRatio(window.devicePixelRatio || 1, mobile);
  const renderer = new THREE.WebGLRenderer({
    canvas,
    // 고해상도 화면에서는 픽셀이 촘촘해 계단이 보이지 않으니 MSAA 를 끕니다(폰에서 훨씬 가볍습니다).
    antialias: !mobile && ratio < 1.5,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(ratio);
  renderer.setSize(canvas.clientWidth || 390, canvas.clientHeight || 844, false);

  const scene = new THREE.Scene();
  const background = new THREE.Color("#bfe3ff");
  scene.background = background;
  const fog = new THREE.Fog("#d8efff", 52, 120);
  scene.fog = fog;

  // 세로로 긴 폰 화면에서는 화각을 조금 넓혀 길 양옆 건물이 함께 들어오게 합니다.
  const aspectOf = (width: number, height: number) => width / Math.max(1, height);
  const fovFor = (aspect: number) => (aspect < 0.75 ? ORBIT_FOV_PORTRAIT : 62);
  const startAspect = aspectOf(canvas.clientWidth || 390, canvas.clientHeight || 844);
  const camera = new THREE.PerspectiveCamera(fovFor(startAspect), startAspect, 0.1, 320);
  /* 🌙 v3.17.0 — 소굴 토벌 칼질의 **반달 검기** (평화로운 마을에서는 보이지 않습니다) */
  const slashArc3d = createSlashArc(scene, camera, { color: "#ffe9b0" });

  /* ---------------- 시점(360도 회전 · 핀치 줌) ---------------- */
  const orbit: OrbitGoal = { yaw: 0, pitch: ORBIT_DEFAULT_PITCH };
  /** 🕹️ v3.9.4 — 손가락이 만든 목표 각도. 실제 각도(orbit)는 여기로 부드럽게 따라갑니다. */
  const orbitGoal: OrbitGoal = { yaw: 0, pitch: ORBIT_DEFAULT_PITCH };
  const baseDistFor = (aspect: number) => (aspect < 0.75 ? ORBIT_DIST.portrait : ORBIT_DIST.wide);
  let zoomFactor = 1;
  let orbitDist = baseDistFor(startAspect);
  let orbitDistTarget = orbitDist;
  const spawn = clampWalk(options.startAt?.x ?? START_POSITION.x, options.startAt?.z ?? START_POSITION.z);
  const lookTarget = new THREE.Vector3(spawn.x, CAMERA_LOOK_HEIGHT, spawn.z - CAMERA_LEAD);
  camera.position.set(
    lookTarget.x + Math.sin(orbit.yaw) * Math.cos(orbit.pitch) * orbitDist,
    lookTarget.y + Math.sin(orbit.pitch) * orbitDist,
    lookTarget.z + Math.cos(orbit.yaw) * Math.cos(orbit.pitch) * orbitDist,
  );
  camera.lookAt(lookTarget);

  /* ---------------- 빛 ---------------- */
  const hemi = new THREE.HemisphereLight(0xeaf8ff, 0xb8d9a0, 1.5);
  scene.add(hemi);
  const ambient = new THREE.AmbientLight(0xffffff, 0.3);
  scene.add(ambient);
  const sunLight = new THREE.DirectionalLight(0xfff4df, 1.3);
  sunLight.position.set(9, 16, 10);
  scene.add(sunLight);

  /* ---------------- 하늘·땅·길 ---------------- */
  const sky = makeSky();
  scene.add(sky);
  const stars = makeStars();
  scene.add(stars);
  const celestial = makeCelestial();
  scene.add(celestial.group);
  scene.add(makeDistantHills());
  /* 🦶 v3.9.0 — 발밑 높이를 재기 위해 바닥면들을 따로 들고 있습니다.
   * 돌길 판석은 윗면 0.12, 차도 0.18, 인도 0.11, 잔디 0.02 입니다 —
   * 예전에는 캐릭터를 y=0 에 세워 발이 길에 10cm 가량 묻혔습니다. */
  const groundGroup = makeGround();
  scene.add(groundGroup);
  const pathGroup = makePath();
  scene.add(pathGroup);
  const crossingGroup = makeCrossing(CROSSWALK_Z);
  scene.add(crossingGroup);
  const crossingSignals = buildCrossingSignals(CROSSWALK_Z);
  scene.add(crossingSignals.group);
  const doorPathGroup = makeDoorPaths();
  scene.add(doorPathGroup);
  const walkSurfaces: THREE.Object3D[] = [groundGroup, pathGroup, crossingGroup, doorPathGroup];

  /* 🦶 v3.9.0 — 그 자리의 바닥 높이를 **실제로 재서** 발을 올립니다.
   * 돌길·차도·인도·잔디가 서로 높이가 달라, y=0 에 세우면 길 위에서 발목까지 묻혔습니다. */
  const groundRay = new THREE.Raycaster();
  const groundFrom = new THREE.Vector3();
  const DOWN = new THREE.Vector3(0, -1, 0);
  function groundHeightAt(x: number, z: number): number {
    groundFrom.set(x, 8, z);
    groundRay.set(groundFrom, DOWN);
    groundRay.far = 12;
    const hits = groundRay.intersectObjects(walkSurfaces, true);
    return hits.length ? Math.round(hits[0].point.y * 1000) / 1000 : 0;
  }
  scene.add(makeTrees());
  scene.add(makeFlowers());
  scene.add(makeLamps());
  const lampHalos = makeLampHalos();
  scene.add(lampHalos);
  const nightWindows = makeNightWindows();
  scene.add(nightWindows);
  // ⚡ v3.9.0 — 빗줄기는 폰에서 절반(460 → 240). 화면이 작아 개수 차이가 보이지 않습니다.
  const rainLines = makeRain(mobile ? 240 : 460);
  scene.add(rainLines);
  scene.add(makeFurniture());
  scene.add(makeFence());

  /* ---------------- 입구 환영 아치문 (현판) ---------------- */
  const gate = buildArchGate(options.gateTitle, options.gateSubtitle);
  gate.group.userData.hit = { kind: "gate" } satisfies WorldHitData;
  scene.add(gate.group);

  /* ---------------- 누를 수 있는 것들 ---------------- */
  const pickables: THREE.Object3D[] = [];
  const anchors: { key: string; object: THREE.Object3D }[] = [];
  pickables.push(gate.group);

  for (const place of WORLD_PLACES) {
    const { group, anchorY } = buildPlace(place.id, place.side);
    group.position.set(place.x, 0, place.z);
    group.userData.hit = { kind: "place", place } satisfies WorldHitData;
    scene.add(group);
    pickables.push(group);

    const anchor = new THREE.Object3D();
    anchor.position.set(0, anchorY, 0);
    group.add(anchor);
    anchors.push({ key: `place:${place.id}`, object: anchor });
  }

  const clouds = CLOUD_SPOTS.map((spot, index) => {
    const cloud = buildCloud(spot.x, spot.y, spot.z, 500 + index * 13);
    cloud.group.userData.hit = {
      kind: "place",
      place: {
        id: spot.id,
        name: spot.name,
        emoji: "☁️",
        desc: "아직 길이 나지 않았어요",
        side: "right",
        x: spot.x,
        z: spot.z,
        labelY: spot.y,
        action: { kind: "soon" },
      },
    } satisfies WorldHitData;
    scene.add(cloud.group);
    pickables.push(cloud.group);
    anchors.push({ key: `place:${spot.id}`, object: cloud.anchor });
    return cloud;
  });

  /* ---------------- 하늘을 흐르는 구름 (중경) ----------------
   * 바람이 불면 조금 빨리, 잔잔하면 천천히 흘러갑니다. 누를 수는 없습니다. */
  const drifting: { cloud: BuiltCloud; speed: number }[] = [];
  for (let index = 0; index < 6; index += 1) {
    const random = ((index * 37) % 11) / 11;
    const cloud = buildCloud(-64 + random * 128, 21 + (index % 3) * 4.5, -78 + index * 9, 900 + index * 17);
    cloud.group.scale.setScalar(2.2 + (index % 3) * 0.5);
    scene.add(cloud.group);
    drifting.push({ cloud, speed: 0.35 + (index % 4) * 0.12 });
  }

  /* ---------------- 동물·산타·어른·물보라 ---------------- */
  const critterSpots: { id: CritterId; x: number; z: number; turn: number }[] = [
    { id: "adult", x: -3.4, z: 18.6, turn: 0.5 },
    { id: "cat", x: 3.2, z: 8.4, turn: 0.4 },
    { id: "mulbora", x: -3.5, z: 13.9, turn: 0.45 },
    { id: "dog", x: 3.5, z: 1.4, turn: -0.4 },
    { id: "elephant", x: -3.8, z: -6.6, turn: 0.35 },
    { id: "gorilla", x: 3.8, z: -24.6, turn: -0.35 },
    { id: "santa", x: -3.6, z: -37.4, turn: 0.4 },
  ];

  /** 길을 지나가는 어른 — 비가 오면 투명 우산을 씁니다 */
  let adultUmbrella: THREE.Group | null = null;
  const critters = critterSpots.map((spot) => {
    const critter = buildCritter(spot.id, spot.id === "mulbora" ? options.mulboraLook : "none");
    critter.group.position.set(spot.x, 0, spot.z);
    critter.group.rotation.y = spot.turn;
    critter.group.userData.hit = { kind: "critter", id: spot.id } satisfies WorldHitData;
    critter.group.userData.baseY = 0;
    if (spot.id === "adult") {
      adultUmbrella = makeUmbrella("#eaf8ff", { clear: true, scale: 1.04 });
      adultUmbrella.position.set(0.36, 0, 0.06);
      adultUmbrella.visible = false;
      critter.group.add(adultUmbrella);
    }
    scene.add(critter.group);
    pickables.push(critter.group);
    anchors.push({ key: `bubble:${spot.id}`, object: critter.anchor });
    return critter;
  });

  /** 지금 날씨(비)에 맞춰 모두의 우산을 펴거나 접습니다. */
  function applyUmbrellaStates(): void {
    const rainy = rainAmount > 0.03;
    if (!options.hidePlayer) {
      const open = rainy || playerUmbrellaProp;
      figure.umbrella.visible = open;
      // 이름표·말풍선이 우산 지붕을 덮지 않도록 우산을 폈을 때만 머리 위로 올립니다.
      figure.headTop.position.y = open ? 2.9 : 1.74;
      if (playerSayAnchor) playerSayAnchor.position.y = open ? 3.24 : 2.5;
    }
    for (const walker of walkers) walker.figure.umbrella.visible = rainy;
    for (const entry of friends.values()) {
      const open = rainy || entry.umbrellaProp;
      entry.figure.umbrella.visible = open;
      entry.labelAnchor.position.y = open ? 2.9 : 1.92;
      entry.sayAnchor.position.y = open ? 3.24 : 2.5;
    }
    if (adultUmbrella) adultUmbrella.visible = rainy;
  }

  /* ---------------- 내 캐릭터 ---------------- */
  /** 🧍 v3.7.0 — VRM 아바타(로드 뒤 로폴리 몸을 감춥니다) */
  let vrm: VrmRig | null = null;
  let vrmTried = false;

  /*
   * 🏰 v3.15.0 — **마을에서는 손에 무기를 들지 않습니다.**
   * (2026-12-16 사용자 확정 사양 #20032: 마을 무기·방어구 기능 완전 삭제 → 방어 타워로만 방어)
   * 예전 `syncVrmWeapon()`(검은별 교환소 무기를 VRM 오른손에 쥐여 주던 함수)은 지웠습니다.
   */

  const playerUmbrellaProp = avatar.hand === "umbrella";
  let playerSayAnchor: THREE.Object3D | null = null;
  const figure = buildAvatarFigure(avatar, star);
  /** 🦶 v3.9.0 — 발이 딛는 바닥 높이(돌길·잔디). 이모트·자세는 이 값 위에 더합니다. */
  let playerBaseY = groundHeightAt(spawn.x, spawn.z);
  figure.root.position.set(spawn.x, playerBaseY, spawn.z);
  figure.root.rotation.y = Math.PI;
  // 우산 소품을 들고 시작하면 이름표도 처음부터 우산 위에 둡니다.
  if (playerUmbrellaProp) figure.headTop.position.y = 2.9;
  if (!options.hidePlayer) {
    // 내 캐릭터를 직접 눌러도 캐릭터 창이 열립니다.
    figure.root.userData.hit = { kind: "player" } satisfies WorldHitData;
    scene.add(figure.root);
    pickables.push(figure.root);
    anchors.push({ key: "player", object: figure.headTop });

    /* 말풍선이 머리 위 이름표보다 살짝 위에 떠오르도록 별도 기준점 */
    const sayAnchor = new THREE.Object3D();
    sayAnchor.position.set(0, 2.5, 0);
    figure.root.add(sayAnchor);
    playerSayAnchor = sayAnchor;
    anchors.push({ key: "chat", object: sayAnchor });
  }

  /* 🧍 v3.7.0 — VRM 아바타를 불러옵니다.
   * 🞞 v3.9.0 — VRM 을 쓰면 ** 처음부터** 인형 몸을 감춥니다(구형 인형이 보였다 바뀌는 깜빡임 제거).
   * 로드가 실패했거나(또는 15초 지연) 때만 인형을 다시 보입니다. */
  if (options.vrm !== false && !options.hidePlayer && !vrmTried) {
    vrmTried = true;
    figure.body.visible = false;
    vrm = mountVrmAvatar({
      parent: figure.root,
      gender: avatar.gender === "boy" ? "boy" : "girl",
      // 미리 받아 둔 템플릿이 있으면 즉시 서고, 없으면 바로 이어서 받습니다.
      delayMs: 0,
      onReady: () => {
        figure.body.visible = false;
      },
      onFail: () => {
        // 로드 실패 — 빈 화면 대신 인형이 그대로 서 있습니다.
        figure.body.visible = true;
      },
    });
  }

  /* ---------------- 🛡️ 방어선·웨이브 (3단계) ---------------- */
  const defenseLayer = createDefenseLayer({
    scene,
    reducedMotion,
    onEvent: (event) => options.onDefenseEvent?.(event),
  });

  /* ---------------- 🦸 동네 주민 히어로 5종 ---------------- */
  const heroLayer = createHeroLayer({
    scene,
    reducedMotion,
    onEvent: (event) => options.onHeroEvent?.(event),
    damage: (x, z, radius, amount) => defenseLayer.strikeArea(x, z, radius, amount),
  });
  if (options.heroes?.length) heroLayer.setUnlocked(options.heroes);

  /* ---------------- 🔮 변신(10분 물약) — 아바타에 붙는 빛 ---------------- */
  let transformGroup: THREE.Group | null = null;
  let transformPower = 0;
  /** ⚔️ 내 전투 값 — 마을에서는 무기·갑옷을 쓰지 않지만, 히어로 필살기 피해량 계산에 쓰입니다. */
  let combat = combatProfile(options.equipment ?? null);

  /**
   * 🏰 v3.15.0 — **마을 개인 장비(무기·갑옷) 완전 제거** (사용자 확정 사양 #20032).
   *
   * 예전에는 검은별 교환소에서 산 검·갑옷을 아바타 손·몸통에 3D 로 붙이고(`buildWeapon`·`buildArmorOverlay`),
   * 습격 때 칼을 휘둘러(`swingNow`) 몬스터를 직접 벱니다. 이제 마을 방어는 **방어 타워 강화** 하나뿐이라
   * 장비는 만들지도, 보여 주지도, 쓰지도 않습니다. (사냥터 방·파티 던전의 장비는 `taerinField3D` 가 따로 씁니다)
   * 화면 쪽 `setEquipment` 는 남겨 두되 **아무것도 그리지 않습니다**(호출부 호환).
   */
  function applyEquipment(next: Equipment): void {
    combat = combatProfile(next);
  }

  function applyTransform(form: TransformForm | null): void {
    if (transformGroup) {
      figure.root.remove(transformGroup);
      transformGroup.traverse((node) => {
        const mesh = node as THREE.Mesh;
        mesh.geometry?.dispose();
        const material = mesh.material;
        if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
        else material?.dispose();
      });
      transformGroup = null;
    }
    if (!form) {
      transformPower = 0;
      return;
    }
    transformGroup = buildTransformAura(form.accessory, form.aura, form.accent);
    figure.root.add(transformGroup);
    transformPower = 1;
  }

  /* ---------------- 🏰 방어 타워 (v3.15.0 — 마을 방어의 전부) ---------------- */
  const tower = createTowerLayer({
    scene,
    reducedMotion,
    level: options.towerLevel ?? 1,
    onEvent: (event) => options.onTowerEvent?.(event),
  });
  /* 타워·경찰 NPC 를 누르면 `[방어 타워 강화]` 가 열립니다. */
  pickables.push(tower.group);

  /** ⚔️ 마을 휘두르기 제거 — 화면 호환용 빈 함수(사냥터 방은 자기 동작을 따로 씁니다) */
  function swingNow(): void {}

  /* ------------------------------------------------------------------ *\
   * ⚔️ v3.17.0 — **소굴 토벌 전용 내려베기**
   *
   * 2026-12-18 제보(`#21338`): "소굴 토벌을 시작하면 무기가 없어서 **경찰이 잡을 때까지 기다리기만** 한다."
   * 마을은 평화로운 HUD 를 유지해야 하므로(사용자 확정), **토벌 중일 때만** 이 동작을 씁니다.
   *  - 전신 칼질 곡선(`swingPose`)을 그대로 써서 상체·무릎·골반까지 실린 내려베기를 하고,
   *  - 내려치는 순간(`hit`)에 검기를 띄우고 화면에 타격 시각을 알립니다(`onLairStrikeHit`).
   * ------------------------------------------------------------------ */
  const lair = {
    /** 지금 휘두르는 중인가 */
    active: false,
    t: 0,
    dur: SWING_SECONDS.attack,
    /** 이번 휘두르기의 타격을 이미 알렸는가 */
    hitDone: true,
    /** 재생이 끝났는가 */
    done: true,
  };

  /**
   * 한 번 내려베기 — 이미 휘두르는 중이면 무시합니다(연타로 팔이 끊기지 않게).
   * @returns 이번 휘두르기를 시작했는가
   */
  function lairStrike(): boolean {
    if (lair.active) return false;
    lair.active = true;
    lair.t = 0;
    lair.dur = SWING_SECONDS.attack;
    lair.hitDone = false;
    lair.done = false;
    return true;
  }

  /** 토벌 중인가 — 화면이 버튼·HUD 표시를 정합니다 */
  function lairSwinging(): boolean {
    return lair.active;
  }

  if (options.equipment) applyEquipment(options.equipment);
  if (options.transform) applyTransform(options.transform);

  const player = {
    x: spawn.x,
    z: spawn.z,
    heading: Math.PI,
    target: null as { x: number; z: number } | null,
    /** 조이스틱·키보드 이동 (오른쪽, 앞) — 카메라가 보는 방향 기준. 손을 떼면 0 */
    intent: new THREE.Vector2(0, 0),
    vx: 0,
    vz: 0,
    phase: 0,
    swing: 0,
    /** 건물에 들어갔다 나와도 그 자리에 설 때의 잔여 표시 */
    walkHold: 0,
  };

  /* ---------------- 걷기 속도·걸음 · 충돌 ---------------- */
  let walkSpeed = options.speed && options.speed > 0 ? options.speed : walkSpeedOf(DEFAULT_WALK_STEP);
  let stride = strideForSpeed(walkSpeed);
  let swingAmp = legSwingForSpeed(walkSpeed);
  /*
   * 🏃 v3.17.0 — **자동 달리기** (제보 `#21402`·`#21425`)
   *  · 같은 방향으로 1.1초( AUTO_RUN_AFTER_SEC ) 이상 계속 움직이면 달리기로 가속
   *  · 최고 속도 RUN_SPEED(9.6 m/s) — 5단계(6.5)의 약 1.48배(사용자가 말한 "7단계쯤")
   *  · 멈추거나 방향을 바꾸면 즉시 걷기로 부드럽게 복귀
   */
  let runHold = 0;
  let runWeight = 0;
  let movingSpeed = walkSpeed;

  /** 건물·아치문 기둥 + 큰 나무만 피해 갑니다 (잔디·건물 사이·골목은 그대로 걸을 수 있습니다) */
  const treeBlockers: CircleBlocker[] = TREE_SPOTS.filter(
    ([x, z]) =>
      x > WORLD_BOUNDS.minX - 1 &&
      x < WORLD_BOUNDS.maxX + 1 &&
      z > WORLD_BOUNDS.minZ - 1 &&
      z < WORLD_BOUNDS.maxZ + 1,
  ).map(([x, z], index) => ({ id: `tree-${index}`, x, z, radius: 0.42 }));

  const blockers: Blockers = { rects: [...PLACE_BLOCKERS], circles: treeBlockers };

  /** 문 앞에 서 있을 때 안내를 띄워 줄 건물 */
  const doorTargets = WORLD_PLACES.filter((place) => place.blocker).map((place) => ({
    id: place.id,
    x: doorPointFor(place).x,
    z: doorPointFor(place).z,
  }));

  /* ---------------- 같이 걷는 아이들 ---------------- */
  const walkers = [
    { figure: buildKid("#ffd166", "#4a3f3a", "#ffd6bf", "#ff9ec4"), x: 3.9, speed: 0.7, offset: 3 },
    { figure: buildKid("#8fd6c4", "#2e2836", "#d9a06f", "#6fbcf0"), x: -4.1, speed: 0.55, offset: 17 },
  ];
  for (const walker of walkers) scene.add(walker.figure.root);

  /* ---------------- 지나가는 자동차 ----------------
   * 차도는 x 축으로 뻗어 있고, 한쪽 차선(lane -1.4)은 +x, 다른 쪽(lane +1.4)은 -x 로
   * 달립니다(서로 마주 보는 길). 차마다 위치·속도를 들고 있다가, 횡단보도에 보행자가
   * 있으면 정지선 앞에서 서고 없어지면 다시 부드럽게 출발합니다(taerinTraffic). */
  const CAR_SPAN = 170;
  const cars: {
    group: THREE.Group;
    kind: CarKind;
    lane: number;
    /** 막는 것이 없을 때의 속도 (m/s) */
    cruise: number;
    /** 지금 속도 (m/s) — 정지선에서 0 까지 줄어듭니다 */
    speed: number;
    x: number;
    /** 차 반길이 — 정지선 계산에 씁니다 */
    halfLength: number;
    dir: 1 | -1;
    /** 지금 실제로 서 있는지(정지선 대기) */
    waiting: boolean;
  }[] = [
    { group: buildCar("sedan"), kind: "sedan", lane: -1.4, cruise: 5.2, speed: 5.2, x: 0, halfLength: 1.3, dir: 1, waiting: false },
    { group: buildCar("bus"), kind: "bus", lane: 1.4, cruise: 3.6, speed: 3.6, x: 0, halfLength: 1.95, dir: -1, waiting: false },
    { group: buildCar("truck"), kind: "truck", lane: -1.4, cruise: 6.1, speed: 6.1, x: 0, halfLength: 1.55, dir: 1, waiting: false },
  ];
  cars.forEach((car, index) => {
    const offset = [6, 26, 44][index] ?? 0;
    car.x = -CAR_SPAN / 2 + (((offset % CAR_SPAN) + CAR_SPAN) % CAR_SPAN);
    car.group.position.set(car.x, 0, CROSSWALK_Z + car.lane);
    car.group.rotation.y = car.dir < 0 ? Math.PI : 0;
    scene.add(car.group);
  });

  /* ---------------- 하늘을 나는 새 ---------------- */
  const birds: THREE.Group[] = [];
  for (let i = 0; i < 3; i += 1) {
    const bird = new THREE.Group();
    const wing = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.58, 3),
      new THREE.MeshLambertMaterial({ color: "#9aa4bb", flatShading: true }),
    );
    wing.rotation.z = Math.PI / 2;
    bird.add(wing);
    bird.position.set(0, 12 + i * 1.4, -18 - i * 4);
    bird.rotation.y = 0.4 * i;
    scene.add(bird);
    birds.push(bird);
  }

  /* ---------------- 초대 방 친구들 --------------
   * 방에 들어온 친구의 아바타를 길 위에 그리고, 0.8초마다 온 자리로
   * **부드럽게(lerp)** 걸어가게 합니다. 말풍선·이모트는 이름표 고리로 화면 좌표를 받습니다. */
  const friends = new Map<string, FriendEntry>();

  function removeFriendAnchors(id: string): void {
    for (let index = anchors.length - 1; index >= 0; index -= 1) {
      if (anchors[index].key === `friend:${id}` || anchors[index].key === `friend-say:${id}`) {
        anchors.splice(index, 1);
      }
    }
  }

  function removeFriend(id: string): void {
    const entry = friends.get(id);
    if (!entry) return;
    friends.delete(id);
    scene.remove(entry.figure.root);
    /* 🧑‍🤝‍🧑 v3.16.0 — VRM 소품·재질·콜라이더를 함께 반납합니다(10명이 드나들어도 쌓이지 않게). */
    entry.vrm?.dispose();
    /* 터치 목록에서도 뺍니다 — 나간 사람의 투명 콜라이더가 남아 탭을 가로채지 않게. */
    const index = pickables.indexOf(entry.figure.root);
    if (index >= 0) pickables.splice(index, 1);
    // 기하만 반환합니다 — 재질은 여러 아바타가 함께 쓰는 공용 캐시입니다.
    entry.figure.root.traverse((node) => {
      const mesh = node as THREE.Mesh;
      mesh.geometry?.dispose();
    });
    removeFriendAnchors(id);
  }

  function setFriends(list: FriendPose[]): void {
    const seen = new Set<string>();
    for (const pose of list) {
      seen.add(pose.id);
      const key = avatarLookKey(pose.avatar);
      let entry = friends.get(pose.id);
      if (entry && entry.key !== key) {
        removeFriend(pose.id);
        entry = undefined;
      }
      if (!entry) {
        const figure = buildAvatarFigure(pose.avatar, false);
        const groundY = groundHeightAt(pose.x, pose.z);
        figure.root.position.set(pose.x, groundY, pose.z);
        figure.root.rotation.y = pose.yaw;
        scene.add(figure.root);
        /* 🧑‍🤝‍🧑 v3.16.0 — 친구를 누르면 파티·귓속말·친구 메뉴가 열립니다. */
        const hit = { kind: "member", id: pose.id, nickname: pose.nickname } as const;
        figure.root.userData.hit = hit;
        pickables.push(figure.root);        /* ☔ 비 올 때 우산은 `body` 안에 있어 VRM 으로 바꾸면 같이 숨습니다 — root 로 옮겨 VRM 위에 폅니다. */
        if (figure.umbrella.parent === figure.body) {
          figure.body.remove(figure.umbrella);
          figure.umbrella.position.set(0.31, 0, 0.06);
          figure.root.add(figure.umbrella);
        }
        const nameAnchor = new THREE.Object3D();
        nameAnchor.position.set(0, 1.92, 0);
        figure.root.add(nameAnchor);
        const sayAnchor = new THREE.Object3D();
        sayAnchor.position.set(0, 2.5, 0);
        figure.root.add(sayAnchor);
        anchors.push({ key: `friend:${pose.id}`, object: nameAnchor });
        anchors.push({ key: `friend-say:${pose.id}`, object: sayAnchor });
        const vrm = mountMemberAvatar({
          parent: figure.root,
          parts: pose.avatar,
          blockBody: figure.body,
          hit,
        });
        entry = {
          id: pose.id,
          key,
          nickname: pose.nickname,
          figure,
          vrm,
          labelAnchor: nameAnchor,
          sayAnchor,
          umbrellaProp: pose.avatar.hand === "umbrella",
          x: pose.x,
          z: pose.z,
          yaw: pose.yaw,
          tx: pose.x,
          tz: pose.z,
          tyaw: pose.yaw,
          walking: pose.walking,
          phase: 0,
          swing: 0,
          groundY,
          emote: null,
          walk: { legLX: 0, legRX: 0, armLX: 0, armRX: 0 },
        };
        friends.set(pose.id, entry);
      }
      entry.tx = pose.x;
      entry.tz = pose.z;
      entry.tyaw = pose.yaw;
      entry.nickname = pose.nickname;
      entry.walking = pose.walking;
      entry.figure.root.userData.hit = { kind: "member", id: pose.id, nickname: pose.nickname };
      entry.groundY = groundHeightAt(pose.x, pose.z);
      entry.umbrellaProp = pose.avatar.hand === "umbrella";
      const friendOpen = rainAmount > 0.03 || entry.umbrellaProp;
      entry.figure.umbrella.visible = friendOpen;
      entry.labelAnchor.position.y = friendOpen ? 2.9 : 1.92;
      entry.sayAnchor.position.y = friendOpen ? 3.24 : 2.5;
      const def = pose.emote ? emoteById(pose.emote.id) : null;
      entry.emote = def
        ? {
            def,
            start:
              elapsed -
              Math.max(0, Math.min(pose.emote?.ageMs ?? 0, def.duration * 1000)) / 1000,
          }
        : null;
    }
    for (const id of [...friends.keys()]) {
      if (!seen.has(id)) removeFriend(id);
    }
  }

  /** 방에 함께 있는 동안 길의 장식 아이들(지나가는 아이·어른)을 잠시 감춥니다 */
  function setCrowd(joined: boolean): void {
    for (const walker of walkers) walker.figure.root.visible = !joined;
    for (const critter of critters) {
      if (critter.id === "adult") critter.group.visible = !joined;
    }
  }

  function applyFriendEmote(entry: FriendEntry): void {
    const figure = entry.figure;
    if (!entry.emote) return;
    const phase = (elapsed - entry.emote.start) / entry.emote.def.duration;
    if (phase >= 1) {
      entry.emote = null;
      return;
    }
    const weight = Math.min(1, Math.min(phase / 0.12, (1 - phase) / 0.18));
    const pose: EmotePose = entry.emote.def.pose(phase);
    const mix = THREE.MathUtils.lerp;
    figure.arms[0].rotation.x = mix(entry.walk.armLX, pose.armLX, weight);
    figure.arms[1].rotation.x = mix(entry.walk.armRX, pose.armRX, weight);
    figure.arms[0].rotation.z = pose.armLZ * weight;
    figure.arms[1].rotation.z = pose.armRZ * weight;
    figure.legs[0].rotation.x = mix(entry.walk.legLX, pose.legLX, weight);
    figure.legs[1].rotation.x = mix(entry.walk.legRX, pose.legRX, weight);
    figure.body.rotation.x = pose.bodyPitch * weight;
    figure.body.rotation.z = pose.bodyRoll * weight;
    figure.root.position.y = entry.groundY + pose.hop * weight;
    figure.root.rotation.y = entry.yaw + pose.spin * weight;
  }

  function updateFriends(dt: number): void {
    for (const entry of friends.values()) {
      const k = 1 - Math.exp(-6.5 * dt);
      const prevX = entry.x;
      const prevZ = entry.z;
      entry.x += (entry.tx - entry.x) * k;
      entry.z += (entry.tz - entry.z) * k;
      const moved = Math.hypot(entry.x - prevX, entry.z - prevZ);
      entry.yaw = turnToward(entry.yaw, entry.tyaw, 1 - Math.exp(-8 * dt));

      const speedNow = dt > 0 ? moved / dt : 0;
      const targetSwing = reducedMotion
        ? 0
        : Math.min(1, speedNow / 2.0 + (entry.walking ? 0.4 : 0));
      entry.swing += (targetSwing - entry.swing) * Math.min(1, dt * 7);
      entry.phase += moved * (Math.PI / strideForSpeed(2.4));
      const swing = Math.sin(entry.phase) * 0.55 * entry.swing;

      entry.walk.legLX = swing;
      entry.walk.legRX = -swing;
      entry.walk.armLX = -swing * 0.62;
      entry.walk.armRX = swing * 0.62;

      const figure = entry.figure;
      figure.legs[0].rotation.x = swing;
      figure.legs[1].rotation.x = -swing;
      figure.arms[0].rotation.x = -swing * 0.62;
      figure.arms[1].rotation.x = swing * 0.62;
      figure.body.position.y = Math.abs(Math.sin(entry.phase)) * 0.026 * entry.swing;
      figure.root.position.set(entry.x, entry.groundY, entry.z);
      figure.root.rotation.y = entry.yaw;

      applyFriendEmote(entry);
      if (!entry.emote) {
        figure.arms[0].rotation.z = 0;
        figure.arms[1].rotation.z = 0;
        figure.body.rotation.x = 0;
        figure.body.rotation.z = 0;
        figure.root.position.y = entry.groundY;
      }

      /* 🧑‍🤝‍🧑 v3.16.0 — 친구의 VRM 에 **같은 걷기 값**을 겁니다.
       * 인형과 VRM 이 같은 속도로 팔·다리를 흔들어, 두 사람이 나란히 걸어도 어긋나지 않습니다. */
      if (entry.vrm?.ready()) {
        const emotePose = entry.emote
          ? entry.emote.def.pose(
              Math.min(1, Math.max(0, (elapsed - entry.emote.start) / entry.emote.def.duration)),
            )
          : null;
        entry.vrm.update({
          swing,
          walking: entry.walking || entry.swing > 0.08,
          /* 🚶 v3.16.1 — 다른 사람도 같은 보행 곡선으로 걷습니다. */
          walkPhase: entry.phase,
          walkWeight: entry.walking ? 1 : Math.min(1, entry.swing * 1.4),
          idle: elapsed + entry.phase,
          pose: REST_VALUES,
          poseWeight: 0,
          action: emotePose
            ? {
                armX: emotePose.armRX,
                armZ: emotePose.armRZ,
                leftArm: emotePose.armLX,
                bodyPitch: emotePose.bodyPitch * 0.6,
              }
            : undefined,
        });
      }
    }
  }

  /* ---------------- 입력 ---------------- */
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPoint = new THREE.Vector3();
  const bounce = new Map<CritterId, number>();

  const contextLost = (event: Event) => {
    event.preventDefault();
    options.onContextLost?.();
  };
  canvas.addEventListener("webglcontextlost", contextLost as EventListener, false);

  /* ---------------- 화질 자동 조절 (v3.9.0) ----------------
   * 예전에는 처음 1초만 보고 한 번 낮추고 끝났습니다. 이제는 **계속** 봅니다 —
   * 폰이 뜨거워지거나 습격·친구 8명으로 무거워지면 한 단계씩 낮추고(1.5→1.25→1.0),
   * 다시 가벼워지면 천천히 되돌립니다(쿨다운 8초로 깜빡임 방지). */
  const watch = createQualityWatch(ratio);
  let quality = ratio;
  let viewWidth = canvas.clientWidth || 390;
  let viewHeight = canvas.clientHeight || 844;

  function tuneQuality(dt: number): void {
    const next = watch.sample(dt);
    if (next === null || Math.abs(next - quality) < 0.01) return;
    quality = next;
    renderer.setPixelRatio(quality);
    renderer.setSize(viewWidth, viewHeight, false);
  }

  /* ---------------- 🧭 길 안내 (핀 + 바닥 화살표) ---------------- */
  const guide: Guide3D = createGuide();
  scene.add(guide.group);

  /* ---------------- 움직임 ---------------- */
  let elapsed = 0;

  /** 지금 하고 있는 감정표현 */
  let emote: { def: EmoteDef; start: number } | null = null;
  /** 🪑 v3.7.0 — 지금 자세(서기·앉기·눕기·포옹)와 서기→자세 보간 */
  let poseId = "stand";
  let poseWeight = 0;
  let poseValues: PoseValues = REST_VALUES;
  /** 걷기 자세 — 이모트가 끝나면 이 값으로 돌아옵니다 */
  const walkPose = { legLX: 0, legRX: 0, armLX: 0, armRX: 0 };

  /** 각도를 짧게 돌려 줍니다(휙 돌지 않고 스르르) */
  function turnToward(current: number, target: number, k: number): number {
    let diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * k;
  }

  function updatePlayer(dt: number): void {
    /* 1) 가고 싶은 방향 — 탭한 지점이 있으면 그쪽, 드래그 중이면 손가락 방향 */
    let wantX = 0;
    let wantZ = 0;

    /* 🏃 달리기 — 계속 같은 방향으로 움직이는 시간을 세어 1.1초를 넘으면 가속. */
    const wantsMove = Boolean(player.target) || player.intent.lengthSq() > 0.004;
    runHold = wantsMove ? runHold + dt : 0;
    runWeight = runBlend(runWeight, runHold, dt);
    movingSpeed = speedWithRun(walkSpeed, runWeight);
    stride = strideForSpeed(movingSpeed);

    if (player.target) {
      const dx = player.target.x - player.x;
      const dz = player.target.z - player.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 0.14) {
        player.target = null;
      } else {
        // 목표에 거의 닿으면 살짝 줄여 부드럽게 섭니다.
        const ease = Math.min(1, distance / 0.9);
        wantX = (dx / distance) * movingSpeed * ease;
        wantZ = (dz / distance) * movingSpeed * ease;
      }
    } else if (player.intent.lengthSq() > 0.004) {
      // 조이스틱·키보드 — **지금 카메라가 보는 방향**을 기준으로 걸어갑니다.
      const { yaw } = orbit;
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const magnitude = Math.min(1, player.intent.length());
      const right = player.intent.x / Math.max(0.0001, player.intent.length());
      const forward = player.intent.y / Math.max(0.0001, player.intent.length());
      // 오른쪽 = (cos, -sin), 앞 = (-sin, -cos)
      wantX = (right * cos - forward * sin) * movingSpeed * magnitude;
      wantZ = (-right * sin - forward * cos) * movingSpeed * magnitude;
    }

    /* 2) 속도는 천천히 붙었다 빠집니다 — 급가속 없이 일정한 산책 */
    const ease = 1 - Math.exp(-5.5 * dt);
    player.vx += (wantX - player.vx) * ease;
    player.vz += (wantZ - player.vz) * ease;
    if (Math.abs(player.vx) < 0.004) player.vx = 0;
    if (Math.abs(player.vz) < 0.004) player.vz = 0;

    const speed = Math.hypot(player.vx, player.vz);
    let moved = 0;
    if (speed > 0.001) {
      const want = clampWalk(player.x + player.vx * dt, player.z + player.vz * dt);
      // 건물·나무에 부딪히면 벽을 따라 미끄러집니다 (오픈월드 충돌)
      const next = slideStep(player.x, player.z, want.x, want.z, blockers);
      moved = Math.hypot(next.x - player.x, next.z - player.z);
      player.x = next.x;
      player.z = next.z;
      if (next.blocked) {
        player.vx *= 0.55;
        player.vz *= 0.55;
        // 벽에 막혀 못 가는 목표는 잊어버려 제자리에서 떨지 않게
        if (player.target && moved < 0.002) player.target = null;
      }
      if (moved > 0.0004) {
        player.heading = turnToward(
          player.heading,
          Math.atan2(player.vx, player.vz),
          1 - Math.exp(-9 * dt),
        );
      }
    }

    /* 3) 다리는 **걸은 거리**에 맞춰 흔듭니다 — 빠를 때만 빨라지고, 서면 멈춤 */
    const targetSwing = reducedMotion ? 0 : Math.min(1, speed / Math.max(0.6, movingSpeed) + 0.08);
    player.swing += (targetSwing - player.swing) * Math.min(1, dt * 7);
    player.phase += moved * (Math.PI / stride);

    const swing = Math.sin(player.phase) * swingAmp * player.swing;
    figure.legs[0].rotation.x = swing;
    figure.legs[1].rotation.x = -swing;
    figure.arms[0].rotation.x = -swing * 0.62;
    figure.arms[1].rotation.x = swing * 0.62;
    // 감정표현(이모트)이 끝날 때 이 자세로 돌아오도록 기록
    walkPose.legLX = swing;
    walkPose.legRX = -swing;
    walkPose.armLX = -swing * 0.62;
    walkPose.armRX = swing * 0.62;
    figure.body.position.y =
      Math.abs(Math.sin(player.phase)) * 0.028 * player.swing +
      (player.swing < 0.2 ? Math.sin(elapsed * 1.3) * 0.008 : 0);

    figure.root.position.set(player.x, playerBaseY, player.z);
    figure.root.rotation.y = player.heading;

    if (figure.star) {
      figure.star.rotation.y += dt * 1.8;
      figure.star.position.y = 1.92 + Math.sin(elapsed * 2.2) * 0.05;
    }

    /* 🪑 v3.7.0 — 공용 자세. 걸으면 서기로 돌아오고, 서 있으면 부드럽게 앉기/눕기/포옹. */
    const targetPose = poseById(poseId);
    const movingNow = speed > 0.08;
    if (movingNow && targetPose?.persistent) {
      poseId = "stand";
    }
    const wanted = poseById(poseId) && poseId !== "stand" && !emote ? 1 : 0;
    poseWeight += (wanted - poseWeight) * Math.min(1, dt * 8);
    if (poseWeight < 0.002) poseWeight = 0;
    if (poseWeight > 0) {
      const target = (poseById(poseId) ?? poseById("stand")!).values;
      poseValues = blendPose(REST_VALUES, target, poseWeight);
      const p = figurePose(poseValues);
      figure.body.rotation.x = p.bodyPitch;
      figure.body.rotation.z = p.bodyRoll;
      figure.body.position.y = p.bodyY;
      figure.body.position.z = p.bodyZ;
      figure.root.position.y = playerBaseY + p.rootY;
      figure.legs[0].rotation.x = p.legL;
      figure.legs[1].rotation.x = p.legR;
      figure.arms[0].rotation.x = p.armL;
      figure.arms[1].rotation.x = p.armR;
      figure.arms[0].rotation.z = p.armLZ;
      figure.arms[1].rotation.z = p.armRZ;
    } else {
      figure.body.rotation.x = 0;
      figure.body.rotation.z = 0;
      figure.body.position.z = 0;
    }

    /* ⚔️ v3.17.0 — 소굴 토벌의 **전신 내려베기** (마을 평화 때는 이 블록이 돌지 않습니다). */
    let lairAction: {
      armX: number;
      armZ: number;
      elbow: number;
      shoulder: number;
      wrist: number;
      leftArm: number;
      bodyPitch: number;
      bodyYaw: number;
      knee: number;
      crouch: number;
      lunge: number;
    } | null = null;
    if (lair.active) {
      lair.t += dt;
      const pose = swingPose(lair.t, lair.dur);
      const arm = swingArmRadians(pose);
      const body = swingBodyRadians(pose);
      /* 인형 팔은 회전 부호가 반대(−가 앞으로 들기) — 사냥터와 같은 규칙. */
      figure.arms[1].rotation.x = -arm.armX;
      figure.arms[1].rotation.z = arm.armZ;
      figure.arms[0].rotation.x += body.leftArm * 0.5;
      figure.body.rotation.y = body.chestYaw * 0.8;
      figure.body.rotation.x = body.spine;
      figure.body.position.z = body.lunge * 0.55;
      figure.body.position.y -= body.crouch * 0.6;
      lairAction = {
        armX: arm.armX,
        armZ: arm.armZ,
        elbow: arm.elbow,
        shoulder: arm.shoulder,
        wrist: arm.wrist,
        leftArm: body.leftArm,
        bodyPitch: body.spine,
        bodyYaw: body.chestYaw,
        knee: body.knee,
        crouch: body.crouch,
        lunge: body.lunge,
      };
      if (pose.hit && !lair.hitDone) {
        lair.hitDone = true;
        /* 🌙 검기 — 3D 반달 호를 짧고 선명하게 */
        if (!reducedMotion) {
          slashArc3d.play({ x: player.x, z: player.z, heading: player.heading, y: 1.12, scale: 1.05 });
        }
        options.onLairStrikeHit?.({ x: player.x, z: player.z, heading: player.heading });
      }
      if (pose.done) {
        lair.active = false;
        lair.done = true;
      }
    }

    /* 🧍 VRM — 같은 걷기·자세 값을 뼈에 겁니다. 토벌 중에는 전신 칼질 동작도 함께. */
    if (vrm) {
      vrm.update({
        swing,
        walking: speed > 0.06,
        /* 🚶 v3.16.1 — 마을도 같은 보행 곡선(위상·세기)을 씁니다. */
        walkPhase: player.phase,
        walkWeight: Math.min(1, speed / 1.4 + 0.12),
        /* 🏃 v3.17.0 — 달리기 혼합: 상체 숙임·팔꿈치 굽힘·앞무릎 달리기 자세 */
        run: runWeight,
        idle: elapsed,
        pose: poseWeight > 0 ? poseValues : REST_VALUES,
        poseWeight,
        action: lairAction ?? undefined,
      });
    }
  }

  const followTarget = new THREE.Vector3();
  const desiredEye = new THREE.Vector3();
  /** 🎥 v3.9.5 — 건물 가림 보정으로 지금 당겨진 정도(1 = 그대로) */
  let camClear = 1;
  function updateCamera(dt: number): void {
    // 🕹️ v3.9.4 — 시점 회전도 지수 감속으로 따라갑니다(손가락이 끊겨도 뚝 끊기지 않게).
    easeOrbit(orbit, orbitGoal, dt);
    const k = 1 - Math.exp(-4.2 * dt);
    // 줌도 목표 거리로 부드럽게 미끄러집니다(핀치·휠이 툭 튀지 않게).
    orbitDist += (orbitDistTarget - orbitDist) * (1 - Math.exp(-9 * dt));
    // 캐릭터를 중심으로, 바라보는 쪽으로 조금 앞을 목표로 잡습니다(캐릭터가 화면 아래쪽).
    // 클로즈업일 때는 앞을 보는 거리도 같이 줄여야 카메라가 캐릭터를 지나쳐 가지 않습니다.
    const lead = CAMERA_LEAD * Math.min(1, zoomFactor);
    followTarget.set(
      player.x - Math.sin(orbit.yaw) * lead,
      CAMERA_LOOK_HEIGHT,
      player.z - Math.cos(orbit.yaw) * lead,
    );
    /* 🎥 v3.9.5 — 캐릭터와 카메라 사이에 건물이 끼면 그 건물 **앞까지만** 당깁니다.
       가릴 때는 빠르게(약 60ms) 당기고, 비켜서면 천천히(약 300ms) 원래 거리로 돌아갑니다. */
    const eyeFull = Math.sin(orbit.pitch) * orbitDist;
    const camDist = orbitDist * camClear;
    const clearance = cameraClearance(
      { x: followTarget.x, y: followTarget.y, z: followTarget.z },
      {
        x: followTarget.x + Math.sin(orbit.yaw) * Math.cos(orbit.pitch) * orbitDist,
        y: followTarget.y + eyeFull,
        z: followTarget.z + Math.cos(orbit.yaw) * Math.cos(orbit.pitch) * orbitDist,
      },
      PLACE_BLOCKERS,
    );
    const pullFast = 1 - Math.exp(-18 * dt);
    const releaseSlow = 1 - Math.exp(-3.4 * dt);
    camClear += (clearance - camClear) * (clearance < camClear ? pullFast : releaseSlow);
    desiredEye.set(
      followTarget.x + Math.sin(orbit.yaw) * Math.cos(orbit.pitch) * camDist,
      followTarget.y + Math.sin(orbit.pitch) * camDist,
      followTarget.z + Math.cos(orbit.yaw) * Math.cos(orbit.pitch) * camDist,
    );
    camera.position.lerp(desiredEye, k);
    lookTarget.lerp(followTarget, k);
    camera.lookAt(lookTarget);
    // 걸을 때의 작은 흔들림 — 시점이 360도라도 발걸음 느낌은 유지합니다.
    camera.position.y += Math.sin(player.phase) * 0.012 * player.swing;
  }

  /** 🦶 v3.9.0 — 길 ↔ 잔디를 오르내릴 때 발밑 높이를 따라감(0.25초마다·20cm 이상 움직였을 때만 잽니다) */
  let groundClock = 0;
  let groundAtX = spawn.x;
  let groundAtZ = spawn.z;
  function updateGround(dt: number): void {
    groundClock += dt;
    if (groundClock < 0.25) return;
    groundClock = 0;
    if (Math.hypot(player.x - groundAtX, player.z - groundAtZ) < 0.2) return;
    groundAtX = player.x;
    groundAtZ = player.z;
    const next = groundHeightAt(player.x, player.z);
    if (Math.abs(next - playerBaseY) < 0.003) return;
    playerBaseY = next;
    if (!emote) figure.root.position.y = playerBaseY;
  }

  /* ---------------- 감정표현(이모트) ---------------- */
  function applyEmote(): void {
    if (!emote) return;
    const phase = (elapsed - emote.start) / emote.def.duration;
    if (phase >= 1) {
      emote = null;
      figure.body.rotation.x = 0;
      figure.body.rotation.z = 0;
      figure.arms[0].rotation.z = 0;
      figure.arms[1].rotation.z = 0;
      figure.root.position.y = playerBaseY;
      figure.root.rotation.y = player.heading;
      return;
    }
    // 시작·끝에 살짝 블렌딩해 툭 튀지 않게
    const weight = Math.min(1, Math.min(phase / 0.12, (1 - phase) / 0.18));
    const pose: EmotePose = emote.def.pose(phase);
    const mix = THREE.MathUtils.lerp;
    figure.arms[0].rotation.x = mix(walkPose.armLX, pose.armLX, weight);
    figure.arms[1].rotation.x = mix(walkPose.armRX, pose.armRX, weight);
    figure.arms[0].rotation.z = pose.armLZ * weight;
    figure.arms[1].rotation.z = pose.armRZ * weight;
    figure.legs[0].rotation.x = mix(walkPose.legLX, pose.legLX, weight);
    figure.legs[1].rotation.x = mix(walkPose.legRX, pose.legRX, weight);
    figure.body.rotation.x = pose.bodyPitch * weight;
    figure.body.rotation.z = pose.bodyRoll * weight;
    figure.root.position.y = playerBaseY + pose.hop * weight;
    figure.root.rotation.y = player.heading + pose.spin * weight;
  }

  function updateWalkers(): void {
    const near = VILLAGE_NEAR_Z - 3;
    const span = near - VILLAGE_FAR_Z - 2;
    walkers.forEach((walker, index) => {
      const { distance, forward } = pingPong(elapsed * walker.speed + walker.offset, span);
      const z = forward ? near - distance : VILLAGE_FAR_Z + 2 + distance;
      walker.figure.root.position.set(walker.x, 0, z);
      walker.figure.root.rotation.y = forward ? Math.PI : 0;
      const phase = elapsed * 5.6 + index;
      const swing = reducedMotion ? 0 : Math.sin(phase) * 0.42;
      walker.figure.legs[0].rotation.x = swing;
      walker.figure.legs[1].rotation.x = -swing;
      walker.figure.arms[0].rotation.x = -swing * 0.7;
      walker.figure.arms[1].rotation.x = swing * 0.7;
      walker.figure.body.position.y = Math.abs(Math.sin(phase)) * 0.03;
    });
  }

  /** 신호등 빨간불을 이번에 켰는지 (매 프레임 색을 다시 칠하지 않으려고) */
  let signalsOn = false;

  function updateCars(dt: number): void {
    // 1) 지금 횡단보도 위에 있는 사람 — 내 아바타·초대 방 친구·길을 걷는 아이들
    const pedestrians: PointLike[] = [];
    if (!options.hidePlayer) pedestrians.push({ x: player.x, z: player.z });
    for (const entry of friends.values()) pedestrians.push({ x: entry.x, z: entry.z });
    for (const walker of walkers) {
      if (walker.figure.root.visible) {
        pedestrians.push({ x: walker.figure.root.position.x, z: walker.figure.root.position.z });
      }
    }
    const crossing = anybodyOnCrosswalk(pedestrians);

    for (const car of cars) {
      const laneZ = CROSSWALK_Z + car.lane;
      const obstacles: CarObstacle[] = [];
      // 2) 횡단보도에 사람이 있으면 줄무늬 앞 정지선에서 섭니다
      if (crossing) {
        obstacles.push({ x: crosswalkStopX(car.dir, car.halfLength), radius: 0, gap: 0 });
      }
      // 3) 차도 위에 선 사람 앞에서도 섭니다 (유령처럼 통과하지 않게)
      for (const person of pedestrians) {
        if (!pedestrianInLane(person, laneZ)) continue;
        obstacles.push({ x: person.x, radius: PEDESTRIAN_RADIUS, gap: PEDESTRIAN_GAP });
      }
      // 4) 같은 차선 앞차와는 간격을 두고 따라갑니다 (정지선 대기 중 겹침 방지)
      for (const other of cars) {
        if (other === car || other.lane !== car.lane) continue;
        obstacles.push({ x: other.x, radius: other.halfLength, gap: CAR_FOLLOW_GAP });
      }

      const step = stepCar({
        x: car.x,
        speed: car.speed,
        dir: car.dir,
        cruise: car.cruise,
        halfLength: car.halfLength,
        dt,
        obstacles,
      });
      car.x = step.x;
      car.speed = step.speed;
      car.waiting = crossing && step.stopped;
      // 맵 끝에서 반대편으로 (순환)
      if (car.dir > 0 && car.x > CAR_SPAN / 2) car.x = -CAR_SPAN / 2;
      if (car.dir < 0 && car.x < -CAR_SPAN / 2) car.x = CAR_SPAN / 2;
      car.group.position.set(car.x, 0, laneZ);
      car.group.rotation.y = car.dir < 0 ? Math.PI : 0;
    }

    // 보행자가 건너는 동안은 빨간불 — 차가 정지선에 서 있다는 표시입니다.
    const waiting = crossing || cars.some((car) => car.waiting);
    if (waiting !== signalsOn) {
      signalsOn = waiting;
      crossingSignals.setWaiting(waiting);
    }
  }

  function updateBirds(): void {
    birds.forEach((bird, index) => {
      const angle = elapsed * (0.2 + index * 0.03) + index * 2.1;
      const radius = 22 + index * 7;
      bird.position.set(
        Math.cos(angle) * radius,
        14 + index * 1.8 + Math.sin(elapsed + index) * 0.7,
        -30 + Math.sin(angle) * radius * 0.7,
      );
      bird.rotation.y = -angle;
    });
  }

  /* ---------------- 24시간 하늘 · 날씨 (실제 시각) ---------------- */
  let rainAmount = 0;
  let windAmount = 0;
  const rainAttribute = rainLines.geometry.attributes.position as THREE.BufferAttribute;

  /** 해는 6시에 뜨고 6시에 지며, 달은 반대편에서 오릅니다. */
  function placeCelestial(minutes: number): void {
    const angle = ((minutes / 60 - 6) / 12) * Math.PI;
    const radius = 168;
    // 카메라가 마을을 내려다보므로 해·달은 지평선 위 낮은 띠에 놓아야 화면에 보입니다.
    celestial.sun.position.set(
      Math.cos(angle) * radius * 0.85,
      Math.sin(angle) * radius * 0.2 + 6,
      -radius * 0.85,
    );
    celestial.moon.position.set(
      Math.cos(angle + Math.PI) * radius * 0.85,
      Math.sin(angle + Math.PI) * radius * 0.2 + 6,
      -radius * 0.8,
    );
  }

  /** 시각에 맞는 하늘·조명으로 바꿉니다(색은 부드럽게 이어져 있습니다). */
  function setLook(look: SkyLook, minutes: number): void {
    paintSky(sky, look.top, look.bottom);
    background.set(look.bottom);
    fog.color.set(look.fog);
    fog.near = look.fogNear;
    fog.far = look.fogFar;
    hemi.color.set(look.hemiSky);
    hemi.groundColor.set(look.hemiGround);
    // 2026-12-13 v3.7.0 — 밤·비에도 캐릭터·몬스터가 묻히지 않게 최소 조도를 보장합니다.
    hemi.intensity = Math.max(1.05, look.hemiIntensity);
    sunLight.color.set(look.sun);
    sunLight.intensity = Math.max(0.7, look.sunIntensity);
    ambient.intensity = Math.max(0.3, look.ambient);

    const starsMaterial = stars.material as THREE.PointsMaterial;
    starsMaterial.opacity = look.stars;
    stars.visible = look.stars > 0.02;

    const sunMaterial = celestial.sun.material as THREE.MeshBasicMaterial;
    sunMaterial.opacity = look.sunDisc;
    celestial.sun.visible = look.sunDisc > 0.02;
    const moonMaterial = celestial.moon.material as THREE.MeshBasicMaterial;
    moonMaterial.opacity = look.moonDisc;
    celestial.moon.visible = look.moonDisc > 0.02;

    const windowMaterial = nightWindows.material as THREE.MeshBasicMaterial;
    windowMaterial.opacity = 0.85 * look.lamps;
    nightWindows.visible = look.lamps > 0.03;
    const haloMaterial = lampHalos.material as THREE.MeshBasicMaterial;
    haloMaterial.opacity = 0.7 * look.lamps;
    lampHalos.visible = look.lamps > 0.03;

    placeCelestial(minutes);
  }

  function setWeather(rain: number, wind: number): void {
    rainAmount = Math.max(0, Math.min(1, Number.isFinite(rain) ? rain : 0));
    windAmount = Math.max(0, Math.min(1, Number.isFinite(wind) ? wind : 0));
    rainLines.visible = rainAmount > 0.03;
    applyUmbrellaStates();
  }

  /** 보슴보슴 내리는 빗줄기 — 내 자리를 따라다니며 18m 높이에서 다시 내립니다. */
  function updateRain(dt: number): void {
    if (!rainLines.visible) return;
    const material = rainLines.material as THREE.LineBasicMaterial;
    material.opacity = 0.28 + 0.32 * rainAmount;
    rainLines.position.set(player.x, 0, player.z);
    const array = rainAttribute.array as Float32Array;
    const fall = (13 + windAmount * 8) * dt;
    const slant = 0.04 + windAmount * 0.16;
    for (let index = 0; index < array.length; index += 6) {
      let y = array[index + 1] - fall;
      if (y < 0) y += 18;
      array[index + 1] = y;
      array[index + 4] = y - 0.62;
      array[index + 3] = array[index] + slant;
    }
    rainAttribute.needsUpdate = true;
  }

  function trafficNear(): number {
    let best = Number.POSITIVE_INFINITY;
    for (const car of cars) {
      const distance = Math.hypot(car.group.position.x - player.x, car.group.position.z - player.z);
      if (distance < best) best = distance;
    }
    return THREE.MathUtils.clamp(1 - best / 26, 0, 1);
  }

  /* 🌍 v3.6.0 — 서버 공용 웨이브(몬스터·고정 포탑) 겹 */
  const hunt = createSharedHunt();
  scene.add(hunt.group);

  function frame(dt: number): void {
    const step = Math.min(0.05, Math.max(0.001, dt));
    elapsed += step;
    tuneQuality(step);

    updateGround(step);
    updatePlayer(step);
    /* 🌙 v3.17.0 — 소굴 토벌 검기 수명 관리 */
    slashArc3d.update(step);
    if (selectRing.visible) {
      const pulse = 1 + Math.sin(elapsed * 4) * 0.05;
      const base = selectRing.userData.baseScale as number | undefined;
      if (base) selectRing.scale.setScalar(base * pulse);
    }
    applyEmote();
    /* 🏰 v3.15.0 — 마을 방어의 전부: 방어 타워가 몬스터를 알아보고 스스로 쏩니다. */
    tower.frame(step);
    defenseLayer.frame(step, { x: player.x, z: player.z });
    hunt.frame(step, { x: player.x, z: player.z });
    heroLayer.frame(step, { x: player.x, z: player.z });
    if (transformGroup) {
      transformPower = Math.min(1, transformPower + step * 2);
      transformGroup.rotation.y += step * 0.8;
      const halo = transformGroup.userData.halo as THREE.Mesh | undefined;
      if (halo) halo.rotation.z += step * 1.4;
      const ring = transformGroup.userData.ring as THREE.Mesh | undefined;
      if (ring) {
        ring.scale.setScalar(0.9 + Math.sin(elapsed * 2.4) * 0.06);
        (ring.material as THREE.MeshBasicMaterial).opacity = 0.4 + 0.2 * transformPower;
      }
    }
    updateFriends(step);
    updateCamera(step);
    updateWalkers();
    updateCars(step);
    if (!reducedMotion) updateBirds();
    guide.update(step, { x: player.x, z: player.z });

    for (const critter of critters) {
      critter.update(elapsed);
      const started = bounce.get(critter.id);
      if (started !== undefined) {
        const k = Math.max(0, 1 - (elapsed - started) / 0.55);
        critter.group.position.y = Math.sin((1 - k) * Math.PI) * 0.3 * (k > 0 ? 1 : 0);
        if (k <= 0) {
          bounce.delete(critter.id);
          critter.group.position.y = 0;
        }
      }
    }

    for (const cloud of clouds) cloud.update(elapsed);

    // 하늘을 흐르는 구름 — 바람이 세면 조금 빨리
    const drift = (0.45 + windAmount * 2.8) * step;
    for (const item of drifting) {
      item.cloud.update(elapsed);
      item.cloud.group.position.x += drift * item.speed;
      if (item.cloud.group.position.x > 76) item.cloud.group.position.x = -76;
    }

    updateRain(step);

    renderer.render(scene, camera);
  }

  /* ---------------- 화면 좌표 ---------------- */
  const projected = new THREE.Vector3();
  function screenOf(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    projected.set(x, y, z).project(camera);
    const width = viewWidth || renderer.domElement.clientWidth || 1;
    const height = viewHeight || renderer.domElement.clientHeight || 1;
    return {
      x: (projected.x * 0.5 + 0.5) * width,
      y: (-projected.y * 0.5 + 0.5) * height,
      visible: projected.z < 1 && Math.abs(projected.x) < 1.2 && Math.abs(projected.y) < 1.2,
    };
  }
  function syncLabels(width: number, height: number, emit: (beat: WorldBeat) => void): void {
    for (const anchor of anchors) {
      anchor.object.getWorldPosition(projected);
      const distance = projected.distanceTo(camera.position);
      projected.project(camera);
      const onScreen =
        projected.z < 1 && Math.abs(projected.x) < 1.25 && Math.abs(projected.y) < 1.25;
      const fade = THREE.MathUtils.clamp(
        (LABEL_FADE_END - distance) / (LABEL_FADE_END - LABEL_FADE_START),
        0,
        1,
      );
      emit({
        key: anchor.key,
        x: (projected.x * 0.5 + 0.5) * width,
        y: (-projected.y * 0.5 + 0.5) * height,
        visible: onScreen && fade > 0.02,
        opacity: fade,
      });
    }
  }

    /* ---------------- 🎨 3D 배치 편집기 ---------------- */
  const editorGroup = new THREE.Group();
  editorGroup.name = "editor-props";
  scene.add(editorGroup);
  const editorProps = new Map<string, { prop: WorldEditorProp; root: THREE.Group }>();
  const selectRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.9, 0.07, 6, 30),
    new THREE.MeshBasicMaterial({ color: "#ffd166", transparent: true, opacity: 0.9, depthWrite: false }),
  );
  selectRing.rotation.x = Math.PI / 2;
  selectRing.position.y = 0.05;
  selectRing.visible = false;
  selectRing.renderOrder = 4;
  scene.add(selectRing);
  let editorSelected: string | null = null;
  let editorSeq = 0;

  function placePropRoot(root: THREE.Group, prop: WorldEditorProp): void {
    root.position.set(prop.x, 0, prop.z);
    root.rotation.y = (prop.rot * Math.PI) / 180;
    root.scale.setScalar(Math.max(0.2, prop.scale));
    root.userData.editorId = prop.id;
  }

  function selectProp(id: string | null): void {
    editorSelected = id;
    if (!id) {
      selectRing.visible = false;
      return;
    }
    const found = editorProps.get(id);
    if (!found) {
      editorSelected = null;
      selectRing.visible = false;
      return;
    }
    const radius = propDef(found.prop.kind).radius * Math.max(0.4, found.prop.scale) + 0.12;
    selectRing.position.set(found.prop.x, 0.05, found.prop.z);
    selectRing.userData.baseScale = radius;
    selectRing.scale.setScalar(radius);
    selectRing.visible = true;
  }

  function addProp(kind: WorldPropKind, x: number, z: number): WorldEditorProp {
    editorSeq += 1;
    const prop: WorldEditorProp = {
      id: `p${Date.now().toString(36)}${editorSeq}`,
      kind,
      x: Math.round(x * 100) / 100,
      z: Math.round(z * 100) / 100,
      rot: 0,
      scale: 1,
    };
    const root = buildEditorProp(kind);
    placePropRoot(root, prop);
    editorGroup.add(root);
    editorProps.set(prop.id, { prop, root });
    selectProp(prop.id);
    return { ...prop };
  }

  function updateProp(id: string, patch: Partial<Pick<WorldEditorProp, "x" | "z" | "rot" | "scale">>): void {
    const found = editorProps.get(id);
    if (!found) return;
    const next: WorldEditorProp = {
      ...found.prop,
      ...("x" in patch && Number.isFinite(patch.x) ? { x: Math.round(Number(patch.x) * 100) / 100 } : {}),
      ...("z" in patch && Number.isFinite(patch.z) ? { z: Math.round(Number(patch.z) * 100) / 100 } : {}),
      ...("rot" in patch && Number.isFinite(patch.rot) ? { rot: Math.round(Number(patch.rot)) } : {}),
      ...("scale" in patch && Number.isFinite(patch.scale) ? { scale: Math.round(Number(patch.scale) * 100) / 100 } : {}),
    };
    found.prop = next;
    placePropRoot(found.root, next);
    if (editorSelected === id) selectProp(id);
  }

  function removeProp(id: string): void {
    const found = editorProps.get(id);
    if (!found) return;
    editorGroup.remove(found.root);
    found.root.traverse((node) => {
      const piece = node as THREE.Mesh;
      piece.geometry?.dispose();
      const material = piece.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
      else material?.dispose();
    });
    editorProps.delete(id);
    if (editorSelected === id) selectProp(null);
  }

  function pickProp(ndcX: number, ndcY: number): string | null {
    ndc.set(ndcX, ndcY);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(editorGroup.children, true);
    for (const hit of hits) {
      let node: THREE.Object3D | null = hit.object;
      while (node) {
        const id = node.userData.editorId;
        if (typeof id === "string") return id;
        node = node.parent;
      }
    }
    return null;
  }

  function groundAt(ndcX: number, ndcY: number): { x: number; z: number } | null {
    ndc.set(ndcX, ndcY);
    raycaster.setFromCamera(ndc, camera);
    if (!raycaster.ray.intersectPlane(groundPlane, hitPoint)) return null;
    return { x: hitPoint.x, z: hitPoint.z };
  }

  /* ---------------- 누르기 ---------------- */
  function hitTest(ndcX: number, ndcY: number): WorldHitData | null {
    ndc.set(ndcX, ndcY);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(pickables, true);
    for (const hit of hits) {
      let node: THREE.Object3D | null = hit.object;
      while (node) {
        const data = node.userData.hit as WorldHitData | undefined;
        if (data) return data;
        node = node.parent;
      }
    }
    return null;
  }

  function walkToPointer(ndcX: number, ndcY: number): void {
    ndc.set(ndcX, ndcY);
    raycaster.setFromCamera(ndc, camera);
    if (!raycaster.ray.intersectPlane(groundPlane, hitPoint)) return;
    const point = clampWalk(hitPoint.x, hitPoint.z);
    player.target = point;
  }

  function walkTo(x: number, z: number): void {
    player.target = clampWalk(x, z);
  }

  /** 순간이동 — 습격이 시작될 때 방어선 앞으로 데려갑니다(카메라도 바로 따라갑니다). */
  function teleport(x: number, z: number): void {
    const spot = clampWalk(x, z);
    player.x = spot.x;
    player.z = spot.z;
    player.vx = 0;
    player.vz = 0;
    player.target = null;
    playerBaseY = groundHeightAt(player.x, player.z);
    figure.root.position.set(player.x, playerBaseY, player.z);
    lookTarget.set(player.x, CAMERA_LOOK_HEIGHT, player.z - CAMERA_LEAD);
    camera.position.set(
      lookTarget.x + Math.sin(orbit.yaw) * Math.cos(orbit.pitch) * orbitDist,
      lookTarget.y + Math.sin(orbit.pitch) * orbitDist,
      lookTarget.z + Math.cos(orbit.yaw) * Math.cos(orbit.pitch) * orbitDist,
    );
    camera.lookAt(lookTarget);
  }

  /* ---------------- 360도 시점 · 조이스틱·키보드 이동 ---------------- */
  function orbitBy(dx: number, dy: number): void {
    // 오른쪽으로 밀면 시점이 오른쪽으로 돌아가고, 위아래로 밀면 시점이 올라갔다 내려옵니다.
    // 목표 각도에 쌓고, 실제 회전은 updateCamera 가 부드럽게 따라갑니다(상·하한은 여기서 자름).
    addOrbit(orbitGoal, dx, dy, {
      yawSpeed: ORBIT_KEY_SPEED,
      pitchSpeed: ORBIT_PITCH_SPEED,
      minPitch: ORBIT_MIN_PITCH,
      maxPitch: ORBIT_MAX_PITCH,
    });
  }

  function resetOrbit(): void {
    orbit.yaw = 0;
    orbit.pitch = ORBIT_DEFAULT_PITCH;
    orbitGoal.yaw = orbit.yaw;
    orbitGoal.pitch = orbit.pitch;
  }

  /** 🕹️ v3.9.4 — 검사(E2E)용: 지금 이동 입력·시점 각도를 그대로 읽습니다. */
  function touchState(): {
    intent: { right: number; forward: number };
    magnitude: number;
    yaw: number;
    pitch: number;
    zoom: number;
  } {
    return {
      intent: { right: player.intent.x, forward: player.intent.y },
      magnitude: player.intent.length(),
      yaw: orbit.yaw,
      pitch: orbit.pitch,
      zoom: zoomFactor,
    };
  }

  /** 🎥 v3.9.5 — 검사용: 건물 가림 보정 정도 */
  function cameraClearanceState(): number {
    return Number(camClear.toFixed(3));
  }

  /** 두 손가락 핀치·마우스 휠 — 1보다 작으면 카메라가 가까이(클로즈업), 크면 멀리. */
  function zoomBy(factor: number): void {
    if (!Number.isFinite(factor) || factor <= 0) return;
    zoomFactor = THREE.MathUtils.clamp(zoomFactor * factor, ORBIT_ZOOM_MIN, ORBIT_ZOOM_MAX);
    orbitDistTarget = baseDistFor(camera.aspect) * zoomFactor;
  }

  function zoomLevel(): number {
    return zoomFactor;
  }

  function setMoveIntent(right: number, forward: number): void {
    const clampAxis = (value: number) =>
      Number.isFinite(value) ? THREE.MathUtils.clamp(value, -1, 1) : 0;
    const r = clampAxis(right);
    const f = clampAxis(forward);
    player.target = null;
    player.intent.set(r, f);
  }

  function nudge(id: CritterId): void {
    bounce.set(id, elapsed);
  }

  /* ---------------- 걷기 속도 · 문 앞 · 감정표현 · 현판 ---------------- */
  function setSpeed(next: number): void {
    if (!Number.isFinite(next) || next <= 0) return;
    /* 🏃 v3.17.0 — 상한을 달리기 최고 속도까지 올렸습니다(예전 4.5 는 5단계 6.5 를 깎아 먹었습니다). */
    walkSpeed = THREE.MathUtils.clamp(next, 0.8, RUN_SPEED);
    stride = strideForSpeed(walkSpeed);
    swingAmp = legSwingForSpeed(walkSpeed);
  }

  function doorNear(): string | null {
    let best: string | null = null;
    let bestDistance = DOOR_NEAR_RADIUS;
    for (const target of doorTargets) {
      const distance = Math.hypot(player.x - target.x, player.z - target.z);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = target.id;
      }
    }
    return best;
  }

  function playEmote(id: string): boolean {
    const def = emoteById(id);
    if (!def) return false;
    emote = { def, start: elapsed };
    // 제자리에서 추는 동작 — 걷던 목표는 놓아둡니다
    player.target = null;
    player.intent.set(0, 0);
    return true;
  }

  /** 🪑 v3.7.0 — 앉기·눕기·포옹. 같은 자세를 내 집·건물 안과 함께 씁니다. */
  function setPose(id: string): boolean {
    const def = poseById(id);
    if (!def) return false;
    poseId = def.id;
    if (def.id !== "stand") {
      player.target = null;
      player.intent.set(0, 0);
      emote = null;
    }
    return true;
  }

  function setGateTitle(title: string, subtitle = ""): void {
    paintSign(gate.plaque, title, subtitle);
  }

  function resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    viewWidth = width;
    viewHeight = height;
    renderer.setPixelRatio(quality);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = fovFor(camera.aspect);
    orbitDistTarget = baseDistFor(camera.aspect) * zoomFactor;
    orbitDist = orbitDistTarget;
    camera.updateProjectionMatrix();
  }

  function dispose(): void {
    vrm?.dispose();
    vrm = null;
    /* 🧑‍🤝‍🧑 v3.16.0 — 친구 VRM 도 함께 반납(마을을 나가도 메모리가 남지 않게) */
    for (const entry of friends.values()) entry.vrm?.dispose();
    friends.clear();
    heroLayer.dispose();
    tower.dispose();
    defenseLayer.dispose();
    canvas.removeEventListener("webglcontextlost", contextLost as EventListener);
    scene.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((material) => material.dispose());
      } else if (mesh.material && mesh.material !== undefined) {
        // 공용 재질은 여러 장면이 함께 쓸 수 있어 그대로 둡니다.
      }
    });
    renderer.dispose();
  }

  return {
    anchors,
    frame,
    /** ⚔️ v3.17.0 — 소굴 토벌 전용 내려베기(평화로운 마을에서는 화면이 부르지 않음) */
    lairStrike,
    lairSwinging,
    /** 검사용 — 검기가 실제로 띈는지 */
    slashArcState: () => slashArc3d.state(),
    perf: () => ({ pixelRatio: quality, fps: watch.fps, mobile, cap: ratio }),
    vrmFoot: () => {
      if (!vrm || !vrm.ready()) {
        return { ready: false, minY: null, leftFootY: null, rightFootY: null, groundY: playerBaseY };
      }
      const foot = vrm.foot();
      return {
        ready: true,
        minY: foot?.minY ?? null,
        leftFootY: foot?.leftFootY ?? null,
        rightFootY: foot?.rightFootY ?? null,
        groundY: playerBaseY,
      };
    },
    /** 🞞 v3.9.1 — 두 손의 월드 좌표(걷기 때 양팔이 앞뒤로 교차하는지 검사) */
    vrmHands: () => vrm?.hands() ?? null,
    vrmArmRaise: () => vrm?.armRaise() ?? null,
    vrmGait: () => vrm?.gait() ?? null,
    cameraState: () => ({
      dist: Number(orbitDist.toFixed(2)),
      target: Number(orbitDistTarget.toFixed(2)),
      aspect: Number(camera.aspect.toFixed(3)),
      fov: camera.fov,
      clear: Number(camClear.toFixed(2)),
      zoom: Number(zoomFactor.toFixed(2)),
    }),
    friendAvatars: () =>
      [...friends.values()].map((entry) => ({
        id: entry.id,
        nickname: entry.nickname,
        vrm: Boolean(entry.vrm?.ready()),
        block: entry.figure.body.visible,
        look: entry.key,
        x: Number(entry.x.toFixed(2)),
        z: Number(entry.z.toFixed(2)),
      })),
    /** 🎨 v3.9.1 — 마을 VRM 이 입은 꾸미기 상태(머리색·옷·소품) — 적용본이 반영됐는지 검사 */
    vrmLook: () => vrm?.look() ?? null,
    vrmFacing: () => {
      if (!vrm || !vrm.ready()) return null;
      const model = vrm.facing();
      if (!model) return null;
      const yaw = figure.root.rotation.y;
      const body = { x: Math.sin(yaw), z: Math.cos(yaw) };
      return { vrm: model, body, dot: Number((model.x * body.x + model.z * body.z).toFixed(3)) };
    },
    /** 🏰 v3.15.0 — 마을에서는 손에 무기가 없습니다(검사 스크립트 호환용으로 null). */
    vrmWeaponAim: () => null,
    resize,
    hitTest,
    walkToPointer,
    orbit: orbitBy,
    resetOrbit,
    zoomBy,
    zoomLevel,
    setMoveIntent,
    touchState,
    cameraClearance: cameraClearanceState,
    setFriends,
    setCrowd,
    nudge,
    walkTo,
    playerPosition: () => ({ x: player.x, z: player.z }),
    playerPose: () => ({
      x: player.x,
      z: player.z,
      heading: player.heading,
      walking: Math.hypot(player.vx, player.vz) > 0.12,
    }),
    setSpeed,
    speed: () => walkSpeed,
    doorNear,
    playEmote,
    setPose,
    pose: () => poseId,
    vrmState: () => ({ loaded: Boolean(vrm?.ready()), scale: vrm?.scale() ?? 0, look: vrm?.look() ?? null }),
    setVrmScale: (mult: number) => {
      if (!Number.isFinite(mult) || mult <= 0) return;
      vrm?.setScale(mult);
    },
    vrmScale: () => vrm?.scale() ?? readVrmScale(),
    vrmArms: () => vrm?.arms() ?? null,
    editor: {
      add: addProp,
      update: updateProp,
      remove: removeProp,
      duplicate: (id: string) => {
        const found = editorProps.get(id);
        if (!found) return null;
        const copy = addProp(found.prop.kind, found.prop.x + 1.2, found.prop.z + 0.6);
        updateProp(copy.id, { rot: found.prop.rot, scale: found.prop.scale });
        return { ...copy, rot: found.prop.rot, scale: found.prop.scale };
      },
      list: () => Array.from(editorProps.values()).map((entry) => ({ ...entry.prop })),
      setAll: (props: WorldEditorProp[]) => {
        for (const id of Array.from(editorProps.keys())) removeProp(id);
        for (const prop of props) {
          if (!prop || typeof prop.id !== "string") continue;
          const root = buildEditorProp(prop.kind);
          const clean: WorldEditorProp = {
            id: prop.id,
            kind: prop.kind,
            x: Number(prop.x) || 0,
            z: Number(prop.z) || 0,
            rot: Number(prop.rot) || 0,
            scale: Number(prop.scale) || 1,
          };
          placePropRoot(root, clean);
          editorGroup.add(root);
          editorProps.set(clean.id, { prop: clean, root });
        }
        selectProp(null);
      },
      select: selectProp,
      selected: () => editorSelected,
      pick: pickProp,
      ground: groundAt,
    },
    setGateTitle,
    setLook,
    setWeather,
    trafficNear,
    speedNow: () => Math.hypot(player.vx, player.vz),
    /** 🏃 v3.17.0 — 자동 달리기 상태(검사·속도 표시) */
    runState: () => ({
      run: Number(runWeight.toFixed(3)),
      hold: Number(runHold.toFixed(2)),
      speed: Number(movingSpeed.toFixed(2)),
      base: Number(walkSpeed.toFixed(2)),
      moving: runHold > 0,
    }),
    setGuide(target) {
      guide.set(target ? { x: target.x, z: target.z } : null);
    },
    guideDistance: () => guide.distance({ x: player.x, z: player.z }),
    hunt: {
      set: (wave: SharedWaveInput | null) => hunt.set(wave),
      active: () => hunt.active(),
      spots: () => hunt.spots(),
      turretSpots: () => hunt.turretSpots(),
      hit: (id: string, damage: number, crit?: boolean) => hunt.hit(id, damage, crit),
    },
    defense: {
      setLevels: (levels: DefenseLevels) => defenseLayer.setLevels(levels),
      startWave: (monsters: WaveMonster[], waveNumber: number, allyPoliceLevel?: number, spawn?: { x?: number; z?: number }) =>
        defenseLayer.startWave(monsters, waveNumber, allyPoliceLevel, spawn),
      stopWave: () => defenseLayer.stopWave(),
      active: () => defenseLayer.active(),
      kills: () => defenseLayer.kills(),
      alive: () => defenseLayer.alive(),
      total: () => defenseLayer.total(),
      attack: swingNow,
      strikeNearest: (x, z, reach, amount, crit = false) => defenseLayer.strikeNearest(x, z, reach, amount, crit),
      strikeArea: (x, z, radius, amount, by = "hero") => defenseLayer.strikeArea(x, z, radius, amount, by),
      spots: () => defenseLayer.spots(),
      setVulnerable: (on: boolean) => defenseLayer.setVulnerable(on),
      profile: () => combat,
      defenders: () => defenseLayer.defenders(),
    },
    teleport,
    tower: {
      setLevel: (level: number) => tower.setLevel(level),
      level: () => tower.level(),
      startRaid: (level?: number) => tower.startRaid(level),
      stopRaid: () => tower.stopRaid(),
      active: () => tower.active(),
      kills: () => tower.kills(),
      shots: () => tower.shots(),
      alive: () => tower.alive(),
      total: () => tower.total(),
      remaining: () => tower.remaining(),
      spots: () => tower.spots(),
      base: () => tower.base(),
      top: () => tower.top(),
      units: () => tower.units(),
      createdAt: () => tower.createdAt(),
    },
    setEquipment: applyEquipment,
    setTransform: applyTransform,
    heroes: {
      setUnlocked: (ids: string[]) => heroLayer.setUnlocked(ids),
      summon: (heroId: string) => heroLayer.summon(heroId),
      active: () => heroLayer.active(),
      spots: () => heroLayer.spots(),
      stateOf: (heroId: string) => heroLayer.stateOf(heroId),
      effects: () => heroLayer.effects(),
    },
    syncLabels,
    screenOf,
    dispose,
  };
}

export type { Figure };
