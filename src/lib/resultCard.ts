/**
 * 🖼️ v3.18.0 — 결과 카드 저장 (1080×1350 PNG).
 *
 * 테스트 결과 화면에서 `📥 결과 카드 저장`을 누르면, 서버·이미지 파일 없이
 * 브라우저 canvas 로 결과 카드를 그려 PNG 로 내려받습니다.
 * 카톡·인스타·단톡방에 그대로 올릴 수 있는 4:5 세로 카드이고,
 * 아래에는 항상 사이트 주소(`mbti.hancum.com`)를 적어 카드만 보고도 들어올 수 있게 합니다.
 *
 * - 외부 라이브러리·외부 폰트 요청 없음 (기기 기본 한글 폰트 사용)
 * - 캔버스를 못 쓰는 환경(아주 오래된 브라우저·jsdom 검사)에서는 조용히 `ok:false`
 */

export interface ResultCardSpec {
  /** 위쪽 작은 이름표 — 예: "행동 MBTI 결과" */
  badge: string;
  /** 크게 보여 줄 그림글자 — 예: "🦊" */
  emoji: string;
  /** 카드의 큰 제목 — 예: "다정한 돌봄 요정" */
  title: string;
  /** 제목 아래 코드 — 예: "ENFP" 또는 "ENFP · ENFP 지킴이" */
  code?: string;
  /** 본문 줄들 — 길면 자동으로 줄바꿈해 최대 5줄까지 담습니다 */
  lines: string[];
  /** 맨 아래 한 줄 — 기본 "mbti.hancum.com · 무료 MBTI 테스트" */
  footer?: string;
  /** 배경 강조색 2개 (CSS 색) */
  accent?: string;
  accent2?: string;
  /** 파일 이름의 앞부분 (예: "kids", "color-ENFP") */
  fileName?: string;
}

export const RESULT_CARD_WIDTH = 1080;
export const RESULT_CARD_HEIGHT = 1350;
export const RESULT_CARD_FOOTER = "mbti.hancum.com · 무료 MBTI 테스트";

const DEFAULT_ACCENT = "#8b7cff";
const DEFAULT_ACCENT2 = "#4be1c0";

