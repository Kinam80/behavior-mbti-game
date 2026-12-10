/**
 * 🧑‍🎨 태린이 지도 — 아바타 그림(파츠 조합형 SVG).
 *
 * 파츠를 고르면 그 자리에 맞는 조각만 갈아 끼웁니다. 그림은 120×170 한 장 안에서
 * 뒤(날개·머리카락 뒤) → 몸 → 얼굴 → 앞머리 → 소품 순서로 겹쳐 그립니다.
 * 외부 이미지 파일이 없어 지도 위 작은 캐릭터로도 그대로 쓸 수 있고, 인터넷이 느려도 깨지지 않습니다.
 */

import type { AvatarParts } from "../lib/taerinAvatar";

interface Tone {
  base: string;
  shade: string;
  line: string;
}

const SKIN: Record<string, Tone> = {
  light: { base: "#ffe6d8", shade: "#f6cbb8", line: "#e9b7a1" },
  peach: { base: "#ffd6bf", shade: "#f2bda4", line: "#e0a58a" },
  tan: { base: "#d9a06f", shade: "#c48a5c", line: "#a9744a" },
  deep: { base: "#8f5a3c", shade: "#7a4a30", line: "#633a24" },
};

const HAIR: Record<string, Tone> = {
  black: { base: "#3a3348", shade: "#2b2636", line: "#221d2c" },
  brown: { base: "#7a5638", shade: "#64452d", line: "#523825" },
  caramel: { base: "#b5814f", shade: "#9a6a3d", line: "#82562f" },
  pink: { base: "#e98fb6", shade: "#d2759c", line: "#bd648b" },
  mint: { base: "#7ec9bb", shade: "#65b3a5", line: "#559d90" },
  silver: { base: "#d5d8e2", shade: "#bcc0cd", line: "#a6aab8" },
};

const HAIR_HIGHLIGHT: Record<string, string> = {
  black: "#57506a",
  brown: "#a37a56",
  caramel: "#d6a674",
  pink: "#f7b3cd",
  mint: "#a7ded3",
  silver: "#f2f4f9",
};

const CLOTH: Record<string, Tone> = {
  navy: { base: "#33436f", shade: "#263354", line: "#1d2742" },
  cream: { base: "#f7f1e3", shade: "#e5dcc9", line: "#d3c8b1" },
  mint: { base: "#8fd6c4", shade: "#6fbda9", line: "#549e8c" },
  pink: { base: "#ffb3c8", shade: "#f191ab", line: "#d97a95" },
  lavender: { base: "#b7a6f5", shade: "#9a86e0", line: "#806ab8" },
  sky: { base: "#8fc7ee", shade: "#6fa9d4", line: "#5690bb" },
  red: { base: "#e05a5e", shade: "#c44448", line: "#a63539" },
  black: { base: "#3a3644", shade: "#2a2733", line: "#1d1b24" },
};

const SHOE = "#3c3a4a";
const INK = "#3a3350";
const RIBBON = "#ff6f91";
const GOLD = "#ffce4f";
const GOLD_DARK = "#d9a319";

function tone(map: Record<string, Tone>, id: string, fallback: string): Tone {
  return map[id] ?? map[fallback] ?? { base: "#ccc", shade: "#aaa", line: "#999" };
}

/* ---------------- 뒤에서 받쳐 주는 것 ---------------- */

function Wings() {
  return (
    <g opacity="0.95">
      <path
        d="M44 96 C26 82 12 84 8 96 C4 108 16 116 30 112 C20 120 22 130 34 130 C44 130 48 118 46 106 Z"
        fill="#f4f8ff"
        stroke="#c9dcf5"
        strokeWidth="1.4"
      />
      <path
        d="M76 96 C94 82 108 84 112 96 C116 108 104 116 90 112 C100 120 98 130 86 130 C76 130 72 118 74 106 Z"
        fill="#f4f8ff"
        stroke="#c9dcf5"
        strokeWidth="1.4"
      />
      <path d="M40 102 C28 96 20 98 16 104" stroke="#ffe3ef" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <path d="M80 102 C92 96 100 98 104 104" stroke="#ffe3ef" strokeWidth="2.2" fill="none" strokeLinecap="round" />
    </g>
  );
}

