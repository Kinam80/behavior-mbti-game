import { useId, type ReactElement } from "react";
import type { SceneId } from "../types/game";

/**
 * 직관적인 2D 플래시 게임풍 장면 일러스트.
 *
 * - 모든 장면은 320x180 고정 좌표계로 그려 어느 화면에서도 같은 구도를 유지합니다.
 * - 텍스트는 화면(HTML)이 담당하고, SVG는 그림만 담당합니다.
 * - 인물/소품은 납작한 도형 + 부드러운 음영으로 그려 작은 화면에서도 1초 안에 읽힙니다.
 */

const INK = "#1b2033";
const SKIN = "#ffd6b8";
const HAIR = "#2b3050";
const FLOOR = "#11162b";

type Expr = "calm" | "happy" | "worried" | "shock" | "smug" | "angry";

interface ChibiProps {
  x: number;
  y: number;
  s?: number;
  shirt?: string;
  hair?: string;
  skin?: string;
  expr?: Expr;
  flip?: boolean;
  mark?: "!" | "?" | null;
  className?: string;
}

function Chibi({
  x,
  y,
  s = 1,
  shirt = "#6ea8ff",
  hair = HAIR,
  skin = SKIN,
  expr = "calm",
  flip = false,
  mark = null,
  className = "",
}: ChibiProps) {
  const eyes = (() => {
    switch (expr) {
      case "happy":
        return (
          <>
            <circle cx="-4" cy="-37" r="1.6" fill={INK} />
            <circle cx="4" cy="-37" r="1.6" fill={INK} />
            <path d="M-3.2 -30.5 q3.2 3 6.4 0" stroke={INK} strokeWidth="1.6" fill="none" strokeLinecap="round" />
          </>
        );
      case "worried":
        return (
          <>
            <circle cx="-4" cy="-36.5" r="1.5" fill={INK} />
            <circle cx="4" cy="-36.5" r="1.5" fill={INK} />
            <path d="M-7 -41 l3.4 1.6 M7 -41 l-3.4 1.6" stroke={INK} strokeWidth="1.4" strokeLinecap="round" />
            <path d="M-2.6 -29.6 q2.6 -2.6 5.2 0" stroke={INK} strokeWidth="1.5" fill="none" strokeLinecap="round" />
          </>
        );
      case "shock":
        return (
          <>
            <circle cx="-4" cy="-37" r="2.2" fill="#fff" />
            <circle cx="4" cy="-37" r="2.2" fill="#fff" />
            <circle cx="-4" cy="-37" r="1.1" fill={INK} />
            <circle cx="4" cy="-37" r="1.1" fill={INK} />
            <ellipse cx="0" cy="-29.5" rx="1.9" ry="2.4" fill={INK} />
          </>
        );
      case "smug":
        return (
          <>
            <path d="M-6.5 -37 h3.5" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="4" cy="-37" r="1.5" fill={INK} />
            <path d="M-2.6 -30 q3.6 2.4 6 -1.4" stroke={INK} strokeWidth="1.5" fill="none" strokeLinecap="round" />
          </>
        );
      case "angry":
        return (
          <>
            <circle cx="-4" cy="-36.5" r="1.5" fill={INK} />
            <circle cx="4" cy="-36.5" r="1.5" fill={INK} />
            <path d="M-7.4 -41 l3.6 2.4 M7.4 -41 l-3.6 2.4" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
            <path d="M-3 -30 h6" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
          </>
        );
      default:
        return (
          <>
            <path d="M-6 -37 h3.4 M2.6 -37 h3.4" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
            <path d="M-2.8 -30.4 h5.6" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />
          </>
        );
    }
  })();

  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`} className={className}>
      <ellipse cx="0" cy="1.6" rx="11.5" ry="2.6" fill="#000" opacity="0.22" />
      <g className="art-bob">
        <rect x="-7.4" y="-11" width="5.4" height="12" rx="2.6" fill="#262c46" />
        <rect x="2" y="-11" width="5.4" height="12" rx="2.6" fill="#262c46" />
        <rect x="-10" y="-26" width="20" height="18" rx="9" fill={shirt} />
        <rect x="-13.6" y="-24" width="4.2" height="13" rx="2.1" fill={shirt} transform="rotate(10 -11 -18)" />
        <rect x="9.4" y="-24" width="4.2" height="13" rx="2.1" fill={shirt} transform="rotate(-10 11 -18)" />
        <circle cx="0" cy="-36" r="11.5" fill={skin} />
        <path
          d="M-11.4 -37.5 a11.4 11.4 0 0 1 22.6 -1.4 q-4.2 -5.4 -11.4 -4.4 q-7.2 -1 -11.2 5.8 z"
          fill={hair}
        />
        {eyes}
      </g>
      {mark ? (
        <g transform="translate(13 -53)">
          <circle r="7" fill="#fff" />
          <text
            x="0"
            y="0.5"
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize="9"
            fontWeight="800"
            fill={INK}
          >
            {mark}
          </text>
        </g>
      ) : null}
    </g>
  );
}

/* ------------------------------------------------------------------ *
 * 소품
 * ------------------------------------------------------------------ */

function Desk({ x, y, w = 120 }: { x: number; y: number; w?: number }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height="7" rx="3" fill="#3a4468" />
      <rect x={x + 6} y={y + 7} width="5" height="20" fill="#2b3352" />
      <rect x={x + w - 11} y={y + 7} width="5" height="20" fill="#2b3352" />
      <rect x={x + 10} y={y - 2} width="26" height="4" rx="2" fill="#4a5680" opacity="0.5" />
    </g>
  );
}

function Laptop({ x, y, dead = false }: { x: number; y: number; dead?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-15" y="-20" width="30" height="19" rx="2.5" fill="#20263d" />
      <rect x="-12.5" y="-17.5" width="25" height="13" rx="1.5" fill={dead ? "#2b3350" : "#5aa9ff"} opacity={dead ? 1 : 0.9} />
      {dead ? (
        <path d="M-6 -14.5 l9 7 M3 -14.5 l-9 7" stroke="#ff8f6b" strokeWidth="2" strokeLinecap="round" />
      ) : (
        <path d="M-8 -13 h10 M-8 -10 h6" stroke="#dff2ff" strokeWidth="1.4" strokeLinecap="round" opacity="0.8" />
      )}
      <rect x="-18" y="-1.5" width="36" height="3.5" rx="1.8" fill="#3a4468" />
    </g>
  );
}

function Phone({ x, y, ring = false, big = false }: { x: number; y: number; ring?: boolean; big?: boolean }) {
  const w = big ? 34 : 24;
  const h = big ? 58 : 42;
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-w / 2} y={-h} width={w} height={h} rx={big ? 7 : 5} fill="#20263d" stroke="#4a5680" strokeWidth="1.4" />
      <rect x={-w / 2 + 3} y={-h + 4} width={w - 6} height={h - 12} rx="2.5" fill="#4be1c0" opacity="0.28" />
      <path d="M-6 -26 h12 M-6 -21 h8" stroke="#eaf6ff" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
      <circle cx="0" cy="-4.5" r="1.6" fill="#4a5680" />
      {ring ? (
        <g className="art-ring" stroke="#ffe08a" strokeWidth="2" fill="none" strokeLinecap="round">
          <path d={`M${w / 2 + 5} ${-h + 8} q7 -4 9 -12`} />
          <path d={`M${w / 2 + 10} ${-h + 20} q6 -2 8 -8`} />
        </g>
      ) : null}
    </g>
  );
}

function Clock({
  x,
  y,
  r = 22,
  hourAngle = 330,
  minuteAngle = 60,
}: {
  x: number;
  y: number;
  r?: number;
  hourAngle?: number;
  minuteAngle?: number;
}) {
  const hand = (angle: number, len: number) => {
    const rad = (angle * Math.PI) / 180;
    return `${x + Math.sin(rad) * len},${y - Math.cos(rad) * len}`;
  };
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="#f4f7ff" opacity="0.92" />
      <circle cx={x} cy={y} r={r} fill="none" stroke="#8d9ac4" strokeWidth="2.4" />
      <path d={`M${x} ${y} L${hand(hourAngle, r * 0.5)}`} stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
      <path d={`M${x} ${y} L${hand(minuteAngle, r * 0.75)}`} stroke="#ff6b81" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx={x} cy={y} r="2" fill={INK} />
    </g>
  );
}

function Chart({
  x,
  y,
  w = 70,
  h = 50,
  bars = [0.4, 0.7, 0.55, 0.9],
  highlight = -1,
}: {
  x: number;
  y: number;
  w?: number;
  h?: number;
  bars?: number[];
  highlight?: number;
}) {
  const gap = 5;
  const bw = (w - gap * (bars.length - 1)) / bars.length;
  return (
    <g>
      <rect x={x - 6} y={y - 8} width={w + 12} height={h + 14} rx="6" fill="#1d2440" stroke="#39456e" strokeWidth="1.2" />
      {bars.map((value, index) => (
        <rect
          key={index}
          x={x + index * (bw + gap)}
          y={y + h - h * value}
          width={bw}
          height={h * value}
          rx="2"
          fill={index === highlight ? "#ff8f6b" : "#6ea8ff"}
          opacity={index === highlight ? 1 : 0.72}
        />
      ))}
      {highlight >= 0 ? (
        <circle cx={x + highlight * (bw + gap) + bw / 2} cy={y + h - h * bars[highlight] - 8} r="3" fill="#ff8f6b" />
      ) : null}
    </g>
  );
}

function Calendar({ x, y, label = "17", tone = "#c79bff" }: { x: number; y: number; label?: string; tone?: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-21" y="-20" width="42" height="40" rx="5" fill="#f7f9ff" />
      <rect x="-21" y="-20" width="42" height="11" rx="5" fill={tone} />
      <rect x="-21" y="-11" width="42" height="3" fill={tone} />
      <text x="0" y="9" textAnchor="middle" fontSize="13" fontWeight="800" fill={INK}>
        {label}
      </text>
    </g>
  );
}

function ServerRack({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="0" y="0" width="54" height="92" rx="5" fill="#232a44" stroke="#3b4568" strokeWidth="1.5" />
      {[8, 28, 48, 68].map((slot, index) => (
        <g key={slot}>
          <rect x="6" y={slot} width="42" height="14" rx="3" fill="#2d3554" />
          <circle
            cx="13"
            cy={slot + 7}
            r="2.4"
            fill="#ff6b81"
            className="art-blink"
            style={{ animationDelay: `${index * 0.35}s` }}
          />
          <rect x="20" y={slot + 5.5} width="22" height="3" rx="1.5" fill="#4a5680" />
        </g>
      ))}
      <rect x="0" y="92" width="54" height="4" rx="2" fill="#171c30" />
    </g>
  );
}

function Window({ x, y, w = 56, h = 44 }: { x: number; y: number; w?: number; h?: number }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="5" fill="#1b2a55" />
      <path d={`M${x + w / 2} ${y} v${h} M${x} ${y + h / 2} h${w}`} stroke="#2c3b6b" strokeWidth="2" />
      <circle cx={x + w * 0.68} cy={y + h * 0.34} r="8" fill="#ffe9a8" opacity="0.95" />
      <circle cx={x + w * 0.24} cy={y + h * 0.3} r="1" fill="#fff" opacity="0.8" />
      <circle cx={x + w * 0.38} cy={y + h * 0.66} r="0.9" fill="#fff" opacity="0.6" />
    </g>
  );
}

function Doc({ x, y, rotate = 0, tone = "#f4f7ff", lines = 3 }: { x: number; y: number; rotate?: number; tone?: string; lines?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
      <rect x="-16" y="-21" width="32" height="42" rx="3" fill={tone} />
      {Array.from({ length: lines }).map((_, index) => (
        <rect key={index} x="-10" y={-13 + index * 6} width={index === lines - 1 ? 12 : 20} height="2.4" rx="1.2" fill="#9aa6c9" />
      ))}
    </g>
  );
}

function Suitcase({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-12" y="-22" width="24" height="22" rx="4" fill="#ff9c6b" />
      <rect x="-4" y="-26" width="8" height="5" rx="2" fill="none" stroke="#b96a43" strokeWidth="2" />
      <path d="M-12 -12 h24" stroke="#b96a43" strokeWidth="1.4" opacity="0.7" />
    </g>
  );
}

function Bulb({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="art-glow">
        <circle r="8" fill="#ffe08a" />
        <circle r="8" fill="none" stroke="#ffd15c" strokeWidth="2" />
        <rect x="-3" y="7" width="6" height="4" rx="1.5" fill="#c9a24a" />
        <path d="M-13 -3 l-5 -2 M13 -3 l5 -2 M0 -16 v-5 M-10 -12 l-4 -4 M10 -12 l4 -4" stroke="#ffe08a" strokeWidth="1.8" strokeLinecap="round" opacity="0.8" />
      </g>
    </g>
  );
}

function Envelope({ x, y, heart = false }: { x: number; y: number; heart?: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-17" y="-12" width="34" height="24" rx="3" fill="#fff4f8" stroke="#ffb2c9" strokeWidth="1.4" />
      <path d="M-17 -10 L0 2 L17 -10" fill="none" stroke="#ff9cba" strokeWidth="1.8" strokeLinejoin="round" />
      {heart ? <path d="M0 8 c-4 -4 -8 -2 -8 2 c0 3 8 7 8 7 c0 0 8 -4 8 -7 c0 -4 -4 -6 -8 -2 z" fill="#ff6b81" transform="translate(0 -2) scale(0.7)" /> : null}
    </g>
  );
}

function Coin({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <circle r="9" fill="#ffd15c" stroke="#d9a531" strokeWidth="1.6" />
      <text x="0" y="3.4" textAnchor="middle" fontSize="9" fontWeight="800" fill="#8a6414">
        ₩
      </text>
    </g>
  );
}

function Plant({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 0 v-16" stroke="#3f8f63" strokeWidth="2.4" />
      <path d="M0 -10 q-14 -6 -12 -20 q12 -2 12 14 z" fill="#4fbf85" />
      <path d="M0 -12 q14 -8 12 -22 q-12 -2 -12 16 z" fill="#3fa873" />
      <rect x="-9" y="-1" width="18" height="12" rx="3" fill="#b9714c" />
      <rect x="-9" y="-3" width="18" height="4" rx="2" fill="#cf8459" />
    </g>
  );
}

function Smoke({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} fill="#c8d2ea" opacity="0.5">
      <circle r="6" />
      <circle cx="8" cy="-8" r="5" className="art-float" />
      <circle cx="-3" cy="-14" r="4" className="art-float" style={{ animationDelay: "0.8s" }} />
    </g>
  );
}

function Warning({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 -10 L10 8 H-10 Z" fill="#ffb86b" stroke="#e08a2e" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M0 -4 v5" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="0" cy="5" r="1.2" fill={INK} />
    </g>
  );
}

function StarField() {
  return (
    <g fill="#fff">
      <circle cx="26" cy="24" r="1.1" opacity="0.7" />
      <circle cx="120" cy="16" r="0.9" opacity="0.55" />
      <circle cx="168" cy="30" r="1.2" opacity="0.5" />
      <circle cx="286" cy="20" r="1" opacity="0.7" />
      <circle cx="250" cy="44" r="0.8" opacity="0.5" />
    </g>
  );
}

function Ground({ y = 148 }: { y?: number }) {
  return (
    <g>
      <rect x="0" y={y} width="320" height={180 - y} fill={FLOOR} />
      <path d={`M0 ${y} H320`} stroke="#2a3559" strokeWidth="1.5" opacity="0.7" />
    </g>
  );
}

function BulbString({ y = 26 }: { y?: number }) {
  return (
    <g>
      <path d={`M8 ${y} Q80 ${y + 16} 160 ${y + 6} Q240 ${y - 6} 312 ${y + 10}`} stroke="#4a5680" strokeWidth="1.4" fill="none" />
      {[36, 82, 128, 178, 224, 270].map((x, index) => (
        <g key={x} transform={`translate(${x} ${y + (index % 2 === 0 ? 10 : 4)})`}>
          <path d="M0 0 v5" stroke="#4a5680" strokeWidth="1.2" />
          <circle cx="0" cy="8" r="3.2" fill={index % 2 === 0 ? "#ffb86b" : "#4be1c0"} className="art-glow" />
        </g>
      ))}
    </g>
  );
}

/* ------------------------------------------------------------------ *
 * 장면
 * ------------------------------------------------------------------ */

function SceneServerNight() {
  return (
    <>
      <StarField />
      <Window x={18} y={18} />
      <ServerRack x={248} y={56} />
      <Desk x={36} y={126} w={150} />
      <Chibi x={78} y={126} shirt="#4be1c0" expr="worried" mark="!" />
      <Laptop x={112} y={126} dead />
      <Phone x={192} y={118} ring />
      <path d="M160 150 h60" stroke="#2a3559" strokeWidth="1.4" opacity="0.6" />
      <Ground />
    </>
  );
}

function SceneWaitingMail() {
  return (
    <>
      <StarField />
      <g opacity="0.9">
        <rect x="8" y="48" width="72" height="102" rx="5" fill="#1d2748" />
        <rect x="18" y="60" width="12" height="12" rx="2" fill="#ffe08a" opacity="0.7" />
        <rect x="40" y="60" width="12" height="12" rx="2" fill="#4be1c0" opacity="0.45" />
        <rect x="18" y="82" width="12" height="12" rx="2" fill="#4be1c0" opacity="0.45" />
        <rect x="40" y="82" width="12" height="12" rx="2" fill="#ffe08a" opacity="0.7" />
      </g>
      <rect x="246" y="62" width="66" height="88" rx="5" fill="#1d2748" />
      <rect x="256" y="74" width="12" height="12" rx="2" fill="#ffe08a" opacity="0.6" />
      <rect x="278" y="96" width="12" height="12" rx="2" fill="#ff9cba" opacity="0.5" />
      <Phone x={150} y={128} big />
      <g transform="translate(150 92)">
        <rect x="-12" y="-8" width="24" height="16" rx="3" fill="#fff4f8" />
        <path d="M-12 -6 L0 3 L12 -6" fill="none" stroke="#ff9cba" strokeWidth="1.6" />
        <circle cx="19" cy="-13" r="2" fill="#c79bff" />
        <circle cx="26" cy="-13" r="2" fill="#c79bff" />
        <circle cx="33" cy="-13" r="2" fill="#c79bff" />
      </g>
      <Calendar x={62} y={88} label="17" tone="#6ea8ff" />
      <Chibi x={196} y={142} shirt="#c79bff" expr="worried" />
      <Ground />
    </>
  );
}

function ScenePartyClaim() {
  return (
    <>
      <BulbString />
      <g fill="#ffb86b" opacity="0.8">
        <rect x="36" y="62" width="4" height="4" rx="1" transform="rotate(20 38 64)" />
        <rect x="146" y="48" width="4" height="4" rx="1" transform="rotate(-15 148 50)" />
        <rect x="262" y="66" width="4" height="4" rx="1" transform="rotate(35 264 68)" />
      </g>
      <Chibi x={116} y={148} shirt="#4be1c0" expr="smug" flip />
      <Bulb x={116} y={92} />
      <Chibi x={208} y={148} shirt="#ff9cba" expr="shock" mark="!" />
      <g>
        <Chibi x={40} y={150} s={0.72} shirt="#c79bff" expr="happy" />
        <Chibi x={284} y={150} s={0.72} shirt="#ffb86b" expr="happy" flip />
      </g>
      <Ground />
    </>
  );
}

function SceneMoneyCrossroads() {
  return (
    <>
      <StarField />
      <path d="M160 150 L100 180 L40 180 L120 150 Z" fill="#1a2340" />
      <path d="M160 150 L220 180 L280 180 L200 150 Z" fill="#1a2340" />
      <g>
        <rect x="20" y="52" width="94" height="62" rx="8" fill="#1e2848" stroke="#4a5680" strokeWidth="1.4" />
        <g transform="translate(52 74) scale(0.9)">
          <rect x="-14" y="-10" width="28" height="18" rx="2" fill="#20263d" />
          <rect x="-11.5" y="-7.5" width="23" height="12" rx="1.5" fill="#5aa9ff" />
          <rect x="-16" y="8" width="32" height="3" rx="1.5" fill="#3a4468" />
        </g>
        <g transform="translate(88 88)">
          <path d="M-7 -7 L4 4 M-2 -9 L7 0" stroke="#ffb86b" strokeWidth="3" strokeLinecap="round" />
        </g>
      </g>
      <g>
        <rect x="206" y="52" width="94" height="62" rx="8" fill="#33203a" stroke="#7a4a72" strokeWidth="1.4" />
        <Envelope x={266} y={76} heart />
        <Coin x={230} y={100} s={0.7} />
      </g>
      <Chibi x={160} y={150} shirt="#6ea8ff" expr="worried" mark="?" />
      <Coin x={40} y={138} s={0.8} />
      <Coin x={54} y={144} s={0.8} />
      <Ground />
    </>
  );
}

function SceneOfficeDoor() {
  return (
    <>
      <StarField />
      <rect x="196" y="34" width="82" height="116" rx="5" fill="#26304f" stroke="#4a5680" strokeWidth="2" />
      <rect x="204" y="42" width="66" height="100" rx="3" fill="#33507a" opacity="0.6" />
      <path d="M237 42 v100" stroke="#4a5680" strokeWidth="1.6" />
      <rect x="252" y="84" width="5" height="12" rx="2.5" fill="#ffe08a" />
      <text x="237" y="76" textAnchor="middle" fontSize="7.5" fontWeight="800" fill="#dbe6ff" letterSpacing="0.5">
        직원만 출입
      </text>
      <rect x="286" y="76" width="8" height="18" rx="2" fill="#1b2033" stroke="#4a5680" strokeWidth="1" />
      <circle cx="290" cy="82" r="2" fill="#ff6b81" className="art-blink" />
      <Desk x={16} y={126} w={110} />
      <Plant x={150} y={150} />
      <Chibi x={126} y={150} shirt="#ffb86b" expr="worried" mark="!" />
      <Suitcase x={160} y={150} />
      <Clock x={126} y={78} r={16} hourAngle={330} minuteAngle={180} />
      <Ground />
    </>
  );
}

function SceneDeadLaptop() {
  return (
    <>
      <rect x="168" y="24" width="128" height="74" rx="4" fill="#0e1428" stroke="#39456e" strokeWidth="2" />
      <path d="M168 98 L150 130 M296 98 L314 130" stroke="#39456e" strokeWidth="2" />
      <path d="M206 46 l24 20 M230 46 l-24 20" stroke="#ff8f6b" strokeWidth="3" strokeLinecap="round" />
      <Clock x={64} y={62} r={24} hourAngle={300} minuteAngle={60} />
      <text x="64" y="106" textAnchor="middle" fontSize="10" fontWeight="800" fill="#ffb2a1">
        10분
      </text>
      <Desk x={24} y={132} w={190} />
      <Chibi x={84} y={132} shirt="#c79bff" expr="shock" mark="!" />
      <Laptop x={132} y={132} dead />
      <Smoke x={148} y={112} />
      <Ground />
    </>
  );
}

function SceneJobOffers() {
  return (
    <>
      <StarField />
      <g>
        <rect x="16" y="42" width="104" height="80" rx="9" fill="#173a3a" stroke="#3fbf9c" strokeWidth="1.6" />
        <text x="68" y="72" textAnchor="middle" fontSize="20" fontWeight="900" fill="#6ff0cf">
          +15%
        </text>
        <Coin x={44} y={96} s={0.8} />
        <Coin x={62} y={102} s={0.8} />
        <Coin x={80} y={96} s={0.8} />
      </g>
      <g>
        <rect x="200" y="42" width="104" height="80" rx="9" fill="#3a2418" stroke="#d08a45" strokeWidth="1.6" />
        <Warning x={226} y={70} s={1.1} />
        <Warning x={252} y={70} s={1.1} />
        <Warning x={278} y={70} s={1.1} />
        <text x="252" y="104" textAnchor="middle" fontSize="10" fontWeight="800" fill="#ffc78a">
          팀장이 자주 바뀜
        </text>
      </g>
      <Chibi x={160} y={152} shirt="#6ea8ff" expr="worried" mark="?" />
      <Ground />
    </>
  );
}

function SceneMeetingNumber() {
  return (
    <>
      <Chart x={218} y={30} w={76} h={48} bars={[0.55, 0.8, 0.35, 0.7]} highlight={2} />
      <rect x="12" y="118" width="230" height="10" rx="5" fill="#3a4468" />
      <rect x="24" y="128" width="8" height="22" fill="#2b3352" />
      <rect x="222" y="128" width="8" height="22" fill="#2b3352" />
      <Chibi x={54} y={118} s={0.78} shirt="#4be1c0" expr="worried" />
      <Chibi x={104} y={118} s={0.78} shirt="#ff9cba" expr="calm" flip />
      <Chibi x={188} y={150} shirt="#6ea8ff" expr="happy" mark="!" />
      <g transform="translate(150 108)">
        <rect x="-14" y="-10" width="28" height="20" rx="3" fill="#f4f7ff" />
        <path d="M-7 -4 h14 M-7 0 h9" stroke="#9aa6c9" strokeWidth="2" strokeLinecap="round" />
      </g>
      <Ground />
    </>
  );
}

function SceneFireAlarm() {
  return (
    <>
      <g>
        <path d="M0 180 L70 90 L70 0 L0 0 Z" fill="#1a1f38" opacity="0.7" />
        <path d="M320 180 L250 90 L250 0 L320 0 Z" fill="#1a1f38" opacity="0.7" />
      </g>
      <g transform="translate(92 62)">
        <circle r="21" fill="#ff5c6c" opacity="0.18" className="art-pulse" />
        <path d="M-12 7 v-8 a12 12 0 0 1 24 0 v8 z" fill="#ff5c6c" stroke="#ffb2a1" strokeWidth="1.6" />
        <rect x="-15" y="7" width="30" height="4" rx="2" fill="#ffb2a1" />
        <circle cx="0" cy="14" r="3.2" fill="#ffd15c" />
        <path d="M-18 -4 q-5 -3 -6 -9 M18 -4 q5 -3 6 -9" stroke="#ffd15c" strokeWidth="2" fill="none" strokeLinecap="round" opacity="0.85" />
      </g>
      <g transform="translate(222 70)">
        <rect x="-30" y="0" width="60" height="80" rx="4" fill="#2a3453" stroke="#4a5680" strokeWidth="2" />
        <path d="M0 0 v80" stroke="#4a5680" strokeWidth="2" />
        <path d="M-16 30 l22 22 M6 30 l-22 22" stroke="#ff6b81" strokeWidth="3.4" strokeLinecap="round" />
      </g>
      <g transform="translate(300 52)">
        <rect x="-26" y="0" width="46" height="18" rx="3" fill="#133b2e" stroke="#3fbf9c" strokeWidth="1.6" />
        <text x="-3" y="12" textAnchor="middle" fontSize="9" fontWeight="800" fill="#6ff0cf">
          EXIT
        </text>
      </g>
      <g fill="#3fbf9c" opacity="0.8">
        <rect x="262" y="112" width="14" height="10" rx="1.5" />
        <rect x="276" y="102" width="14" height="20" rx="1.5" />
        <rect x="290" y="92" width="14" height="30" rx="1.5" />
      </g>
      <path d="M269 108 v-7 M265 104 l4 -4 l4 4" stroke="#0e1428" strokeWidth="2" fill="none" strokeLinecap="round" />
      <Chibi x={146} y={150} shirt="#ffb86b" expr="shock" mark="!" />
      <path d="M120 142 q-18 -6 -24 4 M172 142 q18 -6 24 4" stroke="#ffb86b" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
      <Smoke x={60} y={30} />
      <Smoke x={190} y={24} />
      <Ground />
    </>
  );
}

function SceneTeamGap() {
  return (
    <>
      <Calendar x={276} y={66} label="D-7" tone="#ff8f6b" />
      <g fill="#1c2340" stroke="#39456e" strokeWidth="1.2">
        <rect x="10" y="96" width="52" height="8" rx="4" />
        <rect x="84" y="96" width="52" height="8" rx="4" />
        <rect x="158" y="96" width="52" height="8" rx="4" />
        <rect x="232" y="96" width="52" height="8" rx="4" />
      </g>
      <g stroke="#4a5680" strokeWidth="2" fill="none" opacity="0.8">
        <path d="M16 104 v18 M56 104 v18 M90 104 v18 M130 104 v18 M164 104 v18 M204 104 v18 M238 104 v18 M278 104 v18" />
      </g>
      <g opacity="0.55">
        <rect x="84" y="70" width="52" height="8" rx="4" fill="#1c2340" stroke="#39456e" strokeDasharray="3 3" />
        <rect x="232" y="70" width="52" height="8" rx="4" fill="#1c2340" stroke="#39456e" strokeDasharray="3 3" />
      </g>
      <Chibi x={36} y={150} s={0.82} shirt="#4be1c0" expr="calm" />
      <Chibi x={184} y={150} s={0.82} shirt="#6ea8ff" expr="worried" mark="!" />
      <Chibi x={110} y={150} s={0.82} shirt="#c79bff" expr="calm" flip />
      <g transform="translate(268 140)">
        <rect x="-14" y="-14" width="28" height="24" rx="3" fill="#b9714c" />
        <path d="M-14 -8 h28" stroke="#8a4f33" strokeWidth="2" />
        <path d="M0 -14 v-5 h8 v5" fill="none" stroke="#8a4f33" strokeWidth="2" />
      </g>
      <Ground />
    </>
  );
}

function SceneStartupOffer() {
  return (
    <>
      <StarField />
      <g transform="translate(54 40) rotate(18)">
        <path d="M0 -22 q10 10 10 24 l-10 8 l-10 -8 q0 -14 10 -24 z" fill="#f4f7ff" stroke="#8d9ac4" strokeWidth="1.4" />
        <circle cx="0" cy="-4" r="4" fill="#6ea8ff" />
        <path d="M-10 10 l-6 8 M10 10 l6 8" stroke="#ff8f6b" strokeWidth="3" strokeLinecap="round" />
      </g>
      <Chibi x={132} y={150} shirt="#4be1c0" expr="happy" />
      <Chibi x={174} y={150} shirt="#6ea8ff" expr="happy" flip />
      <g transform="translate(152 124)">
        <circle r="4" fill={SKIN} />
      </g>
      <Chart x={228} y={44} w={72} h={42} bars={[0.5, 0.5, 0.9, 0.3]} highlight={3} />
      <Doc x={248} y={140} rotate={-8} />
      <path d="M228 124 l16 -8" stroke="#ffe08a" strokeWidth="2.4" strokeLinecap="round" />
      <Ground />
    </>
  );
}

function SceneBlameMeeting() {
  return (
    <>
      <path d="M120 0 L190 0 L250 180 L60 180 Z" fill="#2b3557" opacity="0.5" />
      <Chibi x={160} y={152} shirt="#ff9cba" expr="worried" mark="!" />
      <Chibi x={62} y={150} shirt="#ff8f6b" expr="angry" flip />
      <path d="M84 112 l32 -12" stroke="#ff8f6b" strokeWidth="3.4" strokeLinecap="round" />
      <g>
        <Chibi x={268} y={150} s={0.7} shirt="#c79bff" expr="calm" flip />
        <Chibi x={296} y={156} s={0.62} shirt="#6ea8ff" expr="calm" flip />
      </g>
      <Doc x={214} y={168} rotate={6} tone="#f4f7ff" lines={4} />
      <rect x="24" y="164" width="272" height="8" rx="4" fill="#3a4468" />
      <Ground />
    </>
  );
}

function SceneAuditPapers() {
  return (
    <>
      <Doc x={116} y={104} rotate={-6} />
      <Doc x={130} y={100} rotate={4} tone="#e8eeff" />
      <Doc x={144} y={104} rotate={0} />
      <g transform="translate(186 82) rotate(12)">
        <circle r="20" fill="none" stroke="#ff6b81" strokeWidth="3.4" opacity="0.9" />
        <text x="0" y="5" textAnchor="middle" fontSize="12" fontWeight="900" fill="#ff6b81">
          감사
        </text>
      </g>
      <g transform="translate(244 110)">
        <circle r="13" fill="none" stroke="#8d9ac4" strokeWidth="3" />
        <path d="M9 9 l10 10" stroke="#8d9ac4" strokeWidth="4" strokeLinecap="round" />
      </g>
      <Clock x={64} y={58} r={22} hourAngle={270} minuteAngle={0} />
      <text x="64" y="100" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#ffb2a1">
        내일 9시
      </text>
      <Desk x={24} y={148} w={272} />
      <Chibi x={80} y={148} s={0.85} shirt="#4be1c0" expr="worried" />
      <path d="M206 146 l14 -6" stroke="#ffe08a" strokeWidth="2.6" strokeLinecap="round" />
      <Ground />
    </>
  );
}

function SceneMidnightDeadline() {
  return (
    <>
      <StarField />
      <Clock x={62} y={60} r={30} hourAngle={330} minuteAngle={60} />
      <text x="62" y="106" textAnchor="middle" fontSize="10" fontWeight="800" fill="#cfc7ff">
        11:10
      </text>
      <Chart x={146} y={34} w={82} h={48} bars={[0.9, 0.75, 0.1, 0.1]} highlight={2} />
      <g transform="translate(254 44)">
        <path d="M-10 10 h20 l-3 14 h-14 z" fill="#f4f7ff" />
        <path d="M-10 10 q10 -6 20 0" fill="none" stroke="#8d9ac4" strokeWidth="1.6" />
        <path d="M-4 4 q-2 -6 2 -10 M4 4 q2 -6 -2 -10" stroke="#c8d2ea" strokeWidth="1.4" fill="none" opacity="0.6" />
      </g>
      <Desk x={20} y={140} w={210} />
      <Chibi x={86} y={140} s={0.9} shirt="#6ea8ff" expr="worried" mark="!" />
      <Laptop x={132} y={140} />
      <rect x="248" y="118" width="56" height="30" rx="3" fill="#1e2848" stroke="#39456e" strokeWidth="1.4" />
      <path d="M254 128 h44 M254 134 h30" stroke="#5aa9ff" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
      <Ground />
    </>
  );
}

function SceneTwoOffers() {
  return (
    <>
      <StarField />
      <g transform="translate(160 54)">
        <path d="M0 -12 v10" stroke="#8d9ac4" strokeWidth="3" />
        <path d="M-46 2 h92" stroke="#8d9ac4" strokeWidth="3" strokeLinecap="round" />
        <path d="M-46 2 l-8 18 h28 z" fill="#6ea8ff" opacity="0.35" />
        <path d="M46 2 l-8 18 h28 z" fill="#ffb86b" opacity="0.35" />
        <g transform="translate(-38 14)">
          <rect x="-16" y="-6" width="32" height="24" rx="3" fill="#f4f7ff" />
          <text x="0" y="8" textAnchor="middle" fontSize="9" fontWeight="900" fill="#6ea8ff">
            A
          </text>
        </g>
        <g transform="translate(38 14)">
          <rect x="-16" y="-6" width="32" height="24" rx="3" fill="#f4f7ff" />
          <text x="0" y="8" textAnchor="middle" fontSize="9" fontWeight="900" fill="#ff9c6b">
            B
          </text>
        </g>
        <circle cx="0" cy="32" r="7" fill="#39456e" />
      </g>
      <Calendar x={272} y={62} label="금" tone="#ff8f6b" />
      <Chibi x={160} y={154} shirt="#c79bff" expr="worried" mark="?" />
      <Ground />
    </>
  );
}

function SceneCommute() {
  return (
    <>
      <g>
        <rect x="176" y="34" width="128" height="86" rx="14" fill="#26304f" stroke="#4a5680" strokeWidth="2" />
        <rect x="190" y="48" width="100" height="38" rx="6" fill="#33507a" opacity="0.7" />
        <circle cx="200" cy="112" r="8" fill="#1b2033" stroke="#4a5680" strokeWidth="2" />
        <circle cx="280" cy="112" r="8" fill="#1b2033" stroke="#4a5680" strokeWidth="2" />
        <circle cx="274" cy="60" r="3.4" fill="#ff6b81" className="art-blink" />
      </g>
      <Clock x={86} y={54} r={22} hourAngle={315} minuteAngle={90} />
      <path d="M60 92 h50 M60 100 h32" stroke="#ff8f6b" strokeWidth="2.4" strokeLinecap="round" opacity="0.8" />
      <Chibi x={102} y={154} shirt="#4be1c0" expr="worried" mark="!" />
      <Phone x={134} y={146} ring />
      <Ground />
    </>
  );
}

function ScenePermission() {
  return (
    <>
      <StarField />
      <g transform="translate(160 92)">
        <rect x="-46" y="-70" width="92" height="140" rx="12" fill="#20263d" stroke="#4a5680" strokeWidth="2" />
        <rect x="-39" y="-62" width="78" height="118" rx="6" fill="#121a33" />
        <g stroke="#39456e" strokeWidth="1.4">
          <path d="M-31 -44 h62 M-31 -26 h62 M-31 -8 h62" />
        </g>
        <g>
          <circle cx="-22" cy="-37" r="5" fill="#4be1c0" />
          <circle cx="-22" cy="-19" r="5" fill="#4be1c0" />
          <circle cx="-22" cy="-1" r="5" fill="#ff6b81" />
          <rect x="18" y="-40" width="14" height="7" rx="3.5" fill="#4be1c0" />
          <rect x="18" y="-22" width="14" height="7" rx="3.5" fill="#4be1c0" />
          <rect x="18" y="-4" width="14" height="7" rx="3.5" fill="#39456e" />
        </g>
        <g transform="translate(0 38)">
          <path d="M0 -14 l13 6 v9 c0 9 -7 14 -13 17 c-6 -3 -13 -8 -13 -17 v-9 z" fill="#6ea8ff" opacity="0.9" />
          <path d="M-5 2 l4 4 l7 -8" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        </g>
      </g>
      <Chibi x={64} y={156} s={0.8} shirt="#ffb86b" expr="worried" mark="?" />
      <Ground />
    </>
  );
}

function SceneProposalDesk() {
  return (
    <>
      <StarField />
      <g transform="translate(196 34)">
        <path d="M17 -40 V0" stroke="#8d9ac4" strokeWidth="1.4" />
        <path d="M-20 18 L20 18 L38 66 L-38 66 Z" fill="#ffe08a" opacity="0.09" />
        <path d="M0 0 h34 l-12 18 h-22 z" fill="#ffe08a" opacity="0.9" />
        <path d="M34 0 l-12 18" stroke="#d9a531" strokeWidth="2" />
        <circle cx="17" cy="20" r="3" fill="#fff6cf" />
      </g>
      <Desk x={20} y={132} w={280} />
      <Doc x={92} y={112} rotate={-6} />
      <Doc x={104} y={108} rotate={3} tone="#e8eeff" />
      <Laptop x={168} y={132} />
      <g transform="translate(236 108)">
        <path d="M-9 8 h18 l-2.5 12 h-13 z" fill="#f4f7ff" />
        <path d="M-9 8 q9 -5 18 0" fill="none" stroke="#8d9ac4" strokeWidth="1.4" />
      </g>
      <Chibi x={48} y={150} s={0.8} shirt="#c79bff" expr="calm" />
      <Ground />
    </>
  );
}

function SceneQuiz() {
  return (
    <>
      <path d="M120 0 L200 0 L250 180 L70 180 Z" fill="#2b3557" opacity="0.45" />
      <g>
        <rect x="24" y="66" width="86" height="62" rx="8" fill="#1e2848" stroke="#6ea8ff" strokeWidth="2" transform="rotate(-6 67 97)" />
        <text x="67" y="108" textAnchor="middle" fontSize="26" fontWeight="900" fill="#6ea8ff" transform="rotate(-6 67 97)">
          A
        </text>
      </g>
      <g>
        <rect x="210" y="66" width="86" height="62" rx="8" fill="#33203a" stroke="#ffb86b" strokeWidth="2" transform="rotate(6 253 97)" />
        <text x="253" y="108" textAnchor="middle" fontSize="26" fontWeight="900" fill="#ffb86b" transform="rotate(6 253 97)">
          B
        </text>
      </g>
      <Coin x={160} y={60} s={0.8} />
      <g transform="translate(196 54) rotate(16)">
        <rect x="-8" y="-8" width="16" height="16" rx="3" fill="#f4f7ff" />
        <circle cx="-3" cy="-3" r="1.4" fill={INK} />
        <circle cx="3" cy="-3" r="1.4" fill={INK} />
        <circle cx="0" cy="3" r="1.4" fill={INK} />
      </g>
      <Chibi x={160} y={156} shirt="#4be1c0" expr="happy" />
      <Ground />
    </>
  );
}

const SCENES: Record<SceneId, () => ReactElement> = {
  "server-night": SceneServerNight,
  "waiting-mail": SceneWaitingMail,
  "party-claim": ScenePartyClaim,
  "money-crossroads": SceneMoneyCrossroads,
  "office-door": SceneOfficeDoor,
  "dead-laptop": SceneDeadLaptop,
  "job-offers": SceneJobOffers,
  "meeting-number": SceneMeetingNumber,
  "fire-alarm": SceneFireAlarm,
  "team-gap": SceneTeamGap,
  "startup-offer": SceneStartupOffer,
  "blame-meeting": SceneBlameMeeting,
  "audit-papers": SceneAuditPapers,
  "midnight-deadline": SceneMidnightDeadline,
  "two-offers": SceneTwoOffers,
  commute: SceneCommute,
  permission: ScenePermission,
  "proposal-desk": SceneProposalDesk,
  quiz: SceneQuiz,
};

/** 실제로 그림이 있는 장면 키 목록 (문제 은행이 빈 그림을 가리키지 않는지 검사할 때 씁니다) */
export const SCENE_IDS = Object.keys(SCENES) as SceneId[];

const THEMES: Record<SceneId, { top: string; bottom: string; glow: string }> = {
  "server-night": { top: "#111a36", bottom: "#0a0f22", glow: "#2b3f78" },
  "waiting-mail": { top: "#141b3a", bottom: "#0b1024", glow: "#3a2f68" },
  "party-claim": { top: "#2b1c36", bottom: "#180f24", glow: "#6b3e6e" },
  "money-crossroads": { top: "#141d3c", bottom: "#0b1024", glow: "#2f4a7a" },
  "office-door": { top: "#171f3c", bottom: "#0c1124", glow: "#35507e" },
  "dead-laptop": { top: "#241726", bottom: "#130c1a", glow: "#6a3350" },
  "job-offers": { top: "#151f3d", bottom: "#0b1124", glow: "#2f6b62" },
  "meeting-number": { top: "#171f3c", bottom: "#0c1124", glow: "#33507e" },
  "fire-alarm": { top: "#2e1620", bottom: "#170b10", glow: "#7a2f3c" },
  "team-gap": { top: "#161e3a", bottom: "#0b1023", glow: "#2f4a7a" },
  "startup-offer": { top: "#15233c", bottom: "#0b1224", glow: "#2f6b62" },
  "blame-meeting": { top: "#221a34", bottom: "#120e1e", glow: "#5a3d78" },
  "audit-papers": { top: "#1b1c33", bottom: "#0d0f1f", glow: "#4a4a7a" },
  "midnight-deadline": { top: "#121a38", bottom: "#090e1f", glow: "#3a3f80" },
  "two-offers": { top: "#1a1a38", bottom: "#0d0e22", glow: "#4a3f80" },
  commute: { top: "#141c38", bottom: "#0a0f24", glow: "#2f4a7a" },
  permission: { top: "#121c34", bottom: "#090e1e", glow: "#245a58" },
  "proposal-desk": { top: "#1a1a34", bottom: "#0d0e20", glow: "#4a3f78" },
  quiz: { top: "#20182f", bottom: "#110d1c", glow: "#5a3d78" },
};

interface SceneArtProps {
  scene: SceneId;
  className?: string;
}

export function SceneArt({ scene, className = "" }: SceneArtProps) {
  const rawId = useId();
  const uid = `scene${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const theme = THEMES[scene] ?? THEMES.quiz;
  const Scene = SCENES[scene] ?? SceneQuiz;

  return (
    <svg
      className={`scene-art ${className}`.trim()}
      viewBox="0 0 320 180"
      preserveAspectRatio="xMidYMid slice"
      role="presentation"
      aria-hidden="true"
      data-scene={scene}
    >
      <defs>
        <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={theme.top} />
          <stop offset="100%" stopColor={theme.bottom} />
        </linearGradient>
        <radialGradient id={`${uid}-glow`} cx="50%" cy="30%" r="60%">
          <stop offset="0%" stopColor={theme.glow} stopOpacity="0.55" />
          <stop offset="100%" stopColor={theme.glow} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="320" height="180" fill={`url(#${uid}-sky)`} />
      <rect width="320" height="180" fill={`url(#${uid}-glow)`} />
      <Scene />
    </svg>
  );
}
