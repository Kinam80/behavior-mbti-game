/**
 * 🧑‍🎨 태린이 지도 — 내 아바타(파츠 조합형).
 *
 * - 동그라미 막대 인간이 아니라 **헤어·눈·표정·옷·소품·배경**을 골라 만드는 SVG 아바타입니다.
 * - 기본 파츠는 누구나, 태린 전용 파츠(왕관·한복·날개·별머리띠)는 **접속 키**로 열립니다.
 *   접속 키는 서버(`api.hancum.com`)에서만 확인하고, 앱 코드에는 값이 없습니다.
 * - 로그인 없음: 닉네임 + 자기만의 접속 키로 서버에 저장하고 어느 기기에서든 불러옵니다.
 * - 지금 고른 아바타는 localStorage 에도 남겨, 지도 위 캐릭터로 바로 보입니다.
 */

import { BOARDS_API_BASE } from "./taerinBoards";

export type AvatarSlot =
  | "gender"
  | "skin"
  | "hair"
  | "hairColor"
  | "eyes"
  | "mouth"
  | "outfit"
  | "outfitColor"
  /** 머리 위 — 모자·귀·헤드셋 (2026-12-15 `face` 와 분리) */
  | "accessory"
  /** 🆕 v3.10.0 — 얼굴 — 안경·마스크·반창고 (머리 위와 따로 착용) */
  | "face"
  /** 등 뒤 — 천사·요정 날개 (2026-12-10 추가) */
  | "back"
  /** 손에 드는 소품 — 요술봉 (2026-12-10 추가) */
  | "hand"
  | "background";

export type AvatarParts = Record<AvatarSlot, string>;

export interface AvatarConfig {
  version: number;
  parts: AvatarParts;
}

export interface AvatarOption {
  id: string;
  label: string;
  /** 🛒 상점에서 사야 쓰는 파츠 — 옷장에 들어오면 열립니다(v3.7.0) */
  shop?: boolean;
  /** 색 칸이면 실제 색, 아니면 미리보기 글자 */
  color?: string;
  /** 태린 전용(관리자) 파츠 */
  admin?: boolean;
}

export const AVATAR_SLOTS: AvatarSlot[] = [
  "gender",
  "skin",
  "hair",
  "hairColor",
  "eyes",
  "mouth",
  "outfit",
  "outfitColor",
  "accessory",
  "face",
  "back",
  "hand",
  "background",
];

/** 화면에 보여 줄 순서와 이름 (성별이 맨 앞) */
export const AVATAR_SECTIONS: { slot: AvatarSlot; title: string; hint: string }[] = [
  { slot: "gender", title: "성별", hint: "여자 · 남자" },
  { slot: "hair", title: "머리 모양", hint: "생머리·물결·트윈테일·단발 C컬" },
  { slot: "hairColor", title: "머리 색", hint: "" },
  { slot: "eyes", title: "눈", hint: "반짝이는 눈동자" },
  { slot: "mouth", title: "입", hint: "" },
  { slot: "outfit", title: "옷", hint: "교복·가디건·데님·공주 드레스" },
  { slot: "outfitColor", title: "옷 색", hint: "" },
  { slot: "accessory", title: "머리 위 소품", hint: "고양이 귀·천사 링·모자" },
  { slot: "face", title: "얼굴 소품", hint: "안경·마스크·반창고" },
  { slot: "back", title: "등·몸 소품", hint: "책가방·날개·꼬리" },
  { slot: "hand", title: "손 소품", hint: "우산·풍선·꽃·동화책" },
  { slot: "skin", title: "피부", hint: "" },
  { slot: "background", title: "배경", hint: "별빛·벚꽃·오로라" },
];

