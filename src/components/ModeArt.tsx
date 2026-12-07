import { useId, type ReactElement } from "react";
import type { ModeSceneId } from "../types/modeTest";

/**
 * 어린이·MZ 테스트 장면 일러스트.
 *
 * 기존 SceneArt 와 같은 320x180 좌표계·납작한 도형 스타일을 쓰되, 어린이 화면은
 * 밝고 둥근 색, MZ 화면은 dusk 톤으로 따로 그립니다. 텍스트는 HTML이 담당하고
 * SVG는 그림만 담당합니다.
 */

const INK = "#1b2033";

type Mood = "happy" | "wow" | "calm" | "sad";

interface PupProps {
  x: number;
  y: number;
  s?: number;
  fur: string;
  inner?: string;
  ear?: "pointy" | "round" | "floppy" | "long";
  shirt?: string;
  mood?: Mood;
  flip?: boolean;
}

function Pup({
  x,
  y,
  s = 1,
  fur,
  inner = "#ffd9c9",
  ear = "pointy",
  shirt = "#7ec8ff",
  mood = "happy",
  flip = false,
}: PupProps) {
  const ears = (() => {
    if (ear === "round") {
      return (
        <>
          <circle cx="-8.5" cy="-42" r="5.2" fill={fur} />
          <circle cx="8.5" cy="-42" r="5.2" fill={fur} />
          <circle cx="-8.5" cy="-42" r="2.4" fill={inner} />
          <circle cx="8.5" cy="-42" r="2.4" fill={inner} />
        </>
      );
    }
    if (ear === "floppy") {
      return (
        <>
          <ellipse cx="-10.5" cy="-34" rx="4.6" ry="8.4" fill={fur} transform="rotate(-16 -10.5 -34)" />
          <ellipse cx="10.5" cy="-34" rx="4.6" ry="8.4" fill={fur} transform="rotate(16 10.5 -34)" />
        </>
      );
    }
    if (ear === "long") {
      return (
        <>
          <ellipse cx="-5" cy="-52" rx="3.4" ry="9" fill={fur} />
          <ellipse cx="5" cy="-52" rx="3.4" ry="9" fill={fur} />
          <ellipse cx="-5" cy="-52" rx="1.5" ry="5.4" fill={inner} />
          <ellipse cx="5" cy="-52" rx="1.5" ry="5.4" fill={inner} />
        </>
      );
    }
    return (
      <>
        <path d={`M-11.5 -40 l3.4 -9.5 l6.6 5.6 z`} fill={fur} />
        <path d={`M11.5 -40 l-3.4 -9.5 l-6.6 5.6 z`} fill={fur} />
        <path d={`M-10 -41.5 l2 -5 l3.6 3 z`} fill={inner} />
        <path d={`M10 -41.5 l-2 -5 l-3.6 3 z`} fill={inner} />
      </>
    );
  })();

  const face = (() => {
    if (mood === "wow") {
      return (
        <>
          <circle cx="-4" cy="-33" r="2" fill={INK} />
          <circle cx="4" cy="-33" r="2" fill={INK} />
          <ellipse cx="0" cy="-26" rx="2" ry="2.6" fill={INK} />
        </>
      );
    }
    if (mood === "sad") {
      return (
        <>
          <circle cx="-4" cy="-33" r="1.7" fill={INK} />
          <circle cx="4" cy="-33" r="1.7" fill={INK} />
          <path d="M-2.6 -26 q2.6 -2.4 5.2 0" stroke={INK} strokeWidth="1.5" fill="none" strokeLinecap="round" />
        </>
      );
    }
    if (mood === "calm") {
      return (
        <>
          <path d="M-5.8 -33 h2.6 M3.2 -33 h2.6" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
          <path d="M-2.4 -26.5 h4.8" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />
        </>
      );
    }
    return (
      <>
        <circle cx="-4" cy="-33" r="1.9" fill={INK} />
        <circle cx="4" cy="-33" r="1.9" fill={INK} />
        <path d="M-3 -26.4 q3 2.8 6 0" stroke={INK} strokeWidth="1.6" fill="none" strokeLinecap="round" />
      </>
    );
  })();

  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      <ellipse cx="0" cy="1" rx="10.5" ry="2.4" fill="#000" opacity="0.18" />
      <rect x="-6.6" y="-10" width="4.8" height="11" rx="2.4" fill="#3a4160" />
      <rect x="1.8" y="-10" width="4.8" height="11" rx="2.4" fill="#3a4160" />
      <rect x="-9" y="-24" width="18" height="16" rx="8" fill={shirt} />
      <rect x="-12.4" y="-22" width="3.8" height="11" rx="1.9" fill={shirt} transform="rotate(12 -11 -17)" />
      <rect x="8.6" y="-22" width="3.8" height="11" rx="1.9" fill={shirt} transform="rotate(-12 11 -17)" />
      {ears}
      <circle cx="0" cy="-33" r="11.2" fill={fur} />
      <ellipse cx="0" cy="-27.4" rx="5.6" ry="4" fill="#fff7f2" />
      <circle cx="0" cy="-29.4" r="1.5" fill={INK} opacity="0.85" />
      {face}
      <circle cx="-8" cy="-28.6" r="2" fill="#ff9aa8" opacity="0.5" />
      <circle cx="8" cy="-28.6" r="2" fill="#ff9aa8" opacity="0.5" />
    </g>
  );
}

interface PersonProps {
  x: number;
  y: number;
  s?: number;
  hair?: string;
  shirt?: string;
  skin?: string;
  mood?: Mood;
  flip?: boolean;
  phone?: boolean;
}