function HairBack({ style, hair }: { style: string; hair: Tone }) {
  const highlight = "rgba(255,255,255,0.16)";
  if (style === "short" || style === "swept") {
    // 남자 숏컷 — 민머리처럼 보이지 않게 뒷머리·옆머리에 볼륨을 준다.
    return (
      <g>
        <path
          d="M60 19 C42 19 31 31 31 50 C31 59 33 66 36 71 C38 62 40 55 43 50 C46 44 52 41 60 41 C68 41 74 44 77 50 C80 55 82 62 84 71 C87 66 89 59 89 50 C89 31 78 19 60 19 Z"
          fill={hair.base}
        />
        <ellipse cx="34.5" cy="49" rx="4.6" ry="9" fill={hair.shade} />
        <ellipse cx="85.5" cy="49" rx="4.6" ry="9" fill={hair.shade} />
        <path
          d="M39 40 C41 50 41 58 39 66"
          stroke={highlight}
          strokeWidth="2.4"
          fill="none"
          strokeLinecap="round"
        />
        {style === "swept" ? (
          <path
            d="M44 62 C48 70 54 74 60 74 C66 74 72 70 76 62 C72 66 66 68 60 68 C54 68 48 66 44 62 Z"
            fill={hair.shade}
          />
        ) : null}
      </g>
    );
  }
  if (style === "bob") {
    return (
      <g>
        <path
          d="M60 21 C42 21 32 33 32 51 L31 76 C31 90 44 96 60 96 C76 96 89 90 89 76 L88 51 C88 33 78 21 60 21 Z"
          fill={hair.base}
        />
        <path d="M39 46 C40 72 42 84 48 90" stroke={highlight} strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>
    );
  }
  if (style === "twin") {
    return (
      <g>
        <path
          d="M60 21 C42 21 32 33 32 51 L31 88 C31 104 44 110 60 110 C76 110 89 104 89 88 L88 51 C88 33 78 21 60 21 Z"
          fill={hair.base}
        />
        <ellipse cx="24" cy="86" rx="9.4" ry="22" fill={hair.base} transform="rotate(-9 24 86)" />
        <ellipse cx="96" cy="86" rx="9.4" ry="22" fill={hair.base} transform="rotate(9 96 86)" />
        <ellipse cx="24" cy="65" rx="4.2" ry="3.6" fill={RIBBON} />
        <ellipse cx="96" cy="65" rx="4.2" ry="3.6" fill={RIBBON} />
        <path d="M19 74 C18 88 19 100 22 106" stroke="rgba(255,255,255,0.14)" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <path d="M101 74 C102 88 101 100 98 106" stroke="rgba(255,255,255,0.14)" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <path d="M37 48 C38 76 40 92 46 102" stroke={highlight} strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>
    );
  }
  if (style === "pony") {
    return (
      <g>
        <path
          d="M60 21 C42 21 32 33 32 51 L32 66 C40 62 44 48 60 46 C76 48 80 62 88 66 L88 51 C88 33 78 21 60 21 Z"
          fill={hair.base}
        />
        <path
          d="M85 36 C100 40 106 58 101 78 C98 92 92 98 88 92 C95 76 94 54 80 44 Z"
          fill={hair.base}
        />
        <circle cx="90" cy="40" r="4" fill={RIBBON} />
      </g>
    );
  }
  if (style === "wave") {
    return (
      <g>
        <path
          d="M60 21 C42 21 31 34 31 52 C31 60 30 64 32 70 C28 84 34 92 30 102 C34 110 44 108 46 100 C48 112 58 116 62 108 C68 118 80 112 78 102 C84 110 92 104 90 94 C96 84 90 76 92 68 C94 60 92 56 90 52 C88 34 78 21 60 21 Z"
          fill={hair.base}
        />
        <path d="M38 50 C36 72 38 88 34 100" stroke={highlight} strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M82 50 C84 72 82 88 86 100" stroke={highlight} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      </g>
    );
  }
  // long (기본)
  return (
    <g>
      <path
        d="M60 21 C42 21 32 33 32 51 L30 96 C30 112 42 120 60 120 C78 120 90 112 90 96 L88 51 C88 33 78 21 60 21 Z"
        fill={hair.base}
      />
      <path d="M38 48 C36 74 38 98 42 112" stroke={highlight} strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M82 48 C84 74 82 98 78 112" stroke={highlight} strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </g>
  );
}

