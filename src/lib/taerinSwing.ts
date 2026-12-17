/**
 * ⚔️ v3.17.0 — 칼 휘두르기 **전신 동작**의 한 곡선 (Three 를 모르는 순수 규칙).
 *
 * 2026-12-18 권기남 님 제보(칼질 레퍼런스 영상 `attachments/2026-12-18/6946-*`):
 *   "칼질 저런 식으로 못 만들어?" — 영상의 원칙은 세 가지였습니다.
 *     ① **Put the whole body into the attack** — 팔만 돌리면 나무 인형처럼 보인다.
 *     ② **Follow through the strike** — 내려친 뒤 몸이 그 방향으로 끝까지 따라가야 무게가 산다.
 *     ③ **Keep the easing extreme** — 준비는 천천히, 베는 순간은 확 빠르게(스냅).
 *
 * ## 지금까지 무엇이 문제였나
 * - v3.16.1 은 팔(어깨·팔꿈치·손목)만 움직였습니다. 상체·골반·무릎이 가만히 있어
 *   **"팔만 휘젓는"** 동작이었고, 베는 순간의 속도 변화도 완만했습니다.
 *
 * ## 이번 규칙
 * 1. 한 주기는 그대로 **0.34~0.55초**(칼질 0.4초). 팔 각도는 예전 그대로
 *    **머리 위 158° → 몸 앞·아래 24° → 0°** (테스트가 숫자로 지킵니다).
 * 2. **준비(wind-up, 0~26%)** — 상체를 뒤·바깥으로 살짝 젖히고(요 -0.26rad, 피치 -0.10rad)
 *    무릎을 조금 굽혀 힘을 모읍니다(0.10rad).
 * 3. **베기(strike, 26~48%)** — `easeOutSnap`(5차 스냅)으로 상체가 **한 번에** 앞으로 쏠리고
 *    (피치 +0.30rad) 어깨가 돌아가며(요 +0.36rad) 무릎이 더 굽고(0.28rad) 몸이 앞으로 실립니다(런지 0.19m).
 *    팔 각도는 프레임이 끊겨 보이지 않게 `easeInOut`(부드러운 곡선)을 유지합니다 —
 *    **무게감은 몸통 스냅이 만들고, 팔 궤적은 매끄럽게** 둡니다.
 * 4. **팔로스루(follow-through, 48~100%)** — 몸이 앞으로 쏠린 자세에서 천천히 돌아오며
 *    칼끝이 **반달 궤적**(`arc` 1 → 0)을 남깁니다. 3D 검기는 이 값으로 켭니다.
 * 5. 뼈에 넣는 값은 언제나 **사람 기준 의미**(무릎 = 굽힘 0 이상, 상체 + = 숙임)이고,
 *    부호는 `VRM_BONE_SIGN`(v3.16.2 실측표)을 거칩니다 — 무릎이 앞으로 꺾이는 값은 나올 수 없습니다.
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
 */
export const SWING_DEG = {
  up: 158,
  down: 24,
  rest: 0,
} as const;

/**
 * 구간 경계(0~1 비율) — 준비 **26%** · 베기 **48%**(스냅) · 팔로스루 52%.
 *
 * ⚔️ v3.17.0 — 준비 구간을 조금 줄이고 베기 시작을 앞당겨, 영상의 "extreme easing"처럼
 * 준비 → 베기가 **한 호흡에 터지게** 했습니다(팔 각도 곡선은 그대로라 프레임 끊김은 없습니다).
 */
export const SWING_TIMING = {
  raise: 0.26,
  strike: 0.48,
} as const;

/** 내려치는 순간(0~1 비율) — 베기 구간이 끝나는 자리 */
export const SWING_HIT_AT = SWING_TIMING.strike;

