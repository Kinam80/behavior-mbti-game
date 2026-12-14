/**
 * 🎣 3D 호수 낚시터 장면 (v3.7.0).
 *
 * - 넓은 호수·나무 데크·나룻배·갈대·먼 산. 아바타는 데크 끝에 서서 오른손에 낚싯대를 듭니다.
 * - `cast()` 찌가 포물선으로 날아가 물에 앉고, `bite()` 찌가 쑥 내려가며 물결이 퍼집니다.
 * - `setReel(pulling, tension, progress)` 릴을 감으면 팔을 돌리고 몸을 젖히며, 찌가 데크 쪽으로 다가옵니다.
 * - `land(fish)` 물고기가 물 밖으로 튀어 올라 아바타 손으로 날아옵니다.
 */

import * as THREE from "three";
import { buildAvatarFigure, type Figure } from "./taerinWorldArt";
import { mountVrmAvatar } from "./taerinVrm";
import { isMobileLike, scenePixelRatio } from "./taerinPerf";
import { REST_VALUES } from "./taerinPoses";
import type { AvatarParts } from "./taerinAvatar";
import type { FishDef } from "./taerinFishing";

export interface LakeOptions {
  canvas: HTMLCanvasElement;
  avatar: AvatarParts;
  reducedMotion?: boolean;
  /** 🧍 v3.8.0 — VRM 아바타 쓰기(기본 켜짐) */
  vrm?: boolean;
}

export interface Lake3D {
  frame: () => void;
  resize: (width: number, height: number) => void;
  cast: (targetX: number) => void;
  bite: () => void;
  /** 🎣 v3.9.5 — 찌의 화면 좌표 — 입질 순간 `!` 를 찌 위에 띄웁니다 */
  bobberScreen: () => { x: number; y: number; visible: boolean };
  setReel: (pulling: boolean, tension: number, progress: number) => void;
  land: (fish: FishDef) => void;
  miss: () => void;
  reset: () => void;
  state: () => {
    phase: string;
    bobber: { x: number; z: number };
    tension: number;
    progress: number;
    /** 🐞 v3.9.0 — 검사용: VRM 이 섰는지 · 인형이 감춰졌는지 */
    vrmReady: boolean;
    bodyVisible: boolean;
  };
  dispose: () => void;
}

const WATER_Y = 0.02;
const DECK_Z = 4.2;

function buildWater(): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(64, 46, 40, 28);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshPhongMaterial({
    color: "#4fa6d8",
    emissive: "#1b6f9a",
    emissiveIntensity: 0.28,
    shininess: 90,
    transparent: true,
    opacity: 0.94,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(0, WATER_Y, -12);
  return mesh;
}

function buildDock(): THREE.Group {
  const group = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ color: "#b98552" });
  const dark = new THREE.MeshLambertMaterial({ color: "#8f633c" });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.22, 10.4), wood);
  deck.position.set(0, 0.18, DECK_Z);
  group.add(deck);
  for (let i = 0; i < 11; i += 1) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.03, 0.14), dark);
    plank.position.set(0, 0.31, DECK_Z - 5 + i * 1.0);
    group.add(plank);
  }
  for (const x of [-2.5, 2.5]) {
    for (const z of [DECK_Z - 4.6, DECK_Z + 4.6]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.6, 8), dark);
      post.position.set(x, 0.0, z);
      group.add(post);
    }
  }
  // 난간
  for (const x of [-2.55, 2.55]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 9.4), dark);
    rail.position.set(x, 0.9, DECK_Z);
    group.add(rail);
  }
  // 갈대·수련
  for (const [x, z] of [[-7.4, 1.2], [-6.2, -2.4], [6.8, 0.4], [7.6, -4.6], [-8.2, -6.8]] as const) {
    const reed = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.5, 5), new THREE.MeshLambertMaterial({ color: "#7faa4f" }));
    reed.position.set(x, 0.75, z);
    group.add(reed);
  }
  // 나룻배
  const boat = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.4, 1.1), new THREE.MeshLambertMaterial({ color: "#c98d55" }));
  boat.add(hull);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.8), new THREE.MeshLambertMaterial({ color: "#a87b52" }));
  seat.position.y = 0.24;
  boat.add(seat);
  boat.position.set(-9.2, 0.2, -5.6);
  boat.rotation.y = 0.5;
  group.add(boat);
  return group;
}