export const AVATAR_OPTIONS: Record<AvatarSlot, AvatarOption[]> = {
  gender: [
    { id: "girl", label: "여자" },
    { id: "boy", label: "남자" },
  ],
  skin: [
    { id: "light", label: "밝은 살구", color: "#ffe6d8" },
    { id: "peach", label: "살구", color: "#ffd6bf" },
    { id: "tan", label: "살구빛 갈색", color: "#d9a06f" },
    { id: "deep", label: "진한 갈색", color: "#8f5a3c" },
  ],
  hair: [
    /* 💇 v3.10.0 — 14종. 고르면 3D VRM 머리가 **바로** 바뀝니다(`HAIR_SPECS`). */
    { id: "long", label: "긴 생머리" },
    { id: "wave", label: "물결 웨이브" },
    { id: "twin", label: "양갈래 트윈테일" },
    { id: "pony", label: "포니테일" },
    { id: "bob", label: "단발" },
    { id: "bobcurl", label: "단발 C컬" },
    { id: "braid", label: "뒤로 땋은 머리" },
    { id: "short", label: "숏컷" },
    { id: "dandy", label: "댄디 컷" },
    { id: "swept", label: "가르마 펌" },
    { id: "wolf", label: "울프 컷" },
    { id: "hime", label: "히메컷" },
    { id: "bun", label: "뿌까 만두머리" },
    { id: "bangs", label: "앞머리 덮머" },
  ],
  hairColor: [
    /* 🎨 v3.10.0 — 8색 기본 팔레트(검정·갈색·밀크브라운·금발·애쉬그레이·핑크·하늘색·보라색) + 3색 */
    { id: "black", label: "검정", color: "#2e2836" },
    { id: "brown", label: "갈색", color: "#6b4a35" },
    { id: "milk", label: "밀크브라운", color: "#b58a68" },
    { id: "blonde", label: "금발", color: "#e8c583" },
    { id: "ash", label: "애쉬그레이", color: "#8b8f99" },
    { id: "pink", label: "핑크", color: "#e98fb6" },
    { id: "sky", label: "하늘색", color: "#79c0e8" },
    { id: "violet", label: "보라색", color: "#a58ad8" },
    { id: "caramel", label: "카라멜", color: "#b07a48" },
    { id: "silver", label: "은발", color: "#cfd3dd" },
    { id: "mint", label: "민트", color: "#7ec9bb" },
  ],
  eyes: [
    { id: "sparkle", label: "반짝반짝" },
    { id: "star", label: "별빛 눈동자" },
    { id: "cat", label: "고양이상" },
    { id: "happy", label: "웃는 눈" },
    { id: "wink", label: "윙크" },
    { id: "round", label: "동그란 눈" },
    { id: "calm", label: "차분한 눈" },
  ],
  mouth: [
    { id: "smile", label: "미소" },
    { id: "open", label: "하하" },
    { id: "grin", label: "해맑은 웃음" },
    { id: "small", label: "작은 입" },
    { id: "pout", label: "삐죽" },
  ],
  outfit: [
    /* 👕 v3.9.6 — 기본 옷: 깔끔한 흰 티 + 단정한 바지 + 흰 운동화(2026-12-14 사용자 확정) */
    { id: "tee", label: "기본 옷" },
    /* 🧥 v3.10.0 — 옷 16+종: 옷마다 3D 부속(넥타이·망토·후드·멜빵·가운 자락…)이 붙어 실루엣이 다릅니다 */
    { id: "uniform", label: "교복 블레이저" },
    { id: "sailor", label: "하복 교복" },
    { id: "gym", label: "삼선 체육복" },
    { id: "wizard", label: "마법학교 망토" },
    { id: "hoodie", label: "오버핏 후드" },
    { id: "varsity", label: "야구 점퍼" },
    { id: "denim", label: "청자켓 코디" },
    { id: "overalls", label: "멜빵 바지" },
    { id: "cardigan", label: "가디건 + 치마" },
    { id: "animal", label: "동물 잠옷" },
    { id: "labcoat", label: "연구원 가운" },
    { id: "idol", label: "아이돌 무대 의상" },
    { id: "dress", label: "원피스" },
    { id: "coat", label: "코트" },
    { id: "suit", label: "작은 정장", shop: true },
    { id: "princess", label: "공주 드레스", admin: true },
    { id: "magical", label: "별빛 마법소녀", admin: true },
    { id: "hanbok", label: "개량 한복", admin: true },
  ],
  outfitColor: [
    { id: "navy", label: "남색", color: "#2f3d66" },
    { id: "cream", label: "크림", color: "#f6efdf" },
    { id: "mint", label: "민트", color: "#8fd6c4" },
    { id: "pink", label: "분홍", color: "#ffb3c8" },
    { id: "lavender", label: "라벤더", color: "#b7a6f5" },
    { id: "sky", label: "하늘", color: "#8fc7ee" },
    { id: "red", label: "빨강", color: "#e05a5e" },
    { id: "butter", label: "버터", color: "#ffe08a" },
    { id: "rose", label: "장미", color: "#f27a9a" },
    { id: "black", label: "검정", color: "#3a3644" },
  ],
  accessory: [
    { id: "none", label: "없음" },
    /* 👑 v3.10.0 — 머리 위 15종(머리 위에만 붙습니다) */
    { id: "cat-ears", label: "고양이 귀 머리띠" },
    { id: "bunny-ears", label: "토끼 귀" },
    { id: "halo", label: "천사 링" },
    { id: "devil-horns", label: "악마 뿔" },
    { id: "cap", label: "볼캡 모자" },
    { id: "beanie", label: "비니" },
    { id: "headphones", label: "헤드셋" },
    { id: "sprout", label: "새싹 핀" },
    { id: "crown", label: "미니 왕관" },
    { id: "ribbon", label: "머리 리본" },
    { id: "beret", label: "베레모" },
    { id: "flower-crown", label: "꽃관" },
    { id: "star-band", label: "별머리띠" },
    { id: "tiara", label: "보석 티아라", admin: true },
  ],
  face: [
    { id: "none", label: "없음" },
    /* 😷 v3.10.0 — 얼굴 6종: VRM 눈·코·볼 실측 좌표에 맞춰 붙습니다 */
    { id: "round-glasses", label: "동글안경" },
    { id: "horn-glasses", label: "뿔테 안경" },
    { id: "heart-sunglasses", label: "하트 선글라스" },
    { id: "nose-patch", label: "코 반장고" },
    { id: "cheek-star", label: "볼터치 별 스티커" },
    { id: "mask", label: "검정 마스크" },
  ],
  back: [
    { id: "none", label: "없음" },
    /* 🎒 v3.10.0 — 등·몸 6종 */
    { id: "backpack", label: "백팩 책가방" },
    { id: "angel", label: "천사 날개" },
    { id: "devil-wings", label: "악마 날개" },
    { id: "cat-tail", label: "고양이 꼬리" },
    { id: "butterfly", label: "나비 날개" },
    { id: "fairy", label: "요정 날개" },
  ],
  hand: [
    { id: "none", label: "없음" },
    { id: "umbrella", label: "우산" },
    { id: "balloon", label: "풍선" },
    { id: "flower", label: "꽃" },
    { id: "book", label: "동화책" },
    { id: "bag", label: "가방", shop: true },
    { id: "wand", label: "요술봉", admin: true },
  ],
  background: [
    { id: "sky", label: "하늘", color: "#cfe6ff" },
    { id: "mint", label: "민트", color: "#d4f2e6" },
    { id: "peach", label: "복숭아", color: "#ffe1d6" },
    { id: "lavender", label: "라벤더", color: "#e6ddff" },
    { id: "sunset", label: "노을", color: "#ffd9c0" },
    { id: "starlight", label: "별빛", color: "#3c4380" },
    { id: "cherry", label: "벚꽃", color: "#ffe3ee" },
    { id: "heart", label: "하트", color: "#ffd7e6" },
    { id: "aurora", label: "파스텔 오로라", color: "#d9f4ef" },
    { id: "night", label: "밤하늘", color: "#2b2f52" },
  ],
};

