/**
 * 🌳 태린이 지도 — 3D 마을 길.
 *
 * 카메라는 내 캐릭터 **뒤쪽 위**에서 길을 내려다봅니다. 길을 누르면 그 자리로 아장아장
 * 걸어가고, 위아래로 끌면 앞뒤로 걸어갑니다. 길 양옆 건물·동물을 누르면 각자 할 일을 합니다.
 *
 * 가볍게 돌도록
 * - 외부 모델(GLB) 없이 기본 도형만, 정적인 것은 정점 색을 구워 한 메시로 합칩니다.
 * - 진짜 그림자 맵 대신 발밑 동그란 그림자를 씁니다.
 * - 픽셀 비율은 2 를 넘기지 않습니다.
 */

import * as THREE from "three";
import {
  CLOUD_SPOTS,
  CROSSWALK_Z,
  START_POSITION,
  WORLD_PLACES,
  clampWalk,
  type WorldPlace,
} from "./taerinWorldPlaces";
import {
  buildAvatarFigure,
  buildCar,
  buildCloud,
  buildCritter,
  buildKid,
  buildPlace,
  makeCrossing,
  makeDistantHills,
  makeFlowers,
  makeFurniture,
  makeGround,
  makeLamps,
  makePath,
  makeSky,
  makeTrees,
  type CarKind,
  type CritterId,
  type Figure,
  type MulboraLook,
} from "./taerinWorldArt";
import type { AvatarParts } from "./taerinAvatar";

export type WorldHitData = { kind: "place"; place: WorldPlace } | { kind: "critter"; id: CritterId };

export interface WorldBeat {
  key: string;
  x: number;
  y: number;
  visible: boolean;
  /** 가까울수록 진하게 — 멀리 있는 이름표가 화면을 덮지 않게 */
  opacity: number;
}

export interface TaerinWorld {
  anchors: { key: string; object: THREE.Object3D }[];
  frame: (dt: number) => void;
  resize: (width: number, height: number) => void;
  hitTest: (ndcX: number, ndcY: number) => WorldHitData | null;
  walkToPointer: (ndcX: number, ndcY: number) => void;
  dragBy: (dx: number, dy: number) => void;
  endDrag: () => void;
  nudge: (id: CritterId) => void;
  walkTo: (x: number, z: number) => void;
  playerPosition: () => { x: number; z: number };
  syncLabels: (width: number, height: number, emit: (beat: WorldBeat) => void) => void;
  dispose: () => void;
}

export interface WorldOptions {
  canvas: HTMLCanvasElement;
  avatar: AvatarParts;
  star?: boolean;
  mulboraLook?: MulboraLook;
  reducedMotion?: boolean;
  /** 마지막으로 서 있던 자리 — 건물에 들어갔다 돌아와도 그 자리에 섭니다 */
  startAt?: { x: number; z: number } | null;
  onContextLost?: () => void;
}

const PLAYER_SPEED = 2.7;
const DRAG_SCALE = 0.028;
const CAMERA_BACK = 7.6;
const CAMERA_HEIGHT = 4.35;
const LABEL_FADE_START = 15;
const LABEL_FADE_END = 27;

/** 위아래로 오가는 값(장식 아이가 걷는 데 씁니다) */
function pingPong(value: number, span: number): { distance: number; forward: boolean } {
  const cycle = ((value % (span * 2)) + span * 2) % (span * 2);
  return { distance: cycle < span ? cycle : span * 2 - cycle, forward: cycle < span };
}

