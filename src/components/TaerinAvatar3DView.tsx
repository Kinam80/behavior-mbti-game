/**
 * 🧑‍🎨 v3.13.0 — **캐릭터 창의 3D 아바타 미리보기**.
 *
 * 2026-12-16 권기남 님 제보(사진 `6856`): "내 캐릭터" 창 왼쪽 위가 아직 **옛날 2D 그림**이라
 * `성별 남자 · 뒤로 땋은 머리 · 교복 블레이저 · 천사 링 · 코 반창고 · 백팩` 이 전혀 보이지 않았습니다.
 *
 * 지금은 이 창도 **마을·사냥터와 같은 VRM 아바타**를 그립니다.
 *  - `createGearPreview` (아바타 스튜디오와 같은 3D 파이프라인)에 `showGear: false` 로 띄웁니다
 *    (칼·갑옷이 얼굴을 가리지 않게 — 꾸미기 화면과 같은 규칙).
 *  - WebGL 을 못 쓰는 기기·컨텍스트를 잃은 경우에만 예전 2D 그림으로 내려갑니다(빈 화면 금지).
 *  - 파츠(성별·머리·머리색·옷·옷색·머리 위/얼굴/등 소품)가 바뀌면 **그 자리에서** 다시 입힙니다.
 */

import { useEffect, useRef, useState } from "react";
import { createGearPreview, type GearPreview } from "../lib/taerinGearPreview";
import type { AvatarParts } from "../lib/taerinAvatar";
import { TaerinAvatarArt } from "./TaerinAvatarArt";

export function TaerinAvatar3DView({
  parts,
  className = "",
  label = "내 캐릭터",
  /** 천천히 돌릴지(프로필 창은 고정, 꾸미기 미리보기는 회전) */
  spin = false,
  /** 화질 — 큰 창은 조금 더 선명하게 */
  highQuality = true,
}: {
  parts: AvatarParts;
  className?: string;
  label?: string;
  spin?: boolean;
  highQuality?: boolean;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewRef = useRef<GearPreview | null>(null);
  const partsRef = useRef(parts);
  partsRef.current = parts;
  const [flat, setFlat] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap || flat) return;
    let preview: GearPreview;
    try {
      preview = createGearPreview(canvas, partsRef.current, {
        vrm: true,
        showGear: false,
        highQuality,
        onFail: () => setFlat(true),
        onContextLost: () => setFlat(true),
      });
    } catch {
      setFlat(true);
      return;
    }
    previewRef.current = preview;
    if (spin) preview.setSpin(true);
    else preview.resetSpin();
    const resize = () => preview.resize(wrap.clientWidth || 150, wrap.clientHeight || 210);
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(wrap);
    return () => {
      observer.disconnect();
      preview.dispose();
      previewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flat, highQuality]);

  /* 파츠가 바뀌면 그 자리에서 다시 입힙니다(3D 를 새로 만들지 않음 — 아바타 사라짐 방지). */
  useEffect(() => {
    previewRef.current?.setParts(parts);
  }, [parts]);

  return (
    <div className={`taerin-avatar3d ${className}`} ref={wrapRef} data-avatar3d={flat ? "flat" : "vrm"}>
      {flat ? (
        <TaerinAvatarArt parts={parts} className="taerin-profile-art is-flat" label={label} />
      ) : (
        <canvas ref={canvasRef} className="taerin-avatar3d-canvas" role="img" aria-label={`${label} 3D 미리보기`} />
      )}
    </div>
  );
}

export default TaerinAvatar3DView;
