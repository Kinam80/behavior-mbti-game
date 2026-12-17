/**
 * 🛡️ 태린이 마을 3단계 — 3D 방어선·몬스터 웨이브 엔진.
 *
 * 마을(`taerinWorld.ts`)에 얹는 **한 겹**입니다. 외부 모델(.glb) 없이 기본 도형만 씁니다.
 *
 * - 몬스터 12종: 그림자 슬라임·어둠 박쥐·가시 멧돼지·유령 늑대·돌 골렘·포자 버섯·
 *   고철 로봇·불꽃 임프·수정 게·그림자 기사·폭풍 정령·검은 수호자 — 각자 도형 조합.
 * - 방어선 3종(경찰 초소·특공대·포탑)은 **단계마다 모습이 달라지고**, 사거리 안의 몬스터를
 *   실제로 **조준 → 발사(포탄이 날아감) → 명중(불꽃·튕김·흔들림)** 합니다.
 * - 쓰러진 몬스터는 옆으로 넘어져 작아지며 사라지고, 그 자리에서 **검은별 빛이 튀었다가
 *   플레이어 몸으로 빨려 들어갑니다**(드롭 흡수).
 * - 플레이어가 칼을 휘두르면(`hitFromPlayer`) 앞쪽 3.6m 안의 몬스터를 벱니다.
 *
 * 규칙: `docs/TAERIN_WORLD_CHECKLIST.md` 0번 — 새 기능은 UI 글자로 끝내지 않고
 *       아바타·NPC의 실제 3D 동작까지 구현합니다.
 */

import * as THREE from "three";
import { ball, blobShadow, box, cone, cyl, mergeParts, part } from "./taerinWorldArt";
import type { DefenseLevels, WaveMonster } from "./taerinDefense";
import {
  BOSS_KILL_WEIGHT,
  COMBAT,
  hpRatio,
  monsterMaxHp,
  monsterRawDamage,
} from "./taerinCombat";
import { createHpBarSprite, makeEmojiSprite, type HpBar } from "./taerinCombat3D";

/** 방어선이 서는 자리 — 몬스터는 z 가 커지는 쪽(마을 안)으로 걸어옵니다. */
export const DEFENDER_SPOTS: Record<keyof DefenseLevels, { x: number; z: number }> = {
  police: { x: -7.4, z: -4.0 },
  swat: { x: 7.4, z: -1.0 },
  turret: { x: -6.6, z: 2.5 },
};

/**
 * 🌑 **외곽 침공**(v3.5.0) — 몬스터는 마을 밖 세 곳에서 무리를 지어 걸어 들어옵니다.
 * 2026-12-13 사용자 피드백: "웨이브 때 마을 밖 외곽에서 몬스터가 무리를 지어 걸어 들어오게".
 * 예전에는 한 줄(z=-15)에서만 나타났습니다.
 */
export const WAVE_SPAWN_Z = -24;
export const WAVE_SPAWN_GROUPS: { x: number; z: number }[] = [
  { x: -9.5, z: -23 },
  { x: 0.5, z: -26 },
  { x: 9.5, z: -22.5 },
];
/** 무리 사이 도착 간격(초) — 한꺼번에 뭉치지 않고 줄지어 들어옵니다 */
export const WAVE_GROUP_GAP = 0.9;
/** 여기까지 밀고 들어오면 '돌파' — 마을 안으로 지나가 버립니다 */
export const WAVE_BREACH_Z = 11.5;
/** 플레이어 칼이 닿는 거리 */
export const PLAYER_REACH = 3.6;

export type DefenseEvent =
  | { kind: "kill"; by: "player" | "defense" | "hero"; name: string; x: number; z: number; boss: boolean }
  | { kind: "loot"; x: number; z: number }
  | { kind: "breach"; name: string }
  /** ⚔️ 한 대 맞았을 때 — 화면이 떠오르는 데미지 숫자를 띄웁니다(타격감) */
  | {
      kind: "damage";
      by: "player" | "defense" | "hero";
      name: string;
      damage: number;
      crit: boolean;
      hp: number;
      maxHp: number;
      boss: boolean;
      x: number;
      z: number;
    }
  /** 💔 몬스터가 나를 때렸을 때 — 갑옷 감소는 화면(내 HP)이 계산합니다 */
  | { kind: "hurt"; name: string; amount: number; boss: boolean; x: number; z: number }
  | { kind: "wave-end"; kills: number; defenseKills: number; leaked: number; total: number };

export interface DefenseLayer {
  group: THREE.Group;
  setLevels: (levels: DefenseLevels) => void;
  startWave: (
    monsters: WaveMonster[],
    waveNumber: number,
    allyPoliceLevel?: number,
    /** 🆕 v3.17.0 — 무리가 나타나는 자리(없으면 외곽 3곳). 소굴 토벌은 플레이어 앞으로. */
    spawn?: { x?: number; z?: number },
  ) => void;
  stopWave: () => void;
  active: () => boolean;
  kills: () => number;
  alive: () => number;
  total: () => number;
  /** 아바타가 칼을 휘두를 때 — 벤 마릿수(쓰러진 수)를 돌려줍니다. */
  hitFromPlayer: (x: number, z: number, heading: number, atk: number, crit?: boolean) => number;
  /** 💔 기절·무적 동안에는 몬스터가 때리지 않습니다 */
  setVulnerable: (on: boolean) => void;
  /**
   * 🦸 히어로 필살기 — (x, z) 반경 안의 몬스터를 모두 때립니다.
   * 방어선·칼과 구분해 `by: "hero"` 로 알리고, 쓰러뜨린 수를 돌려줍니다.
   */
  strikeArea: (x: number, z: number, radius: number, amount: number, by?: "hero" | "player") => number;
  /**
   * ⚔️ v3.17.0 — **소굴 토벌 전용 타격** — 보는 방향과 상관없이 `reach` 안에서 **가장 가까운** 몬스터를 벱니다.
   * (소굴 우두머리는 걸어서 다가가야만 닿던 3.6m 대신, 토벌 버튼은 조금 더 멀리서도 맞게 해
   *  "기다리기만 하는" 일을 없앴습니다. 처치는 `by: "player"` 로 세어 보상에 들어갑니다.)
   */
  strikeNearest: (
    x: number,
    z: number,
    reach: number,
    amount: number,
    crit?: boolean,
  ) => { hit: boolean; killed: boolean; name: string; x: number; z: number; hp: number; maxHp: number; boss: boolean } | null;
  frame: (dt: number, player: { x: number; z: number }) => void;
  /** 지금 살아 있는 몬스터 자리 — 화면(미니맵)·테스트가 씁니다 */
  spots: () => { x: number; z: number; hp: number; maxHp: number; boss: boolean; name: string }[];
  /** 지금 서 있는 방어 유닛(경찰·특공대·포탑) 자리 — 교전 여부를 검사합니다 */
  defenders: () => { x: number; z: number; kind: keyof DefenseLevels; level: number }[];
  dispose: () => void;
}

/* ------------------------------------------------------------------ *
 * 몬스터 12종 로폴리
 * ------------------------------------------------------------------ */

const DARK = "#4a3f5e";
const DARKER = "#2f2840";
const SHADOW = "#221c30";
const GLOW = "#b98bff";

