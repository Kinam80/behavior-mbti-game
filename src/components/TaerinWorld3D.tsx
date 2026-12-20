/**
 * 🌳 태린이 지도 — 3D 마을 화면(첫 화면 겸 지도).
 *
 * - 화면 전체가 3D 마을입니다. 길·잔디·건물 사이를 자유롭게 걸어 다니고(오픈월드),
 *   길을 누르면 그 자리로, 위아래로 끌면 앞뒤로 걸어갑니다.
 * - 건물·안내판·동물·입구 현판을 누르면 각자 할 일을 합니다.
 * - 건물 문 앞에 다가가면 이름과 "들어가기" 안내가 떠서, 걸어가서 들어갈 수 있습니다.
 * - 위·아래 UI 는 반투명 유리(글래스모피즘)로 띄웁니다.
 * - 3D 를 못 쓰는 기기(또는 WebGL 실패)에서는 부모가 2D 화면을 대신 보여 줍니다.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TaerinLeagueBoard } from "./TaerinLeague";
import { TaerinStatsPanel } from "./TaerinStatsPanel";
import { TaerinAdminPanel } from "./TaerinAdminPanel";
import { TaerinExit } from "./TaerinExit";
import { TaerinVersionBadge } from "./TaerinVersionBadge";
import { getEditorState, readPropEdits, setWorldHandle, syncProps } from "../lib/taerinEditor";
import { readStick, stickTravel } from "../lib/taerinInput";
import type { WorldPropKind } from "../lib/taerinProps3D";
import { TAERIN_VERSION } from "../lib/taerinVersion";
import { TaerinCraftSheet, type CraftTab } from "./TaerinCraftSheet";
import { TaerinDefensePanel, type DefenseTab } from "./TaerinDefense";
import {
  clearLair,
  completeWave,
  emptyDefenseState,
  formatCountdown,
  formatDuration,
  loadDefenseState,
  localWaveClock,
  recallEquipment,
  rememberEquipment,
  timelineFromClock,
  type DefenseState,
} from "../lib/taerinDefense";
import type { DefenseEvent } from "../lib/taerinDefense3D";
import {
  COMBAT,
  combatProfile,
  damageText,
  lairBossServerHp,
  reduceDamage,
  regenPerSecond,
} from "../lib/taerinCombat";
import { TaerinDamagePops, TaerinFaint, type DamagePop } from "./TaerinCombatHud";
import {
  emptyHeroesState,
  loadHeroes,
  readAutoAwaken,
  saveAutoAwaken,
  summonHero,
  unlockHero,
  type Hero,
  type HeroEntry,
  type HeroesState,
} from "../lib/taerinHeroes";
import type { HeroEvent } from "../lib/taerinHeroes3D";
import { TaerinAttendanceSheet } from "./TaerinAttendanceSheet";
import { TaerinMailbox } from "./TaerinMailbox";
import { TaerinAvatarArt } from "./TaerinAvatarArt";
import { TaerinAvatar3DView } from "./TaerinAvatar3DView";
import { TaerinGearSummary } from "./TaerinDungeonHud";
import { readInventory } from "../lib/taerinDungeon";
/* ⚔️ v3.17.0 — 소굴 토벌도 사냥터·던전 장비(9부위·세트·유물·보유 효과)로 싸웁니다. */
import { readRelics } from "../lib/taerinRelic";
import { critChanceOf, loadoutBonus } from "../lib/taerinLoadout";
import { TaerinMapBoard } from "./TaerinWorldMap";
import { COSTUME_LINES, type MulboraCostume } from "./TaerinTown";
import { useTaerinTown } from "../lib/useTaerinTown";
import { useTaerinBoards, badgeText, CROWN_EMOJI, type LeagueBadge } from "../lib/taerinBoards";
import {
  AVATAR_OPTIONS,
  defaultAvatar,
  describeAvatarParts,
  hasStoredAvatarIdentity,
  canManageVillage,
  loadStoredAvatar,
  recallAdminPass,
  recallAvatarName,
} from "../lib/taerinAvatar";
import { CHAT_BUBBLE_MS, cleanChatText, makeChatLine, type ChatLine } from "../lib/taerinChat";
import {
  EMPTY_FRIENDS,
  visitFriendHome,
  FriendsError,
  addFriend as addFriendApi,
  FRIEND_POLL_MS,
  fetchFriends,
  freshInvites,
  kindLabel,
  myFriendIdentity,
  newlyOnlineFriends,
  pingFriends,
  readInviteLock,
  removeFriend as removeFriendApi,
  respondInvite,
  saveInviteLock,
  sendFriendInvite,
  setInviteLock,
  type FriendInvite,
  type FriendsState,
} from "../lib/taerinFriends";
import { EMOTES, EMOTE_HELP, parseEmoteCommand, type EmoteDef } from "../lib/taerinEmotes";
import { readVrmEnabled } from "../lib/taerinVrm";
import { POSE_CHIPS } from "../lib/taerinPoses";
import {
  HeartsError,
  clampHearts,
  fetchHearts,
  heartLine,
  mergeHearts,
  sendHeart,
  type HeartWallet,
} from "../lib/taerinHearts";
import {
  DEFAULT_GATE_SIGN,
  canEditGate,
  fetchGateSign,
  readGateSign,
  saveGateSign,
  saveGateSignRemote,
  GATE_SUBTITLE_MAX,
  GATE_TITLE_MAX,
  type GateSign,
} from "../lib/taerinGateSign";
import { TaerinFriendsWindow } from "./TaerinFriendsWindow";
import { TaerinMemberMenu, type MemberMenuBusy } from "./TaerinMemberMenu";
import { TaerinInterior } from "./TaerinInterior";
import { TaerinMarket, type MarketTab } from "./TaerinMarket";
import type { InteriorKind } from "../lib/taerinInterior3D";
import { TaerinChatChannels } from "./TaerinChatChannels";
import { TaerinChannelBadge } from "./TaerinChannelBadge";
import {
  channelNotice,
  channelNumberFromCode,
  clearChannelSeat,
  enterChannel,
  guestChannelName,
  isChannelCode,
  fetchChannels,
  moveChannel,
  readChannelPick,
  readChannelSeat,
  saveChannelSeat,
  type ChannelSeat,
} from "../lib/taerinChannels";
import { TaerinArcadeFrame } from "./TaerinArcadeFrame";
import { TaerinForgeSheet } from "./TaerinForgeSheet";
import {
  VILLAGE_SYNC_MS,
  fetchVillage,
  type VillageWave,
} from "../lib/taerinWorldSync";
import {
  CHAT_POLL_MS,
  freshChatMessages,
  mergeMessages,
  nextCursor,
  pollWorldChat,
  sendWorldChat,
  whisperTargets,
  type ChatChannel,
  type WorldChatMessage,
} from "../lib/taerinWorldChat";
import { shouldSkipFrame, startPollLoop, type PollLoop } from "../lib/taerinPerf";
import { addFriendship, bestPresentBonus, friendshipText, pingFriendshipOnChat } from "../lib/taerinFriendship";
import { fetchMailCount, myIdentity, setCachedWallet, type Identity } from "../lib/taerinEconomy";
import { trackDailyAction } from "../lib/taerinDailyMbti";
import { roomReturnLine, roomSummary, takeRoomReturn } from "../lib/taerinRoomLog";
import {
  FALLBACK_MASTER,
  fieldHref,
  parseVillageGuide,
  loadCraftMaster as loadCraftMasterData,
  fetchCraftState,
  type CraftMaster,
  type CraftState,
  type GuideTarget,
} from "../lib/taerinCraft";
import { useWallet } from "../lib/useWallet";
import { shareWorld } from "../lib/taerinShare";
import {
  RUN_SPEED,
  WALK_SPEED_STEPS,
  nextWalkStep,
  readWalkStep,
  saveWalkStep,
  walkSpeedOf,
  walkSpeedOption,
  type WalkSpeedStep,
} from "../lib/taerinWalkSpeed";
import { playTownSound, setTownMuted, setTownVolumeScale } from "../lib/taerinTownAudio";
import {
  createWorldMix,
  readStoredMuted,
  readStoredVolume,
  saveStoredMuted,
  saveStoredVolume,
  volumeLabel,
  type WorldMix,
} from "../lib/taerinWorldMix";
import { surfaceAt } from "../lib/taerinWorldSurface";
import type { SkyLook, WeatherNow } from "../lib/taerinSky";
import { TaerinSkyBadge, TaerinVolumePanel } from "./TaerinWorldSky";
import { createTaerinWorld, type FriendPose, type TaerinWorld, type WorldBeat } from "../lib/taerinWorld";
import {
  RAID_MONSTER_COUNT,
  RAID_SECONDS,
  clampTowerLevel,
  setTowerLevel,
  TOWER_NEAR_DISTANCE,
  raidClock,
  readTowerProgress,
  settleTowerRaid,
  towerSpec,
  upgradeTower,
  type TowerProgress,
} from "../lib/taerinTower";
import { TaerinTowerSheet } from "./TaerinTowerSheet";
import type { TowerEvent } from "../lib/taerinTower3D";
import { useTaerinWorldRoom } from "../lib/useTaerinWorldRoom";
/* 🧑‍🤝‍🧑 v3.16.0 — 상대를 눌러서 파티·귓속말·친구 */
import { befriendMember, inSameParty, partyWithMember } from "../lib/taerinMemberActions";
import { forgetPartyCode, leaveParty } from "../lib/taerinParty";
/* 🤝 v3.17.3 — 파티는 App keeper 한 곳이 들고 화면을 옮겨도 이어집니다 */
import { setPartyState, usePartyState } from "../lib/taerinPartyKeeper";
import {
  WORLD_MAX_MEMBERS,
  chatRemainingMs,
  clearPendingRoom,
  isChatVisible,
  otherMembers,
  readPendingRoom,
  readWorldSeat,
  rememberPendingRoom,
  roomCodeFromLocation,
  setRoomCodeInLocation,
  shareWorldRoom,
  worldClientId,
  worldRoomLink,
  type WorldRoomState,
} from "../lib/taerinWorldRooms";
import {
  CLOUD_SPOTS,
  SOON_MESSAGE,
  WORLD_PLACES,
  ZONE_GROUPS,
  doorStepFor,
  mapPercent,
  placeById,
  type WorldPlace,
} from "../lib/taerinWorldPlaces";

const POS_KEY = "taerin:world:pos";

/* ⚔️ v3.17.0 — 소굴 토벌 상수 (한 곳) —
 *  · 안전장치 90초: 그 안에 못 잡으면 정리(멈춤 방지). 예전 18초는 "기다리기만" 했습니다.
 *  · 칼 닿는 거리 7m: 우두머리는 걸어 오므로, 조금 멀어도 내려베기가 닿게(방향 무관).
 *  · 총공격 6초 대기. */
const LAIR_LIMIT_MS = 90_000;
const LAIR_REACH = 7;
const LAIR_BLAST_COOLDOWN = 6;

interface SavedPosition {
  x: number;
  z: number;
}

function readSavedPosition(): SavedPosition | null {
  try {
    const raw = window.sessionStorage.getItem(POS_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof (parsed as SavedPosition).x === "number" &&
      typeof (parsed as SavedPosition).z === "number"
    ) {
      return { x: (parsed as SavedPosition).x, z: (parsed as SavedPosition).z };
    }
    return null;
  } catch {
    return null;
  }
}

function savePosition(position: SavedPosition): void {
  try {
    window.sessionStorage.setItem(POS_KEY, JSON.stringify(position));
  } catch {
    /* 저장을 못 해도 이번 화면은 그대로입니다 */
  }
}

const DOCK = [
  { href: "#/taerin-home", emoji: "🏠", label: "내 집" },
  { href: "#/taerin-lounge", emoji: "🛋️", label: "휴게실" },
  { href: "#/taerin-school", emoji: "🏫", label: "학교" },
  { href: "#/taerin-study", emoji: "📚", label: "독서실" },
  { href: "#/taerin-gather", emoji: "🌾", label: "채집·낚시" },
  { href: "#/taerin-hunt", emoji: "⚔️", label: "사냥터" },
  { href: "#/taerin-dungeon", emoji: "🏰", label: "던전" },
  { href: "#/taerin-avatar", emoji: "🧑‍🎨", label: "아바타" },
];

export interface TaerinWorld3DProps {
  /** 첫 화면(#/)인지 — 왼쪽 위 '홈으로' 버튼을 감춥니다 */
  home: boolean;
  /** 2D 로 보기 (첫 화면이면 클래식 카드 목록, 지도면 2D 지도) */
  onShowFlat: () => void;
  /** 🚪 v3.18.0 — `← 나가기` → 2D 첫 화면(테스트 입구)으로 복귀. 없으면 onShowFlat */
  onExitWorld?: () => void;
  onStart: (mode: "lite" | "deep") => void;
  onStartMode: (mode: "kids" | "mz") => void;
  onStartSurvival: () => void;
  /** WebGL 을 못 켰을 때 — 부모가 2D 로 넘깁니다 */
  onFail: () => void;
}

/**
 * 아래 가운데의 작은 조이스틱 — 카메라가 보는 방향 기준으로 걷습니다(화면 드래그는 시점 회전).
 * 평소에는 희미한 유리로 두고, 손가락으로 밀고 있을 때만 또렷해집니다.
 * 문 앞에 서서 '들어가기' 카드가 뜨면(`lifted`) 카드 위로 살짝 비켜 섭니다.
 *
 * 🕹️ v3.9.4 — 모바일 표준: 데드존 9%(최소 3px) · 최대 반경 클램프 · 데드존 밖은 smoothstep,
 * `pointerId` 하나만 추적해 두 번째 손가락이 조이스틱을 훔치지 못하게 합니다.
 */
function WorldJoystick({
  onMove,
  lifted = false,
  editId,
}: {
  onMove: (right: number, forward: number) => void;
  lifted?: boolean;
  /** 🎨 편집기에서 조이스틱을 따로 고를 수 있게 하는 이름 */
  editId?: string;
}) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLSpanElement | null>(null);
  const activeId = useRef<number | null>(null);
  const [pressing, setPressing] = useState(false);

  const place = (dx: number, dy: number) => {
    if (!knobRef.current) return;
    knobRef.current.style.transform = `translate(-50%, -50%) translate(${dx}px, ${dy}px)`;
  };

  const apply = (event: React.PointerEvent<HTMLDivElement>) => {
    const base = baseRef.current;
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
    place(read.knobX, read.knobY);
    onMove(read.right, read.forward);
  };

  const release = () => {
    activeId.current = null;
    setPressing(false);
    place(0, 0);
    onMove(0, 0);
  };

  return (
    <div
      className={`taerin-world-stick${lifted ? " is-lifted" : ""}${pressing ? " is-active" : ""}`}
      {...(editId ? { "data-edit-id": editId } : {})}
    >
      <div
        ref={baseRef}
        className="taerin-world-stick-base"
        role="application"
        aria-label="이동 조이스틱 — 밀면 그 방향으로 걸어요"
        onPointerDown={(event) => {
          // 두 번째 손가락이 미끄러져 들어와도 잡고 있던 손가락을 그대로 따릅니다.
          if (activeId.current !== null && activeId.current !== event.pointerId) return;
          activeId.current = event.pointerId;
          setPressing(true);
          event.currentTarget.setPointerCapture?.(event.pointerId);
          apply(event);
        }}
        onPointerMove={(event) => {
          if (activeId.current !== event.pointerId) return;
          apply(event);
        }}
        onPointerUp={(event) => {
          if (activeId.current !== event.pointerId) return;
          release();
        }}
        onPointerCancel={(event) => {
          if (activeId.current !== event.pointerId) return;
          release();
        }}
        onLostPointerCapture={(event) => {
          // 캡처가 풀리면(창이 가려지거나 전화가 오면) 0으로 — 손을 떼지 못해도 캐릭터가 계속 걷지 않게
          if (activeId.current !== event.pointerId) return;
          release();
        }}
      >
        <span ref={knobRef} className="taerin-world-stick-knob" aria-hidden="true">
          ✥
        </span>
      </div>
      <span className="taerin-world-stick-hint" aria-hidden="true">
        밀어서 걷기
      </span>
    </div>
  );
}