/** 배경 그라데이션 — 앱 화면과 같은 색을 씁니다. */
export const BACKGROUND_GRADIENTS: Record<string, [string, string]> = {
  sky: ["#e8f5ff", "#bfe0ff"],
  mint: ["#e9fbf4", "#b9e8d6"],
  peach: ["#fff1e8", "#ffd6c2"],
  lavender: ["#f3eeff", "#d9cbff"],
  sunset: ["#fff0dd", "#ffc7a8"],
  starlight: ["#5b5fa8", "#2a2a58"],
  cherry: ["#fff2f7", "#ffd0e2"],
  heart: ["#fff0f5", "#ffc9dd"],
  aurora: ["#e6fbf6", "#d6e2ff"],
  night: ["#3a4170", "#1d2140"],
};

/** 어두운 배경 — 이름표·글자를 밝게 바꾸는 데 씁니다. */
export const DARK_BACKGROUNDS = ["starlight", "night"] as const;

export const AVATAR_DEFAULT_PARTS: AvatarParts = {
  gender: "girl",
  skin: "peach",
  hair: "long",
  hairColor: "brown",
  eyes: "sparkle",
  mouth: "smile",
  outfit: "tee",
  outfitColor: "navy",
  // 👕 v3.9.6 — 기본 아바타는 **흰 티 + 바지**(사용자 확정). 옷 색은 흰 티에 어울리는 남색
  accessory: "none",
  face: "none",
  back: "none",
  hand: "none",
  background: "sky",
};