/* ---------------- 얼굴 ---------------- */

function Eyes({ style, boy = false }: { style: string; boy?: boolean }) {
  const left = 50;
  const right = 70;
  if (style === "happy") {
    return (
      <g stroke={INK} strokeWidth={boy ? 2.7 : 2.4} fill="none" strokeLinecap="round">
        <path d={`M${left - 5} 55 Q${left} 49 ${left + 5} 55`} />
        <path d={`M${right - 5} 55 Q${right} 49 ${right + 5} 55`} />
      </g>
    );
  }
  if (style === "wink") {
    return (
      <g>
        <EllipseEye x={left} y={54} boy={boy} />
        <path
          d={`M${right - 5} 55 Q${right} 49 ${right + 5} 55`}
          stroke={INK}
          strokeWidth={boy ? 2.7 : 2.4}
          fill="none"
          strokeLinecap="round"
        />
      </g>
    );
  }
  if (style === "calm") {
    return (
      <g>
        <ellipse cx={left} cy={55} rx="4.6" ry={boy ? 3.1 : 3.6} fill={INK} />
        <ellipse cx={right} cy={55} rx="4.6" ry={boy ? 3.1 : 3.6} fill={INK} />
        <path
          d={`M${left - 5.4} ${boy ? 51.4 : 52.4} Q${left} 50.4 ${left + 5.4} ${boy ? 51.4 : 52.4}`}
          stroke={INK}
          strokeWidth={boy ? 2.1 : 1.6}
          fill="none"
        />
        <path
          d={`M${right - 5.4} ${boy ? 51.4 : 52.4} Q${right} 50.4 ${right + 5.4} ${boy ? 51.4 : 52.4}`}
          stroke={INK}
          strokeWidth={boy ? 2.1 : 1.6}
          fill="none"
        />
      </g>
    );
  }
  if (style === "round") {
    return (
      <g>
        <circle cx={left} cy={54} r={boy ? 4 : 4.2} fill={INK} />
        <circle cx={right} cy={54} r={boy ? 4 : 4.2} fill={INK} />
        <circle cx={left - 1.4} cy={52.4} r="1.5" fill="#ffffff" />
        <circle cx={right - 1.4} cy={52.4} r="1.5" fill="#ffffff" />
        <path d={`M${left - 5} 48.6 Q${left} 47 ${left + 5} 48.6`} stroke={INK} strokeWidth={boy ? 2 : 1.5} fill="none" strokeLinecap="round" />
        <path d={`M${right - 5} 48.6 Q${right} 47 ${right + 5} 48.6`} stroke={INK} strokeWidth={boy ? 2 : 1.5} fill="none" strokeLinecap="round" />
      </g>
    );
  }
  // sparkle (기본)
  return (
    <g>
      <EllipseEye x={left} y={54} boy={boy} />
      <EllipseEye x={right} y={54} boy={boy} />
    </g>
  );
}

function EllipseEye({ x, y, boy = false }: { x: number; y: number; boy?: boolean }) {
  return (
    <g>
      <ellipse cx={x} cy={y} rx={boy ? 4.2 : 4.6} ry={boy ? 4.8 : 5.4} fill={INK} />
      <circle cx={x - 1.5} cy={y - 1.8} r={boy ? 1.4 : 1.7} fill="#ffffff" />
      {boy ? null : <circle cx={x + 1.6} cy={y + 1.9} r="0.9" fill="#ffffff" opacity="0.85" />}
      {/* 속눈썹은 여자만 — 남자는 깔끔하고 씩씩한 눈매 */}
      {boy ? null : (
        <path
          d={`M${x - 5.4} ${y - 3.4} Q${x} ${y - 7.4} ${x + 5.4} ${y - 3.4}`}
          stroke={INK}
          strokeWidth="1.5"
          fill="none"
          strokeLinecap="round"
        />
      )}
    </g>
  );
}

