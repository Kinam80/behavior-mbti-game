/** 🧑‍🎨 아바타 화면의 장비 3D 미리보기 — 고른 무기·갑옷이 손·몸에 바로 보입니다(v3.7.0). */

import { useEffect, useRef } from "react";
import { createGearPreview } from "../lib/taerinGearPreview";
import type { AvatarParts } from "../lib/taerinAvatar";
import type { Equipment } from "../lib/taerinDefense";
import { readVrmEnabled } from "../lib/taerinVrm";

export interface TaerinGearPreviewProps {
  parts: AvatarParts;
  equipment: Equipment;
  weaponLook?: string;
  armorLook?: string;
  /** 🧍 v3.8.0 — 켜져 있으면 이 미리보기도 VRM 한 사람으로 그립니다(기본: 기기 설정) */
  vrm?: boolean;
}

export function TaerinGearPreview({ parts, equipment, weaponLook, armorLook, vrm = readVrmEnabled() }: TaerinGearPreviewProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const apiRef = useRef<ReturnType<typeof createGearPreview> | null>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    let api: ReturnType<typeof createGearPreview>;
    try {
      api = createGearPreview(canvas, parts, { vrm });
    } catch {
      // WebGL 을 못 쓰는 기기·검사 환경 — 목록으로 계속 쓸 수 있게 미리보기만 생략합니다.
      return;
    }
    apiRef.current = api;
    api.setEquipment(equipment, weaponLook, armorLook);
    const resize = () => api.resize(wrap.clientWidth, wrap.clientHeight);
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(wrap);
    return () => {
      observer.disconnect();
      api.dispose();
      apiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vrm]);

  useEffect(() => {
    apiRef.current?.setParts(parts);
  }, [parts]);

  useEffect(() => {
    apiRef.current?.setEquipment(equipment, weaponLook, armorLook);
  }, [equipment, weaponLook, armorLook]);

  return (
    <div className="taerin-gear-preview" ref={wrapRef}>
      <canvas ref={canvasRef} aria-label="무기·갑옷 3D 미리보기" />
    </div>
  );
}
