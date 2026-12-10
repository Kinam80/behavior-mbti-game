/**
 * 💃 태린이 지도 — 감정표현(이모트).
 *
 * 채팅창에 `/인사` 처럼 슬래시로 치거나, 입력창 위의 빠른 칩을 누르면
 * 내 3D 캐릭터가 1.5~2.5초 동안 팔·다리·몸·머리를 부드럽게 움직입니다.
 *
 * **확장하기 좋은 구조**
 * - 이모트는 `EMOTES` 배열의 데이터 한 줄입니다. 이름·별칭·길이·말풍선 문구·동작(pose)만
 *   적으면 채팅·버튼·도움말이 알아서 함께 늘어납니다.
 * - `pose(t)` 는 t(0~1)만 받아 **숫자만** 돌려주는 순수 함수입니다. three 없이도
 *   테스트할 수 있고, 나중에 새 동작을 넣을 때 여기만 고치면 됩니다.
 * - 각도 약속: 앞으로 숙이기(bodyPitch)는 **음수**, 오른팔 들기는 armRZ **양수**,
 *   왼팔 들기는 armLZ **음수** 입니다(캐릭터는 길 위쪽(-z)을 바라봅니다).
 */

export interface EmotePose {
  /** 몸통 앞뒤로 숙이기 (음수 = 앞으로) */
  bodyPitch: number;
  /** 몸통 좌우로 기울이기 */
  bodyRoll: number;
  /** 제자리 뛰기 높이 */
  hop: number;
  /** 한 바퀴 돌기(라디안) */
  spin: number;
  /** 왼팔: x = 앞뒤, z = 옆으로 들기 */
  armLX: number;
  armLZ: number;
  /** 오른팔 */
  armRX: number;
  armRZ: number;
  /** 다리: x = 앞뒤 */
  legLX: number;
  legRX: number;
}

export const REST_POSE: EmotePose = {
  bodyPitch: 0,
  bodyRoll: 0,
  hop: 0,
  spin: 0,
  armLX: 0,
  armLZ: 0,
  armRX: 0,
  armRZ: 0,
  legLX: 0,
  legRX: 0,
};

export interface EmoteDef {
  id: string;
  /** 칩·도움말에 쓰는 이름 */
  label: string;
  /** 좁은 화면의 빠른 칩에 쓰는 짧은 이름 */
  short: string;
  emoji: string;
  /** 슬래시로 부를 수 있는 이름들 (`/인사`, `/안녕` …) */
  aliases: string[];
  /** 동작 길이(초) */
  duration: number;
  /** 같이 띄울 말풍선 문구 (없으면 말없이 동작만) */
  say?: string;
  /** t(0~1) → 자세 */
  pose: (t: number) => EmotePose;
}

const TAU = Math.PI * 2;
const wave = (t: number, cycles: number) => Math.sin(TAU * cycles * t);

export const EMOTES: readonly EmoteDef[] = [
  {
    id: "bow",
    label: "인사",
    short: "인사",
    emoji: "🙇",
    aliases: ["인사", "안녕", "안녕하세요", "hello", "hi", "bow"],
    duration: 1.8,
    say: "안녕하세요! 👋",
    pose: (t) => {
      const s = Math.sin(Math.PI * t);
      return {
        ...REST_POSE,
        bodyPitch: -0.5 * s,
        armLZ: -0.22 * s,
        armRZ: 0.22 * s,
        hop: -0.035 * s,
      };
    },
  },
  {
    id: "wave",
    label: "손흔들기",
    short: "손",
    emoji: "👋",
    aliases: ["손", "손흔들기", "하이", "wave", "hi", "hello"],
    duration: 2.2,
    pose: (t) => {
      const lift = Math.min(1, t / 0.22) * Math.min(1, (1 - t) / 0.18);
      return {
        ...REST_POSE,
        armRZ: 2.05 * lift,
        armRX: -0.18 * lift,
        bodyRoll: 0.06 * lift * wave(t, 3),
        hop: 0.02 * Math.abs(wave(t, 3)),
      };
    },
  },
  {
    id: "jump",
    label: "점프",
    short: "점프",
    emoji: "🦘",
    aliases: ["점프", "폴짝", "깡충", "jump", "hop"],
    duration: 1.5,
    pose: (t) => {
      const up = Math.abs(Math.sin(Math.PI * 2 * t));
      const fade = 1 - 0.18 * t;
      return {
        ...REST_POSE,
        hop: 0.5 * up * fade,
        legLX: -0.42 * up,
        legRX: -0.42 * up,
        armLZ: -0.55 * up,
        armRZ: 0.55 * up,
        bodyPitch: -0.08 * up,
      };
    },
  },
  {
    id: "dance",
    label: "춤",
    short: "춤",
    emoji: "💃",
    aliases: ["춤", "댄스", "춤춰", "dance"],
    duration: 2.5,
    pose: (t) => {
      const beat = wave(t, 4);
      const turn = t * t * (3 - 2 * t);
      return {
        ...REST_POSE,
        spin: TAU * turn,
        armLZ: -1.85 + 0.42 * beat,
        armRZ: 1.85 - 0.42 * beat,
        bodyRoll: 0.16 * beat,
        hop: 0.09 * Math.abs(beat),
        legLX: 0.22 * beat,
        legRX: -0.22 * beat,
      };
    },
  },
  {
    id: "cheer",
    label: "만세",
    short: "만세",
    emoji: "🙌",
    aliases: ["만세", "환호", "만세!", "cheer", "hooray", "yay"],
    duration: 1.8,
    pose: (t) => {
      const up = Math.abs(Math.sin(Math.PI * 2 * t));
      const fade = 1 - 0.15 * t;
      return {
        ...REST_POSE,
        armLZ: -2.4,
        armRZ: 2.4,
        hop: 0.42 * up * fade,
        bodyPitch: -0.1 * up,
        legLX: -0.2 * up,
        legRX: -0.2 * up,
      };
    },
  },
] as const;

export const EMOTE_IDS = EMOTES.map((emote) => emote.id);

export function emoteById(id: string): EmoteDef | null {
  return EMOTES.find((emote) => emote.id === id) ?? null;
}

/** 슬래시 명령을 부르는 이름으로 — 공백·슬래시를 떼고 소문자로 */
function normalizeCommand(text: string): string {
  return text.trim().replace(/^\/+/, "").replace(/\s+/g, "").toLowerCase();
}

/**
 * `/인사` 같은 슬래시 명령을 이모트로 읽습니다. 슬래시가 없으면 null.
 * (`/안녕` · `/손흔들기` 처럼 여러 이름을 받습니다.)
 */
export function parseEmoteCommand(text: string): EmoteDef | null {
  const raw = text.trim();
  if (!raw.startsWith("/")) return null;
  const name = normalizeCommand(raw);
  if (!name) return null;
  return EMOTES.find((emote) => emote.aliases.includes(name) || emote.id === name) ?? null;
}

/** 채팅창 안내에 쓰는 도움말 */
export const EMOTE_HELP = EMOTES.map((emote) => `/${emote.label}`).join(" · ");
