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
import { TaerinAvatarArt } from "./TaerinAvatarArt";
import { TaerinMapBoard } from "./TaerinWorldMap";
import { COSTUME_LINES, type MulboraCostume } from "./TaerinTown";
import { useTaerinTown } from "../lib/useTaerinTown";
import { useTaerinBoards, badgeText, CROWN_EMOJI, type LeagueBadge } from "../lib/taerinBoards";
import {
  AVATAR_OPTIONS,
  describeAvatarParts,
  hasStoredAvatarIdentity,
  isAdminUnlocked,
  loadStoredAvatar,
  recallAvatarName,
} from "../lib/taerinAvatar";
import {
  CHAT_BUBBLE_MS,
  CHAT_HISTORY_LIMIT,
  appendChatLine,
  cleanChatText,
  makeChatLine,
  type ChatLine,
} from "../lib/taerinChat";
import { EMOTES, EMOTE_HELP, parseEmoteCommand, type EmoteDef } from "../lib/taerinEmotes";
import {
  DEFAULT_GATE_SIGN,
  canEditGate,
  readGateSign,
  saveGateSign,
  GATE_SUBTITLE_MAX,
  GATE_TITLE_MAX,
  type GateSign,
} from "../lib/taerinGateSign";
import { shareWorld } from "../lib/taerinShare";
import {
  WALK_SPEED_STEPS,
  nextWalkStep,
  readWalkStep,
  saveWalkStep,
  walkSpeedOf,
  walkSpeedOption,
  type WalkSpeedStep,
} from "../lib/taerinWalkSpeed";
import { playTownSound } from "../lib/taerinTownAudio";
import { createTaerinWorld, type TaerinWorld, type WorldBeat } from "../lib/taerinWorld";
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
  { href: "#/taerin-lounge", emoji: "🛋️", label: "휴게실" },
  { href: "#/taerin-school", emoji: "🏫", label: "학교" },
  { href: "#/taerin-study", emoji: "📚", label: "독서실" },
  { href: "#/taerin-avatar", emoji: "🧑‍🎨", label: "아바타" },
];

export interface TaerinWorld3DProps {
  /** 첫 화면(#/)인지 — 왼쪽 위 '홈으로' 버튼을 감춥니다 */
  home: boolean;
  /** 2D 로 보기 (첫 화면이면 클래식 카드 목록, 지도면 2D 지도) */
  onShowFlat: () => void;
  onStart: (mode: "lite" | "deep") => void;
  onStartMode: (mode: "kids" | "mz") => void;
  onStartSurvival: () => void;
  /** WebGL 을 못 켰을 때 — 부모가 2D 로 넘깁니다 */
  onFail: () => void;
}