/** 몬스터 도형 — `look` 이름으로 12종 */
export function buildWaveMonster(look: string): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  group.userData.body = body;

  switch (look) {
    case "slime": {
      body.add(
        mergeParts(
          [
            ball(0.62, "#7a5fb8", { y: 0.5, sy: 0.78 }),
            ball(0.2, "#a98cff", { y: 0.62, x: -0.2, z: 0.46, sx: 0.7, sy: 0.5 }),
            ball(0.2, "#a98cff", { y: 0.62, x: 0.2, z: 0.46, sx: 0.7, sy: 0.5 }),
          ],
          { flat: true },
        ),
      );
      body.add(
        mergeParts([
          ball(0.1, "#ffe066", { y: 0.6, x: -0.2, z: 0.58 }),
          ball(0.1, "#ffe066", { y: 0.6, x: 0.2, z: 0.58 }),
          ball(0.05, SHADOW, { y: 0.6, x: -0.2, z: 0.65 }),
          ball(0.05, SHADOW, { y: 0.6, x: 0.2, z: 0.65 }),
        ]),
      );
      break;
    }
    case "bat": {
      body.add(
        mergeParts(
          [
            ball(0.34, DARK, { y: 1.0 }),
            cone(0.14, 0.34, DARK, { y: 1.3, x: -0.16 }),
            cone(0.14, 0.34, DARK, { y: 1.3, x: 0.16 }),
            part(new THREE.ConeGeometry(0.52, 0.1, 3), "#5b4d78", { x: -0.62, y: 1.06, rz: Math.PI / 2 }),
            part(new THREE.ConeGeometry(0.52, 0.1, 3), "#5b4d78", { x: 0.62, y: 1.06, rz: -Math.PI / 2 }),
          ],
          { flat: true },
        ),
      );
      body.add(mergeParts([
        ball(0.07, "#ffd166", { y: 1.04, x: -0.11, z: 0.3 }),
        ball(0.07, "#ffd166", { y: 1.04, x: 0.11, z: 0.3 }),
      ]));
      break;
    }
    case "boar": {
      body.add(
        mergeParts(
          [
            box(0.78, 0.6, 1.1, DARKER, { y: 0.66 }),
            box(0.5, 0.46, 0.44, DARK, { y: 0.72, z: 0.62 }),
            cone(0.075, 0.26, "#e8dfc8", { x: -0.18, y: 0.6, z: 0.86, rx: 0.5 }),
            cone(0.075, 0.26, "#e8dfc8", { x: 0.18, y: 0.6, z: 0.86, rx: 0.5 }),
            box(0.16, 0.22, 0.16, DARK, { x: -0.28, y: 0.22, z: 0.34 }),
            box(0.16, 0.22, 0.16, DARK, { x: 0.28, y: 0.22, z: 0.34 }),
            box(0.16, 0.22, 0.16, DARK, { x: -0.28, y: 0.22, z: -0.36 }),
            box(0.16, 0.22, 0.16, DARK, { x: 0.28, y: 0.22, z: -0.36 }),
          ],
          { flat: true },
        ),
      );
      // 가시 — 등 위로 뾰족하게
      body.add(
        mergeParts([
          cone(0.12, 0.34, "#8e6bb5", { y: 1.0, z: 0.2 }),
          cone(0.12, 0.34, "#8e6bb5", { y: 1.0, z: -0.1 }),
          cone(0.1, 0.28, "#8e6bb5", { y: 0.98, z: -0.4 }),
        ]),
      );
      break;
    }
    case "wolf": {
      body.add(
        mergeParts(
          [
            box(0.5, 0.5, 1.0, "#4a4f63", { y: 0.66 }),
            box(0.44, 0.42, 0.42, "#5b6076", { y: 0.82, z: 0.58 }),
            cone(0.12, 0.28, "#5b6076", { y: 1.08, x: -0.14, z: 0.54 }),
            cone(0.12, 0.28, "#5b6076", { y: 1.08, x: 0.14, z: 0.54 }),
            cone(0.14, 0.5, "#4a4f63", { y: 0.82, z: -0.62, rx: -0.7 }),
            box(0.14, 0.3, 0.14, "#3c4152", { x: -0.2, y: 0.22, z: 0.3 }),
            box(0.14, 0.3, 0.14, "#3c4152", { x: 0.2, y: 0.22, z: 0.3 }),
            box(0.14, 0.3, 0.14, "#3c4152", { x: -0.2, y: 0.22, z: -0.34 }),
            box(0.14, 0.3, 0.14, "#3c4152", { x: 0.2, y: 0.22, z: -0.34 }),
          ],
          { flat: true },
        ),
      );
      body.add(mergeParts([
        ball(0.055, "#9ef0ff", { y: 0.86, x: -0.11, z: 0.78 }),
        ball(0.055, "#9ef0ff", { y: 0.86, x: 0.11, z: 0.78 }),
      ]));
      break;
    }
    case "golem": {
      body.add(
        mergeParts(
          [
            box(0.9, 0.86, 0.7, "#5b5570", { y: 0.78 }),
            box(0.58, 0.52, 0.52, "#6d6684", { y: 1.42 }),
            box(0.26, 0.26, 0.26, "#47415a", { y: 0.32, x: -0.38 }),
            box(0.26, 0.26, 0.26, "#47415a", { y: 0.32, x: 0.38 }),
            box(0.22, 0.64, 0.22, "#514a68", { y: 0.9, x: -0.6 }),
            box(0.22, 0.64, 0.22, "#514a68", { y: 0.9, x: 0.6 }),
            box(0.2, 0.2, 0.2, GLOW, { y: 1.5, x: -0.14, z: 0.28 }),
            box(0.2, 0.2, 0.2, GLOW, { y: 1.5, x: 0.14, z: 0.28 }),
          ],
          { flat: true },
        ),
      );
      break;
    }
    case "mushroom": {
      body.add(
        mergeParts(
          [
            cyl(0.22, 0.28, 0.5, "#e8dcc8", { y: 0.3 }),
            part(new THREE.SphereGeometry(0.56, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), "#8e4b6e", { y: 0.62 }),
            ball(0.1, "#ffd9e8", { y: 0.86, x: -0.2, z: 0.24 }),
            ball(0.08, "#ffd9e8", { y: 0.9, x: 0.22, z: 0.12 }),
            ball(0.08, "#ffd9e8", { y: 0.78, x: 0.02, z: -0.32 }),
          ],
          { flat: true },
        ),
      );
      body.add(mergeParts([
        ball(0.06, SHADOW, { y: 0.4, x: -0.11, z: 0.24 }),
        ball(0.06, SHADOW, { y: 0.4, x: 0.11, z: 0.24 }),
      ]));
      break;
    }
    case "robot": {
      body.add(
        mergeParts(
          [
            box(0.62, 0.66, 0.46, "#5d6472", { y: 0.72 }),
            box(0.44, 0.36, 0.4, "#767f90", { y: 1.26 }),
            cyl(0.03, 0.03, 0.24, "#9aa4b4", { y: 1.54 }),
            ball(0.08, "#ff6b6b", { y: 1.68 }),
            box(0.14, 0.4, 0.14, "#4b525e", { y: 0.74, x: -0.4 }),
            box(0.14, 0.4, 0.14, "#4b525e", { y: 0.74, x: 0.4 }),
            box(0.18, 0.2, 0.18, "#3f4550", { x: -0.22, y: 0.24, z: 0.06 }),
            box(0.18, 0.2, 0.18, "#3f4550", { x: 0.22, y: 0.24, z: 0.06 }),
          ],
          { flat: true },
        ),
      );
      body.add(mergeParts([
        box(0.16, 0.06, 0.02, "#9ef0ff", { y: 1.3, x: -0.1, z: 0.21 }),
        box(0.16, 0.06, 0.02, "#9ef0ff", { y: 1.3, x: 0.1, z: 0.21 }),
      ]));
      break;
    }
    case "imp": {
      body.add(
        mergeParts(
          [
            ball(0.36, "#b5503f", { y: 0.7, sy: 0.95 }),
            cone(0.1, 0.24, "#3a2a2a", { y: 1.02, x: -0.16, rz: 0.4 }),
            cone(0.1, 0.24, "#3a2a2a", { y: 1.02, x: 0.16, rz: -0.4 }),
            cone(0.16, 0.4, "#ff8a3d", { y: 1.24, rz: 0.1 }),
            box(0.12, 0.26, 0.12, "#8c3a2c", { x: -0.16, y: 0.16 }),
            box(0.12, 0.26, 0.12, "#8c3a2c", { x: 0.16, y: 0.16 }),
          ],
          { flat: true },
        ),
      );
      body.add(mergeParts([
        ball(0.065, "#ffe066", { y: 0.78, x: -0.12, z: 0.3 }),
        ball(0.065, "#ffe066", { y: 0.78, x: 0.12, z: 0.3 }),
      ]));
      break;
    }
    case "crab": {
      body.add(
        mergeParts(
          [
            ball(0.5, "#8a4a6b", { y: 0.5, sx: 1.2, sy: 0.62 }),
            box(0.26, 0.2, 0.26, "#b06a8c", { x: -0.56, y: 0.52, z: 0.3, rz: 0.4 }),
            box(0.26, 0.2, 0.26, "#b06a8c", { x: 0.56, y: 0.52, z: 0.3, rz: -0.4 }),
            cone(0.1, 0.24, "#64e0ff", { x: -0.24, y: 0.86, z: -0.1, rz: 0.3 }),
            cone(0.1, 0.24, "#64e0ff", { x: 0.24, y: 0.86, z: -0.1, rz: -0.3 }),
            box(0.1, 0.32, 0.1, "#6b3a52", { x: -0.44, y: 0.16, z: 0.1, rz: 0.4 }),
            box(0.1, 0.32, 0.1, "#6b3a52", { x: 0.44, y: 0.16, z: 0.1, rz: -0.4 }),
          ],
          { flat: true },
        ),
      );
      break;
    }
    case "knight": {
      body.add(
        mergeParts(
          [
            box(0.62, 0.8, 0.44, "#3b3550", { y: 0.9 }),
            box(0.46, 0.4, 0.4, "#4c4566", { y: 1.44 }),
            box(0.5, 0.1, 0.1, "#7d6fa0", { y: 1.66 }),
            box(0.46, 0.34, 0.06, "#5a5178", { y: 1.44, z: 0.21 }),
            box(0.14, 0.36, 0.14, "#332e46", { x: -0.18, y: 0.3, z: 0.04 }),
            box(0.14, 0.36, 0.14, "#332e46", { x: 0.18, y: 0.3, z: 0.04 }),
            box(0.04, 0.86, 0.1, "#cfd6e2", { x: 0.44, y: 1.06, rz: -0.12 }),
          ],
          { flat: true },
        ),
      );
      body.add(mergeParts([
        box(0.06, 0.05, 0.02, "#ff5c7a", { y: 1.46, x: -0.1, z: 0.22 }),
        box(0.06, 0.05, 0.02, "#ff5c7a", { y: 1.46, x: 0.1, z: 0.22 }),
      ]));
      break;
    }
    case "spark": {
      const core = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.42, 1),
        new THREE.MeshBasicMaterial({ color: "#ffe066" }),
      );
      core.position.y = 1.1;
      body.add(core);
      body.userData.core = core;
      body.add(
        mergeParts([
          cone(0.14, 0.46, "#fff3a8", { y: 1.1, x: -0.52, rz: 0.9 }),
          cone(0.14, 0.46, "#fff3a8", { y: 1.1, x: 0.52, rz: -0.9 }),
          cone(0.1, 0.36, "#fff3a8", { y: 1.48, rz: 0.1 }),
        ]),
      );
      break;
    }
    default: {
      // black-guardian — 우두머리
      body.add(
        mergeParts(
          [
            box(0.8, 1.0, 0.56, "#2b2438", { y: 1.0 }),
            box(0.56, 0.46, 0.5, "#3d3352", { y: 1.72 }),
            box(0.9, 0.12, 0.12, "#8b78b8", { y: 1.94 }),
            box(0.18, 0.5, 0.18, "#241f30", { x: -0.26, y: 0.3, z: 0.06 }),
            box(0.18, 0.5, 0.18, "#241f30", { x: 0.26, y: 0.3, z: 0.06 }),
            cyl(0.34, 0.34, 0.08, "#6a5790", { x: -0.62, y: 1.1, rz: Math.PI / 2 }),
            cone(0.3, 0.34, "#6a5790", { x: 0.66, y: 1.5, rz: -0.2 }),
          ],
          { flat: true },
        ),
      );
      body.add(mergeParts([
        ball(0.09, "#ff5c7a", { y: 1.74, x: -0.12, z: 0.26 }),
        ball(0.09, "#ff5c7a", { y: 1.74, x: 0.12, z: 0.26 }),
      ]));
      break;
    }
  }

  group.add(blobShadow(0.52, 0.55));
  group.userData.look = look;
  return group;
}