function Person({
  x,
  y,
  s = 1,
  hair = "#2b3050",
  shirt = "#8b7cff",
  skin = "#ffd6b8",
  mood = "calm",
  flip = false,
  phone = false,
}: PersonProps) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      <ellipse cx="0" cy="1" rx="10" ry="2.2" fill="#000" opacity="0.22" />
      <rect x="-6.2" y="-12" width="4.4" height="13" rx="2.2" fill="#262c46" />
      <rect x="1.8" y="-12" width="4.4" height="13" rx="2.2" fill="#262c46" />
      <rect x="-8.6" y="-28" width="17.2" height="20" rx="8" fill={shirt} />
      <circle cx="0" cy="-38" r="10.4" fill={skin} />
      <path d="M-10.4 -39 a10.4 10.4 0 0 1 20.8 -1 q-3.6 -5 -10.4 -4 q-6.6 -1 -10.4 5 z" fill={hair} />
      {mood === "happy" ? (
        <>
          <circle cx="-3.6" cy="-37.4" r="1.5" fill={INK} />
          <circle cx="3.6" cy="-37.4" r="1.5" fill={INK} />
          <path d="M-2.6 -32 q2.6 2.2 5.2 0" stroke={INK} strokeWidth="1.4" fill="none" strokeLinecap="round" />
        </>
      ) : mood === "sad" ? (
        <>
          <circle cx="-3.6" cy="-37.4" r="1.4" fill={INK} />
          <circle cx="3.6" cy="-37.4" r="1.4" fill={INK} />
          <path d="M-2.2 -32.4 q2.2 -1.8 4.4 0" stroke={INK} strokeWidth="1.3" fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path d="M-5 -37.4 h2.4 M2.6 -37.4 h2.4" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M-2 -32.4 h4" stroke={INK} strokeWidth="1.4" strokeLinecap="round" />
        </>
      )}
      {phone ? (
        <g transform="translate(7 -22)">
          <rect x="-3" y="-6" width="6" height="11" rx="1.6" fill="#0f1626" stroke="#5b6a92" strokeWidth="0.8" />
          <rect x="-2.2" y="-4.6" width="4.4" height="7" rx="1" fill="#8bd7ff" />
        </g>
      ) : null}
    </g>
  );
}

function Ground({ y = 148, color = "#2a3556" }: { y?: number; color?: string }) {
  return (
    <>
      <rect x="0" y={y} width="320" height={180 - y} fill={color} />
      <rect x="0" y={y} width="320" height="4" fill="#ffffff" opacity="0.12" />
    </>
  );
}

function Sun({ x = 262, y = 46, r = 15, color = "#ffd166" }: { x?: number; y?: number; r?: number; color?: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r + 7} fill={color} opacity="0.18" />
      <circle cx={x} cy={y} r={r} fill={color} />
    </g>
  );
}

function Cloud({ x, y, s = 1, color = "#f4f7ff" }: { x: number; y: number; s?: number; color?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill={color} opacity="0.92">
      <circle cx="-9" cy="0" r="7" />
      <circle cx="0" cy="-4" r="9" />
      <circle cx="10" cy="1" r="6.5" />
      <rect x="-14" y="0" width="28" height="7" rx="3.5" />
    </g>
  );
}

function Ball({ x, y, s = 1, color = "#ff7b6b" }: { x: number; y: number; s?: number; color?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <circle r="8" fill="#fdf7ea" />
      <path d="M0 0 L0 -8 A8 8 0 0 1 6.9 4 Z" fill={color} />
      <path d="M0 0 L0 -8 A8 8 0 0 0 -6.9 4 Z" fill="#ffd166" />
      <path d="M-6.9 4 A8 8 0 0 0 6.9 4 Z" fill="#8bd7ff" />
      <circle r="8" fill="none" stroke="#ffffff" strokeWidth="1.2" opacity="0.85" />
    </g>
  );
}

function Star({ x, y, r = 5, color = "#ffe08a" }: { x: number; y: number; r?: number; color?: string }) {
  return (
    <path
      transform={`translate(${x} ${y})`}
      d={`M0 ${-r} L${r * 0.28} ${-r * 0.3} L${r} ${-r * 0.25} L${r * 0.4} ${r * 0.25} L${r * 0.55} ${r} L0 ${r * 0.5} L${-r * 0.55} ${r} L${-r * 0.4} ${r * 0.25} L${-r} ${-r * 0.25} L${-r * 0.28} ${-r * 0.3} Z`}
      fill={color}
    />
  );
}

