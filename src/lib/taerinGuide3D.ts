/**
 * 🧭 길 안내 — 3D 마을·필드에 **목표 핀 + 바닥 화살표**를 그립니다.
 *
 * `[📍 길 안내]` 를 누르면 그 자리로 걸어가며 화살표가 발밑에서 목표 쪽으로 흐릅니다.
 * 마을(`taerinWorld.ts`)과 외곽 필드(`taerinField3D.ts`)가 **같은 도우미**를 씁니다.
 *
 * 가볍게: 화살표는 6개만 돌려 쓰고, 목표에 가까워지면 스스로 사라집니다.
 */

import * as THREE from "three";

export interface GuideTarget {
  x: number;
  z: number;
  /** 이름표(화면 쪽 HTML 배지)에 쓸 이름 */
  label?: string;
}

export interface Guide3D {
  group: THREE.Group;
  set: (target: GuideTarget | null) => void;
  target: () => GuideTarget | null;
  /** 매 프레임 — 내 자리에서 목표 쪽으로 화살표를 놓습니다. */
  update: (dt: number, from: { x: number; z: number }) => void;
  /** 목표까지 남은 거리(없으면 Infinity) */
  distance: (from: { x: number; z: number }) => number;
  /** 가까워졌는지(2.2m 안) */
  arrived: (from: { x: number; z: number }) => boolean;
  dispose: () => void;
}

const ARROW_COUNT = 6;
const ARROW_GAP = 1.6;
const ARROW_START = 1.4;
const ARRIVE = 2.2;

function makePin(): THREE.Group {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 1.35, 6),
    new THREE.MeshBasicMaterial({ color: "#fff4d6" }),
  );
  pole.position.y = 0.9;
  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(0.16, 0.34, 8),
    new THREE.MeshBasicMaterial({ color: "#ffb703" }),
  );
  tip.rotation.x = Math.PI;
  tip.position.y = 0.18;
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 14, 12),
    new THREE.MeshBasicMaterial({ color: "#ff9f1c" }),
  );
  ball.position.y = 1.68;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.38, 0.05, 8, 24),
    new THREE.MeshBasicMaterial({ color: "#ffe9a8", transparent: true, opacity: 0.85 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.14;
  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 10, 8),
    new THREE.MeshBasicMaterial({ color: "#ffd166", transparent: true, opacity: 0.22 }),
  );
  glow.position.y = 1.68;
  group.add(pole, tip, ball, ring, glow);
  group.userData.ball = ball;
  group.userData.glow = glow;
  group.userData.ring = ring;
  return group;
}

/** 바닥에 눕는 화살표 하나(▸ 모양). 로컬 +z 가 가리키는 쪽입니다. */
function makeArrow(): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.5);
  shape.lineTo(-0.4, -0.3);
  shape.lineTo(-0.14, -0.3);
  shape.lineTo(-0.14, -0.5);
  shape.lineTo(0.14, -0.5);
  shape.lineTo(0.14, -0.3);
  shape.lineTo(0.4, -0.3);
  shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      color: "#ff9a1f",
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      // 길바닥·돌길과 겹쳐도 항상 보이게 (바닥보다 살짝 위 + 깊이 검사 끔)
      depthTest: false,
      depthWrite: false,
    }),
  );
  mesh.renderOrder = 3;
  return mesh;
}

export function createGuide(): Guide3D {
  const group = new THREE.Group();
  group.visible = false;
  const pin = makePin();
  group.add(pin);
  const arrows: THREE.Mesh[] = [];
  for (let index = 0; index < ARROW_COUNT; index += 1) {
    const arrow = makeArrow();
    arrow.visible = false;
    arrows.push(arrow);
    group.add(arrow);
  }
  let current: GuideTarget | null = null;
  let elapsed = 0;

  const distanceOf = (from: { x: number; z: number }) =>
    current ? Math.hypot(current.x - from.x, current.z - from.z) : Number.POSITIVE_INFINITY;

  return {
    group,
    set(target) {
      current = target;
      group.visible = Boolean(target);
      if (!target) {
        pin.visible = false;
        for (const arrow of arrows) arrow.visible = false;
        return;
      }
      pin.visible = true;
      pin.position.set(target.x, 0, target.z);
    },
    target: () => current,
    distance: distanceOf,
    arrived(from) {
      return distanceOf(from) <= ARRIVE;
    },
    update(dt, from) {
      if (!current) return;
      elapsed += dt;
      const ball = pin.userData.ball as THREE.Mesh;
      const glow = pin.userData.glow as THREE.Mesh;
      const ring = pin.userData.ring as THREE.Mesh;
      ball.position.y = 1.68 + Math.sin(elapsed * 2.4) * 0.09;
      glow.position.y = ball.position.y;
      glow.scale.setScalar(1 + Math.sin(elapsed * 3.1) * 0.12);
      ring.scale.setScalar(1 + Math.sin(elapsed * 2.4) * 0.08);

      const dx = current.x - from.x;
      const dz = current.z - from.z;
      const total = Math.hypot(dx, dz);
      if (total < ARRIVE + 0.6) {
        for (const arrow of arrows) arrow.visible = false;
        return;
      }
      const ux = dx / total;
      const uz = dz / total;
      const yaw = Math.atan2(ux, uz);
      const flow = (elapsed * 1.1) % ARROW_GAP;
      for (let index = 0; index < arrows.length; index += 1) {
        const arrow = arrows[index];
        const travelled = ARROW_START + flow + index * ARROW_GAP;
        if (travelled > total - 0.4) {
          arrow.visible = false;
          continue;
        }
        arrow.visible = true;
        arrow.position.set(from.x + ux * travelled, 0.14, from.z + uz * travelled);
        arrow.rotation.y = yaw;
        const fade = Math.min(1, Math.max(0.15, 1 - travelled / Math.max(4, total)));
        (arrow.material as THREE.MeshBasicMaterial).opacity = 0.28 + fade * 0.62;
      }
    },
    dispose() {
      group.removeFromParent();
      group.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.geometry.dispose();
          const material = node.material;
          if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
          else material.dispose();
        }
      });
    },
  };
}
