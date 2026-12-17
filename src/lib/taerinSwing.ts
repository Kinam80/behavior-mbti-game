/**
 * ⚔️ v3.9.3 — 칼 휘두르기·채굴 팔 동작의 **한 곡선** (Three 를 모르는 순수 규칙).
 *
 * 2026-12-14 사용자 제보(실기):
 *   "사냥터·마을에서 공격하면 손과 팔이 거의 안 움직이거나 툭툭 끊긴다."
 *
 * ## 지금까지 무엇이 문제였나
 * - 마을(`taerinWorld.ts`)은 **로폴리 인형 팔만** 돌리고 VRM 에는 동작을 넘기지 않아,
 *   VRM 아바타는 칼을 들어 올리지도 않았습니다.
 * - 사냥터는 0.36~0.46초짜리 곡선을 3구간으로 툭툭 끊어(구간 경계에서 속도가 꺾임) 그렸습니다.
 * - 연타하면 `t = 0` 으로 되돌려 팔이 들어 올린 자리에서 다시 떨기만 했습니다.
 *
 * ## 규칙 (이번에 확정)
 * 1. 한 주기는 **0.48~0.55초**. 오른팔을 **위 +65°** 로 들어 올려 → **아래 -35°** 로 베어 내리고
 *    → 0°(자연 복귀)로 돌아옵니다. 세 구간 모두 `easeInOut` 이라 꺾이는 곳이 없습니다.
 * 2. 각도는 **몸의 앞(+)/뒤(-)** 기준입니다(어깨→팔꿈치 방향을 몸의 좌우축에 수직인 면에 투영한 각).
 *    그래서 `rightUpperArm` 을 재면 실제로 +65° → -35° 로 움직이는지 검사할 수 있습니다.
 * 3. 연타는 **현재 스윙이 끝난 뒤** 이어서 시작합니다(`queued`). 0 에서 뚝 끊기지 않습니다.
 * 4. 로폴리 인형 폴백도 같은 곡선을 씁니다 — 인형 팔은 회전 부호가 반대라 `-deg` 로 겁니다.
 */

/** 동작의 종류 — 화면 버튼(`taerinFieldAction.ts`)과 같은 이름을 씁니다. */
export type SwingKind = "attack" | "mine" | "chop" | "fish" | "gather" | "swing";

/** 한 주기 길이(초)
 *
 * ⚔️ v3.16.1 — 2026-12-17 제보(`#20869`): "칼질이 뚱, 뚱, 뚱 하고 너무 느리다".
 * 한 주기를 0.5 → 0.4초로 줄이고(들기·베기·복귀 모두 짧게), 연타하면 이 박자로 이어집니다.
 */
export const SWING_SECONDS: Record<SwingKind, number> = {
  attack: 0.4,
  mine: 0.44,
  chop: 0.42,
  fish: 0.55,
  gather: 0.36,
  swing: 0.38,
};

/**
 * 오른팔 각도(도) — **머리 위로 치켜들었다가 앞·아래로 내려베기**.
 *
 * ⚔️ v3.16.1 — 2026-12-17 제보(`#20869`): "지금은 팔/칼을 아래에서 위로 찌르거나 치켜드는 형태인데,
 * 위에서 아래로 시원하게 내려찍고 베는 모션으로".
 *
 * 각도는 `armRaiseDegrees()` 와 같은 규칙입니다 — **0° = 팔을 아래로 내린 자세**,
 * + 는 몸 앞으로 들기, - 는 뒤로. 그래서
 *  - `up` 158° = 머리 위(거의 수직, 살짝 앞)  ← 시작
 *  - `down` 24° = 몸 앞·아래(허리 높이)        ← 내려찍는 순간
 *  - 복귀하면 0°(자연스러운 팔 내린 자세)
 *
 * 예전에는 118° → **-58°**(몸 뒤)로 지나가, 칼이 몸 앞을 스쳐 **뒤로 빠지며** 끝났습니다.
 * 그 궤적이 "아래에서 위로 치켜드는" 것처럼 보였습니다.
 */
export const SWING_DEG = {
  up: 158,
  down: 24,
  rest: 0,
} as const;

/** 구간 경계(0~1 비율) — 들기 24% · 베기 28% · 복귀 48% (베기가 가장 빠름) */
export const SWING_TIMING = {
  raise: 0.24,
  strike: 0.52,
} as const;

/** 내려치는 순간(0~1 비율) — 베기 구간이 끝나는 자리 */
export const SWING_HIT_AT = SWING_TIMING.strike;

export function easeInOut(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return clamped * clamped * (3 - 2 * clamped);
}

/** 한 순간의 팔 모양 */
export interface SwingPose {
  /** 오른팔 들어 올림 각도(도) — + 위, - 아래 */
  deg: number;
  /** 오른팔을 몸 밖으로 벌린 각도(라디안) — 베기에서는 몸 앞으로 **가로지르게** 줄어듭니다 */
  abduct: number;
  /** 팔꿈치 굽힘(라디안, + 굽힘) */
  elbow: number;
  /** 어깨를 함께 들어 올린 각도(라디안) */
  shoulder: number;
  /** 몸통 돌리기(라디안) */
  yaw: number;
  /** 몸통 숙이기(라디안) */
  pitch: number;
  /** 검을 쥔 손목의 돌림(라디안) — 칼날이 궤적을 따라 돕니다 */
  wrist: number;
  /** 0~1 진행 */
  phase: number;
  /** 내려치는 순간을 지났는가(한 번만 참) */
  hit: boolean;
  /** 이 주기가 끝났는가 */
  done: boolean;
}

