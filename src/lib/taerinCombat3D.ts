/**
 * ⚔️ 3D 전투 표시 — 몬스터 머리 위 HP 바 · 보스 왕관 (v3.5.2)
 *
 * 화면 코드가 두 곳(`taerinField3D`, `taerinDefense3D`)이라 **한 벌만** 만들어 함께 씁니다.
 * 글자가 아니라 캔버스 그림이라 기기·폰트에 상관없이 같은 모양으로 보입니다.
 */

import * as THREE from "three";

export interface HpBar {
  sprite: THREE.Sprite;
  /** 0~1 로 게이지를 채웁니다 — 보스는 금테·더 넓게 */
  set: (ratio: number, boss?: boolean) => void;
  dispose: () => void;
}

const BAR_W = 128;
const BAR_H = 26;

/** 몬스터 머리 위에 붙는 작은 HP 게이지 */
export function createHpBarSprite(boss = false): HpBar {
  const canvas = document.createElement("canvas");
  canvas.width = BAR_W;
  canvas.height = BAR_H;
  const ctx = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, depthTest: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(boss ? 1.35 : 1.02, boss ? 0.28 : 0.2, 1);
  /** 연출(피격 번쩍임) 동안 비율을 그대로 다시 그리기 위해 기억합니다 */
  let last = 1;
  let flash = 0;

  const paint = (ratio: number, isBoss: boolean) => {
    if (!ctx) return;
    ctx.clearRect(0, 0, BAR_W, BAR_H);
    const pad = 3;
    // 바탕 — 검은 유리
    ctx.fillStyle = "rgba(18, 22, 38, 0.82)";
    roundRect(ctx, pad, pad, BAR_W - pad * 2, BAR_H - pad * 2, 8);
    ctx.fill();
    // 테두리 — 보스는 금색
    ctx.lineWidth = isBoss ? 3 : 2;
    ctx.strokeStyle = isBoss ? "#ffcf4d" : "rgba(255, 255, 255, 0.85)";
    roundRect(ctx, pad, pad, BAR_W - pad * 2, BAR_H - pad * 2, 8);
    ctx.stroke();
    // 채움 — 초록 → 주황 → 빨강
    const width = (BAR_W - pad * 4) * Math.min(1, Math.max(0, ratio));
    if (width > 0.5) {
      const color = ratio > 0.5 ? "#5fd68a" : ratio > 0.25 ? "#ffc247" : "#ff5d5d";
      ctx.fillStyle = flash > 0 ? "#ffffff" : color;
      roundRect(ctx, pad * 2, pad * 2, width, BAR_H - pad * 4, 5);
      ctx.fill();
    }
    texture.needsUpdate = true;
  };

  paint(1, boss);

  return {
    sprite,
    set(ratio: number, isBoss = boss) {
      last = Math.min(1, Math.max(0, ratio));
      paint(last, isBoss);
    },
    dispose() {
      texture.dispose();
      material.dispose();
    },
  };
}

/** 피격 순간 게이지를 하얗게 한 번 번쩍이게 합니다(타격감). */
export function flashHpBar(bar: HpBar | null, ratio: number): void {
  if (!bar) return;
  bar.set(Math.min(1, ratio + 0.15));
  bar.set(ratio);
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/** 이모지 스프라이트(👑·💀 등) — 머리 위 표식 */
export function makeEmojiSprite(text: string, size = 0.7, canvasSize = 96): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = canvasSize;
  canvas.height = canvasSize;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, canvasSize, canvasSize);
    ctx.font = `${Math.round(canvasSize * 0.66)}px 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, canvasSize / 2, canvasSize / 2 + 4);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(size, size, 1);
  return sprite;
}
