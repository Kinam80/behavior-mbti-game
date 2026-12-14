/**
 * 🏛️ 건물 안 3D — 공동 작업실·제련소·학교·오락실·관리실 (v3.7.0).
 *
 * - 왼쪽 아래 조이스틱(마을과 같은 자리)으로 걸어 다니고, 왼쪽 문으로 나가면 마을로 돌아갑니다.
 * - NPC 데스크 앞에서 `[말 걸기]` — 그 건물의 원래 창(제작/시험/오락실/관리)이 열립니다.
 * - 위 `← 나가기` 는 그대로 있습니다.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { TaerinExit } from "./TaerinExit";
import { TaerinSeatChip } from "./TaerinSeatChip";
import { interiorDef, createInterior, type Interior3D, type InteriorKind, type InteriorNpc } from "../lib/taerinInterior3D";
import type { AvatarParts } from "../lib/taerinAvatar";
import { readVrmEnabled } from "../lib/taerinVrm";
import { seatChipState, type SeatSpot } from "../lib/taerinSeat";

export interface TaerinInteriorProps {
  kind: InteriorKind;
  avatar: AvatarParts;
  onExit: () => void;
  onDesk: (npcId: string) => void;
  /** 화면 안에서 바뀐 자세를 알려 줍니다 */
  onPose?: (id: string) => void;
  title?: string;
}

