/**
 * 🌙 v3.17.2 — **반달 검기(칼 궤적)** 를 3D 공간에 그립니다.
 *
 * 2026-12-18 권기남 님 제보(칼질 레퍼런스 영상 `attachments/2026-12-18/6946-*` · 실기 영상 `6957`):
 *   "칼질 저런 식으로 못 만들어?" — 영상의 "The arcs matter a lot" 대로,
 *   칼이 지나간 자리에 **짧고 선명한 반달 호**가 남아야 타격감이 살아납니다.
 *
 * ## v3.17.2 — 반대로 뒤집히던 검기(180°)를 캐릭터 정면에 고정
 * - v3.17.1 은 검기 방향을 `play()` 에서 `rotateZ(atan2(my, mx))` 로 **정면**에 맞췄지만,
 *   바로 다음 프레임의 `update()` 가 `quaternion.copy(baseQuat); rotateZ(spin)` 으로
 *   **그 각도를 덮어써 버렸습니다**(`spin` 은 0 에서 -0.45 로 가는 팔로스루 각도뿐).
 *   그래서 반달의 볼록한 바깥날이 늘 평면의 오른쪽 축(`planeRight`) — 카메라 뒤쪽 기준
 *   **등 뒤/옆** — 을 향했고, 캐릭터가 몬스터를 보고 베어도 `)` 모양으로 반대로 그려졌습니다
 *   (제보 프레임 `f18`).
 * - 이제 반달의 **볼록한 바깥날 방향(`bulge`, local +x)은 캐릭터의 `heading` 만으로** 정합니다
 *   (`slashFrame`). 카메라 위치는 이 방향에 전혀 들어가지 않으므로 앞·뒤·좌·우 어느 방향을 보고
 *   휘둘러도, 시점이 어디에 있든 **바깥날은 언제나 정면(칼이 지나가는 앞 궤적)을 향합니다** —
 *   뒤집힐 수 있는 입력이 아예 없습니다.
 * - 검기 평면은 바깥날 축을 **경첩(hinge)** 처럼 두고 그 축 둘레로만 카메라 쪽에 열립니다.
 *   (볼록한 방향은 그대로, 평면의 기울기만 시점에 맞춤) 그래서 카메라가 캐릭터 바로 뒤·앞에
 *   있어도 반달이 선으로 찌그러지지 않고, 평면이 칼 궤적(바깥날)을 품고 있어 빌보드처럼
 *   시점을 따라 도는 것도 아닙니다.
 * - 검기 중심은 캐릭터 몸(어깨·가슴 높이, 앞으로 0.12m)에 두어, 오목한 안쪽이 캐릭터를 감싸고
 *   볼록한 바깥날이 칼끝이 지나가는 앞쪽(반지름 ~1.0m)에 닿습니다.
 * - 화면(DOM)에 그리던 옛 호(`taerin-field-slash`)는 v3.17.1 에서 완전히 제거 — 검기는 이 3D 반달 하나뿐입니다.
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
  /** 마지막으로 띄운 자리(월드 = 캐릭터 자리) */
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

/**
 * 반달의 볼록한 바깥날(`bulge`)이 수평 정면에서 살짝 올라가는 각도(라디안, 약 11.5°).
 * 칼은 머리 위(+68°)에서 앞·아래(-66°)로 내려오므로 그 궤적의 중간은 **정면 수평 부근**입니다.
 */
export const SLASH_RISE = 0.2;

/** 검기 중심을 캐릭터 정면으로 살짝 옮기는 거리(m) — 몸(반지름 ~0.2m) 밖으로 궤적이 떠오릅니다. */
export const SLASH_AHEAD = 0.12;

/**
 * 🧭 캐릭터의 `heading` 만으로 정해지는 **바깥날 방향** — 카메라를 보지 않습니다.
 *
 * - `bulge`(local +x) = 정면(수평)을 `SLASH_RISE`(11.5°) 만큼 올린 방향.
 *   반달의 볼록한 바깥날이 언제나 이쪽을 향하므로 캐릭터가 어디를 보든 칼 궤적 앞쪽으로만 튀어나갑니다.
 * - `forward` = 캐릭터가 보는 수평 정면(검기 중심을 살짝 앞으로 옮길 때만 씁니다)
 */
export function slashBulge(heading: number): { forward: THREE.Vector3; bulge: THREE.Vector3 } {
  const forward = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
  const worldUp = new THREE.Vector3(0, 1, 0);
  const cos = Math.cos(SLASH_RISE);
  const sin = Math.sin(SLASH_RISE);
  const bulge = forward.clone().multiplyScalar(cos).add(worldUp.clone().multiplyScalar(sin)).normalize();
  return { forward, bulge };
}