/* ------------------------------------------------------------------ *
 * 방어선 3종 (단계마다 모습이 달라집니다)
 * ------------------------------------------------------------------ */

const UNIFORM = "#3f5d9c";
const UNIFORM_DARK = "#2f4677";
const SKIN = "#f0c9a6";
const STEEL = "#c8d0da";

export function buildPoliceFigure(x: number): THREE.Group {
  const figure = new THREE.Group();
  figure.add(
    mergeParts(
      [
        cyl(0.15, 0.19, 0.5, UNIFORM, { y: 0.74 }),
        box(0.24, 0.26, 0.2, UNIFORM_DARK, { y: 1.02 }),
        ball(0.19, SKIN, { y: 1.3 }),
        cyl(0.2, 0.21, 0.1, UNIFORM_DARK, { y: 1.44 }),
        box(0.22, 0.05, 0.16, "#1e2436", { y: 1.4, z: 0.12 }),
        box(0.1, 0.34, 0.1, UNIFORM_DARK, { x: -0.1, y: 0.24 }),
        box(0.1, 0.34, 0.1, UNIFORM_DARK, { x: 0.1, y: 0.24 }),
        box(0.4, 0.08, 0.08, "#2a3350", { y: 0.94, z: 0.02 }),
      ],
      { flat: true },
    ),
  );
  const arm = new THREE.Group();
  arm.position.set(0.2, 1.0, 0.06);
  arm.add(
    mergeParts(
      [
        box(0.1, 0.3, 0.1, UNIFORM, { y: -0.1 }),
        box(0.07, 0.07, 0.34, "#242a38", { y: -0.24, z: 0.16 }),
        box(0.1, 0.1, 0.06, "#d9b44a", { y: -0.24, z: 0.0 }),
      ],
      { flat: true },
    ),
  );
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, -0.24, 0.35);
  arm.add(muzzle);
  figure.add(arm);
  figure.userData.arm = arm;
  figure.userData.muzzle = muzzle;
  figure.position.x = x;
  return figure;
}

function swatFigure(x: number): THREE.Group {
  const figure = new THREE.Group();
  figure.add(
    mergeParts(
      [
        cyl(0.18, 0.22, 0.56, "#2f3a4a", { y: 0.8 }),
        box(0.34, 0.3, 0.26, "#3a4758", { y: 1.14 }),
        ball(0.2, "#3a4758", { y: 1.46 }),
        box(0.3, 0.1, 0.2, "#1d2532", { y: 1.5, z: 0.1 }),
        box(0.12, 0.36, 0.12, "#252e3c", { x: -0.12, y: 0.26 }),
        box(0.12, 0.36, 0.12, "#252e3c", { x: 0.12, y: 0.26 }),
      ],
      { flat: true },
    ),
  );
  // 방패 — 앞으로 든 큰 판
  const shield = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.62, 0.07),
    new THREE.MeshStandardMaterial({ color: "#5d7bb5", roughness: 0.6, metalness: 0.2 }),
  );
  shield.position.set(-0.28, 1.02, 0.2);
  shield.rotation.y = 0.24;
  shield.userData.isShield = true;
  figure.add(shield);
  const arm = new THREE.Group();
  arm.position.set(0.22, 1.06, 0.06);
  arm.add(
    mergeParts(
      [
        box(0.1, 0.3, 0.1, "#33404f", { y: -0.1 }),
        box(0.08, 0.08, 0.36, "#1c222c", { y: -0.24, z: 0.17 }),
      ],
      { flat: true },
    ),
  );
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, -0.24, 0.38);
  arm.add(muzzle);
  figure.add(arm);
  figure.userData.arm = arm;
  figure.userData.muzzle = muzzle;
  figure.position.x = x;
  return figure;
}

function buildTurretHead(level: number): { head: THREE.Group; barrel: THREE.Group; muzzle: THREE.Object3D } {
  const head = new THREE.Group();
  head.position.set(0, 1.02, 0);
  const color = level >= 3 ? "#7d6fb0" : level >= 2 ? "#8d95a1" : "#a08a6a";
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.34, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.25, flatShading: true }),
  );
  head.add(dome);
  const barrel = new THREE.Group();
  barrel.position.set(0, 0.02, 0);
  barrel.add(
    mergeParts(
      [
        cyl(0.09, 0.1, 0.62, level >= 3 ? "#cfc0ff" : STEEL, { z: 0.3, rx: Math.PI / 2 }, 10),
        cyl(0.12, 0.12, 0.1, "#4b525e", { z: 0.62, rx: Math.PI / 2 }, 8),
      ],
      { flat: true },
    ),
  );
  if (level >= 2) {
    barrel.add(
      mergeParts([cyl(0.05, 0.05, 0.22, "#8fe6ff", { y: 0.16, z: 0.18, rx: Math.PI / 2 }, 8)], { flat: true }),
    );
  }
  if (level >= 3) {
    const orb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.14, 1),
      new THREE.MeshBasicMaterial({ color: "#ffe066" }),
    );
    orb.position.set(0, 0.26, -0.02);
    barrel.add(orb);
    barrel.userData.orb = orb;
  }
  head.add(barrel);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.02, 0.72);
  barrel.add(muzzle);
  return { head, barrel, muzzle };
}

/**
 * 방어선 하나 — 단계에 따라 사람 수·장비가 늘어납니다.
 * 돌려주는 그룹의 `userData.muzzle`(발사 위치)과 `userData.arm`(반동)을 엔진이 씁니다.
 */
