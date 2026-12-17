/**
 * 🚶 v3.16.2 — **사람 보행 한 곡선** (Three 를 모르는 순수 규칙).
 *
 * 2026-12-18 권기남 님 제보(`#20902`, 폰으로 직접 찍은 걷기 영상 `6939`)
 *  - "앞다리가 뻗을 때 종아리(무릎)가 뒤로 굽지 않고 **앞·위로 꺾여 발차기하듯** 들린다."
 *  - "상체가 앞으로 실리지 않고 **뒤로 젖혀진** 느낌이다."
 *
 * ## v3.16.1 이 왜 그렇게 보였나 — **부호를 정면 사진만 보고 정했습니다**
 * VRM 뼈의 로컬 X축이 다리·몸통에서 어느 쪽을 향하는지는 파일마다 다를 수 있는데,
 * v3.16.1 은 "무릎 +각 = 굽힘", "몸통 +각 = 숙임"이라고 **추측**하고 값을 넣었습니다.
 * 실제 `.vrm`(`public/avatars/taerin-boy.vrm`·`taerin-girl.vrm`)의 rest 변환을 재어 보니
 * (`node scripts/measure-gait-axes.mjs`) 두 모델 모두 이렇게 나왔습니다.
 *
 * | 뼈 | 로컬 +X 회전 | 사람이 원하는 값 |
 * |---|---|---|
 * | `upperLeg` | 다리를 **앞으로** | 앞 = +  ✅ (맞았음) |
 * | `lowerLeg` | 정강이를 **앞으로** = 무릎 **과신전** | 굽힘(뒤) = **−** ❌ (부호가 반대였음) |
 * | `foot` | 발끝 **들기** | 들기 = + ✅ |
 * | `spine`·`chest` | 상체를 **뒤로** = 젖힘 | 숙임 = **−** ❌ (부호가 반대였음) |
 *
 * 그래서 v3.16.1 은 무릎이 **한 번도 뒤로 굽지 않고 늘 앞으로 꺾였고**(발차기),
 * 허리는 걸을수록 **뒤로 젖혀졌습니다**.
 *
 * ## v3.16.2 규칙 — 의미는 사람 기준, 부호는 `VRM_BONE_SIGN` 한 곳에서만
 * 이 파일의 각도는 **사람 기준 의미**입니다(무릎은 언제나 0 이상 = 굽힘, 척추 +는 숙임).
 * 뼈에 넣을 때는 `gaitBones()` 를 거쳐 위 표의 부호를 곱합니다. 그래서
 * **무릎이 앞으로 꺾이는 값은 구조적으로 나올 수 없습니다**(`lowerLeg` 는 0 이하만 나옴).
 *
 * 한 주기(2π) = 두 걸음:
 *   p = π/2  왼발 **뒤꿈치 닿는 순간**(가장 앞)   ·  p = π  왼발이 몸 아래(딛는 중)
 *   p = 3π/2 왼발 **발끝 떨어지는 순간**(가장 뒤)  ·  p = 0  왼발이 몸 아래(들어 앞으로)
 *
 * 각도 단위는 라디안입니다.
 */

/** 한 걸음(발 하나)의 위상 폭 — 한 주기(2π) 안에 두 걸음 */
export const GAIT_STEP = Math.PI;

/**
 * 🧭 VRM 뼈 로컬 X축 **실측 부호** (2026-12-18, `scripts/measure-gait-axes.mjs` — 남·여 동일)
 * 값은 "로컬 +X 회전이 사람 기준 어느 쪽인가"입니다.
 */
export const VRM_BONE_SIGN = {
  /** `upperLeg` — +X 는 다리를 **앞으로** → 앞으로 들 때 + */
  upperLeg: 1,
  /** `lowerLeg` — +X 는 정강이를 **앞으로**(무릎 과신전) → 굽힐 때 − */
  lowerLeg: -1,
  /** `foot` — +X 는 발끝 **들기** → 들 때 + */
  foot: 1,
  /** `spine`·`chest` — +X 는 상체를 **뒤로**(젖힘) → 숙일 때 − */
  torso: -1,
} as const;