/**
 * 🧩 검기 평면의 세 축(오른손 좌표계: `bulge × up = normal`).
 *
 * @param heading 캐릭터가 보는 방향 — `bulge` 를 정합니다.
 * @param camera  보는 시점 — 바깥날 축(`bulge`) 둘레의 **기울기(roll)** 만 맞춥니다.
 *                `bulge` 방향은 카메라와 무관하므로, 시점이 어디에 있든 뒤집히지 않습니다.
 */
export function slashFrame(
  heading: number,
  camera?: THREE.Camera | null,
  center?: THREE.Vector3,
): { bulge: THREE.Vector3; up: THREE.Vector3; normal: THREE.Vector3 } {
  const { bulge } = slashBulge(heading);
  const worldUp = new THREE.Vector3(0, 1, 0);
  /* 기본 기울기(카메라가 없을 때): 캐릭터의 세로 궤적면(정면 + 위) */
  const fallback = worldUp.clone().sub(bulge.clone().multiplyScalar(worldUp.dot(bulge)));
  let normal: THREE.Vector3;
  let toCamera: THREE.Vector3 | null = null;
  if (camera && center) {
    toCamera = new THREE.Vector3().subVectors(camera.position, center);
    if (toCamera.lengthSq() > 1e-8) {
      toCamera.normalize();
      /* 바깥날 축(bulge)에 수직인 부분만 남기면 = 그 축 둘레로 평면을 카메라 쪽에 여는 법선 */
      normal = toCamera.clone().sub(bulge.clone().multiplyScalar(toCamera.dot(bulge)));
    } else {
      normal = fallback.clone();
    }
  } else {
    normal = fallback.clone();
  }
  if (normal.lengthSq() < 1e-4) {
    /* 카메라가 바깥날 축과 거의 나란할 때(정확히 정면/뒤에서) — 위쪽을 기준으로 잡는다.
       반달은 ±y 대칭이라 어느 쪽을 잡아도 모양이 같다. */
    normal = fallback.clone();
  }
  normal.normalize();
  const up = new THREE.Vector3().crossVectors(normal, bulge).normalize();
  return { bulge, up, normal };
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
    /* 가운데가 가장 두껍고 끝은 뾰족한 초승달 — 가운데(angle 0)가 local +x = 볼록한 바깥날 */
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
  /* 두 겹 — 안쪽은 흰 칼날빛, 바깥은 색 기운(검기). 크기는 **사람 크기**(반지름 ~1.0m). */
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
  /** 🌙 v3.17.2 — 캐릭터 기준 자세(play 때 정하고, update 에서 이 위에 팔로스루 회전만 더합니다) */
  const baseQuat = new THREE.Quaternion();
  const size = new THREE.Vector3(1, 1, 1);

  function play(opts: { x: number; z: number; heading: number; y?: number; color?: string; scale?: number }): void {
    count += 1;
    life = show;
    at.x = opts.x;
    at.y = opts.y ?? 1.05;
    at.z = opts.z;
    const { forward } = slashBulge(opts.heading);
    /* 🌙 v3.17.2 — 검기 중심은 **캐릭터 몸**(앞으로 0.12m). 오목한 안쪽이 캐릭터를 감싸고
       볼록한 바깥날이 정면(칼끝이 지나가는 앞쪽)을 향합니다. */
    group.position.set(opts.x + forward.x * SLASH_AHEAD, at.y, opts.z + forward.z * SLASH_AHEAD);
    const scale = (opts.scale ?? 1) * baseScale;
    size.setScalar(scale);
    group.scale.copy(size);
    if (opts.color) {
      (core.material as THREE.MeshBasicMaterial).color.set(opts.color);
      (glow.material as THREE.MeshBasicMaterial).color.set(
        new THREE.Color(opts.color).offsetHSL(0, 0.15, -0.12).getStyle(),
      );
    }

    /* 🌙 v3.17.2 — 자세의 **방향은 heading 만으로**(카메라 무관, 절대 뒤집히지 않음).
       카메라는 바깥날 축 둘레의 기울기(roll)만 정합니다.
       `update()` 는 이 `baseQuat` 위에 팔로스루 회전만 더합니다. */
    const frame = slashFrame(opts.heading, camera, group.position);
    const basis = new THREE.Matrix4().makeBasis(frame.bulge, frame.up, frame.normal);
    baseQuat.setFromRotationMatrix(basis);
    group.quaternion.copy(baseQuat);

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
    /* 칼이 스윙 방향으로 조금 더 지나간 뒤 사라집니다(팔로스루).
       🌙 v3.17.2 — `baseQuat`(정면 고정)을 **지우지 않고** 그 위에 팔로스루 회전만 더합니다.
       (v3.17.1 은 여기서 정면 각도를 덮어써 검기가 등 뒤로 뒤집혔습니다) */
    const spin = -0.35 * t;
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