export function buildDefender(kind: keyof DefenseLevels, level: number): THREE.Group {
  const group = new THREE.Group();
  if (level <= 0) {
    // 아직 세우지 않은 자리 — 흙더미와 말뚝만 (눈에 띄지 않게)
    group.add(
      mergeParts(
        [
          cyl(0.42, 0.5, 0.16, "#a89476", { y: 0.08 }, 10),
          box(0.1, 0.5, 0.1, "#8a6f4f", { x: 0.24, y: 0.3 }),
          box(0.1, 0.36, 0.1, "#8a6f4f", { x: -0.22, y: 0.24 }),
        ],
        { flat: true },
      ),
    );
    group.userData.empty = true;
    return group;
  }

  if (kind === "police") {
    const boothHeight = level >= 3 ? 1.5 : 1.1;
    group.add(
      mergeParts(
        [
          box(1.5, 0.16, 1.2, "#b9c3d4", { y: 0.08 }),
          box(1.1, boothHeight, 1.0, "#dfe6f2", { y: boothHeight / 2 + 0.1 }),
          box(1.24, 0.1, 1.14, "#3f5d9c", { y: boothHeight + 0.16 }),
          box(0.36, 0.5, 0.06, "#8fa8d8", { y: boothHeight * 0.55, z: 0.51 }),
        ],
        { flat: true },
      ),
    );
    // 지붕 위 경광등 — 3단계는 돌아가는 빛
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 0.14, 8),
      new THREE.MeshBasicMaterial({ color: level >= 3 ? "#ff5c7a" : "#ffd166" }),
    );
    beacon.position.set(0, boothHeight + 0.28, 0);
    group.add(beacon);
    group.userData.beacon = beacon;

    const figures: THREE.Group[] = [];
    figures.push(buildPoliceFigure(0.52));
    if (level >= 2) figures.push(buildPoliceFigure(-0.5));
    if (level >= 3) figures.push(buildPoliceFigure(0.0));
    for (const figure of figures) {
      figure.position.z = 0.72;
      group.add(figure);
    }
    const lead = figures[0];
    group.userData.arm = lead?.userData.arm ?? null;
    group.userData.muzzle = lead?.userData.muzzle ?? null;
    return group;
  }

  if (kind === "swat") {
    // 모래주머니 벽
    const bags: ReturnType<typeof box>[] = [];
    for (let row = 0; row < 2; row += 1) {
      for (let index = 0; index < 3; index += 1) {
        bags.push(
          box(0.44, 0.22, 0.34, row === 0 ? "#b6a882" : "#c4b795", {
            x: -0.46 + index * 0.46,
            y: 0.13 + row * 0.22,
            z: 0.16,
          }),
        );
      }
    }
    group.add(mergeParts(bags, { flat: true }));
    const figures: THREE.Group[] = [swatFigure(0.5)];
    if (level >= 2) figures.push(swatFigure(-0.54));
    if (level >= 3) figures.push(swatFigure(0.0));
    for (const figure of figures) {
      figure.position.z = -0.1;
      group.add(figure);
    }
    const lead = figures[0];
    group.userData.arm = lead?.userData.arm ?? null;
    group.userData.muzzle = lead?.userData.muzzle ?? null;
    return group;
  }

  // turret
  const baseColor = level >= 3 ? "#6a5f8c" : "#8f8677";
  group.add(
    mergeParts(
      [
        cyl(0.5, 0.6, 0.24, baseColor, { y: 0.12 }, 12),
        cyl(0.26, 0.32, 0.9, level >= 2 ? "#7c8598" : "#9a8b72", { y: 0.68 }, 10),
        box(0.7, 0.1, 0.7, "#6c7484", { y: 0.96 }),
      ],
      { flat: true },
    ),
  );
  const { head, barrel, muzzle } = buildTurretHead(level);
  group.add(head);
  group.userData.head = head;
  group.userData.barrel = barrel;
  group.userData.muzzle = muzzle;
  group.userData.arm = null;
  return group;
}

/* ------------------------------------------------------------------ *
 * 장비 · 변신 (아바타에 붙는 것)
 * ------------------------------------------------------------------ */

/** 무기 — 기본 검은 필드 도구를 그대로 쓰고, 교환소 무기는 더 크고 화려합니다. */
export function buildGearWeapon(look: "sword" | "greatsword" | "thunder"): THREE.Group {
  const group = new THREE.Group();
  if (look === "sword") {
    group.add(
      mergeParts(
        [
          cyl(0.026, 0.03, 0.14, "#4a3a2c", { y: 0.02 }, 8),
          ball(0.034, "#d9b44a", { y: -0.055 }),
          box(0.21, 0.032, 0.055, "#d9b44a", { y: 0.1 }),
          box(0.07, 0.44, 0.026, STEEL, { y: 0.35 }),
          cone(0.049, 0.13, STEEL, { y: 0.635 }, 4),
        ],
        { flat: true },
      ),
    );
    return group;
  }
  if (look === "greatsword") {
    group.add(
      mergeParts(
        [
          cyl(0.03, 0.034, 0.2, "#3f3126", { y: 0.02 }, 8),
          ball(0.04, "#e8c96a", { y: -0.08 }),
          box(0.34, 0.05, 0.07, "#e8c96a", { y: 0.14 }),
          box(0.13, 0.72, 0.04, "#dfe7f2", { y: 0.52 }),
          box(0.035, 0.66, 0.05, "#ffffff", { x: -0.03, y: 0.52 }),
          cone(0.075, 0.2, "#dfe7f2", { y: 0.98 }, 4),
          box(0.05, 0.1, 0.05, "#8fa8d8", { x: 0.09, y: 0.2 }),
        ],
        { flat: true },
      ),
    );
    return group;
  }
  // thunder
  group.add(
    mergeParts(
      [
        cyl(0.03, 0.034, 0.18, "#2b2f4a", { y: 0.02 }, 8),
        ball(0.042, "#ffe066", { y: -0.075 }),
        box(0.3, 0.05, 0.07, "#7fd8ff", { y: 0.13 }),
        box(0.11, 0.66, 0.035, "#a8ecff", { y: 0.48 }),
        cone(0.065, 0.22, "#e8fbff", { y: 0.92 }, 4),
      ],
      { flat: true },
    ),
  );
  const glow = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.11, 0),
    new THREE.MeshBasicMaterial({ color: "#ffe066", transparent: true, opacity: 0.9 }),
  );
  glow.position.set(0, 0.78, 0);
  group.add(glow);
  group.userData.glow = glow;
  return group;
}

/** 갑옷 — 몸통에 덧입는 판금/망토 */
export function buildArmorOverlay(look: "plate" | "cape"): THREE.Group {
  const group = new THREE.Group();
  if (look === "plate") {
    group.add(
      mergeParts(
        [
          box(0.62, 0.5, 0.36, "#9fb3d8", { y: 0.98 }),
          box(0.7, 0.12, 0.4, "#cfe3ff", { y: 1.2 }),
          box(0.22, 0.18, 0.24, "#8298c4", { x: -0.38, y: 1.14 }),
          box(0.22, 0.18, 0.24, "#8298c4", { x: 0.38, y: 1.14 }),
          box(0.16, 0.16, 0.06, "#ffe066", { y: 1.0, z: 0.2 }),
        ],
        { flat: true },
      ),
    );
    return group;
  }
  // cape
  const cape = new THREE.Mesh(
    new THREE.PlaneGeometry(0.74, 1.0, 1, 3),
    new THREE.MeshStandardMaterial({ color: "#4b4a86", side: THREE.DoubleSide, roughness: 0.75 }),
  );
  cape.position.set(0, 0.78, -0.22);
  cape.rotation.x = 0.14;
  group.add(cape);
  group.add(
    mergeParts(
      [
        box(0.6, 0.16, 0.34, "#6d6bb0", { y: 1.2 }),
        box(0.14, 0.1, 0.08, "#ffe9a8", { y: 1.24, z: 0.18 }),
      ],
      { flat: true },
    ),
  );
  group.userData.cape = cape;
  return group;
}

/** 변신 장식 — 오라·날개·왕관·방패 */
export function buildTransformAura(
  accessory: "aura" | "wings" | "crown" | "shield",
  aura: string,
  accent: string,
): THREE.Group {
  const group = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.5, 0.72, 26),
    new THREE.MeshBasicMaterial({ color: aura, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  group.add(ring);
  group.userData.ring = ring;

  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.3, 0.035, 8, 22),
    new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.85 }),
  );
  halo.position.y = 1.72;
  halo.rotation.x = Math.PI / 2;
  group.add(halo);
  group.userData.halo = halo;

  if (accessory === "wings") {
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(
        new THREE.ConeGeometry(0.34, 0.9, 4),
        new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.72 }),
      );
      wing.position.set(side * 0.34, 1.1, -0.2);
      wing.rotation.set(0.2, 0, side * 0.9);
      group.add(wing);
    }
  } else if (accessory === "crown") {
    for (let index = 0; index < 3; index += 1) {
      const spike = new THREE.Mesh(
        new THREE.ConeGeometry(0.07, 0.24, 4),
        new THREE.MeshBasicMaterial({ color: aura }),
      );
      spike.position.set(-0.16 + index * 0.16, 1.96, 0);
      group.add(spike);
    }
  } else if (accessory === "shield") {
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.5, 0.06),
      new THREE.MeshBasicMaterial({ color: aura, transparent: true, opacity: 0.6 }),
    );
    plate.position.set(-0.4, 1.0, 0.16);
    plate.rotation.y = 0.3;
    group.add(plate);
  }
  return group;
}

