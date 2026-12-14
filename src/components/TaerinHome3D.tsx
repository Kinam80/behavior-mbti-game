/**
 * 🏡 3D 내 집 화면 — 캔버스·카메라 조작·아바타 걷기·가구 누르기를 맡습니다.
 *
 * - 좌우로 끌면 방이 돌고, 두 손가락(핀치)·휠로 줌합니다.
 * - 바닥을 누르면 그 자리로 걸어갑니다(아바타는 가구를 통과하지 못합니다).
 * - 가구를 누르면 `onTapFurniture`, 배치 모드에서 칸을 누르면 `onTapCell` 로 알립니다.
 * - WebGL 을 못 쓰는 기기에서는 `onFail` 을 불러 부모가 2D 화면으로 내려가게 합니다.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { readVrmEnabled } from "../lib/taerinVrm";
import { createTaerinHome, type Home3D } from "../lib/taerinHome3D";
import type { PlacedFurniture } from "../lib/taerinHome3DData";
import type { AvatarParts } from "../lib/taerinAvatar";

export interface TaerinHome3DProps {
  level: number;
  wallpaper: string;
  floor: string;
  furniture: PlacedFurniture[];
  avatarParts: AvatarParts;
  placing: { item: string; rot: number } | null;
  placeMode: boolean;
  selected: string | null;
  frontWall: "hidden" | "ghost";
  /** 📺 TV 방송이 켜졌는지 — 켜면 화면이 빛나고 아바타가 TV 쪽을 봅니다 */
  tvOn?: boolean;
  reducedMotion?: boolean;
  apiRef?: { current: Home3D | null };
  onFail: () => void;
  /** 🚪 왼쪽 문으로 걸어 나가면 마을로 */
  onExit?: () => void;
  onTapFurniture: (item: string) => void;
  onTapFloor: (x: number, z: number) => void;
  onTapCell: (cx: number, cy: number) => void;
  onNearChange: (item: string | null) => void;
  onReadyChange?: (ready: boolean) => void;
}

interface PointerState {
  id: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  moved: boolean;
}