/**
 * 성별을 바꿀 때 같이 맞춰 주는 기본 머리·옷.
 * 사용자가 이미 골라 둔 머리·옷이 **지금 성별의 기본값**일 때만 함께 바뀌므로,
 * 애써 꾸민 파츠를 덮어쓰지 않습니다.
 */
export const GENDER_PRESETS: Record<"girl" | "boy", { hair: string; outfit: string; label: string }> = {
  girl: { hair: "long", outfit: "tee", label: "여자" },
  boy: { hair: "short", outfit: "tee", label: "남자" },
};

/** 남자에게 특히 잘 어울리는 머리 — 꾸미기 안내 문구에 씁니다. */
export const BOY_HAIR = ["short", "dandy", "swept", "wolf"] as const;

/** 화면에서 성별을 고를 때 — 성별 + (필요하면) 기본 머리·옷까지 한 번에 */
export function withGender(parts: AvatarParts, gender: "girl" | "boy"): AvatarParts {
  const from = GENDER_PRESETS[(parts.gender as "girl" | "boy") ?? "girl"] ?? GENDER_PRESETS.girl;
  const to = GENDER_PRESETS[gender];
  const next: AvatarParts = { ...parts, gender };
  if (parts.hair === from.hair) next.hair = to.hair;
  if (parts.outfit === from.outfit) next.outfit = to.outfit;
  return next;
}

/** 성별이 적혀 있지 않은 예전 아바타 — 짧은 머리면 남자로 읽습니다. */
export function guessGender(parts: Partial<AvatarParts>): "girl" | "boy" {
  if (parts.gender === "boy" || parts.gender === "girl") return parts.gender;
  return parts.hair === "short" ? "boy" : "girl";
}

export function defaultAvatar(): AvatarConfig {
  return { version: 1, parts: { ...AVATAR_DEFAULT_PARTS } };
}

function optionsFor(slot: AvatarSlot): AvatarOption[] {
  return AVATAR_OPTIONS[slot] ?? [];
}

export function isAdminPart(slot: AvatarSlot, id: string): boolean {
  return Boolean(optionsFor(slot).find((option) => option.id === id)?.admin);
}

export function hasAdminPart(parts: AvatarParts): boolean {
  return AVATAR_SLOTS.some((slot) => isAdminPart(slot, parts[slot]));
}

/** 캐릭터 창에 보여 줄 "지금 내가 고른 파츠" 목록 (성별 → 머리 → 옷 …) */
export interface AvatarPartBadge {
  slot: AvatarSlot;
  title: string;
  label: string;
  /** 색 칸이면 실제 색 */
  color?: string;
}

export function describeAvatarParts(parts: AvatarParts): AvatarPartBadge[] {
  return AVATAR_SECTIONS.map(({ slot, title }) => {
    const option = optionsFor(slot).find((item) => item.id === parts[slot]);
    return {
      slot,
      title,
      label: option?.label ?? "—",
      color: option?.color,
    };
  });
}

/** 🎀 한 번에 입어 보는 특별 세트 — 태린 전용 옷장이 열렸을 때만 쓸 수 있습니다. */
export interface AvatarOutfitSet {
  id: string;
  label: string;
  emoji: string;
  /** 이 세트가 바꾸는 칸 — 머리·눈·피부는 그대로 둡니다 */
  parts: Partial<AvatarParts>;
}

