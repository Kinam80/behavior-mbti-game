/**
 * 🌳 태린이 지도 — 3D 마을 화면(첫 화면 겸 지도).
 *
 * - 화면 전체가 3D 마을입니다. 길을 누르면 그 자리로 걸어가고, 위아래로 끌면 앞뒤로 걸어갑니다.
 * - 건물·안내판·동물을 누르면 각자 할 일(테스트 시작 / 페이지 이동 / 소리)을 합니다.
 * - 위·아래 UI 는 반투명 유리(글래스모피즘)로 띄웁니다.
 * - 3D 를 못 쓰는 기기(또는 WebGL 실패)에서는 부모가 2D 화면을 대신 보여 줍니다.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TaerinLeagueBoard } from "./TaerinLeague";
import { TaerinMapBoard } from "./TaerinWorldMap";
import { COSTUME_LINES, type MulboraCostume } from "./TaerinTown";
import { useTaerinTown } from "../lib/useTaerinTown";
import { useTaerinBoards } from "../lib/taerinBoards";
import { loadStoredAvatar, recallAvatarName } from "../lib/taerinAvatar";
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

  const town = useTaerinTown();
  const townRef = useRef(town);
  townRef.current = town;

  const boards = useTaerinBoards();
  const [toast, setToast] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [leagueOpen, setLeagueOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [mapPick, setMapPick] = useState<WorldPlace | null>(null);
  const [ready, setReady] = useState(false);
  const [hintVisible, setHintVisible] = useState(true);

  const miniDotRef = useRef<HTMLDivElement | null>(null);
  const bigDotRef = useRef<HTMLDivElement | null>(null);

  const name = useMemo(() => recallAvatarName().trim(), []);
  const avatar = useMemo(() => loadStoredAvatar(), []);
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

      // 돌아왔을 때 그 건물 앞에 서 있도록 자리를 기억합니다.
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
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setHintVisible(false), 6200);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!sheetOpen && !leagueOpen && !mapOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSheetOpen(false);
        setLeagueOpen(false);
        setMapOpen(false);
        setMapPick(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheetOpen, leagueOpen, mapOpen]);

  /* ---------------- 지도에서 걷거나 들어가기 ---------------- */
  const walkToPlace = useCallback((place: WorldPlace) => {
    const step = doorStepFor(place);
    worldRef.current?.walkTo(step.x, step.z);
    showToast(`${place.emoji} ${place.name} 쪽으로 걸어가요`);
    playTownSound("sparkle");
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
    [goToPlace, look],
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

  return (
    <div className={`taerin-world${ready ? " is-ready" : ""}`} ref={wrapRef}>
      <canvas
        ref={canvasRef}
        className="taerin-world-canvas"
        role="img"
        aria-label="태린이 3D 마을 — 길을 눌러 걷고, 건물을 눌러 들어가요"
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

        <div className="taerin-world-tag" ref={registerLabel("player")}>
          <span className="taerin-world-tag-me">나</span>
          <b>{name || "내 캐릭터"}</b>
        </div>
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

      <p className={`taerin-world-hint${hintVisible ? " is-shown" : ""}`} aria-hidden={!hintVisible}>
        손가락을 살짝 밀고 있으면 천천히 걸어요 · 길을 눌러도 걸어가요
      </p>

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
