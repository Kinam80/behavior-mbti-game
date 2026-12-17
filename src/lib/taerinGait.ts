/**
 * 🚶 v3.16.1 — **자연스러운 보행 한 곡선** (Three 를 모르는 순수 규칙).
 *
 * 2026-12-17 권기남 님 제보(`#20880`)
 *  - "걸을 때라든지, 마을에서 걸을 때도 그렇고 항상 걷는 거라든지, 꼭 로보트가 걷는 느낌인데
 *     뼈대를 좀 더 자연스럽게 만들어 달라."
 *
 * ## 예전에 왜 로봇처럼 보였나
 * - 다리는 `sin(phase)` 하나로 **일자로** 앞뒤만 흔들었고, 무릎은 뒤로 갈 때만 살짝 접혔습니다.
 * - 팔은 어깨만 흔들고 **팔꿈치가 펴진 채** 굳어 있었습니다.
 * - 골반·어깨가 한 덩어리로 같이 돌아 **체중 이동·교차 회전**이 없었고,
 *   걷다 멈추면 `walking = false` 로 **뚝** 서 버렸습니다.
 *
 * ## 지금 규칙 (한 주기 = 두 걸음)
 * 1. **무릎** — 발을 앞으로 내디딜 때(스윙 구간) 크게 굽혔다가 내디디며 펴지고,
 *    뒤로 차는 다리는 살짝만 굽습니다(사람의 무릎 곡선 = 두 번 접히는 곡선).
 * 2. **발목** — 뒤꿈치가 들리고 발끝이 떨어지는 각을 무릎과 반대로 겁니다.
 * 3. **팔꿈치** — 팔이 앞으로 나갈수록 조금 더 굽고, 뒤로 갈수록 펴집니다(걷기 기본 굽힘 12°).
 * 4. **골반** — 두 걸음마다 한 번 위아래로 살짝 내려앉고(바운스), 좌우로 기웁니다(체중 이동),
 *    어깨(spine·chest)는 골반과 **반대로** 비틀립니다.
 * 5. **시작·정지** — `weight`(0~1)로 부드럽게 섞습니다. 화면은 `weight` 를 지수 감쇠로 넘기므로
 *    멈출 때 로봇처럼 뚝 끊기지 않고 대기 자세로 돌아갑니다.
 *
 * 각도 단위는 라디안이고, 부호 규칙은 `taerinVrm.ts` 의 다리·팔 뼈 회전과 같습니다
 * (다리 + 앞으로 들기 / 팔은 몸의 좌우축 기준 + 앞으로 들기).
 */

/** 한 걸음(발 하나)의 위상 폭 — 한 주기(2π) 안에 두 걸음 */
export const GAIT_STEP = Math.PI;

/** 보행 자세 한 순간의 뼈 각도(라디안) */
export interface GaitPose {
  /** 넓적다리(고관절) 앞뒤 — + 앞 */
  thighL: number;
  thighR: number;
  /** 무릎 굽힘 — + 굽힘(뒤꿈치가 엉덩이 쪽) */
  kneeL: number;
  kneeR: number;
  /** 발목 — + 발끝 들기 */
  ankleL: number;
  ankleR: number;
  /** 어깨 앞뒤 — + 앞 */
  armL: number;
  armR: number;
  /** 팔꿈치 굽힘 — + 굽힘 */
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
  /** 몸통 앞으로 숙임 */
  spinePitch: number;
  /** 어깨 들썩임(걸음마다 반대) */
  shoulderLift: number;
}

const RAD = Math.PI / 180;

/** 걷는 속도에 따른 보폭·팔 흔들기 크기 — 빠를수록 크게 (0.55~1.15) */
export function gaitAmplitude(weight: number): number {
  const w = Math.min(1, Math.max(0, weight));
  return 0.62 + 0.5 * w;
}

/** 무릎 곡선 — 스윙(발이 떠 있는) 구간에서 크게, 딛는 구간에서는 거의 펴짐 */
function kneeBend(phase: number): number {
  /* phase 0 = 그 다리가 가장 앞.  π/2 = 딛고 서서 몸을 지나감. π = 가장 뒤. 3π/2 = 들어 올려 앞으로 */
  const swing = Math.sin(phase - Math.PI / 2); // -1(앞) → +1(뒤)
  const lift = Math.max(0, -swing); // 앞으로 내디딜 때(스윙) 1
  const carry = Math.max(0, swing); // 뒤로 차 있을 때 1
  return 0.03 + lift * 0.72 + carry * 0.16;
}

/**
 * 한 순간의 보행 자세.
 *
 * @param phase  0~2π (왼다리 위상) — 화면은 이동 거리로 위상을 쌓습니다
 * @param weight 0(서 있음)~1(완전히 걷는 중)
 */
export function gaitPose(phase: number, weight = 1): GaitPose {
  const w = Math.min(1, Math.max(0, weight));
  const amp = gaitAmplitude(w) * w;
  const p = phase % (Math.PI * 2);
  const half = p + Math.PI;

  /** 넓적다리 — 앞으로 26°, 뒤로 20° (사람 걸음의 앞뒤 비대칭) */
  const thigh = (x: number): number => {
    const s = Math.sin(x);
    return (s >= 0 ? s * 0.46 : s * 0.35) * amp;
  };
  /** 발목 — 딛는 순간 발끝 들기, 뒤로 차면 발끝이 떨어짐 */
  const ankle = (x: number): number => Math.sin(x + Math.PI * 0.55) * 0.16 * amp;
  /** 팔 — 다리와 반대(왼다리 앞 → 오른팔 앞) */
  const arm = (x: number): number => -Math.sin(x) * 0.34 * amp;

  return {
    thighL: thigh(p),
    thighR: thigh(half),
    kneeL: kneeBend(p) * amp,
    kneeR: kneeBend(half) * amp,
    ankleL: ankle(p),
    ankleR: ankle(half),
    armL: arm(p),
    armR: arm(half),
    /* 팔꿈치 — 뒤로 갈수록 펴지고 앞으로 나가면 조금 더 굽습니다(기본 10° 는 항상) */
    elbowL: (0.18 - arm(p) * 0.45) * amp + 0.05 * w,
    elbowR: (0.18 - arm(half) * 0.45) * amp + 0.05 * w,
    /* 두 걸음마다 한 번 내려앉습니다(위상의 두 배) */
    hipsY: -Math.abs(Math.sin(p)) * 0.022 * amp + 0.01 * amp,
    /* 좌우 체중 이동 — 한 걸음에 한 번 */
    hipsRoll: Math.sin(p) * 0.05 * amp,
    /* 골반 비틀기 — 다리와 같은 쪽이 앞으로 */
    hipsYaw: Math.sin(p) * 0.1 * amp,
    /* 어깨는 골반과 반대로 */
    chestYaw: -Math.sin(p) * 0.13 * amp,
    /* 살짝 앞으로 숙임 + 걸음마다 미세하게 */
    spinePitch: 0.035 * w + Math.abs(Math.sin(p)) * 0.012 * amp,
    shoulderLift: Math.cos(p) * 0.03 * amp,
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