function Mouth({ style }: { style: string }) {
  if (style === "open") {
    return (
      <g>
        <path d="M55.4 63 Q60 72 64.6 63 Q60 60.6 55.4 63 Z" fill="#d9646f" />
        <path d="M57.6 68.2 Q60 70.4 62.4 68.2 Q60 66.6 57.6 68.2 Z" fill="#ff9aa6" />
      </g>
    );
  }
  if (style === "small") {
    return <ellipse cx="60" cy="65" rx="1.8" ry="1.4" fill="#cf6a74" />;
  }
  if (style === "pout") {
    return (
      <g>
        <path d="M57 64.6 Q60 62.4 63 64.6 Q60 66.8 57 64.6 Z" fill="#d9646f" />
      </g>
    );
  }
  return (
    <path
      d="M55.6 63.4 Q60 68 64.4 63.4"
      stroke="#c4616a"
      strokeWidth="1.8"
      fill="none"
      strokeLinecap="round"
    />
  );
}

/* ---------------- 옷 ---------------- */

function boyPantsTone(outfit: string, cloth: Tone): Tone {
  // 남자 바지 — 후드는 정바지, 코트는 면바지, 교복·원피스(남자)는 교복 바지
  if (outfit === "gym") return { base: "#3f4663", shade: "#333a54", line: "#2a3047" };
  if (outfit === "hoodie") return { base: "#4b5b7a", shade: "#3d4a66", line: "#333d54" };
  if (outfit === "coat") return { base: "#3c3947", shade: "#2e2b38", line: "#25232e" };
  return { base: cloth.shade, shade: cloth.line, line: cloth.line };
}

function Legs({ skin, outfit, cloth, boy }: { skin: Tone; outfit: string; cloth: Tone; boy: boolean }) {
  if (outfit === "hanbok" && !boy) return null;
  // 남자는 어떤 옷을 입어도 다리가 드러나지 않게 **항상 긴 바지**를 그립니다.
  const boyPants = boy && outfit !== "hanbok" ? boyPantsTone(outfit, cloth) : null;
  const covered = Boolean(boyPants) || outfit === "gym" || outfit === "coat" || (boy && outfit === "hanbok");
  const pants = boyPants
    ? boyPants.base
    : outfit === "gym"
      ? tone(CLOTH, "black", "black").base
      : cloth.base;
  const seam = boyPants ? boyPants.shade : "#ffffff";
  return (
    <g>
      <rect x="51" y="117" width="8" height="27" rx="4" fill={covered ? pants : skin.base} />
      <rect x="61" y="117" width="8" height="27" rx="4" fill={covered ? pants : skin.base} />
      {covered ? (
        <g stroke={seam} strokeWidth="1" opacity={boyPants ? 0.8 : 0.6}>
          <path d="M55 120 V141" />
          <path d="M65 120 V141" />
          <path d="M51.5 141.4 H58.5" />
          <path d="M61.5 141.4 H68.5" />
        </g>
      ) : null}
      <rect x="49" y="143" width="11" height="8" rx="4" fill={SHOE} />
      <rect x="60" y="143" width="11" height="8" rx="4" fill={SHOE} />
    </g>
  );
}

function Arms({ skin, outfit, cloth }: { skin: Tone; outfit: string; cloth: Tone }) {
  const sleeve = outfit === "sailor" || outfit === "dress" ? skin.base : null;
  if (sleeve) {
    return (
      <g>
        <rect x="36" y="89" width="8" height="11" rx="4" fill={sleeve} />
        <rect x="76" y="89" width="8" height="11" rx="4" fill={sleeve} />
        <rect x="35" y="99" width="7.4" height="20" rx="3.7" fill={skin.base} />
        <rect x="77.6" y="99" width="7.4" height="20" rx="3.7" fill={skin.base} />
      </g>
    );
  }
  return (
    <g>
      <rect x="36" y="89" width="8.2" height="30" rx="4.1" fill={cloth.base} />
      <rect x="75.8" y="89" width="8.2" height="30" rx="4.1" fill={cloth.base} />
      <circle cx="40.1" cy="119" r="4.1" fill={skin.base} />
      <circle cx="79.9" cy="119" r="4.1" fill={skin.base} />
    </g>
  );
}

