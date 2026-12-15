/**
 * 🧑‍🎨 아바타 화면의 장비 3D 미리보기 — 고른 무기·갑옷이 손·몸에 바로 보입니다(v3.7.0 · v3.8.1 · v3.9.6).
 *
 * 🐞 v3.8.1 — 이 미리보기가 **비어 버리던** 경우를 막습니다.
 * - `useEffect` 의존성은 `[vrm]` 뿐이라, 파츠(옷·머리)를 골라도 캔버스를 부수지 않습니다.
 *   (파츠는 `api.setParts()` 로만 전달 → WebGL 컨텍스트·VRM 이 그대로 살아 있습니다.)
 * - WebGL 을 못 쓰는 기기이거나 컨텍스트를 잃으면, 빈 캔버스 대신 **2D 아바타 그림**으로 넘깁니다.
 *
 * 🎨 v3.9.6 — 꾸미기 스튜디오(`TaerinAvatarStudio`)가 **같은 미리보기**를 크게 씁니다.
 *   `spin` 을 주면 천천히 한 바퀴 돌아 옷의 앞·뒤·옆을 볼 수 있습니다.
 */

import { useEffect, useRef, useState } from "react";
import { createGearPreview } from "../lib/taerinGearPreview";
import type { AvatarParts } from "../lib/taerinAvatar";
import type { Equipment } from "../lib/taerinDefense";
import { readVrmEnabled } from "../lib/taerinVrm";
import { TaerinAvatarArt } from "./TaerinAvatarArt";

export interface TaerinGearPreviewProps {
  parts: AvatarParts;
  equipment: Equipment;
  weaponLook?: string;
  armorLook?: string;
  /** 🧍 v3.8.0 — 켜져 있으면 이 미리보기도 VRM 한 사람으로 그립니다(기본: 기기 설정) */
  vrm?: boolean;
  /** 🎨 v3.9.6 — 스튜디오의 자동 회전(한 바퀴) */
  spin?: boolean;
  /** 🎨 v3.9.6 — 회전 초기화로 정면에 고정 */
  still?: boolean;
  /** 🆕 v3.10.0 — 꾸미기 스튜디오용 고화질(antialias + pixelRatio 2.5) */
  highQuality?: boolean;
  /** 🆕 v3.10.0 — 무기·갑옷을 달지 않는다(꾸미기 중 칼이 얼굴을 가리지 않게) */
  showGear?: boolean;
}

export function TaerinGearPreview({
  parts,
  equipment,
  weaponLook,
  armorLook,
  vrm = readVrmEnabled(),
  spin = false,
  still = false,
  highQuality = false,
  showGear = true,
}: TaerinGearPreviewProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const apiRef = useRef<ReturnType<typeof createGearPreview> | null>(null);
  /** 3D 를 못 그리는 기기·상황 — 빈 화면 대신 2D 아바타로 */
  const [flat, setFlat] = useState(false);
  /** 🆕 v3.10.0 — WebGL 컨텍스트를 잃으면 **한 번은 새로 만듭니다**(2D 로 바로 내려가지 않게) */
  const [retry, setRetry] = useState(0);
  const retriedRef = useRef(false);

  useEffect(() => {
    if (flat) return;
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    let api: ReturnType<typeof createGearPreview>;
    try {
      api = createGearPreview(canvas, parts, {
        vrm,
        highQuality,
        showGear,
        onFail: () => setFlat(true),
        onContextLost: () => {
          if (!retriedRef.current) {
            retriedRef.current = true;
            setRetry((count) => count + 1);
            return;
          }
          setFlat(true);
        },
      });
    } catch {
      // WebGL 을 못 쓰는 기기·검사 환경 — 목록으로 계속 쓸 수 있게 2D 그림으로 넘깁니다.
      setFlat(true);
      return;
    }
    apiRef.current = api;
    api.setEquipment(equipment, weaponLook, armorLook);
    /* 🆕 v3.10.0 — 캔버스를 새로 만들면(컨텍스트 재시도) 회전 상태도 다시 걸어 줍니다. */
    api.setSpin(spin);
    api.setStill(still);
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
  }, [vrm, flat, highQuality, showGear, retry]);

  useEffect(() => {
    apiRef.current?.setParts(parts);
  }, [parts]);

  useEffect(() => {
    apiRef.current?.setEquipment(equipment, weaponLook, armorLook);
  }, [equipment, weaponLook, armorLook]);

  useEffect(() => {
    apiRef.current?.setSpin(spin);
  }, [spin]);

  useEffect(() => {
    apiRef.current?.setStill(still);
  }, [still]);

  if (flat) {
    return (
      <div className="taerin-gear-preview taerin-gear-preview--flat" ref={wrapRef}>
        <TaerinAvatarArt parts={parts} className="taerin-av-figure" label="내 아바타" />
      </div>
    );
  }

  return (
    <div className="taerin-gear-preview" ref={wrapRef}>
      {/* 🆕 v3.10.0 — 컨텍스트를 잃은 캔버스는 다시 쓸 수 없어 **새 캔버스**로 갈아 끼웁니다. */}
      <canvas key={retry} ref={canvasRef} aria-label="아바타 3D 미리보기" />
    </div>
  );
}