/** 보행 자세 한 순간의 뼈 각도 — **사람 기준 의미**(라디안) */
export interface GaitPose {
  /** 넓적다리(고관절) — + 앞 */
  thighL: number;
  thighR: number;
  /** 무릎 굽힘 — **언제나 0 이상**(+ 굽힘 = 뒤꿈치가 엉덩이 쪽) */
  kneeL: number;
  kneeR: number;
  /** 발목 — + 발끝 들기 */
  ankleL: number;
  ankleR: number;
  /** 어깨 앞뒤 — + 앞 */
  armL: number;
  armR: number;
  /** 팔꿈치 굽힘 — **언제나 0 이상**(+ 굽힘) */
  elbowL: number;
  elbowR: number;
  /** 골반 위아래(발밑 기준 m, - 내려앉음) */
  hipsY: number;
  /** 골반 좌우 기울기 */
  hipsRoll: number;
  /** 골반 비틀기 */
  hipsYaw: number;
  /** 가슴(어깨) 비틀기 — 골반과 반대 */
  chestYaw: number;
  /** 몸통 앞으로 숙임 — **+ 앞** (뒤로 젖히는 값은 나오지 않음) */
  spinePitch: number;
  /** 어깨 들썩임(걸음마다 반대) */
  shoulderLift: number;
}

/** `gaitBones()` 가 돌려주는 **뼈 로컬 각도**(부호를 이미 곱한 값) */
export interface GaitBoneAngles {
  upperLegL: number;
  upperLegR: number;
  /** 0 이하만 나옵니다 — 앞으로 꺾이면 과신전 */
  lowerLegL: number;
  lowerLegR: number;
  footL: number;
  footR: number;
  spine: number;
  chest: number;
}

const RAD = Math.PI / 180;
const TWO_PI = Math.PI * 2;

/** 위상 차를 -π~π 로 접습니다 */
function wrapDelta(a: number, b: number): number {
  let d = (a - b) % TWO_PI;
  if (d < -Math.PI) d += TWO_PI;
  if (d > Math.PI) d -= TWO_PI;
  return d;
}

/** 위상 `p` 에서 `center` 를 중심으로 반폭 `half` 인 부드러운 마루(0~1) — 주기 함수 */
function lobe(p: number, center: number, half: number): number {
  const d = Math.abs(wrapDelta(p, center));
  if (d >= half) return 0;
  return 0.5 * (1 + Math.cos((Math.PI * d) / half));
}

/** 걷는 속도에 따른 보폭·팔 흔들기 크기 — 빠를수록 크게 (0.55~1.15) */
export function gaitAmplitude(weight: number): number {
  const w = Math.min(1, Math.max(0, weight));
  return 0.62 + 0.5 * w;
}

/** 뒤로 차는 다리(딛는 구간)의 살짝 굽힘 — 체중이 실릴 때 무릎이 조금 꺾입니다 */
const KNEE_STANCE_AMP = 0.2;
/** 발이 떠서 앞으로 넘어오는 구간의 굽힘 — 사람의 스윙 무릎(≈41°) */
const KNEE_SWING_AMP = 0.70;
/** 무릎은 **완전히 펴지지 않습니다**(사람도 서 있을 때 2~3° 굽어 있습니다) */
const KNEE_BASE = 0.04;

/**
 * 무릎 곡선 — 발끝을 떼고 나서(뒤) 가장 크게 굽혔다가, 몸 아래를 지나며 펴지고,
 * 뒤꿈치가 닿는 순간에는 거의 펴집니다. 무릎 **최대 굽힘은 발끝을 뗀 직후**입니다
 * (스윙 한복판으로 미루면 다리를 높이 치켜들어 행진처럼 보입니다).
 */
function kneeBend(phase: number): number {
  const swing = lobe(phase, 6.0, 1.5); // 몸 아래를 지나기 직전 — 뒤꿈치가 엉덩이 쪽으로
  const stance = lobe(phase, 2.05, 0.95); // 뒤꿈치가 닿은 직후의 충격 흡수
  return KNEE_BASE + swing * KNEE_SWING_AMP + stance * KNEE_STANCE_AMP;
}

/**
 * 한 순간의 보행 자세(사람 기준).
 *
 * @param phase  0~2π (왼다리 위상) — 화면은 **걸은 거리**로 위상을 쌓습니다
 * @param weight 0(서 있음)~1(완전히 걷는 중)
 */