function Outfit({ outfit, cloth, boy }: { outfit: string; cloth: Tone; boy: boolean }) {
  if (outfit === "hanbok") {
    if (boy) {
      // 남자 한복 — 저고리 + 넓은 바지(baji)
      return (
        <g>
          <path d="M46 104 L74 104 Q82 124 86 150 Q60 156 34 150 Q38 124 46 104 Z" fill={cloth.base} />
          <path d="M60 112 V152" stroke={cloth.shade} strokeWidth="1.4" />
          <path d="M43 88 Q60 83 77 88 L79 106 Q60 111 41 106 Z" fill="#fff1f5" />
          <path d="M43 88 L60 100 L77 88 L71 85 L60 94 L49 85 Z" fill={cloth.base} />
          <path d="M56 96 L64 96 L63 104 L57 104 Z" fill="#ffffff" opacity="0.85" />
          <path d="M58 100 C53 96 51 104 56 106 C57 102 60 102 60 106 C65 104 63 96 58 100 Z" fill={RIBBON} />
          <path d="M46 104 H74" stroke={cloth.shade} strokeWidth="1.6" />
        </g>
      );
    }
    return (
      <g>
        <path d="M44 100 L76 100 Q88 122 92 146 Q60 156 28 146 Q32 122 44 100 Z" fill={cloth.base} />
        <path d="M44 100 L76 100 Q88 122 92 146 Q60 156 28 146 Q32 122 44 100 Z" fill="none" stroke={cloth.line} strokeWidth="1.4" />
        <path d="M52 104 Q48 128 44 148 M60 104 Q60 130 60 150 M68 104 Q72 128 76 148" stroke={cloth.shade} strokeWidth="1.2" fill="none" opacity="0.7" />
        <path d="M43 88 Q60 83 77 88 L79 102 Q60 106 41 102 Z" fill={cloth.shade} />
        <path d="M46 87 Q60 96 74 87" stroke="#ffffff" strokeWidth="4" fill="none" strokeLinecap="round" />
        <path d="M57 96 L63 96 L63 104 L57 104 Z" fill="#ffffff" opacity="0.85" />
        <path d="M59 100 C54 96 52 104 57 106 C58 102 61 102 61 106 C66 104 64 96 59 100 Z" fill={RIBBON} />
      </g>
    );
  }
  if (outfit === "hoodie") {
    return (
      <g>
        <ellipse cx="60" cy="87" rx="19" ry="9" fill={cloth.shade} />
        <path d="M43 88 Q60 83 77 88 L80 121 Q60 128 40 121 Z" fill={cloth.base} />
        <path d="M50 106 H70 L74 119 H46 Z" fill={cloth.shade} opacity="0.8" />
        <path d="M56 92 L54 102 M64 92 L66 102" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="54" cy="102.6" r="1.3" fill="#ffffff" />
        <circle cx="66" cy="102.6" r="1.3" fill="#ffffff" />
      </g>
    );
  }
  if (outfit === "dress") {
    return (
      <g>
        <path d="M43 88 Q60 83 77 88 L78 104 Q60 109 42 104 Z" fill={cloth.base} />
        <path d="M42 102 L78 102 Q86 126 89 134 Q60 143 31 134 Q34 126 42 102 Z" fill={cloth.shade} />
        <path d="M40 114 Q60 120 80 114" stroke={cloth.base} strokeWidth="2" fill="none" opacity="0.7" />
        <circle cx="52" cy="122" r="1.6" fill="#ffffff" opacity="0.8" />
        <circle cx="68" cy="125" r="1.6" fill="#ffffff" opacity="0.8" />
        <circle cx="60" cy="132" r="1.4" fill="#ffffff" opacity="0.8" />
      </g>
    );
  }
  if (outfit === "gym") {
    return (
      <g>
        <path d="M43 88 Q60 83 77 88 L79 120 Q60 126 41 120 Z" fill={cloth.base} />
        <path d="M60 88 V120" stroke={cloth.shade} strokeWidth="1.4" />
        <path d="M43 96 H77" stroke="#ffffff" strokeWidth="2.4" opacity="0.85" />
        <rect x="55" y="86" width="10" height="5" rx="2" fill="#ffffff" opacity="0.8" />
      </g>
    );
  }
  if (outfit === "coat") {
    return (
      <g>
        <path d="M43 88 Q60 83 77 88 L84 140 Q60 147 36 140 Z" fill={cloth.base} />
        <path d="M48 88 L60 104 L72 88 L66 86 L60 96 L54 86 Z" fill={cloth.shade} />
        <path d="M60 104 V140" stroke={cloth.line} strokeWidth="1.3" />
        <circle cx="64" cy="114" r="1.5" fill={cloth.line} />
        <circle cx="64" cy="124" r="1.5" fill={cloth.line} />
        <path d="M40 118 H52" stroke={cloth.shade} strokeWidth="2" />
        <path d="M68 118 H80" stroke={cloth.shade} strokeWidth="2" />
      </g>
    );
  }
  // sailor (교복 기본)
  return (
    <g>
      <path d="M43 88 Q60 82 77 88 L79 107 Q60 113 41 107 Z" fill="#fffdf7" />
      <path d="M43 88 L60 101 L77 88 L71 85 L60 95 L49 85 Z" fill={cloth.base} />
      <path d="M42 95 L52 90 L52 97 Z" fill={cloth.base} opacity="0.9" />
      <path d="M78 95 L68 90 L68 97 Z" fill={cloth.base} opacity="0.9" />
      <path d="M58 99 L62 99 L63 104 L57 104 Z" fill={RIBBON} />
      <path d="M56.6 103.6 C52 100 50 108 56 110 C57 106 59.6 106 59.6 110 C65 108 62.6 100 58 103.6 Z" fill={RIBBON} />
      {boy ? (
        <g>
          <path d="M43 105 L77 105 L79 121 L41 121 Z" fill={cloth.base} />
          <path d="M60 105 V121" stroke={cloth.shade} strokeWidth="1.4" />
          <path d="M43 112 H77" stroke={cloth.shade} strokeWidth="1" opacity="0.7" />
        </g>
      ) : (
        <g>
          <path d="M41 105 L79 105 L84 128 Q60 135 36 128 Z" fill={cloth.base} />
          <path d="M47 107 L45 130 M54 107 L53 132 M60 107 V133 M66 107 L67 132 M73 107 L75 130" stroke={cloth.shade} strokeWidth="1.3" />
        </g>
      )}
    </g>
  );
}