export const AVATAR_OUTFIT_SETS: AvatarOutfitSet[] = [
  {
    id: "princess",
    label: "공주님",
    emoji: "👑",
    parts: {
      outfit: "princess",
      outfitColor: "pink",
      accessory: "tiara",
      back: "angel",
      hand: "wand",
      background: "starlight",
    },
  },
  {
    id: "idol",
    label: "아이돌",
    emoji: "🎤",
    parts: {
      outfit: "idol",
      outfitColor: "lavender",
      accessory: "star-band",
      back: "fairy",
      hand: "none",
      background: "aurora",
    },
  },
  {
    id: "magical",
    label: "마법소녀",
    emoji: "🌟",
    parts: {
      outfit: "magical",
      outfitColor: "sky",
      accessory: "cat-ears",
      back: "fairy",
      hand: "wand",
      background: "starlight",
    },
  },
  {
    id: "hanbok",
    label: "꽃자수 한복",
    emoji: "🌸",
    parts: {
      outfit: "hanbok",
      outfitColor: "rose",
      accessory: "bunny-ears",
      back: "none",
      hand: "none",
      background: "cherry",
    },
  },
];

/** 세트 하나를 지금 아바타에 입혀 봅니다(머리·얼굴은 그대로). */
export function applyOutfitSet(parts: AvatarParts, set: AvatarOutfitSet): AvatarParts {
  return { ...parts, ...set.parts };
}

/** 서버에서 온 값이든 저장된 값이든, 아는 파츠만 남기고 기본값으로 채웁니다. */
export function sanitizeAvatar(raw: unknown, unlocked = false): AvatarConfig {
  const source =
    raw && typeof raw === "object" && "parts" in (raw as Record<string, unknown>)
      ? (raw as { parts?: unknown }).parts
      : raw;
  const parts: AvatarParts = { ...AVATAR_DEFAULT_PARTS };
  if (source && typeof source === "object") {
    // 예전 아바타의 `accessory: "wings"` 는 등 뒤 날개 칸으로 옮겨 줍니다.
    const normalized: Record<string, unknown> = { ...(source as Record<string, unknown>) };
    if (normalized.accessory === "wings") {
      normalized.accessory = "none";
      if (!normalized.back || normalized.back === "none") normalized.back = "angel";
    }
    /* 🆕 v3.10.0 — 예전 `머리 소품` 칸에 있던 안경·선글라스는 **얼굴** 칸으로 옮깁니다(사라지지 않게). */
    if (normalized.accessory === "glasses" && (!normalized.face || normalized.face === "none")) {
      normalized.accessory = "none";
      normalized.face = "round-glasses";
    }
    if (normalized.accessory === "sunglasses" && (!normalized.face || normalized.face === "none")) {
      normalized.accessory = "none";
      normalized.face = "heart-sunglasses";
    }
    for (const slot of AVATAR_SLOTS) {
      const value = normalized[slot];
      if (typeof value !== "string") continue;
      const option = optionsFor(slot).find((item) => item.id === value);
      if (!option) continue;
      if (option.admin && !unlocked) continue;
      parts[slot] = value;
    }
    // 성별 칸이 없던 예전 아바타는 머리 모양으로 읽어 줍니다.
    const rawGender = normalized.gender;
    if (typeof rawGender !== "string") parts.gender = guessGender({ hair: parts.hair });
  }
  return { version: 1, parts };
}