function Heart({ x, y, s = 1, color = "#ff8fa8" }: { x: number; y: number; s?: number; color?: string }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${s})`}
      d="M0 6 C-8 -1 -7 -8 -2.5 -8 C0 -8 0 -5.6 0 -5.6 C0 -5.6 0 -8 2.5 -8 C7 -8 8 -1 0 6 Z"
      fill={color}
    />
  );
}

function ChatBubble({
  x,
  y,
  w = 40,
  h = 22,
  color = "#ffffff",
  tail = "left",
  lines = 2,
}: {
  x: number;
  y: number;
  w?: number;
  h?: number;
  color?: string;
  tail?: "left" | "right";
  lines?: number;
}) {
  const tailPath =
    tail === "left"
      ? `M${x + 6} ${y + h} l-4 6 l9 -6 z`
      : `M${x + w - 6} ${y + h} l4 6 l-9 -6 z`;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={h / 2.4} fill={color} opacity="0.95" />
      <path d={tailPath} fill={color} opacity="0.95" />
      {Array.from({ length: lines }).map((_, index) => (
        <rect
          key={index}
          x={x + 7}
          y={y + 7 + index * 6}
          width={w - (index === lines - 1 ? 18 : 12)}
          height="2.6"
          rx="1.3"
          fill="#9aa6c4"
          opacity="0.7"
        />
      ))}
    </g>
  );
}

function Bench() {
  return (
    <g>
      <rect x="78" y="120" width="164" height="9" rx="4" fill="#8a5a3c" />
      <rect x="86" y="129" width="8" height="22" fill="#5d3c28" />
      <rect x="226" y="129" width="8" height="22" fill="#5d3c28" />
    </g>
  );
}

/* ------------------------------------------------------------------ *
 * kids scenes
 * ------------------------------------------------------------------ */

function SceneKidsRecess() {
  return (
    <>
      <Sun />
      <Cloud x={62} y={40} s={0.9} />
      <Ground y={146} color="#7cc98a" />
      <g transform="translate(0 0)">
        <rect x="18" y="70" width="86" height="76" rx="6" fill="#f3e6d2" />
        <rect x="18" y="70" width="86" height="14" rx="6" fill="#e2b48c" />
        {[0, 1, 2].map((row) =>
          [0, 1, 2].map((col) => (
            <rect
              key={`${row}-${col}`}
              x={28 + col * 25}
              y={92 + row * 18}
              width="16"
              height="12"
              rx="2"
              fill="#9fd3ff"
            />
          )),
        )}
        <rect x="56" y="130" width="14" height="16" rx="2" fill="#b07b52" />
      </g>
      <Ball x={150} y={68} s={1.1} />
      <Pup x={186} y={150} s={0.95} fur="#f0a95c" shirt="#ff8f6b" mood="happy" />
      <Pup x={238} y={150} s={0.95} fur="#c9c9d6" ear="round" shirt="#5fc7f0" mood="wow" flip />
      <Star x={146} y={56} r={4} />
      <Star x={272} y={92} r={3.4} />
    </>
  );
}

function SceneKidsLunch() {
  return (
    <>
      <Ground y={150} color="#4a5a7a" />
      <rect x="40" y="96" width="240" height="14" rx="7" fill="#c98b5e" />
      <rect x="60" y="110" width="10" height="46" fill="#8a5a3c" />
      <rect x="250" y="110" width="10" height="46" fill="#8a5a3c" />
      <rect x="112" y="78" width="96" height="18" rx="9" fill="#d9e6f2" />
      <path d="M120 78 h80 l-8 14 h-64 z" fill="#9fb6cc" opacity="0.5" />
      <ellipse cx="160" cy="82" rx="30" ry="9" fill="#b7d2e8" />
      <ellipse cx="160" cy="80" rx="20" ry="6" fill="#b18bd8" />
      <circle cx="154" cy="79" r="3" fill="#e2c8ff" />
      <circle cx="166" cy="80" r="2.2" fill="#8f66c4" />
      <rect x="132" y="72" width="3" height="26" rx="1.5" fill="#8a5a3c" transform="rotate(-14 133 85)" />
      <Pup x={70} y={150} s={0.9} fur="#c7b6ff" ear="long" shirt="#ffd166" mood="wow" />
      <Pup x={252} y={150} s={0.9} fur="#8fd6a8" ear="round" shirt="#ff9aa8" mood="calm" flip />
      <text x="196" y="60" fontSize="16" fontWeight="800" fill="#fff" opacity="0.85">
        ?
      </text>
    </>
  );
}

function SceneKidsGroup() {
  return (
    <>
      <Ground y={148} color="#4a5a7a" />
      <rect x="46" y="104" width="228" height="12" rx="6" fill="#c98b5e" />
      <rect x="54" y="116" width="10" height="34" fill="#8a5a3c" />
      <rect x="256" y="116" width="10" height="34" fill="#8a5a3c" />
      <g transform="rotate(-4 160 88)">
        <rect x="96" y="56" width="128" height="52" rx="5" fill="#fbf7ef" />
        <circle cx="128" cy="76" r="10" fill="#ffb3a0" />
        <rect x="146" y="66" width="58" height="7" rx="3.5" fill="#9fd3ff" />
        <rect x="146" y="80" width="44" height="6" rx="3" fill="#c7d6e8" />
        <path d="M114 100 l12 -10 l10 8 l12 -12 l16 14 z" fill="#8fd6a8" />
      </g>
      <g transform="rotate(10 176 92)">
        <rect x="170" y="46" width="6" height="28" rx="3" fill="#ffd166" />
        <path d="M176 46 l6 5 l-6 4 z" fill="#ff9aa8" />
      </g>
      <Pup x={250} y={152} s={0.85} fur="#ffc98a" shirt="#5fc7f0" mood="happy" flip />
      <Pup x={70} y={152} s={0.85} fur="#b8c0d8" ear="round" shirt="#c79bff" mood="calm" />
      <Pup x={160} y={158} s={0.8} fur="#f0a95c" shirt="#8fd6a8" mood="wow" />
    </>
  );
}

function SceneKidsFriendSad() {
  return (
    <>
      <Ground y={148} color="#4d5a78" />
      <Cloud x={92} y={44} s={1.1} color="#b9c4dc" />
      <g stroke="#8fb3e0" strokeWidth="2.4" strokeLinecap="round">
        <path d="M78 56 v9" />
        <path d="M92 58 v12" />
        <path d="M106 56 v9" />
      </g>
      <Pup x={104} y={152} s={1} fur="#b8c8e8" ear="floppy" shirt="#7f93c4" mood="sad" />
      <Pup x={214} y={152} s={1} fur="#ffc98a" shirt="#ff9aa8" mood="happy" flip />
      <Heart x={162} y={116} s={1.2} />
      <Star x={172} y={96} r={3.2} color="#ffe08a" />
      <Star x={214} y={70} r={4} color="#ffe08a" />
    </>
  );
}

function SceneKidsNewFriend() {
  return (
    <>
      <Ground y={146} color="#6fbf8a" />
      <Cloud x={230} y={38} s={0.8} />
      <Sun x={46} y={40} r={12} />
      <Bench />
      <Pup x={116} y={122} s={0.9} fur="#f0a95c" shirt="#ffd166" mood="happy" />
      <g transform="translate(128 78) rotate(-16)">
        <rect x="-2.4" y="-10" width="4.8" height="14" rx="2.4" fill="#f0a95c" />
        <circle cx="0" cy="-12" r="3.6" fill="#f0a95c" />
      </g>
      <Pup x={206} y={122} s={0.9} fur="#c9c9d6" ear="round" shirt="#9fd3ff" mood="calm" flip />
      <ChatBubble x={168} y={58} w={52} h={20} color="#ffffff" tail="left" lines={1} />
      <Star x={252} y={104} r={3.4} />
      <Star x={84} y={86} r={3} />
    </>
  );
}

function SceneKidsBlock() {
  return (
    <>
      <Ground y={150} color="#4a5a7a" />
      <g>
        <rect x="60" y="118" width="34" height="30" rx="4" fill="#ff9aa8" />
        <rect x="98" y="118" width="34" height="30" rx="4" fill="#9fd3ff" />
        <rect x="78" y="86" width="34" height="30" rx="4" fill="#ffd166" />
        <rect x="98" y="54" width="26" height="30" rx="4" fill="#8fd6a8" transform="rotate(8 111 69)" />
        <circle cx="136" cy="64" r="5" fill="#ff9aa8" />
      </g>
      <g transform="rotate(-6 234 92)">
        <rect x="196" y="62" width="76" height="56" rx="5" fill="#fbf7ef" />
        <rect x="206" y="72" width="34" height="6" rx="3" fill="#c7d6e8" />
        <rect x="206" y="84" width="52" height="5" rx="2.5" fill="#dfe8f4" />
        <rect x="206" y="94" width="44" height="5" rx="2.5" fill="#dfe8f4" />
        <circle cx="210" cy="108" r="4" fill="#ffb3a0" />
        <circle cx="222" cy="108" r="4" fill="#9fd3ff" />
      </g>
      <Pup x={42} y={162} s={0.95} fur="#c7b6ff" ear="pointy" shirt="#5fc7f0" mood="wow" />
      <Star x={168} y={40} r={3.6} />
    </>
  );
}

function SceneKidsJumpRope() {
  return (
    <>
      <Ground y={150} color="#6fbf8a" />
      <Sun x={270} y={38} r={12} />
      <Cloud x={60} y={36} s={0.8} />
      <path d="M78 76 q82 104 164 0" stroke="#ffd166" strokeWidth="3.4" fill="none" strokeDasharray="7 5" />
      <Pup x={74} y={88} s={0.72} fur="#f0a95c" shirt="#ff9aa8" mood="happy" />
      <Pup x={246} y={88} s={0.72} fur="#c9c9d6" ear="round" shirt="#9fd3ff" mood="happy" flip />
      <Pup x={160} y={148} s={1.05} fur="#8fd6a8" ear="long" shirt="#ffd166" mood="wow" />
      <Star x={130} y={70} r={4} />
      <Star x={196} y={62} r={3.4} />
    </>
  );
}

function SceneKidsHomework() {
  return (
    <>
      <Ground y={150} color="#4a5a7a" />
      <rect x="34" y="102" width="252" height="12" rx="6" fill="#c98b5e" />
      <rect x="44" y="114" width="10" height="36" fill="#8a5a3c" />
      <rect x="266" y="114" width="10" height="36" fill="#8a5a3c" />
      <g transform="rotate(-3 128 84)">
        <rect x="86" y="60" width="92" height="44" rx="4" fill="#fbf7ef" />
        <rect x="96" y="70" width="64" height="5" rx="2.5" fill="#b9c8dc" />
        <rect x="96" y="80" width="70" height="5" rx="2.5" fill="#dfe8f4" />
        <rect x="96" y="90" width="46" height="5" rx="2.5" fill="#dfe8f4" />
      </g>
      <g transform="translate(216 86) rotate(8)">
        <rect x="-22" y="-12" width="44" height="24" rx="10" fill="#5b6a92" />
        <circle cx="-12" cy="-2" r="4" fill="#1b2033" />
        <circle cx="8" cy="-2" r="4" fill="#ff9aa8" />
        <rect x="-4" y="-8" width="8" height="4" rx="2" fill="#1b2033" opacity="0.5" />
      </g>
      <g transform="translate(52 34)">
        <circle r="13" fill="#f4f7ff" />
        <path d="M0 0 v-8 M0 0 h6" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      </g>
      <Pup x={160} y={164} s={0.9} fur="#ffc98a" shirt="#9fd3ff" mood="calm" />
    </>
  );
}

function SceneKidsStage() {
  return (
    <>
      <Ground y={146} color="#3b2a4e" />
      <path d="M160 6 L236 146 L84 146 Z" fill="#ffe08a" opacity="0.16" />
      <rect x="62" y="118" width="196" height="28" rx="6" fill="#6b3e6e" />
      <rect x="62" y="112" width="196" height="8" rx="4" fill="#8f5690" />
      <Pup x={160} y={116} s={1.05} fur="#f0a95c" shirt="#ffd166" mood="happy" />
      <g transform="translate(196 84) rotate(20)">
        <rect x="-3" y="-2" width="6" height="22" rx="3" fill="#c7d6e8" />
        <circle cx="0" cy="-6" r="5" fill="#dfe8f4" />
      </g>
      <g>
        {[40, 70, 100, 220, 250, 280].map((x, index) => (
          <g key={x} transform={`translate(${x} ${168 - (index % 2) * 4})`}>
            <circle r="8" fill="#2a2240" />
            <circle cx="-2.6" cy="-1" r="1" fill="#8b93ad" />
            <circle cx="2.6" cy="-1" r="1" fill="#8b93ad" />
          </g>
        ))}
      </g>
      <Star x={96} y={46} r={4.6} />
      <Star x={228} y={38} r={3.6} />
      <Star x={252} y={70} r={2.8} />
    </>
  );
}

function SceneKidsDream() {
  return (
    <>
      <Ground y={148} color="#4b3f72" />
      <Cloud x={56} y={112} s={2.6} color="#6b5f9c" />
      <Pup x={96} y={148} s={0.95} fur="#ffc98a" ear="long" shirt="#9fd3ff" mood="calm" />
      <g>
        <circle cx="212" cy="62" r="42" fill="#f4f7ff" opacity="0.14" />
        <circle cx="212" cy="62" r="34" fill="#f4f7ff" opacity="0.18" />
        <Ball x={190} y={52} s={0.9} color="#ff9aa8" />
        <g transform="translate(226 48) rotate(12)">
          <path d="M0 -12 q7 6 3 16 h-6 q-4 -10 3 -16 z" fill="#dfe8f4" />
          <path d="M-4 4 l-4 8 l7 -3 z" fill="#ff9aa8" />
          <path d="M4 4 l4 8 l-7 -3 z" fill="#ff9aa8" />
        </g>
        <Heart x={238} y={78} s={1.1} />
        <Star x={182} y={80} r={3.4} />
        <Star x={212} y={30} r={3} />
      </g>
      <Star x={40} y={52} r={3} />
      <Star x={286} y={40} r={4} />
      <Star x={150} y={28} r={2.6} />
    </>
  );
}

/* ------------------------------------------------------------------ *
 * mz scenes
 * ------------------------------------------------------------------ */

function SceneMzChat() {
  return (
    <>
      <Ground y={152} color="#1a2340" />
      <g transform="translate(160 92)">
        <rect x="-46" y="-64" width="92" height="128" rx="14" fill="#0e1526" stroke="#4a5a86" strokeWidth="2" />
        <rect x="-34" y="-16" width="68" height="86" rx="6" fill="#152140" />
        <ChatBubble x={-30} y={-54} w={50} h={16} color="#f4f7ff" tail="left" lines={1} />
        <ChatBubble x={-24} y={-34} w={44} h={14} color="#8bd7ff" tail="right" lines={1} />
        <ChatBubble x={-30} y={-16} w={54} h={16} color="#f4f7ff" tail="left" lines={1} />
        <ChatBubble x={-20} y={4} w={40} h={14} color="#ffb3c8" tail="right" lines={1} />
        <ChatBubble x={-30} y={22} w={50} h={16} color="#f4f7ff" tail="left" lines={1} />
        <rect x="-30" y="50" width="60" height="12" rx="6" fill="#243356" />
        <circle cx="34" cy="-60" r="11" fill="#ff5d73" />
        <text x="34" y="-56" textAnchor="middle" fontSize="9" fontWeight="800" fill="#fff">
          99+
        </text>
      </g>
      <Star x={88} y={44} r={3.4} color="#9fe0ff" />
      <Star x={234} y={58} r={4} color="#ffd4e0" />
    </>
  );
}

function SceneMzCancel() {
  return (
    <>
      <Ground y={152} color="#1a2340" />
      <g transform="rotate(-4 138 88)">
        <rect x="74" y="34" width="128" height="106" rx="8" fill="#f4f7ff" />
        <rect x="74" y="34" width="128" height="20" rx="8" fill="#8b7cff" />
        <rect x="88" y="64" width="100" height="52" rx="4" fill="#e6ecf8" />
        <text x="138" y="98" textAnchor="middle" fontSize="26" fontWeight="900" fill="#ff5d73">
          ✕
        </text>
        <rect x="90" y="122" width="86" height="7" rx="3.5" fill="#c7d2e4" />
      </g>
      <g transform="translate(238 96) rotate(9)">
        <rect x="-22" y="-34" width="44" height="66" rx="8" fill="#0e1526" stroke="#4a5a86" strokeWidth="2" />
        <rect x="-15" y="-26" width="30" height="42" rx="4" fill="#152140" />
        <ChatBubble x={-13} y={-24} w={26} h={12} color="#8bd7ff" tail="left" lines={1} />
        <ChatBubble x={-9} y={-8} w={22} h={11} color="#f4f7ff" tail="right" lines={1} />
        <rect x="-13" y="26" width="26" height="4" rx="2" fill="#243356" />
      </g>
      <Cloud x={210} y={40} s={0.9} color="#3a4768" />
    </>
  );
}

function SceneMzCafe() {
  return (
    <>
      <Ground y={152} color="#241f34" />
      <rect x="0" y="0" width="320" height="152" fill="#2b2440" />
      <rect x="26" y="26" width="76" height="62" rx="4" fill="#3c3358" />
      <rect x="34" y="34" width="60" height="46" rx="2" fill="#ffd9a0" opacity="0.28" />
      <rect x="40" y="96" width="48" height="56" rx="4" fill="#332b4a" opacity="0.75" />
      <g>
        <rect x="146" y="96" width="132" height="10" rx="5" fill="#a9704c" />
        <rect x="156" y="106" width="9" height="46" fill="#6d452e" />
        <rect x="258" y="106" width="9" height="46" fill="#6d452e" />
        <rect x="160" y="66" width="38" height="30" rx="4" fill="#dfe8f4" transform="rotate(-3 179 81)" />
        <rect x="164" y="70" width="30" height="18" rx="2" fill="#8bd7ff" opacity="0.75" />
        <g transform="translate(226 78)">
          <path d="M-12 -8 h24 v10 a12 12 0 0 1 -24 0 z" fill="#f4f7ff" />
          <path d="M12 -4 q9 1 0 8" stroke="#f4f7ff" strokeWidth="3" fill="none" />
          <ellipse cx="0" cy="-8" rx="12" ry="4" fill="#c98b5e" />
        </g>
      </g>
      <g transform="translate(48 84)">
        <path d="M0 0 q-14 -8 -14 -30 q0 -18 14 -18 q14 0 14 18 q0 22 -14 30 z" fill="#3f7a5f" />
        <path d="M0 -2 q-8 -8 -8 -26 q0 -14 8 -14 q8 0 8 14 q0 18 -8 26 z" fill="#5aa87f" />
      </g>
      <rect x="292" y="112" width="18" height="14" rx="3" fill="#dfe8f4" opacity="0.5" />
      <Pup x={72} y={150} s={0.8} fur="#ffc98a" shirt="#8b7cff" mood="calm" />
    </>
  );
}

function SceneMzTeam() {
  return (
    <>
      <Ground y={154} color="#1a2340" />
      <rect x="0" y="0" width="320" height="154" fill="#211c34" />
      <g>
        <rect x="44" y="86" width="70" height="46" rx="4" fill="#0e1526" stroke="#4a5a86" strokeWidth="2" />
        <rect x="52" y="92" width="54" height="30" rx="2" fill="#8bd7ff" opacity="0.6" />
        <rect x="58" y="132" width="42" height="5" rx="2.5" fill="#4a5a86" />
        <rect x="204" y="86" width="70" height="46" rx="4" fill="#0e1526" stroke="#4a5a86" strokeWidth="2" />
        <rect x="212" y="92" width="54" height="30" rx="2" fill="#ffb3c8" opacity="0.5" />
        <rect x="218" y="132" width="42" height="5" rx="2.5" fill="#4a5a86" />
      </g>
      <rect x="128" y="58" width="66" height="84" rx="5" fill="#f4f7ff" transform="rotate(-3 161 100)" />
      <rect x="136" y="70" width="46" height="5" rx="2.5" fill="#b9c8dc" />
      <rect x="136" y="80" width="50" height="5" rx="2.5" fill="#dfe8f4" />
      <rect x="136" y="90" width="38" height="5" rx="2.5" fill="#dfe8f4" />
      <rect x="136" y="104" width="20" height="8" rx="4" fill="#8fd6a8" />
      <rect x="162" y="104" width="20" height="8" rx="4" fill="#ffd166" />
      <ChatBubble x={34} y={34} w={52} h={18} color="#ffffff" tail="left" lines={1} />
      <ChatBubble x={228} y={38} w={46} h={16} color="#ffb3c8" tail="right" lines={1} />
      <Star x={182} y={44} r={3.4} color="#ffe08a" />
    </>
  );
}

function SceneMzCrush() {
  return (
    <>
      <Ground y={154} color="#241a2e" />
      <rect x="0" y="0" width="320" height="154" fill="#2c1f36" />
      <g transform="translate(96 88) rotate(-7)">
        <rect x="-28" y="-46" width="56" height="92" rx="10" fill="#0e1526" stroke="#5a4a7a" strokeWidth="2" />
        <rect x="-20" y="-36" width="40" height="64" rx="4" fill="#1c1630" />
        <ChatBubble x={-16} y={-30} w={32} h={14} color="#ffb3c8" tail="left" lines={1} />
        <ChatBubble x={-10} y={-12} w={26} h={12} color="#f4f7ff" tail="right" lines={1} />
        <g transform="translate(0 22)">
          <circle cx="-8" cy="0" r="3" fill="#9aa6c4" />
          <circle cx="0" cy="0" r="3" fill="#9aa6c4" />
          <circle cx="8" cy="0" r="3" fill="#9aa6c4" />
        </g>
      </g>
      <g transform="translate(228 96) rotate(8)">
        <rect x="-28" y="-46" width="56" height="92" rx="10" fill="#0e1526" stroke="#5a4a7a" strokeWidth="2" />
        <rect x="-20" y="-36" width="40" height="64" rx="4" fill="#1c1630" />
        <ChatBubble x={-16} y={-26} w={34} h={14} color="#8bd7ff" tail="right" lines={1} />
        <ChatBubble x={-12} y={-6} w={28} h={12} color="#f4f7ff" tail="left" lines={1} />
        <Heart x={2} y={26} s={1.3} />
      </g>
      <Heart x={160} y={54} s={1.5} color="#ff7d9c" />
      <Star x={140} y={30} r={3} color="#ffd4e0" />
      <Star x={182} y={26} r={2.6} color="#ffd4e0" />
    </>
  );
}

function SceneMzAlba() {
  return (
    <>
      <Ground y={150} color="#1a2340" />
      <rect x="0" y="0" width="320" height="150" fill="#20283f" />
      <rect x="28" y="26" width="120" height="52" rx="4" fill="#2f3d5c" />
      <rect x="28" y="26" width="120" height="10" rx="4" fill="#43537a" />
      <g>
        <rect x="34" y="96" width="252" height="14" rx="4" fill="#a9704c" />
        <rect x="34" y="110" width="252" height="40" fill="#7a4f34" />
        <g transform="translate(94 96)">
          <rect x="-22" y="-14" width="44" height="14" rx="3" fill="#dfe8f4" />
          <rect x="-16" y="-22" width="32" height="9" rx="2" fill="#9aa6c4" />
          <circle cx="14" cy="-6" r="3" fill="#5aa87f" />
        </g>
        <g transform="translate(224 92)">
          <path d="M-8 -26 q-10 6 -10 18 v16 h36 v-16 q0 -12 -10 -18 z" fill="#8b7cff" />
          <path d="M-8 -26 l-2 -8 q0 -4 4 -4 h12 q4 0 4 4 l-2 8" fill="none" stroke="#8b7cff" strokeWidth="3" />
          <rect x="-8" y="0" width="16" height="9" rx="2" fill="#a89bff" />
        </g>
      </g>
      <g transform="translate(268 46)">
        <circle r="15" fill="#f4f7ff" opacity="0.9" />
        <path d="M0 -8 v8 h6" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
        <circle r="15" fill="none" stroke="#4a5a86" strokeWidth="2" />
      </g>
      <Pup x={52} y={152} s={0.75} fur="#c9c9d6" ear="round" shirt="#5fc7f0" mood="calm" />
    </>
  );
}

function SceneMzParty() {
  return (
    <>
      <Ground y={152} color="#1e1a30" />
      <rect x="0" y="0" width="320" height="152" fill="#2a2140" />
      <g>
        {[
          { x: 60, c: "#8b7cff" },
          { x: 130, c: "#5fc7f0" },
          { x: 200, c: "#ff9aa8" },
          { x: 268, c: "#8fd6a8" },
        ].map((item, index) => (
          <g key={item.x}>
            <Person x={item.x} y={150} s={0.85} shirt={item.c} hair={index % 2 ? "#3b2f4e" : "#2b3050"} mood="happy" />
            <g transform={`translate(${item.x + 16} 128)`}>
              <path d="M-5 0 h10 l-2 10 h-6 z" fill="#ffe08a" opacity="0.85" />
            </g>
          </g>
        ))}
      </g>
      <ChatBubble x={104} y={40} w={58} h={20} color="#ffffff" tail="left" lines={1} />
      <ChatBubble x={176} y={58} w={48} h={18} color="#ffd4e0" tail="right" lines={1} />
      <Star x={80} y={32} r={3} color="#ffe08a" />
      <Star x={248} y={34} r={3.4} color="#ffe08a" />
    </>
  );
}

function SceneMzLost() {
  return (
    <>
      <Ground y={152} color="#1a2340" />
      <rect x="0" y="0" width="320" height="152" fill="#231f33" />
      <g transform="translate(128 100)">
        <path d="M-34 0 h68 l-6 48 h-56 z" fill="#8b7cff" />
        <path d="M-34 0 h68 l-3 10 h-62 z" fill="#a89bff" />
        <path d="M-16 0 v-12 q0 -10 16 -10 q16 0 16 10 v12" stroke="#6a5fb0" strokeWidth="5" fill="none" />
      </g>
      <g transform="translate(228 116)">
        <rect x="-26" y="-24" width="52" height="44" rx="4" fill="#3a3350" stroke="#6d648c" strokeWidth="2" strokeDasharray="5 4" />
        <text x="0" y="6" textAnchor="middle" fontSize="20" fontWeight="900" fill="#b9b3d4">
          ?
        </text>
      </g>
      <Person x={62} y={152} s={0.85} shirt="#5fc7f0" mood="sad" />
      <Person x={276} y={152} s={0.85} shirt="#ff9aa8" hair="#4a3550" mood="sad" flip />
      <Cloud x={160} y={34} s={0.7} color="#3a4768" />
    </>
  );
}

function SceneMzTravel() {
  return (
    <>
      <Ground y={152} color="#1a2340" />
      <rect x="0" y="0" width="320" height="152" fill="#1d2a44" />
      <g transform="translate(112 104)">
        <rect x="-46" y="-26" width="92" height="66" rx="8" fill="#8b7cff" />
        <rect x="-46" y="-26" width="92" height="14" rx="7" fill="#a89bff" />
        <rect x="-34" y="-38" width="12" height="14" rx="5" fill="#6a5fb0" />
        <rect x="22" y="-38" width="12" height="14" rx="5" fill="#6a5fb0" />
        <circle cx="-30" cy="30" r="7" fill="#3a3350" />
        <circle cx="30" cy="30" r="7" fill="#3a3350" />
      </g>
      <g transform="translate(226 84) rotate(-6)">
        <rect x="-44" y="-32" width="88" height="64" rx="4" fill="#f4f7ff" opacity="0.92" />
        <path d="M-34 16 q24 -26 52 -6" stroke="#ff9aa8" strokeWidth="2.4" fill="none" strokeDasharray="4 4" />
        <circle cx="-22" cy="6" r="5" fill="#5fc7f0" />
        <path d="M30 -18 l0 16 l-6 -4 l-4 8 l-4 -2 l4 -8 l-8 -1 z" fill="#8b7cff" opacity="0.8" />
      </g>
      <path d="M56 52 q20 -18 40 0" stroke="#8bd7ff" strokeWidth="2.4" fill="none" strokeDasharray="6 5" />
      <Star x={150} y={36} r={3.4} color="#9fe0ff" />
      <Star x={252} y={28} r={3} color="#ffd4e0" />
    </>
  );
}

function SceneMzStory() {
  return (
    <>
      <Ground y={152} color="#241a2e" />
      <rect x="0" y="0" width="320" height="152" fill="#2f2038" />
      <g transform="translate(160 80) rotate(-5)">
        <rect x="-34" y="-52" width="68" height="108" rx="12" fill="#0e1526" stroke="#5a4a7a" strokeWidth="2" />
        <rect x="-26" y="-38" width="52" height="62" rx="4" fill="#1c1630" />
        <rect x="-8" y="-34" width="16" height="16" rx="8" fill="#f4f7ff" opacity="0.4" />
        <circle cx="0" cy="-26" r="9" fill="#ffd166" />
        <rect x="-10" y="-6" width="44" height="6" rx="3" fill="#8bd7ff" opacity="0.6" transform="rotate(-20 0 0)" />
        <circle cx="0" cy="52" r="6" fill="#f4f7ff" opacity="0.5" />
      </g>
      <Heart x={100} y={58} s={1.4} />
      <Star x={224} y={44} r={4} color="#ffe08a" />
      <Star x={248} y={68} r={3} color="#ffd4e0" />
      <ChatBubble x={62} y={104} w={44} h={16} color="#ffffff" tail="left" lines={1} />
    </>
  );
}

function SceneMzDelivery() {
  return (
    <>
      <Ground y={152} color="#1a2340" />
      <rect x="0" y="0" width="320" height="152" fill="#20283f" />
      <g transform="translate(104 118)">
        <rect x="-38" y="-30" width="76" height="58" rx="9" fill="#ffd166" />
        <path d="M-38 -10 h76" stroke="#e0a93a" strokeWidth="4" />
        <path d="M-20 -30 v-8 q0 -6 8 -6 h24 q8 0 8 6 v8" stroke="#e0a93a" strokeWidth="5" fill="none" />
        <circle cx="-16" cy="-4" r="4" fill="#e0a93a" />
      </g>
      <g transform="translate(224 108)">
        <path d="M-34 -6 h68 q-8 30 -34 30 q-26 0 -34 -30 z" fill="#f4f7ff" />
        <ellipse cx="0" cy="-8" rx="34" ry="8" fill="#ffb3a0" />
        <path d="M-16 -12 q16 -10 32 0" stroke="#ffe08a" strokeWidth="3" fill="none" />
        <rect x="10" y="-26" width="3" height="22" rx="1.5" fill="#8a5a3c" transform="rotate(14 11 -15)" />
        <rect x="18" y="-24" width="3" height="20" rx="1.5" fill="#8a5a3c" transform="rotate(18 19 -14)" />
      </g>
      <Star x={158} y={44} r={3.4} color="#ffe08a" />
      <ChatBubble x={44} y={48} w={48} h={16} color="#8bd7ff" tail="left" lines={1} />
    </>
  );
}

function SceneMzEarly() {
  return (
    <>
      <Ground y={150} color="#1a2340" />
      <rect x="0" y="0" width="320" height="150" fill="#1e2a42" />
      <Bench />
      <Pup x={160} y={122} s={0.9} fur="#ffc98a" shirt="#8b7cff" mood="calm" />
      <g transform="translate(160 104)">
        <rect x="8" y="-10" width="9" height="15" rx="2" fill="#0e1526" stroke="#5b6a92" strokeWidth="1" />
      </g>
      <g transform="translate(64 52)">
        <circle r="20" fill="#f4f7ff" opacity="0.92" />
        <path d="M0 -10 v10 h7" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
        <circle r="20" fill="none" stroke="#4a5a86" strokeWidth="2.4" />
      </g>
      <g transform="translate(256 52)">
        <rect x="-26" y="-18" width="52" height="40" rx="5" fill="#2f3d5c" stroke="#4a5a86" strokeWidth="1.6" />
        <text x="0" y="6" textAnchor="middle" fontSize="13" fontWeight="800" fill="#9fe0ff">
          -10
        </text>
      </g>
      <Cloud x={230} y={30} s={0.7} color="#3a4768" />
    </>
  );
}

/* ------------------------------------------------------------------ *
 * 테마와 매핑
 * ------------------------------------------------------------------ */

const SCENES: Record<ModeSceneId, () => ReactElement> = {
  "kids-recess": SceneKidsRecess,
  "kids-lunch": SceneKidsLunch,
  "kids-group": SceneKidsGroup,
  "kids-friend-sad": SceneKidsFriendSad,
  "kids-newfriend": SceneKidsNewFriend,
  "kids-block": SceneKidsBlock,
  "kids-jumprope": SceneKidsJumpRope,
  "kids-homework": SceneKidsHomework,
  "kids-stage": SceneKidsStage,
  "kids-dream": SceneKidsDream,
  "mz-chat": SceneMzChat,
  "mz-cancel": SceneMzCancel,
  "mz-cafe": SceneMzCafe,
  "mz-team": SceneMzTeam,
  "mz-crush": SceneMzCrush,
  "mz-alba": SceneMzAlba,
  "mz-party": SceneMzParty,
  "mz-lost": SceneMzLost,
  "mz-travel": SceneMzTravel,
  "mz-story": SceneMzStory,
  "mz-delivery": SceneMzDelivery,
  "mz-early": SceneMzEarly,
};

/** 실제로 그림이 있는 장면 키 목록 (문제 은행이 빈 그림을 가리키지 않는지 검사할 때 씁니다) */
export const MODE_SCENE_IDS = Object.keys(SCENES) as ModeSceneId[];

const THEMES: Record<ModeSceneId, { top: string; bottom: string; glow: string; ground?: string }> = {
  "kids-recess": { top: "#8fd6ff", bottom: "#c8f0d6", glow: "#fff3b0" },
  "kids-lunch": { top: "#5d6a94", bottom: "#3d4868", glow: "#ffd9a0" },
  "kids-group": { top: "#6b7aa8", bottom: "#3d4868", glow: "#b6a6ff" },
  "kids-friend-sad": { top: "#6b7a9c", bottom: "#3a4562", glow: "#9fc4ff" },
  "kids-newfriend": { top: "#8fd6ff", bottom: "#c8f0d6", glow: "#fff3b0" },
  "kids-block": { top: "#6b7aa8", bottom: "#3d4868", glow: "#ffd9a0" },
  "kids-jumprope": { top: "#8fd6ff", bottom: "#c8f0d6", glow: "#fff3b0" },
  "kids-homework": { top: "#5d6a94", bottom: "#3d4868", glow: "#a9c7ff" },
  "kids-stage": { top: "#3b2a4e", bottom: "#241a33", glow: "#ffe08a" },
  "kids-dream": { top: "#4b3f72", bottom: "#241a3a", glow: "#b6a6ff" },
  "mz-chat": { top: "#1c2544", bottom: "#101527", glow: "#5f7ad0" },
  "mz-cancel": { top: "#241f34", bottom: "#14111f", glow: "#8b7cff" },
  "mz-cafe": { top: "#33283f", bottom: "#1a1526", glow: "#ffb86b" },
  "mz-team": { top: "#241f34", bottom: "#14111f", glow: "#5fc7f0" },
  "mz-crush": { top: "#3a2340", bottom: "#1c1122", glow: "#ff8fa8" },
  "mz-alba": { top: "#20283f", bottom: "#12182a", glow: "#ffd166" },
  "mz-party": { top: "#2a2140", bottom: "#161126", glow: "#8b7cff" },
  "mz-lost": { top: "#231f33", bottom: "#13111f", glow: "#6d648c" },
  "mz-travel": { top: "#1d2a44", bottom: "#101a2c", glow: "#8bd7ff" },
  "mz-story": { top: "#2f2038", bottom: "#1a1220", glow: "#ff9aa8" },
  "mz-delivery": { top: "#20283f", bottom: "#12182a", glow: "#ffd166" },
  "mz-early": { top: "#1e2a42", bottom: "#101a2c", glow: "#9fe0ff" },
};

interface ModeArtProps {
  scene: ModeSceneId;
  className?: string;
}

export function ModeArt({ scene, className = "" }: ModeArtProps) {
  const rawId = useId();
  const uid = `modeart${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const theme = THEMES[scene] ?? THEMES["kids-recess"];
  const Scene = SCENES[scene] ?? SceneKidsRecess;

  return (
    <svg
      className={`scene-art mode-art ${className}`.trim()}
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
        <radialGradient id={`${uid}-glow`} cx="50%" cy="26%" r="62%">
          <stop offset="0%" stopColor={theme.glow} stopOpacity="0.5" />
          <stop offset="100%" stopColor={theme.glow} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="320" height="180" fill={`url(#${uid}-sky)`} />
      <rect width="320" height="180" fill={`url(#${uid}-glow)`} />
      <Scene />
    </svg>
  );
}