/* ---------------- 앞머리·소품 ---------------- */

function HairFront({ style, hair }: { style: string; hair: Tone }) {
  const highlight = HAIR_HIGHLIGHT[hair.base] ?? "rgba(255,255,255,0.3)";
  if (style === "short") {
    // 귀여운 소년 숏컷 — 한쪽으로 넘긴 앞머리(뱅) + 옆머리 볼륨
    return (
      <g>
        <path
          d="M34 50 C34 28 45 18 60 18 C75 18 86 28 86 50 C82 40 76 34 68 32 C60 30 50 32 43 37 C39 40 36 44 34 50 Z"
          fill={hair.base}
        />
        <path
          d="M60 20 C51 20 44 25 41 33 C48 29 55 28 61 29 C58 33 54 36 50 39 C58 39 66 35 72 30 C76 27 80 26 84 25 C78 21 70 20 60 20 Z"
          fill={hair.shade}
        />
        {/* 잔머리결 — 민머리가 아닌 숏컷처럼 보이게 */}
        <path d="M47 33 L50 38 L53 32 Z" fill={hair.base} />
        <path d="M56 30 L59 36 L62 30 Z" fill={hair.base} />
        <path d="M66 29 L69 34 L72 30 Z" fill={hair.base} />
        <path d="M36 44 C35 50 36 56 39 60 C38 52 39 46 42 41 Z" fill={hair.shade} />
        <path d="M84 44 C85 50 84 56 81 60 C82 52 81 46 78 41 Z" fill={hair.shade} />
        <path d="M46 26 C52 22 60 21 66 23" stroke={highlight} strokeWidth="2.6" fill="none" strokeLinecap="round" />
      </g>
    );
  }
  if (style === "swept") {
    // 가르마 펌 — 가운데서 갈라 옆으로 넘긴 머리
    return (
      <g>
        <path
          d="M33 50 C33 27 45 17 60 17 C75 17 87 27 87 50 C84 38 77 31 66 29 C58 28 50 30 44 34 C40 37 36 43 33 50 Z"
          fill={hair.base}
        />
        <path
          d="M62 19 C54 20 47 25 44 33 C52 29 61 28 70 30 C76 31 81 34 85 39 C85 33 81 27 74 23 C70 21 66 19 62 19 Z"
          fill={hair.shade}
        />
        <path d="M42 40 C40 47 40 55 43 62 C41 54 43 46 48 40 Z" fill={hair.base} />
        <path d="M80 38 C83 46 83 55 80 63 C82 55 80 46 76 39 Z" fill={hair.base} />
        <path d="M50 25 C56 21 64 20 71 23" stroke={highlight} strokeWidth="2.8" fill="none" strokeLinecap="round" />
      </g>
    );
  }
  return (
    <g>
      <path
        d="M34 50 C34 27 46 18 60 18 C74 18 86 27 86 50 C81 37 73 31 60 31 C47 31 39 37 34 50 Z"
        fill={hair.base}
      />
      <path d="M44 31 C50 25 57 23 64 25" stroke={highlight} strokeWidth="2.8" fill="none" strokeLinecap="round" />
      <path d="M34 48 C35 56 34 60 33 64" stroke={hair.base} strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M86 48 C85 56 86 60 87 64" stroke={hair.base} strokeWidth="4" fill="none" strokeLinecap="round" />
    </g>
  );
}

