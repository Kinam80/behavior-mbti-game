/**
 * 🌙 v3.17.1 — **반달 검기(칼 궤적)** 를 3D 공간에 그립니다.
 *
 * 2026-12-18 권기남 님 제보(칼질 레퍼런스 영상 `attachments/2026-12-18/6946-*` · 실기 영상 `6957`):
 *   "칼질 저런 식으로 못 만들어?" — 영상의 "The arcs matter a lot" 대로,
 *   칼이 지나간 자리에 **짧고 선명한 반달 호**가 남아야 타격감이 살아납니다.
 *
 * ## v3.17.1 — 방향을 칼에 맞춥니다
 * - v3.17.0 은 검기를 **빌보드**(매 프레임 카메라를 바라보는 평면)로 띄웠습니다.
 *   그래서 어떤 시점에서도 "예쁘게" 보이지만, **칼이 내려베는 궤적과는 어긋나**
 *   캐릭터 옆·뒤에 뜬다고 제보가 왔습니다.
 * - 이제 검기 평면을 **칼이 실제로 휘둘러지는 수직 궤적 평면**(위→아래 대각선)에 세우고,
 *   카메라 쪽으로 절반만 기울여 뒤에서 봐도 보이게 합니다.
 * - 반달의 중심 각도도 스윙 중간(위-앞 65°)을 향하게 해, 칼날이 지나간 자리를 그대로 닮습니다.
 * - 화면(DOM)에 그리던 옛 호(`taerin-field-slash`)는 **겹침** 때문에 v3.17.1 에서 완전히 제거 —
 *   검기는 이 3D 반달 **하나만** 남습니다.
 *
 * ## 쓰는 곳
 * - 사냥터·던전: `taerinField3D` 가 칼질(`strike()`) 순간에 `play()`
 * - 마을 소굴 토벌: `taerinWorld` 가 내려베기 순간에 `play()`
 *
 * 검사(E2E)는 `state()` 로 "검기가 실제로 떴는지 · 몇 번 그렸는지"를 숫자로 확인합니다.
 */

import * as THREE from "three";
import { SWING_ARC_SECONDS } from "./taerinSwing";

export interface SlashArcState {
  /** 지금까지 띄운 횟수 */
  count: number;
  /** 지금 보이는가 */
  visible: boolean;
  /** 남은 시간(초) */
  life: number;
  /** 마지막으로 띄운 자리(월드) */
  at: { x: number; y: number; z: number };
}

export interface SlashArc {
  group: THREE.Group;
  /**
   * 검기를 한 번 띄웁니다.
   * @param opts x·z = 칼을 휘두른 사람 자리, heading = 보는 방향(라디안), y = 높이(기본 1.05)
   */
  play: (opts: { x: number; z: number; heading: number; y?: number; color?: string; scale?: number }) => void;
  update: (dt: number) => void;
  state: () => SlashArcState;
  dispose: () => void;
}