export function TaerinHome3D({
  level,
  wallpaper,
  floor,
  furniture,
  avatarParts,
  placing,
  placeMode,
  selected,
  frontWall,
  tvOn = false,
  reducedMotion = false,
  apiRef,
  onFail,
  onExit,
  onTapFurniture,
  onTapFloor,
  onTapCell,
  onNearChange,
  onReadyChange,
}: TaerinHome3DProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const localApi = useRef<Home3D | null>(null);
  const pointers = useRef(new Map<number, PointerState>());
  const pinchStart = useRef<{ distance: number; zoom: number } | null>(null);
  const nearRef = useRef<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [joy, setJoy] = useState<{ x: number; y: number } | null>(null);
  const joyBase = useRef<HTMLDivElement | null>(null);

  const exitRef = useRef(onExit);
  exitRef.current = onExit;
  const handlers = useRef({ onTapFurniture, onTapFloor, onTapCell, onNearChange });
  handlers.current = { onTapFurniture, onTapFloor, onTapCell, onNearChange };

  const layout = useRef({ level, wallpaper, floor, furniture, placing, placeMode, selected, frontWall });
  layout.current = { level, wallpaper, floor, furniture, placing, placeMode, selected, frontWall };

  /** 캔버스 좌표 → -1~1 (three 레이캐스트용) */
  const ndcOf = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      y: -(((clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1),
    };
  };

  /* ---------------- 장면 만들기 ---------------- */
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    let api: Home3D;
    try {
      api = createTaerinHome({
        canvas,
        avatar: avatarParts,
        level: layout.current.level,
        wallpaper: layout.current.wallpaper,
        floor: layout.current.floor,
        furniture: layout.current.furniture,
        reducedMotion,
        vrm: readVrmEnabled(),
        onExit: () => exitRef.current?.(),
      });
    } catch (caught) {
      /* 3D 를 못 열면 2D 방으로 내려갑니다. 원인은 콘솔에 한 줄만 남겨 두어
         다음에 제보가 왔을 때 바로 알 수 있게 합니다(v3.9.2). */
      console.warn("3D 내 집을 열지 못했어요 — 2D 방으로 보여 줍니다", caught);
      setFailure("3D 화면을 열지 못했어요");
      onFail();
      return;
    }
    localApi.current = api;
    if (apiRef) apiRef.current = api;
    api.setPlacement(layout.current.placing);
    api.setGridVisible(layout.current.placeMode);
    api.setSelected(layout.current.selected);
    api.setFrontWall(layout.current.frontWall);
    onReadyChange?.(true);

    api.resize(wrap.clientWidth || 390, wrap.clientHeight || 640);
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      api.resize(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(wrap);

    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      raf = window.requestAnimationFrame(loop);
      const dt = (now - last) / 1000;
      last = now;
      if (document.hidden) return;
      api.frame(dt);
      const near = api.nearest();
      const item = near?.item ?? null;
      if (item !== nearRef.current) {
        nearRef.current = item;
        handlers.current.onNearChange(item);
      }
    };
    raf = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(raf);
      observer.disconnect();
      if (apiRef) apiRef.current = null;
      localApi.current = null;
      onReadyChange?.(false);
      api.dispose();
    };
    // 아바타·방은 한 번만 만듭니다. 이후 변화는 아래 effect 들이 알려 줍니다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------------- 바뀐 배치·꾸미기 반영 ---------------- */
  useEffect(() => {
    localApi.current?.setLayout(level, wallpaper, floor, furniture);
  }, [level, wallpaper, floor, furniture]);

  useEffect(() => {
    localApi.current?.setPlacement(placing);
  }, [placing]);

  useEffect(() => {
    // 배치 모드이거나 손에 가구를 들었을 때만 격자가 보입니다.
    localApi.current?.setGridVisible(placeMode || Boolean(placing));
  }, [placeMode, placing]);

  useEffect(() => {
    localApi.current?.setSelected(selected);
  }, [selected]);

  useEffect(() => {
    localApi.current?.setFrontWall(frontWall);
  }, [frontWall]);

  useEffect(() => {
    localApi.current?.setTvOn(tvOn);
  }, [tvOn]);

  /* ---------------- 키보드 걷기 (WASD·방향키) ---------------- */
  useEffect(() => {
    const pressed = new Set<string>();
    const isTyping = (target: EventTarget | null) => {
      const element = target as HTMLElement | null;
      if (!element) return false;
      const tag = element.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || element.isContentEditable;
    };
    const apply = () => {
      const right =
        (pressed.has("d") || pressed.has("arrowright") ? 1 : 0) -
        (pressed.has("a") || pressed.has("arrowleft") ? 1 : 0);
      const forward =
        (pressed.has("w") || pressed.has("arrowup") ? 1 : 0) -
        (pressed.has("s") || pressed.has("arrowdown") ? 1 : 0);
      localApi.current?.setIntents(right, forward);
    };
    const down = (event: KeyboardEvent) => {
      if (isTyping(event.target)) return;
      const key = event.key.toLowerCase();
      if (!["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
        return;
      }
      event.preventDefault();
      pressed.add(key);
      apply();
    };
    const up = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (!pressed.has(key)) return;
      pressed.delete(key);
      apply();
    };
    const clear = () => {
      pressed.clear();
      apply();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
    };
  }, []);

  /* ---------------- 포인터: 끌기(회전)·핀치(줌)·탭 ---------------- */
  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    canvas?.setPointerCapture?.(event.pointerId);
    pointers.current.set(event.pointerId, {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      moved: false,
    });
    if (pointers.current.size === 2) {
      const [first, second] = [...pointers.current.values()];
      pinchStart.current = null;
      const distance = Math.hypot(first.x - second.x, first.y - second.y);
      pinchStart.current = {
        distance: Math.max(1, distance),
        zoom: localApi.current?.zoomLevel() ?? 1,
      };
    }
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const state = pointers.current.get(event.pointerId);
    if (!state) {
      // 마우스가 떠 있을 때 — 배치 모드의 칸 미리보기
      const point = ndcOf(event.clientX, event.clientY);
      localApi.current?.hoverPointer(point.x, point.y);
      return;
    }
    const dx = event.clientX - state.x;
    const dy = event.clientY - state.y;
    state.x = event.clientX;
    state.y = event.clientY;
    if (Math.hypot(event.clientX - state.startX, event.clientY - state.startY) > 7) {
      state.moved = true;
    }
    if (pointers.current.size >= 2) {
      const [first, second] = [...pointers.current.values()];
      const distance = Math.hypot(first.x - second.x, first.y - second.y);
      const start = pinchStart.current;
      if (start && start.distance > 0) {
        const api = localApi.current;
        if (api) {
          const want = start.zoom * (distance / start.distance);
          const current = api.zoomLevel();
          if (want > 0 && Math.abs(want - current) > 0.001) {
            api.zoomBy(want / current);
          }
        }
      }
      return;
    }
    if (state.moved) {
      localApi.current?.orbit(dx * 0.006, dy * 0.0035);
    }
  };

  const endPointer = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const state = pointers.current.get(event.pointerId);
    pointers.current.delete(event.pointerId);
    if (pointers.current.size === 0) pinchStart.current = null;
    if (!state) return;
    if (state.moved) return;
    const point = ndcOf(event.clientX, event.clientY);
    const hit = localApi.current?.hitTest(point.x, point.y) ?? null;
    if (!hit) return;
    if (hit.kind === "furniture") {
      handlers.current.onTapFurniture(hit.item);
      return;
    }
    if (hit.kind === "floor") {
      if (layout.current.placing) {
        handlers.current.onTapCell(hit.cx, hit.cy);
      } else {
        handlers.current.onTapFloor(hit.x, hit.z);
      }
    }
  };

  /* 휠 줌 — 폰에서는 두 손가락, PC 에서는 마우스 휠 */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      localApi.current?.zoomBy(event.deltaY > 0 ? 1.08 : 0.92);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, []);

  /* ---------------- 조이스틱 ---------------- */
  const applyJoy = useCallback((clientX: number, clientY: number) => {
    const base = joyBase.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const radius = rect.width / 2;
    let dx = (clientX - cx) / radius;
    let dy = (clientY - cy) / radius;
    const length = Math.hypot(dx, dy);
    if (length > 1) {
      dx /= length;
      dy /= length;
    }
    setJoy({ x: dx, y: dy });
    localApi.current?.setIntents(dx, -dy);
  }, []);

  const releaseJoy = useCallback(() => {
    setJoy(null);
    localApi.current?.setIntents(0, 0);
  }, []);

  if (failure) {
    return (
      <div className="taerin-home-3d is-failed" role="status">
        <span>🏠</span>
        <p>{failure}</p>
        <button type="button" className="btn btn--ghost" onClick={onFail}>
          2D 방으로 보기
        </button>
      </div>
    );
  }

  return (
    <div className="taerin-home-3d" ref={wrapRef} data-hud="move">
      <canvas
        ref={canvasRef}
        className="taerin-home-3d-canvas"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPointer}
        onPointerCancel={(event) => pointers.current.delete(event.pointerId)}
        aria-label="3D 내 방 — 끌어서 돌리고, 바닥을 눌러 걸어가요"
      />
      <div
        className="taerin-home-3d-joy"
        ref={joyBase}
        role="group"
        aria-label="걷기 조이스틱"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture?.(event.pointerId);
          applyJoy(event.clientX, event.clientY);
        }}
        onPointerMove={(event) => {
          if (!joy) return;
          applyJoy(event.clientX, event.clientY);
        }}
        onPointerUp={releaseJoy}
        onPointerCancel={releaseJoy}
      >
        <span
          className="taerin-home-3d-joy-knob"
          style={{ transform: `translate(calc(-50% + ${(joy?.x ?? 0) * 26}px), calc(-50% + ${(joy?.y ?? 0) * 26}px))` }}
        />
      </div>
    </div>
  );
}