function StarShape({ x, y, size, fill = GOLD }: { x: number; y: number; size: number; fill?: string }) {
  const points: string[] = [];
  for (let index = 0; index < 10; index += 1) {
    const radius = index % 2 === 0 ? size : size * 0.44;
    const angle = (Math.PI / 5) * index - Math.PI / 2;
    points.push(`${(x + radius * Math.cos(angle)).toFixed(2)},${(y + radius * Math.sin(angle)).toFixed(2)}`);
  }
  return <polygon points={points.join(" ")} fill={fill} stroke={GOLD_DARK} strokeWidth="0.8" />;
}

function Accessory({ id }: { id: string }) {
  if (id === "ribbon") {
    return (
      <g transform="translate(76 30)">
        <path d="M0 0 C-8 -8 -14 -2 -8 4 C-13 10 -4 13 0 5 Z" fill={RIBBON} />
        <path d="M0 0 C8 -8 14 -2 8 4 C13 10 4 13 0 5 Z" fill={RIBBON} />
        <circle cx="0" cy="3" r="2.6" fill="#ff9db4" />
      </g>
    );
  }
  if (id === "glasses") {
    return (
      <g stroke="#4a4460" strokeWidth="1.7" fill="#ffffff" fillOpacity="0.22">
        <rect x="43.4" y="47.6" width="13" height="12" rx="4" />
        <rect x="63.6" y="47.6" width="13" height="12" rx="4" />
        <path d="M56.4 53 H63.6" fill="none" />
        <path d="M43.4 51 L36 49.4 M76.6 51 L84 49.4" fill="none" strokeLinecap="round" />
      </g>
    );
  }
  if (id === "headphones") {
    return (
      <g>
        <path d="M32 50 A28 28 0 0 1 88 50" stroke="#4a4460" strokeWidth="5" fill="none" strokeLinecap="round" />
        <rect x="27" y="48" width="10" height="17" rx="5" fill="#5b5470" />
        <rect x="83" y="48" width="10" height="17" rx="5" fill="#5b5470" />
        <rect x="29.4" y="51" width="5" height="11" rx="2.5" fill="#8f86a8" />
        <rect x="85.4" y="51" width="5" height="11" rx="2.5" fill="#8f86a8" />
      </g>
    );
  }
  if (id === "star-band") {
    return (
      <g>
        <path d="M35 38 Q60 22 85 38" stroke={GOLD} strokeWidth="4" fill="none" strokeLinecap="round" />
        <StarShape x={86} y={34} size={7} />
        <StarShape x={35} y={38} size={3.6} fill="#ffe9a8" />
      </g>
    );
  }
  if (id === "crown") {
    return (
      <g>
        <path
          d="M38 28 L45 12 L54 22 L60 7 L66 22 L75 12 L82 28 Z"
          fill={GOLD}
          stroke={GOLD_DARK}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <rect x="38" y="27" width="44" height="4.6" rx="2.3" fill="#ffe08a" stroke={GOLD_DARK} strokeWidth="1" />
        <circle cx="60" cy="21" r="2.4" fill="#ff7fa8" />
        <circle cx="48" cy="18" r="1.7" fill="#8fd6f2" />
        <circle cx="72" cy="18" r="1.7" fill="#8fd6f2" />
      </g>
    );
  }
  return null;
}