/** 🎲 랜덤 — 눈·입·머리·옷·색을 골고루 섞습니다. */
export function randomAvatar(unlocked = false): AvatarConfig {
  const pick = (slot: AvatarSlot, exclude: string[] = []) => {
    const pool = optionsFor(slot).filter(
      (option) => !option.shop && (!option.admin || unlocked) && !exclude.includes(option.id),
    );
    return pool[Math.floor(Math.random() * pool.length)]?.id;
  };
  const skin = pick("skin") ?? AVATAR_DEFAULT_PARTS.skin;
  const gender = (pick("gender") ?? AVATAR_DEFAULT_PARTS.gender) as "girl" | "boy";
  const hair = pick("hair") ?? AVATAR_DEFAULT_PARTS.hair;
  const hairColor = pick("hairColor") ?? AVATAR_DEFAULT_PARTS.hairColor;
  const eyes = pick("eyes") ?? AVATAR_DEFAULT_PARTS.eyes;
  const mouth = pick("mouth") ?? AVATAR_DEFAULT_PARTS.mouth;
  const outfit = pick("outfit") ?? AVATAR_DEFAULT_PARTS.outfit;
  const outfitColor = pick("outfitColor") ?? AVATAR_DEFAULT_PARTS.outfitColor;
  const accessory = pick("accessory", []) ?? "none";
  const face = pick("face", []) ?? "none";
  const back = pick("back", []) ?? "none";
  const hand = pick("hand", []) ?? "none";
  const background = pick("background") ?? AVATAR_DEFAULT_PARTS.background;
  return {
    version: 1,
    parts: {
      gender,
      skin,
      hair,
      hairColor,
      eyes,
      mouth,
      outfit,
      outfitColor,
      accessory,
      face,
      back,
      hand,
      background,
    },
  };
}

/* ---------------- 브라우저에 남기기 ---------------- */

const CONFIG_KEY = "taerin:avatar:config";
const NAME_KEY = "taerin:avatar:name";
const KEY_KEY = "taerin:avatar:key";
const ADMIN_KEY = "taerin:avatar:admin";
/** 이번 탭에서 태린 전용 열쇠를 넣었을 때만 남기는 자리 — 탭을 닫으면 사라집니다. */
const ADMIN_KEY_SESSION = "taerin:avatar:admin-key";

/** 접속 키 최소 길이 — 집에서 정한 `123` 처럼 세 자리 키도 쓸 수 있습니다. */
export const AVATAR_KEY_MIN = 3;

function read(key: string): string {
  try {
    return window.localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* 저장을 못 해도 이번 화면에서는 그대로 보입니다 */
  }
}

export function isAdminUnlocked(): boolean {
  return read(ADMIN_KEY) === "1";
}

export function setAdminUnlocked(value: boolean): void {
  write(ADMIN_KEY, value ? "1" : "0");
}

/**
 * 🛡️ 마을 관리실·📊 방문자 통계 열쇠 — 태린 전용 옷장(`isAdminUnlocked`)과 **따로** 둡니다.
 *
 * 2026-12-12 사용자 요청: "`관리자` 닉네임 + 내 비밀번호로 들어가도 바로 📊·🛡️가 열리게."
 * 서버가 `is_admin: true` 로 알려 준 계정(관리자 계정이 자기 키로 들어온 경우 포함)이면
 * 이 열쇠를 켭니다. 옷장은 예전처럼 = `태린` 계정·관리자 키에서만 열립니다.
 */
const CONSOLE_KEY = "taerin:admin:console";

export function isAdminConsole(): boolean {
  return read(CONSOLE_KEY) === "1";
}

export function setAdminConsole(value: boolean): void {
  write(CONSOLE_KEY, value ? "1" : "0");
}

/** 📊·🛡️ 단추를 보여 줄지 — 옷장 열쇠 또는 관리실 열쇠 */
export function canManageVillage(): boolean {
  return isAdminUnlocked() || isAdminConsole();
}

export function loadStoredAvatar(): AvatarConfig {
  const raw = read(CONFIG_KEY);
  if (!raw) return defaultAvatar();
  try {
    return sanitizeAvatar(JSON.parse(raw), isAdminUnlocked());
  } catch {
    return defaultAvatar();
  }
}

export function storeAvatar(config: AvatarConfig): void {
  write(CONFIG_KEY, JSON.stringify(config));
}

export function recallAvatarName(): string {
  return read(NAME_KEY);
}

/**
 * 이 기기에 "내 아바타"가 이미 있는가 — 닉네임과 아바타 설정이 모두 저장되어 있으면 참.
 * 신규 방문자(빈 저장소)는 거짓이라, 3D 마을은 먼저 구경만 하고 아바타를 만든 뒤 걷습니다.
 */