/** 몸통·무릎·런지의 최대값 — 화면이 그대로 뼈에 넣습니다 */
export const SWING_BODY = {
  /** 준비 때 상체를 뒤·바깥으로 젖히는 양(라디안) */
  windupYaw: -0.26,
  windupPitch: -0.1,
  windupKnee: 0.1,
  windupLunge: -0.05,
  /** 내려치는 순간 상체가 앞으로 쏠리는 양(라디안) */
  strikeYaw: 0.36,
  strikePitch: 0.3,
  strikeKnee: 0.28,
  strikeLunge: 0.19,
  /** 골반이 내려앉는 높이(미터) — 내려찍을 때 */
  strikeCrouch: 0.045,
  windupCrouch: 0.014,
  /** 왼팔(반대팔)로 균형 잡기(라디안) */
  leftArm: 0.3,
} as const;

/** 검기(반달 궤적)가 남는 시간(초) — 3D 검기가 이 값으로 사라집니다 */
export const SWING_ARC_SECONDS = 0.22;

export function easeInOut(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return clamped * clamped * (3 - 2 * clamped);
}

/**
 * 🔥 **5차 스냅 이징** — 시작이 아주 빠르고 끝에서 부드럽게 멎습니다.
 * 영상의 "keep the easing extreme": 준비 자세에서 **한 프레임 만에** 상체가 앞으로 쏠리는 느낌.
 */
export function easeOutSnap(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  const inv = 1 - clamped;
  return 1 - inv * inv * inv * inv * inv;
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
  /** 몸통 돌리기(라디안, + = 어깨가 왼쪽으로 돌아감) */
  yaw: number;
  /** 몸통 숙이기(라디안, + = 앞으로 숙임) */
  pitch: number;
  /** 검을 쥔 손목의 돌림(라디안) — 칼날이 궤적을 따라 돕니다 */
  wrist: number;
  /** 🆕 v3.17.0 — 무릎 굽힘(라디안, 사람 기준 + = 굽힘) */
  knee: number;
  /** 🆕 v3.17.0 — 골반이 내려앉는 높이(미터) */
  crouch: number;
  /** 🆕 v3.17.0 — 몸이 앞으로 실리는 거리(미터) */
  lunge: number;
  /** 🆕 v3.17.0 — 반대팔(왼팔)로 균형 잡기(라디안) */
  leftArm: number;
  /** 🆕 v3.17.0 — 검기 세기 0~1 (내려치는 순간 1 → 팔로스루에서 0) */
  arc: number;
  /** 0~1 진행 */
  phase: number;
  /** 내려치는 순간을 지났는가(한 번만 참) */
  hit: boolean;
  /** 이 주기가 끝났는가 */
  done: boolean;
}

/**
 * `elapsed` 초 동안 얼마나 진행됐는지로 팔·몸 모양을 만듭니다.
 *
 * @param elapsed 동작이 시작된 뒤 흐른 시간(초)
 * @param duration 한 주기(초) — 보통 `SWING_SECONDS[kind]`
 * @param heavy 도끼·곡괭이처럼 묵직한 동작이면 살짝 크게(몸통 회전 ↑)
 */