/* ---------------- 완성된 그림 ---------------- */

export interface TaerinAvatarArtProps {
  parts: AvatarParts;
  className?: string;
  /** 지도 위 작은 캐릭터처럼 소품 설명이 필요 없을 때 */
  decorative?: boolean;
  label?: string;
}

export function TaerinAvatarArt({ parts, className, decorative = false, label }: TaerinAvatarArtProps) {
  const skin = tone(SKIN, parts.skin, "peach");
  const hair = tone(HAIR, parts.hairColor, "brown");
  const cloth = tone(CLOTH, parts.outfitColor, "navy");
  const boy = parts.gender === "boy";

  return (
    <svg
      viewBox="0 0 120 170"
      className={className}
      role={decorative ? "presentation" : "img"}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : (label ?? "내 아바타")}
      focusable="false"
    >
      <ellipse cx="60" cy="156" rx="25" ry="5" fill="rgba(90, 80, 130, 0.16)" />

      {parts.accessory === "wings" ? <Wings /> : null}
      <HairBack style={parts.hair} hair={hair} />
      <Legs skin={skin} outfit={parts.outfit} cloth={cloth} boy={boy} />
      <Outfit outfit={parts.outfit} cloth={cloth} boy={boy} />
      <Arms skin={skin} outfit={parts.outfit} cloth={cloth} />

      {/* 목 · 얼굴 */}
      <rect x="54" y="72" width="12" height="14" rx="5" fill={skin.shade} />
      <ellipse cx="60" cy="52" rx="25" ry="27" fill={skin.base} />
      <ellipse cx="36.6" cy="56" rx="3.4" ry="4.4" fill={skin.shade} />
      <ellipse cx="83.4" cy="56" rx="3.4" ry="4.4" fill={skin.shade} />
      {boy ? null : (
        <>
          <ellipse cx="44" cy="61.4" rx="5" ry="2.8" fill="#ff9fb3" opacity="0.42" />
          <ellipse cx="76" cy="61.4" rx="5" ry="2.8" fill="#ff9fb3" opacity="0.42" />
        </>
      )}
      <Eyes style={parts.eyes} boy={boy} />
      {boy ? (
        /* 남자 — 굵고 씩씩한 눈썹(속눈썹·볼터치 없음) */
        <g stroke={INK} strokeWidth="2.7" fill="none" strokeLinecap="round">
          <path d="M44.6 46.4 L55 45.6" />
          <path d="M65 45.6 L75.4 46.4" />
        </g>
      ) : null}
      <Mouth style={parts.mouth} />

      <HairFront style={parts.hair} hair={hair} />
      <Accessory id={parts.accessory} />
    </svg>
  );
}

export default TaerinAvatarArt;
