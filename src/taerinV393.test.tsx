// @vitest-environment jsdom
/**
 * ⚔️ v3.9.3 — VRM 옷(네모 박스 제거) · 내 집 배치 UI(꾹 눌러 들기) · 휘두르기 곡선 · 가구 아이콘.
 *
 * 실기 픽셀 검사는 `scripts/check_v393.py`(390×844)·`scripts/live_check_v393.py`(라이브)가 맡고,
 * 여기서는 **다시 깨지면 안 되는 규칙**을 컴포넌트·소스·데이터로 확인합니다.
 *
 * 2026-12-14 사용자 제보
 *  - 사진 `6770`: VRM 후드 위에 초록 네모 상자(코트 자락 박스)가 둥 떠 있었습니다.
 *  - 사진 `6771`: 배치 모드에서 3줄 버튼 + 가구 카드가 3D 방을 덮어 바닥이 안 보였습니다.
 *  - 사진 `6772`: `별빛 소파`·`게임 콘솔` 이 둘 다 분홍 쿠션 그림이었습니다.
 *  - "공격하면 손과 팔이 거의 안 움직이거나 툭툭 끊긴다."
 */

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TaerinHomeDeco } from "./components/TaerinHomeDeco";
import { FURNITURE_3D } from "./lib/taerinHome3DData";
import { furnitureKind } from "./components/TaerinFurnitureArt";
import { SWING_SECONDS } from "./lib/taerinSwing";
import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "./lib/taerinVersion";
import homeRaw from "./components/TaerinHome.tsx?raw";
import home3dRaw from "./components/TaerinHome3D.tsx?raw";
import decoRaw from "./components/TaerinHomeDeco.tsx?raw";
import furnitureRaw from "./components/TaerinFurnitureArt.tsx?raw";
import vrmLookRaw from "./lib/taerinVrmLook.ts?raw";
import vrmRaw from "./lib/taerinVrm.ts?raw";
import worldRaw from "./lib/taerinWorld.ts?raw";
import fieldRaw from "./lib/taerinField3D.ts?raw";
import room3dRaw from "./lib/taerinHome3D.ts?raw";
import stylesRaw from "./styles.css?raw";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root | null = null;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  root = null;
  container.remove();
  vi.unstubAllGlobals();
});

function render(node: React.ReactElement) {
  act(() => {
    root = createRoot(container);
    root.render(node);
  });
}

const DECO_PROPS = {
  open: true,
  tab: "furniture" as const,
  canEdit: true,
  pending: false,
  saving: false,
  selectedName: null,
  selectedPlaced: false,
  furniture: [
    { id: "craft-console", name: "게임 콘솔", emoji: "🎮", placed: false },
    { id: "craft-sofa-star", name: "별빛 소파", emoji: "🛋️", placed: true },
  ],
  wallpapers: [],
  floors: [],
  tracks: [],
  onTab: () => undefined,
  onToggle: () => undefined,
  onPickFurniture: () => undefined,
  onWallpaper: () => undefined,
  onFloor: () => undefined,
  onTrack: () => undefined,
  onMove: () => undefined,
  onRotate: () => undefined,
  onRemove: () => undefined,
  onCancelSelect: () => undefined,
  onApply: () => undefined,
  onRevert: () => undefined,
  hint: "가구를 0.7초 꾹 누르면 들려요",
};

describe("🎨 v3.9.3 — VRM 옷: 몸 위 네모 박스 0개", () => {
  it("옷 3D 부속은 명세표(decor) 안에서만 붙고, 몸통을 덮는 네모 박스를 만들지 않습니다", () => {
    /* 🎨 v3.10.0 — 옷마다 3D 부속(넥타이·망토·치마…)이 **생겼습니다**.
       다만 예전 사고(사진 `6770` 초록 네모 상자)처럼 날 지오메트리를 옷 스타일 표가 직접 만들지 않습니다. */
    expect(vrmLookRaw).toContain("decor?: OutfitDecor[]");
    expect(vrmLookRaw).toContain("for (const [index, decor] of (outfit.decor ?? []).entries())");
    // 몸통에 붙이던 옛 자리(chestFrame)로 옷 장식을 달지 않습니다
    expect(vrmLookRaw).not.toContain("attach(chestFrame");
    const styleBlock = vrmLookRaw.slice(
      vrmLookRaw.indexOf("const OUTFIT_SPECS"),
      vrmLookRaw.indexOf("/* ==================================================================\n * 3) 소품 명세표"),
    );
    expect(styleBlock).toContain("deco.");
    // 날 지오메트리(BoxGeometry·SphereGeometry)를 직접 만들지 않고 도구(deco.box/plate/…)만 씁니다
    expect(styleBlock).not.toContain("BoxGeometry");
    expect(styleBlock).not.toContain("SphereGeometry");
    // 재질감으로 스타일을 구분합니다
    expect(styleBlock).toContain("roughness");
    expect(styleBlock).toContain("metalness");
  });

  it("남는 소품은 머리·등·손뿐입니다", () => {
    expect(vrmLookRaw).toContain("`${PROP_PREFIX[slot]}:${id}`");
    expect(vrmLookRaw).toContain('accessory: HEAD_PROPS');
    expect(vrmLookRaw).toContain('back: BACK_PROPS');
    expect(vrmLookRaw).toContain('hand: HAND_PROPS');
  });
});