export function TaerinWorld3D({
  home,
  onShowFlat,
  onStart,
  onStartMode,
  onStartSurvival,
  onFail,
}: TaerinWorld3DProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<TaerinWorld | null>(null);
  const labelRefs = useRef(new Map<string, HTMLElement>());
  const sizeRef = useRef({ width: 0, height: 0 });
  const navigatingRef = useRef(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const town = useTaerinTown();
  const townRef = useRef(town);
  townRef.current = town;

  const boards = useTaerinBoards();
  const [toast, setToast] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [leagueOpen, setLeagueOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [mapPick, setMapPick] = useState<WorldPlace | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [hintVisible, setHintVisible] = useState(true);

  /* 걷기 속도 1·2·3단계 — 고른 단계는 기기에 남겨 다시 와도 그대로 */
  const [walkStep, setWalkStep] = useState<WalkSpeedStep>(() => readWalkStep());
  const walkOption = walkSpeedOption(walkStep);

  /* 한마디(채팅) — 지금은 내 말풍선 하나, 나중에 함께 쓰는 채팅으로 늘릴 수 있게 */
  const [chatOpen, setChatOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [chatLines, setChatLines] = useState<ChatLine[]>([]);
  const [say, setSay] = useState<ChatLine | null>(null);

  /* 문 앞 안내 */
  const nearRef = useRef<string | null>(null);
  const [nearDoor, setNearDoor] = useState<WorldPlace | null>(null);

  /* 입구 현판 — 주인은 글자를 고칠 수 있습니다 */
  const adminUnlocked = useMemo(() => isAdminUnlocked(), []);
  const [gateSign, setGateSign] = useState<GateSign>(() => readGateSign());
  const [gateEditOpen, setGateEditOpen] = useState(false);
  const [gateTitleDraft, setGateTitleDraft] = useState(() => readGateSign().title);
  const [gateSubtitleDraft, setGateSubtitleDraft] = useState(() => readGateSign().subtitle);

  const miniDotRef = useRef<HTMLDivElement | null>(null);
  const bigDotRef = useRef<HTMLDivElement | null>(null);

  const name = useMemo(() => recallAvatarName().trim(), []);
  const avatar = useMemo(() => loadStoredAvatar(), []);
  /** 아직 아바타를 만들지 않은 신규 방문자 — 길만 둘러보고, 게임은 모두 그대로 쓸 수 있습니다. */
  const hasAvatar = useMemo(() => hasStoredAvatarIdentity(), []);
  const [guestPromptOpen, setGuestPromptOpen] = useState(false);
  const starNickname = boards.study.plates.star.nickname;
  const iAmStar = Boolean(starNickname && name && name === starNickname);

  const [look] = useState<MulboraCostume>(() => {
    if (Math.random() >= 0.35) return "none";
    const pool: MulboraCostume[] = ["detective", "astronaut", "cat", "santa", "rain"];
    return pool[Math.floor(Math.random() * pool.length)] ?? "none";
  });

  const handlers = useRef({ onStart, onStartMode, onStartSurvival, onFail });
  handlers.current = { onStart, onStartMode, onStartSurvival, onFail };

  const toastTimer = useRef<number | null>(null);
  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  const sayTimer = useRef<number | null>(null);
  const showSay = useCallback((text: string) => {
    const line = makeChatLine(text, recallAvatarName().trim() || "나");
    if (!line.text) return;
    setChatLines((previous) => appendChatLine(previous, line, CHAT_HISTORY_LIMIT));
    setSay(line);
    if (sayTimer.current !== null) window.clearTimeout(sayTimer.current);
    sayTimer.current = window.setTimeout(() => setSay(null), CHAT_BUBBLE_MS);
  }, []);

  const hideHint = useCallback(() => setHintVisible(false), []);

  /* ---------------- 건물·안내판 누르기 ---------------- */
  const goToPlace = useCallback(
    (place: WorldPlace) => {
      const action = place.action;
      if (action.kind === "soon") {
        playTownSound("sparkle");
        showToast(SOON_MESSAGE);
        return;
      }
      if (action.kind === "map") {
        hideHint();
        setSheetOpen(true);
        return;
      }

      // 돌아왔을 때 그 건물 문 앞에 서 있도록 자리를 기억합니다.
      navigatingRef.current = true;
      const step = doorStepFor(place);
      savePosition({ x: step.x, z: step.z });
      playTownSound("sparkle");

      if (action.kind === "route") {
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
    [hideHint, showToast],
  );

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
        startAt: readSavedPosition(),
        speed: walkSpeedOf(readWalkStep()),
        gateTitle: gateSign.title,
        gateSubtitle: gateSign.subtitle,
        hidePlayer: !hasAvatar,
        onContextLost: () => handlers.current.onFail(),
      });
    } catch {
      handlers.current.onFail();
      return;
    }
    worldRef.current = world;
    setReady(true);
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

    let raf = 0;
    let last = performance.now();
    const applyBeat = (beat: WorldBeat) => {
      const element = labelRefs.current.get(beat.key);
      if (!element) return;
      if (!beat.visible) {
        element.style.visibility = "hidden";
        return;
      }
      // 화면 가장자리·위아래 바에 가리지 않게 조금 안쪽으로 당깁니다.
      const edge = 54;
      const x = Math.min(sizeRef.current.width - edge, Math.max(edge, beat.x));
      const y = Math.min(sizeRef.current.height - 96, Math.max(62, beat.y));
      element.style.visibility = "visible";
      element.style.opacity = String(beat.opacity);
      element.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -100%)`;
    };
    const loop = (now: number) => {
      raf = window.requestAnimationFrame(loop);
      const dt = (now - last) / 1000;
      last = now;
      if (document.hidden) return;
      world.frame(dt);
      const { width, height } = sizeRef.current;
      if (width > 0 && height > 0) world.syncLabels(width, height, applyBeat);

      // 미니맵·전체 지도 위의 내 점 — React 를 거치지 않고 바로 옮깁니다.
      const pose = world.playerPose();
      const spot = mapPercent(pose.x, pose.z);
      for (const dot of [miniDotRef.current, bigDotRef.current]) {
        if (!dot) continue;
        dot.style.left = `${spot.left}%`;
        dot.style.top = `${spot.top}%`;
        dot.style.setProperty("--heading", `${(pose.heading * 180) / Math.PI}deg`);
      }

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
      if (!navigatingRef.current) savePosition(world.playerPosition());
      world.dispose();
      worldRef.current = null;
    };
    // 한 번만 만듭니다. 아바타·이름은 화면에 들어올 때 정해집니다.
  }, []);

  useEffect(() => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    return () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
      if (sayTimer.current !== null) window.clearTimeout(sayTimer.current);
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

  useEffect(() => {
    if (!chatOpen) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [chatOpen]);

  const closeAll = useCallback(() => {
    setSheetOpen(false);
    setLeagueOpen(false);
    setMapOpen(false);
    setMapPick(null);
    setProfileOpen(false);
    setGateEditOpen(false);
  }, []);

  useEffect(() => {
    if (!sheetOpen && !leagueOpen && !mapOpen && !profileOpen && !gateEditOpen && !chatOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (chatOpen) setChatOpen(false);
      else closeAll();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheetOpen, leagueOpen, mapOpen, profileOpen, gateEditOpen, chatOpen, closeAll]);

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
    navigatingRef.current = true;
    window.location.hash = "#/taerin-avatar";
  }, []);

  /** 아바타가 없을 때는 먼저 만들도록 안내합니다. */
  const needAvatar = useCallback(() => {
    playTownSound("sparkle");
    setGuestPromptOpen(true);
  }, []);
  const runEmote = useCallback(
    (def: EmoteDef) => {
      const played = worldRef.current?.playEmote(def.id) ?? false;
      if (!played) return;
      playTownSound("sparkle");
      hideHint();
      setChatOpen(false);
      if (def.say) showSay(def.say);
    },
    [hideHint, showSay],
  );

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
    setDraft("");
    setChatOpen(false);
    playTownSound("sparkle");
    showSay(text);
  }, [draft, runEmote, showSay, showToast]);

  /* ---------------- 현판 (주인만 고치기) ---------------- */
  const openGate = useCallback(() => {
    if (!canEditGate(adminUnlocked)) {
      playTownSound("sparkle");
      showToast(`🪧 ${gateSign.title} — 현판은 주인만 고칠 수 있어요`);
      return;
    }
    setGateTitleDraft(gateSign.title);
    setGateSubtitleDraft(gateSign.subtitle);
    setGateEditOpen(true);
  }, [adminUnlocked, gateSign, showToast]);

  const saveGate = useCallback(() => {
    const next = saveGateSign(gateTitleDraft, gateSubtitleDraft);
    setGateSign(next);
    worldRef.current?.setGateTitle(next.title, next.subtitle);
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
  const pointer = useRef({ id: -1, sx: 0, sy: 0, moved: 0, time: 0, dragging: false });

  const handleTapAt = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      const world = worldRef.current;
      if (!canvas || !world) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1);

      const hit = world.hitTest(ndcX, ndcY);
      if (hit?.kind === "player") {
        setProfileOpen(true);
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
      world.walkToPointer(ndcX, ndcY);
    },
    [goToPlace, look, openGate],
  );

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (pointer.current.id !== -1) return;
    const state = pointer.current;
    state.id = event.pointerId;
    state.sx = event.clientX;
    state.sy = event.clientY;
    state.moved = 0;
    state.time = performance.now();
    state.dragging = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    hideHint();
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const state = pointer.current;
    if (state.id !== event.pointerId) return;
    const dx = event.clientX - state.sx;
    const dy = event.clientY - state.sy;
    state.moved = Math.max(state.moved, Math.hypot(dx, dy));
    if (!state.dragging && state.moved > 10) state.dragging = true;
    if (!state.dragging) return;
    // 손가락이 닿았을 때로부터 민 만큼이 "걷는 방향과 세기"입니다 —
    // 밀고 있으면 그 방향으로 일정한 산책 속도로 계속 걷습니다.
    worldRef.current?.dragBy(dx, dy);
  };

  const onPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const state = pointer.current;
    if (state.id !== event.pointerId) return;
    state.id = -1;
    if (state.dragging) {
      worldRef.current?.endDrag();
      return;
    }
    if (state.moved < 12 && performance.now() - state.time < 700) {
      handleTapAt(event.clientX, event.clientY);
    }
  };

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
  const leagueBadge: LeagueBadge | undefined = name ? boards.league.badges[name] : undefined;
  const myCrowns = leagueBadge ? badgeText(leagueBadge) : "";
  const studyTitles = [
    starNickname && name && starNickname === name ? "⭐ 독서실의 우주 대스타" : "",
    boards.study.plates.first.nickname && name && boards.study.plates.first.nickname === name
      ? "📚 독서실의 1인자"
      : "",
  ].filter(Boolean);

  return (
    <div className={`taerin-world${ready ? " is-ready" : ""}`} ref={wrapRef}>
      <canvas
        ref={canvasRef}
        className="taerin-world-canvas"
        role="img"
        aria-label="태린이 3D 마을 — 길과 잔디를 걸어 다니고, 건물 문 앞에서 들어가요"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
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
            onClick={() => setProfileOpen(true)}
            aria-label={`${name || "내 캐릭터"} 캐릭터 창 열기`}
          >
            <span className="taerin-world-tag-me">나</span>
            <b>{name || "내 캐릭터"}</b>
          </button>
        ) : null}
      </div>

      {/* 위쪽 유리 바 */}
      <div className="taerin-world-top">
        <div className="taerin-world-bar">
          {home ? null : (
            <a className="taerin-glass-btn" href="#/" aria-label="홈으로">
              ←
            </a>
          )}
          <button type="button" className="taerin-glass-btn" onClick={onShowFlat}>
            <span aria-hidden="true">🗺️</span> 2D 보기
          </button>
          <button
            type="button"
            className="taerin-glass-btn is-icon"
            onClick={town.toggleMuted}
            aria-pressed={!town.muted}
            aria-label={town.muted ? "소리 켜기" : "소리 끄기"}
          >
            {town.muted ? "🔇" : "🔊"}
          </button>
          <button
            type="button"
            className="taerin-glass-btn is-icon"
            onClick={() => void share()}
            aria-label="친구에게 공유하기"
            title="친구에게 공유하기"
          >
            🔗
          </button>
        </div>
        <div className="taerin-world-bar">
          <button
            type="button"
            className="taerin-glass-btn"
            onClick={() => setSheetOpen(true)}
            aria-haspopup="dialog"
          >
            <span aria-hidden="true">☰</span> 전체 목록
          </button>
          <button
            type="button"
            className="taerin-glass-btn is-icon"
            onClick={() => setLeagueOpen(true)}
            aria-label="이번 주 왕관 리그 보기"
            aria-haspopup="dialog"
          >
            👑
          </button>
          <span className="taerin-glass-chip" aria-live="polite">
            <span aria-hidden="true">⭐</span> {town.score}
          </span>
        </div>
      </div>

      {/* 걷기 속도 — 누를 때마다 1 → 2 → 3단계 */}
      <button
        type="button"
        className={`taerin-world-speed is-step-${walkStep}`}
        onClick={() => {
          const next = nextWalkStep(walkStep);
          setWalkStep(next);
          const option = walkSpeedOption(next);
          hideHint();
          showToast(`🚶 걷기 속도 ${option.label} · ${option.name}`);
        }}
        aria-label={`걷기 속도 ${walkOption.label}(${walkOption.name}) — 누르면 ${walkSpeedOption(nextWalkStep(walkStep)).label}로 바뀝니다`}
        title={`걷기 속도 ${walkOption.label} · ${walkOption.name}`}
      >
        <span aria-hidden="true">🚶</span>
        <b>{walkOption.label}</b>
        <span className="taerin-world-speed-dots" aria-hidden="true">
          {WALK_SPEED_STEPS.map((dot) => (
            <i key={dot.step} className={dot.step <= walkStep ? "is-on" : ""} />
          ))}
        </span>
      </button>

      <p className={`taerin-world-hint${hintVisible && !nearDoor && !chatOpen && hasAvatar ? " is-shown" : ""}`} aria-hidden={!hintVisible}>
        손가락을 밀어 걸어 다녀요 · 건물 문 앞에 가면 들어갈 수 있어요
      </p>

      {/* 아직 아바타가 없는 신규 방문자 — 길은 그대로 구경하고, 만들면 내 캐릭터가 섭니다 */}
      {!hasAvatar && !nearDoor && !chatOpen ? (
        <div className="taerin-world-guest" role="region" aria-label="아바타 만들기 안내">
          <p>
            ✨ 아바타를 만들면 이 길에 <b>내 캐릭터</b>가 서서 걸어요
          </p>
          <button type="button" onClick={goMakeAvatar}>
            내 아바타 만들기 / 불러오기
          </button>
        </div>
      ) : null}

      {/* 문 앞 안내 — 직접 걸어가서 들어가기 */}
      {nearDoor && !chatOpen ? (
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

      {/* 한마디 — 작은 💬 버튼만 두고, 누르면 입력창이 열립니다 */}
      <button
        type="button"
        className={`taerin-world-chat-btn${chatOpen ? " is-open" : ""}`}
        onClick={() => {
          if (!hasAvatar) {
            needAvatar();
            return;
          }
          setChatOpen((open) => !open);
          hideHint();
        }}
        aria-label={chatOpen ? "한마디 닫기" : "한마디 보내기"}
        aria-expanded={chatOpen}
        aria-haspopup="dialog"
      >
        <span aria-hidden="true">💬</span>
      </button>

      {chatOpen ? (
        <div className="taerin-world-chat" role="dialog" aria-label="한마디 보내기">
          {chatLines.length ? (
            <ul className="taerin-world-chat-log" aria-label="최근 한마디">
              {chatLines.slice(-3).map((line) => (
                <li key={line.id}>
                  <b>{line.author}</b> {line.text}
                </li>
              ))}
            </ul>
          ) : null}
          <div className="taerin-world-chat-chips">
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
          <form
            className="taerin-world-chat-form"
            onSubmit={(event) => {
              event.preventDefault();
              sendChat();
            }}
          >
            <input
              ref={inputRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="한마디… (동작은 /인사 /춤)"
              aria-label="한마디 입력"
              maxLength={60}
              enterKeyHint="send"
            />
            <button type="submit" aria-label="보내기">
              보내기
            </button>
          </form>
          <p className="taerin-world-chat-help">
            슬래시로 동작을 불러요 · {EMOTE_HELP}
          </p>
        </div>
      ) : null}

      {/* 오른쪽 위 미니맵 — 누르면 전체 지도가 열립니다 */}
      <button
        type="button"
        className={`taerin-world-minimap${mapOpen ? " is-open" : ""}`}
        onClick={() => {
          setMapPick(null);
          setMapOpen(true);
          hideHint();
        }}
        aria-label="마을 지도 열기"
        aria-haspopup="dialog"
      >
        <TaerinMapBoard compact dotRef={(element) => { miniDotRef.current = element; }} label="미니맵" />
        <span className="taerin-world-minimap-hint" aria-hidden="true">
          <span>🗺️</span> 지도
        </span>
      </button>

      {/* 아래쪽 유리 독 */}
      <nav className="taerin-world-dock" aria-label="바로 가기">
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
                <TaerinAvatarArt parts={avatar.parts} className="taerin-profile-art" label="내 아바타" />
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
                    ⭐ {town.score}점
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