/* ------------------------------------------------------------------ *
 * 웨이브 엔진
 * ------------------------------------------------------------------ */

interface MonsterEntry {
  spec: WaveMonster;
  group: THREE.Group;
  body: THREE.Group;
  shadow: THREE.Object3D;
  hp: number;
  /** 화면용 최대 HP(서버 hp × 배율 · 보스는 몇 배) */
  maxHp: number;
  /** 👑 보스인가 */
  boss: boolean;
  /** 보스 몸집 배율 */
  scaleBase: number;
  /** 머리 위 HP 게이지 */
  hpBar: HpBar | null;
  /** 맞은 뒤 뒤로 밀리는 거리(넉백) */
  knock: number;
  /** 다음에 나를 때릴 수 있는 시각(초) */
  hitCool: number;
  x: number;
  z: number;
  laneX: number;
  phase: number;
  emerge: number;
  dying: number;
  dead: boolean;
  flash: number;
  hop: number;
  /** 이 시각(초)이 지나야 모습을 드러냅니다 — 무리가 줄지어 들어오는 연출 */
  delay: number;
}

interface DefenderEntry {
  kind: keyof DefenseLevels;
  level: number;
  group: THREE.Group;
  cool: number;
  arm: THREE.Object3D | null;
  muzzle: THREE.Object3D | null;
  head: THREE.Object3D | null;
  recoil: number;
  /** 자기 초소 자리 — 추격은 이 자리에서 일정 거리까지만 나갑니다 */
  home?: { x: number; z: number };
  /** chasing: 지금 몬스터를 쫓아 걸어가는 중(다리 흔들기) */
  chasing?: boolean;
  /** 소굴 전투에 잠깐 함께 오는 경찰 AI — 끝나면 치웁니다 */
  temp?: boolean;
}

interface Projectile {
  mesh: THREE.Mesh;
  active: boolean;
  from: THREE.Vector3;
  to: THREE.Vector3;
  target: MonsterEntry | null;
  t: number;
  dur: number;
  dmg: number;
}

interface Spark {
  mesh: THREE.Mesh;
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
}

interface LootBit {
  mesh: THREE.Mesh;
  active: boolean;
  x: number;
  z: number;
  y: number;
  phase: "rise" | "wait" | "suck";
  t: number;
}

export interface DefenseLayerOptions {
  scene: THREE.Scene;
  reducedMotion?: boolean;
  onEvent?: (event: DefenseEvent) => void;
}