/** 파일 이름으로 안전한 글자만 남깁니다. */
export function resultCardFileName(name: string): string {
  const cleaned = name
    .normalize("NFC")
    .replace(/[^\w가-힣-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `mbti-${cleaned || "result"}.png`;
}

/**
 * 한글·영문·이모지를 섞은 줄을 글자 수 기준으로 줄바꿈합니다.
 * (캔버스 글자 폭 측정을 못 하는 환경에서도 같은 계산을 쓸 수 있도록 순수 함수로 둡니다.)
 * 이모지처럼 두 칸을 쓰는 글자는 2로 셉니다.
 */
export function wrapResultLines(lines: string[], maxChars: number): string[] {
  const out: string[] = [];
  const limit = Math.max(4, Math.floor(maxChars));
  for (const raw of lines) {
    for (const paragraph of String(raw).split(/\r?\n/)) {
      const text = paragraph.trim();
      if (!text) continue;
      let current = "";
      let width = 0;
      for (const char of Array.from(text)) {
        const wide = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]|[\u{1f000}-\u{1faff}]/u.test(
          char,
        );
        const step = wide ? 2 : 1;
        if (width + step > limit && current) {
          out.push(current.trimEnd());
          current = "";
          width = 0;
        }
        current += char;
        width += step;
      }
      if (current.trim()) out.push(current.trimEnd());
    }
  }
  return out;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  const r = Math.min(radius, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function withAlpha(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const FONT_STACK =
  '"Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", "맑은 고딕", sans-serif';

/** 결과 카드 한 장을 캔버스에 그립니다. */
export function drawResultCard(
  ctx: CanvasRenderingContext2D,
  spec: ResultCardSpec,
  width = RESULT_CARD_WIDTH,
  height = RESULT_CARD_HEIGHT,
): void {
  const accent = spec.accent ?? DEFAULT_ACCENT;
  const accent2 = spec.accent2 ?? DEFAULT_ACCENT2;

  // 배경 — 어두운 남보라 그라데이션
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#15152b");
  bg.addColorStop(0.55, "#1d1b3a");
  bg.addColorStop(1, "#12202a");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // 위·아래 은은한 색 번짐
  const glowTop = ctx.createRadialGradient(width * 0.18, height * 0.08, 10, width * 0.18, height * 0.08, width * 0.65);
  glowTop.addColorStop(0, withAlpha(accent, 0.5));
  glowTop.addColorStop(1, withAlpha(accent, 0));
  ctx.fillStyle = glowTop;
  ctx.fillRect(0, 0, width, height);

  const glowBottom = ctx.createRadialGradient(width * 0.86, height * 0.92, 10, width * 0.86, height * 0.92, width * 0.7);
  glowBottom.addColorStop(0, withAlpha(accent2, 0.36));
  glowBottom.addColorStop(1, withAlpha(accent2, 0));
  ctx.fillStyle = glowBottom;
  ctx.fillRect(0, 0, width, height);

  // 카드 본체 (반투명 유리)
  const pad = 54;
  const cardX = pad;
  const cardY = pad;
  const cardW = width - pad * 2;
  const cardH = height - pad * 2;
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 56);
  ctx.fillStyle = "rgba(255, 255, 255, 0.07)";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
  ctx.stroke();

  const centerX = width / 2;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // 이름표
  ctx.font = `700 34px ${FONT_STACK}`;
  const badgeText = spec.badge;
  const badgeW = Math.min(cardW - 80, ctx.measureText(badgeText).width + 64);
  roundRectPath(ctx, centerX - badgeW / 2, cardY + 58, badgeW, 64, 32);
  ctx.fillStyle = withAlpha(accent, 0.28);
  ctx.fill();
  ctx.fillStyle = "#e7e2ff";
  ctx.fillText(badgeText, centerX, cardY + 90);

  // 이모지 원
  const emojiCx = centerX;
  const emojiCy = cardY + 262;
  ctx.beginPath();
  ctx.arc(emojiCx, emojiCy, 104, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = withAlpha(accent, 0.6);
  ctx.stroke();
  ctx.font = `110px ${FONT_STACK}`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(spec.emoji || "◈", emojiCx, emojiCy + 6);

  // 큰 제목 (길면 두 줄)
  let y = cardY + 452;
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 68px ${FONT_STACK}`;
  const titleLines = wrapResultLines([spec.title], 15).slice(0, 2);
  for (const line of titleLines) {
    ctx.fillText(line, centerX, y);
    y += 84;
  }

  // 코드 알약
  if (spec.code) {
    y -= 12;
    ctx.font = `800 40px ${FONT_STACK}`;
    const codeW = ctx.measureText(spec.code).width + 64;
    roundRectPath(ctx, centerX - codeW / 2, y - 8, codeW, 66, 33);
    ctx.fillStyle = withAlpha(accent2, 0.24);
    ctx.fill();
    ctx.fillStyle = "#c9fff4";
    ctx.fillText(spec.code, centerX, y + 26);
    y += 96;
  } else {
    y += 20;
  }

  // 본문 줄 — 구분선 + 줄마다 앞 점
  roundRectPath(ctx, cardX + 110, y, cardW - 220, 3, 1.5);
  ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
  ctx.fill();
  y += 52;

  const bodyLines = wrapResultLines(spec.lines, 30).slice(0, 5);
  ctx.textAlign = "center";
  ctx.fillStyle = "#d9d6ee";
  ctx.font = `600 38px ${FONT_STACK}`;
  for (const line of bodyLines) {
    if (y > cardY + cardH - 170) break;
    ctx.fillText(line, centerX, y);
    y += 58;
  }

  // 아래 브랜드 주소
  ctx.fillStyle = "#9a95c4";
  ctx.font = `700 32px ${FONT_STACK}`;
  ctx.fillText(spec.footer ?? RESULT_CARD_FOOTER, centerX, cardY + cardH - 74);
  ctx.fillStyle = "#6e6a95";
  ctx.font = `600 26px ${FONT_STACK}`;
  ctx.fillText(`Behavior Code · ${width}×${height}`, centerX, cardY + cardH - 30);
}

/** 결과 카드 캔버스를 만듭니다. 2D 캔버스를 못 쓰는 환경이면 null. */
export function buildResultCardCanvas(
  spec: ResultCardSpec,
  width = RESULT_CARD_WIDTH,
  height = RESULT_CARD_HEIGHT,
): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    drawResultCard(ctx, spec, width, height);
    return canvas;
  } catch {
    return null;
  }
}

export interface SaveResultCardResult {
  ok: boolean;
  fileName: string;
}

/** 결과 카드를 PNG 로 내려받습니다. */
export async function saveResultCard(spec: ResultCardSpec): Promise<SaveResultCardResult> {
  const fileName = resultCardFileName(spec.fileName ?? spec.badge ?? "result");
  const canvas = buildResultCardCanvas(spec);
  if (!canvas) return { ok: false, fileName };

  const clickDownload = (href: string, revoke: boolean) => {
    const link = document.createElement("a");
    link.href = href;
    link.download = fileName;
    link.rel = "noopener";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    link.remove();
    if (revoke) {
      window.setTimeout(() => {
        try {
          URL.revokeObjectURL(href);
        } catch {
          /* 무시 */
        }
      }, 2000);
    }
  };

  try {
    const blob = await new Promise<Blob | null>((resolve) => {
      try {
        canvas.toBlob((value) => resolve(value), "image/png");
      } catch {
        resolve(null);
      }
    });
    if (blob && typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
      clickDownload(URL.createObjectURL(blob), true);
      return { ok: true, fileName };
    }
    const dataUrl = canvas.toDataURL("image/png");
    if (!dataUrl || dataUrl === "data:,") return { ok: false, fileName };
    clickDownload(dataUrl, false);
    return { ok: true, fileName };
  } catch {
    return { ok: false, fileName };
  }
}