/**
 * `elapsed` 초 동안 얼마나 진행됐는지로 팔 모양을 만듭니다.
 *
 * @param elapsed 동작이 시작된 뒤 흐른 시간(초)
 * @param duration 한 주기(초) — 보통 `SWING_SECONDS[kind]`
 * @param heavy 도끼·곡괭이처럼 묵직한 동작이면 살짝 크게(몸통 회전 ↑)
 */
export function swingPose(elapsed: number, duration: number, heavy = false): SwingPose {
  const span = Math.max(0.05, duration);
  const phase = Math.min(1, Math.max(0, elapsed / span));
  const { raise, strike } = SWING_TIMING;
  let deg: number;
  let elbow: number;
  /** 0~1 — 들기 구간 진행(어깨를 벌리는 정도) */
  let lift = 0;
  /** 0~1 — 베기 구간 진행(몸 앞을 가로지르는 정도) */
  let slash = 0;
  if (phase < raise) {
    const k = easeInOut(phase / raise);
    deg = SWING_DEG.rest + (SWING_DEG.up - SWING_DEG.rest) * k;
    elbow = 0.1 + 0.5 * k;
    lift = k;
  } else if (phase < strike) {
    const k = easeInOut((phase - raise) / (strike - raise));
    deg = SWING_DEG.up + (SWING_DEG.down - SWING_DEG.up) * k;
    elbow = 0.6 + (0.05 - 0.6) * k;
    lift = 1 - k;
    slash = k;
  } else {
    const k = easeInOut((phase - strike) / (1 - strike));
    deg = SWING_DEG.down + (SWING_DEG.rest - SWING_DEG.down) * k;
    elbow = 0.05 + 0.05 * k;
  }
  const arc = Math.sin(Math.min(1, phase) * Math.PI);
  /* 어깨 벌림 — 머리 위로 **곧게** 치켜들고(벌림 작게 = 정면 내려베기),
     베는 동안 어깨가 앞으로 조금 따라갑니다. 예전처럼 크게 벌리면 옆으로 휘두르는 궤적이 됐습니다. */
  const spread = heavy ? 0.26 : 0.3;
  const across = heavy ? 0.1 : 0.13;
  return {
    deg,
    abduct: spread * lift - across * slash,
    elbow,
    /* 어깨를 함께 들어 올려(으쓱) 머리 위까지 손이 올라가게 — 견갑이 처지지 않습니다. */
    shoulder: (heavy ? 0.26 : 0.34) * lift,
    yaw: (heavy ? 0.18 : 0.16) * arc + 0.18 * slash,
    /* 내려찍는 순간 상체가 앞으로 숙여 **무게가 실린** 내려베기가 됩니다. */
    pitch: (heavy ? 0.16 : 0.12) * arc + (heavy ? 0.12 : 0.2) * slash,
    wrist: slash * (heavy ? 0.3 : 0.35) - (phase >= strike ? 0.24 * easeInOut((phase - strike) / (1 - strike)) : 0),
    phase,
    hit: phase >= strike,
    done: phase >= 1,
  };
}

/**
 * VRM 뼈에 거는 값으로 바꿉니다 — **몸의 좌우축 기준 회전**(+ 앞으로 들기).
 * `taerinVrm.ts` 의 `action.armX` 와 같은 부호 규칙입니다.
 */
export function swingArmRadians(pose: SwingPose): { armX: number; armZ: number; elbow: number; shoulder: number; wrist: number } {
  const rad = (pose.deg * Math.PI) / 180;
  return { armX: rad, armZ: pose.abduct, elbow: pose.elbow, shoulder: pose.shoulder, wrist: pose.wrist };
}

/**
 * 어깨→팔꿈치 방향(월드)을 몸의 앞(+)/뒤(-) 각도(도)로 바꿉니다.
 * 검사(E2E)가 `rightUpperArm` 이 실제로 +65° → -35° 로 움직이는지 재는 데 씁니다.
 *
 * @param direction 어깨 → 팔꿈치 (정규화 전, 월드)
 * @param facing 몸이 보는 방향(월드 XZ 단위벡터)
 */
export function armRaiseDegrees(
  direction: { x: number; y: number; z: number },
  facing: { x: number; z: number },
): number {
  const length = Math.hypot(direction.x, direction.y, direction.z);
  if (length < 1e-6) return 0;
  const x = direction.x / length;
  const y = direction.y / length;
  const z = direction.z / length;
  const forward = x * facing.x + z * facing.z;
  // 아래(-y)를 0° 로 두고, 앞으로 들면 +, 뒤로 넘어가면 -
  const down = -y;
  return Number(((Math.atan2(forward, down) * 180) / Math.PI).toFixed(1));
}