export function createDefenseLayer(options: DefenseLayerOptions): DefenseLayer {
  const { scene, reducedMotion = false } = options;
  const emit = options.onEvent ?? (() => undefined);

  const group = new THREE.Group();
  group.name = "taerin-defense";
  scene.add(group);

  const monsters: MonsterEntry[] = [];
  const defenders: DefenderEntry[] = [];
  let levels: DefenseLevels = { police: 0, swat: 0, turret: 0 };
  let waveActive = false;
  /** 기절·무적 중인가 — 그동안은 몬스터가 나를 때리지 않습니다 */
  let vulnerable = true;
  /** 여러 몬스터가 한꺼번에 때려 HP가 순식간에 녹지 않도록 — 한 대 맞은 뒤 이만큼 쉽니다 */
  let hurtCool = 0;
  let playerKills = 0;
  let defenseKills = 0;
  let leaked = 0;
  let totalSpawned = 0;
  let elapsed = 0;

  /* ---------------- 방어선 세우기 ---------------- */
  function buildDefenders(): void {
    for (const entry of defenders) {
      group.remove(entry.group);
      disposeTree(entry.group);
    }
    defenders.length = 0;
    (Object.keys(levels) as (keyof DefenseLevels)[]).forEach((kind) => {
      if (levels[kind] <= 0) return;
      const spot = DEFENDER_SPOTS[kind];
      addDefender(kind, levels[kind], spot.x, spot.z);
    });
  }

  /** 방어 유닛 한 명을 세웁니다(방어선·소굴 동행 경찰·마을 경비대 공통). */
  function addDefender(
    kind: keyof DefenseLevels,
    level: number,
    x: number,
    z: number,
    options: { temp?: boolean; facing?: number } = {},
  ): DefenderEntry {
    const node = buildDefender(kind, Math.min(3, Math.max(1, level)));
    // 화면·검사 스크립트가 '지금 몇 명이 어디서 싸우는지' 읽을 수 있게 이름을 붙입니다.
    node.name = "taerin-defender";
    node.userData.defenderKind = kind;
    node.userData.defenderLevel = Math.min(3, Math.max(1, level));
    node.position.set(x, 0, z);
    node.rotation.y = options.facing ?? Math.PI; // 몬스터가 오는 쪽(-z)을 봅니다
    group.add(node);
    const entry: DefenderEntry = {
      kind,
      level: Math.min(3, Math.max(1, level)),
      group: node,
      cool: 0.4 + Math.random() * 0.6,
      arm: (node.userData.arm as THREE.Object3D | null) ?? null,
      muzzle: (node.userData.muzzle as THREE.Object3D | null) ?? null,
      head: (node.userData.head as THREE.Object3D | null) ?? null,
      recoil: 0,
      home: { x, z },
      chasing: false,
      temp: options.temp,
    };
    defenders.push(entry);
    return entry;
  }

  function setLevels(next: DefenseLevels): void {
    const changed =
      next.police !== levels.police || next.swat !== levels.swat || next.turret !== levels.turret;
    levels = { ...next };
    if (changed || defenders.length === 0) buildDefenders();
  }

  /* ---------------- 발사체·불꽃·드롭 풀 ---------------- */
  const projectileGeo = new THREE.SphereGeometry(0.11, 8, 6);
  const projectiles: Projectile[] = [];
  for (let index = 0; index < 18; index += 1) {
    const mesh = new THREE.Mesh(
      projectileGeo,
      new THREE.MeshBasicMaterial({ color: "#ffe066", transparent: true }),
    );
    mesh.visible = false;
    group.add(mesh);
    projectiles.push({
      mesh,
      active: false,
      from: new THREE.Vector3(),
      to: new THREE.Vector3(),
      target: null,
      t: 0,
      dur: 0.22,
      dmg: 1,
    });
  }

  const sparks: Spark[] = [];
  for (let index = 0; index < 26; index += 1) {
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.07, 0),
      new THREE.MeshBasicMaterial({ color: "#ffe066", transparent: true }),
    );
    mesh.visible = false;
    group.add(mesh);
    sparks.push({ mesh, active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 0.5 });
  }

  const loots: LootBit[] = [];
  for (let index = 0; index < 10; index += 1) {
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.12, 0),
      new THREE.MeshBasicMaterial({ color: "#ffe066", transparent: true }),
    );
    mesh.visible = false;
    group.add(mesh);
    loots.push({ mesh, active: false, x: 0, z: 0, y: 0, phase: "rise", t: 0 });
  }

  const deathRings: { mesh: THREE.Mesh; life: number; max: number }[] = [];
  for (let index = 0; index < 6; index += 1) {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.4, 20),
      new THREE.MeshBasicMaterial({ color: "#b98bff", transparent: true, side: THREE.DoubleSide, depthWrite: false }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    group.add(mesh);
    deathRings.push({ mesh, life: 0, max: 0.5 });
  }

  function burstSparks(x: number, y: number, z: number, color: string, count: number): void {
    if (reducedMotion) return;
    let spawned = 0;
    for (const spark of sparks) {
      if (spawned >= count) break;
      if (spark.active) continue;
      spark.active = true;
      spark.mesh.visible = true;
      (spark.mesh.material as THREE.MeshBasicMaterial).color.set(color);
      spark.x = x;
      spark.y = y;
      spark.z = z;
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.2 + Math.random() * 2.2;
      spark.vx = Math.cos(angle) * speed;
      spark.vy = 1.6 + Math.random() * 2.2;
      spark.vz = Math.sin(angle) * speed;
      spark.max = 0.4 + Math.random() * 0.3;
      spark.life = spark.max;
      spark.mesh.position.set(x, y, z);
      spark.mesh.scale.setScalar(1);
      spawned += 1;
    }
  }

  function ringAt(x: number, z: number): void {
    const ring = deathRings.find((entry) => entry.life <= 0) ?? deathRings[0];
    if (!ring) return;
    ring.life = ring.max;
    ring.mesh.visible = true;
    ring.mesh.position.set(x, 0.08, z);
    ring.mesh.scale.setScalar(1);
    (ring.mesh.material as THREE.MeshBasicMaterial).opacity = 0.8;
  }

  /* ---------------- 웨이브 ---------------- */
  function clearMonsters(): void {
    for (const entry of monsters) {
      group.remove(entry.group);
      disposeTree(entry.group);
    }
    monsters.length = 0;
  }

  function startWave(
    specs: WaveMonster[],
    number: number,
    allyPoliceLevel = 0,
    spawn?: { x?: number; z?: number },
  ): void {
    clearMonsters();
    removeTempDefenders();
    waveActive = true;
    void number;
    if (allyPoliceLevel > 0) {
      // 🚓 소굴 전투 — 경찰 AI 가 함께 와서 우두머리를 쏩니다.
      addDefender("police", allyPoliceLevel, DEFENDER_SPOTS.police.x + 2.2, DEFENDER_SPOTS.police.z - 2.0, {
        temp: true,
      });
    }
    /*
     * 🚓 마을 경비대(v3.5.0) — 방어선을 아직 한 단계도 안 지었어도, 습격이 시작되면
     * 경찰 2명과 특공대 1명이 문 쪽에서 나와 **실제로 몬스터를 쫓아가 싸웁니다**.
     * 2026-12-13 사용자 피드백: "출현한 경찰·특공대가 그냥 배회하거나 멈춰 있지 않고 실제로 싸우게".
     * (이들이 잡은 수는 내가 잡은 수에 들어가지 않아 보상에도 영향이 없습니다.)
     */
    const standingForce = defenders.filter((entry) => !entry.temp && entry.level > 0).length;
    if (standingForce === 0) {
      addDefender("police", 1, -3.4, -7.4, { temp: true });
      addDefender("police", 1, 3.4, -7.4, { temp: true });
      addDefender("swat", 1, 0, -8.6, { temp: true });
    }
    playerKills = 0;
    defenseKills = 0;
    leaked = 0;
    totalSpawned = specs.length;
    specs.forEach((spec, index) => {
      const groupNode = buildWaveMonster(spec.look);
      // 외곽 세 곳에서 무리 지어 — 같은 무리는 조금씩 옆으로 벌어져 걸어옵니다.
      const groupSpot = spawn
        ? { x: spawn.x ?? 0, z: spawn.z ?? WAVE_SPAWN_Z }
        : WAVE_SPAWN_GROUPS[index % WAVE_SPAWN_GROUPS.length] ?? { x: 0, z: WAVE_SPAWN_Z };
      const laneX = groupSpot.x + ((index % 3) - 1) * 1.5 + (Math.random() - 0.5) * 0.6;
      const spawnZ = groupSpot.z + ((index % 4) - 1.5) * 0.9;
      const boss = Boolean(spec.boss);
      const maxHp = monsterMaxHp(spec.hp, boss);
      const scaleBase = boss ? 1.62 : 1;
      groupNode.scale.setScalar(scaleBase);
      group.add(groupNode);
      /* 👑 보스 표식 — 머리 위 왕관과 금색 이름, 더 큰 HP 게이지 */
      let crown: THREE.Sprite | null = null;
      if (boss) {
        crown = makeEmojiSprite("👑", 0.96);
        crown.position.set(0, 2.55, 0);
        groupNode.add(crown);
      }
      const hpBar = createHpBarSprite(boss);
      hpBar.sprite.position.set(0, boss ? 2.12 : 1.86, 0);
      groupNode.add(hpBar.sprite);
      /* 피격 번쩍임 — 몸을 감싸는 하얀 구(맞은 순간만 보입니다) */
      const flashOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.74, 12, 10),
        new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false }),
      );
      flashOrb.position.y = 0.92;
      flashOrb.visible = false;
      (groupNode.userData.body as THREE.Group).add(flashOrb);
      (groupNode.userData.body as THREE.Group).userData.flashOrb = flashOrb;
      /* 보스는 몸집이 커도 왕관·게이지가 화면에서 같은 크기로 보이게 나눠 둡니다. */
      if (scaleBase !== 1) {
        for (const adornment of [hpBar.sprite, crown].filter(Boolean) as THREE.Sprite[]) {
          adornment.scale.multiplyScalar(1 / scaleBase);
          adornment.position.multiplyScalar(1 / scaleBase);
        }
      }
      monsters.push({
        spec,
        group: groupNode,
        body: groupNode.userData.body as THREE.Group,
        shadow: groupNode.children[groupNode.children.length - 1] as THREE.Object3D,
        hp: maxHp,
        maxHp,
        boss,
        scaleBase,
        hpBar,
        knock: 0,
        hitCool: 1.2 + Math.random() * 0.8,
        x: laneX,
        z: spawnZ,
        laneX,
        phase: Math.random() * Math.PI * 2,
        emerge: 0,
        dying: 0,
        dead: false,
        flash: 0,
        hop: 0,
        delay: index * WAVE_GROUP_GAP,
      });
      ringAt(laneX, spawnZ);
    });
  }

  function stopWave(): void {
    waveActive = false;
    for (const entry of monsters) {
      if (!entry.dead) entry.dying = 0.001;
    }
    removeTempDefenders();
  }

  function removeTempDefenders(): void {
    for (let index = defenders.length - 1; index >= 0; index -= 1) {
      const entry = defenders[index];
      if (!entry || !entry.temp) continue;
      group.remove(entry.group);
      disposeTree(entry.group);
      defenders.splice(index, 1);
    }
  }

  function finishWave(): void {
    if (!waveActive) return;
    waveActive = false;
    removeTempDefenders();
    emit({
      kind: "wave-end",
      kills: playerKills,
      defenseKills,
      leaked,
      total: totalSpawned,
    });
  }

  /* ---------------- 피해 ---------------- */
  function damage(
    entry: MonsterEntry,
    amount: number,
    by: "player" | "defense" | "hero",
    crit = false,
  ): boolean {
    if (entry.dead) return false;
    entry.hp = Math.max(0, entry.hp - Math.max(1, amount));
    entry.flash = 0.24;
    entry.hop = 0.28;
    // 맞은 쪽으로 살짝 밀립니다(넉백) — 습격은 +z 로 걸어오므로 뒤(-z)로.
    entry.knock = by === "player" ? 0.42 : 0.2;
    entry.hpBar?.set(hpRatio(entry.hp, entry.maxHp), entry.boss);
    emit({
      kind: "damage",
      by,
      name: entry.spec.name,
      damage: Math.max(1, amount),
      crit,
      hp: entry.hp,
      maxHp: entry.maxHp,
      boss: entry.boss,
      x: entry.x,
      z: entry.z,
    });
    if (entry.hp > 0) {
      burstSparks(entry.x, 0.9, entry.z, by === "player" ? "#ffe066" : "#9ef0ff", 3);
      return false;
    }
    entry.dead = true;
    entry.dying = 0.001;
    // 👑 보스는 일반보다 무겁게 셉니다 — 웨이브 보상(킬 수)이 넉넉해집니다.
    const weight = entry.boss ? BOSS_KILL_WEIGHT : 1;
    if (by === "player") playerKills += weight;
    else defenseKills += weight; // 히어로가 잡은 것도 '마을이 막은 수'에 들어갑니다.
    emit({ kind: "kill", by, name: entry.spec.name, x: entry.x, z: entry.z, boss: entry.boss });
    ringAt(entry.x, entry.z);
    burstSparks(entry.x, 0.9, entry.z, entry.boss ? "#ffd166" : "#b98bff", entry.boss ? 12 : 6);
    spawnLoot(entry.x, entry.z);
    if (entry.boss) spawnLoot(entry.x + 0.4, entry.z + 0.2);
    return true;
  }

  function hitFromPlayer(x: number, z: number, heading: number, atk: number, crit = false): number {
    if (!waveActive) return 0;
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    let killed = 0;
    for (const entry of monsters) {
      if (entry.dead || entry.emerge < 0.6) continue;
      const dx = entry.x - x;
      const dz = entry.z - z;
      const distance = Math.hypot(dx, dz);
      if (distance > PLAYER_REACH + (entry.boss ? 0.6 : 0)) continue;
      if (distance > 0.001 && (dx * fx + dz * fz) / distance < -0.1) continue;
      if (damage(entry, atk, "player", crit)) killed += 1;
    }
    return killed;
  }

  /** 🦸 히어로 필살기 — 반경 안 몬스터를 한 번에 때립니다. */
  function strikeArea(x: number, z: number, radius: number, amount: number, by: "hero" | "player" = "hero"): number {
    if (!waveActive) return 0;
    const reach = Math.max(0.5, radius);
    let killed = 0;
    for (const entry of monsters) {
      if (entry.dead || entry.emerge < 0.4) continue;
      if (Math.hypot(entry.x - x, entry.z - z) > reach) continue;
      if (damage(entry, Math.max(1, amount), by)) killed += 1;
    }
    return killed;
  }

  /** ⚔️ v3.17.0 — 소굴 토벌: `reach` 안 가장 가까운 몬스터 한 마리를 벱니다(방향 무관). */
  function strikeNearest(
    x: number,
    z: number,
    reach: number,
    amount: number,
    crit = false,
  ): { hit: boolean; killed: boolean; name: string; x: number; z: number; hp: number; maxHp: number; boss: boolean } | null {
    if (!waveActive) return null;
    let best: MonsterEntry | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    const limit = Math.max(1, reach) + (0.6);
    for (const entry of monsters) {
      if (entry.dead || entry.emerge < 0.5) continue;
      const distance = Math.hypot(entry.x - x, entry.z - z);
      if (distance > limit || distance >= bestDistance) continue;
      best = entry;
      bestDistance = distance;
    }
    if (!best) return null;
    const killed = damage(best, Math.max(1, amount), "player", crit);
    return {
      hit: true,
      killed,
      name: best.spec.name,
      x: best.x,
      z: best.z,
      hp: best.hp,
      maxHp: best.maxHp,
      boss: best.boss,
    };
  }

  function spawnLoot(x: number, z: number): void {
    const bit = loots.find((entry) => !entry.active);
    if (!bit) return;
    bit.active = true;
    bit.mesh.visible = true;
    bit.x = x;
    bit.z = z;
    bit.y = 0.9;
    bit.t = 0;
    bit.phase = "rise";
    bit.mesh.position.set(x, 0.9, z);
    bit.mesh.scale.setScalar(1);
  }

  /* ---------------- 프레임 ---------------- */
  function updateMonsters(dt: number, player: { x: number; z: number }): void {
    for (const entry of monsters) {
      if (entry.dead) {
        entry.dying = Math.min(1, entry.dying + dt * 2.6);
        entry.body.rotation.z = -1.25 * entry.dying;
        entry.group.scale.setScalar(Math.max(0.05, (1 - entry.dying) * entry.scaleBase));
        entry.group.position.y = -0.2 * entry.dying;
        if (entry.hpBar) entry.hpBar.sprite.visible = false;
        if (entry.dying >= 1) {
          entry.group.visible = false;
        }
        continue;
      }
      // 무리 사이 간격 — 앞선 무리가 길을 들어선 뒤에 나타납니다.
      if (elapsed < entry.delay) {
        entry.group.visible = false;
        continue;
      }
      entry.group.visible = true;
      if (entry.emerge < 1) {
        entry.emerge = Math.min(1, entry.emerge + dt * 2.2);
        const scale = 0.15 + 0.85 * entry.emerge;
        entry.group.scale.setScalar(scale * entry.scaleBase);
        entry.group.position.y = -0.5 * (1 - entry.emerge);
      } else {
        // 마을 안쪽(+z)으로 걸어옵니다 — 살짝 흔들리며 (보스는 조금 느긋하게)
        const speed = entry.spec.speed * (entry.boss ? 0.95 : 1.15);
        entry.z += speed * dt;
        // 외곽에서 걸어 들어올 때는 **길(가운데)로 모입니다** — 건물을 뚫고 지나가지 않게.
        if (entry.z < -9) {
          const middle = Math.max(-2.4, Math.min(2.4, entry.laneX));
          entry.laneX += (middle - entry.laneX) * Math.min(1, dt * 1.1);
        }
        // 가까워지면 **플레이어 쪽으로 모입니다** — 옆 차선으로 지나가 버리지 않게(칼이 닿도록).
        const gap = Math.hypot(entry.x - player.x, entry.z - player.z);
        if (gap < 9) {
          entry.laneX += (player.x - entry.laneX) * Math.min(1, dt * 1.6);
        }
        entry.x = entry.laneX + Math.sin(elapsed * 2.1 + entry.phase) * 0.35;
        entry.hop = Math.max(0, entry.hop - dt);
        entry.group.position.y = Math.abs(Math.sin(elapsed * 6 + entry.phase)) * 0.08 + (entry.hop > 0 ? 0.2 : 0);
      }
      entry.flash = Math.max(0, entry.flash - dt);
      entry.knock = Math.max(0, entry.knock - dt * 2.6);
      entry.hitCool = Math.max(0, entry.hitCool - dt);
      entry.phase += dt;
      entry.group.position.x = entry.x;
      // 맞은 순간 뒤로 밀렸다가(넉백) 제자리로 돌아옵니다 — 타격감.
      entry.group.position.z = entry.z - entry.knock;
      entry.group.rotation.y = Math.PI; // +z 쪽을 봅니다
      const core = entry.body.userData.core as THREE.Mesh | undefined;
      if (core) {
        core.rotation.y += dt * 2.4;
        core.position.y = 1.1 + Math.sin(elapsed * 3 + entry.phase) * 0.1;
      }
      // 피격 번쩍임 — 몸이 하얗게 번쩍입니다(맞은 손맛).
      const orb = entry.body.userData.flashOrb as THREE.Mesh | undefined;
      if (orb) {
        const material = orb.material as THREE.MeshBasicMaterial;
        material.opacity = entry.flash > 0 ? Math.min(0.42, entry.flash * 1.9) : 0;
        orb.visible = entry.flash > 0;
      }
      if (entry.flash > 0) {
        entry.group.position.x += Math.sin(elapsed * 70) * 0.03;
      }
      // 플레이어 코앞까지 오면 살짝 물러섰다 다시 다가옵니다(부딪히지 않게).
      const distance = Math.hypot(entry.x - player.x, entry.z - player.z);
      if (distance < 1.5) {
        entry.z -= dt * 1.1;
      }
      /* 💔 몬스터의 반격 — 코앞에 있으면 나를 때립니다(기절·무적 중에는 안 맞음).
       * 갑옷으로 줄어드는 계산은 화면(내 HP)이 합니다. */
      if (vulnerable && hurtCool <= 0 && entry.emerge >= 0.9 && distance <= COMBAT.monsterReach && entry.hitCool <= 0) {
        entry.hitCool = entry.boss ? COMBAT.bossHitGap : COMBAT.monsterHitGap;
        hurtCool = 0.9;
        entry.hop = 0.26;
        emit({
          kind: "hurt",
          name: entry.spec.name,
          amount: monsterRawDamage(entry.spec.hp, entry.boss),
          boss: entry.boss,
          x: entry.x,
          z: entry.z,
        });
      }
      // 플레이어를 뚫고 카메라 쪽으로 지나가지 않습니다 — 앞에서 덤벼듭니다.
      if (entry.z > player.z - 1.4 && Math.abs(entry.x - player.x) < 2.8) {
        entry.z = player.z - 1.4;
        if (entry.hop <= 0 && Math.random() < dt * 2.2) entry.hop = 0.2;
      }
      if (entry.z >= WAVE_BREACH_Z) {
        entry.dead = true;
        entry.dying = 1;
        entry.group.visible = false;
        leaked += 1;
        emit({ kind: "breach", name: entry.spec.name });
      }
    }
    if (waveActive) {
      const remaining = monsters.filter((entry) => !entry.dead).length;
      if (totalSpawned > 0 && remaining === 0) finishWave();
    }
  }

  function fire(defender: DefenderEntry, target: MonsterEntry): void {
    const projectile = projectiles.find((entry) => !entry.active);
    if (!projectile) return;
    const origin = new THREE.Vector3(defender.group.position.x, 1.05, defender.group.position.z);
    if (defender.muzzle) defender.muzzle.getWorldPosition(origin);
    const aim = new THREE.Vector3(target.x, 0.85, target.z);
    const distance = origin.distanceTo(aim);
    projectile.active = true;
    projectile.mesh.visible = true;
    projectile.mesh.position.copy(origin);
    projectile.from.copy(origin);
    projectile.to.copy(aim);
    projectile.target = target;
    projectile.t = 0;
    projectile.dur = Math.max(0.08, distance / 26);
    projectile.dmg = defender.level >= 3 ? 3 : defender.level;
    (projectile.mesh.material as THREE.MeshBasicMaterial).color.set(
      defender.kind === "turret" ? "#9ef0ff" : "#ffe066",
    );
    defender.recoil = 0.18;
  }

  /** 몬스터를 알아채는 거리 — 사거리 밖이어도 이만큼이면 쫓아갑니다. */
  const ALERT_RADIUS = 24;
  /** 자기 초소에서 나갈 수 있는 최대 거리(미터) */
  const LEASH = 11;

  function updateDefenders(dt: number): void {
    for (const defender of defenders) {
      if (defender.level <= 0) continue;
      const level = levelInfo(defender.kind, defender.level);
      defender.cool = Math.max(0, defender.cool - dt);
      defender.recoil = Math.max(0, defender.recoil - dt);
      // **가장 가까운 침입자**를 찾습니다 — 사거리 밖이어도 알아채고 쫓아갑니다.
      let target: MonsterEntry | null = null;
      let best = Number.POSITIVE_INFINITY;
      for (const entry of monsters) {
        if (entry.dead || entry.emerge < 0.5) continue;
        const distance = Math.hypot(entry.x - defender.group.position.x, entry.z - defender.group.position.z);
        if (distance > ALERT_RADIUS) continue;
        if (distance < best) {
          best = distance;
          target = entry;
        }
      }

      const home = defender.home ?? DEFENDER_SPOTS[defender.kind];
      const pos = defender.group.position;
      let moving = false;
      if (target) {
        // 몬스터 쪽으로 몸을 돌립니다(포탑은 총구만).
        const facing = Math.atan2(target.x - pos.x, target.z - pos.z);
        if (defender.kind === "turret") {
          defender.group.rotation.y += (facing - defender.group.rotation.y) * Math.min(1, dt * 5);
        } else {
          defender.group.rotation.y += (facing - defender.group.rotation.y) * Math.min(1, dt * 6);
          // 사거리 밖이면 **걸어가서** 사거리 안으로 들어갑니다(경찰·특공대).
          if (best > level.range * 0.82) {
            const step = Math.min(2.6 * dt, Math.max(0, best - level.range * 0.7));
            const nextX = pos.x + ((target.x - pos.x) / Math.max(0.001, best)) * step;
            const nextZ = pos.z + ((target.z - pos.z) / Math.max(0.001, best)) * step;
            if (Math.hypot(nextX - home.x, nextZ - home.z) <= LEASH) {
              pos.x = nextX;
              pos.z = nextZ;
              moving = true;
            }
          }
        }
        if (defender.head) {
          const angle = Math.atan2(target.x - pos.x, target.z - pos.z) - Math.PI;
          defender.head.rotation.y += (angle - defender.head.rotation.y) * Math.min(1, dt * 6);
        }
        if (best <= level.range && defender.cool <= 0) {
          fire(defender, target);
          defender.cool = Math.max(0.35, level.rate);
        }
      } else if (defender.kind !== "turret") {
        // 침입자가 없으면 초소로 돌아갑니다.
        const gap = Math.hypot(pos.x - home.x, pos.z - home.z);
        if (gap > 0.2) {
          const step = Math.min(2.2 * dt, gap);
          pos.x += ((home.x - pos.x) / gap) * step;
          pos.z += ((home.z - pos.z) / gap) * step;
          defender.group.rotation.y += (Math.PI - defender.group.rotation.y) * Math.min(1, dt * 4);
          moving = true;
        }
      }
      defender.chasing = moving;
      // 걸어가면 몸이 살짝 흔들립니다(멈춰 선 배회가 아니라 실제 이동).
      defender.group.position.y = moving ? Math.abs(Math.sin(elapsed * 9)) * 0.05 : 0;
      if (defender.arm) {
        defender.arm.rotation.x =
          defender.recoil > 0 ? -0.5 * (defender.recoil / 0.18) : moving ? Math.sin(elapsed * 9) * 0.25 : 0;
      }
      const beacon = defender.group.userData.beacon as THREE.Mesh | undefined;
      if (beacon) beacon.rotation.y += dt * 3.2;
    }
  }

  function levelInfo(kind: keyof DefenseLevels, level: number): { range: number; rate: number } {
    // 서버 규칙과 같은 값(사거리·발사 간격) — 화면은 판정을 위해 이것만 씁니다.
    const table: Record<string, { range: number[]; rate: number[] }> = {
      police: { range: [0, 8, 9.5, 11], rate: [0, 1.6, 1.3, 1.1] },
      swat: { range: [0, 7, 8.5, 10], rate: [0, 1.5, 1.2, 1.0] },
      turret: { range: [0, 9, 11, 13], rate: [0, 1.7, 1.35, 1.05] },
    };
    const entry = table[kind] ?? table.police;
    if (!entry) return { range: 0, rate: 1 };
    return {
      range: entry.range[Math.min(level, 3)] ?? 0,
      rate: entry.rate[Math.min(level, 3)] ?? 1,
    };
  }

  function updateProjectiles(dt: number): void {
    for (const projectile of projectiles) {
      if (!projectile.active) continue;
      projectile.t += dt;
      const k = Math.min(1, projectile.t / projectile.dur);
      projectile.mesh.position.lerpVectors(projectile.from, projectile.to, k);
      projectile.mesh.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.35);
      if (projectile.target && !projectile.target.dead) {
        projectile.to.set(projectile.target.x, 0.85, projectile.target.z);
      }
      if (k >= 1) {
        projectile.active = false;
        projectile.mesh.visible = false;
        if (projectile.target && !projectile.target.dead) {
          damage(projectile.target, projectile.dmg, "defense");
        } else {
          burstSparks(projectile.to.x, projectile.to.y, projectile.to.z, "#9ef0ff", 2);
        }
      }
    }
  }

  function updateSparks(dt: number): void {
    for (const spark of sparks) {
      if (!spark.active) continue;
      spark.life -= dt;
      if (spark.life <= 0) {
        spark.active = false;
        spark.mesh.visible = false;
        continue;
      }
      spark.vy -= 7.5 * dt;
      spark.x += spark.vx * dt;
      spark.y = Math.max(0.05, spark.y + spark.vy * dt);
      spark.z += spark.vz * dt;
      spark.mesh.position.set(spark.x, spark.y, spark.z);
      spark.mesh.rotation.x += dt * 8;
      spark.mesh.rotation.y += dt * 6;
      const k = spark.life / spark.max;
      spark.mesh.scale.setScalar(0.4 + k * 0.9);
      (spark.mesh.material as THREE.MeshBasicMaterial).opacity = k;
    }
  }

  function updateLoot(dt: number, player: { x: number; z: number }): void {
    for (const bit of loots) {
      if (!bit.active) continue;
      bit.t += dt;
      if (bit.phase === "rise") {
        bit.mesh.position.set(bit.x, bit.y + Math.sin(Math.min(1, bit.t / 0.22) * Math.PI) * 0.5, bit.z);
        if (bit.t >= 0.22) {
          bit.phase = "wait";
          bit.t = 0;
        }
      } else if (bit.phase === "wait") {
        bit.mesh.position.set(bit.x, 0.55 + Math.sin(elapsed * 4) * 0.06, bit.z);
        if (bit.t >= 0.35) {
          bit.phase = "suck";
          bit.t = 0;
        }
      } else {
        const k = Math.min(1, bit.t / 0.8);
        bit.mesh.position.set(
          bit.x + (player.x - bit.x) * k,
          0.55 + (1.2 - 0.55) * k,
          bit.z + (player.z - bit.z) * k,
        );
        bit.mesh.scale.setScalar(Math.max(0.05, 1 - k));
        if (k >= 1) {
          bit.active = false;
          bit.mesh.visible = false;
          emit({ kind: "loot", x: player.x, z: player.z });
        }
      }
      bit.mesh.rotation.y += dt * 4;
    }
  }

  function updateRings(dt: number): void {
    for (const ring of deathRings) {
      if (ring.life <= 0) continue;
      ring.life -= dt;
      const k = 1 - ring.life / ring.max;
      ring.mesh.scale.setScalar(1 + k * 2.6);
      (ring.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.8 * (1 - k));
      if (ring.life <= 0) ring.mesh.visible = false;
    }
  }

  function frame(dt: number, player: { x: number; z: number }): void {
    elapsed += dt;
    hurtCool = Math.max(0, hurtCool - dt);
    updateMonsters(dt, player);
    updateDefenders(dt);
    updateProjectiles(dt);
    updateSparks(dt);
    updateLoot(dt, player);
    updateRings(dt);
  }

  function disposeTree(node: THREE.Object3D): void {
    node.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        const material = child.material;
        if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
        else material.dispose();
      }
    });
  }

  function dispose(): void {
    clearMonsters();
    scene.remove(group);
    disposeTree(group);
  }

  buildDefenders();

  return {
    group,
    setLevels,
    startWave,
    stopWave,
    active: () => waveActive,
    kills: () => playerKills,
    alive: () => monsters.filter((entry) => !entry.dead).length,
    total: () => totalSpawned,
    hitFromPlayer,
    strikeNearest,
    setVulnerable: (on: boolean) => {
      vulnerable = on;
    },
    strikeArea,
    frame,
    spots: () =>
      monsters
        .filter((entry) => !entry.dead)
        .map((entry) => ({
          x: entry.x,
          z: entry.z,
          hp: entry.hp,
          maxHp: entry.maxHp,
          boss: entry.boss,
          name: entry.spec.name,
        })),
    defenders: () =>
      defenders
        .filter((entry) => entry.level > 0)
        .map((entry) => ({
          x: Math.round(entry.group.position.x * 10) / 10,
          z: Math.round(entry.group.position.z * 10) / 10,
          kind: entry.kind,
          level: entry.level,
        })),
    dispose,
  };
}

/** 테스트·디버깅 — 몬스터 12종 이름이 모두 만들어지는지 확인할 때 */
export function monsterLooks(): string[] {
  return [
    "slime",
    "bat",
    "boar",
    "wolf",
    "golem",
    "mushroom",
    "robot",
    "imp",
    "crab",
    "knight",
    "spark",
    "guardian",
  ];
}