export function hasStoredAvatarIdentity(): boolean {
  try {
    const config = window.localStorage.getItem(CONFIG_KEY);
    const name = window.localStorage.getItem(NAME_KEY) ?? "";
    return Boolean(config && name.trim());
  } catch {
    return false;
  }
}

export function recallAvatarKey(): string {
  return read(KEY_KEY);
}

/** 이번 탭에서 넣은 태린 전용 열쇠(sessionStorage) — 없으면 빈 값. */
export function recallAdminKeySession(): string {
  try {
    return window.sessionStorage.getItem(ADMIN_KEY_SESSION) ?? "";
  } catch {
    return "";
  }
}

/** 태린 전용 열쇠를 이번 탭에만 남깁니다(비우면 지움). */
export function rememberAdminKeySession(value: string): void {
  try {
    if (value) window.sessionStorage.setItem(ADMIN_KEY_SESSION, value);
    else window.sessionStorage.removeItem(ADMIN_KEY_SESSION);
  } catch {
    /* 세션 저장을 못 해도 이번 화면에서는 열려 있습니다 */
  }
}

/**
 * 관리자 열쇠 — 이번 탭에서 넣은 전용 열쇠 → 이 기기에 저장한 접속 키 순서.
 * 📊 방문자 통계처럼 서버가 관리자만 열어 주는 창구에 그대로 보냅니다.
 */
export function recallAdminPass(): string {
  return recallAdminKeySession() || recallAvatarKey();
}

export function rememberAvatarAccount(name: string, key: string): void {
  write(NAME_KEY, name);
  write(KEY_KEY, key);
}

export function forgetAvatarAccount(): void {
  write(NAME_KEY, "");
  write(KEY_KEY, "");
}

/** 이 기기에서 "내 아바타"를 통째로 지운다 — 모습·닉네임·접속 키·전용 옷장 열쇠까지. */
export function clearStoredAvatar(): void {
  try {
    window.localStorage.removeItem(CONFIG_KEY);
    window.localStorage.removeItem(NAME_KEY);
    window.localStorage.removeItem(KEY_KEY);
    window.localStorage.removeItem(ADMIN_KEY);
  } catch {
    /* 지우지 못해도 화면은 새 아바타로 시작합니다 */
  }
}

/* ---------------- 서버와 주고받기 ---------------- */

export const AVATAR_API = `${BOARDS_API_BASE}/api/taerin/avatar`;

export class AvatarError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "AvatarError";
    this.status = status;
  }
}

const TIMEOUT_MS = 10000;