function buildScenery(): THREE.Group {
  const group = new THREE.Group();
  // 먼 산
  for (const [x, z, r, color] of [
    [-18, -30, 7, "#8fb7a2"],
    [16, -34, 9, "#7ea78f"],
    [0, -40, 12, "#6f9b86"],
  ] as const) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshLambertMaterial({ color }));
    hill.position.set(x, -r * 0.55, z);
    hill.scale.y = 0.7;
    group.add(hill);
  }
  // 데크 옆 나무
  for (const [x, z] of [[-7.5, 6.4], [7.2, 7.0]] as const) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 2.4, 7), new THREE.MeshLambertMaterial({ color: "#8a6a4f" }));
    trunk.position.set(x, 1.2, z);
    group.add(trunk);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(1.4, 10, 8), new THREE.MeshLambertMaterial({ color: "#7fc48f" }));
    leaf.position.set(x, 2.9, z);
    group.add(leaf);
  }
  return group;
}

export function createLake(options: LakeOptions): Lake3D {
  const { canvas } = options;
  const reduced = options.reducedMotion ?? false;
  /* ⚡ v3.9.0 — 폰은 pixelRatio 1.5 상한 · MSAA 끔. */
  const mobile = isMobileLike();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, alpha: false });
  renderer.setPixelRatio(scenePixelRatio(window.devicePixelRatio || 1, mobile));
  renderer.setSize(canvas.clientWidth || 390, canvas.clientHeight || 640, false);

  const scene = new THREE.Scene();
  const skyCanvas = document.createElement("canvas");
  skyCanvas.width = 4;
  skyCanvas.height = 256;
  const skyCtx = skyCanvas.getContext("2d");
  if (skyCtx) {
    const gradient = skyCtx.createLinearGradient(0, 0, 0, 256);
    gradient.addColorStop(0, "#8fd0ff");
    gradient.addColorStop(0.55, "#d8f0ff");
    gradient.addColorStop(1, "#fff3d8");
    skyCtx.fillStyle = gradient;
    skyCtx.fillRect(0, 0, 4, 256);
  }
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  scene.background = skyTex;

  const hemi = new THREE.HemisphereLight(0xffffff, 0x8fb7a2, 1.35);
  scene.add(hemi);
  const ambient = new THREE.AmbientLight(0xffffff, 0.35);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.25);
  sun.position.set(-6, 12, 8);
  scene.add(sun);

  const water = buildWater();
  scene.add(water);
  scene.add(buildDock());
  scene.add(buildScenery());

  // 아바타 — 데크 끝, 호수를 바라봅니다.
  const figure: Figure = buildAvatarFigure(options.avatar, false);
  figure.root.position.set(0, 0.32, DECK_Z + 2.6);
  figure.root.rotation.y = Math.PI;
  scene.add(figure.root);

  // 🧍 v3.8.0 — 낚시터에서도 마을과 같은 VRM 아바타(낚싯대는 VRM 오른손에).
  // 🞞 v3.9.0 — VRM 을 쓰면 처음부터 인형 몸을 감추고, 낚싯대도 **손뼈 월드 방향**에 맞게 쥔다.
  if (options.vrm !== false) figure.body.visible = false;
  const vrm = options.vrm === false
    ? null
    : mountVrmAvatar({
        parent: figure.root,
        gender: options.avatar.gender === "boy" ? "boy" : "girl",
        delayMs: 0,
        onReady: (rig) => {
          figure.body.visible = false;
          const hand = rig.rightHand();
          if (!hand) return;
          figure.arms[1].remove(rod);
          hand.add(rod);
          rod.position.set(0, 0.02, 0.02);
          rod.scale.setScalar(0.85 / Math.max(0.001, rig.scale()));
          // 낚싯대(로컬 +Y)가 앞·위로 뻗게 — 인형의 고정 각도(-1.05)는 VRM 손 축에서 맞지 않습니다.
          const forward = new THREE.Vector3(
            Math.sin(figure.root.rotation.y),
            0,
            Math.cos(figure.root.rotation.y),
          );
          rig.aimInHand(rod, forward.multiplyScalar(0.95).add(new THREE.Vector3(0, 0.55, 0)));
        },
        onFail: () => {
          figure.body.visible = true;
        },
      });

  // 낚싯대 — 오른손에 쥐고 앞으로 뻗습니다.
  const rod = new THREE.Group();
  const stick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.028, 2.6, 6),
    new THREE.MeshLambertMaterial({ color: "#c9a06a" }),
  );
  stick.position.y = 1.3;
  rod.add(stick);
  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 0.24, 8),
    new THREE.MeshLambertMaterial({ color: "#5b4a3a" }),
  );
  grip.position.y = 0.12;
  rod.add(grip);
  rod.position.set(0.02, -0.3, 0);
  rod.rotation.x = -1.05;
  figure.arms[1].add(rod);

  // 찌와 줄
  const bobber = new THREE.Group();
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshLambertMaterial({ color: "#ff5e6e", emissive: "#ff2a3f", emissiveIntensity: 0.25 }));
  top.position.y = 0.14;
  bobber.add(top);
  const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshLambertMaterial({ color: "#ffffff" }));
  bobber.add(bottom);
  bobber.visible = false;
  scene.add(bobber);

  const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: "#f6f8ff", transparent: true, opacity: 0.75 }));
  line.visible = false;
  scene.add(line);

  // 물결 링
  const rings: { mesh: THREE.Mesh; age: number }[] = [];
  for (let i = 0; i < 3; i += 1) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.2, 0.28, 24),
      new THREE.MeshBasicMaterial({ color: "#e8fbff", transparent: true, opacity: 0, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    scene.add(ring);
    rings.push({ mesh: ring, age: 2 });
  }

  // 낚인 물고기 연출
  let fishMesh: THREE.Mesh | null = null;
  let fishStart = 0;

  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 120);
  camera.position.set(0, 4.6, DECK_Z + 8.4);
  camera.lookAt(0, 1.2, -2);
  const cameraBase = camera.position.clone();

  let phase = "ready";
  /** 🎣 v3.9.5 — 찌의 화면 좌표를 재기 위한 캔버스 크기 */
  let viewWidth = canvas.clientWidth || 390;
  let viewHeight = canvas.clientHeight || 640;
  let elapsed = 0;
  let bobberFrom = new THREE.Vector3();
  let bobberTo = new THREE.Vector3(0, WATER_Y, -4);
  let castStart = 0;
  let castTarget = -4;
  let biteStart = -1;
  let tension = 0.35;
  let progress = 0;
  let pulling = false;

  function rodTip(): THREE.Vector3 {
    figure.root.updateMatrixWorld(true);
    const tip = new THREE.Vector3(0, 2.5, 0);
    rod.localToWorld(tip);
    return tip;
  }

  function placeLine(): void {
    const tip = rodTip();
    const positions = lineGeo.getAttribute("position") as THREE.BufferAttribute;
    positions.setXYZ(0, tip.x, tip.y, tip.z);
    positions.setXYZ(1, bobber.position.x, bobber.position.y + 0.1, bobber.position.z);
    positions.needsUpdate = true;
    lineGeo.computeBoundingSphere();
  }

  function spawnRing(x: number, z: number): void {
    const ring = rings.find((entry) => entry.age >= 1) ?? rings[0];
    ring.age = 0;
    ring.mesh.position.set(x, 0.07, z);
    ring.mesh.scale.setScalar(0.5);
    const material = ring.mesh.material as THREE.MeshBasicMaterial;
    material.opacity = 0.75;
  }

  let raf = 0;
  let last = performance.now();

  function frame(): void {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    elapsed += dt;

    // 물결 — 정점을 살짝 흔듭니다(32×28 이라 가볍습니다).
    if (!reduced) {
      const positions = (water.geometry as THREE.PlaneGeometry).getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < positions.count; i += 1) {
        const x = positions.getX(i);
        const z = -positions.getZ(i);
        positions.setY(i, Math.sin(x * 0.55 + elapsed * 1.6) * 0.09 + Math.sin(z * 0.42 + elapsed * 1.1) * 0.07);
      }
      positions.needsUpdate = true;
      water.geometry.computeVertexNormals();
    }

    // 찌 포물선
    if (phase === "casting") {
      const t = Math.min(1, (now - castStart) / 700);
      const start = rodTip();
      bobberFrom.copy(start);
      bobberTo.set(castTarget, WATER_Y, -4.6 - Math.abs(castTarget) * 0.35);
      const x = start.x + (bobberTo.x - start.x) * t;
      const z = start.z + (bobberTo.z - start.z) * t;
      const y = start.y + (bobberTo.y - start.y) * t + Math.sin(Math.PI * t) * 3.4;
      bobber.position.set(x, y, z);
      rod.rotation.x = -1.05 - Math.sin(Math.PI * t) * 0.5;
      if (t >= 1) {
        phase = "waiting";
        spawnRing(bobber.position.x, bobber.position.z);
      }
    } else if (phase === "waiting") {
      bobber.position.y = WATER_Y + 0.06 + Math.sin(elapsed * 2.2) * 0.03;
      rod.rotation.x += (-1.0 - rod.rotation.x) * Math.min(1, dt * 4);
    } else if (phase === "bite") {
      const dip = Math.max(0, Math.sin((now - biteStart) / 140)) * 0.34;
      bobber.position.y = WATER_Y - dip;
      if (Math.random() < 0.08) spawnRing(bobber.position.x, bobber.position.z);
      rod.rotation.x += (-1.18 - rod.rotation.x) * Math.min(1, dt * 8);
    } else if (phase === "reeling") {
      // 찌가 데크 쪽으로 — 진행이 높을수록 가까이.
      bobber.position.x += (0 - bobber.position.x) * Math.min(1, dt * (0.5 + progress));
      bobber.position.z += (DECK_Z - 1.2 - bobber.position.z) * Math.min(1, dt * (0.35 + progress));
      bobber.position.y = WATER_Y + Math.sin(elapsed * 6) * 0.04;
      figure.body.rotation.x = -0.1 - tension * 0.16;
      figure.arms[1].rotation.x = -1.1 + Math.sin(elapsed * (pulling ? 9 : 3)) * (pulling ? 0.4 : 0.08);
      figure.arms[0].rotation.x = -0.55;
      rod.rotation.x = -1.18 - tension * 0.2;
      if (Math.random() < (pulling ? 0.14 : 0.04)) spawnRing(bobber.position.x, bobber.position.z);
    } else if (phase === "landed" && fishMesh) {
      const t = Math.min(1, (now - fishStart) / 900);
      const x = bobber.position.x + (figure.root.position.x - bobber.position.x) * t;
      const z = bobber.position.z + (figure.root.position.z - 0.4 - bobber.position.z) * t;
      const y = WATER_Y + Math.sin(Math.PI * t) * 2.6;
      fishMesh.position.set(x, y, z);
      fishMesh.rotation.y += dt * 8;
      figure.arms[0].rotation.x = -1.2 * t;
      figure.arms[1].rotation.x = -1.2 * t;
      rod.rotation.x = -1.5;
      if (t >= 1) fishMesh.visible = false;
    } else {
      figure.body.rotation.x *= 0.9;
      figure.arms[0].rotation.x *= 0.9;
      figure.arms[1].rotation.x *= 0.9;
      rod.rotation.x += (-1.05 - rod.rotation.x) * Math.min(1, dt * 4);
    }

    // 이름표 없이도 — 아바타 숨쉬기
    if (phase !== "reeling") figure.body.position.y = Math.sin(elapsed * 1.4) * 0.012;

    /* 🧍 VRM — 낚싯대를 든 오른팔은 앞으로, 왼팔은 살짝 굽혀 받칩니다. */
    if (vrm) {
      const castLift = phase === "casting" ? 1 : phase === "ready" ? 0 : 0.85;
      const reel = phase === "reeling" ? Math.sin(elapsed * (8)) * 0.12 : 0;
      vrm.update({
        swing: 0,
        walking: false,
        idle: elapsed,
        pose: REST_VALUES,
        poseWeight: 0,
        rod: { raise: castLift, reel, left: phase === "reeling" ? 0.55 : 0.2 },
      });
    }

    // 링 퍼지기
    for (const entry of rings) {
      // 음수 age 는 잠시 기다렸다가 퍼지는 예약된 링입니다(물결이 연달아 나가게).
      if (entry.age < 0) {
        entry.age = entry.age + dt;
        entry.mesh.visible = false;
        continue;
      }
      entry.mesh.visible = true;
      entry.age = Math.min(2, entry.age + dt);
      const k = entry.age;
      entry.mesh.scale.setScalar(0.5 + k * 4.6);
      (entry.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.8 * (1 - k));
    }

    bobber.visible = phase !== "ready";
    line.visible = bobber.visible;
    if (bobber.visible) placeLine();

    // 카메라 살짝 흔들림 + 낚시 중엔 당겨서 손맛
    const zoom = phase === "reeling" ? 0.9 : 1;
    camera.position.x += (cameraBase.x * zoom - camera.position.x) * Math.min(1, dt * 3);
    camera.position.y += (cameraBase.y * zoom - camera.position.y) * Math.min(1, dt * 3);
    camera.position.z += (cameraBase.z - camera.position.z) * Math.min(1, dt * 3);

    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }

  raf = requestAnimationFrame(frame);

  function makeFishMesh(fish: FishDef): void {
    if (fishMesh) {
      scene.remove(fishMesh);
      fishMesh.geometry.dispose();
      (fishMesh.material as THREE.Material).dispose();
    }
    fishMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 12, 8),
      new THREE.MeshLambertMaterial({ color: fish.color, emissive: fish.color, emissiveIntensity: 0.25 }),
    );
    fishMesh.scale.set(1.6, 0.8, 0.7);
    const tail = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.5, 4),
      new THREE.MeshLambertMaterial({ color: fish.color }),
    );
    tail.rotation.z = Math.PI / 2;
    tail.position.x = -0.55;
    fishMesh.add(tail);
    scene.add(fishMesh);
  }

  return {
    frame: () => undefined,
    resize(width: number, height: number): void {
      if (width <= 0 || height <= 0) return;
      viewWidth = width;
      viewHeight = height;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    cast(targetX: number): void {
      phase = "casting";
      castStart = performance.now();
      castTarget = Math.max(-9, Math.min(9, targetX));
      bobber.visible = true;
    },
    bite(): void {
      phase = "bite";
      biteStart = performance.now();
      // 🎣 v3.9.5 — 물결 링을 겹쳐 퍼뜨립니다(물 위에서도 "지금이다"가 보이게).
      spawnRing(bobber.position.x, bobber.position.z);
      const queued = rings.find((entry) => entry.age >= 1);
      if (queued) {
        queued.age = -0.26;
        queued.mesh.position.set(bobber.position.x, 0.07, bobber.position.z);
        queued.mesh.scale.setScalar(0.5);
        (queued.mesh.material as THREE.MeshBasicMaterial).opacity = 0.75;
      }
    },
    bobberScreen(): { x: number; y: number; visible: boolean } {
      const point = bobber.position.clone().project(camera);
      const visible = bobber.visible && point.z < 1 && Math.abs(point.x) < 1.4 && Math.abs(point.y) < 1.4;
      return {
        x: Math.round((point.x * 0.5 + 0.5) * viewWidth),
        y: Math.round((-point.y * 0.5 + 0.5) * viewHeight),
        visible,
      };
    },
    setReel(nextPulling: boolean, nextTension: number, nextProgress: number): void {
      phase = "reeling";
      pulling = nextPulling;
      tension = nextTension;
      progress = nextProgress;
    },
    land(fish: FishDef): void {
      phase = "landed";
      makeFishMesh(fish);
      fishStart = performance.now();
      if (fishMesh) fishMesh.position.set(bobber.position.x, 0.4, bobber.position.z);
    },
    miss(): void {
      phase = "waiting";
      bobber.visible = false;
      line.visible = false;
    },
    reset(): void {
      phase = "ready";
      bobber.visible = false;
      line.visible = false;
      tension = 0.35;
      progress = 0;
      figure.body.rotation.x = 0;
      if (fishMesh) {
        scene.remove(fishMesh);
        fishMesh = null;
      }
    },
    state: () => ({
      phase,
      bobber: { x: Math.round(bobber.position.x * 100) / 100, z: Math.round(bobber.position.z * 100) / 100 },
      tension,
      progress,
      vrmReady: Boolean(vrm?.ready()),
      bodyVisible: figure.body.visible,
    }),
    dispose(): void {
      cancelAnimationFrame(raf);
      scene.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
        else material?.dispose();
      });
      renderer.dispose();
    },
  };
}