describe("🛋️ v3.9.3 — 내 집 배치 UI", () => {
  it("배치 모드에서는 맨 위 한 줄(끝내기·실행 취소·앞벽·적용·되돌리기)만 남깁니다", () => {
    expect(homeRaw).toContain('className={`taerin-home-3d-bar${decorOpen ? " is-decor" : ""}`}');
    expect(homeRaw).toContain("← 끝내기");
    expect(homeRaw).toContain('data-edit-id="home-deco-top-apply"');
    expect(homeRaw).toContain('data-edit-id="home-deco-top-revert"');
    // 포즈·카메라 보조 줄은 배치 모드에서 그리지 않습니다
    const barStart = homeRaw.indexOf('className={`taerin-home-3d-bar${decorOpen ? " is-decor" : ""}`}');
    const barEnd = homeRaw.indexOf("taerin-home-3d-stage", barStart);
    const bar = homeRaw.slice(barStart, barEnd);
    expect(bar).toContain("{decorOpen ? (");
    expect(bar.indexOf("🎥 시점")).toBeGreaterThan(bar.indexOf(") : ("));
  });

  it("가구 패널은 3D 캔버스 바깥(바로 아래)에 있습니다", () => {
    const stageAt = homeRaw.indexOf('className="taerin-home-3d-stage"');
    const stageEnd = homeRaw.indexOf("<TaerinHomeDeco", stageAt);
    expect(stageAt).toBeGreaterThan(0);
    // 스테이지(캔버스+겹침)가 닫힌 뒤에 패널이 옵니다
    const closeAt = homeRaw.indexOf("</div>", homeRaw.indexOf("home-float-bar", stageAt));
    expect(closeAt).toBeGreaterThan(0);
    expect(stageEnd).toBeGreaterThan(closeAt);
    // CSS — 패널은 겹치지 않고 흐름에 놓입니다
    const start = stylesRaw.indexOf(".taerin-home-deco {");
    const decoBlock = stylesRaw.slice(start, stylesRaw.indexOf("}", start) + 1);
    expect(decoBlock).toContain("position: relative");
    expect(decoBlock).not.toContain("position: absolute");
  });

  it("0.7초 꾹 누르면 들리고, 10px 넘게 움직이면 취소합니다", () => {
    expect(home3dRaw).toContain("const LONG_PRESS_MS = 700;");
    expect(home3dRaw).toContain("const LONG_PRESS_IDLE_MS = 800;");
    expect(home3dRaw).toContain("const LONG_PRESS_SLOP = 10;");
    expect(home3dRaw).toContain("travelled > LONG_PRESS_SLOP");
    expect(home3dRaw).toContain("handlers.current.onLiftAuto?.(hit.item)");
    expect(home3dRaw).toContain('data-edit-id="home-press"');
  });

  it("든 가구는 0.18m 떠오르고 방 안 1줄 바(🔄 회전 · 🧺 치우기 · ✓ 놓기)가 뜹니다", () => {
    expect(room3dRaw).toContain("const LIFT_Y = 0.18;");
    expect(room3dRaw).toContain("liftState()");
    expect(homeRaw).toContain('data-edit-id="home-float-bar"');
    expect(homeRaw).toContain('data-edit-id="home-float-rotate"');
    expect(homeRaw).toContain('data-edit-id="home-float-remove"');
    expect(homeRaw).toContain('data-edit-id="home-float-drop"');
    // 배치 모드의 탭은 들지 않습니다(스친 손가락 방지)
    expect(homeRaw).toContain("배치 모드의 **탭은 들지 않습니다**");
  });

  it("끌면 방이 아니라 든 가구가 따라옵니다", () => {
    expect(home3dRaw).toContain("if (layout.current.holding) {");
    expect(home3dRaw).toContain("handlers.current.onDragCell?.(hit.cx, hit.cy)");
    expect(homeRaw).toContain("const dragTo = (cx: number, cy: number) => {");
  });
});