async function post<T>(path: string, body: unknown): Promise<T> {
  const doFetch = typeof fetch === "function" ? fetch : null;
  if (!doFetch) throw new AvatarError("지금은 인터넷을 쓸 수 없어요.", 0);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await doFetch(`${AVATAR_API}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const detail =
        payload && typeof payload === "object" && typeof (payload as { detail?: unknown }).detail === "string"
          ? String((payload as { detail: string }).detail)
          : "잠시 문제가 생겼어요. 다시 해 볼까요?";
      throw new AvatarError(detail, response.status);
    }
    return payload as T;
  } catch (error) {
    if (error instanceof AvatarError) throw error;
    throw new AvatarError("서버에 닿지 못했어요. 잠시 뒤 다시 해 봐요.", 0);
  } finally {
    clearTimeout(timer);
  }
}

export interface SaveResult {
  ok: boolean;
  /** 📊·🛡️ 를 여는 열쇠 — 관리자 계정이 자기 키로 들어와도 참 */
  is_admin: boolean;
  /** 🎨 편집자 계정(`편집자` + 전용 키) — 화면 편집기를 엽니다 */
  is_editor?: boolean;
  /** 태린 전용 옷장(왕관·한복·날개) — 태린 계정·관리자 키에서만 참 */
  wardrobe?: boolean;
  nickname: string;
  created: boolean;
  updated_at: string;
  /** 🔑 v3.9.2 — 저장된 복구 질문(없으면 빈 값) */
  recovery_question?: string;
  has_recovery?: boolean;
}

/**
 * 🔑 v3.9.2 — 계정 저장에 **복구 질문·답**을 함께 실어 보낼 수 있습니다.
 * 복구 질문을 넣으려면 `recoveryAgree`(경고를 읽었다는 체크)가 참이어야 서버도 저장합니다.
 */
export async function saveAvatarToServer(input: {
  nickname: string;
  key: string;
  config: AvatarConfig;
  adminKey?: string;
  recoveryQuestion?: string;
  recoveryAnswer?: string;
  recoveryAgree?: boolean;
}): Promise<SaveResult> {
  return post<SaveResult>("/save", {
    nickname: input.nickname,
    key: input.key,
    avatar: input.config,
    admin_key: input.adminKey ?? "",
    recovery_question: input.recoveryQuestion ?? "",
    recovery_answer: input.recoveryAnswer ?? "",
    recovery_agree: Boolean(input.recoveryAgree),
  });
}

/** 🔑 로그인한 상태에서 접속 키 바꾸기 — 지금 키가 맞아야 합니다. */
export async function changeAvatarKey(input: {
  nickname: string;
  key: string;
  newKey: string;
}): Promise<{ ok: boolean; nickname: string; changed: boolean; message: string }> {
  return post("/key/change", {
    nickname: input.nickname,
    key: input.key,
    new_key: input.newKey,
  });
}

/** ❓ 비밀번호 찾기 1단계 — 닉네임의 복구 질문만 받아 옵니다(답은 서버도 모릅니다). */
export async function fetchRecoveryQuestion(nickname: string): Promise<{
  ok: boolean;
  nickname: string;
  question: string;
  has_recovery: boolean;
  message: string;
}> {
  return post("/recovery/question", { nickname, key: "" });
}

/** 🔑 복구 질문·답 저장(또는 지우기) — 경고를 읽은 동의 체크가 필요합니다. */
export async function saveRecovery(input: {
  nickname: string;
  key: string;
  question: string;
  answer: string;
  agree: boolean;
}): Promise<{ ok: boolean; nickname: string; recovery_question: string; has_recovery: boolean; message: string }> {
  return post("/recovery/set", {
    nickname: input.nickname,
    key: input.key,
    recovery_question: input.question,
    recovery_answer: input.answer,
    agree: input.agree,
  });
}

/** ❓ 비밀번호 찾기 2단계 — 답이 맞으면 새 접속 키를 바로 정합니다. */
export async function resetKeyWithRecovery(input: {
  nickname: string;
  answer: string;
  newKey: string;
  agree: boolean;
}): Promise<{ ok: boolean; nickname: string; changed: boolean; message: string }> {
  return post("/recovery/reset", {
    nickname: input.nickname,
    answer: input.answer,
    new_key: input.newKey,
    agree: input.agree,
  });
}

export interface LoadResult {
  ok: boolean;
  nickname: string;
  avatar: AvatarConfig;
  /** 📊·🛡️ 를 여는 열쇠 */
  is_admin: boolean;
  /** 🎨 편집자 계정(`편집자` + 전용 키) */
  is_editor?: boolean;
  /** 태린 전용 옷장 — 태린 계정·관리자 키에서만 */
  wardrobe?: boolean;
  updated_at: string;
}

export async function loadAvatarFromServer(input: {
  nickname: string;
  key: string;
}): Promise<LoadResult> {
  return post<LoadResult>("/load", { nickname: input.nickname, key: input.key });
}

export async function unlockAdminKey(adminKey: string): Promise<boolean> {
  try {
    const result = await post<{ ok: boolean; admin: boolean }>("/unlock", { admin_key: adminKey });
    return Boolean(result.ok && result.admin);
  } catch {
    return false;
  }
}

export interface DeleteResult {
  ok: boolean;
  deleted: boolean;
  nickname: string;
}

/** 서버에 저장한 내 아바타 지우기 — 닉네임 + 접속 키가 맞아야 지워집니다. */
export async function deleteAvatarFromServer(input: {
  nickname: string;
  key: string;
}): Promise<DeleteResult> {
  return post<DeleteResult>("/delete", { nickname: input.nickname, key: input.key });
}
