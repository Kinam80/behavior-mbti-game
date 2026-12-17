/**
 * 🌙 v3.17.0 — **반달 검기(칼 궤적)** 를 3D 공간에 그립니다.
 *
 * 2026-12-18 권기남 님 제보(칼질 레퍼런스 영상 `attachments/2026-12-18/6946-*`):
 *   "칼질 저런 식으로 못 만들어?" — 영상의 "The arcs matter a lot" 대로,
 *   칼이 지나간 자리에 **짧고 선명한 반달 호**가 남아야 타격감이 살아납니다.
 *
 * ## 왜 3D 메시인가
 * - v3.9.7 부터 화면(DOM)에 얇은 호를 그렸지만, 그건 **화면 좌표**라 아바타가 돌아서거나
 *   카메라가 옆에서 보면 칼 궤적과 어긋납니다. 이제 3D 씬 안에 검기를 띄웁니다.
 * - 메시는 **카메라를 바라보는 평면**(빌보드)으로 매 프레임 돌려, 어떤 시점에서도 반달이 보입니다.
 * - 재질은 **가산 혼합(additive)** + 정점 색 그라데이션 — 가운데가 밝고 양 끝이 사라지는 초승달.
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
    /* 안쪽은 어둡게(가산 혼합에서 거의 투명), 바깥날은 밝게 — 칼날이 지나간 선이 빛납니다. */
    color.setRGB(0.35 + 0.65 * taper, 0.33 + 0.6 * taper, 0.3 + 0.55 * taper);
    colors.push(color.r * 0.25, color.g * 0.25, color.b * 0.25);
    colors.push(color.r, color.g, color.b);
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
  const at = { x: 0, y: 1.05, z: 0 };
  const cameraQuat = new THREE.Quaternion();
  const size = new THREE.Vector3(1, 1, 1);

  function play(opts: { x: number; z: number; heading: number; y?: number; color?: string; scale?: number }): void {
    count += 1;
    life = SWING_ARC_SECONDS;
    at.x = opts.x;
    at.y = opts.y ?? 1.05;
    at.z = opts.z;
    const ahead = 0.55;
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
    const t = 1 - life / SWING_ARC_SECONDS; // 0 → 1
    const spin = 0.55 - 1.15 * t; // 휘둘러지는 방향으로 돌며 사라집니다
    const grow = 1 + 0.14 * t;
    group.scale.set(size.x * grow, size.y * grow, size.z);
    /* 빌보드 — 어떤 카메라에서도 반달이 보이게. */
    if (camera) {
      camera.getWorldQuaternion(cameraQuat);
      group.quaternion.copy(cameraQuat);
      group.rotateZ(spin);
    } else {
      group.rotation.z = spin;
    }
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