describe("⚔️ v3.9.3 — 휘두르기", () => {
  it("v3.15.0 — 마을 휘두르기는 없앴고, 사냥터·던전의 휘두르기만 남았습니다", () => {
    /* 2026-12-16 확정 사양(#20032): 마을 무기·전투 삭제 → 방어 타워로만 방어.
       VRM 동작(`action`) 전달 자체는 사냥터 방이 그대로 씁니다. */
    expect(worldRaw).not.toContain("swingPoseNow");
    expect(worldRaw).not.toContain("SWING_SECONDS.swing");
    expect(fieldRaw).toContain("action:");
    expect(vrmRaw).toContain("action?:");
  });

  it("사냥터도 같은 곡선을 쓰고, 연타는 예약했다가 이어서 시작합니다", () => {
    expect(fieldRaw).toContain("swingPose(swipe.t, swipe.dur, heavy)");
    expect(fieldRaw).toContain("swipe.queued = { id, target: aim };");
    expect(fieldRaw).toContain("const next = swipe.queued;");
    /* ⚔️ v3.16.1 — 한 주기를 0.5 → 0.4초로 올렸습니다(연타 tempo 한 단계 상향). */
    expect(SWING_SECONDS.attack).toBeLessThanOrEqual(0.4);
    expect(SWING_SECONDS.attack).toBeGreaterThanOrEqual(0.3);
  });

  it("VRM 은 어깨·상박·하박을 함께 씁니다", () => {
    expect(vrmRaw).toContain('spinWorld("rightShoulder", side, action.shoulder ?? 0)');
    expect(vrmRaw).toContain('spinWorld("rightLowerArm", side, action.elbow ?? armX * 0.35)');
    expect(vrmRaw).toContain("armRaise: () =>");
  });
});

describe("🎮 v3.9.3 — 가구 아이콘(쿠션 폴백 금지)", () => {
  it("모든 가구가 3D 표의 종류대로 그려집니다", () => {
    for (const [item, info] of Object.entries(FURNITURE_3D)) {
      expect(furnitureKind(item), `${item} 아이콘`).toBe(info.kind);
    }
  });

  it("게임 콘솔·별빛 소파·텔레비전이 서로 다른 그림입니다", () => {
    expect(furnitureKind("craft-console")).toBe("arcade");
    expect(furnitureKind("craft-sofa-star")).toBe("sofa");
    expect(furnitureKind("craft-tv-wall")).toBe("tv");
    expect(furnitureKind("bed-basic")).toBe("bed");
    expect(furnitureKind("desk-basic")).toBe("desk");
    expect(furnitureKind("chair-basic")).toBe("chair");
    expect(furnitureKind("table-basic")).toBe("table");
    expect(furnitureKind("jukebox-basic")).toBe("jukebox");
    const kinds = new Set(Object.keys(FURNITURE_3D).map((item) => furnitureKind(item)));
    expect(kinds.size).toBeGreaterThan(10);
  });

  it("칠판·그림판도 제 그림을 갖습니다(예전엔 없어서 폴백)", () => {
    expect(furnitureKind("school-blackboard")).toBe("board");
    expect(furnitureKind("color-canvas")).toBe("canvas");
    expect(furnitureRaw).toContain("function Board()");
    expect(furnitureRaw).toContain("function Canvas()");
  });

  it("가구 목록은 이모지가 아니라 그 가구의 그림을 보여 줍니다", () => {
    expect(decoRaw).toContain("<FurnitureArt item={entry.id} />");
    render(<TaerinHomeDeco {...DECO_PROPS} />);
    const svgs = [...container.querySelectorAll(".taerin-home-deco-item-art svg")];
    expect(svgs).toHaveLength(2);
    // 두 아이콘의 viewBox 가 다릅니다(같은 그림이 아님)
    expect(svgs[0].getAttribute("viewBox")).not.toBe(svgs[1].getAttribute("viewBox"));
  });
});

describe("🏷️ v3.9.3 — 버전", () => {
  it("v3.9.3 의 작업이 설명에 남아 있습니다", () => {
    // 버전 배지 자체는 v3.9.4 로 올라갔고, v3.9.3 의 작업은 설명에 그대로 남습니다.
    expect(TAERIN_VERSION).toMatch(/^v\d+\.\d+\.\d+$/);
    expect(TAERIN_VERSION_NOTE).toContain("v3.9.3");
    expect(TAERIN_VERSION_NOTE).toContain("꾹");
  });
});