export function swingPose(elapsed: number, duration: number, heavy = false): SwingPose {
  const span = Math.max(0.05, duration);
  const phase = Math.min(1, Math.max(0, elapsed / span));
  const { raise, strike } = SWING_TIMING;

  /* 세 구간의 진행도 — 팔은 매끄럽게(easeInOut), 몸통은 스냅(easeOutSnap). */
  const windup = phase < raise ? easeInOut(phase / raise) : 1;
  const snap = phase <= raise ? 0 : phase < strike ? easeOutSnap((phase - raise) / (strike - raise)) : 1;
  const settle = phase <= strike ? 0 : easeInOut((phase - strike) / (1 - strike));

  let deg: number;
  let elbow: number;
  /** 0~1 — 들기 구간 진행(어깨를 벌리는 정도) */
  let lift = 0;
  /** 0~1 — 베기 구간 진행(몸 앞을 가로지르는 정도) */
  let slash = 0;
  if (phase < raise) {
    const k = windup;
    deg = SWING_DEG.rest + (SWING_DEG.up - SWING_DEG.rest) * k;
    elbow = 0.1 + 0.5 * k;
    lift = k;
  } else if (phase < strike) {
    /* 팔 궤적은 **부드러운 easeInOut** — 무게감은 아래 몸통 스냅이 만듭니다. */
    const k = easeInOut((phase - raise) / (strike - raise));
    deg = SWING_DEG.up + (SWING_DEG.down - SWING_DEG.up) * k;
    elbow = 0.6 + (0.05 - 0.6) * k;
    lift = 1 - k;
    slash = k;
  } else {
    const k = settle;
    deg = SWING_DEG.down + (SWING_DEG.rest - SWING_DEG.down) * k;
    elbow = 0.05 + 0.05 * k;
  }
  /* 어깨 벌림 — 머리 위로 **곧게** 치켜들고(벌림 작게 = 정면 내려베기),
     베는 동안 어깨가 앞으로 조금 따라갑니다. */
  const spread = heavy ? 0.26 : 0.3;
  const across = heavy ? 0.1 : 0.13;

  /* 🆕 v3.17.0 — 전신: 준비(뒤로 젖힘) → 스냅(앞으로 쏠림) → 팔로스루(제자리) */
  const heavyMul = heavy ? 1.25 : 1;
  /* 세 구간을 이어 붙이는 식: 준비 끝 = windup 값, 베기 끝 = strike 값, 팔로스루 끝 = 0. */
  const chain = (windupValue: number, strikeValue: number) =>
    windupValue * windup + (strikeValue - windupValue) * snap - strikeValue * settle;
  const yaw = chain(SWING_BODY.windupYaw, SWING_BODY.strikeYaw) * heavyMul;
  const pitch = chain(SWING_BODY.windupPitch, SWING_BODY.strikePitch) * heavyMul;
  const knee = Math.max(0, chain(SWING_BODY.windupKnee, SWING_BODY.strikeKnee));
  const crouch = Math.max(0, chain(SWING_BODY.windupCrouch, SWING_BODY.strikeCrouch));
  const lunge = chain(SWING_BODY.windupLunge, SWING_BODY.strikeLunge);
  const leftArm = -SWING_BODY.leftArm * 0.7 * windup + SWING_BODY.leftArm * snap - SWING_BODY.leftArm * 0.3 * settle;
  /* 검기는 **내려치는 순간 1** → 팔로스루에서 사라집니다. */
  const arc = Math.max(0, Math.min(1, snap - settle)) * (heavy ? 0.85 : 1);

  return {
    deg,
    abduct: spread * lift - across * slash,
    elbow,
    /* 어깨를 함께 들어 올려(으쓱) 머리 위까지 손이 올라가게 — 견갑이 처지지 않습니다. */
    shoulder: (heavy ? 0.26 : 0.34) * lift,
    yaw,
    pitch,
    wrist: slash * (heavy ? 0.3 : 0.35) - (phase >= strike ? 0.24 * settle : 0),
    knee,
    crouch,
    lunge,
    leftArm,
    arc,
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
 * 🆕 v3.17.0 — **전신 값**을 뼈/화면에 넘길 모양으로 정리합니다.
 * `knee`·`crouch`·`lunge` 는 사람 기준 의미 그대로이고, 부호는 `taerinVrm` 이 `VRM_BONE_SIGN` 으로 곱합니다.
 */
export function swingBodyRadians(pose: SwingPose): {
  spine: number;
  chestYaw: number;
  hipsYaw: number;
  knee: number;
  crouch: number;
  lunge: number;
  leftArm: number;
  arc: number;
} {
  return {
    spine: pose.pitch,
    chestYaw: pose.yaw,
    hipsYaw: pose.yaw * 0.55,
    knee: pose.knee,
    crouch: pose.crouch,
    lunge: pose.lunge,
    leftArm: pose.leftArm,
    arc: pose.arc,
  };
}

/**
 * 어깨→팔꿈치 방향(월드)을 몸의 앞(+)/뒤(-) 각도(도)로 바꿉니다.
 * 검사(E2E)가 `rightUpperArm` 이 실제로 +158° → +24° 로 움직이는지 재는 데 씁니다.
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