/** 초승달 모양 — 안쪽 반지름에서 바깥쪽으로 갈수록 두꺼워졌다가 양 끝에서 0 이 됩니다. */
export function crescentGeometry(segments = 26, spread = Math.PI * 0.95, inner = 0.52, outer = 1.34): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const color = new THREE.Color();
  for (let index = 0; index <= segments; index += 1) {
    const k = index / segments;
    const angle = -spread / 2 + spread * k;
    const taper = Math.sin(Math.PI * k);
    /* 가운데가 가장 두껍고 끝은 뾰족한 초승달 */
    const outerR = inner + (outer - inner) * Math.pow(taper, 0.55);
    positions.push(Math.cos(angle) * inner, Math.sin(angle) * inner, 0);
    positions.push(Math.cos(angle) * outerR, Math.sin(angle) * outerR, 0);
    /* 🌙 v3.17.1 — 바깥날이 흰빛으로 서고, 몸통은 뒤로 얇아지는 그라데이션.
       (안쪽 반투명 → 바깥날 흰 금빛 — "날이 선" 반달) */
    color.setRGB(0.2 + 0.8 * taper, 0.2 + 0.72 * taper, 0.2 + 0.55 * taper);
    colors.push(color.r * 0.3, color.g * 0.3, color.b * 0.3);
    colors.push(Math.min(1, color.r * 1.15), Math.min(1, color.g * 1.05), color.b * 0.95);
    if (index < segments) {
      const a = index * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return geometry;
}

/** 검기 하나 만들기 — `scene` 에 붙습니다(보이지 않다가 play 때 나타남). */
export function createSlashArc(
  scene: THREE.Scene,
  camera: THREE.Camera | null,
  options: { color?: string; scale?: number } = {},
): SlashArc {
  const group = new THREE.Group();
  group.visible = false;
  group.renderOrder = 6;
  const baseColor = options.color ?? "#fff4c8";
  const baseScale = options.scale ?? 1;
  const materialOf = (color: string, opacity: number) =>
    new THREE.MeshBasicMaterial({
      color,
      vertexColors: true,
      transparent: true,
      opacity,
      depthWrite: false,
      /* 🐞 v3.17.0 — `depthTest:false` 면 캐릭터·우두머리까지 하얗게 덮여 "흰 원"으로 보였습니다.
         이제 앞에 있는 것에만 가려지고, 겹칠 때만 빛납니다. */
      depthTest: true,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
  /* 두 겹 — 안쪽은 흰 칼날빛, 바깥은 색 기운(검기). 크기는 **사람 크기**(반지름 ~0.9m). */
  const core = new THREE.Mesh(crescentGeometry(26, Math.PI * 0.92, 0.4, 0.82), materialOf(baseColor, 0.85));
  const glow = new THREE.Mesh(
    crescentGeometry(26, Math.PI * 1.0, 0.34, 0.98),
    materialOf(new THREE.Color(baseColor).offsetHSL(0, 0.15, -0.12).getStyle(), 0.4),
  );
  glow.position.z = -0.01;
  glow.scale.setScalar(1.06);
  group.add(glow, core);
  scene.add(group);

  let count = 0;
  let life = 0;
  /* 🧪 검사·튜닝 — `localStorage['taerin:debug:slash'] = 'slow'` 이면 검기를 6배 오래 남겨
     스크린샷으로 방향을 확인할 수 있게 합니다(실기 플레이에는 영향 없음). */
  const slowFactor =
    typeof localStorage !== "undefined" && localStorage.getItem("taerin:debug:slash") === "slow" ? 6 : 1;
  const show = SWING_ARC_SECONDS * slowFactor;
  const at = { x: 0, y: 1.05, z: 0 };
  /** 🌙 v3.17.1 — 스윙 평면의 기준 자세(play 때 정하고, update 에서 살짝만 돌립니다) */
  const baseQuat = new THREE.Quaternion();
  const size = new THREE.Vector3(1, 1, 1);

  function play(opts: { x: number; z: number; heading: number; y?: number; color?: string; scale?: number }): void {
    count += 1;
    life = show;
    at.x = opts.x;
    at.y = opts.y ?? 1.05;
    at.z = opts.z;
    /* 칼날이 닿는 앞쪽(0.85m) — 칼이 실제로 지나가는 자리 */
    const ahead = 0.85;
    group.position.set(opts.x + Math.sin(opts.heading) * ahead, at.y, opts.z + Math.cos(opts.heading) * ahead);
    const scale = (opts.scale ?? 1) * baseScale;
    size.setScalar(scale);
    group.scale.copy(size);
    if (opts.color) {
      (core.material as THREE.MeshBasicMaterial).color.set(opts.color);
      (glow.material as THREE.MeshBasicMaterial).color.set(
        new THREE.Color(opts.color).offsetHSL(0, 0.15, -0.12).getStyle(),
      );
    }

    /* 🌙 v3.17.1 — 검기 평면을 **칼 궤적**에 맞춥니다.
       - 스윙은 세로 평면(보는 방향 + 위) 안에서 위→아래로 흐릅니다 → 평면의 법선은 **몸의 오른쪽**.
       - 다만 뒤에서 보면 완전히 옆모습이 되어 얇아 보이므로, 법선을 **카메라 쪽으로 절반** 기울입니다. */
    const forward = new THREE.Vector3(Math.sin(opts.heading), 0, Math.cos(opts.heading));
    const right = new THREE.Vector3(Math.cos(opts.heading), 0, -Math.sin(opts.heading));
    const up = new THREE.Vector3(0, 1, 0);
    const toCamera = camera
      ? new THREE.Vector3().subVectors(camera.position, group.position).normalize()
      : forward.clone().negate();
    const normal = right.multiplyScalar(0.55).add(toCamera.multiplyScalar(0.45)).normalize();
    /* 평면의 올라가는 방향 — 법선에 수직인 위 */
    const planeUp = up.clone().sub(normal.clone().multiplyScalar(up.dot(normal))).normalize();
    const planeRight = new THREE.Vector3().crossVectors(planeUp, normal).normalize();
    const basis = new THREE.Matrix4().makeBasis(planeRight, planeUp, normal);
    baseQuat.setFromRotationMatrix(basis);

    /* 반달의 중심 각도 — 스윙 중간(위쪽에서 앞·아래로 절반쯤 내려온 자리, 약 147°)을 향하게.
       (지오메트리는 local +x 를 중심으로 퍼지므로, 중심 방향이 local 좌표에서 어느 각도인지 돌려 줍니다) */
    const mid = forward.clone().multiplyScalar(0.85).add(up.clone().multiplyScalar(0.55)).normalize();
    const mx = mid.dot(planeRight);
    const my = mid.dot(planeUp);
    group.quaternion.copy(baseQuat);
    group.rotateZ(Math.atan2(my, mx));

    group.visible = true;
    (core.material as THREE.MeshBasicMaterial).opacity = 0.85;
    (glow.material as THREE.MeshBasicMaterial).opacity = 0.4;
  }

  function update(dt: number): void {
    if (life <= 0) {
      group.visible = false;
      return;
    }
    life = Math.max(0, life - dt);
    const t = 1 - life / show; // 0 → 1
    /* 칼이 스윙 방향으로 조금 더 지나간 뒤 사라집니다(팔로스루 방향, 뒤로 감기) */
    const spin = -0.5 * t;
    const grow = 1 + 0.14 * t;
    group.scale.set(size.x * grow, size.y * grow, size.z);
    group.quaternion.copy(baseQuat);
    group.rotateZ(spin);
    const fade = Math.max(0, 1 - t);
    (core.material as THREE.MeshBasicMaterial).opacity = fade * 0.85;
    (glow.material as THREE.MeshBasicMaterial).opacity = fade * 0.38;
    if (life <= 0) group.visible = false;
  }

  function state(): SlashArcState {
    return { count, visible: group.visible, life: Number(life.toFixed(3)), at: { ...at } };
  }

  function dispose(): void {
    for (const layer of [core, glow]) {
      layer.geometry.dispose();
      (layer.material as THREE.Material).dispose();
    }
    scene.remove(group);
  }

  return { group, play, update, state, dispose };
}
