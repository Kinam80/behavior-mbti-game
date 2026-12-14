/**
 * 🏠 마이홈 — 길 위의 내 집 안. 벽지·바닥·가구를 바꾸고, 내 BGM을 틀어 둡니다.
 *
 * 구조
 * - 위쪽은 벽(벽지), 아래쪽은 바닥(바닥재)이고, 바닥은 **6칸 × 3칸** 자리로 나뉩니다.
 * - 방 가운데에는 내 아바타가 서 있습니다.
 * - 아래 탭에서 🛋️ 가구 / 🎨 벽지 / 🪵 바닥 / 🎵 음악을 고릅니다.
 * - 가구는 가방에서 골라 방의 빈 자리를 누르면 놓이고, 놓인 가구를 누르면 옮기거나 치울 수 있습니다.
 *   (기본 가구인 침대·책상·의자·주크박스는 옮기기만 됩니다)
 * - 바꾸면 잠시 뒤 자동 저장되고, 실패하면 알려 줍니다.
 * - 친구 집은 `#/taerin-home?who=닉네임` 으로 구경만 할 수 있습니다.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { lazy, Suspense } from "react";
import {
  EconomyError,
  deleteGuestbook,
  fetchGuestbook,
  fetchHome,
  fetchMailCount,
  fetchRandomHome,
  getCachedWallet,
  saveHome,
  sendReport,
  setCachedWallet,
  setVisitAllowed,
  upgradeRoom,
  writeGuestbook,
  myIdentity,
  type GuestbookEntry,
  type HomeState,
  type Identity,
  type Wallet,
} from "../lib/taerinEconomy";
import { useWallet } from "../lib/useWallet";
import { floorSkin, wallpaperSkin } from "../lib/taerinHomeData";
import {
  ROOM_UPGRADE_COST,
  interactionOf,
  roomLevel,
  type PlacedFurniture,
} from "../lib/taerinHome3DData";
import type { Home3D } from "../lib/taerinHome3D";
import { useBgm } from "../lib/taerinBgm";
import { playTownSound } from "../lib/taerinTownAudio";
import { TaerinAvatarArt } from "./TaerinAvatarArt";
import { FurnitureArt } from "./TaerinFurnitureArt";
import { canManageVillage, loadStoredAvatar, recallAdminPass } from "../lib/taerinAvatar";
import { TaerinAttendanceSheet } from "./TaerinAttendanceSheet";
import { TaerinMailbox } from "./TaerinMailbox";
import { releaseChannelSeat } from "./TaerinChannelBadge";
import { TaerinShop } from "./TaerinShop";
import { TaerinCloset } from "./TaerinCloset";
import { TaerinSeatChip } from "./TaerinSeatChip";
import { seatChipState } from "../lib/taerinSeat";
import { reportHeartVisit } from "../lib/taerinHearts";
import { TaerinAdminPanel } from "./TaerinAdminPanel";
import { TaerinExit } from "./TaerinExit";
import { TaerinHomeVisitBar } from "./TaerinHomeVisitBar";
import { TaerinVersionBadge } from "./TaerinVersionBadge";
import { TaerinItemDetail } from "./TaerinItemDetail";
import { loadCraftMaster, type CraftMaster } from "../lib/taerinCraft";
import { formatCountdown, pauseTransform, resumeTransform } from "../lib/taerinDefense";
import {
  cachedReport,
  emptyReport,
  fetchDailyMbti,
  kstToday,
  progressLabel,
  trackDailyAction,
  type DailyReport,
} from "../lib/taerinDailyMbti";
import { TaerinTvReport } from "./TaerinTvReport";
import { TaerinHomeDeco, type DecoKind } from "./TaerinHomeDeco";

const TaerinHome3D = lazy(() =>
  import("./TaerinHome3D").then((module) => ({ default: module.TaerinHome3D })),
);

/** 3D 를 쓸 수 있는 기기인지 — 못 쓰면 예전 2D 방으로 조용히 내려갑니다. */
function supportsWebGL(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  if (typeof WebGLRenderingContext === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

const COLS_FALLBACK = 12;
const ROWS_FALLBACK = 6;
/** 방 칸 하나의 세로/가로 비율 — 90도 돌린 가구 그림 크기를 맞출 때 씁니다. */
const CELL_RATIO = 1.1;

type Tab = "furniture" | "wallpaper" | "floor" | "music";

const TABS: { id: Tab; label: string; emoji: string }[] = [
  { id: "furniture", label: "가구", emoji: "🛋️" },
  { id: "wallpaper", label: "벽지", emoji: "🎨" },
  { id: "floor", label: "바닥", emoji: "🪵" },
  { id: "music", label: "음악", emoji: "🎵" },
];

function readWho(): string {
  if (typeof window === "undefined") return "";
  const hash = window.location.hash || "";
  const query = hash.split("?")[1] ?? "";
  const params = new URLSearchParams(query);
  return (params.get("who") ?? "").trim();
}

/** 🏠 v3.6.0 — 친구 집 공간(초대 방) 코드 — `?who=친구&room=AB12` */
function readVisitRoom(): string {
  if (typeof window === "undefined") return "";
  const hash = window.location.hash || "";
  const query = hash.split("?")[1] ?? "";
  return (new URLSearchParams(query).get("room") ?? "").trim().toUpperCase();
}

function goHome(nickname = ""): void {
  if (typeof window === "undefined") return;
  const name = nickname.trim();
  window.location.hash = name
    ? `#/taerin-home?who=${encodeURIComponent(name)}`
    : "#/taerin-home";
}

/** 방명록 시각 — 12월 10일 18:04 */
function guestWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");
  return `${date.getMonth() + 1}월 ${date.getDate()}일 ${hour}:${minute}`;
}

const GUEST_MAX = 150;

export function TaerinHome() {
  const identity = useMemo<Identity | null>(() => myIdentity(), []);
  const { wallet, refresh } = useWallet();
  const avatar = useMemo(() => loadStoredAvatar(), []);
  const bgm = useBgm();

  const [who, setWho] = useState<string>(() => readWho());
  const [visitRoom] = useState<string>(() => readVisitRoom());
  const [home, setHome] = useState<HomeState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("furniture");
  /* v3.7.0 — 3D 방을 보면서 필요한 패널 하나만 펼칩니다. */
  const [panel, setPanel] = useState<"guestbook" | "decor" | "closet" | "shop" | null>(null);
  const [poseNow, setPoseNow] = useState("stand");
  const [avatarParts, setAvatarParts] = useState(avatar.parts);
  /** 손에 든 가구 — 방에 놓는 중 */
  const [carry, setCarry] = useState<{ item: string; rot: number } | null>(null);
  /** 방에서 고른 가구(옮기기·돌리기·치우기) */
  const [selected, setSelected] = useState<string | null>(null);
  const [placeMsg, setPlaceMsg] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [shopOpen, setShopOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [mailOpen, setMailOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [autoplayTried, setAutoplayTried] = useState(false);
  /* 🌊 파도타기 · 🔍 닉네임 찾기 · 🔒 방문 잠금 · 📝 방명록 */
  const [findOpen, setFindOpen] = useState(false);
  const [findName, setFindName] = useState("");
  const [findError, setFindError] = useState<string | null>(null);
  const [waveBusy, setWaveBusy] = useState(false);
  const [waveNotice, setWaveNotice] = useState<string | null>(null);
  const [visitBusy, setVisitBusy] = useState(false);
  const [visitNotice, setVisitNotice] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [guestbook, setGuestbook] = useState<GuestbookEntry[]>([]);
  const [guestText, setGuestText] = useState("");
  const [guestBusy, setGuestBusy] = useState(false);
  const [guestError, setGuestError] = useState<string | null>(null);
  const [guestNotice, setGuestNotice] = useState<string | null>(null);
  const alive = useRef(true);

  /* 🏡 3D 방 · 🛋️ 배치 모드 · ↩ 실행 취소 · 🧱 앞벽 · 🛡️ 관리실 · 🚨 신고 */
  const [flat3d, setFlat3d] = useState(() => !supportsWebGL());
  const [placeMode, setPlaceMode] = useState(false);
  /** 🛋️ v3.9.2 — 3D 방 **안쪽 아래**에 펴는 가구·꾸미기 바(미리보기 → 적용) */
  const [decorOpen, setDecorOpen] = useState(false);
  const decorBase = useRef<{
    wallpaper: string;
    floor: string;
    bgm: string;
    furniture: PlacedFurniture[];
  } | null>(null);
  const [frontWall, setFrontWall] = useState<"hidden" | "ghost">("hidden");
  const [nearItem, setNearItem] = useState<string | null>(null);
  /** 🪑 v3.9.7 — 가까이 있는 가구가 **앉을 수 있는 것**(의자·소파·쿠션)이면 그 id — 앉기 칩을 띄웁니다. */
  const nearSeatItem = nearItem && interactionOf(nearItem)?.kind === "sit" ? nearItem : null;
  const [toast, setToast] = useState<string | null>(null);
  const [history, setHistory] = useState<PlacedFurniture[][]>([]);
  const [roomBusy, setRoomBusy] = useState(false);
  const [roomConfirm, setRoomConfirm] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminPass, setAdminPass] = useState(() => recallAdminPass());
  const [reportEntry, setReportEntry] = useState<GuestbookEntry | null>(null);
  const [reportReason, setReportReason] = useState("욕설·비속어");
  const [reportNote, setReportNote] = useState("");
  const [reportBusy, setReportBusy] = useState(false);
  const [reportNotice, setReportNotice] = useState<string | null>(null);
  const api3d = useRef<Home3D | null>(null);
  const toastTimer = useRef<number | null>(null);

  /* 📺 오늘의 1일 행동 MBTI 방송 — TV 를 켜면 이 리포트가 열립니다 */
  const [daily, setDaily] = useState<DailyReport | null>(() => {
    const mine = myIdentity();
    return mine ? cachedReport(mine.nickname, kstToday()) : null;
  });
  const [tvOpen, setTvOpen] = useState(false);
  const [tvLoading, setTvLoading] = useState(false);
  const [tvError, setTvError] = useState<string | null>(null);
  const [tvOn, setTvOn] = useState(false);
  const visitTracked = useRef<string | null>(null);

  const showToast = useCallback((text: string) => {
    setToast(text);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  /* ---------------- 📺 오늘의 1일 행동 MBTI 방송 ---------------- */
  const loadDaily = useCallback(
    async (showSpin = false) => {
      if (!identity) {
        setDaily(emptyReport(kstToday()));
        setTvError(null);
        return;
      }
      if (showSpin) setTvLoading(true);
      setTvError(null);
      try {
        const report = await fetchDailyMbti(identity);
        if (!alive.current) return;
        setDaily(report);
      } catch (caught) {
        if (!alive.current) return;
        setTvError(
          caught instanceof EconomyError ? caught.message : "행동 방송을 불러오지 못했어요",
        );
        setDaily((current) => current ?? cachedReport(identity.nickname, kstToday()) ?? emptyReport(kstToday()));
      } finally {
        if (alive.current && showSpin) setTvLoading(false);
      }
    },
    [identity],
  );

  /** TV 를 켜면 방송이 열리고, 3D TV 화면도 함께 빛납니다. */
  const openTv = useCallback(() => {
    setTvOpen(true);
    setTvOn(true);
    setTvError(null);
    playTownSound("sparkle");
    void loadDaily(true);
  }, [loadDaily]);

  const closeTv = useCallback(() => setTvOpen(false), []);

  const toggleTv = useCallback(() => {
    if (tvOn) {
      setTvOn(false);
      setTvOpen(false);
      playTownSound("sparkle");
      return;
    }
    openTv();
  }, [openTv, tvOn]);

  /* 🏠 내 집은 개인 공간 — 채널 자리를 비웁니다(번호는 기억해 두었다가 마을로 나가면 그 채널로).
   * v3.9.9: 친구가 그 자리에 들어올 수 있게, 그리고 집 안에서는 채널 표시가 필요 없습니다. */
  useEffect(() => {
    releaseChannelSeat();
  }, []);

  useEffect(() => {
    void loadDaily(false);
  }, [loadDaily]);

  /* 검사용 손잡이 — 3D TV 가 정말 켜졌는지·아바타가 TV 를 보는지 */
  useEffect(() => {
    const holder = window as unknown as {
      __taerinDaily?: () => unknown;
      __taerinHomeTv?: () => unknown;
      __taerinHit?: (ndcX: number, ndcY: number) => unknown;
      __taerinHomeDeco?: () => unknown;
      __taerinHomeLift?: () => unknown;
    };
    holder.__taerinDaily = () => ({
      total: daily?.total_actions ?? 0,
      unlocked: daily?.unlocked ?? false,
      type: daily?.type ?? "",
      title: daily?.title ?? "",
      open: tvOpen,
      on: tvOn,
    });
    holder.__taerinHomeTv = () => api3d.current?.tvState() ?? null;
    holder.__taerinHit = (ndcX: number, ndcY: number) =>
      api3d.current?.hitTest(ndcX, ndcY) ?? null;
    /* 🛋️ v3.9.2 — 검사용: 방 안쪽 가구 바가 열렸는지·고른 가구·놓인 가구 상태 */
    holder.__taerinHomeDeco = () => ({
      open: decorOpen,
      tab,
      pending: dirty,
      saving,
      selected: selected ?? null,
      carry: carry?.item ?? null,
      wallpaper: home?.wallpaper ?? "",
      floor: home?.floor ?? "",
      bgm: home?.bgm ?? "",
      furniture: (home?.furniture ?? []).map((entry) => ({ ...entry })),
    });
    /* 🫳 v3.9.3 — 검사용: 든 가구가 바닥에서 몇 m 떠 있는지(3D 쪽 실측) */
    holder.__taerinHomeLift = () => api3d.current?.liftState() ?? null;
  }, [daily, tvOpen, tvOn, decorOpen, tab, dirty, saving, selected, carry, home]);

  const owner = who || identity?.nickname || "";
  const isMine = Boolean(identity && owner && identity.nickname === owner);
  /** 남의 집(로그인하지 않고 구경만 할 때도 포함) */
  const visiting = Boolean(owner) && !isMine;
  const visitOpen = home?.allow_visit !== false;

  /* 💗 v3.7.0 — 친구 집에 놀러 오면 집 주인에게 하트 1개(손님 한 사람당 하루 1개) */
  const heartVisitTracked = useRef("");
  useEffect(() => {
    if (!visiting || !home || !identity || !visitOpen) return;
    const key = `${identity.nickname}->${owner}`;
    if (heartVisitTracked.current === key) return;
    heartVisitTracked.current = key;
    void reportHeartVisit(identity, owner)
      .then((result) => {
        if (alive.current && (result.added ?? 0) > 0 && result.message) showToast(result.message);
      })
      .catch(() => undefined);
  }, [visiting, home, identity, owner, visitOpen, showToast]);

  /* 친구 집에 놀러 오면 '이웃' 행동 1회 — 한 번 방문에 한 번만 */
  useEffect(() => {
    if (!visiting || !home || !identity) return;
    const key = `${identity.nickname}->${owner}`;
    if (visitTracked.current === key) return;
    visitTracked.current = key;
    void trackDailyAction("social", 1, identity).then((report) => {
      if (report && alive.current) setDaily(report);
    });
  }, [visiting, home, identity, owner]);


  useEffect(() => {
    alive.current = true;
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    const onHash = () => setWho(readWho());
    window.addEventListener("hashchange", onHash);
    return () => {
      alive.current = false;
      window.removeEventListener("hashchange", onHash);
    };
  }, []);

  const load = useCallback(async () => {
    if (!owner) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    setLocked(false);
    try {
      // 내 집이면 접속 키를 함께 보냅니다 — 방문을 잠가 둬도 주인은 열어 볼 수 있게.
      const mine = Boolean(identity && identity.nickname === owner);
      const next = await fetchHome(owner, mine ? identity?.key : "");
      if (!alive.current) return;
      setHome(next);
      setDirty(false);
      setGuestbook(await loadGuestbook(owner, mine ? identity?.key : ""));
    } catch (caught) {
      if (!alive.current) return;
      const wrongLock = caught instanceof EconomyError && caught.status === 403;
      setLocked(wrongLock);
      setGuestbook([]);
      setError(
        caught instanceof EconomyError
          ? caught.message
          : "집을 불러오지 못했어요",
      );
    } finally {
      if (alive.current) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner, identity]);

  async function loadGuestbook(nickname: string, key = ""): Promise<GuestbookEntry[]> {
    try {
      const board = await fetchGuestbook(nickname, key);
      return board.entries ?? [];
    } catch {
      return [];
    }
  }

  useEffect(() => {
    void load();
  }, [load]);

  /**
   * ✨ 10분 변신은 **집에 있는 동안 멈춥니다**(v3.2.0).
   * - 들어올 때 서버에 남은 시간을 얼리고(`transform-pause`),
   * - 나갈 때 이어서 다시 흐르게 합니다(`transform-resume`).
   * 집은 쉬는 곳이라, 꾸미는 동안 변신 시간이 녹아 없어지면 아깝습니다.
   */
  const [transformLeft, setTransformLeft] = useState(0);
  useEffect(() => {
    if (!identity) return;
    let alive = true;
    pauseTransform(identity)
      .then((result) => {
        if (alive && result.transform.active) setTransformLeft(result.transform.remaining_sec);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      void resumeTransform(identity).catch(() => undefined);
    };
  }, [identity]);

  useEffect(() => {
    if (transformLeft <= 0) return;
    const timer = window.setInterval(() => {
      setTransformLeft((left) => Math.max(0, left - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [transformLeft]);

  /* 집에서도 📮 새 편지 배지가 보이도록 한 번 받아 둡니다(편지를 닫을 때 다시). */
  useEffect(() => {
    if (!identity) return;
    let alive = true;
    fetchMailCount(identity)
      .then((count) => {
        if (alive) setUnread(count.unread);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [identity, mailOpen]);

  /* 처음 들어오면 저장된 BGM을 조용히 틀어 봅니다(막히면 버튼으로). */
  useEffect(() => {
    if (!home || autoplayTried) return;
    setAutoplayTried(true);
    const track = home.inventory?.find((item) => item.id === home.bgm);
    if (track?.file) void bgm.play(track.file);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [home, autoplayTried]);

  const persist = async (next: HomeState) => {
    if (!identity || !isMine) return;
    setSaving(true);
    try {
      await saveHome(identity, {
        wallpaper: next.wallpaper,
        floor: next.floor,
        bgm: next.bgm,
        furniture: next.furniture,
      });
      if (!alive.current) return;
      setDirty(false);
      setSavedAt(new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }));
      setError(null);
    } catch (caught) {
      if (!alive.current) return;
      setError(caught instanceof EconomyError ? caught.message : "저장하지 못했어요");
    } finally {
      if (alive.current) setSaving(false);
    }
  };

  /* 바꾸면 잠시 뒤 자동 저장 — 단, 가구 바에서 **미리보기 중**일 때는 저장하지 않습니다.
     [✅ 적용하기] 를 눌러야 확정 저장되고, [↩️ 되돌리기] 로 되돌릴 수 있습니다(v3.9.2). */
  useEffect(() => {
    if (!dirty || !identity || !isMine || !home || decorOpen) return;
    const timer = window.setTimeout(() => {
      void persist(home);
    }, 900);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, home, identity, isMine, decorOpen]);

  const update = (patch: Partial<HomeState>) => {
    if (!home || !isMine) return;
    setHome({ ...home, ...patch });
    setDirty(true);
  };

  const inventory = home?.inventory ?? [];
  const furnitureOwned = useMemo(
    () => inventory.filter((item) => item.slot === "furniture"),
    [inventory],
  );
  /** 가방에 없는(선물로 건넨) 가구는 방에 그리지 않습니다. */
  const ownedIds = useMemo(() => new Set(inventory.map((item) => item.id)), [inventory]);
  const wallpapers = useMemo(
    () => inventory.filter((item) => item.slot === "wallpaper"),
    [inventory],
  );
  const floors = useMemo(() => inventory.filter((item) => item.slot === "floor"), [inventory]);
  const tracks = useMemo(() => inventory.filter((item) => item.slot === "music"), [inventory]);
  const currentTrack = tracks.find((item) => item.id === home?.bgm) ?? tracks[0];
  const gridCols = home?.grid?.cols ?? COLS_FALLBACK;
  const gridRows = home?.grid?.rows ?? ROWS_FALLBACK;
  /** 방 단계 — 1: 10×10 원룸, 2: 14×14 + 테라스 */
  const roomNow = roomLevel(home?.room_level ?? home?.grid?.level ?? 1);
  const canUpgrade = isMine && roomNow.level < 2;

  /** 가구가 차지하는 칸 — 돌리면(90·270) 가로·세로가 바뀝니다. */
  const footprintOf = (itemId: string, rot = 0): [number, number] => {
    const found = inventory.find((item) => item.id === itemId);
    const w = found?.w ?? 1;
    const h = found?.h ?? 1;
    return rot === 90 || rot === 270 ? [h, w] : [w, h];
  };

  /** 그 자리에 놓을 수 있는지 — 방을 벗어나거나 다른 가구와 칸이 겹치면 안 됩니다. */
  const canPlace = (itemId: string, rot: number, x: number, y: number, ignore?: string) => {
    const [w, h] = footprintOf(itemId, rot);
    if (x < 0 || y < 0 || x + w > gridCols || y + h > gridRows) return false;
    const mine = new Set<string>();
    for (let cx = x; cx < x + w; cx += 1) {
      for (let cy = y; cy < y + h; cy += 1) mine.add(`${cx}:${cy}`);
    }
    for (const entry of home?.furniture ?? []) {
      if (entry.item === ignore) continue;
      const [ew, eh] = footprintOf(entry.item, entry.rot ?? 0);
      for (let cx = entry.x; cx < entry.x + ew; cx += 1) {
        for (let cy = entry.y; cy < entry.y + eh; cy += 1) {
          if (mine.has(`${cx}:${cy}`)) return false;
        }
      }
    }
    return true;
  };

  const placedEntry = (itemId: string) =>
    (home?.furniture ?? []).find((entry) => entry.item === itemId) ?? null;

  const itemName = (itemId: string) =>
    furnitureOwned.find((item) => item.id === itemId)?.name ?? "가구";

  /** 놓인 가구를 방에서 반짝이며 고릅니다. */
  const selectPlaced = (itemId: string) => {
    setSelected(itemId);
    setCarry(null);
    setPlaceMsg(null);
    playTownSound("sparkle");
    window.setTimeout(() => {
      const stage = stageRef.current;
      if (stage && typeof stage.scrollIntoView === "function") {
        stage.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    }, 60);
  };

  /** 가방에서 가구를 누를 때 — 이미 방에 있으면 고르고(무반응 금지), 아니면 들고 배치합니다. */
  const pickFromBag = (itemId: string) => {
    if (!isMine) return;
    if (placedEntry(itemId)) {
      selectPlaced(itemId);
      return;
    }
    setCarry({ item: itemId, rot: 0 });
    setSelected(null);
    setPlaceMsg(null);
    playTownSound("sparkle");
  };

  /** ↩ 실행 취소 — 방금 배치/회전/치우기를 되돌립니다. */
  const rememberFurniture = () => {
    if (!home) return;
    const snapshot = home.furniture.map((entry) => ({ ...entry }));
    setHistory((past) => [...past.slice(-19), snapshot]);
  };

  const undo = () => {
    if (!home || history.length === 0) return;
    const last = history[history.length - 1];
    setHistory((past) => past.slice(0, -1));
    setHome({ ...home, furniture: last });
    setCarry(null);
    setSelected(null);
    setPlaceMsg(null);
    setDirty(true);
    playTownSound("sparkle");
    showToast("↩ 방금 배치를 되돌렸어요");
  };

  const placeAt = (x: number, y: number) => {
    if (!home || !carry || !isMine) return;
    if (!canPlace(carry.item, carry.rot, x, y, carry.item)) {
      setPlaceMsg("🔴 여긴 놓을 수 없어요 — 초록 칸을 눌러 주세요");
      return;
    }
    rememberFurniture();
    const next = home.furniture.filter((entry) => entry.item !== carry.item);
    next.push({ item: carry.item, x, y, rot: carry.rot });
    setHome({ ...home, furniture: next });
    setCarry(null);
    setSelected(carry.item);
    setPlaceMsg(null);
    setDirty(true);
    setError(null);
    playTownSound("sparkle");
  };

  /** ↔️ 놓인 가구를 다시 들고 옮깁니다. */
  const startMove = () => {
    if (!selected) return;
    const entry = placedEntry(selected);
    setCarry({ item: selected, rot: entry?.rot ?? 0 });
    setSelected(null);
    setPlaceMsg(null);
  };

  /* ---------------- 🛋️ v3.9.2 — 방 안쪽 가구 바(미리보기 → 적용) ---------------- */

  const snapshotHome = useCallback((): { wallpaper: string; floor: string; bgm: string; furniture: PlacedFurniture[] } | null => {
    if (!home) return null;
    return {
      wallpaper: home.wallpaper,
      floor: home.floor,
      bgm: home.bgm,
      furniture: home.furniture.map((entry) => ({ ...entry })),
    };
  }, [home]);

  /** 🛋️ 가구 배치 — 방 화면 안쪽 아래에 가구·벽지·바닥·음악 바를 폅니다. */
  const openDecor = useCallback(() => {
    decorBase.current = snapshotHome();
    setDecorOpen(true);
    setPlaceMode(true);
    setPanel(null);
    setTab("furniture");
    playTownSound("sparkle");
  }, [snapshotHome]);

  const closeDecor = useCallback(() => {
    setDecorOpen(false);
    setPlaceMode(false);
    setCarry(null);
    setSelected(null);
  }, []);

  const toggleDecor = useCallback(() => {
    if (decorOpen) closeDecor();
    else openDecor();
  }, [closeDecor, decorOpen, openDecor]);

  /** ✅ 적용하기 — 지금 보이는 모습(미리보기)을 내 집에 **확정 저장**합니다. */
  const applyDecor = useCallback(() => {
    if (!home || !isMine) return;
    void (async () => {
      await persist(home);
      if (!alive.current) return;
      decorBase.current = snapshotHome();
      setPlaceMode(false);
      setCarry(null);
      setHistory([]);
      playTownSound("sparkle");
      showToast("✅ 적용했어요 — 내 집에 저장했어요");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [home, isMine, snapshotHome, showToast]);

  /** ↩️ 되돌리기 — 이번에 바꾸기 전 모습으로 되돌립니다(저장 안 된 미리보기 버리기). */
  const revertDecor = useCallback(() => {
    const base = decorBase.current;
    if (!home || !base) return;
    setHome({ ...home, ...base });
    setDirty(false);
    setCarry(null);
    setSelected(null);
    setPlaceMsg(null);
    setHistory([]);
    playTownSound("sparkle");
    showToast("↩️ 처음 모습으로 되돌렸어요");
  }, [home, showToast]);

  /** 바깥 아이템을 골랐을 때 — 방에서 고른 가구가 있으면 **그 자리에 교체**합니다. */
  const replaceSelected = (itemId: string) => {
    if (!home || !selected || !isMine) return;
    const from = placedEntry(selected);
    if (!from) {
      pickFromBag(itemId);
      return;
    }
    if (itemId === selected) {
      showToast("같은 가구예요 — 다른 가구를 골라 주세요");
      return;
    }
    const target = placedEntry(itemId);
    if (target) {
      // 둘 다 방에 있으면 자리를 맞바꿉니다(모양이 다르면 놓을 자리를 다시 고르기).
      const swapOk =
        canPlace(itemId, from.rot ?? 0, from.x, from.y, selected) &&
        canPlace(selected, target.rot ?? 0, target.x, target.y, itemId);
      if (swapOk) {
        rememberFurniture();
        update({
          furniture: home.furniture.map((row) => {
            if (row.item === selected) return { ...row, item: itemId };
            if (row.item === itemId) return { ...row, item: selected };
            return row;
          }),
        });
        setSelected(itemId);
        showToast(`🔄 ${itemName(selected)} ↔ ${itemName(itemId)} 자리를 바꿨어요`);
        playTownSound("sparkle");
        return;
      }
      showToast("그 가구는 이미 방에 있어요 — 옮길 자리를 먼저 비워 주세요");
      return;
    }
    const rot = from.rot ?? 0;
    if (canPlace(itemId, rot, from.x, from.y, selected)) {
      rememberFurniture();
      update({
        furniture: home.furniture.map((row) =>
          row.item === selected ? { item: itemId, x: row.x, y: row.y, rot } : row,
        ),
      });
      setSelected(itemId);
      showToast(`🔄 ${itemName(itemId)}(으)로 바꿨어요`);
      playTownSound("sparkle");
      return;
    }
    // 자리가 좁으면 들고 다시 놓게 합니다(무반응 금지).
    setCarry({ item: itemId, rot });
    setSelected(null);
    showToast("자리가 좁아요 — 초록 칸을 눌러 놓아 주세요");
  };

  /** 가구 바에서 가구를 눌렀을 때 — 고른 가구가 있으면 교체, 없으면 기존 규칙대로. */
  const pickFromDeco = (itemId: string) => {
    if (!isMine) return;
    if (carry?.item === itemId) {
      setCarry(null);
      return;
    }
    if (selected && selected !== itemId) {
      replaceSelected(itemId);
      return;
    }
    if (placedEntry(itemId) && selected !== itemId) {
      selectPlaced(itemId);
      return;
    }
    if (placedEntry(itemId)) {
      selectPlaced(itemId);
      return;
    }
    pickFromBag(itemId);
  };

  /** 🔄 90도씩 돌립니다 — 들고 있으면 그림을, 놓인 가구는 그 자리에서 돌려 봅니다. */
  const rotateCurrent = () => {
    if (!home || !isMine) return;
    if (carry) {
      setCarry({ ...carry, rot: (carry.rot + 90) % 360 });
      setPlaceMsg(null);
      playTownSound("sparkle");
      return;
    }
    if (!selected) return;
    const entry = placedEntry(selected);
    if (!entry) return;
    const rot = ((entry.rot ?? 0) + 90) % 360;
    if (!canPlace(entry.item, rot, entry.x, entry.y, entry.item)) {
      setPlaceMsg("🔴 돌리면 자리가 모자라요 — 옮긴 뒤에 돌려 주세요");
      return;
    }
    rememberFurniture();
    update({
      furniture: home.furniture.map((row) =>
        row.item === selected ? { ...row, rot } : row,
      ),
    });
    setPlaceMsg(null);
    playTownSound("sparkle");
  };

  const removeSelected = () => {
    if (!home || !selected || !isMine) return;
    const item = furnitureOwned.find((owned) => owned.id === selected);
    if (item?.basic) {
      setError("기본 가구는 치울 수 없어요. 자리만 옮길 수 있어요");
      return;
    }
    rememberFurniture();
    update({ furniture: home.furniture.filter((entry) => entry.item !== selected) });
    setSelected(null);
    setPlaceMsg(null);
    playTownSound("sparkle");
  };

  const cancelEdit = () => {
    setCarry(null);
    setSelected(null);
    setPlaceMsg(null);
  };

  /** 🛋️ 가구 하나를 다뤄요 — 눕기·앉기·음악 바꾸기 같은 작은 상호작용. */
  const runInteraction = (item: string) => {
    const act = interactionOf(item);
    if (!act) return;
    if (act.kind === "tv") {
      // 📺 TV 는 짧은 문구 대신 **오늘의 행동 MBTI 방송**을 켭니다.
      openTv();
      return;
    }
    if (act.kind === "music") {
      setTab("music");
      const track = tracks.find((entry) => entry.id === home?.bgm) ?? tracks[0];
      if (track?.file) void bgm.play(track.file);
      playTownSound("sparkle");
      showToast("🎵 아래 음악 탭에서 곡을 바꿔 보세요");
      return;
    }
    api3d.current?.sayBubble(act.line);
    showToast(`${act.emoji} ${act.line}`);
    playTownSound("sparkle");
  };

  /* 🔎 획득 경로 — 가구를 눌러 이 아이템이 어디서 나오는지 봅니다 */
  const [infoItem, setInfoItem] = useState<string | null>(null);
  const [craftMaster, setCraftMaster] = useState<CraftMaster | null>(null);

  const openInfo = (itemId: string) => {
    setInfoItem(itemId);
    if (!craftMaster) void loadCraftMaster().then(setCraftMaster);
    playTownSound("sparkle");
  };

  /** 3D 방에서 가구를 눌렀을 때 — 내 집이면 고르고, 남의 집이면 구경만. */
  /* ---------------- 🫳 v3.9.3 — 꾹 눌러 들기 · 끌어 옮기기 ---------------- */

  /** 무언가를 들고 있는가 — 배치 모드에서 가구를 골랐으면 0.18m 떠 있습니다. */
  const holding = Boolean(decorOpen && selected && (home?.furniture ?? []).some((row) => row.item === selected));

  /** 🫳 가구를 들여 올립니다(배치 모드에서 0.7초 꾹 누르면). */
  const liftFurniture = (item: string) => {
    if (!home || !isMine) return;
    const entry = placedEntry(item);
    if (!entry) return;
    setCarry(null);
    setPlaceMode(true);
    if (selected !== item) rememberFurniture();
    setSelected(item);
    setPlaceMsg(null);
    playTownSound("sparkle");
    showToast(`🫳 ${itemName(item)} — 끌어서 옮기고 ✓ 놓기로 내려놓아요`);
  };

  /** 🫳 배치 모드 밖에서 0.8초 꾹 누르면 배치 모드를 열고 그 가구를 듭니다. */
  const liftAuto = (item: string) => {
    if (!isMine) return;
    if (!decorOpen) openDecor();
    liftFurniture(item);
  };

  /** 🫳 든 가구를 손가락 밑 칸으로 옮깁니다(미리보기 — [✓ 적용]해야 저장). */
  const dragTo = (cx: number, cy: number) => {
    if (!home || !isMine || !selected) return;
    const entry = placedEntry(selected);
    if (!entry) return;
    const rot = entry.rot ?? 0;
    const [w, h] = footprintOf(entry.item, rot);
    const x = Math.max(0, Math.min(gridCols - w, cx - Math.floor(w / 2)));
    const y = Math.max(0, Math.min(gridRows - h, cy - Math.floor(h / 2)));
    if (x === entry.x && y === entry.y) return;
    if (!canPlace(entry.item, rot, x, y, entry.item)) return;
    update({
      furniture: home.furniture.map((row) => (row.item === selected ? { ...row, x, y } : row)),
    });
    setPlaceMsg(null);
  };

  /** ✓ 놓기 — 든 가구를 바닥에 내려놓습니다(지금 자리 그대로). */
  const dropSelected = () => {
    if (!selected) return;
    setSelected(null);
    setPlaceMsg(null);
    playTownSound("sparkle");
  };

  const tapFurniture = (item: string) => {
    if (!isMine) {
      runInteraction(item);
      return;
    }
    if (placeMode && !carry) {
      /* 🫳 배치 모드의 **탭은 들지 않습니다** — 방을 돌리다 스친 손가락에 가구가 들리면 안 됩니다.
         (2026-12-14 사용자 요청: 모바일 방 꾸미기 표준 = 꾹 눌러 들기) */
      showToast("🫳 가구를 0.7초 꾹 누르면 들려요");
      return;
    }
    if (placeMode || carry) {
      selectPlaced(item);
      return;
    }
    // 📺 TV 를 누르면 고르는 대신 방송을 켭니다(옮기기는 가구 배치에서).
    if (interactionOf(item)?.kind === "tv") {
      openTv();
      return;
    }
    selectPlaced(item);
  };

  /** 3D 방의 칸을 눌렀을 때 — 손에 든 가구를 그 자리에 놓습니다. */
  const tapCell = (cx: number, cy: number) => {
    if (!isMine) return;
    if (!carry) {
      showToast("아래 가구 바에서 가구를 골라 주세요");
      return;
    }
    placeAt(cx, cy);
  };

  /** 🏠 방 넓히기 — 별을 내고 14×14 + 테라스로. 한 번 더 눌러 확인합니다. */
  const askUpgrade = () => {
    if (!identity || !isMine || roomBusy) return;
    if (!roomConfirm) {
      setRoomConfirm(true);
      return;
    }
    void (async () => {
      setRoomBusy(true);
      setRoomConfirm(false);
      try {
        const result = await upgradeRoom(identity, 2);
        if (!alive.current) return;
        setHome((current) =>
          current
            ? {
                ...current,
                room_level: result.room_level,
                grid: result.grid ?? current.grid,
                room: {
                  level: result.room_level,
                  name: "통창 대형 룸 + 테라스",
                  desc: "탁 트인 14×14 방과 야외 테라스",
                  terrace: true,
                },
              }
            : current,
        );
        setError(null);
        showToast("🏠 방을 넓혔어요! 이제 14×14 + 테라스예요");
        playTownSound("sparkle");
        void refresh();
      } catch (caught) {
        if (!alive.current) return;
        setError(caught instanceof EconomyError ? caught.message : "방을 넓히지 못했어요");
      } finally {
        if (alive.current) setRoomBusy(false);
      }
    })();
  };

  /** 🚨 방명록 신고 — 사유를 고르고 관리실에 접수합니다. */
  const submitReport = async () => {
    if (!identity || !reportEntry || reportBusy) return;
    setReportBusy(true);
    setReportNotice(null);
    try {
      const result = await sendReport(identity, {
        kind: "guestbook",
        home: owner,
        refId: reportEntry.id,
        reason: reportReason,
        note: reportNote.trim(),
      });
      if (!alive.current) return;
      setReportNotice(result.message);
      setGuestNotice(result.message);
      setReportEntry(null);
      setReportNote("");
      showToast(result.message);
    } catch (caught) {
      if (!alive.current) return;
      setReportNotice(caught instanceof EconomyError ? caught.message : "신고를 접수하지 못했어요");
    } finally {
      if (alive.current) setReportBusy(false);
    }
  };

  /** 90·270도는 그림을 돌리고, 180도는 좌우로 뒤집습니다. */
  const artStyle = (rot: number, w: number, h: number): CSSProperties => {
    if (rot === 90 || rot === 270) {
      return {
        width: `${((h * CELL_RATIO) / w) * 100}%`,
        height: `${(w / (h * CELL_RATIO)) * 100}%`,
        transform: `translate(-50%, -50%) rotate(${rot}deg)`,
      };
    }
    return {
      width: "100%",
      height: "100%",
      transform: `translate(-50%, -50%)${rot === 180 ? " scaleX(-1)" : ""}`,
    };
  };

  const chooseTrack = (trackId: string, file?: string) => {
    if (!home) return;
    if (isMine) update({ bgm: trackId });
    if (file) void bgm.play(file);
  };

  const goMine = () => {
    if (typeof window !== "undefined") window.location.hash = "#/taerin-home";
    setWho("");
  };

  const needAvatar = () => {
    if (typeof window !== "undefined") window.location.hash = "#/taerin-avatar";
  };

  /** 🌊 파도타기 — 열린 남의 집 하나로 갑니다. */
  const rideWave = async () => {
    if (waveBusy) return;
    setWaveBusy(true);
    setWaveNotice(null);
    setFindOpen(false);
    try {
      const found = await fetchRandomHome(identity?.nickname ?? "");
      if (!alive.current) return;
      setLocked(false);
      setWaveNotice(`🌊 ${found.nickname}의 집에 도착했어요`);
      goHome(found.nickname);
      setWho(found.nickname);
    } catch (caught) {
      if (!alive.current) return;
      setWaveNotice(
        caught instanceof EconomyError
          ? caught.message
          : "지금은 파도타기를 할 수 없어요",
      );
    } finally {
      if (alive.current) setWaveBusy(false);
    }
  };

  /** 🔍 닉네임을 적어 친구 집으로 */
  const findFriend = () => {
    const name = findName.trim();
    if (!name) {
      setFindError("놀러 갈 친구의 아바타 이름을 적어 주세요");
      return;
    }
    if (identity && name === identity.nickname) {
      setFindError("그건 내 집이에요. 🏠 내 집으로 돌아갈게요");
      setFindOpen(false);
      setFindName("");
      goMine();
      return;
    }
    setFindError(null);
    setFindOpen(false);
    setWaveNotice(null);
    goHome(name);
    setWho(name);
    setFindName("");
  };

  /** 🔓/🔒 방문 열림 토글(집 주인) */
  const toggleVisit = async () => {
    if (!identity || !isMine || !home || visitBusy) return;
    setVisitBusy(true);
    setVisitNotice(null);
    try {
      const result = await setVisitAllowed(identity, !visitOpen);
      if (!alive.current) return;
      setHome({ ...home, allow_visit: result.allow_visit });
      setVisitNotice(
        result.allow_visit
          ? "🔓 방문 열림 — 이제 친구들이 파도타기로 놀러 올 수 있어요"
          : "🔒 방문 잠금 — 친구들이 들어올 수 없어요",
      );
    } catch (caught) {
      if (!alive.current) return;
      setVisitNotice(
        caught instanceof EconomyError ? caught.message : "방문 설정을 바꾸지 못했어요",
      );
    } finally {
      if (alive.current) setVisitBusy(false);
    }
  };

  /** 📝 방명록 남기기 */
  const submitGuest = async () => {
    if (!identity || guestBusy) return;
    const message = guestText.trim();
    if (!message) {
      setGuestError("방명록 내용을 적어 주세요");
      return;
    }
    setGuestBusy(true);
    setGuestError(null);
    setGuestNotice(null);
    try {
      const result = await writeGuestbook(identity, owner, message);
      if (!alive.current) return;
      setGuestbook((current) => [result.entry, ...current.filter((entry) => entry.id !== result.entry.id)]);
      setGuestText("");
      setGuestNotice(`📝 ${owner}의 집에 방명록을 남겼어요`);
      playTownSound("sparkle");
    } catch (caught) {
      if (!alive.current) return;
      setGuestError(
        caught instanceof EconomyError ? caught.message : "방명록을 남기지 못했어요",
      );
    } finally {
      if (alive.current) setGuestBusy(false);
    }
  };

  /** 🗑 방명록 지우기 — 집 주인이나 글쓴이 */
  const removeGuest = async (entry: GuestbookEntry) => {
    if (!identity || guestBusy) return;
    setGuestBusy(true);
    setGuestError(null);
    try {
      await deleteGuestbook(identity, owner, entry.id);
      if (!alive.current) return;
      setGuestbook((current) => current.filter((row) => row.id !== entry.id));
      setGuestNotice("🗑 방명록을 지웠어요");
    } catch (caught) {
      if (!alive.current) return;
      setGuestError(
        caught instanceof EconomyError ? caught.message : "방명록을 지우지 못했어요",
      );
    } finally {
      if (alive.current) setGuestBusy(false);
    }
  };

  const starChip = (
    <button
      type="button"
      className="taerin-home-star"
      onClick={() => setWalletOpen(true)}
      aria-label={`내 별 ${wallet?.stars ?? 0}개 · 출석부 열기`}
    >
      ⭐ <b>{wallet?.stars ?? 0}</b>
    </button>
  );

  if (!identity && !owner) {
    return (
      <div className="taerin-home-page">
        <header className="taerin-home-top">
          <TaerinExit />
          <h1>🏠 내 집</h1>
        </header>
        <div className="taerin-home-empty">
          <p>집에 들어가려면 먼저 내 아바타를 만들어 주세요.</p>
          <p>아바타 이름과 접속 키가 내 집·별·편지의 주인이 돼요.</p>
          <button type="button" className="btn btn--primary" onClick={needAvatar}>
            🧑‍🎨 아바타 만들기
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="taerin-home-page">
      {/*
       * 🏠 내 집 첫 화면(v3.5.0)
       * 2026-12-13 사용자 피드백: "집에 들어가면 3D 가 위에서 먼저 크게 보이고,
       * 맨 위에는 나가기만 — 나머지 단추·정보는 3D 아래로".
       * 그래서 머리글에는 **나가기(+집 이름)** 만 두고, 나머지 단추는
       * `.taerin-home-quick` 으로 내려 3D 방 **아래**(CSS order)에 놓습니다.
       */}
      <header className="taerin-home-top" data-edit-id="home-top">
        <TaerinExit editId="home-exit" />
        <h1>
          🏠 {isMine ? "내 집" : `${owner}의 집`}
        </h1>
      </header>

      {/* 🏠 친구 집에 놀러 왔을 때 — 함께 있는 사람·아바타·채팅(v3.6.0) */}
      {!isMine && visitRoom ? (
        <TaerinHomeVisitBar
          code={visitRoom}
          host={owner}
          nickname={identity?.nickname ?? ""}
          avatar={avatar.parts}
          identity={identity}
          onToast={setVisitNotice}
          onLeave={() => {
            window.location.hash = "#/taerin";
          }}
        />
      ) : null}

      <div className="taerin-home-quick" data-edit-id="home-quick">
        {transformLeft > 0 ? (
          <span className="taerin-home-transform" title="집에 있는 동안 변신 시간이 멈춰 있어요">
            ✨ {formatCountdown(transformLeft)} 멈춤
          </span>
        ) : null}
        <TaerinVersionBadge />
        {canManageVillage() ? (
          <button
            type="button"
            className="taerin-home-admin"
            onClick={() => setAdminOpen(true)}
            aria-label="마을 관리실 열기"
            title="마을 관리실"
          >
            🛡️
          </button>
        ) : null}
        {starChip}
        <button
          type="button"
          className="taerin-home-mail"
          onClick={() => setMailOpen(true)}
          aria-label={`우체통${unread ? ` · 새 편지 ${unread}통` : ""}`}
        >
          📮
          {unread ? <b>{unread}</b> : null}
        </button>
      </div>

      <div className="taerin-home-tools" data-edit-id="home-tools">
        <button
          type="button"
          className={`taerin-home-tvchip${daily?.unlocked ? " is-on" : ""}${
            tvOn ? " is-live" : ""
          }`}
          onClick={openTv}
          aria-label={`${progressLabel(daily)} — 오늘의 행동 MBTI 방송 켜기`}
        >
          {progressLabel(daily)}
        </button>
        <button
          type="button"
          className="taerin-home-tide"
          onClick={() => void rideWave()}
          disabled={waveBusy}
        >
          🌊 {waveBusy ? "파도를 찾는 중…" : "파도타기"}
        </button>
        <button
          type="button"
          className="taerin-home-find-btn"
          onClick={() => {
            setFindOpen((open) => !open);
            setFindError(null);
          }}
          aria-expanded={findOpen}
        >
          🔍 친구 집 놀러 가기
        </button>
        {isMine ? (
          <button
            type="button"
            className={`taerin-home-lock${visitOpen ? "" : " is-locked"}`}
            onClick={() => void toggleVisit()}
            disabled={visitBusy || !home}
            aria-pressed={!visitOpen}
            aria-label={visitOpen ? "방문 열림 — 누르면 잠김" : "방문 잠금 — 누르면 열림"}
          >
            {visitOpen ? "🔓 방문 열림" : "🔒 방문 잠금"}
          </button>
        ) : null}
      </div>
      {findOpen ? (
        <div className="taerin-home-find">
          <label>
            <span>놀러 갈 친구 아바타 이름</span>
            <input
              value={findName}
              onChange={(event) => setFindName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  findFriend();
                }
              }}
              maxLength={12}
              placeholder="예: 태린"
              aria-label="놀러 갈 친구 아바타 이름"
            />
          </label>
          <div className="taerin-home-find-actions">
            <button type="button" className="btn btn--primary" onClick={findFriend}>
              🚪 놀러 가기
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => setFindOpen(false)}>
              닫기
            </button>
          </div>
          {findError ? (
            <p className="taerin-home-error" role="status">
              {findError}
            </p>
          ) : null}
        </div>
      ) : null}
      {isMine && visitNotice ? (
        <p className="taerin-home-tools-note" role="status">
          {visitNotice}
        </p>
      ) : null}
      {!isMine && waveNotice ? (
        <p className="taerin-home-tools-note" role="status">
          {waveNotice}
        </p>
      ) : null}

      {visiting && !locked ? (
        <div className="taerin-home-visit">
          <span>
            👀 <b>{owner}</b>의 집 구경 중 — 방명록도 한 줄 남길 수 있어요
          </span>
          <div className="taerin-home-visit-actions">
            <button type="button" onClick={() => void rideWave()} disabled={waveBusy}>
              🌊 다음 파도타기
            </button>
            <button type="button" onClick={goMine}>
              🏠 내 집으로 돌아가기
            </button>
          </div>
        </div>
      ) : null}

      {loading ? (
        <div className="taerin-home-empty">
          <p>집 문을 여는 중…</p>
        </div>
      ) : locked ? (
        <div className="taerin-home-locked">
          <span className="taerin-home-locked-icon" aria-hidden="true">
            🔒
          </span>
          <h2>주인이 방문을 잠가 두었어요</h2>
          <p>
            {owner}의 집은 지금 손님을 받지 않아요.
            <br />
            다른 집으로 파도타기를 해 볼까요?
          </p>
          <div className="taerin-home-locked-actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => void rideWave()}
              disabled={waveBusy}
            >
              🌊 다른 집 파도타기
            </button>
            {identity ? (
              <button type="button" className="btn btn--ghost" onClick={goMine}>
                🏠 내 집으로
              </button>
            ) : null}
          </div>
          {waveNotice ? (
            <p className="taerin-home-tools-note" role="status">
              {waveNotice}
            </p>
          ) : null}
        </div>
      ) : error && !home ? (
        <div className="taerin-home-empty">
          <p>{error}</p>
          <button type="button" className="btn" onClick={() => void load()}>
            다시 열기
          </button>
        </div>
      ) : home ? (
        <>
          {isMine ? (
            <div className="taerin-home-room">
              <span className="taerin-home-room-name">🏠 {roomNow.name}</span>
              <span className="taerin-home-room-desc">{roomNow.desc}</span>
              {canUpgrade ? (
                <span className="taerin-home-room-actions">
                  <button
                    type="button"
                    className={`taerin-home-upgrade${roomConfirm ? " is-ask" : ""}`}
                    onClick={askUpgrade}
                    disabled={roomBusy}
                  >
                    {roomBusy
                      ? "넓히는 중…"
                      : roomConfirm
                        ? `⭐ ${ROOM_UPGRADE_COST}개를 써서 넓힐까요?`
                        : `🏠 방 넓히기 (14×14 + 테라스) ⭐${ROOM_UPGRADE_COST}`}
                  </button>
                  {roomConfirm ? (
                    <button
                      type="button"
                      className="taerin-home-upgrade-cancel"
                      onClick={() => setRoomConfirm(false)}
                    >
                      취소
                    </button>
                  ) : null}
                </span>
              ) : (
                <span className="taerin-home-room-max">✨ 가장 넓은 방</span>
              )}
            </div>
          ) : null}

          {!flat3d ? (
            <div
              className={`taerin-home-3d-area${decorOpen ? " is-deco-open" : ""}`}
              data-edit-id="home-3d-area"
            >
              {/* 🛋️ v3.9.3 — 사진 `6771`: 배치 모드에서 3줄 버튼이 3D 방을 덮어 바닥이 안 보였습니다.
                  배치 중에는 맨 위 **한 줄**(끝내기·실행 취소·앞벽·적용·되돌리기)만 남깁니다. */}
              <div
                className={`taerin-home-3d-bar${decorOpen ? " is-decor" : ""}`}
                role="group"
                aria-label="3D 방 도구"
              >
                <button
                  type="button"
                  className={decorOpen ? "is-on" : ""}
                  aria-pressed={decorOpen}
                  data-edit-id="home-deco-button"
                  onClick={toggleDecor}
                >
                  {decorOpen ? "← 끝내기" : "🛋️ 가구 배치"}
                </button>
                {isMine ? (
                  <button type="button" onClick={undo} disabled={history.length === 0}>
                    ↩ {decorOpen ? "취소" : "실행 취소"}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setFrontWall((mode) => (mode === "hidden" ? "ghost" : "hidden"))}
                  aria-pressed={frontWall === "ghost"}
                >
                  🧱 앞벽 {frontWall === "ghost" ? "비침" : "숨김"}
                </button>
                {decorOpen ? (
                  <>
                    <button type="button" className="is-apply" onClick={applyDecor} disabled={saving} data-edit-id="home-deco-top-apply">
                      ✓ 적용
                    </button>
                    <button type="button" onClick={revertDecor} disabled={saving} data-edit-id="home-deco-top-revert">
                      ↩️ 되돌리기
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" aria-label="왼쪽으로 돌리기" onClick={() => api3d.current?.orbit(0.32, 0)}>
                      ⟲
                    </button>
                    <button type="button" aria-label="오른쪽으로 돌리기" onClick={() => api3d.current?.orbit(-0.32, 0)}>
                      ⟳
                    </button>
                    <button type="button" onClick={() => api3d.current?.resetView()}>
                      🎥 시점
                    </button>
                    <button
                      type="button"
                      aria-label={tvOn ? "TV 끄기" : "TV 방송 켜기"}
                      aria-pressed={tvOn}
                      onClick={toggleTv}
                    >
                      {tvOn ? "📺 켜짐" : "📺 TV"}
                    </button>
                    {(
                      [
                        // 🪑 v3.9.7 — 앉기·눕기·서기 칩은 뻤습니다. 앉기는 가구 가까이에서만 뜨는
                        // 공통 칩(`TaerinSeatChip`)이 맡고, 눕기는 침대를 눌러서 합니다.
                        { id: "hug", label: "포옹", emoji: "🤗" },
                      ] as { id: string; label: string; emoji: string }[]
                    ).map((pose) => (
                      <button
                        key={pose.id}
                        type="button"
                        aria-pressed={poseNow === pose.id}
                        className={poseNow === pose.id ? "is-on" : ""}
                        onClick={() => {
                          const ok = api3d.current?.setPose(pose.id) ?? false;
                          if (ok) {
                            setPoseNow(pose.id);
                            showToast("🤗 포옹!");
                          }
                        }}
                      >
                        {pose.emoji} {pose.label}
                      </button>
                    ))}
                    <button type="button" onClick={() => setPanel((current) => (current === "closet" ? null : "closet"))}>
                      👗 옷장
                    </button>
                    <button type="button" aria-label="확대" onClick={() => api3d.current?.zoomBy(0.88)}>
                      🔍＋
                    </button>
                    <button type="button" aria-label="축소" onClick={() => api3d.current?.zoomBy(1.14)}>
                      🔍－
                    </button>
                  </>
                )}
              </div>
              <div className="taerin-home-3d-stage" data-edit-id="home-3d-stage">
              <Suspense
                fallback={
                  <div className="taerin-home-3d is-loading">
                    <span>🏠</span>
                    <p>방을 그리는 중…</p>
                  </div>
                }
              >
                <TaerinHome3D
                  level={roomNow.level}
                  wallpaper={home.wallpaper}
                  floor={home.floor}
                  furniture={home.furniture}
                  avatarParts={avatarParts}
                  placing={carry}
                  placeMode={placeMode}
                  selected={selected}
                  holding={holding}
                  frontWall={frontWall}
                  tvOn={tvOn}
                  apiRef={api3d}
                  onFail={() => setFlat3d(true)}
                  onTapFurniture={tapFurniture}
                  onTapFloor={() => undefined}
                  onTapCell={tapCell}
                  onNearChange={setNearItem}
                  onLiftFurniture={liftFurniture}
                  onLiftAuto={liftAuto}
                  onDragCell={dragTo}
                  onExit={() => {
                    window.location.hash = "#/taerin";
                  }}
                />
              </Suspense>
              {nearItem && !placeMode ? (
                <div className={`taerin-home-3d-acts${nearSeatItem ? " is-seat" : ""}`}>
                  {nearSeatItem ? (
                    /* 🪑 v3.9.7 — 의자·소파·쿠션 **가까이 있을 때만** 앉기 칩(다른 맵과 같은 칩). */
                    <TaerinSeatChip
                      state={seatChipState(poseNow === "sit", {
                        id: nearSeatItem,
                        kind: "chair",
                        label: interactionOf(nearSeatItem)?.label ?? "의자",
                        x: 0,
                        z: 0,
                      })}
                      place={interactionOf(nearSeatItem)?.label}
                      onSit={() => {
                        if (api3d.current?.setPose("sit")) setPoseNow("sit");
                        runInteraction(nearSeatItem);
                      }}
                      onStand={() => {
                        if (api3d.current?.setPose("stand")) setPoseNow("stand");
                        showToast("🧍 일어났어요");
                      }}
                    />
                  ) : interactionOf(nearItem) ? (
                    <button
                      type="button"
                      className="taerin-home-3d-act"
                      onClick={() => runInteraction(nearItem)}
                    >
                      {interactionOf(nearItem)!.emoji} {interactionOf(nearItem)!.label}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="taerin-home-3d-act is-info"
                    onClick={() => openInfo(nearItem)}
                  >
                    🔎 획득 경로
                  </button>
                </div>
              ) : null}
              {toast ? (
                <p className="taerin-home-3d-toast" role="status">
                  {toast}
                </p>
              ) : null}

              {/* 🫳 v3.9.3 — 든 가구를 내려놓는 **방 안 맨 아래 1줄 플로팅 바** (회전·치우기·놓기) */}
              {holding ? (
                <div
                  className="taerin-home-float"
                  role="group"
                  aria-label="든 가구 다루기"
                  data-edit-id="home-float-bar"
                >
                  <b aria-hidden="true">🫳 {itemName(selected ?? "")}</b>
                  <button type="button" onClick={rotateCurrent} data-edit-id="home-float-rotate">
                    🔄 회전
                  </button>
                  <button type="button" onClick={removeSelected} data-edit-id="home-float-remove">
                    🧺 치우기
                  </button>
                  <button type="button" className="is-drop" onClick={dropSelected} data-edit-id="home-float-drop">
                    ✓ 놓기
                  </button>
                </div>
              ) : null}
              </div>

              {/* 🛋️ v3.9.3 — 가구·벽지·바닥·음악 패널은 **3D 캔버스 바깥(바로 아래)** — 방을 가리지 않습니다 */}
              {isMine || visiting ? (
                <TaerinHomeDeco
                  open={decorOpen}
                  tab={tab as DecoKind}
                  canEdit={isMine}
                  pending={dirty}
                  saving={saving}
                  selectedName={selected ? itemName(selected) : carry ? `${itemName(carry.item)} (손에 듦)` : null}
                  selectedPlaced={Boolean(selected && placedEntry(selected))}
                  furniture={furnitureOwned.map((item) => ({
                    id: item.id,
                    name: item.name,
                    emoji: item.emoji,
                    price: item.price,
                    placed: Boolean(placedEntry(item.id)),
                  }))}
                  wallpapers={wallpapers.map((item) => ({
                    id: item.id,
                    name: item.name,
                    emoji: item.emoji,
                    price: item.price,
                    active: home.wallpaper === item.id,
                  }))}
                  floors={floors.map((item) => ({
                    id: item.id,
                    name: item.name,
                    emoji: item.emoji,
                    price: item.price,
                    active: home.floor === item.id,
                  }))}
                  tracks={tracks.map((item) => ({
                    id: item.id,
                    name: item.name,
                    emoji: item.emoji,
                    price: item.price,
                    file: item.file,
                    active: home.bgm === item.id,
                    playing: Boolean(bgm.playing && item.file && bgm.playing === item.file),
                  }))}
                  onTab={(next) => {
                    setTab(next);
                    if (next !== "furniture") {
                      setCarry(null);
                      setSelected(null);
                    }
                  }}
                  onToggle={toggleDecor}
                  onPickFurniture={pickFromDeco}
                  onWallpaper={(id) => {
                    update({ wallpaper: id });
                    playTownSound("sparkle");
                  }}
                  onFloor={(id) => {
                    update({ floor: id });
                    playTownSound("sparkle");
                  }}
                  onTrack={(id, file) => chooseTrack(id, file)}
                  onMove={() => {
                    startMove();
                    setPlaceMode(true);
                  }}
                  onRotate={rotateCurrent}
                  onRemove={removeSelected}
                  onCancelSelect={cancelEdit}
                  onApply={applyDecor}
                  onRevert={revertDecor}
                  hint={
                    carry
                      ? "초록 칸을 눌러 놓으세요 · 끌어서 방을 돌려 볼 수 있어요"
                      : selected
                        ? "다른 가구를 누르면 이 자리에 교체돼요"
                        : "가구를 누르면 방에서 반짝 골라져요 · 바닥을 눌러 걸어가요"
                  }
                />
              ) : null}
              {/* 🧩 v3.8.0 — 예전 가로 4버튼은 없앴습니다. 방명록·가구·옷장·상점은
                  3D 방 아래 **세로 아코디언 카드**로 하나만 남깁니다. */}



              <p className="taerin-home-3d-hint">
                끌어서 돌리기 · 두 손가락/휠로 줌 · 바닥을 눌러 걸어가기
              </p>
            </div>
          ) : null}

          {flat3d ? (
          <div
            className={`taerin-home-stage${carry ? " is-carrying" : ""}`}
            data-edit-id="home-stage"
            data-wallpaper={wallpaperSkin(home.wallpaper).id}
            data-floor={floorSkin(home.floor).id}
            ref={stageRef}
          >
            <div className="taerin-home-wall" aria-hidden="true">
              <span className="taerin-home-window">
                <span>🌙</span>
              </span>
              <span className="taerin-home-garland" />
              <span className="taerin-home-nameplate">🏠 {owner}의 집</span>
            </div>

            <div className="taerin-home-floor" role="group" aria-label="방 안 가구">
              {(home.furniture ?? []).map((entry) => {
                if (!ownedIds.has(entry.item)) return null;
                const item = furnitureOwned.find((owned) => owned.id === entry.item);
                if (!item) return null;
                const rot = entry.rot ?? 0;
                const [w, h] = footprintOf(entry.item, rot);
                const isJukebox = entry.item === "jukebox-basic";
                const picked = selected === entry.item;
                return (
                  <button
                    key={entry.item}
                    type="button"
                    className={`taerin-home-piece${picked ? " is-picked" : ""}${
                      carry?.item === entry.item ? " is-held" : ""
                    }${isJukebox && bgm.playing ? " is-playing" : ""}`}
                    style={{
                      left: `${(entry.x / gridCols) * 100}%`,
                      top: `${(entry.y / gridRows) * 100}%`,
                      width: `${(w / gridCols) * 100}%`,
                      height: `${(h / gridRows) * 100}%`,
                    }}
                    onClick={() => {
                      if (!isMine) {
                        if (isJukebox) setTab("music");
                        return;
                      }
                      if (carry) return;
                      if (picked) cancelEdit();
                      else selectPlaced(entry.item);
                    }}
                    aria-pressed={picked}
                    aria-label={`${item.name}${isJukebox ? " — 누르면 음악" : ""}`}
                  >
                    <span className="taerin-home-piece-art" style={artStyle(rot, w, h)}>
                      <FurnitureArt item={entry.item} />
                    </span>
                  </button>
                );
              })}

              <div className="taerin-home-avatar" aria-hidden="true">
                <TaerinAvatarArt parts={avatar.parts} className="taerin-home-avatar-art" label="내 아바타" />
              </div>

              {carry ? (
                <div
                  className="taerin-home-cells"
                  style={{
                    gridTemplateColumns: `repeat(${gridCols}, 1fr)`,
                    gridTemplateRows: `repeat(${gridRows}, 1fr)`,
                  }}
                >
                  {Array.from({ length: gridCols * gridRows }).map((_, index) => {
                    const x = index % gridCols;
                    const y = Math.floor(index / gridCols);
                    const ok = canPlace(carry.item, carry.rot, x, y, carry.item);
                    return (
                      <button
                        key={`${x}-${y}`}
                        type="button"
                        className={`taerin-home-cell ${ok ? "is-ok" : "is-bad"}`}
                        onClick={() => placeAt(x, y)}
                        aria-label={
                          ok
                            ? `${carry.item} 놓기 (${x + 1}열 ${y + 1}줄)`
                            : "여긴 놓을 수 없어요"
                        }
                      />
                    );
                  })}
                </div>
              ) : null}
            </div>

            {carry ? (
              <p className="taerin-home-carry" role="status">
                <FurnitureArt item={carry.item} className="taerin-home-carry-art" />
                {itemName(carry.item)} — 초록 칸을 눌러 놓아요 · 🔄 {carry.rot}°
              </p>
            ) : null}
          </div>
          ) : null}

          {/* 🫳 v3.9.3 — 3D 방에서는 방 안 1줄 플로팅 바와 가구 패널이 같은 일을 하므로
              예전 아래쪽 카드는 **2D 방(flat3d)에서만** 씁니다(같은 카드가 두 번 보이지 않게). */}
          {flat3d && isMine && (carry || selected) ? (
            <div className="taerin-home-edit" role="group" aria-label="가구 다루기">
              <div className="taerin-home-edit-info">
                <FurnitureArt item={carry?.item ?? selected ?? ""} className="taerin-home-edit-art" />
                <span>
                  <b>{itemName(carry?.item ?? selected ?? "")}</b>{" "}
                  <em>
                    {carry
                      ? `초록 칸에 놓아요 · 지금 ${carry.rot}°`
                      : `고른 가구 · 지금 ${placedEntry(selected ?? "")?.rot ?? 0}°`}
                  </em>
                </span>
              </div>
              <div className="taerin-home-edit-actions">
                {carry ? null : (
                  <button type="button" className="btn btn--ghost" onClick={startMove}>
                    ↔️ 옮기기
                  </button>
                )}
                <button type="button" className="btn btn--ghost" onClick={rotateCurrent}>
                  🔄 회전
                </button>
                {carry ? (
                  <button type="button" className="btn btn--ghost" onClick={cancelEdit}>
                    ✖ 그만두기
                  </button>
                ) : (
                  <button type="button" className="btn btn--ghost" onClick={removeSelected}>
                    🧺 치우기
                  </button>
                )}
                <button type="button" className="btn btn--primary" onClick={cancelEdit}>
                  ✓ 완료
                </button>
              </div>
              {placeMsg ? (
                <p className="taerin-home-place-msg" role="status">
                  {placeMsg}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="taerin-home-now">
            <span>
              🎵 {currentTrack ? `${currentTrack.emoji} ${currentTrack.name}` : "음악 없음"}
            </span>
            {currentTrack?.file ? (
              <button
                type="button"
                className="taerin-home-play"
                onClick={() => {
                  const file = currentTrack.file;
                  if (!file) return;
                  if (bgm.playing === file) bgm.pause();
                  else void bgm.play(file);
                }}
                aria-label={bgm.playing === currentTrack.file ? "음악 멈추기" : "음악 틀기"}
              >
                {bgm.playing === currentTrack.file ? "⏸ 멈춤" : "▶️ 틀기"}
              </button>
            ) : null}
            {isMine ? (
              <button type="button" className="taerin-home-shop-btn" onClick={() => setShopOpen(true)}>
                🛒 상점
              </button>
            ) : null}
          </div>

          {/* 🧩 v3.8.0 — 세로 아코디언 카드: 누른 카드 **바로 아래**로 내용이 펼쳐지고
              나머지 카드는 자연스럽게 밑으로 밀립니다(다시 누르면 접혀 올라옴). */}
          <div className="taerin-home-accordion" aria-label="내 집 패널" data-edit-id="home-accordion">
            <section className={`taerin-home-acc${panel === "guestbook" ? " is-open" : ""}`}>
              <button
                type="button"
                className="taerin-home-acc-head"
                aria-expanded={panel === "guestbook"}
                aria-controls="taerin-home-acc-guestbook"
                onClick={() => setPanel((current) => (current === "guestbook" ? null : "guestbook"))}
              >
                <span className="taerin-home-acc-label">📝 방명록</span>
                {guestbook.length ? <b className="taerin-home-acc-badge">{guestbook.length}</b> : null}
                <span className="taerin-home-acc-caret" aria-hidden="true">{panel === "guestbook" ? "▴" : "▾"}</span>
              </button>
              <div
                className="taerin-home-acc-body"
                id="taerin-home-acc-guestbook"
                hidden={panel !== "guestbook"}
              >
          <section className="taerin-home-guestbook" aria-label="방명록">
            <header className="taerin-home-guestbook-head">
              <h2>
                📝 방명록 <small>{guestbook.length}</small>
              </h2>
              <span>{isMine ? "우리 집에 다녀간 흔적" : "다녀간 흔적을 남겨 보세요"}</span>
            </header>

            {identity ? (
              <div className="taerin-home-guest-write">
                <input
                  value={guestText}
                  onChange={(event) => setGuestText(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      void submitGuest();
                    }
                  }}
                  maxLength={GUEST_MAX}
                  placeholder={isMine ? "내 집 방명록에 한 줄 남기기" : `${owner}에게 한 줄 남기기`}
                  aria-label="방명록 내용"
                />
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => void submitGuest()}
                  disabled={guestBusy || !guestText.trim()}
                >
                  {guestBusy ? "⋯" : "남기기"}
                </button>
              </div>
            ) : (
              <p className="taerin-home-guest-login">
                방명록은 아바타를 만든 친구끼리 남길 수 있어요.{" "}
                <button type="button" onClick={needAvatar}>
                  🧑‍🎨 아바타 만들기
                </button>
              </p>
            )}

            {guestError ? (
              <p className="taerin-home-error" role="status">
                {guestError}
              </p>
            ) : null}
            {guestNotice ? (
              <p className="taerin-home-guest-notice" role="status">
                {guestNotice}
              </p>
            ) : null}

            {guestbook.length === 0 ? (
              <p className="taerin-home-guest-empty">아직 방명록이 없어요. 첫 글을 남겨 보세요!</p>
            ) : (
              <ul className="taerin-home-guest-list">
                {guestbook.map((entry) => {
                  const canDelete = Boolean(identity) && (isMine || identity?.nickname === entry.author);
                  return (
                    <li key={entry.id} className="taerin-home-guest-item">
                      <div className="taerin-home-guest-item-head">
                        <b>🐾 {entry.author}</b>
                        <em>{guestWhen(entry.created_at)}</em>
                        {canDelete ? (
                          <button
                            type="button"
                            className="taerin-home-guest-del"
                            onClick={() => void removeGuest(entry)}
                            disabled={guestBusy}
                            aria-label={`${entry.author}의 방명록 지우기`}
                          >
                            🗑
                          </button>
                        ) : null}
                        {identity && entry.author !== identity.nickname ? (
                          <button
                            type="button"
                            className="taerin-home-guest-report"
                            onClick={() => {
                              setReportEntry(entry);
                              setReportNotice(null);
                              setReportNote("");
                            }}
                            aria-label={`${entry.author}의 방명록 신고`}
                            title="신고하기"
                          >
                            🚨
                          </button>
                        ) : null}
                      </div>
                      <p>{entry.message}</p>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
              </div>
            </section>

            {/* 🛋️ v3.9.2 — 3D 방이 있으면 가구·꾸미기는 **방 안쪽 아래 바**가 맡습니다.
                아래 아코디언은 WebGL 을 못 쓰는 기기의 2D 방에서만 남깁니다. */}
            {flat3d ? (
              <section className={`taerin-home-acc${panel === "decor" ? " is-open" : ""}`}>
                <button
                  type="button"
                  className="taerin-home-acc-head"
                  aria-expanded={panel === "decor"}
                  aria-controls="taerin-home-acc-decor"
                  onClick={() => {
                    cancelEdit();
                    setPanel((current) => (current === "decor" ? null : "decor"));
                  }}
                >
                  <span className="taerin-home-acc-label">🛋️ 가구·꾸미기</span>
                  <span className="taerin-home-acc-caret" aria-hidden="true">{panel === "decor" ? "▴" : "▾"}</span>
                </button>
                <div className="taerin-home-acc-body" id="taerin-home-acc-decor" hidden={panel !== "decor"}>
            <nav className="taerin-home-tabs" aria-label="집 꾸미기 종류" hidden={panel !== "decor"}>
              {TABS.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  className={tab === entry.id ? "is-on" : ""}
                  aria-pressed={tab === entry.id}
                  onClick={() => {
                    setTab(entry.id);
                    if (entry.id !== "furniture") cancelEdit();
                  }}
                >
                  <span aria-hidden="true">{entry.emoji}</span> {entry.label}
                </button>
              ))}
            </nav>

            <section
              className="taerin-home-drawer"
              aria-label={`${TABS.find((entry) => entry.id === tab)?.label ?? ""} 목록`}
              hidden={panel !== "decor"}
            >
              {tab === "furniture" ? (
                furnitureOwned.length === 0 ? (
                  <p className="taerin-home-hint">가구가 없어요. 상점에서 별로 사 보세요.</p>
                ) : (
                  <ul className="taerin-home-items is-furniture">
                    {furnitureOwned.map((item) => {
                      const placed = placedEntry(item.id);
                      const isPicked = selected === item.id || carry?.item === item.id;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            className={`${isPicked ? "is-on" : ""}${placed ? " is-placed" : ""}`}
                            onClick={() => pickFromBag(item.id)}
                            disabled={!isMine}
                            aria-pressed={isPicked}
                            aria-label={`${item.name}${placed ? " — 방에 놓여 있어요. 누르면 고르고 옮길 수 있어요" : " — 누르면 방에 놓아요"}`}
                          >
                            <span className="taerin-home-item-art" aria-hidden="true">
                              <FurnitureArt item={item.id} />
                            </span>
                            <b>{item.name}</b>
                            <em>
                              {placed
                                ? "방에 있음 · 눌러서 옮기기"
                                : item.price
                                  ? `⭐ ${item.price}`
                                  : "기본"}
                            </em>
                          </button>
                          {isPicked ? (
                            <div className="taerin-home-item-actions">
                              {carry?.item === item.id ? (
                                <button type="button" className="btn btn--ghost" onClick={cancelEdit}>
                                  ✖ 그만두기
                                </button>
                              ) : (
                                <button type="button" className="btn btn--ghost" onClick={startMove}>
                                  ↔️ 옮기기
                                </button>
                              )}
                              <button type="button" className="btn btn--ghost" onClick={rotateCurrent}>
                                🔄 회전
                              </button>
                              {carry?.item === item.id ? null : (
                                <button type="button" className="btn btn--ghost" onClick={removeSelected}>
                                  🧺 치우기
                                </button>
                              )}
                            </div>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )
              ) : null}

              {tab === "wallpaper" ? (
                <ul className="taerin-home-items is-surface">
                  {wallpapers.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={home.wallpaper === item.id ? "is-on" : ""}
                        onClick={() => {
                          update({ wallpaper: item.id });
                          playTownSound("sparkle");
                        }}
                        disabled={!isMine}
                      >
                        <span aria-hidden="true">{item.emoji}</span>
                        <b>{item.name}</b>
                        <em>{home.wallpaper === item.id ? "지금 벽지" : item.price ? `⭐ ${item.price}` : "기본"}</em>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}

              {tab === "floor" ? (
                <ul className="taerin-home-items is-surface">
                  {floors.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={home.floor === item.id ? "is-on" : ""}
                        onClick={() => {
                          update({ floor: item.id });
                          playTownSound("sparkle");
                        }}
                        disabled={!isMine}
                      >
                        <span aria-hidden="true">{item.emoji}</span>
                        <b>{item.name}</b>
                        <em>{home.floor === item.id ? "지금 바닥" : item.price ? `⭐ ${item.price}` : "기본"}</em>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}

              {tab === "music" ? (
                <ul className="taerin-home-items is-music">
                  {tracks.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={`${home.bgm === item.id ? "is-on" : ""}${
                          bgm.playing && bgm.playing === item.file ? " is-playing" : ""
                        }`}
                        onClick={() => chooseTrack(item.id, item.file)}
                        disabled={!isMine && !item.file}
                      >
                        <span aria-hidden="true">
                          {bgm.playing && bgm.playing === item.file ? "⏸" : "▶️"}
                        </span>
                        <b>{item.name}</b>
                        <em>{item.price ? `⭐ ${item.price}` : "기본"}</em>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}

              {isMine ? (
                <p className="taerin-home-save" role="status">
                  {saving ? "저장 중…" : dirty ? "바꾼 내용을 저장하고 있어요" : savedAt ? `${savedAt} 저장됨` : "자동 저장돼요"}
                </p>
              ) : (
                <p className="taerin-home-save">친구 집은 구경만 할 수 있어요</p>
              )}
              {error && home ? (
                <p className="taerin-home-error" role="status">
                  {error}
                </p>
              ) : null}
            </section>
                </div>
              </section>
            ) : null}

            <section className={`taerin-home-acc${panel === "closet" ? " is-open" : ""}`}>
              <button
                type="button"
                className="taerin-home-acc-head"
                aria-expanded={panel === "closet"}
                aria-controls="taerin-home-acc-closet"
                onClick={() => setPanel((current) => (current === "closet" ? null : "closet"))}
              >
                <span className="taerin-home-acc-label">👗 옷장</span>
                <span className="taerin-home-acc-caret" aria-hidden="true">{panel === "closet" ? "▴" : "▾"}</span>
              </button>
              {panel === "closet" ? (
                <div className="taerin-home-acc-body" id="taerin-home-acc-closet">
                  <section className="taerin-home-panel" aria-label="내 집 옷장">
                    <TaerinCloset
                      identity={identity}
                      parts={avatarParts}
                      onParts={(next) => setAvatarParts(next)}
                      onNeedAvatar={needAvatar}
                    />
                  </section>
                </div>
              ) : null}
            </section>

            <section className={`taerin-home-acc${panel === "shop" ? " is-open" : ""}`}>
              <button
                type="button"
                className="taerin-home-acc-head"
                aria-expanded={panel === "shop"}
                aria-controls="taerin-home-acc-shop"
                onClick={() => {
                  if (!identity) {
                    needAvatar();
                    return;
                  }
                  setPanel((current) => (current === "shop" ? null : "shop"));
                }}
              >
                <span className="taerin-home-acc-label">🛒 상점</span>
                <span className="taerin-home-acc-caret" aria-hidden="true">{panel === "shop" ? "▴" : "▾"}</span>
              </button>
              {panel === "shop" && identity ? (
                <div className="taerin-home-acc-body" id="taerin-home-acc-shop">
                  <TaerinShop
                    open
                    embedded
                    onClose={() => setPanel(null)}
                    identity={identity}
                    wallet={wallet}
                    onWallet={setCachedWallet}
                    onNeedAvatar={needAvatar}
                    onBought={(itemId) => {
                      setTab((current) => {
                        const item = inventory.find((entry) => entry.id === itemId);
                        if (!item) return current;
                        if (item.slot === "furniture") return "furniture";
                        if (item.slot === "wallpaper") return "wallpaper";
                        if (item.slot === "floor") return "floor";
                        return "music";
                      });
                    }}
                  />
                </div>
              ) : null}
            </section>
          </div>

        </>
      ) : null}

      {shopOpen && identity ? (
        <TaerinShop
          open={shopOpen}
          onClose={() => {
            setShopOpen(false);
            void load();
          }}
          identity={identity}
          wallet={wallet}
          onWallet={setCachedWallet}
          onNeedAvatar={needAvatar}
          onBought={(itemId) => {
            setTab((current) => {
              const item = inventory.find((entry) => entry.id === itemId);
              if (!item) return current;
              if (item.slot === "furniture") return "furniture";
              if (item.slot === "wallpaper") return "wallpaper";
              if (item.slot === "floor") return "floor";
              return "music";
            });
          }}
        />
      ) : null}

      <TaerinAttendanceSheet
        open={walletOpen}
        onClose={() => setWalletOpen(false)}
        identity={identity}
        wallet={wallet ?? getCachedWallet()}
        onWallet={(next: Wallet) => {
          setCachedWallet(next);
          void refresh();
        }}
        onNeedAvatar={needAvatar}
        onOpenHome={() => setWalletOpen(false)}
      />

      <TaerinMailbox
        open={mailOpen}
        onClose={() => {
          setMailOpen(false);
          void refresh();
        }}
        identity={identity}
        wallet={wallet}
        onWallet={setCachedWallet}
        onUnread={setUnread}
        onNeedAvatar={needAvatar}
      />

      {reportEntry ? (
        <div className="taerin-home-report-sheet" role="dialog" aria-modal="true" aria-label="방명록 신고">
          <header className="taerin-home-report-head">
            <b>🚨 신고하기</b>
            <button type="button" onClick={() => setReportEntry(null)} aria-label="신고 닫기">
              ✕
            </button>
          </header>
          <p className="taerin-home-report-author">🐾 {reportEntry.author}의 글</p>
          <p className="taerin-home-report-text">{reportEntry.message}</p>
          <div className="taerin-home-report-reasons" role="group" aria-label="신고 사유">
            {["욕설·비속어", "광고·홍보", "도배·반복", "기타"].map((reason) => (
              <button
                key={reason}
                type="button"
                className={reportReason === reason ? "is-on" : ""}
                aria-pressed={reportReason === reason}
                onClick={() => setReportReason(reason)}
              >
                {reason}
              </button>
            ))}
          </div>
          <input
            value={reportNote}
            onChange={(event) => setReportNote(event.target.value)}
            maxLength={100}
            placeholder="관리자에게 덧붙일 말 (선택)"
            aria-label="신고 덧붙임"
          />
          {reportNotice ? (
            <p className="taerin-home-report-notice" role="status">
              {reportNotice}
            </p>
          ) : null}
          <div className="taerin-home-report-actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => void submitReport()}
              disabled={reportBusy}
            >
              {reportBusy ? "접수 중…" : "신고 접수"}
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => setReportEntry(null)}>
              취소
            </button>
          </div>
          <p className="taerin-home-report-hint">
            신고한 글은 관리실에서 확인해요. 거짓 신고는 하지 말아 주세요.
          </p>
        </div>
      ) : null}

      <TaerinAdminPanel
        open={adminOpen}
        pass={adminPass}
        onClose={() => setAdminOpen(false)}
        onPassChanged={setAdminPass}
      />

      <TaerinTvReport
        open={tvOpen}
        nickname={identity?.nickname || owner}
        report={daily}
        loading={tvLoading}
        error={tvError}
        onClose={closeTv}
        onGoVillage={() => {
          setTvOpen(false);
          window.location.hash = "#/taerin";
        }}
        onRefresh={() => void loadDaily(true)}
      />

      {infoItem ? (
        <div className="taerin-craft-backdrop" role="presentation" onClick={() => setInfoItem(null)}>
          <div
            className="taerin-craft-sheet is-detail"
            role="dialog"
            aria-modal="true"
            aria-label="가구 정보"
            onClick={(event) => event.stopPropagation()}
          >
            {craftMaster ? (
              <TaerinItemDetail
                itemId={infoItem}
                master={craftMaster}
                counts={inventory.reduce<Record<string, number>>((all, item) => {
                  all[item.id] = item.qty ?? 1;
                  return all;
                }, {})}
                onClose={() => setInfoItem(null)}
                onGuide={(target) => {
                  setInfoItem(null);
                  window.location.hash = target.place
                    ? `#/taerin?guide=${target.place}`
                    : `#/taerin-field?zone=${target.zone ?? "forest"}${
                        target.node
                          ? `&target=node:${target.node}`
                          : target.monster
                            ? `&target=monster:${target.monster}`
                            : ""
                      }`;
                }}
              />
            ) : (
              <p className="taerin-detail-loading">획득 경로를 불러오는 중…</p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