export function TaerinInterior({ kind, avatar, onExit, onDesk, onPose, title }: TaerinInteriorProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const apiRef = useRef<Interior3D | null>(null);
  const [near, setNear] = useState<InteriorNpc | null>(null);
  /** 🪑 v3.9.7 — 반경 안의 의자(없으면 칩이 안 뜨다) */
  const [seat, setSeat] = useState<SeatSpot | null>(null);
  const [pose, setPose] = useState("stand");
  const [joy, setJoy] = useState<{ x: number; y: number } | null>(null);
  const joyBase = useRef<HTMLDivElement | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number; moved: boolean }>());
  const drag = useRef<{ x: number; y: number; id: number; moved: boolean } | null>(null);
  const def = interiorDef(kind);

  const choosePose = useCallback(
    (id: string) => {
      const ok = apiRef.current?.setPose(id) ?? false;
      if (ok) {
        setPose(id);
        onPose?.(id);
      }
    },
    [onPose],
  );

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    let api: Interior3D;
    try {
      api = createInterior({
        canvas,
        kind,
        avatar,
        vrm: readVrmEnabled(),
        onExit,
        onDesk: (npc) => onDesk(npc.id),
        onNear: (npc) => setNear(npc),
        onSeat: (next) => setSeat(next),
      });
    } catch {
      onExit();
      return;
    }
    apiRef.current = api;
    /* 🪑 v3.9.7 — 검사(E2E)용 상태: 지금 가까운 의자·자세·걷기 보조 */
    (
      window as unknown as {
        __taerinInterior?: {
          seat: () => unknown;
          go: (x: number, z: number) => void;
          moving: () => boolean;
        };
      }
    ).__taerinInterior = {
      seat: () => api.nearestSeat(),
      go: (x: number, z: number) => api.goTo(x, z),
      moving: () => api.playerPose().walking,
    };
    const onResize = () => api.resize(wrap.clientWidth, wrap.clientHeight);
    onResize();
    const observer = new ResizeObserver(onResize);
    observer.observe(wrap);
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (event.key === "w" || event.key === "ArrowUp") api.setIntents(0, 1);
      else if (event.key === "s" || event.key === "ArrowDown") api.setIntents(0, -1);
      else if (event.key === "a" || event.key === "ArrowLeft") api.setIntents(-1, 0);
      else if (event.key === "d" || event.key === "ArrowRight") api.setIntents(1, 0);
      else if (event.key === " " || event.key === "Enter") api.interact();
    };
    const offKey = (event: KeyboardEvent) => {
      if (["w", "a", "s", "d", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
        api.setIntents(0, 0);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", offKey);
    return () => {
      observer.disconnect();
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", offKey);
      api.dispose();
      apiRef.current = null;
      delete (window as unknown as { __taerinInterior?: unknown }).__taerinInterior;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, avatar.gender, avatar.outfit, avatar.hair]);

  const ndcOf = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      y: -(((clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1),
    };
  };

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if ((event.target as HTMLElement).closest("button")) return;
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY, moved: false });
    drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, moved: false };
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const entry = pointers.current.get(event.pointerId);
    if (!entry) return;
    const dx = event.clientX - entry.x;
    const dy = event.clientY - entry.y;
    if (Math.abs(dx) + Math.abs(dy) > 6) {
      entry.moved = true;
      if (drag.current?.id === event.pointerId) drag.current.moved = true;
      apiRef.current?.orbit(dx, dy);
      entry.x = event.clientX;
      entry.y = event.clientY;
    }
  };

  const onPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const entry = pointers.current.get(event.pointerId);
    pointers.current.delete(event.pointerId);
    if (!entry) return;
    if (!entry.moved) {
      const ndc = ndcOf(event.clientX, event.clientY);
      apiRef.current?.walkToPointer(ndc.x, ndc.y);
    }
    if (drag.current?.id === event.pointerId) drag.current = null;
  };

  const joystick = (event: React.PointerEvent<HTMLDivElement>) => {
    const base = joyBase.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const max = rect.width / 2 - 10;
    const length = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, max / length);
    const x = dx * k;
    const y = dy * k;
    setJoy({ x, y });
    const nx = x / max;
    const ny = -y / max;
    apiRef.current?.setIntents(Math.abs(nx) < 0.12 ? 0 : nx, Math.abs(ny) < 0.12 ? 0 : ny);
  };

  const endJoystick = () => {
    setJoy(null);
    apiRef.current?.setIntents(0, 0);
  };

  return (
    <div className="taerin-interior" ref={wrapRef} data-interior={kind}>
      <canvas
        className="taerin-interior-canvas"
        ref={canvasRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />

      <header className="taerin-interior-top" data-edit-id="interior-top">
        <TaerinExit label="← 나가기" editId="interior-exit" onClick={onExit} />
        <div className="taerin-interior-title">
          <b>
            {def.emoji} {title || def.name}
          </b>
          <em>{def.desc}</em>
        </div>
      </header>

      <p className="taerin-interior-hint" data-edit-id="interior-hint">
        왼쪽 문으로 걸어가면 나가요 · NPC 앞에서 [말 걸기]
      </p>

      {near ? (
        <button
          type="button"
          className="taerin-interior-desk"
          data-edit-id="interior-npc"
          onClick={() => apiRef.current?.interact()}
          aria-label={`${near.name} — ${near.action}`}
        >
          <span aria-hidden="true">{near.emoji}</span>
          <b>{near.name}</b>
          <em>{near.action}</em>
        </button>
      ) : null}

      {/* 🪑 v3.9.7 — 상시 앉기·눕기 버튼은 없어졌습니다. 의자 가까이 가면 앉기,
          앉으면 일어서기 — 마을·내 집·사전터와 **같은 칩**입니다. */}
      <TaerinSeatChip
        state={seatChipState(pose === "sit", seat)}
        place={seat?.label}
        raised={Boolean(near)}
        onSit={() => {
          /* 의자로 걸어가 앉습니다(자리 좌표는 씬이 정합니다). */
          const ok = apiRef.current?.sit(seat?.id) ?? false;
          if (ok) {
            setPose("sit");
            onPose?.("sit");
          }
        }}
        onStand={() => choosePose("stand")}
      />

      <div
        className="taerin-interior-stick"
        data-edit-id="interior-stick"
        ref={joyBase}
        onPointerDown={(event) => {
          (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
          joystick(event);
        }}
        onPointerMove={(event) => {
          if (event.buttons || event.pointerType === "touch") joystick(event);
        }}
        onPointerUp={endJoystick}
        onPointerCancel={endJoystick}
        aria-label="조이스틱"
      >
        <span
          className="taerin-interior-knob"
          style={{ transform: `translate(calc(-50% + ${joy?.x ?? 0}px), calc(-50% + ${joy?.y ?? 0}px))` }}
        />
      </div>
    </div>
  );
}