export function gaitPose(phase: number, weight = 1): GaitPose {
  const w = Math.min(1, Math.max(0, weight));
  const amp = gaitAmplitude(w) * w;
  const p = phase % TWO_PI;
  const half = p + Math.PI;

  /** 넓적다리 — 앞으로 25°, 뒤로 20° (사람 걸음의 앞뒤 비대칭, 보폭과 맞춘 값) */
  const thigh = (x: number): number => {
    const s = Math.sin(x);
    return (s >= 0 ? s * 0.42 : s * 0.335) * amp;
  };
  /**
   * 발목 — 스윙 중간에 발끝을 들어 바닥에 끌리지 않게, 발끝을 떼고 차는 순간엔
   * 발끝이 아래로(뒤꿈치가 들림). 뒤꿈치가 닿는 순간에는 살짝만 들려 있습니다.
   */
  const ankle = (x: number): number => Math.cos(x - 0.6) * 0.17 * amp;
  /** 팔 — 다리와 반대(왼다리가 나가면 왼팔은 뒤로) — 사람 걸음의 25° 안팎 */
  const arm = (x: number): number => -Math.sin(x) * 0.4 * amp;
  /** 팔꿈치 — 팔이 앞으로 나갈수록 조금 더 굽습니다(사람의 팔은 일자가 아님, 늘 5° 이상 굽음) */
  const elbow = (x: number): number => (0.21 - Math.sin(x) * 0.13) * amp;

  return {
    thighL: thigh(p),
    thighR: thigh(half),
    kneeL: kneeBend(p) * amp,
    kneeR: kneeBend(half) * amp,
    ankleL: ankle(p),
    ankleR: ankle(half),
    armL: arm(p),
    armR: arm(half),
    elbowL: elbow(p),
    elbowR: elbow(half),
    /* 두 걸음마다 한 번 내려앉습니다(위상의 두 배) — 뒤꿈치가 닿을 때 가장 낮습니다 */
    hipsY: -(1 - Math.cos(p * 2)) * 0.011 * amp,
    /* 좌우 체중 이동 — 한 걸음에 한 번 */
    hipsRoll: Math.sin(p) * 0.045 * amp,
    /* 골반 비틀기 — 다리와 같은 쪽이 앞으로 */
    hipsYaw: Math.sin(p) * 0.085 * amp,
    /* 어깨는 골반과 반대로 */
    chestYaw: -Math.sin(p) * 0.11 * amp,
    /* 🧍 몸통은 **아주 살짝 앞으로**(2~3°) — 뒤로 젖히면 넘어질 듯 보입니다 */
    spinePitch: (0.05 + Math.abs(Math.sin(p)) * 0.006) * w,
    shoulderLift: Math.cos(p) * 0.02 * amp,
  };
}

/**
 * 🧭 사람 기준 자세 → **뼈 로컬 각도**.
 * 부호를 여기 한 곳에서만 곱하므로, 무릎(`lowerLeg`)은 **0 이하**,
 * 몸통(`spine`·`chest`)도 **0 이하**(= 뒤로 젖힘 없음)만 나옵니다.
 */
export function gaitBones(pose: GaitPose): GaitBoneAngles {
  return {
    upperLegL: pose.thighL * VRM_BONE_SIGN.upperLeg,
    upperLegR: pose.thighR * VRM_BONE_SIGN.upperLeg,
    lowerLegL: Math.max(0, pose.kneeL) * VRM_BONE_SIGN.lowerLeg,
    lowerLegR: Math.max(0, pose.kneeR) * VRM_BONE_SIGN.lowerLeg,
    footL: pose.ankleL * VRM_BONE_SIGN.foot,
    footR: pose.ankleR * VRM_BONE_SIGN.foot,
    spine: pose.spinePitch * VRM_BONE_SIGN.torso,
    chest: pose.spinePitch * 0.45 * VRM_BONE_SIGN.torso,
  };
}

/** 서 있을 때(대기) — 아주 작은 호흡·무게 이동 (로봇처럼 얼어붙지 않게) */
export function idlePose(seconds: number, weight = 1): { hipsY: number; chestPitch: number; hipsRoll: number } {
  const breathe = Math.sin(seconds * 1.5);
  const sway = Math.sin(seconds * 0.6);
  return {
    hipsY: breathe * 0.004 * weight,
    chestPitch: breathe * 0.012,
    hipsRoll: sway * 0.006 * weight,
  };
}

/** 각도(도)를 라디안으로 — 바깥에서 읽기 쉽게 남겨 둡니다 */
export function deg(value: number): number {
  return value * RAD;
}