export function TaerinWorld3D({
  home,
  onShowFlat,
  onExitWorld,
  onStart,
  onStartMode,
  onStartSurvival,
  onFail,
}: TaerinWorld3DProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<TaerinWorld | null>(null);
  /** 💓 v3.9.0 — 지금 돌고 있는 폴링 루프들(검사용 상태·모달에서 쉼) */
  const pollLoops = useRef<PollLoop[]>([]);
  /**
   * 🕹️ v3.9.4 — `openLayer("craft")` 가 자기 자신을 다시 불러 **스택이 넘치던** 재귀를 막습니다.
   * (공방 창은 재료·레시피를 먼저 불러와야 그려지므로 `openCraft` 를 그대로 부릅니다.)
   */
  const openCraftRef = useRef<(tab?: CraftTab) => void>(() => undefined);
  /** 🪟 v3.9.0 — 모달/큰 창이 화면을 덮었는지(3D 를 초당 15장으로 줄임) */
  const overlayOpenRef = useRef(false);
  const labelRefs = useRef(new Map<string, HTMLElement>());
  const sizeRef = useRef({ width: 0, height: 0 });
  const navigatingRef = useRef(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const town = useTaerinTown();
  const townRef = useRef(town);
  townRef.current = town;

  const boards = useTaerinBoards();
  /* ⭐ 별 지갑 · 📮 새 편지 배지 */
  const walletState = useWallet();
  /* 💗 하트 · ⭐ 친구 별 (v3.7.0) — 하루 10개, 10개면 합치기 */
  const [heartWallet, setHeartWallet] = useState<HeartWallet | null>(null);
  const [heartBusy, setHeartBusy] = useState(false);
  const heartLoadedFor = useRef("");
  const [walletOpen, setWalletOpen] = useState(false);
  const [mailOpen, setMailOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  /* 🏞️ v3.11.0 — 방(사냥터·채집낚시)에서 막 돌아왔을 때 한 번 보여 주는 카드 */
  const [roomCard, setRoomCard] = useState<{ room: string; line: string } | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  /* ☰ ▾ 마을 메뉴 (v3.5.3) — 상단 바에 두지 않은 기능은 모두 이 앞쪽 패널 안에 있습니다. */
  const [menuOpen, setMenuOpen] = useState(false);
  /* 🗺️ 미니맵 접기/펼치기 (v3.5.3) — 평상시에는 작은 알약만 두어 하늘을 비웁니다. */
  const [miniOpen, setMiniOpen] = useState(false);
  /* 🏠 장소 바로가기 접기/펼치기 (v3.5.3) — 맨 아래는 채팅창, 그 위에 작은 토글만. */
  const [dockOpen, setDockOpen] = useState(false);
  const [leagueOpen, setLeagueOpen] = useState(false);
  /* 📊 방문자 통계 · 🛡️ 마을 관리실 — 관리자에게만 단추가 보입니다 */
  const [statsOpen, setStatsOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  /** 🧭 마을 안 길 안내 — 공방·상점까지 핀과 화살표 */
  const [villageGuide, setVillageGuide] = useState<{ label: string; distance: number } | null>(null);
  /* 🔨 공동 작업실 — 채집 재료로 가구·전자제품을 만드는 창 (2026-12-12 2단계) */
  const [craftOpen, setCraftOpen] = useState(false);
  const [craftTab, setCraftTab] = useState<CraftTab>("process");
  const [craftMaster, setCraftMaster] = useState<CraftMaster | null>(null);
  const [craftState, setCraftState] = useState<CraftState | null>(null);
  const craftIdentity = useMemo<Identity | null>(() => myIdentity(), []);
  /* 🛡️ 마을 방어 (v3.2.0) — 10분 웨이브 · 방어선 · 소굴 · 검은별 교환소 */
  const [defenseOpen, setDefenseOpen] = useState(false);
  const [defenseTab, setDefenseTab] = useState<DefenseTab>("tower");
  const [defense, setDefense] = useState<DefenseState>(() => emptyDefenseState());
  const defenseRef = useRef<DefenseState>(defense);
  defenseRef.current = defense;
  const [waveRunning, setWaveRunning] = useState(false);
  /* 🏰 v3.15.0 — 방어 타워(1~5단계) · 방어 훈장 · 강화 창 · 습격 HUD */
  const [towerProgress, setTowerProgress] = useState<TowerProgress>(() => readTowerProgress());
  const towerProgressRef = useRef<TowerProgress>(towerProgress);
  towerProgressRef.current = towerProgress;
  const [towerSheetOpen, setTowerSheetOpen] = useState(false);
  /** 타워 HUD 를 초당 4번만 갱신하기 위한 시각 */
  const towerHudAt = useRef(0);
  const [towerNear, setTowerNear] = useState(false);
  const towerNearRef = useRef(false);
  const [raidHud, setRaidHud] = useState<{ active: boolean; alive: number; total: number; kills: number; left: number }>({
    active: false,
    alive: 0,
    total: RAID_MONSTER_COUNT,
    kills: 0,
    left: 0,
  });
  const waveActiveRef = useRef(false);
  const scheduleRef = useRef<{ waveNumber: number; startAt: number; endsAt: number } | null>(null);
  const postedWaves = useRef(new Set<number>());
  /** 습격 동안 가까이 당겨 보여 주기 위해 기억해 둔 줌 배율 */
  const waveZoomRef = useRef<number | null>(null);
  /** 🕳️ 소굴 전투가 진행 중인지(일반 웨이브와 구분) */
  const lairBattleRef = useRef<{ mode: "party" | "solo" } | null>(null);
  /** ⚔️ v3.17.0 — 소굴 토벌 HUD(우두머리 HP·남은 시간·내 한 방) */
  const [lairHud, setLairHud] = useState<{ name: string; hp: number; maxHp: number; left: number; attack: number } | null>(
    null,
  );
  /** 토벌 중 내 한 방·치명타 — 시작할 때 한 번 계산해 둠 */
  const lairPowerRef = useRef<{ attack: number; crit: number }>({ attack: 4, crit: COMBAT.critChance });
  /** 💥 총공격 재사용 대기(초) */
  const [lairBlast, setLairBlast] = useState(0);
  /** 토벌이 끝나야 하는 시각(안전장치) */
  const lairEndsAtRef = useRef(0);
  const defenseBadgeRef = useRef<HTMLButtonElement | null>(null);
  const transformPillRef = useRef<HTMLSpanElement | null>(null);
  const postWaveRef = useRef<(waveNumber: number, kills: number) => void>(() => undefined);
  /** 🏰 v3.15.0 — 습격이 끝났을 때 방어 훈장을 정산합니다(같은 습격은 한 번만) */
  const towerSettleRef = useRef<(kills: number) => void>(() => undefined);
  /** 지금 습격의 번호(정산 중복 방지) · 이미 정산한 습격 번호 */
  const activeRaidRef = useRef<number | null>(null);
  const settledRaidRef = useRef<number | null>(null);
  /** 이번 습격에서 타워가 막은 수(화면 쪽 누적) — 3D 장면이 다시 만들어져도 잃지 않습니다 */
  const raidKillsRef = useRef(0);
  /* 🦸 동네 주민 히어로 5종 (v3.3.0) — 영입·각성·쿨타임 · 각성 컷인 · 긴급 속보 */
  const [heroes, setHeroes] = useState<HeroesState>(() => emptyHeroesState());
  const heroesRef = useRef<HeroesState>(heroes);
  heroesRef.current = heroes;
  const [heroCutIn, setHeroCutIn] = useState<{ hero: Hero; stamp: number } | null>(null);
  const cutInTimer = useRef<number | null>(null);
  const [news, setNews] = useState<{ stamp: number; kind: "wave" | "danger" | "hero" | "peace"; text: string } | null>(null);
  const newsTimer = useRef<number | null>(null);
  /** 돌파 속보를 이미 띄운 습격 번호(같은 습격에 계속 띄우지 않게) */
  const breachNewsFor = useRef<number | null>(null);
  const [autoAwaken, setAutoAwaken] = useState<boolean>(() => readAutoAwaken());
  const autoAwakenRef = useRef<boolean>(autoAwaken);
  autoAwakenRef.current = autoAwaken;
  const summonRef = useRef<(hero: HeroEntry, auto?: boolean) => void>(() => undefined);
  /** 검사·화면이 읽는 각성 기록 — 자동 각성·필살기 횟수 */
  const heroStatsRef = useRef({ summons: 0, autoSummons: 0, strikes: 0, kills: 0 });
  const [mapPick, setMapPick] = useState<WorldPlace | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [hintVisible, setHintVisible] = useState(true);

  /* 🔊 마을 전체 음량 (0~100) · ⏸ 음소거 — 기기에 남겨 다시 와도 그대로 */
  const [worldVolume, setWorldVolume] = useState(() => readStoredVolume());
  const [worldMuted, setWorldMuted] = useState(() => readStoredMuted());
  /* 위쪽 유리 판 — 🕕 시간·날씨와 🔊 음량 판은 한 번에 하나만 */
  const [panel, setPanel] = useState<"sky" | "sound" | null>(null);

  /* 걷기 속도 1~5단계 — 고른 단계는 기기에 남겨 다시 와도 그대로 */
  const [walkStep, setWalkStep] = useState<WalkSpeedStep>(() => readWalkStep());
  /** 🏃 v3.17.0 — 자동 달리기(0 걷기 ~ 1 달리기) — 속도 버튼이 "달리기"로 바뀍니다 */
  const [runNow, setRunNow] = useState(0);
  const walkOption = walkSpeedOption(walkStep);

  /* 한마디(채팅) — 하단 독 바로 위에 늘 떠 있는 입력창. chatOpen 은 '동작 칩 펼침' */
  const [chatOpen, setChatOpen] = useState(false);
  /* 🪑 지금 고른 자세 — 칩 표시용(3D 실제 자세는 world 가 들고 있습니다) */
  const [poseNow, setPoseNow] = useState("stand");
  const [draft, setDraft] = useState("");
  const [say, setSay] = useState<ChatLine | null>(null);
  /* 💬 v3.6.0 — 채팅 3채널. 위치 동기화와 떼어 낸 전용 주소로 오갑니다. */
  const [chatChannel, setChatChannel] = useState<ChatChannel>("world");
  const [chatTarget, setChatTarget] = useState("");
  const [chatMessages, setChatMessages] = useState<WorldChatMessage[]>([]);
  /* 🔒 받은 귓속말 알림 (v3.9.9) — 분홍 카드로 잠깐 떠서, 누르면 바로 답장 모드 */
  const [whisperAlert, setWhisperAlert] = useState<{ from: string; text: string; key: string } | null>(
    null,
  );
  const [chatBusy, setChatBusy] = useState(false);
  const [chatOnline, setChatOnline] = useState<{ nickname: string; where: string; same_space: boolean }[]>([]);
  const chatCursorRef = useRef(0);
  /* 🐞 v3.17.3 — 이미 본 말 id — 서버가 since 와 같은 ms 의 말을 다시 내려도 한 번만 반응하게 */
  const chatSeenRef = useRef(new Set<string>());
  const chatFriendshipAt = useRef(new Map<string, number>());
  /* 🌍 v3.6.0 — 서버가 들고 있는 마을 공용 웨이브 */
  const villageWaveRef = useRef<VillageWave | null>(null);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [arcadeOpen, setArcadeOpen] = useState(false);
  const [forgeOpen, setForgeOpen] = useState(false);
  /* 🏛️ v3.7.0 — 건물 안 3D 공간(공동 작업실·학교·오락실·상점) */
  const [interior, setInterior] = useState<InteriorKind | null>(null);
  /* 🛒 마을 상점 — 별 상점·우정 상점·교환소 */
  const [marketOpen, setMarketOpen] = useState(false);
  const [marketTab, setMarketTab] = useState<MarketTab>("star");
  /* ⚒️ 강화 능력치 — 전투 값에 더해 실제로 체감되게(v3.6.0) */
  const [forgeSummary, setForgeSummary] = useState<{ attack: number; guard: number }>({ attack: 0, guard: 0 });
  /* 입력에 포커스가 오면(폰 키보드가 올라오면) 조이스틱·문 앞 카드가 비켜섭니다 */
  const [typing, setTyping] = useState(false);
  const [kbInset, setKbInset] = useState(0);
  /* 위쪽 바가 두 줄이 됐을 때 아래 배지들이 내려갈 거리(v3.5.1) */

  /* 문 앞 안내 */
  const nearRef = useRef<string | null>(null);
  const [nearDoor, setNearDoor] = useState<WorldPlace | null>(null);

  /* 입구 현판 — 주인은 글자를 고칠 수 있습니다 */
  const adminUnlocked = useMemo(() => canManageVillage(), []);
  const [gateSign, setGateSign] = useState<GateSign>(() => readGateSign(undefined, recallAvatarName().trim()));
  const [gateEditOpen, setGateEditOpen] = useState(false);
  const [gateTitleDraft, setGateTitleDraft] = useState(() => readGateSign(undefined, recallAvatarName().trim()).title);
  const [gateSubtitleDraft, setGateSubtitleDraft] = useState(() => readGateSign(undefined, recallAvatarName().trim()).subtitle);

  const miniDotRef = useRef<HTMLDivElement | null>(null);
  const bigDotRef = useRef<HTMLDivElement | null>(null);

  /* 🐞 v3.14.1 — 아바타 생성·저장이 끝나면 다른 탭·다른 화면에서 돌아와도 바로 다시 읽습니다.
   * (예전에는 화면을 열 때 한 번만 읽어서, 저장 직후에도 '아바타 만들기' 배너가 남았습니다.) */
  const [profileVersion, setProfileVersion] = useState(0);
  /** ⚔️ v3.15.1 — 캐릭터 창 아래 9부위 장비(기기 저장) — 창을 열 때마다 다시 읽습니다 */
  const [profileGear, setProfileGear] = useState(() => readInventory());
  useEffect(() => {
    const refresh = () => setProfileVersion((value) => value + 1);
    window.addEventListener("storage", refresh);
    window.addEventListener("taerin:avatar-updated", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("taerin:avatar-updated", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  useEffect(() => {
    if (profileOpen) setProfileGear(readInventory());
  }, [profileOpen]);

  const name = useMemo(() => recallAvatarName().trim(), [profileVersion]);
  const avatar = useMemo(() => loadStoredAvatar(), [profileVersion]);
  /** 아직 아바타를 만들지 않은 신규 방문자 — 길만 둘러보고, 게임은 모두 그대로 쓸 수 있습니다. */
  const hasAvatar = useMemo(() => hasStoredAvatarIdentity(), [profileVersion]);
  /* 👋 v3.14.1 — 아바타가 없어도 공용 채널에는 들어갑니다(배지·다른 사람 구경·인원 표시).
   * 손님은 브라우저별 임시 이름(`손님XXXX`)과 기본 외형으로 서버에 자리만 잡습니다. */
  const guestName = useMemo(() => guestChannelName(), []);
  const channelName = hasAvatar ? name : guestName;
  const channelAvatar = useMemo(
    () => (hasAvatar ? avatar.parts : defaultAvatar().parts),
    [avatar, hasAvatar],
  );
  const [guestPromptOpen, setGuestPromptOpen] = useState(false);
  const starNickname = boards.study.plates.star.nickname;
  const iAmStar = Boolean(starNickname && name && name === starNickname);

  const [look] = useState<MulboraCostume>(() => {
    if (Math.random() >= 0.35) return "none";
    const pool: MulboraCostume[] = ["detective", "astronaut", "cat", "santa", "rain"];
    return pool[Math.floor(Math.random() * pool.length)] ?? "none";
  });

  /* 💌 친구 초대 방 — 초대 링크(#/?room=AB12)로 들어오면 그 방에 함께 섭니다.
   * 🌐 v3.9.9 — 초대 코드가 없으면 **공용 채널**(1채널 우선, 정원 10명)로 자동 입장합니다.
   *    (2026-12-15: "접속할 때마다 각자 방 코드로 흩어져 혼자 있게 되는 구조를 채널로 개편") */
  const [inviteCode] = useState<string | null>(
    () => roomCodeFromLocation() ?? readPendingRoom(),
  );
  const [roomCode, setRoomCode] = useState<string | null>(inviteCode);
  /* 🌐 내 채널 자리 — 맵을 옮겨도 이어지도록 브라우저에 남깁니다 */
  const [channelSeat, setChannelSeat] = useState<ChannelSeat | null>(() => readChannelSeat());
  const channelRef = useRef<ChannelSeat | null>(channelSeat);
  channelRef.current = channelSeat;
  /* 🐞 v3.17.3 — 채널을 옮기는 동안 옛 자리 동기화를 잠시 멈춥니다(403·onLost 경합 방지) */
  const [channelPaused, setChannelPaused] = useState(false);
  const channelMovingRef = useRef(false);
  const roomRef = useRef<ReturnType<typeof useTaerinWorldRoom> | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  /* 👋 닉네임 친구 — 내 친구 목록·지금 접속 중·받은 초대 (v3.5.4) */
  const friendIdentity = useMemo(() => myFriendIdentity(), []);
  const [friends, setFriends] = useState<FriendsState | null>(null);
  const [friendDraft, setFriendDraft] = useState("");
  const [friendBusy, setFriendBusy] = useState("");
  const [friendError, setFriendError] = useState("");
  /* 🔕 초대 안 받기 — 기기에 먼저 남기고 서버에도 알립니다 */
  const [inviteLocked, setInviteLocked] = useState(() => readInviteLock());
  /* 💌 받은 초대 팝업 — 수락해야만 들어갑니다(최상위 레이어) */
  const [incoming, setIncoming] = useState<FriendInvite | null>(null);
  const seenInvites = useRef(new Set<string>());
  const friendsRef = useRef<FriendsState | null>(null);
  friendsRef.current = friends;
  const [friendBubbles, setFriendBubbles] = useState<
    Record<string, { text: string; until: number; key: string }>
  >({});
  const friendChatSeen = useRef(new Set<string>());

  /* 🧑‍🤝‍🧑 v3.16.0 — 다른 사람을 눌렀을 때 (파티·귓속말·친구) */
  const [memberTarget, setMemberTarget] = useState<{ id: string; nickname: string } | null>(null);
  const [memberBusy, setMemberBusy] = useState<MemberMenuBusy>("");
  const [memberNote, setMemberNote] = useState("");
  const [memberError, setMemberError] = useState("");
  /* 🤝 v3.17.3 — 파티 상태(App keeper) — 화면을 옮겨도 유지 */
  const party = usePartyState();
  const partyNamesRef = useRef<string | null>(null);

  /* 💬 채팅 전송 직후 3초 미리보기 — 입력창 바로 위에 한 줄 */
  const [chatPeek, setChatPeek] = useState<{ text: string; key: string; mine: boolean; who: string } | null>(null);
  const chatPeekTimer = useRef<number | null>(null);

  /**
   * 💬 v3.16.0 — 보내거나 받은 말을 **입력창 바로 위에 3초** 띄웁니다.
   * 채팅창을 접어 둔 상태에서도 "내 말이 갔는지 / 상대가 뭐라고 했는지"가 한눈에 보입니다.
   */
  const showChatPeek = useCallback((text: string, mine: boolean, who = "") => {
    const line = text.trim();
    if (!line) return;
    setChatPeek({ text: line, key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, mine, who });
    if (chatPeekTimer.current !== null) window.clearTimeout(chatPeekTimer.current);
    chatPeekTimer.current = window.setTimeout(() => setChatPeek(null), 3000);
  }, []);

  /* 화면을 떠나면 미리보기 타이머를 정리합니다(v3.17.3). */
  useEffect(
    () => () => {
      if (chatPeekTimer.current !== null) window.clearTimeout(chatPeekTimer.current);
    },
    [],
  );

  const handlers = useRef({ onStart, onStartMode, onStartSurvival, onFail });
  handlers.current = { onStart, onStartMode, onStartSurvival, onFail };

  const toastTimer = useRef<number | null>(null);  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  /* 🏞️ v3.11.0 — 방에서 마을로 돌아오면 **아이템 + 행동 기록**만 한 장으로 보여 줍니다.
   * (방 안의 존·몬스터·타이머는 마을이 알지 않습니다 — 기록만 받습니다.) */
  useEffect(() => {
    const back = takeRoomReturn();
    if (!back) return;
    const summary = roomSummary();
    const line = roomReturnLine(summary);
    if (!line) return;
    setRoomCard({ room: back.room, line });
    const timer = window.setTimeout(() => setRoomCard(null), 9000);
    return () => window.clearTimeout(timer);
  }, []);

  /* ---------------- v3.5.4 전역 단일 활성 레이어 (사용자 확정) ----------------
   * "지금 실행하는 창이 항상 상위" — 어떤 팝오버/모달이든 새로 열면, 먼저 열려 있던
   * 다른 팝오버·모달·HUD 패널은 자동으로 닫힙니다. 두 창이 겹쳐 보이는 일을 막습니다. */
  const closeAll = useCallback(() => {
    setMenuOpen(false);
    setSheetOpen(false);
    setCraftOpen(false);
    setLeagueOpen(false);
    setMapOpen(false);
    setMapPick(null);
    setProfileOpen(false);
    setGateEditOpen(false);
    setInviteOpen(false);
    setWalletOpen(false);
    setMailOpen(false);
    setStatsOpen(false);
    setAdminOpen(false);
    setDefenseOpen(false);
    setPanel(null);
    setMiniOpen(false);
    setDockOpen(false);
    setChatOpen(false);
    setGuestPromptOpen(false);
    setFriendsOpen(false);
    setArcadeOpen(false);
    setForgeOpen(false);
    setMarketOpen(false);
  }, []);

  const openLayer = useCallback(
    (
      name:
        | "menu"
        | "mini"
        | "dock"
        | "chat"
        | "sky"
        | "sound"
        | "sheet"
        | "league"
        | "map"
        | "profile"
        | "gate"
        | "invite"
        | "wallet"
        | "mail"
        | "stats"
        | "admin"
        | "defense"
        | "craft"
        | "guest"
        | "friends"
        | "arcade"
        | "forge"
        | "market"
        | null,
    ) => {
      closeAll();
      switch (name) {
        case "menu":
          setMenuOpen(true);
          break;
        case "mini":
          setMiniOpen(true);
          break;
        case "dock":
          setDockOpen(true);
          break;
        case "chat":
          setChatOpen(true);
          break;
        case "sky":
          setPanel("sky");
          break;
        case "sound":
          setPanel("sound");
          break;
        case "sheet":
          // 🕹️ v3.9.4 — 예전엔 자기 자신을 다시 불러(openLayer("sheet")) 스택이 넘쳤습니다.
          setSheetOpen(true);
          break;
        case "league":
          setLeagueOpen(true);
          break;
        case "map":
          setMapOpen(true);
          break;
        case "profile":
          setProfileOpen(true);
          break;
        case "gate":
          setGateEditOpen(true);
          break;
        case "invite":
          setInviteOpen(true);
          break;
        case "wallet":
          setWalletOpen(true);
          break;
        case "mail":
          setMailOpen(true);
          break;
        case "stats":
          setStatsOpen(true);
          break;
        case "admin":
          setAdminOpen(true);
          break;
        case "defense":
          setDefenseOpen(true);
          break;
        case "craft":
          openCraftRef.current("process");
          break;
        case "guest":
          setGuestPromptOpen(true);
          break;
        case "friends":
          setFriendsOpen(true);
          break;
        case "arcade":
          setArcadeOpen(true);
          break;
        case "forge":
          setForgeOpen(true);
          break;
        case "market":
          setMarketOpen(true);
          break;
        default:
          break;
      }
    },
    [closeAll],
  );

  /**
   * 🛡️ 시계 → 화면 타이머.
   * 2026-12-13: 서버가 닿지 않아도(live=false) **현지 시계로 10분 웨이브를 셉니다**.
   * (예전에는 live=false 면 scheduleRef 를 비워 타이머가 `10:00` 에 멈춰 있었습니다.)
   */
  const scheduleFromClock = useCallback((clock: ReturnType<typeof localWaveClock>) => {
    const timeline = timelineFromClock(clock);
    scheduleRef.current = timeline.active
      ? { waveNumber: timeline.waveNumber, startAt: Date.now() - clock.into_sec * 1000, endsAt: timeline.activeUntil }
      : {
          waveNumber: timeline.waveNumber + 1,
          startAt: timeline.nextWaveAt,
          endsAt: timeline.nextWaveAt + clock.duration * 1000,
        };
  }, []);

  const refreshDefense = useCallback(async () => {
    const identity = myIdentity();
    const next = await loadDefenseState(identity);
    setDefense(next);
    scheduleFromClock(next.live ? next.clock : localWaveClock());
    /*
     * 서버가 닿지 않으면 `next.equipment` 가 **빈 장비**입니다 — 그걸로 덮어쓰면
     * 기억해 둔 무기·갑옷(그리고 v3.5.2 부터는 내 최대 HP)이 사라집니다.
     * 그래서 서버에서 실제로 받았을 때만 기억합니다.
     */
    if (next.live) rememberEquipment(next.equipment);
    worldRef.current?.defense.setLevels(next.levels);
    worldRef.current?.setEquipment(next.live ? next.equipment : recallEquipment());
    worldRef.current?.setTransform(next.transform.form ?? null);
  }, [scheduleFromClock]);

  /* ---------------- 🦸 히어로 5종 — 불러오기·각성·컷인·긴급 속보 ---------------- */
  const applyHeroes = useCallback((next: HeroesState) => {
    setHeroes(next);
    worldRef.current?.heroes.setUnlocked(
      next.heroes.filter((entry) => entry.unlocked).map((entry) => entry.id),
    );
  }, []);

  const refreshHeroes = useCallback(async () => {
    const identity = myIdentity();
    applyHeroes(await loadHeroes(identity));
  }, [applyHeroes]);

  /** 🚨 상단 긴급 속보 — 웨이브·돌파·각성 때 뉴스 속보처럼 올라옵니다 */
  const showNews = useCallback((kind: "wave" | "danger" | "hero" | "peace", text: string) => {
    setNews({ stamp: Date.now(), kind, text });
    if (newsTimer.current !== null) window.clearTimeout(newsTimer.current);
    newsTimer.current = window.setTimeout(() => setNews(null), 5200);
  }, []);

  /** 🦸 각성 컷인 — 1.4초, 누르면 바로 닫힙니다 */
  const showCutIn = useCallback((hero: Hero) => {
    setHeroCutIn({ hero, stamp: Date.now() });
    if (cutInTimer.current !== null) window.clearTimeout(cutInTimer.current);
    cutInTimer.current = window.setTimeout(() => setHeroCutIn(null), 1500);
  }, []);

  const dismissCutIn = useCallback(() => {
    if (cutInTimer.current !== null) window.clearTimeout(cutInTimer.current);
    setHeroCutIn(null);
  }, []);

  const summonHeroNow = useCallback(
    async (hero: Hero, auto = false) => {
      const identity = myIdentity();
      if (!identity) {
        if (!auto) showToast("먼저 내 아바타를 만들어 주세요");
        return;
      }
      const waveNumber = scheduleRef.current?.waveNumber ?? heroesRef.current.wave_number ?? 0;
      try {
        const result = await summonHero(identity, hero.id, waveNumber);
        heroStatsRef.current.summons += 1;
        if (auto) heroStatsRef.current.autoSummons += 1;
        const world = worldRef.current;
        world?.heroes.setUnlocked(
          heroesRef.current.heroes.filter((entry) => entry.unlocked).map((entry) => entry.id),
        );
        world?.heroes.summon(hero.id);
        showCutIn(hero);
        showNews(
          "hero",
          `${auto ? "위기 자동 각성! " : ""}${hero.name} — ${hero.skill.emoji} ${hero.skill.name}`,
        );
        showToast(result.message);
        void refreshHeroes();
      } catch (error) {
        if (auto) return; // 자동 각성은 조용히 넘어갑니다
        showToast(error instanceof Error ? error.message : "각성하지 못했어요");
      }
    },
    [refreshHeroes, showCutIn, showNews, showToast],
  );
  summonRef.current = (hero, auto) => {
    void summonHeroNow(hero, auto);
  };

  const unlockHeroNow = useCallback(
    async (hero: Hero) => {
      const identity = myIdentity();
      if (!identity) {
        showToast("먼저 내 아바타를 만들어 주세요");
        return;
      }
      const result = await unlockHero(identity, hero.id);
      showToast(result.message);
      await refreshHeroes();
      showNews("hero", `${hero.emoji} ${hero.name} 영입 완료!`);
    },
    [refreshHeroes, showNews, showToast],
  );

  /** 웨이브 결과를 서버에 보내 보상을 받습니다 — 같은 웨이브는 한 번만. */
  postWaveRef.current = (waveNumber: number, kills: number) => {
    const identity = myIdentity();
    if (!identity || postedWaves.current.has(waveNumber)) return;
    postedWaves.current.add(waveNumber);
    completeWave(identity, waveNumber, kills)
      .then((result) => {
        if (result.dark_awarded > 0) {
          const drops = result.drops.map((entry) => `${entry.emoji} ${entry.name}`).join(" · ");
          showToast(`🛡️ ${result.message}${drops ? ` (+${drops})` : ""}`);
        } else {
          showToast(`🛡️ ${result.message}`);
        }
        void refreshDefense();
      })
      .catch((error: unknown) => {
        postedWaves.current.delete(waveNumber);
        showToast(error instanceof Error ? error.message : "웨이브 보상을 받지 못했어요");
      });
  };

  /**
   * 🏰 v3.15.0 — 습격이 끝났을 때(60초 종료 또는 5마리 전부 처치).
   * - 타워가 막은 마릿수만큼 **🛡️ 방어 훈장**이 쌓입니다(기기 저장).
   * - 서버 보상(별)은 지금까지처럼 `wave-complete` 로 신청합니다 — 처치 수는 타워가 막은 수.
   */
  towerSettleRef.current = (viewportKills) => {
    const kills = Math.max(viewportKills, raidKillsRef.current);
    const raid = raidClock();
    const number = activeRaidRef.current ?? raid.number;
    if (settledRaidRef.current === number) {
      setRaidHud({ active: false, alive: 0, total: RAID_MONSTER_COUNT, kills, left: 0 });
      return;
    }
    settledRaidRef.current = number;
    const progress = settleTowerRaid(towerProgressRef.current, number, kills);
    setTowerProgress(progress);
    towerProgressRef.current = progress;
    setRaidHud({ active: false, alive: 0, total: RAID_MONSTER_COUNT, kills, left: 0 });
    postWaveRef.current(number, kills);
    const spec = towerSpec(progress.level);
    showToast(
      kills > 0
        ? `🏰 방어 타워가 ${kills}마리를 막았어요 — 🛡️ 방어 훈장 +${kills} (지금 ${progress.medals}개)`
        : `🏰 이번 습격은 타워가 한 마리도 막지 못했어요 — ${spec.name}를 강화해 보세요`,
    );
    if (kills >= RAID_MONSTER_COUNT) showNews("peace", "🏰 방어 타워가 5마리를 모두 막았어요!");
    else if (kills > 0) showNews("danger", `🏰 방어 타워가 ${kills}마리를 막았어요`);
  };

  /** 소굴 전투를 정리하고 보호막·보상을 확정합니다(서버가 보상을 정합니다). */
  const finishLairBattle = useCallback(async () => {
    const battle = lairBattleRef.current;
    if (!battle) return;
    lairBattleRef.current = null;
    setLairHud(null);
    setWaveRunning(false);
    worldRef.current?.defense.stopWave();
    const identity = myIdentity();
    if (!identity) return;
    try {
      const result = await clearLair(identity, battle.mode);
      showToast(result.message);
      void refreshDefense();
    } catch (error) {
      showToast(error instanceof Error ? error.message : "소굴 결과를 저장하지 못했어요");
    }
  }, [refreshDefense, showToast]);

  /** 🕳️ 소굴 토벌 — 우두머리가 3D로 나타나고, **내가 직접 내려벤다**(v3.17.0). */
  const startLairBattle = useCallback(
    (mode: "party" | "solo") => {
      const world = worldRef.current;
      if (!world || !myIdentity()) {
        showToast("먼저 내 아바타를 만들어 주세요");
        return;
      }
      if (lairBattleRef.current) return;
      setDefenseOpen(false);
      setHintVisible(false);
      lairBattleRef.current = { mode };
      /* ⚔️ v3.17.0 — 사냥터·던전 장비(9부위·세트·유물·보유 효과)가 토벌에도 그대로 실립니다. */
      const loadout = loadoutBonus(readInventory(), readRelics());
      const attack = Math.max(1, Math.round(combatProfile(null).attack + loadout.attack));
      const crit = critChanceOf(loadout);
      lairPowerRef.current = { attack, crit };
      const pose = world.playerPose();
      if (Math.hypot(pose.x, pose.z + 7) > 9) world.teleport(0, -7);
      if (waveZoomRef.current === null) {
        const now = world.zoomLevel();
        waveZoomRef.current = now;
        world.zoomBy(Math.max(0.4, Math.min(1, 0.62 / Math.max(0.01, now))));
      }
      world.defense.startWave(
        [
          {
            id: "lair-boss",
            name: "소굴 우두머리",
            emoji: "👹",
            look: "guardian",
            /* 내 한 방의 약 12배 — 내려베기 12번이면 쓰러집니다. */
            hp: lairBossServerHp(attack),
            speed: 2.6,
            dark: 0,
            boss: true,
          },
        ],
        -1,
        2,
        /* 🆕 v3.17.0 — 소굴 우두머리는 **플레이어 앞 9m** 에 나타납니다(바로 내려벨 수 있게). */
        { x: 0, z: -16 },
      );
      setWaveRunning(true);
      setLairBlast(0);
      lairEndsAtRef.current = performance.now() + LAIR_LIMIT_MS;
      setLairHud({ name: "소굴 우두머리", hp: 1, maxHp: 1, left: Math.round(LAIR_LIMIT_MS / 1000), attack });
      showToast(`🕳️ 소굴 우두머리 등장! 내려베기로 직접 잡아요 (내 한 방 ${attack})`);
      showNews("danger", "소굴 우두머리 등장! 내려베기로 직접 잡아요");
      /* 잡지 못해도 안전장치로 정리합니다(멈춤 방지). */
      window.setTimeout(() => {
        if (lairBattleRef.current) void finishLairBattle();
      }, LAIR_LIMIT_MS);
    },
    [finishLairBattle, showToast],
  );

  /** ⚔️ v3.17.0 — 소굴 토벌: 내려베기 한 번(타격은 3D 가 알려 주는 순간에 들어갑니다). */
  const lairStrikeNow = useCallback(() => {
    const world = worldRef.current;
    if (!world || !lairBattleRef.current) return;
    world.lairStrike();
  }, []);

  /** 🎯 v3.17.0 — 내려베기가 **닿는 순간**: 가장 가까운 우두머리를 벱니다(방향 무관·7m). */
  const lairHitRef = useRef<(info: { x: number; z: number; heading: number }) => void>(() => undefined);
  lairHitRef.current = (info) => {
    const world = worldRef.current;
    const battle = lairBattleRef.current;
    if (!world || !battle) return;
    const { attack, crit } = lairPowerRef.current;
    const isCrit = Math.random() < crit;
    const damage = Math.max(1, Math.round(attack * (0.9 + Math.random() * 0.2) * (isCrit ? COMBAT.critMul : 1)));
    const hit = world.defense.strikeNearest(info.x, info.z, LAIR_REACH, damage, isCrit);
    if (!hit) {
      /* 사거리 밖이면 헛바람 — "칼이 닿지 않았어요"를 너무 자주 띄우지 않게 한 번만 */
      if (performance.now() - lairMissAtRef.current > 2500) {
        lairMissAtRef.current = performance.now();
        showToast(`⚔️ 칼이 닿지 않았어요 — 우두머리에게 조금 더 가까이!`);
      }
      return;
    }
  };
  const lairMissAtRef = useRef(0);
  /** 검사·E2E 훅이 최신 HUD 를 읽도록(월드 생성 effect 는 한 번만 돌아 stale 이 됩니다) */
  const lairHudRef = useRef<{ name: string; hp: number; maxHp: number; left: number; attack: number } | null>(null);
  lairHudRef.current = lairHud;

  /** 💥 총공격 — 히어로·방어타워가 우두머리에게 한꺼번에 쏩니다(6초 대기). */
  const lairAllOut = useCallback(() => {
    const world = worldRef.current;
    if (!world || !lairBattleRef.current || lairBlast > 0) return;
    const spots = world.defense.spots();
    if (!spots.length) return;
    const boss = spots.find((spot) => spot.boss) ?? spots[0]!;
    const damage = Math.max(30, Math.round(lairPowerRef.current.attack * 4.5));
    const killed = world.defense.strikeArea(boss.x, boss.z, 9, damage, "player");
    setLairBlast(LAIR_BLAST_COOLDOWN);
    showNews("hero", `💥 총공격! 히어로·방어타워가 우두머리를 함께 때렸어요${killed ? " — 처치!" : ""}`);
  }, [lairBlast]);

  /* ⚔️ v3.17.0 — 소굴 토벌 HUD: 우두머리 HP·남은 시간을 0.25초마다 갱신(4fps). */
  useEffect(() => {
    if (!waveRunning) return;
    const timer = window.setInterval(() => {
      if (!lairBattleRef.current) return;
      const world = worldRef.current;
      if (!world) return;
      const spots = world.defense.spots();
      const boss = spots.find((spot) => spot.boss) ?? spots[0];
      const left = Math.max(0, Math.round((lairEndsAtRef.current - performance.now()) / 1000));
      if (boss) {
        setLairHud({
          name: boss.name,
          hp: boss.hp,
          maxHp: boss.maxHp,
          left,
          attack: lairPowerRef.current.attack,
        });
      }
      setLairBlast((value) => (value > 0 ? Math.max(0, Math.round((value - 0.25) * 100) / 100) : 0));
    }, 250);
    return () => window.clearInterval(timer);
  }, [waveRunning]);

  /* ⚔️ v3.17.0 — 누르고 있으면 계속 내려베기(0.26초 간격, 3D 가 0.4초 동작으로 이어서 칩니다). */
  const lairHoldRef = useRef<number | null>(null);
  const startLairHold = useCallback(() => {
    lairStrikeNow();
    if (lairHoldRef.current !== null) return;
    lairHoldRef.current = window.setInterval(() => lairStrikeNow(), 260);
  }, [lairStrikeNow]);
  const stopLairHold = useCallback(() => {
    if (lairHoldRef.current === null) return;
    window.clearInterval(lairHoldRef.current);
    lairHoldRef.current = null;
  }, []);
  useEffect(() => () => stopLairHold(), [stopLairHold]);

  const sayTimer = useRef<number | null>(null);
  const showSay = useCallback((text: string) => {
    const line = makeChatLine(text, recallAvatarName().trim() || "나");
    if (!line.text) return;
    setSay(line);
    if (sayTimer.current !== null) window.clearTimeout(sayTimer.current);
    sayTimer.current = window.setTimeout(() => setSay(null), CHAT_BUBBLE_MS);
  }, []);

  /* ---------------- 🔊 길 위의 소리 · 🕕 시간·날씨 ---------------- */
  const mixRef = useRef<WorldMix | null>(null);
  const skyRef = useRef<{ look: SkyLook; weather: WeatherNow; minutes: number } | null>(null);

  /** 시계·날씨 배지가 알려 준 하늘과 날씨를 3D 장면에 그대로 입힙니다 */
  const handleSky = useCallback((look: SkyLook, weather: WeatherNow, minutes: number) => {
    skyRef.current = { look, weather, minutes };
    worldRef.current?.setLook(look, minutes);
    worldRef.current?.setWeather(weather.rain, weather.wind);
  }, []);

  /* 배경음악·발자국·차·비·바람 — 모바일은 손가락이 처음 닿은 순간에만 소리를 열어 줍니다 */
  useEffect(() => {
    const mix = createWorldMix({ volume: readStoredVolume(), muted: readStoredMuted() });
    mixRef.current = mix;
    const unlock = () => mix.unlock();
    window.addEventListener("pointerdown", unlock, { once: true, passive: true });
    window.addEventListener("keydown", unlock, { once: true });
    const timer = window.setInterval(() => {
      const world = worldRef.current;
      if (!world) return;
      const pose = world.playerPose();
      const weather = skyRef.current?.weather;
      mix.update({
        walking: pose.walking,
        surface: surfaceAt(pose.x, pose.z),
        speed: world.speedNow(),
        traffic: world.trafficNear(),
        rain: weather?.rain ?? 0,
        wind: weather?.wind ?? 0,
      });
      /* 🏃 달리기 상태를 같은 박자로 읽어 상단 속도 표시에 반영(0.22초) */
      const run = world.runState().run;
      setRunNow((previous) => (Math.abs(previous - run) > 0.02 ? run : previous));
    }, 220);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      mix.dispose();
      mixRef.current = null;
    };
  }, []);

  /* 음량·음소거는 기기에 남기고, 동물·종소리 효과음에도 같은 음량을 걸어 둡니다 */
  useEffect(() => {
    mixRef.current?.setVolume(worldVolume);
    saveStoredVolume(worldVolume);
    setTownVolumeScale(worldVolume / 100);
  }, [worldVolume]);

  useEffect(() => {
    mixRef.current?.setMuted(worldMuted);
    saveStoredMuted(worldMuted);
    setTownMuted(worldMuted);
  }, [worldMuted]);

  /* ---------------- 💌 초대 방 연결 ---------------- */
  const applyRoomFriends = useCallback((state: WorldRoomState, youId: string) => {
    const world = worldRef.current;
    // 🌐 같은 채널이라도 다른 맵(상점·사냥터)에 있으면 광장에 세우지 않습니다.
    const others = otherMembers(state, youId).filter(
      (member) => (member.place ?? "world") === "world",
    );
    const friends: FriendPose[] = others.map((member) => ({
      id: member.id,
      nickname: member.nickname,
      avatar: member.avatar,
      x: member.x,
      z: member.z,
      yaw: member.yaw,
      walking: member.walking,
      emote: member.emote
        ? { id: member.emote.id, ageMs: Math.max(0, state.server_ms - member.emote.at) }
        : null,
    }));
    world?.setFriends(friends);
    world?.setCrowd(true);

    const now = Date.now();
    setFriendBubbles((previous) => {
      const next: Record<string, { text: string; until: number; key: string }> = {};
      for (const [id, bubble] of Object.entries(previous)) {
        if (bubble.until > now) next[id] = bubble;
      }
      for (const member of others) {
        if (!member.chat || !isChatVisible(member, state.server_ms)) continue;
        const key = `${member.id}:${member.chat.at}`;
        const until = now + chatRemainingMs(member, state.server_ms);
        const before = next[member.id];
        next[member.id] =
          before && before.key === key
            ? { ...before, until: Math.max(before.until, until) }
            : { text: member.chat.text, until, key };
      }
      return next;
    });
  }, []);

  /* 🌐 공용 채널 — 아바타가 서면 **초대 코드 없이도** 1채널(빈자리)로 들어갑니다.
   * 기억해 둔 번호(내 집에서 돌아왔거나 새로고침)가 있으면 그 번호를 먼저 시도하고,
   * 다 찼으면 서버가 가까운 빈 채널로 보내 줍니다(안내 문구로 알려 줌). */
  const enterChannelNow = useCallback(
    async (prefer = 0) => {
      if (!channelName) return;
      try {
        const next = await enterChannel({
          nickname: channelName,
          avatar: channelAvatar as unknown as Record<string, string>,
          clientId: worldClientId(),
          channel: prefer || readChannelPick(),
          place: "world",
        });
        setChannelSeat(
          saveChannelSeat({
            channel: next.channel,
            code: next.code,
            memberId: next.member_id,
            token: next.token,
          }),
        );
        setRoomCode(next.code);
        showToast(channelNotice(next));
      } catch (caught) {
        showToast(caught instanceof Error ? caught.message : "채널에 들어가지 못했어요");
      }
    },
    [channelAvatar, channelName, showToast],
  );

  useEffect(() => {
    // 🐞 v3.14.1 — 아바타가 없는 손님도 마을에 들어오면 **바로 1채널**로 배정됩니다.
    if (inviteCode || !ready || roomCode) return;
    void enterChannelNow();
  }, [enterChannelNow, inviteCode, ready, roomCode]);

  /* 🌐 채널 옮기기 — 상단 `1채널 (3/10명)` 을 눌러 고른 번호로 */
  const changeChannel = useCallback(
    async (number: number) => {
      const current = channelRef.current;
      channelMovingRef.current = true;
      try {
        if (!current) {
          await enterChannelNow(number);
          return;
        }
        /* 🐞 v3.17.3 — 옛 채널로 보내던 동기화가 끝나기를 잠깐 기다린 뒤 옮깁니다.
           (안 그러면 서버에서 옛 자리가 지워진 뒤 그 요청이 403 을 받아 onLost 가
            새 자리까지 지우고 "2채널에 들어왔어요" 로 다시 들어오는 경합이 있었습니다.) */
        setChannelPaused(true);
        await new Promise((resolve) => setTimeout(resolve, 0));
        await roomRef.current?.awaitIdle();
        const next = await moveChannel(current, number);
        const fresh = saveChannelSeat({
          channel: next.channel,
          code: next.code,
          memberId: next.member_id,
          token: next.token,
        });
        setChannelSeat(fresh);
        setRoomCode(next.code);
        showToast(`🌐 ${next.channel}채널로 옮겼어요 — ${next.member_count}/${next.max_members}명`);
      } catch (caught) {
        showToast(caught instanceof Error ? caught.message : "채널을 옮기지 못했어요");
        throw caught;
      } finally {
        channelMovingRef.current = false;
        setChannelPaused(false);
      }
    },
    [enterChannelNow, showToast],
  );

  /* 🐞 v3.14.1 — 자리 객체를 렌더마다 새로 만들지 않습니다(방 입장 effect 가 매 렌더
   * 다시 돌아 `/state` 를 초당 7번 보내고 429 로 끊기던 원인). */
  const roomSeat = useMemo(
    () =>
      !inviteCode && channelSeat && channelSeat.code === roomCode
        ? { memberId: channelSeat.memberId, token: channelSeat.token }
        : null,
    [channelSeat, inviteCode, roomCode],
  );
  const room = useTaerinWorldRoom({
    code: roomCode,
    ready: ready && Boolean(channelName),
    nickname: channelName,
    avatar: channelAvatar,
    seat: roomSeat,
    keepOnUnmount: !inviteCode,
    place: "world",
    paused: channelPaused,
    onLost: () => {
      if (inviteCode || channelMovingRef.current) return;
      clearChannelSeat();
      setChannelSeat(null);
      setRoomCode(null);
    },
    getPose: () => {
      const world = worldRef.current;
      if (!world) return null;
      const pose = world.playerPose();
      return { x: pose.x, z: pose.z, yaw: pose.heading, walking: pose.walking };
    },
    onSnapshot: applyRoomFriends,
    onNotice: showToast,
  });
  roomRef.current = room;

  useEffect(() => {
    if (room.status === "joined") clearPendingRoom();
  }, [room.status]);

  /* ---------------- 🌍 서버 공용 웨이브 (v3.6.0) ----------------
   * 웨이브·몬스터 자리·HP 를 **서버에서만** 받습니다. 방에 있든 혼자 걷든 같은 마을이면
   * 같은 몬스터·같은 HP 를 봅니다(한쪽에만 보이던 문제 해결). */
  useEffect(() => {
    if (!ready) return;
    /* 💓 v3.9.0 — 창이 가려지면 쉬고, 429 면 스스로 간격을 늘립니다(공용 폴링 루프). */
    const loop = startPollLoop({
      baseMs: VILLAGE_SYNC_MS,
      tick: async () => {
        const wave = await fetchVillage();
        villageWaveRef.current = wave;
        // 🌍 서버가 준 몬스터·HP 를 그때그때 3D 에 반영(프레임마다가 아니라 수신할 때만).
        worldRef.current?.hunt.set({
          active: wave.active,
          monsters: wave.monsters,
          turrets: wave.turrets,
        });
      },
      onRateLimit: (detail) => showToast(`⏳ ${detail}`),
    });
    pollLoops.current.push(loop);
    return () => {
      loop.stop();
      pollLoops.current = pollLoops.current.filter((entry) => entry !== loop);
    };
  }, [ready, showToast]);

  /* 🪧 내 현판 — 서버(닉네임 기준)에 저장된 글자를 먼저 받아 겁니다(v3.6.0). */
  useEffect(() => {
    if (!hasAvatar || !friendIdentity) return;
    let stopped = false;
    void fetchGateSign(friendIdentity).then((remote) => {
      if (stopped || !remote || !remote.custom) return;
      setGateSign({ title: remote.title, subtitle: remote.subtitle });
      worldRef.current?.setGateTitle(remote.title, remote.subtitle);
    });
    return () => {
      stopped = true;
    };
  }, [friendIdentity, hasAvatar]);

  /** 💬 파티 채팅 자리 — 방에 들어가 있을 때만 */
  const chatSeat = useCallback((): { room: string; memberId: string; token: string } | null => {
    if (room.status !== "joined" || !roomCode) return null;
    const seat = readWorldSeat(roomCode);
    if (!seat) return null;
    return { room: roomCode, memberId: seat.memberId, token: seat.token };
  }, [room.status, roomCode]);

  /* ---------------- 💬 채팅 3채널 받기 (v3.6.0) ----------------
   * 위치 동기화와 분리된 주소에서 2초마다 `since` 이후의 말만 받습니다.
   * 같은 ms 의 말도 id 로 걸러 잃지 않습니다.
   * 💓 v3.9.0 — 접속 목록(online)은 6초에 한 번만(응답이 가법고, 2초마다 볼 필요가 없습니다). */
  useEffect(() => {
    if (!hasAvatar || !friendIdentity) return;
    let lastOnlineAt = 0;
    const loop = startPollLoop({
      baseMs: CHAT_POLL_MS,
      tick: async () => {
        const now = Date.now();
        const withOnline = now - lastOnlineAt >= 6000;
        if (withOnline) lastOnlineAt = now;
        const poll = await pollWorldChat(
          { since: chatCursorRef.current, seat: chatSeat(), withOnline },
          friendIdentity,
        );
        if (withOnline) setChatOnline(poll.online ?? []);
        if (poll.messages.length) {
          /* 🐞 v3.17.3 — 서버는 since 와 **같은 ms 의 말도 다시**(`>=`) 내려 주므로, 이미 본 id 를 빼고
             **새로 온 말에만** 미리보기 바·귓속말 알림·우정 파워가 반응합니다.
             (예전에는 마지막 말이 2초마다 또 와서 "대장 어" 미리보기 바가 깜빡이며 안 사라졌습니다 — 제보 `7311`.) */
          const fresh = freshChatMessages(chatSeenRef.current, poll.messages);
          for (const row of poll.messages) chatSeenRef.current.add(row.id);
          setChatMessages((current) => mergeMessages(current, poll.messages));
          chatCursorRef.current = nextCursor(poll.messages, chatCursorRef.current);
          if (fresh.length) {
            // 🔒 나에게 온 귓속말은 채팅을 닫아 두어도 분홍 알림으로 살짝 띄웁니다.
            const incomingWhisper = [...fresh]
              .reverse()
              .find((row) => row.channel === "whisper" && !row.mine && row.from !== name);
            if (incomingWhisper) {
              setWhisperAlert({
                from: incomingWhisper.from,
                text: incomingWhisper.text,
                key: incomingWhisper.id,
              });
            }
            /* 💬 v3.16.0 — 받은 말도 입력창 위에 3초 보여 줍니다(마지막 한 줄만). */
            const incomingLine = [...fresh]
              .reverse()
              .find((row) => !row.mine && row.from !== name && row.channel !== "whisper");
            if (incomingLine) showChatPeek(incomingLine.text, false, incomingLine.from);
            // 💞 친구가 보낸 말이면 우정 파워가 오릅니다(친구마다 30초에 한 번만 부릅니다).
            const stamp = Date.now();
            const friends = friendsRef.current?.friends ?? [];
            for (const row of fresh) {
              if (row.mine || row.from === name) continue;
              const friend = friends.find((entry) => entry.nickname === row.from && entry.online);
              if (!friend) continue;
              const last = chatFriendshipAt.current.get(friend.nickname) ?? 0;
              if (stamp - last < 30000) continue;
              chatFriendshipAt.current.set(friend.nickname, stamp);
              void addFriendship(friend.nickname, "chat").catch(() => undefined);
            }
          }
        }
      },
      onRateLimit: (detail) => showToast(`⏳ ${detail}`),
    });
    pollLoops.current.push(loop);
    return () => {
      loop.stop();
      pollLoops.current = pollLoops.current.filter((entry) => entry !== loop);
    };
  }, [chatSeat, friendIdentity, hasAvatar, name, showChatPeek, showToast]);

  /** 아바타가 없을 때는 먼저 만들도록 안내합니다. */
  const needAvatar = useCallback(() => {
    playTownSound("sparkle");
    openLayer("guest");
  }, [openLayer]);

  /* ---------------- 👋 친구 · 접속 · 인앱 초대 (v3.5.4) ---------------- */
  const applyFriends = useCallback(
    (next: FriendsState, source: "poll" | "manual") => {
      const before = friendsRef.current;
      friendsRef.current = next;
      setFriends(next);
      if (source === "manual") return;
      // 🟢 친구가 새로 들어오면 알려 줍니다.
      for (const who of newlyOnlineFriends(before, next)) {
        showToast(`🟢 ${who} 님이 마을에 들어왔어요`);
      }
      // 💌 새 초대 — 잠금이 아니면 최상위 팝업(수락해야 입장).
      const fresh = freshInvites(seenInvites.current, next);
      for (const item of next.invites) seenInvites.current.add(item.id);
      if (fresh.length && !readInviteLock()) {
        const first = fresh[fresh.length - 1];
        if (first) {
          setIncoming(first);
          playTownSound("sparkle");
          showToast(`💌 ${first.from} 님이 초대했어요`);
        }
      }
    },
    [playTownSound, showToast],
  );

  /* 마을에 있는 동안 15초마다 접속을 알리고, 친구 상태·받은 초대를 함께 받습니다.
   * 💓 v3.9.0 — 화면이 가려져 있으면 보내지 않고, 돌아오면 바로 한 번 보냅니다. */
  useEffect(() => {
    if (!hasAvatar || !friendIdentity) return;
    const loop = startPollLoop({
      baseMs: 15000,
      tick: async () => {
        const next = await pingFriends(friendIdentity, "taerin", roomCode ?? "");
        applyFriends(next, "poll");
      },
    });
    pollLoops.current.push(loop);
    return () => {
      loop.stop();
      pollLoops.current = pollLoops.current.filter((entry) => entry !== loop);
    };
  }, [applyFriends, friendIdentity, hasAvatar, roomCode]);

  /* 📨 v3.17.3 — 받은 초대·접속 변화는 1.5초마다 빠르게 확인합니다.
     예전에는 15초 접속 핑 안에 묶여 있어 친구 초대 팝업이 최대 15초 뒤에 떴습니다.
     (읽기 요청이라 `sync` 버킷 — 1.5초 = 분당 40회로 한도에 여유가 큽니다.) */
  useEffect(() => {
    if (!hasAvatar || !friendIdentity) return;
    const loop = startPollLoop({
      baseMs: FRIEND_POLL_MS,
      tick: async () => {
        applyFriends(await fetchFriends(friendIdentity), "poll");
      },
    });
    pollLoops.current.push(loop);
    return () => {
      loop.stop();
      pollLoops.current = pollLoops.current.filter((entry) => entry !== loop);
    };
  }, [applyFriends, friendIdentity, hasAvatar]);

  /* 🤝 v3.17.3 — 파티원이 새로 들어오면 알려 줍니다(파티가 화면을 옮겨도 이어지는지 바로 보이게). */
  useEffect(() => {
    if (!party) {
      partyNamesRef.current = null;
      return;
    }
    const others = party.members.filter((member) => !member.is_me).map((member) => member.nickname);
    const previous = partyNamesRef.current;
    partyNamesRef.current = others.join(",");
    if (previous === null) return;
    const had = new Set(previous ? previous.split(",") : []);
    const added = others.filter((nickname) => !had.has(nickname));
    if (added.length) {
      showToast(`🤝 ${added[0]} 님이 파티에 들어왔어요 (${party.member_count}/${party.max_members}명)`);
      playTownSound("sparkle");
    }
  }, [party, playTownSound, showToast]);

  const refreshFriends = useCallback(async () => {
    if (!friendIdentity) return;
    try {
      applyFriends(await fetchFriends(friendIdentity), "manual");
    } catch (error) {
      setFriendError(error instanceof Error ? error.message : "친구 목록을 받지 못했어요");
    }
  }, [applyFriends, friendIdentity]);

  /* 💗 v3.7.0 — 하트·친구 별. 마을에 들어오면 서버가 우정 100% 자동 하트까지 넣어 줍니다. */
  const refreshHearts = useCallback(
    async (announce = false) => {
      const identity = walletState.identity;
      if (!identity || !hasAvatar) return;
      try {
        const wallet = await fetchHearts(identity);
        setHeartWallet(wallet);
        if (announce && (wallet.auto_full ?? 0) > 0) {
          showToast(`💞 우정 파워 100% — 💗 하트 ${wallet.auto_full}개를 받았어요!`);
        }
      } catch {
        /* 하트 서버가 잠시 쉬어도 마을은 그대로 */
      }
    },
    [hasAvatar, showToast, walletState.identity?.nickname],
  );

  useEffect(() => {
    const identity = walletState.identity;
    if (!identity || !hasAvatar) return;
    if (heartLoadedFor.current === identity.nickname) return;
    heartLoadedFor.current = identity.nickname;
    void refreshHearts(true);
    /* 💗 v3.9.0 — 화면이 가려진 동안에는 하트도 받지 않습니다(1분). */
    const loop = startPollLoop({ baseMs: 60_000, tick: () => refreshHearts(false) });
    return () => loop.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasAvatar, walletState.identity?.nickname, refreshHearts]);

  const giftHeartNow = useCallback(
    async (target: string) => {
      const identity = walletState.identity;
      if (!identity) {
        needAvatar();
        return;
      }
      if (heartBusy) return;
      setHeartBusy(true);
      try {
        const result = await sendHeart(identity, target);
        if (result.wallet) setHeartWallet(result.wallet);
        else void refreshHearts(false);
        showToast(result.message || `💗 ${target} 님에게 하트를 보냈어요!`);
        playTownSound("sparkle");
      } catch (error) {
        showToast(`⚠️ ${error instanceof HeartsError ? error.message : "하트를 보내지 못했어요"}`);
      } finally {
        setHeartBusy(false);
      }
    },
    [heartBusy, needAvatar, refreshHearts, showToast, walletState.identity?.nickname],
  );

  const mergeHeartNow = useCallback(async () => {
    const identity = walletState.identity;
    if (!identity || heartBusy) return;
    setHeartBusy(true);
    try {
      const result = await mergeHearts(identity);
      if (result.wallet) setHeartWallet(result.wallet);
      showToast(result.message || "⭐ 친구 별을 만들었어요!");
      playTownSound("sparkle");
    } catch (error) {
      showToast(`⚠️ ${error instanceof HeartsError ? error.message : "합치지 못했어요"}`);
    } finally {
      setHeartBusy(false);
    }
  }, [heartBusy, showToast, walletState.identity?.nickname]);

  /**
   * 🌐 v3.17.3 — **[친구 채널로 가기]** — `방 초대`로 헷갈리던 버튼을 정리했습니다.
   * 친구가 지금 있는 공용 채널(예: 2채널)로 내 자리를 옮겨 바로 만나게 합니다.
   */
  const goFriendChannel = useCallback(
    async (target: string) => {
      const entry =
        (friendsRef.current?.friends ?? []).find((row) => row.nickname === target) ??
        (friendsRef.current?.online ?? []).find((row) => row.nickname === target);
      if (!entry) return;
      const where = (entry as { where?: string }).where || "접속 중";
      const channel = Number((entry as { channel?: number }).channel ?? 0);
      if (!channel) {
        showToast(`🌐 ${target} 님은 지금 채널에 없어요 (${where})`);
        return;
      }
      if (channel === (channelRef.current?.channel ?? 0)) {
        showToast(`🌐 이미 ${target} 님과 같은 ${channel}채널이에요`);
        setFriendsOpen(false);
        return;
      }
      await changeChannel(channel);
      showToast(`🌐 ${target} 님의 ${channel}채널로 갔어요`);
      setFriendsOpen(false);
    },
    [changeChannel, showToast],
  );

  /** 🤝 v3.17.3 — 친구 창의 [파티 맺기] — 서버 파티 초대(상대 화면에 바로 뜸) 또는 상대 파티 참가 */
  const partyWithNow = useCallback(
    async (target: string) => {
      if (!friendIdentity) {
        needAvatar();
        return;
      }
      setFriendBusy(`party:${target}`);
      setFriendError("");
      try {
        const outcome = await partyWithMember(friendIdentity, target, party);
        if (outcome.state) setPartyState(outcome.state);
        showToast(outcome.message);
        playTownSound("sparkle");
      } catch (error) {
        const message = error instanceof Error ? error.message : "파티를 맺지 못했어요";
        setFriendError(message);
        showToast(`⚠️ ${message}`);
      } finally {
        setFriendBusy("");
      }
    },
    [friendIdentity, needAvatar, party, playTownSound, showToast],
  );

  /** 🚪 v3.17.3 — 파티 탈퇴(친구 창 배너·행 버튼) */
  const partyLeaveNow = useCallback(async () => {
    if (!party || !friendIdentity) return;
    setFriendBusy(`leave:${party.code}`);
    setFriendError("");
    try {
      const code = party.code;
      await leaveParty(code, friendIdentity);
      setPartyState(null);
      forgetPartyCode();
      showToast("🚪 파티에서 나왔어요");
    } catch (error) {
      showToast(`⚠️ ${error instanceof Error ? error.message : "파티에서 나가지 못했어요"}`);
    } finally {
      setFriendBusy("");
    }
  }, [friendIdentity, party, showToast]);

  /** 🏠 친구를 **내 집**으로 초대 — 집 초대(kind home)는 방 코드 대신 내 닉네임을 실어 보냅니다. */
  const inviteHomeNow = useCallback(
    async (target: string) => {
      if (!friendIdentity) {
        needAvatar();
        return;
      }
      setFriendBusy(`home:${target}`);
      setFriendError("");
      try {
        const result = await sendFriendInvite(friendIdentity, target, "", "home");
        showToast(result.message || `🏠 ${target} 님을 내 집으로 초대했어요`);
        await refreshFriends();
      } catch (error) {
        const message = error instanceof Error ? error.message : "집 초대를 보내지 못했어요";
        setFriendError(message);
        showToast(`⚠️ ${message}`);
      } finally {
        setFriendBusy("");
      }
    },
    [friendIdentity, needAvatar, refreshFriends, showToast],
  );

  /** 🏠 친구 집에 놀러 가기 — 서버가 그 집 공간을 열고 코드를 줍니다. */
  const visitHomeNow = useCallback(
    async (target: string) => {
      if (!friendIdentity) {
        needAvatar();
        return;
      }
      setFriendBusy(`visit:${target}`);
      setFriendError("");
      try {
        const result = await visitFriendHome(friendIdentity, target);
        if (!result.code) throw new Error("친구 집 문이 열리지 않았어요");
        playTownSound("sparkle");
        showToast(result.message || `🏠 ${target} 님의 집으로 갑니다`);
        navigatingRef.current = true;
        window.location.hash = `#/taerin-home?who=${encodeURIComponent(result.host)}&room=${encodeURIComponent(result.code)}`;
      } catch (error) {
        const message = error instanceof Error ? error.message : "친구 집에 가지 못했어요";
        setFriendError(message);
        showToast(`⚠️ ${message}`);
      } finally {
        setFriendBusy("");
      }
    },
    [friendIdentity, needAvatar, playTownSound, showToast],
  );

  /** 🤫 귓속말 — 채팅 창을 열고 그 사람을 상대로 정합니다. */
  const openWhisperTo = useCallback(
    (target: string) => {
      setChatTarget(target.trim());
      setChatChannel("whisper");
      setFriendsOpen(false);
      openLayer("chat");
    },
    [openLayer],
  );

  /* ---------------- 🧑‍🤝‍🧑 v3.16.0 — 상대를 눌렀을 때 (파티 · 귓속말 · 친구) ---------------- */
  const openMemberMenu = useCallback((id: string, nickname: string) => {
    setMemberTarget({ id, nickname });
    setMemberNote("");
    setMemberError("");
    setMemberBusy("");
    setFriendsOpen(false);
    setChatOpen(false);
    setPanel(null);
  }, []);

  const closeMemberMenu = useCallback(() => {
    setMemberTarget(null);
    setMemberBusy("");
    setMemberNote("");
    setMemberError("");
  }, []);

  /** 🤝 파티 맺기 — 이미 같은 파티면 안내, 아니면 만들기/참가 + 코드 귓속말 */
  const memberPartyNow = useCallback(async () => {
    if (!memberTarget) return;
    if (!friendIdentity) {
      needAvatar();
      return;
    }
    setMemberBusy("party");
    setMemberError("");
    setMemberNote("");
    try {
      const outcome = await partyWithMember(friendIdentity, memberTarget.nickname, party);
      if (outcome.state) setPartyState(outcome.state);
      setMemberNote(outcome.message);
      showToast(outcome.message);
      playTownSound("sparkle");
    } catch (error) {
      setMemberError(error instanceof Error ? error.message : "파티를 맺지 못했어요");
    } finally {
      setMemberBusy("");
    }
  }, [friendIdentity, party, memberTarget, needAvatar, playTownSound, showToast]);

  /** 💛 친구하기 — 이미 친구면 그대로 안내 */
  const memberFriendNow = useCallback(async () => {
    if (!memberTarget) return;
    if (!friendIdentity) {
      needAvatar();
      return;
    }
    setMemberBusy("friend");
    setMemberError("");
    setMemberNote("");
    try {
      const result = await befriendMember(friendIdentity, memberTarget.nickname, friendsRef.current);
      if (result.state) applyFriends(result.state, "manual");
      setMemberNote(result.message);
      showToast(result.message);
      playTownSound("sparkle");
    } catch (error) {
      setMemberError(error instanceof Error ? error.message : "친구로 등록하지 못했어요");
    } finally {
      setMemberBusy("");
    }
  }, [applyFriends, friendIdentity, memberTarget, needAvatar, playTownSound, showToast]);

  const registerFriendNow = useCallback(async (rawTarget?: string) => {
    const target = (rawTarget ?? friendDraft).trim();
    if (!friendIdentity) {
      needAvatar();
      return;
    }
    if (!target) {
      setFriendError("친구 닉네임을 적어 주세요");
      return;
    }
    setFriendBusy("__add__");
    setFriendError("");
    try {
      const result = await addFriendApi(friendIdentity, target);
      setFriendDraft("");
      applyFriends(result.state, "manual");
      showToast(result.message || `🤝 ${result.friend} 님과 친구가 됐어요`);
      playTownSound("sparkle");
    } catch (error) {
      setFriendError(error instanceof Error ? error.message : "친구로 등록하지 못했어요");
    } finally {
      setFriendBusy("");
    }
  }, [applyFriends, friendDraft, friendIdentity, needAvatar, playTownSound, showToast]);

  const dropFriendNow = useCallback(
    async (target: string) => {
      if (!friendIdentity) return;
      setFriendBusy(target);
      try {
        applyFriends(await removeFriendApi(friendIdentity, target), "manual");
        showToast(`친구 목록에서 ${target} 님을 지웠어요`);
      } catch (error) {
        setFriendError(error instanceof Error ? error.message : "친구를 지우지 못했어요");
      } finally {
        setFriendBusy("");
      }
    },
    [applyFriends, friendIdentity, showToast],
  );

  /* 친구 초대 창을 열면 한 번 더 최신 목록을 받습니다(15초 폴링을 기다리지 않게). */
  useEffect(() => {
    if (inviteOpen) void refreshFriends();
  }, [inviteOpen, refreshFriends]);

  /** 초대 수락 — 받은 방 코드로 바로 들어갑니다. */
  const acceptIncoming = useCallback(
    async (invite: FriendInvite) => {
      if (!friendIdentity) return;
      setFriendBusy(`invite:${invite.id}`);
      try {
        const result = await respondInvite(friendIdentity, invite.id, true);
        setIncoming(null);
        await refreshFriends();
        if (invite.kind === "home") {
          // 🏠 집 초대 — 그 친구 집 공간을 열고 집 화면으로 갑니다(v3.6.0).
          const home = await visitFriendHome(friendIdentity, invite.from);
          if (!home.code) throw new FriendsError("친구 집 문이 열리지 않았어요");
          navigatingRef.current = true;
          playTownSound("sparkle");
          showToast(home.message || `🏠 ${invite.from} 님의 집으로 갑니다`);
          window.location.hash = `#/taerin-home?who=${encodeURIComponent(home.host)}&room=${encodeURIComponent(home.code)}`;
          return;
        }
        if (result.code) {
          // 🌐 v3.9.9 — 초대 코드가 **채널**(CH3)이면 그 번호 채널로 옮깁니다("우리 3채널에서 만나자").
          if (!inviteCode && isChannelCode(result.code)) {
            const number = channelNumberFromCode(result.code);
            await changeChannel(number);
            openLayer(null);
            showToast(`🌐 ${result.from} 님이 부른 ${number}채널로 갔어요`);
            playTownSound("sparkle");
            return;
          }
          if (room.status === "joined" && roomCode !== result.code) room.leave();
          setRoomCode(result.code);
          setRoomCodeInLocation(result.code);
          openLayer(null);
          showToast(result.message || `🚪 ${result.from} 님의 방으로 들어가요`);
          playTownSound("sparkle");
        } else {
          showToast("초대에 방 코드가 없어요 — 친구에게 다시 부탁해 보세요");
        }
      } catch (error) {
        setFriendError(error instanceof Error ? error.message : "초대를 받지 못했어요");
        showToast(`⚠️ ${error instanceof Error ? error.message : "초대를 받지 못했어요"}`);
      } finally {
        setFriendBusy("");
      }
    },
    [
      changeChannel,
      friendIdentity,
      inviteCode,
      openLayer,
      playTownSound,
      refreshFriends,
      room,
      roomCode,
      showToast,
    ],
  );

  const declineIncoming = useCallback(
    async (invite: FriendInvite) => {
      if (!friendIdentity) return;
      setFriendBusy(`invite:${invite.id}`);
      try {
        await respondInvite(friendIdentity, invite.id, false);
        setIncoming(null);
        showToast("초대를 거절했어요");
        await refreshFriends();
      } catch (error) {
        setFriendError(error instanceof Error ? error.message : "초대를 거절하지 못했어요");
      } finally {
        setFriendBusy("");
      }
    },
    [friendIdentity, refreshFriends, showToast],
  );

  /** 🔕 초대 안 받기 — 켜면 지금 받은 초대도 치웁니다. */
  const toggleInviteLock = useCallback(
    async (next: boolean) => {
      setInviteLocked(next);
      saveInviteLock(next);
      if (!next) setIncoming(null);
      if (!friendIdentity) {
        showToast(next ? "🔕 이제 초대를 받지 않아요" : "🔔 다시 초대를 받을 수 있어요");
        return;
      }
      try {
        const result = await setInviteLock(friendIdentity, next);
        setInviteLocked(result.locked);
        saveInviteLock(result.locked);
        showToast(
          result.locked
            ? `🔕 이제 초대를 받지 않아요${result.cleared ? ` · 쌓인 초대 ${result.cleared}개 정리` : ""}`
            : "🔔 다시 초대를 받을 수 있어요",
        );
        if (result.locked) setIncoming(null);
        await refreshFriends();
      } catch (error) {
        showToast(`⚠️ ${error instanceof Error ? error.message : "잠금을 바꾸지 못했어요"}`);
      }
    },
    [friendIdentity, refreshFriends, showToast],
  );

  /* 아바타가 있으면 새 편지 수를 한 번 받아 📮 배지에 표시합니다. */
  useEffect(() => {
    const identity = walletState.identity;
    if (!identity || !hasAvatar) return;
    let alive = true;
    fetchMailCount(identity)
      .then((count) => {
        if (alive) setUnread(count.unread);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasAvatar, walletState.identity?.nickname]);

  useEffect(() => {
    if (room.status === "joined") return;
    if (!roomCode) {
      worldRef.current?.setFriends([]);
      worldRef.current?.setCrowd(false);
    }
  }, [room.status, roomCode]);

  /* 💌 v3.7.0 — 방에 새 친구가 들어오면 알려 주고, 방 코드를 세션에 기억해
   * 건물·테스트·사냥터를 다녀와도 같은 방으로 자동 재입장합니다(명시적 나가기 전까지). */
  const knownMembers = useRef<Set<string>>(new Set());
  /** 🚪 사용자가 직접 '방 나가기'를 누른 뒤에는 자동 재입장용 방 코드를 남기지 않습니다. */
  const roomLeftRef = useRef(false);
  useEffect(() => {
    if (room.status !== "joined" || !room.state) {
      knownMembers.current = new Set();
      return;
    }
    const members = room.state.members ?? [];
    const ids = new Set(members.map((member) => member.id));
    const added = members.filter(
      (member) => member.id !== room.state?.you_id && !knownMembers.current.has(member.id),
    );
    if (knownMembers.current.size > 0 && added.length > 0) {
      showToast(`🎉 ${added[0].nickname}님이 방에 들어왔습니다!`);
      playTownSound("sparkle");
    }
    knownMembers.current = ids;
    if (roomCode && !roomLeftRef.current) rememberPendingRoom(roomCode);
  }, [room.state, room.status, roomCode, showToast]);

  /* 친구 말풍선은 시간이 지나면 스스로 사라집니다(서버 응답 사이에도). */
  useEffect(() => {
    if (!Object.keys(friendBubbles).length) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setFriendBubbles((previous) => {
        const next: typeof previous = {};
        let changed = false;
        for (const [id, bubble] of Object.entries(previous)) {
          if (bubble.until > now) next[id] = bubble;
          else changed = true;
        }
        return changed ? next : previous;
      });
    }, 900);
    return () => window.clearInterval(timer);
  }, [friendBubbles]);

  /* 친구가 한 말은 채팅 기록에도 남겨, 채팅창을 열면 방금 이야기를 볼 수 있게 */
  useEffect(() => {
    const members = room.state?.members ?? [];
    for (const [id, bubble] of Object.entries(friendBubbles)) {
      const key = `${id}:${bubble.key}`;
      if (friendChatSeen.current.has(key)) continue;
      friendChatSeen.current.add(key);
      const author = members.find((member) => member.id === id)?.nickname ?? "친구";
      const line = makeChatLine(bubble.text, author);
      if (!line.text) continue;
    }
  }, [friendBubbles, room.state]);

  const hideHint = useCallback(() => setHintVisible(false), []);

  /* ---------------- 🛡️ 마을 방어 — 상태 받아 오기 (처음 · 30초마다 · 창을 열 때) ---------------- */
  useEffect(() => {
    let timer = 0;
    let cancelled = false;
    const tick = async () => {
      await Promise.all([refreshDefense(), refreshHeroes()]);
      if (cancelled) return;
      timer = window.setTimeout(tick, 30000);
    };
    void tick();
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [refreshDefense, refreshHeroes]);

  useEffect(() => {
    if (!defenseOpen) return;
    void Promise.all([refreshDefense(), refreshHeroes()]);
  }, [defenseOpen, refreshDefense, refreshHeroes]);

  /* ---------------- 🔨 공동 작업실 ---------------- */
  const refreshCraftState = useCallback(async () => {
    if (!craftIdentity) return;
    try {
      setCraftState(await fetchCraftState(craftIdentity));
    } catch {
      /* 서버가 잠시 쉬어도 창은 열어 둡니다 */
    }
  }, [craftIdentity]);

  const openCraft = useCallback(
    (tab: CraftTab = "process") => {
      hideHint();
      setCraftTab(tab);
      setCraftOpen(true);
      void loadCraftMasterData().then(setCraftMaster);
      void refreshCraftState();
    },
    [hideHint, refreshCraftState],
  );

  openCraftRef.current = openCraft;

  /** [📍 길 안내] — 마을 안 건물(공방·상점)은 화살표로, 채집터는 3D 필드로 데려갑니다. */
  const goGuide = useCallback((target: GuideTarget) => {
    setCraftOpen(false);
    if (target.place) {
      const place = placeById(target.place);
      if (place) {
        const step = doorStepFor(place);
        worldRef.current?.setGuide({ x: step.x, z: step.z });
        worldRef.current?.walkTo(step.x, step.z);
        setVillageGuide({ label: target.label || place.name, distance: 0 });
        return;
      }
    }
    navigatingRef.current = true;
    window.location.hash = fieldHref(target);
  }, []);

  /* ---------------- 건물·안내판 누르기 ---------------- */
  const goToPlace = useCallback(
    (place: WorldPlace) => {
      const action = place.action;
      if (action.kind === "soon") {
        playTownSound("sparkle");
        // 건물마다 안내가 다를 수 있습니다(🔨 공동 작업실 → "곧 채집 재료로 …").
        showToast(action.message || SOON_MESSAGE);
        return;
      }
      if (action.kind === "map") {
        hideHint();
        setSheetOpen(true);
        return;
      }
      if (action.kind === "craft") {
        // v3.7.0 — 바로 창을 띄우지 않고 **건물 안 3D**로 들어갑니다(NPC 데스크에서 제작·제련·방어선).
        hideHint();
        playTownSound("sparkle");
        setInterior("craft");
        return;
      }
      if (action.kind === "shop") {
        hideHint();
        playTownSound("sparkle");
        setInterior("shop");
        return;
      }
      if (action.kind === "arcade") {
        hideHint();
        playTownSound("sparkle");
        setInterior("arcade");
        return;
      }
      if (action.kind === "field") {
        navigatingRef.current = true;
        const step = doorStepFor(place);
        savePosition({ x: step.x, z: step.z });
        playTownSound("sparkle");
        window.location.hash = "#/taerin-hunt";
        return;
      }

      // 돌아왔을 때 그 건물 문 앞에 서 있도록 자리를 기억합니다.
      navigatingRef.current = true;
      const step = doorStepFor(place);
      savePosition({ x: step.x, z: step.z });
      playTownSound("sparkle");

      if (action.kind === "route") {
        // 🏫 학교도 v3.7.0 부터 **교실 3D**에 들어가 선생님께 말을 걸어 시험을 봅니다.
        if (action.route === "#/taerin-school") {
          hideHint();
          playTownSound("sparkle");
          setInterior("school");
          return;
        }
        window.location.hash = action.route;
        return;
      }
      if (action.kind === "mode") {
        if (action.mode === "lite" || action.mode === "deep") handlers.current.onStart(action.mode);
        else handlers.current.onStartMode(action.mode);
        return;
      }
      handlers.current.onStartSurvival();
    },
    [hideHint, showToast, openCraft],
  );

  /* ---------------- ⚔️ 내 HP · 타격감 · 보스 (v3.5.2) ---------------- */
  /** 무기·갑옷을 반영한 내 전투 값 */
  const combatNow = useMemo(() => {
    const base = combatProfile(defense.live ? defense.equipment : recallEquipment());
    // ⚒️ 제련소 강화: 무기 = 공격, 방어구 = 방어(+HP·피해 감소)
    const bonus = forgeSummary;
    const friendship = bestPresentBonus(friendsRef.current?.friends ?? []).bonus;
    return {
      ...base,
      attack: base.attack + bonus.attack + friendship.attack,
      guard: base.guard + bonus.guard + friendship.defense,
      maxHp: base.maxHp + bonus.guard * 20 + friendship.defense * 20,
    };
  }, [defense.live, defense.equipment, forgeSummary]);
  /* 🏰 v3.15.0 — 마을에서는 HP 바·공격력·방어력 HUD 를 그리지 않습니다(무기·방어구 삭제).
     값은 `battleHpRef` 로만 유지합니다(소굴 전투·검사 스크립트 호환). */
  const setBattleHp = useCallback((_value: number) => undefined, []);
  const battleHpRef = useRef(combatNow.maxHp);
  const [battleFaint, setBattleFaint] = useState(false);
  const battleFaintRef = useRef(false);
  const hurtAtRef = useRef(0);
  const popIdRef = useRef(0);
  const [pops, setPops] = useState<DamagePop[]>([]);
  const combatRef = useRef(combatNow);
  combatRef.current = combatNow;

  const addPop = useCallback(
    (x: number, y: number, text: string, crit: boolean, tone: "hit" | "hurt", big = false) => {
      const id = (popIdRef.current += 1);
      setPops((previous) => [...previous.slice(-6), { id, x, y, text, crit, tone, big }]);
      window.setTimeout(() => setPops((previous) => previous.filter((pop) => pop.id !== id)), 1050);
    },
    [],
  );

  /**
   * 💫 기절 — **외곽 사냥터(소굴 전투)에서만** 일어납니다.
   * v3.6.0 형님 지시: *"마을 3D 공간(웨이브 포함)에서는 플레이어가 절대 죽지 않게."*
   * 마을에서는 HP가 1 아래로 내려가지 않고, 기절·강제 이동도 없습니다.
   */
  const faintNow = useCallback(() => {
    // 마을(3D 마을·내 집·습격·소굴)에서는 **절대 쓰러지지 않습니다** — HP 바닥은 1.
    battleHpRef.current = Math.max(1, battleHpRef.current);
    setBattleHp(battleHpRef.current);
    return;
    battleFaintRef.current = true;
    setBattleFaint(true);
    const world = worldRef.current;
    world?.defense.setVulnerable(false);
    world?.setMoveIntent(0, 0);
    // 몬스터는 z 11.5 에서 멈추므로, 아치문 밖(입구)이 안전지대입니다.
    world?.teleport(0, 19.2);
    window.setTimeout(() => {
      const target = Math.round(combatRef.current.maxHp * COMBAT.reviveRatio);
      battleFaintRef.current = false;
      setBattleFaint(false);
      battleHpRef.current = target;
      setBattleHp(target);
      hurtAtRef.current = performance.now();
      worldRef.current?.defense.setVulnerable(true);
      showToast("💫 정신을 차렸어요 — 입구에서 HP가 회복됐습니다");
    }, COMBAT.faintSeconds * 1000);
  }, [showToast]);

  /**
   * 습격 이벤트 → 데미지 숫자·내 HP.
   * 3D 장면 effect 는 한 번만 만들어지므로 **ref** 로 최신 함수를 넘깁니다.
   */
  const defenseFxRef = useRef<(event: DefenseEvent, screenOf: (x: number, y: number, z: number) => { x: number; y: number; visible: boolean }) => void>(
    () => undefined,
  );
  defenseFxRef.current = (event, screenOf) => {
    if (event.kind === "damage" && event.by === "player") {
      const screen = screenOf(event.x, 1.7, event.z);
      if (screen.visible) addPop(screen.x, screen.y, damageText(event.damage, event.crit), event.crit, "hit", event.boss);
    }
    if (event.kind === "hurt") {
      if (battleFaintRef.current) return;
      const damage = reduceDamage(event.amount, combatRef.current.guard);
      // 마을(웨이브 포함)에서는 쓰러지지 않습니다 — HP 바닥은 1.
      const next = Math.max(1, battleHpRef.current - damage);
      battleHpRef.current = next;
      setBattleHp(next);
      hurtAtRef.current = performance.now();
      const screen = screenOf(event.x, 1.5, event.z);
      if (screen.visible) addPop(screen.x, screen.y, `💔 -${damage}`, false, "hurt");
      if (next <= 0) faintNow();
    }
  };

  /* 장비를 바꾸면 최대 HP가 바뀝니다 — 평화일 때는 가득, 습격 중에는 지금 HP를 넘지 않게. */
  useEffect(() => {
    const max = combatNow.maxHp;
    const next = waveRunning ? Math.min(battleHpRef.current, max) : max;
    battleHpRef.current = next;
    setBattleHp(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [combatNow.maxHp]);

  /* 마지막 피격 뒤 5초가 지나면 HP가 저절로 참니다 — 💚 v3.17.0 최대 HP 비례(11.7%/초) */
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (battleFaintRef.current) return;
      if (performance.now() - hurtAtRef.current < COMBAT.regenDelay * 1000) return;
      if (battleHpRef.current >= combatRef.current.maxHp) return;
      battleHpRef.current = Math.min(
        combatRef.current.maxHp,
        battleHpRef.current + regenPerSecond(combatRef.current.maxHp),
      );
      setBattleHp(battleHpRef.current);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  /* ---------------- 장면 만들기 ---------------- */
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    let world: TaerinWorld;
    try {
      world = createTaerinWorld({
        canvas,
        avatar: avatar.parts,
        star: iAmStar,
        mulboraLook: look,
        reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false,
        vrm: readVrmEnabled(),
        startAt: readSavedPosition(),
        speed: walkSpeedOf(readWalkStep()),
        gateTitle: gateSign.title,
        gateSubtitle: gateSign.subtitle,
        hidePlayer: !hasAvatar,
        /* 🏰 v3.15.0 — 방어 타워(1~5단계)와 타워 연출(발사·피해·처치·습격 종료) */
        towerLevel: towerProgressRef.current.level,
        onTowerEvent: (event: TowerEvent) => {
          const view = worldRef.current;
          if (event.kind === "damage") {
            const screen = view?.screenOf(event.x, 1.5, event.z);
            if (screen?.visible) addPop(screen.x, screen.y, `-${event.damage}`, false, "hit");
            return;
          }
          if (event.kind === "kill") {
            raidKillsRef.current += 1;
            const screen = view?.screenOf(event.x, 1.5, event.z);
            if (screen?.visible) addPop(screen.x, screen.y, "처치!", true, "hit", true);
            showToast(`🏰 방어 타워가 ${event.name}을(를) 막았어요 — ${event.kills}/${RAID_MONSTER_COUNT}마리`);
            return;
          }
          if (event.kind === "raid-start") {
            setRaidHud({
              active: true,
              alive: event.monsters,
              total: event.monsters,
              kills: 0,
              left: event.seconds,
            });
            return;
          }
          if (event.kind === "raid-end") {
            towerSettleRef.current(event.kills);
            return;
          }
        },
        equipment: defenseRef.current.live ? defenseRef.current.equipment : recallEquipment(),
        transform: defenseRef.current.transform.form ?? null,
        heroes: heroesRef.current.heroes.filter((entry) => entry.unlocked).map((entry) => entry.id),
        onHeroEvent: (event: HeroEvent) => {
          if (event.kind === "strike") {
            heroStatsRef.current.strikes += 1;
            heroStatsRef.current.kills += event.kills;
            showNews(
              "hero",
              `${event.name} ${event.skill} — ${event.kills > 0 ? `${event.kills}마리 처치!` : "몬스터를 밀어냈어요!"}`,
            );
          }
        },
        onDefenseEvent: (event: DefenseEvent) => {
          // ⚔️ 타격감·내 HP — 맞은 자리에 데미지 숫자, HP 0 이면 기절
          defenseFxRef.current(event, (x, y, z) => world.screenOf(x, y, z));
          if (event.kind === "kill" && event.by === "player") {
            showToast(
              event.boss
                ? `👑 ${event.name}을(를) 쓰러뜨렸어요! 보스 처치 — 보상이 더 커요!`
                : `⚔️ ${event.name}을(를) 쓰러뜨렸어요!`,
            );
            if (event.boss) showNews("danger", `👑 ${event.name} 처치! 마을이 한숨 돌렸어요`);
          }
          if (event.kind === "breach") {
            const wave = scheduleRef.current?.waveNumber ?? -1;
            if (breachNewsFor.current !== wave) {
              breachNewsFor.current = wave;
              showNews("danger", `${event.name}이(가) 방어선을 돌파했어요 — 히어로를 각성시켜요!`);
            }
          }
          if (event.kind === "wave-end" && lairBattleRef.current) {
            restoreWaveZoom();
            void finishLairBattle();
            return;
          }
          if (event.kind === "wave-end") {
            restoreWaveZoom();
            const waveNumber = scheduleRef.current?.waveNumber ?? defenseRef.current.clock.wave_number;
            waveActiveRef.current = false;
            setWaveRunning(false);
            postWaveRef.current(waveNumber, event.kills);
            if (event.leaked > 0) {
              showToast(`🕳️ ${event.leaked}마리가 마을로 지나갔어요 — 방어선을 강화해 보세요`);
            }
          }
        },
        /* ⚔️ v3.17.0 — 소굴 토벌 내려베기가 **닿는 순간** 화면이 실제 피해를 넣습니다. */
        onLairStrikeHit: (info) => lairHitRef.current(info),
        onContextLost: () => handlers.current.onFail(),
      });
    } catch {
      handlers.current.onFail();
      return;
    }
    worldRef.current = world;
    /* 🎨 편집기 — 마을 화면의 3D 손잡이를 편집 바에 맡기고, 저장해 둔 소품 배치를 되살립니다. */
    setWorldHandle(world.editor);
    world.editor.setAll(
      readPropEdits().map((entry) => ({ ...entry, kind: entry.kind as WorldPropKind })),
    );
    /*
     * 검사(E2E) 스크립트가 읽는 작은 손잡이 — 화면 동작에는 영향이 없습니다.
     * 실제 크롬에서 "아바타가 걸어갔는지 · 몬스터가 몇 마리 남았는지"를 재기 위해 둡니다.
     */
    (window as unknown as { __taerinPose?: () => unknown }).__taerinPose = () => world.playerPose();
    /* 🏃 v3.17.0 — 검사용: 자동 달리기 상태(0 걷기~1 달리기 · 실제 속도) */
    (window as unknown as { __taerinRun?: () => unknown }).__taerinRun = () => world.runState();
    /* 🕳️ v3.17.0 — 검사용: 소굴 토벌 HUD 상태(우두머리 HP·내 한 방·버튼) */
    (window as unknown as { __taerinLair?: () => unknown }).__taerinLair = () => ({
      active: Boolean(lairBattleRef.current),
      hud: lairHudRef.current,
      blast: lairBlast,
      swinging: Boolean(worldRef.current?.lairSwinging()),
      slash: worldRef.current?.slashArcState() ?? null,
    });
    /* 🎥 v3.9.5 — 검사(E2E)용: 플레이어를 특정 자리로 옮겨 카메라 가림 보정을 재기 위해 둡니다. */
    (window as unknown as { __taerinTeleport?: (x: number, z: number) => void }).__taerinTeleport = (x, z) => {
      world.teleport(x, z);
    };
    (window as unknown as { __taerinVrm?: () => unknown }).__taerinVrm = () => world.vrmState();
    /* 🧑‍🤝‍🧑 v3.16.0 — 검사(E2E): 다른 사람이 **블록 인형이 아니라 VRM** 으로 서 있는지 */
    (window as unknown as { __taerinFriends?: () => unknown }).__taerinFriends = () => world.friendAvatars();
    /* 🎥 v3.16.0 — 검사(E2E): 상대 아바타를 가까이 당겨 찍기(핀치·휠과 같은 `zoomBy`) */
    (window as unknown as { __taerinZoom?: (factor: number) => number }).__taerinZoom = (factor) => {
      world.zoomBy(factor);
      return world.zoomLevel();
    };
    (window as unknown as { __taerinOrbit?: (dx: number, dy: number) => void }).__taerinOrbit = (dx, dy) => {
      world.orbit(dx, dy);
    };
    (window as unknown as { __taerinCam?: () => unknown }).__taerinCam = () => world.cameraState();
    (window as unknown as { __taerinVrmArms?: () => unknown }).__taerinVrmArms = () => world.vrmArms();
    (window as unknown as { __taerinVrmHands?: () => unknown }).__taerinVrmHands = () => world.vrmHands();
    (window as unknown as { __taerinProps?: () => unknown }).__taerinProps = () => world.editor.list();
    (window as unknown as { __taerinDefense?: () => unknown }).__taerinDefense = () => {
      const pose = world.playerPose();
      const spots = world.defense.spots();
      const nearest = spots.length
        ? Math.min(...spots.map((spot) => Math.hypot(spot.x - pose.x, spot.z - pose.z)))
        : Number.POSITIVE_INFINITY;
      return {
        active: world.defense.active(),
        kills: world.defense.kills(),
        alive: world.defense.alive(),
        total: world.defense.total(),
        nearest: Math.round(nearest * 10) / 10,
        spots: spots.map((spot) => ({
          x: Math.round(spot.x * 10) / 10,
          z: Math.round(spot.z * 10) / 10,
          hp: spot.hp,
          maxHp: spot.maxHp,
          boss: spot.boss,
          name: spot.name,
        })),
        defenders: world.defense.defenders(),
      };
    };
    /* 🕹️ v3.9.4 — 검사용: 조이스틱 입력·시점 각도(데드존·회전 한계·멀티터치 확인) */
    (window as unknown as { __taerinTouch?: () => unknown }).__taerinTouch = () => ({
      ...world.touchState(),
      /** 🎥 v3.9.5 — 건물 가림 보정 정도(1 = 그대로, 작을수록 당겨짐) */
      cameraClear: world.cameraClearance(),
      stick: (() => {
        const base = document.querySelector(".taerin-world-stick-base");
        const knob = document.querySelector(".taerin-world-stick-knob");
        if (!(base instanceof HTMLElement)) return null;
        const rect = base.getBoundingClientRect();
        return {
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          travel: Math.round(stickTravel(rect.width, knob instanceof HTMLElement ? knob.offsetWidth : 0)),
        };
      })(),
    });
    /* v3.6.0 — 검사용 손잡이: 서버 공용 웨이브·내 HP·채팅 상태를 그대로 읽습니다. */
    (window as unknown as { __taerinWave?: () => unknown }).__taerinWave = () => villageWaveRef.current;
    (window as unknown as { __taerinOpenInterior?: (kind: string) => void }).__taerinOpenInterior = (kind: string) => {
      setInterior(kind as InteriorKind);
    };
    (window as unknown as { __taerinOpenMarket?: (tab: string) => void }).__taerinOpenMarket = (tab: string) => {
      setMarketTab((tab as MarketTab) || "star");
      setMarketOpen(true);
    };
    /*
     * 🏰 v3.15.0 — 검사(E2E) 손잡이: 방어 타워 상태·단계 바꾸기·습격 강제 시작.
     * (실기 사진으로 "타워가 몬스터를 실제로 쏘고 막는지"를 재기 위해 둡니다)
     */
    /* 검사용: 시점 돌리기·줌 — 캐릭터 뒤통수(머리)를 확대해 확인합니다 */
    (window as unknown as { __taerinOrbit?: (dx: number, dy: number) => void }).__taerinOrbit = (dx, dy) => {
      worldRef.current?.orbit(dx, dy);
    };
    (window as unknown as { __taerinZoom?: (factor: number) => number }).__taerinZoom = (factor) => {
      const world = worldRef.current;
      if (!world) return 0;
      world.zoomBy(factor);
      /* 🧑‍🤝‍🧑 v3.16.0 — 바뀐 배율을 돌려줘 검사가 줌이 실제로 걸렸는지 확인합니다. */
      return world.zoomLevel();
    };
    (window as unknown as { __taerinTower?: () => unknown }).__taerinTower = () => {
      const view = worldRef.current;
      const progress = towerProgressRef.current;
      return {
        level: progress.level,
        medals: progress.medals,
        kills: progress.kills,
        best_kills: progress.best_kills,
        active: view?.tower.active() ?? false,
        raidKills: view?.tower.kills() ?? 0,
        shots: view?.tower.shots() ?? 0,
        alive: view?.tower.alive() ?? 0,
        total: view?.tower.total() ?? 0,
        remaining: Math.ceil(view?.tower.remaining() ?? 0),
        base: view?.tower.base() ?? null,
        units: view?.tower.units() ?? [],
        stamp: view?.tower.createdAt() ?? 0,
        spots: view?.tower.spots() ?? [],
        near: towerNearRef.current,
      };
    };
    (window as unknown as { __taerinTowerLevel?: (level: number) => number }).__taerinTowerLevel = (level: number) => {
      const next = setTowerLevel(towerProgressRef.current, level);
      setTowerProgress(next);
      towerProgressRef.current = next;
      worldRef.current?.tower.setLevel(next.level);
      return next.level;
    };
    (window as unknown as { __taerinTowerRaid?: (level?: number) => boolean }).__taerinTowerRaid = (level?: number) => {
      const view = worldRef.current;
      if (!view) return false;
      const use = clampTowerLevel(typeof level === "number" ? level : towerProgressRef.current.level);
      view.tower.setLevel(use);
      return view.tower.startRaid(use);
    };
    (window as unknown as { __taerinOpenTower?: () => void }).__taerinOpenTower = () => setTowerSheetOpen(true);
    /* 🕹️ v3.9.4 — 검사용: 마을 창을 이름으로 엽니다(상점·공방·방어·친구·관리실). */
    (window as unknown as { __taerinOpenLayer?: (name: string) => void }).__taerinOpenLayer = (name: string) => {
      openLayer(name as Parameters<typeof openLayer>[0]);
    };
    (window as unknown as { __taerinHearts?: () => unknown }).__taerinHearts = () => heartWallet;
    (window as unknown as { __taerinHunt?: () => unknown }).__taerinHunt = () => ({
      active: world.hunt.active(),
      spots: world.hunt.spots(),
      turrets: world.hunt.turretSpots(),
      defense: world.defense.spots().length,
    });
    (window as unknown as { __taerinCombat?: () => unknown }).__taerinCombat = () => ({
      hp: battleHpRef.current,
      maxHp: combatRef.current.maxHp,
      attack: combatRef.current.attack,
      guard: combatRef.current.guard,
    });
    (window as unknown as { __taerinHeroes?: () => unknown }).__taerinHeroes = () => ({
      active: world.heroes.active(),
      spots: world.heroes.spots(),
      effects: world.heroes.effects(),
    });
    (window as unknown as { __taerinHeroStats?: () => unknown }).__taerinHeroStats = () => ({
      ...heroStatsRef.current,
    });
    /* ⚡ v3.9.0 — 검사용: 화질 상한 · 모달 프레임 · 폴링 상태(가려짐/429 백오프) */
    (window as unknown as { __taerinPerf?: () => unknown }).__taerinPerf = () => ({
      ...world.perf(),
      dpr: window.devicePixelRatio || 1,
      overlayOpen: overlayOpenRef.current,
      hidden: document.hidden,
      polls: pollLoops.current.map((loop) => loop.stats()),
    });
    /* 🞞 v3.9.0 — 검사용: VRM 발이 바닥에 닿는지 · 검날 방향(역수 그립) */
    (window as unknown as { __taerinVrm?: () => unknown }).__taerinVrm = () => ({
      foot: world.vrmFoot(),
      facing: world.vrmFacing(),
      weaponAim: world.vrmWeaponAim(),
      look: world.vrmLook(),
      armRaise: world.vrmArmRaise(),
      /* 🚶 v3.16.2 — 지금 걷기 각도(무릎·발목·몸통) — 측면 검사에서 숫자로 함께 남깁니다 */
      gait: world.vrmGait(),
    });
    // 🧭 `#/taerin?guide=craft` 로 들어오면 그 건물까지 핀·화살표로 안내합니다.
    const requested = parseVillageGuide(window.location.hash);
    if (requested) {
      const place = placeById(requested);
      if (place) {
        const step = doorStepFor(place);
        world.setGuide({ x: step.x, z: step.z });
        world.walkTo(step.x, step.z);
        setVillageGuide({ label: `${place.emoji} ${place.name}`, distance: 0 });
        window.history.replaceState(null, "", "#/taerin");
      }
    }
    setReady(true);
    // 배지가 미리 계산해 둔 지금 시각·날씨를 첫 화면부터 입힙니다.
    if (skyRef.current) {
      world.setLook(skyRef.current.look, skyRef.current.minutes);
      world.setWeather(skyRef.current.weather.rain, skyRef.current.weather.wind);
    }
    document.body.classList.add("is-taerin-world");

    world.resize(wrap.clientWidth || 390, wrap.clientHeight || 844);
    sizeRef.current = { width: wrap.clientWidth || 390, height: wrap.clientHeight || 844 };

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const width = entry.contentRect.width;
      const height = entry.contentRect.height;
      sizeRef.current = { width, height };
      world.resize(width, height);
    });
    observer.observe(wrap);

    /** 습격이 끝나면 줌을 원래대로 돌려놓습니다. */
    const restoreWaveZoom = () => {
      if (waveZoomRef.current === null) return;
      const now = world.zoomLevel();
      world.zoomBy(Math.max(0.3, Math.min(1.6, waveZoomRef.current / Math.max(0.01, now))));
      waveZoomRef.current = null;
    };

    let raf = 0;
    let last = performance.now();
    /* 🪟 v3.9.0 — 마지막으로 그린 시각. 모달이 덮으면 66ms 에 한 장만 그립니다. */
    let lastDraw = last;
    /**
     * 🏷️ v3.14.1 — 이름표가 서로 포개지지 않게 한 프레임에 모아서 정리합니다.
     * (2026-12-16 사진 6859: 습격 중 줌이 당겨지자 왼쪽 `어린이 MBTI` 와 `색깔 마을` 간판이
     *  같은 자리에 겹쳐 보였습니다.) 내 이름표·말풍선·친구·동물 이름표를 먼저 놓고,
     * 건물 간판은 겹치면 위로 한두 칸 비켜 세우고, 그래도 겹치면 그 프레임만 숨깁니다.
     */
    const applyBeats = (beats: WorldBeat[]) => {
      type Placed = {
        element: HTMLElement;
        beat: WorldBeat;
        x: number;
        y: number;
        w: number;
        h: number;
        lift: number;
        priority: number;
        /** 자리 잡는 순서(높을수록 먼저 고정) */
        order: number;
        visible: boolean;
      };
      const items: Placed[] = [];
      for (const beat of beats) {
        const element = labelRefs.current.get(beat.key);
        if (!element) continue;
        if (!beat.visible) {
          element.style.visibility = "hidden";
          continue;
        }
        // 화면 가장자리·위아래 바에 가리지 않게 조금 안쪽으로 당깁니다.
        const edge = 54;
        const x = Math.min(sizeRef.current.width - edge, Math.max(edge, beat.x));
        const y = Math.min(sizeRef.current.height - 96, Math.max(62, beat.y));
        /*
         * 🧑‍🤝‍🧑 v3.16.0 — **말풍선이 이름표에 가리지 않게** 순서를 다시 정했습니다.
         * 2026-12-17 사진 `6906`: `뭐해` 말풍선이 `나 관리자` 이름표 뒤로 반쯤 들어갔습니다.
         * - 우선순위: 말풍선(5) > 내/친구 이름표(4) > 동물 말풍선(2) > 건물 간판(1)
         * - 말풍선과 이름표는 **겹치면 위로 비켜 섭니다**(절대 숨기지 않음 — 숨기면 말이 사라집니다).
         * - z-index 도 함께 올려, 혹시 겹쳐도 말풍선이 이름표 **위**에 그려집니다.
         */
        const priority =
          beat.key === "chat" || beat.key.startsWith("friend-say")
            ? 5
            : beat.key === "player" || beat.key.startsWith("friend:")
              ? 4
              : beat.key.startsWith("bubble:")
                ? 2
                : 1;
        /*
         * 자리 잡는 **순서**는 따로입니다.
         * 이름표를 먼저 고정하고, 그 위로 말풍선을 비켜 세웁니다(반대로 하면 이름표가 말풍선을 덮습니다).
         */
        const order =
          beat.key === "player"
            ? 6
            : beat.key.startsWith("friend:")
              ? 5
              : beat.key === "chat" || beat.key.startsWith("friend-say")
                ? 4
                : priority;
        element.style.zIndex =
          priority >= 5 ? "32" : beat.key === "player" ? "26" : priority >= 4 ? "24" : priority >= 2 ? "16" : "8";
        const w = element.offsetWidth || 90;
        const h = element.offsetHeight || 24;
        items.push({ element, beat, x, y, w, h, lift: 0, priority, order, visible: true });
      }
      const order = [...items].sort((a, b) => b.order - a.order || b.beat.opacity - a.beat.opacity);
      const boxes: { x1: number; y1: number; x2: number; y2: number }[] = [];
      const overlaps = (box: { x1: number; y1: number; x2: number; y2: number }) =>
        boxes.some((other) => box.x1 < other.x2 && box.x2 > other.x1 && box.y1 < other.y2 && box.y2 > other.y1);
      for (const item of order) {
        const boxAt = (lift: number) => ({
          x1: item.x - item.w / 2 - 3,
          x2: item.x + item.w / 2 + 3,
          y1: item.y + lift - item.h - 3,
          y2: item.y + lift + 3,
        });
        let box = boxAt(0);
        if (item.priority === 1) {
          let tries = 0;
          while (overlaps(box) && tries < 2) {
            item.lift -= item.h + 6;
            box = boxAt(item.lift);
            tries += 1;
          }
          if (overlaps(box) || item.y + item.lift < 74) {
            item.visible = false;
            continue;
          }
        } else if (item.priority >= 2) {
          /* 🧑‍🤝‍🧑 말풍선·이름표는 **숨기지 않고** 겹치면 위로 비켜 섭니다(최대 4칸). */
          let tries = 0;
          while (overlaps(box) && tries < 4) {
            item.lift -= item.h + 6;
            box = boxAt(item.lift);
            tries += 1;
          }
          if (item.y + item.lift < 62) {
            /* 화면 위 끝에 걸리면 그만큼 안쪽으로 내립니다(가리지 않게). */
            item.lift += 62 - (item.y + item.lift);
            box = boxAt(item.lift);
          }
        }
        boxes.push(box);
      }
      for (const item of items) {
        if (!item.visible) {
          item.element.style.visibility = "hidden";
          continue;
        }
        item.element.style.visibility = "visible";
        item.element.style.opacity = String(item.beat.opacity);
        item.element.style.transform = `translate3d(${item.x}px, ${item.y + item.lift}px, 0) translate(-50%, -100%)`;
      }
    };
    const frameBeats: WorldBeat[] = [];
    const loop = (now: number) => {
      raf = window.requestAnimationFrame(loop);
      const hidden = document.hidden;
      /* 가려진 탭이면 그리지 않고, 모달이 덮였으면 초당 15장만 그립니다. */
      if (shouldSkipFrame({ now, lastDraw, hidden, overlayOpen: overlayOpenRef.current })) {
        if (hidden) last = now; // 탭이 돌아왔을 때 dt 가 튀지 않게
        return;
      }
      const dt = (now - last) / 1000;
      last = now;
      lastDraw = now;
      world.frame(dt);

      /* 🏰 v3.15.0 — 마을 습격은 **방어 타워**가 맡습니다.
       * 사양(#20032): 몬스터 5마리 · 60초 · 타워는 늘 마을에 서 있고 스스로 쏩니다.
       * 습격 시계는 10분마다(00·10·20…분) 60초 — 서버 웨이브와 같은 기준점·같은 주기라
       * 마을에서 보이는 습격 시각은 예전과 같습니다(화면만 타워 디펜스로 바뀜). */
      const guard = defenseRef.current;
      /* 🐞 v3.15.0 — 습격 시계는 **벽시계**(Date.now)로 읽습니다.
         rAF 의 `now` 는 페이지를 연 뒤 흐른 시간이라, 그대로 쓰면 습격이 10분 주기가 아니라
         "페이지를 연 지 60초"에 열렸습니다(실기에서 확인). */
      const raid = raidClock(Date.now());
      const peace = guard.shield.active;
      if (raid.active && !peace && !waveActiveRef.current) {
        waveActiveRef.current = true;
        activeRaidRef.current = raid.number;
        raidKillsRef.current = 0;
        setWaveRunning(true);
        const level = towerProgressRef.current.level;
        world.tower.setLevel(level);
        world.tower.startRaid(level);
        /* 타워가 화면 가운데 오도록 — 길 쪽에서 타워를 바라봅니다 */
        const pose = world.playerPose();
        const base = world.tower.base();
        const target = { x: base.x + 2.6, z: base.z + 9.4 };
        if (Math.hypot(pose.x - target.x, pose.z - target.z) > 6) {
          world.teleport(target.x, target.z);
          showToast("🏰 습격! 방어 타워 앞으로 달려갔어요");
        }
        if (waveZoomRef.current === null) {
          const nowZoom = world.zoomLevel();
          waveZoomRef.current = nowZoom;
          world.zoomBy(Math.max(0.4, Math.min(1, 0.62 / Math.max(0.01, nowZoom))));
        }
        const spec = towerSpec(level);
        setRaidHud({ active: true, alive: RAID_MONSTER_COUNT, total: RAID_MONSTER_COUNT, kills: 0, left: RAID_SECONDS });
        showNews("wave", `🏰 습격! 몬스터 ${RAID_MONSTER_COUNT}마리 — ${spec.name}가 막습니다`);
        showToast(`🏰 습격! ${spec.name}(${spec.level}단계)가 1분 동안 ${spec.killTarget}마리를 막아요`);
        window.dispatchEvent(
          new CustomEvent("taerin:wave-start", {
            detail: { waveNumber: raid.number, monsters: RAID_MONSTER_COUNT, tower: spec.level },
          }),
        );
      } else if ((!raid.active || peace) && waveActiveRef.current) {
        /* 🏰 습격이 끝났다 — 타워가 막은 마릿수를 먼저 읽고, 훈장을 정산합니다.
           (예전엔 여기서 그냥 지워서, 60초가 지나면 방어 훈장이 사라졌습니다) */
        const raidKills = Math.max(world.tower.kills(), raidKillsRef.current);
        waveActiveRef.current = false;
        setWaveRunning(false);
        towerSettleRef.current(raidKills);
        world.tower.stopRaid();
        restoreWaveZoom();
        setRaidHud((previous) => ({ ...previous, active: false, alive: 0, left: 0 }));
        if (peace) showToast("🕊️ 마을 평화 보호막 — 이번 습격은 쉽니다");
      }
      /* 상단 배지 — 타워 습격 시계(서버 시계 대신 화면이 같은 규칙으로 셉니다) */
      if (defenseBadgeRef.current) {
        const text = peace
          ? `🕊️ 마을 평화 상태 · ${formatDuration(guard.shield.remaining_sec)}`
          : raid.active
            ? `🏰 습격 중! ${raid.remaining_sec}초`
            : `🏰 다음 습격 ${formatCountdown(raid.next_sec)}`;
        if (defenseBadgeRef.current.textContent !== text) defenseBadgeRef.current.textContent = text;
        defenseBadgeRef.current.classList.toggle("is-peace", peace);
        defenseBadgeRef.current.classList.toggle("is-wave", raid.active && !peace);
      }
      /* 타워 HUD·가까이 왔는지 — 초당 4번만 갱신(매 프레임 setState 금지) */
      if (now - towerHudAt.current > 250) {
        towerHudAt.current = now;
        const level = towerProgressRef.current.level;
        if (world.tower.level() !== level) world.tower.setLevel(level);
        /* 🏰 3D 장면이 다시 만들어졌다면(탭 복귀·화면 재생성) 습격이 사라지지 않게 다시 세웁니다. */
        if (waveActiveRef.current && raid.active && !peace && !world.tower.active()) {
          world.tower.startRaid(level);
        }
        const base = world.tower.base();
        const pose = world.playerPose();
        const near = Math.hypot(pose.x - base.x, pose.z - base.z) <= TOWER_NEAR_DISTANCE + 1.6;
        if (near !== towerNearRef.current) {
          towerNearRef.current = near;
          setTowerNear(near);
        }
        if (waveActiveRef.current || world.tower.active()) {
          const left = Math.ceil(world.tower.remaining());
          const nextHud = {
            active: true,
            alive: world.tower.alive(),
            total: RAID_MONSTER_COUNT,
            kills: world.tower.kills(),
            left,
          };
          setRaidHud((previous) =>
            previous.active === nextHud.active &&
            previous.alive === nextHud.alive &&
            previous.kills === nextHud.kills &&
            previous.left === nextHud.left
              ? previous
              : nextHud,
          );
        }
      }

        if (transformPillRef.current) {
          const transform = guard.transform;
          if (transform.active) {
            const left = transform.paused || transform.until <= 0
              ? transform.remaining_sec
              : Math.max(0, Math.round((transform.until * 1000 - Date.now()) / 1000));
            transformPillRef.current.textContent = `✨ ${transform.form?.name ?? "변신"} ${formatCountdown(left)}`;
            transformPillRef.current.hidden = false;
          } else {
            transformPillRef.current.hidden = true;
          }
        }

      const { width, height } = sizeRef.current;
      if (width > 0 && height > 0) {
        frameBeats.length = 0;
        world.syncLabels(width, height, (beat) => frameBeats.push(beat));
        applyBeats(frameBeats);
      }

      // 미니맵·전체 지도 위의 내 점 — React 를 거치지 않고 바로 옮깁니다.
      const pose = world.playerPose();
      const spot = mapPercent(pose.x, pose.z);
      for (const dot of [miniDotRef.current, bigDotRef.current]) {
        if (!dot) continue;
        dot.style.left = `${spot.left}%`;
        dot.style.top = `${spot.top}%`;
        dot.style.setProperty("--heading", `${(pose.heading * 180) / Math.PI}deg`);
      }

      // 🧭 길 안내 — 목표에 가까워지면 스스로 사라집니다
      const guideLeft = world.guideDistance();
      setVillageGuide((previous) => {
        if (!previous) return previous;
        if (!Number.isFinite(guideLeft)) return null;
        if (guideLeft < 2.4) {
          world.setGuide(null);
          return null;
        }
        return Math.abs(previous.distance - guideLeft) < 0.5
          ? previous
          : { ...previous, distance: guideLeft };
      });

      // 문 앞에 다가가면 "들어가기" 안내 (바뀔 때만 다시 그립니다)
      const doorId = world.doorNear();
      if (doorId !== nearRef.current) {
        nearRef.current = doorId;
        setNearDoor(doorId ? placeById(doorId) ?? null : null);
      }
    };
    raf = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(raf);
      observer.disconnect();
      document.body.classList.remove("is-taerin-world");
      const globals = window as unknown as {
        __taerinPerf?: () => unknown;
        __taerinVrm?: () => unknown;
        __taerinTouch?: () => unknown;
        __taerinTeleport?: (x: number, z: number) => void;
        __taerinOpenLayer?: (name: string) => void;
      };
      delete globals.__taerinPerf;
      delete globals.__taerinVrm;
      delete globals.__taerinTouch;
      delete globals.__taerinTeleport;
      delete globals.__taerinOpenLayer;
      if (!navigatingRef.current) savePosition(world.playerPosition());
      world.dispose();
      worldRef.current = null;
      setWorldHandle(null);
    };
    // 한 번만 만듭니다. 아바타·이름은 화면에 들어올 때 정해집니다.
  }, []);

  /* 🧭 주소가 `#/taerin?guide=craft` 로 바뀌면 그 건물까지 핀·화살표로 안내합니다. */
  useEffect(() => {
    const applyGuide = () => {
      const requested = parseVillageGuide(window.location.hash);
      if (!requested) return;
      const place = placeById(requested);
      const world = worldRef.current;
      if (!place || !world) return;
      const step = doorStepFor(place);
      world.setGuide({ x: step.x, z: step.z });
      world.walkTo(step.x, step.z);
      setVillageGuide({ label: `${place.emoji} ${place.name}`, distance: 0 });
      window.history.replaceState(null, "", "#/taerin");
    };
    window.addEventListener("hashchange", applyGuide);
    applyGuide();
    return () => window.removeEventListener("hashchange", applyGuide);
  }, []);

  /* 3D 가 준비된 뒤에 들어온 방 상태도 반영합니다(친구가 나보다 먼저 들어와 있을 때). */
  useEffect(() => {
    if (!ready) return;
    if (room.state && room.youId) applyRoomFriends(room.state, room.youId);
    worldRef.current?.setCrowd(room.status === "joined");
  }, [ready, room.state, room.youId, room.status, applyRoomFriends]);

  useEffect(() => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    return () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
      if (sayTimer.current !== null) window.clearTimeout(sayTimer.current);
      if (cutInTimer.current !== null) window.clearTimeout(cutInTimer.current);
      if (newsTimer.current !== null) window.clearTimeout(newsTimer.current);
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setHintVisible(false), 6200);
    return () => window.clearTimeout(timer);
  }, []);

  /* 걷기 속도 버튼 — 3D 에 바로 알리고 기기에 남깁니다 */
  useEffect(() => {
    worldRef.current?.setSpeed(walkSpeedOf(walkStep));
    saveWalkStep(walkStep);
  }, [walkStep]);

  /* 폰 키보드가 올라온 만큼(visualViewport) 입력창을 키보드 위로 올립니다. */
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const sync = () => {
      const inset = Math.round(window.innerHeight - (viewport.height + viewport.offsetTop));
      setKbInset(inset > 60 ? inset : 0);
    };
    sync();
    viewport.addEventListener("resize", sync);
    viewport.addEventListener("scroll", sync);
    return () => {
      viewport.removeEventListener("resize", sync);
      viewport.removeEventListener("scroll", sync);
    };
  }, []);

  /* 위쪽 유리 바 (v3.5.3) — 이제 **두 줄로 접히지 않습니다**.
     예전에는 바가 좁은 폭에서 아랫줄로 내려가며 --tw-top-shift 만큼 배지를 밀어냈지만,
     지금은 평상시 네 개(나가기·☰ ▾·걷기 속도·소리)만 남아 어떤 폭에서도 한 줄입니다.
     그래서 밀림을 재지 않고, 가운데 배지 칸(--tw-hud-weather · --tw-hud-badge)은
     CSS 의 고정 칸으로만 잡습니다 — 좌표 검사는 scripts/check_layout_v353.py 가 합니다. */

  /** ☰ ▾ 메뉴 항목 — 메뉴를 먼저 닫고 그 창을 엽니다(겹쳐 열리지 않게) */
  const menuGo = useCallback((action: () => void) => {
    setMenuOpen(false);
    action();
  }, []);

  useEffect(() => {
    if (
      !sheetOpen &&
      !menuOpen &&
      !leagueOpen &&
      !mapOpen &&
      !profileOpen &&
      !gateEditOpen &&
      !chatOpen &&
      !inviteOpen &&
      !walletOpen &&
      !mailOpen &&
      !panel
    ) {
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (chatOpen) setChatOpen(false);
      else if (menuOpen) setMenuOpen(false);
      else if (panel) setPanel(null);
      else closeAll();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    sheetOpen,
    menuOpen,
    leagueOpen,
    mapOpen,
    profileOpen,
    gateEditOpen,
    chatOpen,
    inviteOpen,
    walletOpen,
    mailOpen,
    panel,
    closeAll,
  ]);

  /* ---------------- 지도에서 걷거나 들어가기 ---------------- */
  const walkToPlace = useCallback(
    (place: WorldPlace) => {
      const step = doorStepFor(place);
      worldRef.current?.walkTo(step.x, step.z);
      showToast(`${place.emoji} ${place.name} 쪽으로 걸어가요`);
      playTownSound("sparkle");
    },
    [showToast],
  );

  const goMakeAvatar = useCallback(() => {
    // 초대 링크로 들어온 방이 있으면, 아바타를 만들고 돌아왔을 때 그 방으로 들어갑니다.
    if (roomCode && !roomLeftRef.current) rememberPendingRoom(roomCode);
    navigatingRef.current = true;
    window.location.hash = "#/taerin-avatar";
  }, [roomCode]);

  /* ---------------- 💌 친구 초대 방 ---------------- */
  const openInvite = useCallback(async () => {
    if (!hasAvatar) {
      needAvatar();
      return;
    }
    hideHint();
    if (room.status === "joined") {
      openLayer("invite");
      return;
    }
    if (roomCode && room.status !== "joining") {
      // 초대 링크로 이미 방 코드를 받아 둔 상태 — 그 방에 들어갑니다.
      room.retry();
      openLayer("invite");
      return;
    }
    const made = await room.create();
    if (!made) {
      openLayer("invite");
      return;
    }
    setRoomCode(made);
    setRoomCodeInLocation(made);
    playTownSound("sparkle");
    openLayer("invite");
  }, [hasAvatar, hideHint, needAvatar, room, roomCode]);

  const sendInvite = useCallback(async () => {
    if (!roomCode) return;
    const result = await shareWorldRoom(roomCode);
    if (result === "copied") showToast("🔗 초대 링크를 복사했어요 — 친구에게 붙여넣어 보내요");
    else if (result === "shared") showToast("💌 친구에게 초대장을 보냈어요!");
    else if (result === "failed") showToast(`초대 링크: ${worldRoomLink(roomCode)}`);
  }, [roomCode, showToast]);

  const leaveRoom = useCallback(() => {
    roomLeftRef.current = true;
    room.leave();
    clearPendingRoom();
    setRoomCode(null);
    setRoomCodeInLocation(null);
    setInviteOpen(false);
    setFriendBubbles({});
    worldRef.current?.setFriends([]);
    worldRef.current?.setCrowd(false);
    showToast("👋 방에서 나왔어요");
  }, [room, showToast]);
  const runEmote = useCallback(
    (def: EmoteDef) => {
      const played = worldRef.current?.playEmote(def.id) ?? false;
      if (!played) return;
      playTownSound("sparkle");
      hideHint();
      setChatOpen(false);
      if (def.say) showSay(def.say);
      // 초대 방에 함께 있으면 친구 화면에서도 같은 동작을 춥니다.
      if (room.status === "joined") room.emote(def.id);
    },
    [hideHint, room, showSay],
  );

  /* 🪑 v3.7.0 — 앉기·눕기·포옹 칩. 걷기 시작하면 서기로 돌아갑니다. */
  const choosePose = useCallback(
    (id: string) => {
      if (!hasAvatar) {
        needAvatar();
        return;
      }
      const ok = worldRef.current?.setPose(id) ?? false;
      if (!ok) return;
      setPoseNow(id);
      hideHint();
      setChatOpen(false);
      if (id !== "stand") playTownSound("sparkle");
      const label = id === "sit" ? "🪑 앉았어요" : id === "lie" ? "🛏️ 누웠어요" : id === "hug" ? "🤗 포옹!" : "🧍 일어났어요";
      showSay(label);
      if (room.status === "joined") room.emote(id);
    },
    [hasAvatar, hideHint, needAvatar, room, showSay],
  );

  /** 🔒 받은 귓속말을 눌렀을 때 — 그 사람에게 바로 `귓속말 @닉네임` 답장 모드로 (v3.9.9). */
  const replyWhisper = useCallback(
    (nickname: string) => {
      const target = nickname.trim();
      if (!target) return;
      setChatChannel("whisper");
      setChatTarget(target);
      setWhisperAlert(null);
      setChatOpen(true);
      hideHint();
      window.setTimeout(() => inputRef.current?.focus(), 30);
    },
    [hideHint],
  );

  /* 🔒 귓속말 알림은 9초 뒤 스스로 사라집니다(답장하려 누르면 바로 답장 모드). */
  useEffect(() => {
    if (!whisperAlert) return;
    const timer = window.setTimeout(() => setWhisperAlert(null), 9000);
    return () => window.clearTimeout(timer);
  }, [whisperAlert]);

  /**
   * 💬 보내기 (v3.6.0) — 채팅은 위치 동기화와 **분리된 주소**로 갑니다.
   * - 전체: 마을에 접속한 모든 사람 · 파티: 같은 방/친구 집 · 귓속말: 한 사람에게만
   * - 위치 요청이 실패해도 말이 사라지지 않고, 내 말도 기록에 남습니다.
   */
  const sendChat = useCallback(() => {
    const text = cleanChatText(draft);
    if (!text) {
      setChatOpen(false);
      return;
    }
    const emote = parseEmoteCommand(text);
    if (emote) {
      setDraft("");
      runEmote(emote);
      return;
    }
    if (text.startsWith("/")) {
      showToast(`그 동작은 아직 없어요 · ${EMOTE_HELP}`);
      return;
    }
    if (!friendIdentity) {
      needAvatar();
      return;
    }
    if (chatChannel === "party" && !chatSeat()) {
      showToast("🎉 파티 대화는 같은 방/친구 집에 있을 때만 할 수 있어요");
      return;
    }
    if (chatChannel === "whisper" && !chatTarget.trim()) {
      showToast("🤫 귓속말 상대를 먼저 골라 주세요");
      return;
    }
    const seat = chatSeat();
    const channel = chatChannel;
    const target = chatTarget.trim();
    setDraft("");
    setChatBusy(true);
    playTownSound("sparkle");
    if (channel !== "whisper") showSay(text);
    void trackDailyAction("social", 1);
    void (async () => {
      try {
        const message = await sendWorldChat(
          { channel, text, to: target, seat },
          friendIdentity,
        );
        chatCursorRef.current = Math.max(chatCursorRef.current, message.at);
        setChatMessages((current) => mergeMessages(current, [{ ...message, mine: true }]));
        /* 💬 v3.16.0 — 방금 보낸 말을 입력창 바로 위에 3초 보여 줍니다. */
        showChatPeek(message.text, true);
        /* 🧑‍🤝‍🧑 v3.16.0 — 내 말풍선이 **상대 화면에도** 뜨도록 위치 동기화에 함께 실어 보냅니다.
         * (예전엔 내 화면에만 떴습니다 — 2026-12-17 사진 `6906` 지적.) */
        if (channel !== "whisper") {
          room.say(message.text);
        }
        // 친구와 나눈 말이면 우정 파워가 오릅니다(서버가 쿨타임·보너스를 판정).
        if (channel === "whisper") pingFriendshipOnChat(friendsRef.current?.friends, target);
        else pingFriendshipOnChat(friendsRef.current?.friends, "");
      } catch (error) {
        showToast(error instanceof Error ? `⚠️ ${error.message}` : "⚠️ 말을 보내지 못했어요");
      } finally {
        setChatBusy(false);
      }
    })();
  }, [
    chatChannel,
    chatSeat,
    chatTarget,
    draft,
    friendIdentity,
    needAvatar,
    playTownSound,
    room,
    runEmote,
    showChatPeek,
    showSay,
    showToast,
  ]);

  /* ---------------- 🏰 v3.15.0 — 마을 방어는 방어 타워가 맡습니다 ----------------
   * 사용자 확정 사양(#20032): "마을 내 무기·방어구 기능 완전 삭제 · 마을 방어는 오직 방어 타워 1~5단계".
   * 예전의 "칼을 휘둘러 서버 몬스터를 직접 때리던 함수"는 지웠습니다.
   * 타워는 `world.tower` 가 스스로 조준·발사·처치합니다. */

  /* ---------------- 현판 (v3.6.0: 유저마다 자기 현판) ---------------- */
  const openGate = useCallback(() => {
    if (!canEditGate(hasAvatar)) {
      playTownSound("sparkle");
      showToast(`🪧 ${gateSign.title} — 아바타를 만들면 내 현판을 고칠 수 있어요`);
      return;
    }
    setGateTitleDraft(gateSign.title);
    setGateSubtitleDraft(gateSign.subtitle);
    openLayer("gate");
  }, [gateSign, hasAvatar, showToast]);

  const saveGate = useCallback(() => {
    const next = saveGateSign(gateTitleDraft, gateSubtitleDraft, undefined, name);
    setGateSign(next);
    worldRef.current?.setGateTitle(next.title, next.subtitle);
    // 서버에도 닉네임 기준으로 저장 — 다른 기기에서 같은 닉네임으로 들어와도 그대로 걸립니다.
    void saveGateSignRemote(next.title, next.subtitle, friendIdentity).then((remote) => {
      if (remote) {
        setGateSign(remote);
        worldRef.current?.setGateTitle(remote.title, remote.subtitle);
      }
    });
    setGateEditOpen(false);
    playTownSound("sparkle");
    showToast("🪧 현판 글자를 바꿨어요");
  }, [gateSubtitleDraft, gateTitleDraft, showToast]);

  /* ---------------- 친구에게 공유 ---------------- */
  const share = useCallback(async () => {
    const result = await shareWorld();
    if (result === "copied") showToast("🔗 주소를 복사했어요 — 친구에게 붙여넣어 보내요");
    else if (result === "failed") showToast("공유를 열지 못했어요 · 주소: mbti.hancum.com");
    else if (result === "shared") showToast("🔗 친구에게 보냈어요!");
  }, [showToast]);

  /* ---------------- 캔버스 조작 ---------------- */
  /* 한 손가락 드래그 = 시점 회전(360도 좌우 · 상하), 두 손가락 핀치 = 줌,
   * 길 탭 = 그 자리로 걸어가기. 두 손가락이 닿는 순간 회전은 멈추고 줌으로 바꿉니다. */
  const pointer = useRef({ id: -1, sx: 0, sy: 0, lx: 0, ly: 0, moved: 0, time: 0, dragging: false });
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef({ active: false, distance: 0 });

  /** 지금 닿아 있는 손가락 중 첫 두 개 사이의 거리 */
  const touchSpan = () => {
    const [first, second] = [...touches.current.values()];
    if (!first || !second) return 0;
    return Math.hypot(first.x - second.x, first.y - second.y);
  };

  const handleTapAt = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      const world = worldRef.current;
      if (!canvas || !world) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1);

      /* 🎨 편집 모드(3D 배치) — 화면 탭을 이동 대신 소품 놓기·고르기로 씁니다. */
      const edit = getEditorState();
      if (edit.on && edit.mode === "3d") {
        const ground = world.editor.ground(ndcX, ndcY);
        if (edit.palette) {
          if (ground) {
            world.editor.add(edit.palette as WorldPropKind, ground.x, ground.z);
            syncProps(world.editor.list(), world.editor.selected());
          }
          return;
        }
        const picked = world.editor.pick(ndcX, ndcY);
        world.editor.select(picked);
        syncProps(world.editor.list(), picked);
        return;
      }

      const hit = world.hitTest(ndcX, ndcY);
      if (hit?.kind === "player") {
        openLayer("profile");
        return;
      }
      /* 🧑‍🤝‍🧑 v3.16.0 — 다른 사람을 누르면 파티·귓속말·친구 메뉴 */
      if (hit?.kind === "member") {
        openMemberMenu(hit.id, hit.nickname);
        return;
      }
      if (hit?.kind === "gate") {
        openGate();
        return;
      }
      if (hit?.kind === "critter") {
        const controller = townRef.current;
        controller.tap(hit.id, hit.id, hit.id === "mulbora" && look !== "none" ? COSTUME_LINES[look] : undefined);
        world.nudge(hit.id);
        return;
      }
      if (hit?.kind === "place") {
        goToPlace(hit.place);
        return;
      }
      if (hit?.kind === "tower") {
        hideHint();
        setTowerSheetOpen(true);
        return;
      }
      world.walkToPointer(ndcX, ndcY);
    },
    [goToPlace, look, openGate, openMemberMenu],
  );

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    touches.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    event.currentTarget.setPointerCapture(event.pointerId);
    hideHint();
    setPanel(null);

    if (touches.current.size >= 2) {
      // 두 번째 손가락 — 회전을 멈추고 곧바로 핀치 줌으로 전환합니다.
      pointer.current.id = -1;
      pointer.current.dragging = true;
      pinch.current.active = true;
      pinch.current.distance = touchSpan();
      return;
    }

    const state = pointer.current;
    state.id = event.pointerId;
    state.sx = event.clientX;
    state.sy = event.clientY;
    state.lx = event.clientX;
    state.ly = event.clientY;
    state.moved = 0;
    state.time = performance.now();
    state.dragging = false;
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const tracked = touches.current.get(event.pointerId);
    if (!tracked) return;
    tracked.x = event.clientX;
    tracked.y = event.clientY;

    if (touches.current.size >= 2) {
      const span = touchSpan();
      if (!pinch.current.active) {
        pinch.current.active = true;
        pinch.current.distance = span;
        return;
      }
      if (span > 8 && pinch.current.distance > 8) {
        // 벌리면(거리 증가) 가까이 — 오므리면(거리 감소) 멀리.
        const ratio = pinch.current.distance / span;
        worldRef.current?.zoomBy(Math.min(1.12, Math.max(0.9, ratio)));
        pinch.current.distance = span;
      }
      return;
    }

    const state = pointer.current;
    if (state.id !== event.pointerId) return;
    const dx = event.clientX - state.sx;
    const dy = event.clientY - state.sy;
    state.moved = Math.max(state.moved, Math.hypot(dx, dy));
    if (!state.dragging && state.moved > 10) state.dragging = true;
    if (!state.dragging) return;
    // 손가락이 움직인 만큼 카메라를 돌립니다 — 옆과 뒤도 둘러볼 수 있어요.
    worldRef.current?.orbit(event.clientX - state.lx, event.clientY - state.ly);
    state.lx = event.clientX;
    state.ly = event.clientY;
  };

  const endPointer = (event: React.PointerEvent<HTMLCanvasElement>, allowTap: boolean) => {
    const wasPinching = pinch.current.active;
    touches.current.delete(event.pointerId);

    if (wasPinching) {
      if (touches.current.size >= 2) {
        pinch.current.distance = touchSpan();
        return;
      }
      pinch.current.active = false;
      pinch.current.distance = 0;
      // 남은 한 손가락은 새 드래그로 다시 시작합니다(튀는 회전 방지).
      const [id, spot] = [...touches.current.entries()][0] ?? [];
      if (id === undefined || !spot) {
        pointer.current.id = -1;
        pointer.current.dragging = false;
        return;
      }
      pointer.current.id = id;
      pointer.current.sx = spot.x;
      pointer.current.sy = spot.y;
      pointer.current.lx = spot.x;
      pointer.current.ly = spot.y;
      pointer.current.moved = 0;
      pointer.current.time = performance.now();
      pointer.current.dragging = true;
      return;
    }

    const state = pointer.current;
    if (state.id !== event.pointerId) return;
    state.id = -1;
    if (!allowTap || state.dragging) return;
    if (state.moved < 12 && performance.now() - state.time < 700) {
      handleTapAt(event.clientX, event.clientY);
    }
  };

  const onPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    endPointer(event, true);
  };

  const onPointerCancel = (event: React.PointerEvent<HTMLCanvasElement>) => {
    endPointer(event, false);
  };

  /* 🕹️ v3.9.4 — 캡처가 풀릴 때(창 가림·전화·다른 창이 위로) 손가락 상태를 비웁니다.
   * 예전에는 남은 손가락 수가 어긋나 핀치 줌이 저절로 걸린 것처럼 멈췄습니다. */
  const onLostCapture = (event: React.PointerEvent<HTMLCanvasElement>) => {
    endPointer(event, false);
  };

  /* ---------------- 마우스 휠 = 같은 줌 (PC) ---------------- */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      // 트랙패드의 작은 이동도 부드럽게 — 위로 굴리면 가까이, 아래로 굴리면 멀리.
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
      const factor = Math.min(1.25, Math.max(0.8, Math.exp(delta * 0.0012)));
      worldRef.current?.zoomBy(factor);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, []);

  /* ---------------- WASD·방향키 — 카메라가 보는 방향으로 ----------------
   *
   * 키를 놓친(keyup 을 못 받은) 키가 Set 에 남으면 캐릭터가 영원히 걸어갑니다.
   * 그래서 "놓칠 수 있는 순간"마다 눌린 키를 모두 지웁니다.
   * - 창 포커스가 빠짐(window blur) · 탭이 가려짐(visibilitychange)
   * - 입력창/글상자에 포커스가 들어감(focusin)
   * - 창(모달)·문 앞 카드·채팅 칩이 열림 → 아래 effect 에서 clearKeysRef 로 호출
   * - 마우스 휠·포인터 조작 중 이벤트가 끊김(pointercancel / 휠 시작)
   * keydown·keyup 은 **capture** 로 먼저 받아, 안쪽 요소가 stopPropagation 해도 놓치지 않습니다.
   */
  const clearKeysRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    const pressed = new Set<string>();
    const keys = new Set(["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"]);
    const isTyping = () => {
      const element = document.activeElement as HTMLElement | null;
      return Boolean(
        element &&
          (element.tagName === "INPUT" || element.tagName === "TEXTAREA" || element.isContentEditable),
      );
    };
    const apply = () => {
      let right = 0;
      let forward = 0;
      if (pressed.has("a") || pressed.has("arrowleft")) right -= 1;
      if (pressed.has("d") || pressed.has("arrowright")) right += 1;
      if (pressed.has("w") || pressed.has("arrowup")) forward += 1;
      if (pressed.has("s") || pressed.has("arrowdown")) forward -= 1;
      worldRef.current?.setMoveIntent(right, forward);
    };
    const clearKeys = () => {
      pressed.clear();
      apply();
    };
    clearKeysRef.current = clearKeys;
    const down = (event: KeyboardEvent) => {
      if (isTyping() || event.metaKey || event.ctrlKey || event.altKey) return;
      const key = event.key.toLowerCase();
      if (!keys.has(key)) return;
      event.preventDefault();
      pressed.add(key);
      apply();
      hideHint();
    };
    const up = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (!keys.has(key)) return;
      pressed.delete(key);
      apply();
    };
    const onFocusIn = (event: FocusEvent) => {
      const element = event.target as HTMLElement | null;
      if (!element) return;
      if (element.tagName === "INPUT" || element.tagName === "TEXTAREA" || element.isContentEditable) {
        clearKeys();
      }
    };
    const onVisibility = () => {
      if (document.hidden) clearKeys();
    };
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    window.addEventListener("blur", clearKeys);
    document.addEventListener("focusin", onFocusIn, true);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
      window.removeEventListener("blur", clearKeys);
      document.removeEventListener("focusin", onFocusIn, true);
      document.removeEventListener("visibilitychange", onVisibility);
      clearKeysRef.current = () => undefined;
    };
  }, [hideHint]);

  /** 창·문 앞 카드·채팅 칩이 열리면 걸어가던 키를 놓습니다(키가 눌린 채 굳지 않게) */
  const anyWindowOpen =
    chatOpen ||
    typing ||
    Boolean(nearDoor) ||
    menuOpen ||
    sheetOpen ||
    leagueOpen ||
    statsOpen ||
    mapOpen ||
    profileOpen ||
    walletOpen ||
    mailOpen ||
    inviteOpen ||
    gateEditOpen ||
    guestPromptOpen ||
    panel !== null;
  useEffect(() => {
    if (anyWindowOpen) clearKeysRef.current();
    /* 🪟 v3.9.0 — 창이 화면을 덮은 동안은 3D 를 초당 15장으로 줄입니다(배터리·발열·GPU 부하 1/4). */
    overlayOpenRef.current = anyWindowOpen;
  }, [anyWindowOpen]);

  /* ---------------- 이름표 붙이기 ---------------- */
  const registerLabel = (key: string) => (element: HTMLElement | null) => {
    if (element) labelRefs.current.set(key, element);
    else labelRefs.current.delete(key);
  };

  const sheetPlaces = ZONE_GROUPS.map((group) => ({
    ...group,
    places: group.ids
      .map((id) => placeById(id))
      .filter((place): place is WorldPlace => Boolean(place)),
  }));

  /* 캐릭터 창에 보여 줄 것들 */
  const partBadges = describeAvatarParts(avatar.parts);
  const roomFriends = otherMembers(room.state, room.youId);
  /* 👋 친구 창 — 내 친구 · 지금 접속 중 · 받은 초대 (v3.5.4) */
  const myFriends = friends?.friends ?? EMPTY_FRIENDS.friends;
  /* 🧑‍🤝‍🧑 v3.16.0 — 누른 사람이 친구인가·같은 파티인가에 따라 메뉴 글자가 바뀝니다. */
  const memberName = memberTarget?.nickname ?? "";
  const memberIsFriend = Boolean(memberName && myFriends.some((entry) => entry.nickname === memberName));
  const memberSameParty = inSameParty(party, memberName);
  const onlineOthers = (friends?.online ?? EMPTY_FRIENDS.online).filter((entry) => !entry.me);
  const receivedInvites = friends?.invites ?? EMPTY_FRIENDS.invites;
  const onlineFriendCount = myFriends.filter((entry) => entry.online).length;
  const leagueBadge: LeagueBadge | undefined = name ? boards.league.badges[name] : undefined;
  const myCrowns = leagueBadge ? badgeText(leagueBadge) : "";
  const studyTitles = [
    starNickname && name && starNickname === name ? "⭐ 독서실의 우주 대스타" : "",
    boards.study.plates.first.nickname && name && boards.study.plates.first.nickname === name
      ? "📚 독서실의 1인자"
      : "",
  ].filter(Boolean);

  return (
    <div
      className={`taerin-world${ready ? " is-ready" : ""}${typing ? " is-typing" : ""}${
        kbInset ? " is-keyboard" : ""
      }${waveRunning ? " is-battle" : ""}${dockOpen ? " is-dock" : ""}`}
      data-hud={waveRunning ? "battle" : "move"}
      ref={wrapRef}
      style={{ "--tw-kb": `${kbInset}px` } as React.CSSProperties}
    >
      <canvas
        ref={canvasRef}
        className="taerin-world-canvas"
        role="img"
        aria-label="태린이 3D 마을 — 길과 잔디를 걸어 다니고, 건물 문 앞에서 들어가요"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onLostPointerCapture={onLostCapture}
      />

      {/* 3D 위에 띄우는 이름표·말풍선 */}
      <div className="taerin-world-labels">
        {WORLD_PLACES.map((place) => (
          <button
            key={place.id}
            type="button"
            className={`taerin-world-label${place.action.kind === "soon" ? " is-soon" : ""}${
              place.id === "sign" ? " is-sign" : ""
            }`}
            ref={registerLabel(`place:${place.id}`)}
            onClick={() => goToPlace(place)}
            aria-label={`${place.name} — ${place.desc}`}
          >
            <span aria-hidden="true">{place.emoji}</span> {place.name}
          </button>
        ))}

        {CLOUD_SPOTS.map((cloud) => (
          <button
            key={cloud.id}
            type="button"
            className="taerin-world-label is-soon"
            ref={registerLabel(`place:${cloud.id}`)}
            onClick={() => showToast(SOON_MESSAGE)}
            aria-label="예정 구름 — 아직 길이 나지 않았어요"
          >
            <span aria-hidden="true">☁️</span> 예정 구름
          </button>
        ))}

        {(["cat", "dog", "elephant", "gorilla", "santa", "adult", "mulbora"] as const).map((id) => {
          const text = town.bubble(id);
          if (!text) return null;
          return (
            <div key={id} className="taerin-world-bubble" ref={registerLabel(`bubble:${id}`)}>
              {text}
            </div>
          );
        })}

        {/* 내가 한 마디 — 머리 위로 둥실 떠올랐다가 사라집니다 */}
        {say ? (
          <div className="taerin-world-say" ref={registerLabel("chat")} aria-live="polite">
            <span key={say.id} className="taerin-world-say-bubble">
              {say.text}
            </span>
          </div>
        ) : null}

        {hasAvatar ? (
          <button
            type="button"
            className="taerin-world-tag"
            ref={registerLabel("player")}
            onClick={() => openLayer("profile")}
            aria-label={`${name || "내 캐릭터"} 캐릭터 창 열기`}
          >
            <span className="taerin-world-tag-me">나</span>
            <b>{name || "내 캐릭터"}</b>
          </button>
        ) : null}

        {/* 💌 초대 방 친구들 — 이름표와 머리 위 말풍선 */}
        {roomFriends.map((friend) => (
          <button
            key={`tag-${friend.id}`}
            type="button"
            className="taerin-world-friend-tag"
            ref={registerLabel(`friend:${friend.id}`)}
            onClick={() => openMemberMenu(friend.id, friend.nickname)}
            aria-label={`${friend.nickname} 님 — 파티·귓속말·친구`}
          >
            <b>{friend.nickname}</b>
          </button>
        ))}
        {roomFriends.map((friend) => {
          const bubble = friendBubbles[friend.id];
          if (!bubble) return null;
          return (
            <div
              key={`say-${friend.id}`}
              className="taerin-world-say is-friend"
              ref={registerLabel(`friend-say:${friend.id}`)}
            >
              <span key={bubble.key} className="taerin-world-say-bubble is-friend">
                {bubble.text}
              </span>
            </div>
          );
        })}
      </div>

      {/* 위쪽 유리 바 (v3.5.3) — 평상시에는 네 개만 보입니다.
          왼쪽: ← 나가기 + 바로 아래 ☰ ▾(펼치기) / 오른쪽: 🚶 걷기 속도 · 🔊 소리 */}
      <div className="taerin-world-top" data-edit-id="world-top">
        <div className="taerin-world-corner is-left" data-edit-id="world-left">
          {/* 🚪 공통 나가기(v3.5.0 · v3.18.0) — 3D 마을에서 2D 테스트 입구(첫 화면)로 돌아갑니다. */}
          <TaerinExit
            label="← 나가기"
            editId="world-exit"
            onClick={onExitWorld ?? onShowFlat}
            title={home ? "2D 테스트 입구(첫 화면)로 나가기" : "2D 테스트 입구로 나가기"}
          />
          {/* ☰ ▾ — 나가기 바로 아래. 마을의 나머지 기능은 이 메뉴 창 안에 있습니다. */}
          <button
            type="button"
            className={`taerin-world-menu-toggle${menuOpen ? " is-open" : ""}`}
            data-edit-id="world-menu"
            onClick={() => {
              openLayer(menuOpen ? null : "menu");
              hideHint();
            }}
            aria-expanded={menuOpen}
            aria-haspopup="dialog"
            aria-controls="taerin-world-menu"
            aria-label={
              menuOpen ? "마을 메뉴 접기" : "마을 메뉴 펼치기 — 별·2D·초대·방명록·마을 안내"
            }
            title="마을 메뉴"
          >
            <span aria-hidden="true">☰</span>
            <span className="taerin-world-menu-caret" aria-hidden="true">▾</span>
          </button>
        </div>

        <div className="taerin-world-corner is-right" data-edit-id="world-right">
        <div className="taerin-world-bar is-tools" data-edit-id="world-tools">
          {/* 🚶 걷기 속도 — 누를 때마다 1 → 2 → 3 → 4 → 5단계 */}
          <button
            type="button"
            className={`taerin-world-speed is-step-${walkStep}${runNow > 0.5 ? " is-run" : ""}`}
            data-edit-id="world-speed"
            data-run={runNow > 0.5 ? 1 : 0}
            onClick={() => {
              const next = nextWalkStep(walkStep);
              setWalkStep(next);
              const option = walkSpeedOption(next);
              hideHint();
              showToast(`🚶 걷기 속도 ${option.label} · ${option.name} — 계속 걸으면 자동으로 달려요`);
            }}
            aria-label={
              runNow > 0.5
                ? `지금 달리기 중(자동) — 계속 누르고 있으면 최고 ${RUN_SPEED}m/s`
                : `걷기 속도 ${walkOption.label}(${walkOption.name}) — 누르면 ${walkSpeedOption(nextWalkStep(walkStep)).label}로 바뀝니다. 계속 걸으면 자동 달리기`
            }
            title={runNow > 0.5 ? "달리기 중(자동)" : `걷기 속도 ${walkOption.label} · 자동 달리기`}
          >
            <span aria-hidden="true">{runNow > 0.5 ? "🏃" : "🚶"}</span>
            <b>{runNow > 0.5 ? "달리기" : walkOption.label}</b>
            <span className="taerin-world-speed-dots" aria-hidden="true">
              {WALK_SPEED_STEPS.map((dot) => (
                <i key={dot.step} className={dot.step <= walkStep ? "is-on" : ""} />
              ))}
            </span>
          </button>
          {/* 🔊 배경음악·발자국·비·바람 음량 — 누르면 0~100% 판 */}
          <button
            type="button"
            className={`taerin-glass-btn is-icon${panel === "sound" ? " is-live" : ""}`}
            data-edit-id="world-sound"
            onClick={() => openLayer(panel === "sound" ? null : "sound")}
            aria-pressed={panel === "sound"}
            aria-haspopup="dialog"
            aria-label={`마을 소리 음량 ${volumeLabel(worldVolume)}${worldMuted ? " (음소거)" : ""} — 눌러서 조절`}
            title="배경음악·소리 볼륨"
          >
            {worldMuted || worldVolume === 0 ? "🔇" : "🔊"}
          </button>
        </div>

        {/* 🌐 채널 (v3.9.9) — `1채널 (3/10명)`. 누르면 채널 목록이 뜨고 바로 옮겨 갑니다.
            속도·음량 줄 **아래**, 미니맵 **위**에 세로로 쌓아 다른 버튼과 겹치지 않습니다.
            🐞 v3.14.1 — 아바타가 없는 손님도 1채널에 들어가므로 배지를 늘 보여 줍니다. */}
        {!inviteCode ? (
          <TaerinChannelBadge
            className="is-world"
            channel={room.state?.channel ?? channelSeat?.channel ?? 0}
            memberCount={room.state?.member_count ?? 0}
            loadChannels={fetchChannels}
            onPick={changeChannel}
          />
        ) : null}

        {/* 🗺️ 미니맵 — 평상시에는 작은 알약만(하늘을 비웁니다). 누르면 지도가 펼쳐지고 다시 누르면 접힙니다. */}
        <button
          type="button"
          className={`taerin-world-mini-toggle${miniOpen ? " is-open" : ""}`}
          data-edit-id="world-minimap"
          onClick={() => {
            openLayer(miniOpen ? null : "mini");
            hideHint();
          }}
          aria-expanded={miniOpen}
          aria-controls="taerin-world-minimap"
          aria-label={miniOpen ? "미니맵 접기" : "미니맵 펼치기"}
          title="미니맵"
        >
          <span aria-hidden="true">🗺️</span> 미니맵
          <span className="taerin-world-mini-caret" aria-hidden="true">
            {miniOpen ? "▴" : "▾"}
          </span>
        </button>

        {miniOpen ? (
          <div className="taerin-world-mini">
            <button
              type="button"
              id="taerin-world-minimap"
              className={`taerin-world-minimap${mapOpen ? " is-open" : ""}`}
              onClick={() => {
                setMapPick(null);
                openLayer("map");
                hideHint();
              }}
              aria-label="큰 마을 지도 열기"
              aria-haspopup="dialog"
              title="한 번 더 누르면 큰 지도가 열려요"
            >
              <TaerinMapBoard compact dotRef={(element) => { miniDotRef.current = element; }} label="미니맵" />
              <span className="taerin-world-minimap-hint" aria-hidden="true">
                <span aria-hidden="true">🗺️</span> 크게 보기
              </span>
            </button>
            <button
              type="button"
              className="taerin-world-mini-close"
              onClick={() => setMiniOpen(false)}
              aria-label="미니맵 접기"
              title="미니맵 접기"
            >
              ✕
            </button>
          </div>
        ) : null}
        </div>
      </div>

      {/* ☰ ▾ 마을 메뉴 (v3.5.3) — 뒷배경을 어둡게 물리고 앞쪽으로 펼쳐지는 2열 패널 */}
      {menuOpen ? (
        <div
          className="taerin-world-menu-wrap"
          onClick={(event) => {
            if (event.target === event.currentTarget) setMenuOpen(false);
          }}
        >
          <div
            className="taerin-world-menu"
            id="taerin-world-menu"
            role="dialog"
            aria-modal="true"
            aria-label="마을 메뉴"
          >
            <header className="taerin-world-menu-head">
              <div className="taerin-world-menu-title">
                <h2>☰ 마을 메뉴</h2>
                <p>
                  {name ? `${name} 님` : "둘러보는 중"} · <TaerinVersionBadge className="is-menu" />
                </p>
              </div>
              <button
                type="button"
                className="taerin-world-menu-close"
                onClick={() => setMenuOpen(false)}
                aria-label="메뉴 닫기"
              >
                ✕
              </button>
            </header>
            <div className="taerin-world-menu-grid">
              <button
                type="button"
                className="taerin-world-menu-item"
                onClick={() => menuGo(() => openLayer("wallet"))}
                aria-label={`내 별 ${walletState.wallet?.stars ?? 0}개 · 출석부 열기`}
              >
                <span className="taerin-world-menu-emoji" aria-hidden="true">⭐</span>
                <span className="taerin-world-menu-text">
                  <b>내 별 {walletState.wallet?.stars ?? 0}개</b>
                  <em>출석부 · 상점</em>
                </span>
              </button>
              <button
                type="button"
                className={`taerin-world-menu-item taerin-world-menu-heart${heartWallet?.can_merge ? " is-ready" : ""}`}
                onClick={() => {
                  if (heartWallet?.can_merge) void mergeHeartNow();
                  else showToast(heartLine(heartWallet?.hearts ?? 0));
                }}
                aria-label={`하트 ${clampHearts(heartWallet?.hearts ?? 0)}개 · 친구 별 ${heartWallet?.friendship_stars ?? 0}개`}
              >
                <span className="taerin-world-menu-emoji" aria-hidden="true">💗</span>
                <span className="taerin-world-menu-text">
                  <b>하트 {clampHearts(heartWallet?.hearts ?? 0)}/10 · ⭐ 친구 별 {heartWallet?.friendship_stars ?? 0}</b>
                  <em>{heartWallet?.can_merge ? "[합치기] ⭐ 친구 별 만들기" : "10개 모으면 합치기"}</em>
                </span>
              </button>
              <button
                type="button"
                className="taerin-world-menu-item"
                onClick={() => menuGo(onShowFlat)}
              >
                <span className="taerin-world-menu-emoji" aria-hidden="true">🗺️</span>
                <span className="taerin-world-menu-text">
                  <b>2D 보기</b>
                  <em>목록 · 테스트 화면</em>
                </span>
              </button>
              <div className="taerin-world-menu-item is-info" role="note">
                <span className="taerin-world-menu-emoji" aria-hidden="true">🏷️</span>
                <span className="taerin-world-menu-text">
                  <b>버전 {TAERIN_VERSION}</b>
                  <em>새로고침 확인</em>
                </span>
              </div>
              <button
                type="button"
                className="taerin-world-menu-item"
                onClick={() =>
                  menuGo(() => {
                    // ⭐ v3.7.0 — 상단 습격 타이머를 누르지 않아도 교환소로 바로.
                    setDefenseTab("shop");
                    openLayer("defense");
                  })
                }
                aria-label="검은별 교환소 열기 — 변신 물약·무기·갑옷·희귀 가구"
              >
                <span className="taerin-world-menu-emoji" aria-hidden="true">⭐</span>
                <span className="taerin-world-menu-text">
                  <b>교환소</b>
                  <em>검은별로 변신·무기·갑옷</em>
                </span>
              </button>
              <button
                type="button"
                className="taerin-world-menu-item"
                onClick={() => menuGo(() => void share())}
              >
                <span className="taerin-world-menu-emoji" aria-hidden="true">🔗</span>
                <span className="taerin-world-menu-text">
                  <b>초대 링크</b>
                  <em>친구에게 복사해 보내기</em>
                </span>
              </button>
              <button
                type="button"
                className="taerin-world-menu-item"
                onClick={() => menuGo(() => void openInvite())}
              >
                <span className="taerin-world-menu-emoji" aria-hidden="true">💌</span>
                <span className="taerin-world-menu-text">
                  <b>친구 초대 방</b>
                  <em>
                    {room.status === "joined"
                      ? `함께 걷는 중 ${room.state?.member_count ?? 1}명`
                      : onlineFriendCount > 0
                        ? `접속 중인 친구 ${onlineFriendCount}명 · 바로 초대`
                        : "닉네임 친구 · 🤝 파티 맺기"}
                  </em>
                </span>
                {onlineFriendCount > 0 ? (
                  <b className="taerin-world-menu-count">{onlineFriendCount}</b>
                ) : null}
              </button>
              <button
                type="button"
                className="taerin-world-menu-item"
                onClick={() => menuGo(() => openLayer("mail"))}
                aria-label={unread ? `방명록 · 우체통 · 새 편지 ${unread}통` : "방명록 · 우체통"}
              >
                <span className="taerin-world-menu-emoji" aria-hidden="true">📮</span>
                <span className="taerin-world-menu-text">
                  <b>방명록 · 우체통</b>
                  <em>{unread ? `새 편지 ${unread}통` : "편지 · 선물 확인"}</em>
                </span>
                {unread ? <b className="taerin-world-menu-count">{unread}</b> : null}
              </button>
              <button
                type="button"
                className="taerin-world-menu-item"
                onClick={() => menuGo(() => openLayer("sheet"))}
                aria-haspopup="dialog"
              >
                <span className="taerin-world-menu-emoji" aria-hidden="true">☰</span>
                <span className="taerin-world-menu-text">
                  <b>마을 안내</b>
                  <em>구역 · 건물 · 퀘스트</em>
                </span>
              </button>
              <button
                type="button"
                className="taerin-world-menu-item"
                onClick={() => menuGo(() => openLayer("league"))}
                aria-haspopup="dialog"
              >
                <span className="taerin-world-menu-emoji" aria-hidden="true">👑</span>
                <span className="taerin-world-menu-text">
                  <b>왕관 리그</b>
                  <em>이번 주 왕 · 태린</em>
                </span>
              </button>
              <button
                type="button"
                className="taerin-world-menu-item"
                onClick={() =>
                  menuGo(() => {
                    worldRef.current?.resetOrbit();
                    showToast("🧭 시점을 처음으로 돌렸어요");
                  })
                }
              >
                <span className="taerin-world-menu-emoji" aria-hidden="true">🧭</span>
                <span className="taerin-world-menu-text">
                  <b>시점 처음으로</b>
                  <em>카메라를 캐릭터 뒤로</em>
                </span>
              </button>
              {hasAvatar ? (
                <button
                  type="button"
                  className="taerin-world-menu-item"
                  onClick={() => menuGo(() => openLayer("profile"))}
                  aria-haspopup="dialog"
                >
                  <span className="taerin-world-menu-emoji" aria-hidden="true">🧑‍🎨</span>
                  <span className="taerin-world-menu-text">
                    <b>내 캐릭터</b>
                    <em>꾸민 모습 보기</em>
                  </span>
                </button>
              ) : null}
              {adminUnlocked ? (
                <button
                  type="button"
                  className="taerin-world-menu-item is-admin"
                  onClick={() => menuGo(() => openLayer("stats"))}
                  aria-label="방문자 통계 보기 (관리자)"
                  aria-haspopup="dialog"
                >
                  <span className="taerin-world-menu-emoji" aria-hidden="true">📊</span>
                  <span className="taerin-world-menu-text">
                    <b>방문자 통계</b>
                    <em>관리자 전용</em>
                  </span>
                </button>
              ) : null}
              {adminUnlocked ? (
                <button
                  type="button"
                  className="taerin-world-menu-item is-admin"
                  onClick={() => menuGo(() => openLayer("admin"))}
                  aria-label="마을 관리실 열기 (관리자)"
                  aria-haspopup="dialog"
                >
                  <span className="taerin-world-menu-emoji" aria-hidden="true">🛡️</span>
                  <span className="taerin-world-menu-text">
                    <b>마을 관리실</b>
                    <em>관리자 전용</em>
                  </span>
                </button>
              ) : null}
            </div>
            <p className="taerin-world-menu-note">
              바깥을 누르거나 <b>Esc</b>, 다시 <b>☰ ▾</b> 를 누르면 닫혀요.
            </p>
          </div>
        </div>
      ) : null}

      {/* 🛡️ 10분 웨이브 — 보호막이면 평화, 아니면 다음 습격까지. 누르면 마을 방어 창 */}
      <button
        type="button"
        ref={defenseBadgeRef}
        className={`taerin-world-defense${defense.shield.active ? " is-peace" : ""}`}
        data-edit-id="world-defense"
        onClick={() => {
          hideHint();
          openLayer("defense");
        }}
        aria-label={`${defense.badge} — 마을 방어 창 열기`}
        title="마을 방어 — 방어선 · 소굴 토벌 · 검은별 교환소"
      >
        {defense.badge}
      </button>

      {/* ✨ 변신 남은 시간 — 10분 변신 중일 때만 */}
      <span className="taerin-world-defense taerin-world-transform" ref={transformPillRef} hidden aria-live="off">
        ✨ 변신
      </span>

      {/* 🏰 v3.15.0 — 마을 습격 HUD. 무기·방어구·휘두르기·HP/공격력/방어력은 **마을에서 없앴습니다**.
          방어는 오직 방어 타워(1~5단계)가 합니다 — 남은 몬스터·타워가 막은 수·남은 시간만 보여 줍니다. */}
      {raidHud.active ? (
        <div className="taerin-world-hunt is-tower" role="status" aria-live="polite">
          <span className="taerin-world-hunt-tag">🏰 방어 타워</span>
          <b>남은 몬스터 {raidHud.alive}마리</b>
          <em>
            타워가 막은 {raidHud.kills} · {raidHud.left}초
          </em>
        </div>
      ) : null}

      {/* ⚔️ v3.17.0 — **소굴 토벌 전용 HUD** — 우두머리 HP·남은 시간과 [내려베기]·[총공격].
          평화로운 마을에서는 이 패널이 아예 없습니다(사용자 확정 HUD 원칙 그대로). */}
      {lairHud ? (
        <div className="taerin-world-lair" role="status" aria-label="소굴 토벌" data-lair-hp={Math.round(lairHud.hp)}>
          <div className="taerin-world-lair-card">
            <b>🕳️ {lairHud.name}</b>
            <span className="taerin-world-lair-bar" aria-hidden="true">
              <i style={{ width: `${Math.max(0, Math.min(100, Math.round((lairHud.hp / Math.max(1, lairHud.maxHp)) * 100)))}%` }} />
            </span>
            <em>
              HP {Math.max(0, Math.ceil(lairHud.hp))}/{lairHud.maxHp} · {lairHud.left}초 · 내 한 방 ⚔️{lairHud.attack}
            </em>
          </div>
          <div className="taerin-world-lair-actions">
            <button
              type="button"
              className="taerin-world-lair-blast"
              onClick={lairAllOut}
              disabled={lairBlast > 0}
              aria-label="총공격 — 히어로와 방어타워가 함께 때립니다"
            >
              💥 총공격
              <em>{lairBlast > 0 ? `${Math.ceil(lairBlast)}초` : "준비"}</em>
            </button>
            <button
              type="button"
              className="taerin-world-lair-hit"
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture?.(event.pointerId);
                startLairHold();
              }}
              onPointerUp={stopLairHold}
              onPointerLeave={stopLairHold}
              onPointerCancel={stopLairHold}
              onLostPointerCapture={stopLairHold}
              onContextMenu={(event) => event.preventDefault()}
              aria-label="내려베기 — 누르고 있으면 계속 칩니다"
            >
              <span aria-hidden="true">⚔️</span>
              내려베기
            </button>
          </div>
        </div>
      ) : null}

      {/* 🏰 타워 근처로 걸어오면 `[방어 타워 강화]` 버튼이 나타납니다(타워를 눌러도 열립니다). */}
      {towerNear || raidHud.active ? (
        <button
          type="button"
          className="taerin-world-tower"
          onClick={() => {
            hideHint();
            setTowerSheetOpen(true);
          }}
          aria-label={`방어 타워 강화 — 지금 ${towerProgress.level}단계`}
          title="방어 타워 강화"
        >
          <span aria-hidden="true">🏰</span>
          방어 타워 강화
          <em>{towerProgress.level}단계</em>
        </button>
      ) : null}

      <TaerinDamagePops pops={pops} className="is-world" />
      <TaerinFaint show={hasAvatar && battleFaint} where="마을 입구" />

      {/* 🚨 긴급 속보 — 웨이브·돌파·히어로 각성 때 상단에 뉴스 속보처럼 */}
      {news ? (
        <div className={`taerin-breaking is-${news.kind}`} role="status" aria-live="polite" data-stamp={news.stamp}>
          <span className="taerin-breaking-tag">
            <span aria-hidden="true">🚨</span> [긴급 속보]
          </span>
          <span className="taerin-breaking-text">{news.text}</span>
        </div>
      ) : null}

      {/* 🔒 받은 귓속말 — 분홍 카드로 잠깐 떠서 둘에게만 보입니다. 누르면 바로 답장 모드. */}
      {whisperAlert ? (
        <button
          type="button"
          className="taerin-whisper-alert"
          onClick={() => replyWhisper(whisperAlert.from)}
          aria-label={`${whisperAlert.from} 님의 귓속말 — 눌러서 답장`}
          data-whisper-from={whisperAlert.from}
        >
          <span className="taerin-whisper-alert-tag">🔒 {whisperAlert.from}님의 귓속말</span>
          <span className="taerin-whisper-alert-text">{whisperAlert.text}</span>
          <em>눌러서 답장</em>
        </button>
      ) : null}

      {/* 🦸 각성 컷인 — 1.4초 만화풍. 누르면 바로 건너뜁니다 */}
      {heroCutIn ? (
        <div
          className="taerin-cutin"
          role="button"
          tabIndex={0}
          aria-label={`${heroCutIn.hero.name} 각성 컷인 — 눌러서 건너뛰기`}
          onClick={dismissCutIn}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " " || event.key === "Escape") dismissCutIn();
          }}
        >
          <div
            className="taerin-cutin-card"
            style={{
              ["--hero-color" as string]: heroCutIn.hero.color,
              ["--hero-accent" as string]: heroCutIn.hero.accent,
            }}
          >
            <span className="taerin-cutin-rays" aria-hidden="true" />
            <span className="taerin-cutin-tag">🦸 각성!</span>
            <span className="taerin-cutin-face" aria-hidden="true">
              {heroCutIn.hero.emoji}
            </span>
            <b className="taerin-cutin-name">{heroCutIn.hero.name}</b>
            <em className="taerin-cutin-skill">
              {heroCutIn.hero.skill.emoji} {heroCutIn.hero.skill.name}
            </em>
            <p className="taerin-cutin-quote">“{heroCutIn.hero.quote}”</p>
            <span className="taerin-cutin-skip">눌러서 건너뛰기</span>
          </div>
        </div>
      ) : null}

      {/* 🕕 지금 시각 · 날씨 배지 — 누르면 맑음·바람·비, 새벽·낮·노을·밤을 미리 봅니다 */}
      <TaerinSkyBadge
        open={panel === "sky"}
        onOpenChange={(next) => openLayer(next ? "sky" : null)}
        onSky={handleSky}
      />

      {/* 🔊 전체 음량 판 — 0~100% + 음소거 */}
      {panel === "sound" ? (
        <TaerinVolumePanel
          volume={worldVolume}
          muted={worldMuted}
          onChange={(value) => setWorldVolume(value)}
          onToggleMute={() => setWorldMuted((muted) => !muted)}
        />
      ) : null}

      <p data-edit-id="world-hint" className={`taerin-world-hint${hintVisible && !nearDoor && !chatOpen && !typing && hasAvatar ? " is-shown" : ""}`} aria-hidden={!hintVisible}>
        밀면 둘러보기 · 두 손가락으로 벌리면 클로즈업 · 길을 누르면 걸어가기
      </p>

      {/* 아직 아바타가 없는 신규 방문자 — 길은 그대로 구경하고, 만들면 내 캐릭터가 섭니다 */}
      {!hasAvatar && !nearDoor && !chatOpen && !typing ? (
        <div className="taerin-world-guest" role="region" aria-label="아바타 만들기 안내">
          {inviteCode && roomCode ? (
            <p className="taerin-world-guest-invite">
              💌 친구가 <b>{roomCode}</b> 방으로 초대했어요 — 아바타를 만들면 바로 들어가요
            </p>
          ) : null}
          <p>
            ✨ 아바타를 만들면 이 길에 <b>내 캐릭터</b>가 서서 걸어요
          </p>
          <button type="button" onClick={goMakeAvatar}>
            내 아바타 만들기 / 불러오기
          </button>
        </div>
      ) : null}

      {/* 문 앞 안내 — 직접 걸어가서 들어가기 */}
      {nearDoor && !chatOpen && !typing ? (
        <button
          type="button"
          className="taerin-world-door"
          onClick={() => goToPlace(nearDoor)}
          aria-label={`${nearDoor.name} 들어가기`}
        >
          <span className="taerin-world-door-emoji" aria-hidden="true">
            {nearDoor.emoji}
          </span>
          <span className="taerin-world-door-text">
            <b>{nearDoor.name}</b>
            <em>{nearDoor.desc}</em>
          </span>
          <span className="taerin-world-door-go" aria-hidden="true">
            들어가기 →
          </span>
        </button>
      ) : null}

      {/* 한마디 — 하단 독 바로 위에 늘 떠 있는 슬림 입력창 (버튼을 따로 누르지 않아도 바로 탭) */}
      <div
        className={`taerin-world-chatbar${chatOpen ? " is-open" : ""}${hasAvatar ? "" : " is-guest"}`}
        data-edit-id="world-chat"
        role="group"
        aria-label="한마디"
        onClick={() => {
          if (!hasAvatar) needAvatar();
        }}
      >
        {hasAvatar && chatOpen ? (
          <TaerinChatChannels
            channel={chatChannel}
            onChannel={(next) => {
              setChatChannel(next);
              if (next === "whisper" && !chatTarget && myFriends[0]) setChatTarget(myFriends[0].nickname);
            }}
            target={chatTarget}
            onTarget={setChatTarget}
            targets={whisperTargets(chatOnline, myFriends, name)}
            messages={chatMessages}
            me={name}
            partyReady={Boolean(chatSeat())}
            partyPlace={room.state?.place ?? ""}
            busy={chatBusy}
            onReply={replyWhisper}
          />
        ) : null}
        {hasAvatar && chatOpen ? (
          <div className="taerin-world-chat-chips">
            {/* 🪑 v3.9.7 — 상시 '서기·앉기·눕기' 칩은 기본 화면에서 뻤습니다.
                앉기는 의자 가까이 갔을 때만 뜨는 공통 칩(`TaerinSeatChip`)이 맡습니다. */}
            {POSE_CHIPS.filter((pose) => pose.id === "hug").map((pose) => (
              <button
                key={pose.id}
                type="button"
                className={poseNow === pose.id ? "is-on" : ""}
                onClick={() => choosePose(pose.id)}
                aria-label={`${pose.label} 자세`}
              >
                <span aria-hidden="true">{pose.emoji}</span> {pose.short}
              </button>
            ))}
            {EMOTES.map((emote) => (
              <button
                key={emote.id}
                type="button"
                onClick={() => runEmote(emote)}
                aria-label={`${emote.label} 동작 (/${emote.label})`}
              >
                <span aria-hidden="true">{emote.emoji}</span> {emote.short}
              </button>
            ))}
          </div>
        ) : null}
        <form
          className="taerin-world-chat-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!hasAvatar) {
              needAvatar();
              return;
            }
            sendChat();
          }}
        >
          <button
            type="button"
            className={`taerin-world-chat-more${chatOpen ? " is-open" : ""}`}
            onClick={() => {
              if (!hasAvatar) {
                needAvatar();
                return;
              }
              openLayer(chatOpen ? null : "chat");
              hideHint();
            }}
            aria-expanded={chatOpen}
            aria-label={chatOpen ? "동작 칩 접기" : "동작 칩 펼치기 — 인사·춤"}
            title="동작 칩"
          >
            😊
          </button>
          <input
            ref={inputRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onFocus={() => setTyping(true)}
            onBlur={() => setTyping(false)}
            readOnly={!hasAvatar}
            placeholder={
              !hasAvatar
                ? "아바타를 만들면 한마디 할 수 있어요"
                : chatChannel === "whisper"
                  ? chatTarget
                    ? `🤫 ${chatTarget} 님에게 귓속말… (동작은 /인사 /춤)`
                    : "🤫 귓속말할 상대를 고르고 한마디…"
                  : chatChannel === "party"
                    ? "🎉 같은 방 친구에게 한마디… (동작은 /인사 /춤)"
                    : "🌍 마을 모두에게 한마디… (동작은 /인사 /춤)"
            }
            aria-label={hasAvatar ? "한마디 입력" : "한마디 입력 — 아바타를 먼저 만들어요"}
            aria-disabled={!hasAvatar}
            maxLength={60}
            enterKeyHint="send"
          />
          <button type="submit" className="taerin-world-chat-send" aria-label="보내기" title="보내기">
            ↑
          </button>
        </form>

        {/* 💬 v3.16.0 — 방금 보내거나 받은 말을 **입력창 바로 위에 3초** (접어도 펼쳐도 같은 자리) */}
        {chatPeek ? (
          <div
            key={chatPeek.key}
            className={`taerin-chat-peek${chatPeek.mine ? " is-mine" : ""}${
              !chatOpen && !typing ? " is-docked" : ""
            }${!chatOpen && !typing && dockOpen ? " is-dock-open" : ""}`}
            role="status"
            aria-live="polite"
          >
            <b>{chatPeek.mine ? "나" : chatPeek.who}</b>
            <span>{chatPeek.text}</span>
          </div>
        ) : null}
      </div>

      {/* 👥 친구 (v3.6.0) — ☰ 메뉴를 거치지 않고 조이스틱 **바로 위**에서 한 번에 */}
      {hasAvatar && !chatOpen && !typing ? (
        <button
          type="button"
          className={`taerin-world-friends-btn${nearDoor ? " is-lifted" : ""}`}
          data-edit-id="world-friends"
          onClick={() => {
            openLayer("friends");
            hideHint();
            void refreshFriends();
          }}
          aria-label="친구 창 열기 — 접속·우정 파워·방/집 초대·귓속말"
          title="친구"
        >
          <span aria-hidden="true">👥</span> 친구
          {onlineFriendCount > 0 ? <b className="taerin-world-friends-count">{onlineFriendCount}</b> : null}
          {party && party.member_count > 0 ? (
            <b className="taerin-world-friends-count is-party" title={`파티 ${party.member_count}/${party.max_members}명 · 코드 ${party.code}`}>
              🤝{party.member_count}
            </b>
          ) : null}
          {(() => {
            const best = bestPresentBonus(myFriends);
            return best.power > 0 ? <em className="taerin-world-friends-power">{friendshipText({ power: best.power })}</em> : null;
          })()}
        </button>
      ) : null}

      {/* 아래 왼쪽 조이스틱 — 카메라가 보는 방향으로 걷기 (하단 채팅창·카드 위로 비켜섭니다) */}
      {hasAvatar && !chatOpen && !typing ? (
        <WorldJoystick
          editId="world-joystick"
          lifted={Boolean(nearDoor)}
          onMove={(right, forward) => {
            worldRef.current?.setMoveIntent(right, forward);
          }}
        />
      ) : null}

      {/* 🌐 공용 채널에서는 위쪽 채널 알약이 같은 정보를 보여 주므로 이 칩은 숨깁니다
          (초대 링크로 들어온 방에서만 "함께 걷는 중 n/8" 로 남깁니다). */}
      {inviteCode && (room.status === "joined" || roomCode) && !inviteOpen && !chatOpen ? (
        <button
          type="button"
          className="taerin-world-room-chip"
          onClick={() => openLayer("invite")}
          aria-label="친구들과 함께 걷는 중 — 방 보기"
        >
          <span aria-hidden="true">💌</span>
          {room.status === "joined" ? (
            <>
              함께 걷는 중 <b>{room.state?.member_count ?? 1}/{WORLD_MAX_MEMBERS}</b>
            </>
          ) : (
            <>
              초대받은 방 <b>{roomCode}</b>
            </>
          )}
        </button>
      ) : null}

      {/* 🏠 장소 바로가기 (v3.5.3) — 평상시에는 채팅창 바로 위의 작은 토글만, 누르면 5칸 독이 펼쳐집니다.
          v3.9.9 — 채팅을 펼쳐 입력하는 동안은 채팅창이 위로 자라므로 토글을 숨깁니다(겹침 0).
          (친구 버튼도 같은 규칙으로 채팅 중에는 숨겨집니다.) */}
      {!chatOpen && !typing ? (
      <button
        type="button"
        className={`taerin-world-dock-toggle${dockOpen ? " is-open" : ""}`}
        data-edit-id="world-places"
        onClick={() => {
          openLayer(dockOpen ? null : "dock");
          hideHint();
        }}
        aria-expanded={dockOpen}
        aria-controls="taerin-world-dock"
        aria-label={dockOpen ? "장소 바로가기 접기" : "장소 바로가기 펼치기 — 내 집·휴게실·학교·독서실·아바타"}
        title="장소 바로가기"
      >
        <span aria-hidden="true">🏠</span> 장소
        <span className="taerin-world-dock-caret" aria-hidden="true">
          {dockOpen ? "▴" : "▾"}
        </span>
      </button>
      ) : null}
      {dockOpen ? (
        <nav className="taerin-world-dock" id="taerin-world-dock" aria-label="바로 가기" data-edit-id="world-dock">
          {DOCK.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={() => {
                navigatingRef.current = true;
              }}
            >
              <span aria-hidden="true">{item.emoji}</span>
              <b>{item.label}</b>
            </a>
          ))}
        </nav>
      ) : null}

      {sheetOpen ? (
        <div
          className="taerin-world-sheet-wrap"
          role="dialog"
          aria-modal="true"
          aria-label="동네 구역 전체 목록"
          onClick={(event) => {
            if (event.target === event.currentTarget) setSheetOpen(false);
          }}
        >
          <div className="taerin-world-sheet">
            <header className="taerin-world-sheet-head">
              <h2>🗺️ 마을 안내</h2>
              <button type="button" onClick={() => setSheetOpen(false)} aria-label="목록 닫기">
                ✕
              </button>
            </header>
            <p className="taerin-world-sheet-lede">
              길 위의 건물을 눌러도 들어갈 수 있어요. 어디로 갈까요?
            </p>
            {sheetPlaces.map((group) => (
              <section key={group.title} className="taerin-world-sheet-group">
                <h3>
                  {group.title} <small>{group.note}</small>
                </h3>
                <ul>
                  {group.places.map((place) => (
                    <li key={place.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSheetOpen(false);
                          goToPlace(place);
                        }}
                      >
                        <span className="taerin-world-sheet-emoji" aria-hidden="true">
                          {place.emoji}
                        </span>
                        <span className="taerin-world-sheet-text">
                          <b>{place.name}</b>
                          <em>{place.desc}</em>
                        </span>
                        <span className="taerin-world-sheet-go" aria-hidden="true">
                          →
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            <p className="taerin-world-sheet-note">
              ☁️ 위쪽 하늘의 예정 구름 자리에는 새 놀이가 곧 자리 잡아요.
            </p>
          </div>
        </div>
      ) : null}

      {leagueOpen ? (
        <div
          className="taerin-world-sheet-wrap"
          role="dialog"
          aria-modal="true"
          aria-label="이번 주 왕관 리그"
          onClick={(event) => {
            if (event.target === event.currentTarget) setLeagueOpen(false);
          }}
        >
          <div className="taerin-world-sheet">
            <header className="taerin-world-sheet-head">
              <h2>👑 이번 주 왕관 리그</h2>
              <button type="button" onClick={() => setLeagueOpen(false)} aria-label="리그 닫기">
                ✕
              </button>
            </header>
            <TaerinLeagueBoard league={boards.league} />
          </div>
        </div>
      ) : null}

      {statsOpen ? <TaerinStatsPanel onClose={() => setStatsOpen(false)} /> : null}
      <TaerinAdminPanel
        open={adminOpen}
        pass={recallAdminPass()}
        onClose={() => setAdminOpen(false)}
      />

      {mapOpen ? (
        <div
          className="taerin-world-sheet-wrap"
          role="dialog"
          aria-modal="true"
          aria-label="마을 전체 지도"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setMapOpen(false);
              setMapPick(null);
            }
          }}
        >
          <div className="taerin-world-sheet taerin-world-map-sheet">
            <header className="taerin-world-sheet-head">
              <h2>🗺️ 마을 전체 지도</h2>
              <button
                type="button"
                onClick={() => {
                  setMapOpen(false);
                  setMapPick(null);
                }}
                aria-label="지도 닫기"
              >
                ✕
              </button>
            </header>
            <p className="taerin-world-sheet-lede">
              건물을 누르면 바로 앞으로 걸어가거나 들어갈 수 있어요. 내 점이 지금 내 자리예요.
            </p>
            <TaerinMapBoard
              pickedId={mapPick?.id ?? null}
              onPick={(place) => {
                setMapPick(place);
                playTownSound("sparkle");
              }}
              dotRef={(element) => { bigDotRef.current = element; }}
              label="마을 전체 지도"
              className="taerin-world-map-board"
            />
            {mapPick ? (
              <div className="taerin-world-map-pick" role="group" aria-label={`${mapPick.name}에서 할 일`}>
                <div className="taerin-world-map-pick-info">
                  <span aria-hidden="true">{mapPick.emoji}</span>
                  <div>
                    <b>{mapPick.name}</b>
                    <em>{mapPick.desc}</em>
                  </div>
                </div>
                <div className="taerin-world-map-pick-actions">
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => {
                      setMapOpen(false);
                      setMapPick(null);
                      walkToPlace(mapPick);
                    }}
                  >
                    🚶 걸어가기
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setMapOpen(false);
                      setMapPick(null);
                      goToPlace(mapPick);
                    }}
                  >
                    들어가기 →
                  </button>
                </div>
              </div>
            ) : (
              <p className="taerin-world-sheet-note">
                ⇢ 건물을 누르면 여기에 "걸어가기 · 들어가기" 버튼이 나타나요.
              </p>
            )}
          </div>
        </div>
      ) : null}

      {/* ⭐ 별·출석부 · 📮 우체통 */}
      <TaerinAttendanceSheet
        open={walletOpen}
        onClose={() => setWalletOpen(false)}
        identity={walletState.identity}
        wallet={walletState.wallet}
        onWallet={setCachedWallet}
        onNeedAvatar={() => {
          setWalletOpen(false);
          needAvatar();
        }}
        onOpenHome={() => {
          setWalletOpen(false);
          navigatingRef.current = true;
          window.location.hash = "#/taerin-home";
        }}
      />

      <TaerinMailbox
        open={mailOpen}
        onClose={() => {
          setMailOpen(false);
          void walletState.refresh();
        }}
        identity={walletState.identity}
        wallet={walletState.wallet}
        onWallet={setCachedWallet}
        onUnread={setUnread}
        onNeedAvatar={() => {
          setMailOpen(false);
          needAvatar();
        }}
      />

      {/* 아바타가 없을 때 — 먼저 만들도록 안내 */}
      {guestPromptOpen ? (
        <div
          className="taerin-world-sheet-wrap"
          role="dialog"
          aria-modal="true"
          aria-label="아바타를 먼저 만들어요"
          onClick={(event) => {
            if (event.target === event.currentTarget) setGuestPromptOpen(false);
          }}
        >
          <div className="taerin-world-sheet taerin-guest-prompt">
            <header className="taerin-world-sheet-head">
              <h2>✨ 먼저 내 아바타를 만들어요</h2>
              <button type="button" onClick={() => setGuestPromptOpen(false)} aria-label="닫기">
                ✕
              </button>
            </header>
            <p className="taerin-world-sheet-lede">
              닉네임과 나만의 비밀번호(<b>접속 키</b>)로 만들면, 이 길에 내 캐릭터가 서서 걷고
              이야기할 수 있어요. 다른 기기에서도 같은 이름 + 접속 키로 불러옵니다.
            </p>
            <ul className="taerin-guest-steps">
              <li>🧑‍🎨 캐릭터 꾸미기</li>
              <li>🔑 닉네임 + 접속 키</li>
              <li>🚶 마을 길에서 걷고 인사하기</li>
            </ul>
            <div className="taerin-gate-actions">
              <button type="button" className="btn btn--ghost" onClick={() => setGuestPromptOpen(false)}>
                둘러볼게요
              </button>
              <button type="button" className="btn btn--primary" onClick={goMakeAvatar}>
                ✨ 아바타 만들기 / 불러오기
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 캐릭터 창 — 내가 어떻게 꾸몄는지 한눈에 */}
      {profileOpen ? (
        <div
          className="taerin-world-sheet-wrap"
          role="dialog"
          aria-modal="true"
          aria-label="내 캐릭터"
          onClick={(event) => {
            if (event.target === event.currentTarget) setProfileOpen(false);
          }}
        >
          <div className="taerin-world-sheet taerin-profile">
            <header className="taerin-world-sheet-head">
              <h2>🧑‍🎨 내 캐릭터</h2>
              <button type="button" onClick={() => setProfileOpen(false)} aria-label="캐릭터 창 닫기">
                ✕
              </button>
            </header>

            <div className="taerin-profile-hero">
              <div className="taerin-profile-art-wrap">
                {/* 🧑‍🎨 v3.13.0 — 옛 2D 그림 대신 **마을과 같은 3D VRM 아바타**(성별·머리·옷·소품 그대로) */}
                <TaerinAvatar3DView parts={avatar.parts} label="내 아바타" />
              </div>
              <div className="taerin-profile-info">
                <p className="taerin-profile-name">
                  {name || "내 캐릭터"}
                  <span className={`taerin-profile-gender is-${avatar.parts.gender}`}>
                    {avatar.parts.gender === "boy" ? "👦 남자" : "👧 여자"}
                  </span>
                </p>
                <p className="taerin-profile-meta">
                  {AVATAR_OPTIONS.outfit.find((option) => option.id === avatar.parts.outfit)?.label ?? "옷"} ·{" "}
                  {AVATAR_OPTIONS.hair.find((option) => option.id === avatar.parts.hair)?.label ?? "머리"}
                </p>
                <div className="taerin-profile-tags">
                  <span className="taerin-profile-tag is-score">
                    🏅 {town.score}점
                  </span>
                  {myCrowns ? (
                    <span className="taerin-profile-tag is-crown">
                      {leagueBadge?.crown ? CROWN_EMOJI[leagueBadge.crown] : "👑"} {myCrowns}
                    </span>
                  ) : null}
                  {studyTitles.map((title) => (
                    <span key={title} className="taerin-profile-tag">
                      {title}
                    </span>
                  ))}
                  {iAmStar ? <span className="taerin-profile-tag is-star">⭐ 별빛</span> : null}
                </div>
              </div>
            </div>

            <section className="taerin-profile-parts" aria-label="지금 착용한 파츠">
              {partBadges.map((part) => (
                <div key={part.slot} className="taerin-profile-part">
                  <span className="taerin-profile-part-title">{part.title}</span>
                  <span className="taerin-profile-part-value">
                    {part.color ? (
                      <i className="taerin-profile-swatch" style={{ background: part.color }} aria-hidden="true" />
                    ) : null}
                    {part.label}
                  </span>
                </div>
              ))}
            </section>

            {/* ⚔️ v3.15.1 — 예전 "마을 무기·갑옷" 대신 **사냥터·던전 9부위 장비** */}
            <TaerinGearSummary inventory={profileGear} />

            <div className="taerin-profile-actions">
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  navigatingRef.current = true;
                  window.location.hash = "#/taerin-avatar";
                }}
              >
                👗 옷 갈아입기 / 꾸미기
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 입구 현판 고치기 — 주인만 */}
      {gateEditOpen ? (
        <div
          className="taerin-world-sheet-wrap"
          role="dialog"
          aria-modal="true"
          aria-label="입구 현판 글자 고치기"
          onClick={(event) => {
            if (event.target === event.currentTarget) setGateEditOpen(false);
          }}
        >
          <div className="taerin-world-sheet taerin-gate-edit">
            <header className="taerin-world-sheet-head">
              <h2>🪧 입구 현판</h2>
              <button type="button" onClick={() => setGateEditOpen(false)} aria-label="현판 편집 닫기">
                ✕
              </button>
            </header>
            <p className="taerin-world-sheet-lede">
              마을 길 입구에 걸린 현판이에요. 주인만 글자를 바꿀 수 있어요.
            </p>
            <label className="taerin-gate-field">
              <span>현판 제목</span>
              <input
                value={gateTitleDraft}
                onChange={(event) => setGateTitleDraft(event.target.value)}
                maxLength={GATE_TITLE_MAX}
                placeholder={DEFAULT_GATE_SIGN.title}
              />
            </label>
            <label className="taerin-gate-field">
              <span>작은 한 줄</span>
              <input
                value={gateSubtitleDraft}
                onChange={(event) => setGateSubtitleDraft(event.target.value)}
                maxLength={GATE_SUBTITLE_MAX}
                placeholder={DEFAULT_GATE_SIGN.subtitle}
              />
            </label>
            <div className="taerin-gate-preview" aria-hidden="true">
              <b>{cleanChatText(gateTitleDraft) || DEFAULT_GATE_SIGN.title}</b>
              <em>{gateSubtitleDraft}</em>
            </div>
            <div className="taerin-gate-actions">
              <button type="button" className="btn btn--ghost" onClick={() => setGateEditOpen(false)}>
                그대로 두기
              </button>
              <button type="button" className="btn btn--primary" onClick={saveGate}>
                저장하기
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 💌 친구 초대 — 방 코드·초대 링크·함께 있는 친구들 */}
      {inviteOpen ? (
        <div
          className="taerin-world-sheet-wrap"
          role="dialog"
          aria-modal="true"
          aria-label="친구 초대"
          onClick={(event) => {
            if (event.target === event.currentTarget) setInviteOpen(false);
          }}
        >
          <div className="taerin-world-sheet taerin-invite">
            <header className="taerin-world-sheet-head">
              <h2>💌 친구 초대</h2>
              <button type="button" onClick={() => setInviteOpen(false)} aria-label="초대 창 닫기">
                ✕
              </button>
            </header>

            {/* 👋 v3.5.4 — ① 닉네임 친구 등록 ② 지금 접속 중 ③ 받은 초대 ④ 초대 안 받기 */}
            <section className="taerin-friends" aria-label="친구와 인앱 초대">
              <div className="taerin-friends-head">
                <h3>👋 내 친구</h3>
                <p>
                  접속 중 <b>{onlineFriendCount}</b>/{myFriends.length}명 · 마을에 <b>{onlineOthers.length}</b>명
                </p>
              </div>

              {receivedInvites.length ? (
                <ul className="taerin-friends-invites" aria-label="받은 초대">
                  {receivedInvites.map((invite) => (
                    <li key={invite.id}>
                      <span className="taerin-friends-invite-who">
                        💌 <b>{invite.from}</b> 님이 {kindLabel(invite.kind)}
                        {invite.code ? <em> {invite.code}</em> : null}로 초대했어요
                      </span>
                      <span className="taerin-friends-invite-actions">
                        <button
                          type="button"
                          className="is-primary"
                          onClick={() => void acceptIncoming(invite)}
                          disabled={friendBusy === `invite:${invite.id}`}
                        >
                          바로 들어가기
                        </button>
                        <button
                          type="button"
                          onClick={() => void declineIncoming(invite)}
                          disabled={friendBusy === `invite:${invite.id}`}
                        >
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
                  void registerFriendNow();
                }}
              >
                <input
                  value={friendDraft}
                  onChange={(event) => setFriendDraft(event.target.value)}
                  placeholder={hasAvatar ? "친구 닉네임으로 등록" : "아바타를 먼저 만들어 주세요"}
                  aria-label="친구 닉네임"
                  maxLength={12}
                  readOnly={!hasAvatar}
                />
                <button type="submit" disabled={friendBusy === "__add__" || !hasAvatar}>
                  {friendBusy === "__add__" ? "등록 중…" : "+ 친구 등록"}
                </button>
              </form>

              {friendError ? (
                <p className="taerin-friends-msg is-error" role="status">
                  {friendError}
                </p>
              ) : null}

              <div className="taerin-friends-lists">
                <div className="taerin-friends-list">
                  <h4>
                    🤝 내 친구 <b>{myFriends.length}</b>
                  </h4>
                  {myFriends.length ? (
                    <ul>
                      {myFriends.map((friend) => (
                        <li key={friend.nickname} className={friend.online ? "is-online" : ""}>
                          <span
                            className={`taerin-friends-dot${friend.online ? " is-online" : ""}`}
                            aria-label={friend.online ? "접속 중" : "접속 안 함"}
                            title={friend.online ? `${friend.where}에 있어요` : "지금은 접속하지 않았어요"}
                          />
                          <b>{friend.nickname}</b>
                          <em>{friend.online ? friend.where || "마을" : "오프라인"}</em>
                          <button
                            type="button"
                            className="is-invite"
                            onClick={() => void goFriendChannel(friend.nickname)}
                            disabled={!friend.online || !friend.channel}
                            title={
                              friend.online
                                ? friend.channel
                                  ? `이 친구가 있는 ${friend.channel}채널로 가기`
                                  : "친구가 지금 채널에 없어요"
                                : "접속 중일 때 갈 수 있어요"
                            }
                          >
                            친구 채널로 가기
                          </button>
                          <button
                            type="button"
                            className="is-drop"
                            onClick={() => void dropFriendNow(friend.nickname)}
                            aria-label={`${friend.nickname} 님을 친구 목록에서 지우기`}
                            title="친구 지우기"
                          >
                            ✕
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="taerin-friends-empty">
                      아직 친구가 없어요 — 닉네임을 적어 등록해 보세요.
                    </p>
                  )}
                </div>

                <div className="taerin-friends-list">
                  <h4>
                    🟢 지금 접속 중 <b>{onlineOthers.length}</b>
                  </h4>
                  {onlineOthers.length ? (
                    <ul>
                      {onlineOthers.slice(0, 20).map((person) => (
                        <li key={person.nickname} className="is-online">
                          <span className="taerin-friends-dot is-online" aria-label="접속 중" />
                          <b>{person.nickname}</b>
                          <em>{person.where}</em>
                          {person.friend ? (
                            <button
                              type="button"
                              className="is-invite"
                              onClick={() => void partyWithNow(person.nickname)}
                              disabled={friendBusy === `party:${person.nickname}`}
                            >
                              {friendBusy === `party:${person.nickname}` ? "파티 맺는 중…" : "🤝 파티 맺기"}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="is-friend"
                              onClick={() => void registerFriendNow(person.nickname)}
                              disabled={friendBusy === person.nickname}
                            >
                              + 친구
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="taerin-friends-empty">
                      지금은 다른 사람이 없어요. 친구가 마을에 들어오면 여기에 보여요.
                    </p>
                  )}
                </div>
              </div>

              <div className="taerin-friends-lock">
                <button
                  type="button"
                  role="switch"
                  aria-checked={inviteLocked}
                  className={`taerin-friends-lock-btn${inviteLocked ? " is-locked" : ""}`}
                  onClick={() => void toggleInviteLock(!inviteLocked)}
                >
                  {inviteLocked ? "🔕 초대 안 받기 켜짐" : "🔔 초대 받기"}
                </button>
                <p>
                  {inviteLocked
                    ? "다시 켜기 전까지는 친구의 초대 팝업이 더 뜨지 않아요."
                    : "초대를 받으면 화면 맨 위에 팝업이 뜨고, 수락해야 그 방으로 들어가요."}
                </p>
              </div>
            </section>

            {room.status === "joined" && roomCode ? (
              <>
                <p className="taerin-world-sheet-lede">
                  이 링크를 친구에게 보내면, 친구도 <b>같은 3D 길</b>에 들어와 함께 걸어요.
                  서로의 아바타·이름표·말풍선·춤이 한 화면에 보여요.
                </p>
                <div className="taerin-invite-code">
                  <span>방 코드</span>
                  <b>{roomCode}</b>
                  <em>
                    {room.state?.member_count ?? 1}/{room.state?.max_members ?? WORLD_MAX_MEMBERS}명
                  </em>
                </div>
                <p className="taerin-invite-link">{worldRoomLink(roomCode)}</p>
                <div className="taerin-invite-actions">
                  <button type="button" className="btn btn--primary" onClick={() => void sendInvite()}>
                    📤 카톡·문자로 보내기
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => {
                      void navigator.clipboard?.writeText(worldRoomLink(roomCode)).then(
                        () => showToast("🔗 초대 링크를 복사했어요"),
                        () => showToast(`초대 링크: ${worldRoomLink(roomCode)}`),
                      );
                    }}
                  >
                    🔗 링크 복사
                  </button>
                </div>
                <ul className="taerin-invite-members" aria-label="함께 있는 사람들">
                  {(room.state?.members ?? []).map((member) => (
                    <li key={member.id} className={member.id === room.youId ? "is-me" : ""}>
                      <TaerinAvatarArt
                        parts={member.avatar}
                        className="taerin-invite-face"
                        decorative
                      />
                      <b>{member.nickname}</b>
                      {member.id === room.youId ? <em>나</em> : null}
                    </li>
                  ))}
                  {Array.from({
                    length: Math.max(
                      0,
                      (room.state?.max_members ?? WORLD_MAX_MEMBERS) - (room.state?.member_count ?? 0),
                    ),
                  }).map((_, index) => (
                    <li key={`empty-${index}`} className="is-empty">
                      <span className="taerin-invite-empty" aria-hidden="true">
                        +
                      </span>
                      <b>자리 {index + 1}</b>
                    </li>
                  ))}
                </ul>
                <p className="taerin-invite-note">
                  창을 닫거나 방을 나가면 15초 뒤에 자리가 비워져 다른 친구가 들어올 수 있어요.
                </p>
                <div className="taerin-invite-actions">
                  <button type="button" className="btn btn--ghost" onClick={leaveRoom}>
                    🚪 방에서 나가기
                  </button>
                </div>
              </>
            ) : room.status === "joining" ? (
              <p className="taerin-invite-busy">방을 여는 중…</p>
            ) : (
              <>
                <p className="taerin-world-sheet-lede">
                  지금 내 마을 방을 만들면 친구들이 <b>같은 길</b>로 들어와 함께 걸어요.
                  <br />한 방에 최대 <b>{WORLD_MAX_MEMBERS}명</b>까지 모일 수 있어요.
                </p>
                {room.status === "error" ? (
                  <p className="taerin-av-status is-error" role="status">
                    {room.error ?? "방에 들어가지 못했어요."}
                  </p>
                ) : null}
                <div className="taerin-invite-actions">
                  {roomCode ? (
                    <button type="button" className="btn btn--primary" onClick={() => room.retry()}>
                      🚪 {roomCode} 방에 들어가기
                    </button>
                  ) : (
                    <button type="button" className="btn btn--primary" onClick={() => void openInvite()}>
                      ✨ 방 만들고 초대 링크 받기
                    </button>
                  )}
                  {roomCode && room.status === "error" ? (
                    <button type="button" className="btn btn--ghost" onClick={() => void openInvite()}>
                      ✨ 새 방 만들기
                    </button>
                  ) : null}
                </div>
                <p className="taerin-invite-note">
                  초대받은 링크로 들어오면 아바타를 만든 뒤 그 방에 바로 들어가요.
                </p>
              </>
            )}
          </div>
        </div>
      ) : null}

      {villageGuide ? (
        <div className="taerin-field-guide is-village" role="status">
          <span aria-hidden="true">🧭</span>
          <b>{villageGuide.label}</b>
          <em>{villageGuide.distance > 0 ? `${Math.round(villageGuide.distance)}m` : "가까워지는 중"}</em>
          <button
            type="button"
            onClick={() => {
              worldRef.current?.setGuide(null);
              setVillageGuide(null);
            }}
            aria-label="길 안내 끄기"
          >
            ✕
          </button>
        </div>
      ) : null}

      {/* 🏰 v3.15.0 — 방어 타워 강화 창 (타워 근처 버튼·타워 터치로 열립니다) */}
      <TaerinTowerSheet
        open={towerSheetOpen}
        onClose={() => setTowerSheetOpen(false)}
        progress={towerProgress}
        raid={raidHud}
        onUpgrade={() => {
          const result = upgradeTower(towerProgressRef.current);
          setTowerProgress(result.progress);
          towerProgressRef.current = result.progress;
          if (result.ok) {
            worldRef.current?.tower.setLevel(result.progress.level);
            playTownSound("sparkle");
          }
          showToast(result.message);
        }}
      />

      <TaerinDefensePanel
        open={defenseOpen}
        onClose={() => setDefenseOpen(false)}
        state={defense}
        identity={craftIdentity}
        onRefresh={() => void refreshDefense()}
        onToast={showToast}
        onEquipped={(equipment) => {
          rememberEquipment(equipment);
          worldRef.current?.setEquipment(equipment);
        }}
        onTransform={(form) => worldRef.current?.setTransform(form)}
        onLairBattle={(mode) => startLairBattle(mode)}
        heroes={heroes}
        waveActive={waveRunning}
        autoAwaken={autoAwaken}
        onToggleAutoAwaken={(on) => {
          setAutoAwaken(on);
          saveAutoAwaken(on);
          showToast(on ? "🦸 위기 자동 각성 켜짐" : "🦸 위기 자동 각성 꺼짐");
        }}
        onHeroUnlock={(hero) => unlockHeroNow(hero)}
        onHeroSummon={(hero) => summonHeroNow(hero)}
        initialTab={defenseTab}
        tower={{
          progress: towerProgress,
          raid: raidHud,
          onUpgrade: () => {
            const result = upgradeTower(towerProgressRef.current);
            setTowerProgress(result.progress);
            towerProgressRef.current = result.progress;
            if (result.ok) worldRef.current?.tower.setLevel(result.progress.level);
            showToast(result.message);
          },
        }}
        onOpenMarket={() => {
          setDefenseOpen(false);
          setMarketTab("exchange");
          openLayer("market");
        }}
      />

      <TaerinCraftSheet
        open={craftOpen && Boolean(craftMaster)}
        onClose={() => setCraftOpen(false)}
        master={craftMaster ?? FALLBACK_MASTER}
        state={craftState}
        identity={craftIdentity}
        onRefresh={() => void refreshCraftState()}
        onToast={showToast}
        onGuide={goGuide}
        initialTab={craftTab}
        onOpenDefense={() => {
          setCraftOpen(false);
          setDefenseTab("tower");
          openLayer("defense");
        }}
      />

      {/* 💌 받은 초대 — 최상위(z 70). [바로 들어가기]를 눌러야만 그 방에 들어갑니다(v3.5.4). */}
      {incoming ? (
        <div
          className="taerin-invite-pop-wrap"
          role="alertdialog"
          aria-modal="true"
          aria-label="받은 초대"
        >
          <div className="taerin-invite-pop">
            <span className="taerin-invite-pop-emoji" aria-hidden="true">
              💌
            </span>
            <h3>
              <b>{incoming.from}</b> 님이 {kindLabel(incoming.kind)}로 초대했어요
            </h3>
            <p>
              {incoming.code ? (
                <>
                  방 코드 <b>{incoming.code}</b> · 들어가면 같은 길에서 만나요
                </>
              ) : (
                "들어가면 친구가 있는 곳으로 함께 걸어요"
              )}
            </p>
            <div className="taerin-invite-pop-actions">
              <button
                type="button"
                className="is-primary"
                onClick={() => void acceptIncoming(incoming)}
                disabled={friendBusy === `invite:${incoming.id}`}
              >
                {friendBusy === `invite:${incoming.id}` ? "들어가는 중…" : "바로 들어가기"}
              </button>
              <button
                type="button"
                onClick={() => void declineIncoming(incoming)}
                disabled={friendBusy === `invite:${incoming.id}`}
              >
                거절
              </button>
            </div>
            <button
              type="button"
              className="taerin-invite-pop-lock"
              onClick={() => void toggleInviteLock(true)}
            >
              🔕 초대 안 받기
            </button>
          </div>
        </div>
      ) : null}

      {/* 👥 친구 창 (v3.6.0) — 전역 최상위 레이어(모달 60 · 백드롭) */}
      <TaerinFriendsWindow
        open={friendsOpen}
        state={friends}
        me={name}
        hasAvatar={hasAvatar}
        busy={friendBusy}
        error={friendError}
        onClose={() => setFriendsOpen(false)}
        onAddFriend={(nickname) => void registerFriendNow(nickname)}
        onGoFriendChannel={(nickname) => void goFriendChannel(nickname)}
        onPartyWith={(nickname) => void partyWithNow(nickname)}
        onPartyLeave={() => void partyLeaveNow()}
        party={party}
        onInviteHome={(nickname) => void inviteHomeNow(nickname)}
        onVisitHome={(nickname) => void visitHomeNow(nickname)}
        onWhisper={openWhisperTo}
        onRemoveFriend={(nickname) => void dropFriendNow(nickname)}
        onAcceptInvite={(inviteId) => {
          const invite = (friends?.invites ?? []).find((entry) => entry.id === inviteId);
          if (invite) void acceptIncoming(invite);
        }}
        onDeclineInvite={(inviteId) => {
          const invite = (friends?.invites ?? []).find((entry) => entry.id === inviteId);
          if (invite) void declineIncoming(invite);
        }}
        onToggleLock={(locked) => void toggleInviteLock(locked)}
        locked={inviteLocked}
        heartSent={heartWallet?.today_with?.friend ?? []}
        heartHearts={clampHearts(heartWallet?.hearts ?? 0)}
        heartStars={heartWallet?.friendship_stars ?? 0}
        heartBusy={heartBusy}
        onGiftHeart={(nickname) => void giftHeartNow(nickname)}
        onMergeHearts={() => void mergeHeartNow()}
      />

      {/* 🧑‍🤝‍🧑 v3.16.0 — 다른 사람을 눌렀을 때: 파티 맺기 · 귓속말하기 · 친구하기 */}
      {memberTarget ? (
        <TaerinMemberMenu
          target={memberTarget.nickname}
          isFriend={memberIsFriend}
          partyLabel={memberSameParty ? "파티 중" : "파티 맺기"}
          partyEnabled={!memberSameParty}
          friendLabel={memberIsFriend ? "이미 친구" : "친구하기"}
          friendEnabled={!memberIsFriend}
          busy={memberBusy}
          note={memberNote}
          error={memberError}
          onClose={closeMemberMenu}
          onParty={() => void memberPartyNow()}
          onFriend={() => void memberFriendNow()}
          onWhisper={() => {
            const nickname = memberTarget.nickname;
            closeMemberMenu();
            openWhisperTo(nickname);
          }}
        />
      ) : null}

      {/* 🕹️ 오락실 — play.hancum.com 을 화면 안에서. 위 `← 나가기` 로 바로 마을 복귀 */}
      <TaerinArcadeFrame open={arcadeOpen} onClose={() => setArcadeOpen(false)} />

      {/* ⚒️ 강화소 — 공동 작업실 제련소와 같은 창(제작+강화 한 곳) */}
      {forgeOpen ? (
        <div
          className="taerin-world-sheet-wrap"
          role="dialog"
          aria-modal="true"
          aria-label="강화소"
          onClick={(event) => {
            if (event.target === event.currentTarget) setForgeOpen(false);
          }}
        >
          <div className="taerin-world-sheet taerin-forge-window">
            <header className="taerin-world-sheet-head">
              <h2>⚒️ 강화소 — 제련소</h2>
              <button type="button" onClick={() => setForgeOpen(false)} aria-label="강화소 닫기">
                ✕
              </button>
            </header>
            <p className="taerin-world-sheet-lede">
              무기·방어구를 달구어 강화해요. <b>🔨 공동 작업실</b>의 <b>⚒️ 제련소</b> 탭과 같은 창이에요.
            </p>
            <TaerinForgeSheet
              identity={craftIdentity}
              onToast={showToast}
              onOpenExchange={() => {
                setForgeOpen(false);
                setDefenseTab("shop");
                openLayer("defense");
              }}
              onState={(next) => {
                if (next) setForgeSummary({ attack: next.attack_bonus, guard: next.guard_bonus });
              }}
            />
          </div>
        </div>
      ) : null}

      {/* 🏛️ v3.7.0 — 건물 안 3D(공동 작업실·학교·오락실·상점). 왼쪽 문으로 나가면 마을로. */}
      {interior ? (
        <TaerinInterior
          kind={interior}
          avatar={avatar.parts}
          onExit={() => setInterior(null)}
          onDesk={(npcId) => {
            if (npcId === "maker") {
              setInterior(null);
              openCraft("process");
            } else if (npcId === "forge") {
              setInterior(null);
              openCraft("forge");
            } else if (npcId === "teacher") {
              setInterior(null);
              navigatingRef.current = true;
              window.location.hash = "#/taerin-school";
            } else if (npcId === "owner") {
              setInterior(null);
              openLayer("arcade");
            } else if (npcId === "ship" || npcId === "shop") {
              setInterior(null);
              setMarketTab("star");
              openLayer("market");
            } else if (npcId === "exchange") {
              setInterior(null);
              setMarketTab("exchange");
              openLayer("market");
            } else if (npcId === "admin") {
              setInterior(null);
              openLayer("admin");
            }
          }}
        />
      ) : null}

      {/* 🛒 마을 상점 — ⭐ 별 상점 · 💗 우정 상점 · ★ 교환소 */}
      <TaerinMarket
        open={marketOpen}
        initialTab={marketTab}
        onClose={() => setMarketOpen(false)}
        identity={craftIdentity ?? walletState.identity}
        wallet={walletState.wallet}
        onWallet={setCachedWallet}
        onNeedAvatar={needAvatar}
        onBought={(itemId) => {
          if (itemId) void refreshCraftState();
        }}
        onHearts={(wallet) => setHeartWallet(wallet)}
        onEquipped={(equipment) => {
          rememberEquipment(equipment);
          worldRef.current?.setEquipment(equipment);
        }}
        onToast={showToast}
      />

      {roomCard ? (
        <div className="taerin-world-room-card" role="status">
          <b>
            {roomCard.room === "hunt"
              ? "⚔️ 사냥터 방 다녀왔어요"
              : roomCard.room === "dungeon"
                ? "🏰 파티 던전 다녀왔어요"
                : "🌾 채집·낚시 방 다녀왔어요"}
          </b>
          <em>{roomCard.line}</em>
          <small>집 TV 의 오늘 행동 기록에 함께 담겼어요</small>
          <button type="button" onClick={() => setRoomCard(null)} aria-label="기록 카드 닫기">
            ✕
          </button>
        </div>
      ) : null}

      {toast ? (
        <div className="taerin-world-toast" role="status">
          {toast}
        </div>
      ) : null}

      {ready ? null : (
        <div className="taerin-world-loading" aria-hidden="true">
          <span>🌳</span>
          <p>마을을 그리는 중…</p>
        </div>
      )}
    </div>
  );
}