export function createTaerinWorld(options: WorldOptions): TaerinWorld {
  const { canvas, avatar, star = false, reducedMotion = false } = options;

  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const renderer = new THREE.WebGLRenderer({
    canvas,
    // 고해상도 화면에서는 픽셀이 촘촘해 계단이 보이지 않으니 MSAA 를 끕니다(폰에서 훨씬 가볍습니다).
    antialias: ratio < 1.5,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(canvas.clientWidth || 390, canvas.clientHeight || 844, false);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#bfe3ff");
  scene.fog = new THREE.Fog("#d8efff", 38, 82);

  const camera = new THREE.PerspectiveCamera(
    58,
    (canvas.clientWidth || 390) / (canvas.clientHeight || 844),
    0.1,
    240,
  );
  const spawn = clampWalk(options.startAt?.x ?? START_POSITION.x, options.startAt?.z ?? START_POSITION.z);
  camera.position.set(spawn.x * 0.52, CAMERA_HEIGHT, spawn.z + CAMERA_BACK);

  /* ---------------- 빛 ---------------- */
  scene.add(new THREE.HemisphereLight(0xdff3ff, 0xa8c98d, 1.15));
  const sun = new THREE.DirectionalLight(0xfff4df, 1.3);
  sun.position.set(9, 16, 10);
  scene.add(sun);

  /* ---------------- 하늘·땅·길 ---------------- */
  scene.add(makeSky());
  scene.add(makeDistantHills());
  scene.add(makeGround());
  scene.add(makePath());
  scene.add(makeCrossing(CROSSWALK_Z));
  scene.add(makeTrees());
  scene.add(makeFlowers());
  scene.add(makeLamps());
  scene.add(makeFurniture());

  /* ---------------- 누를 수 있는 것들 ---------------- */
  const pickables: THREE.Object3D[] = [];
  const anchors: { key: string; object: THREE.Object3D }[] = [];

  for (const place of WORLD_PLACES) {
    const { group, anchorY } = buildPlace(place.id, place.side);
    group.position.set(place.x, 0, place.z);
    group.userData.hit = { kind: "place", place } satisfies WorldHitData;
    scene.add(group);
    pickables.push(group);

    const anchor = new THREE.Object3D();
    anchor.position.set(0, anchorY, 0);
    group.add(anchor);
    anchors.push({ key: `place:${place.id}`, object: anchor });
  }

  const clouds = CLOUD_SPOTS.map((spot, index) => {
    const cloud = buildCloud(spot.x, spot.y, spot.z, 500 + index * 13);
    cloud.group.userData.hit = {
      kind: "place",
      place: {
        id: spot.id,
        name: spot.name,
        emoji: "☁️",
        desc: "아직 길이 나지 않았어요",
        side: "right",
        x: spot.x,
        z: spot.z,
        labelY: spot.y,
        action: { kind: "soon" },
      },
    } satisfies WorldHitData;
    scene.add(cloud.group);
    pickables.push(cloud.group);
    anchors.push({ key: `place:${spot.id}`, object: cloud.anchor });
    return cloud;
  });

  /* ---------------- 동물·산타·어른·물보라 ---------------- */
  const critterSpots: { id: CritterId; x: number; z: number; turn: number }[] = [
    { id: "adult", x: 2.55, z: 14.4, turn: -0.5 },
    { id: "cat", x: 2.55, z: 5.2, turn: -0.35 },
    { id: "mulbora", x: 2.2, z: 10.6, turn: -0.4 },
    { id: "dog", x: -2.62, z: 1.9, turn: 0.4 },
    { id: "elephant", x: 3.0, z: -6.6, turn: -0.3 },
    { id: "gorilla", x: -2.95, z: -15.4, turn: 0.35 },
    { id: "santa", x: 2.85, z: -19.6, turn: -0.4 },
  ];

  const critters = critterSpots.map((spot) => {
    const critter = buildCritter(spot.id, spot.id === "mulbora" ? options.mulboraLook : "none");
    critter.group.position.set(spot.x, 0, spot.z);
    critter.group.rotation.y = spot.turn;
    critter.group.userData.hit = { kind: "critter", id: spot.id } satisfies WorldHitData;
    critter.group.userData.baseY = 0;
    scene.add(critter.group);
    pickables.push(critter.group);
    anchors.push({ key: `bubble:${spot.id}`, object: critter.anchor });
    return critter;
  });

  /* ---------------- 내 캐릭터 ---------------- */
  const figure = buildAvatarFigure(avatar, star);
  figure.root.position.set(spawn.x, 0, spawn.z);
  figure.root.rotation.y = Math.PI;
  scene.add(figure.root);
  anchors.push({ key: "player", object: figure.headTop });

  const player = {
    x: spawn.x,
    z: spawn.z,
    heading: Math.PI,
    target: null as { x: number; z: number } | null,
    phase: 0,
    swing: 0,
    walkHold: 0,
  };

  /* ---------------- 같이 걷는 아이들 ---------------- */
  const walkers = [
    { figure: buildKid("#ffd166", "#4a3f3a", "#ffd6bf"), x: 1.1, speed: 0.75, offset: 3 },
    { figure: buildKid("#8fd6c4", "#2e2836", "#d9a06f"), x: -1.2, speed: 0.6, offset: 17 },
  ];
  for (const walker of walkers) scene.add(walker.figure.root);

  /* ---------------- 지나가는 자동차 ---------------- */
  const cars: { group: THREE.Group; kind: CarKind; lane: number; speed: number; offset: number }[] = [
    { group: buildCar("sedan"), kind: "sedan", lane: -1, speed: 4.4, offset: 6 },
    { group: buildCar("bus"), kind: "bus", lane: 1, speed: 3.1, offset: 26 },
    { group: buildCar("truck"), kind: "truck", lane: -1, speed: 5.2, offset: 44 },
  ];
  for (const car of cars) {
    car.group.position.set(0, 0, CROSSWALK_Z + car.lane);
    scene.add(car.group);
  }

  /* ---------------- 하늘을 나는 새 ---------------- */
  const birds: THREE.Group[] = [];
  for (let i = 0; i < 3; i += 1) {
    const bird = new THREE.Group();
    const wing = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.58, 3),
      new THREE.MeshLambertMaterial({ color: "#9aa4bb", flatShading: true }),
    );
    wing.rotation.z = Math.PI / 2;
    bird.add(wing);
    bird.position.set(0, 12 + i * 1.4, -18 - i * 4);
    bird.rotation.y = 0.4 * i;
    scene.add(bird);
    birds.push(bird);
  }

  /* ---------------- 입력 ---------------- */
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPoint = new THREE.Vector3();
  const bounce = new Map<CritterId, number>();

  const contextLost = (event: Event) => {
    event.preventDefault();
    options.onContextLost?.();
  };
  canvas.addEventListener("webglcontextlost", contextLost as EventListener, false);

  /* ---------------- 화질 자동 조절 ----------------
   * 처음 1초 동안 프레임이 느리면(저사양 폰) 해상도를 낮춰 부드럽게 만듭니다. */
  let quality = ratio;
  let viewWidth = canvas.clientWidth || 390;
  let viewHeight = canvas.clientHeight || 844;
  let sampleTime = 0;
  let sampleFrames = 0;
  let tuned = false;

  function tuneQuality(dt: number): void {
    if (tuned) return;
    sampleTime += dt;
    sampleFrames += 1;
    if (sampleFrames < 45) return;
    tuned = true;
    if (sampleTime / sampleFrames > 0.03 && quality > 1.05) {
      quality = Math.max(1, quality * 0.7);
      renderer.setPixelRatio(quality);
      renderer.setSize(viewWidth, viewHeight, false);
    }
  }

  /* ---------------- 움직임 ---------------- */
  let elapsed = 0;

  function updatePlayer(dt: number): void {
    let moving = false;

    if (player.target) {
      const dx = player.target.x - player.x;
      const dz = player.target.z - player.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 0.09) {
        player.target = null;
        player.x = clampWalk(player.x, player.z).x;
      } else {
        const step = Math.min(distance, PLAYER_SPEED * dt);
        player.x += (dx / distance) * step;
        player.z += (dz / distance) * step;
        player.heading = Math.atan2(dx, dz);
        moving = true;
      }
    }

    if (player.walkHold > 0) {
      player.walkHold = Math.max(0, player.walkHold - dt);
      moving = true;
    }

    const targetSwing = reducedMotion ? 0 : moving ? 1 : 0;
    player.swing += (targetSwing - player.swing) * Math.min(1, dt * 10);
    player.phase += dt * 9 * (0.35 + player.swing);

    const swing = Math.sin(player.phase) * 0.62 * player.swing;
    figure.legs[0].rotation.x = swing;
    figure.legs[1].rotation.x = -swing;
    figure.arms[0].rotation.x = -swing * 0.72;
    figure.arms[1].rotation.x = swing * 0.72;
    figure.body.position.y =
      Math.abs(Math.sin(player.phase)) * 0.055 * player.swing +
      (player.swing < 0.2 ? Math.sin(elapsed * 1.6) * 0.012 : 0);

    figure.root.position.set(player.x, 0, player.z);
    figure.root.rotation.y = player.heading;

    if (figure.star) {
      figure.star.rotation.y += dt * 1.8;
      figure.star.position.y = 2.16 + Math.sin(elapsed * 2.2) * 0.05;
    }
  }

  const lookTarget = new THREE.Vector3();
  function updateCamera(dt: number): void {
    const k = 1 - Math.exp(-4.2 * dt);
    const desiredX = player.x * 0.52;
    const desiredZ = player.z + CAMERA_BACK;
    camera.position.x += (desiredX - camera.position.x) * k;
    camera.position.z += (desiredZ - camera.position.z) * k;
    camera.position.y = CAMERA_HEIGHT + Math.sin(player.phase) * 0.02 * player.swing;
    lookTarget.set(player.x * 0.32, 1.2, player.z - 6.2);
    camera.lookAt(lookTarget);
  }

  function updateWalkers(): void {
    const span = 28;
    walkers.forEach((walker, index) => {
      const { distance, forward } = pingPong(elapsed * walker.speed + walker.offset, span);
      const z = forward ? 15 - distance : -13 + distance;
      walker.figure.root.position.set(walker.x, 0, z);
      walker.figure.root.rotation.y = forward ? Math.PI : 0;
      const phase = elapsed * 8 + index;
      const swing = reducedMotion ? 0 : Math.sin(phase) * 0.5;
      walker.figure.legs[0].rotation.x = swing;
      walker.figure.legs[1].rotation.x = -swing;
      walker.figure.arms[0].rotation.x = -swing * 0.8;
      walker.figure.arms[1].rotation.x = swing * 0.8;
      walker.figure.body.position.y = Math.abs(Math.sin(phase)) * 0.04;
    });
  }

  function updateCars(): void {
    for (const car of cars) {
      const span = 76;
      const x = ((car.offset + elapsed * car.speed) % span) - span / 2;
      car.group.position.set(x, 0, CROSSWALK_Z + car.lane);
      car.group.rotation.y = car.lane < 0 ? 0 : Math.PI;
    }
  }

  function updateBirds(): void {
    birds.forEach((bird, index) => {
      const angle = elapsed * (0.22 + index * 0.04) + index * 2.1;
      const radius = 16 + index * 5;
      bird.position.set(Math.cos(angle) * radius, 11 + index * 1.5 + Math.sin(elapsed + index) * 0.6, -14 + Math.sin(angle) * radius * 0.7);
      bird.rotation.y = -angle;
    });
  }

  function frame(dt: number): void {
    const step = Math.min(0.05, Math.max(0.001, dt));
    elapsed += step;
    tuneQuality(step);

    updatePlayer(step);
    updateCamera(step);
    updateWalkers();
    updateCars();
    if (!reducedMotion) updateBirds();

    for (const critter of critters) {
      critter.update(elapsed);
      const started = bounce.get(critter.id);
      if (started !== undefined) {
        const k = Math.max(0, 1 - (elapsed - started) / 0.55);
        critter.group.position.y = Math.sin((1 - k) * Math.PI) * 0.3 * (k > 0 ? 1 : 0);
        if (k <= 0) {
          bounce.delete(critter.id);
          critter.group.position.y = 0;
        }
      }
    }

    for (const cloud of clouds) cloud.update(elapsed);

    renderer.render(scene, camera);
  }

  /* ---------------- 화면 좌표 ---------------- */
  const projected = new THREE.Vector3();
  function syncLabels(width: number, height: number, emit: (beat: WorldBeat) => void): void {
    for (const anchor of anchors) {
      anchor.object.getWorldPosition(projected);
      const distance = projected.distanceTo(camera.position);
      projected.project(camera);
      const onScreen =
        projected.z < 1 && Math.abs(projected.x) < 1.25 && Math.abs(projected.y) < 1.25;
      const fade = THREE.MathUtils.clamp(
        (LABEL_FADE_END - distance) / (LABEL_FADE_END - LABEL_FADE_START),
        0,
        1,
      );
      emit({
        key: anchor.key,
        x: (projected.x * 0.5 + 0.5) * width,
        y: (-projected.y * 0.5 + 0.5) * height,
        visible: onScreen && fade > 0.02,
        opacity: fade,
      });
    }
  }

  /* ---------------- 누르기 ---------------- */
  function hitTest(ndcX: number, ndcY: number): WorldHitData | null {
    ndc.set(ndcX, ndcY);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(pickables, true);
    for (const hit of hits) {
      let node: THREE.Object3D | null = hit.object;
      while (node) {
        const data = node.userData.hit as WorldHitData | undefined;
        if (data) return data;
        node = node.parent;
      }
    }
    return null;
  }

  function walkToPointer(ndcX: number, ndcY: number): void {
    ndc.set(ndcX, ndcY);
    raycaster.setFromCamera(ndc, camera);
    if (!raycaster.ray.intersectPlane(groundPlane, hitPoint)) return;
    const point = clampWalk(hitPoint.x, hitPoint.z);
    player.target = point;
  }

  function walkTo(x: number, z: number): void {
    player.target = clampWalk(x, z);
  }

  function dragBy(dx: number, dy: number): void {
    player.target = null;
    const next = clampWalk(player.x + dx * DRAG_SCALE, player.z + dy * DRAG_SCALE);
    const movedX = next.x - player.x;
    const movedZ = next.z - player.z;
    if (Math.abs(movedX) > 0.0005 || Math.abs(movedZ) > 0.0005) {
      player.heading = Math.atan2(movedX, movedZ);
      player.walkHold = 0.22;
    }
    player.x = next.x;
    player.z = next.z;
  }

  function endDrag(): void {
    player.target = null;
    player.walkHold = Math.max(player.walkHold, 0.12);
  }

  function nudge(id: CritterId): void {
    bounce.set(id, elapsed);
  }

  function resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    viewWidth = width;
    viewHeight = height;
    renderer.setPixelRatio(quality);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function dispose(): void {
    canvas.removeEventListener("webglcontextlost", contextLost as EventListener);
    scene.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((material) => material.dispose());
      } else if (mesh.material && mesh.material !== undefined) {
        // 공용 재질은 여러 장면이 함께 쓸 수 있어 그대로 둡니다.
      }
    });
    renderer.dispose();
  }

  return {
    anchors,
    frame,
    resize,
    hitTest,
    walkToPointer,
    dragBy,
    endDrag,
    nudge,
    walkTo,
    playerPosition: () => ({ x: player.x, z: player.z }),
    syncLabels,
    dispose,
  };
}

export type { Figure };
