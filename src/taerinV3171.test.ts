/**
 * 🧹 v3.17.1 — 던전 정리(2026-12-18 제보 사진 `6953`~`6956` + 실기 영상 `6957`)를 **숫자로** 확인합니다.
 *
 *  1. 던전 방 팻말 — 크기를 라벨 수준으로 줄이고, 가까이 다가가도 화면을 가리지 않게(거리 제한)
 *  2. 하단 HP 바 — 4~5자리 숫자가 상자 안에(바 칸 축소 + 남는 폭 확장)
 *  3. 던전 장비창 — 상단 탭 3장 · 부위 목록에서 그 자리 강화 · 낮은 등급 접기
 *  4. 던전 통로 겹침 — 보스는 둥지 안에서만 배회(예전 1.6m → 0.7m)
 *  5. 칼질 검기 — 화면(DOM) 호 제거, 3D 반달 검기 하나를 칼 궤적 평면에 맞춤
 */

import { describe, expect, it } from "vitest";
import field3dSource from "./lib/taerinField3D.ts?raw";
import fieldSource from "./components/TaerinField.tsx?raw";
import slash3dSource from "./lib/taerinSlash3D.ts?raw";
import bagSource from "./components/TaerinDungeonHud.tsx?raw";
import css from "./styles.css?raw";
import { TAERIN_VERSION } from "./lib/taerinVersion";
import { crescentGeometry, createSlashArc } from "./lib/taerinSlash3D";
import * as THREE from "three";

describe("🪧 던전 방 팻말 — 작고, 가까워도 화면을 가리지 않는다", () => {
  it("방 번호 팻말은 라벨 수준(1.5×0.47m)으로 줄었다(예전 던전 2.9×0.94)", () => {
    expect(field3dSource).toContain("sign.scale.set(1.5, 0.47, 1)");
    expect(field3dSource).toContain("sign.position.set(signX, 2.8, boss.z + 4.4)");
  });

  it("팻말은 카메라 거리에 따라 화면 각도 0.16rad 를 넘지 않게 줄어든다", () => {
    expect(field3dSource).toContain("SIGN_SPRITES");
    expect(field3dSource).toContain("dist * 0.16");
    /* updateDecor(매 프레임) 안에서 팻말 크기를 다시 잡습니다 */
    const update = field3dSource.slice(field3dSource.indexOf("function updateDecor"));
    expect(update).toContain("for (const sign of signScales)");
  });
});

describe("🩸 하단 HP 바 — 5자리 숫자도 상자 안에", () => {
  it("바(가운데) 칸은 40px 까지 줄고, 필드 상자는 208px 남는 폭까지 쓴다", () => {
    expect(css).toContain("grid-template-columns: auto minmax(40px, 1fr) auto");
    expect(css).toContain("max-width: min(206px, calc(100% - 208px))");
    expect(css).toContain("font-size: 12px;\n  white-space: nowrap;");
  });
});

describe("🎒 던전 장비창 — 상단 탭 3장 · 그 자리 강화 · 낮은 등급 접기", () => {
  it("탭은 9부위 장비(기본) · 세트 효과 · 유물 3장이다", () => {
    expect(bagSource).toContain("🎒 9부위 장비");
    expect(bagSource).toContain("🎯 세트 효과");
    expect(bagSource).toContain("🪬 유물 · 보유 효과");
    expect(bagSource).toContain('useState<"gear" | "sets" | "relic">("gear")');
  });

  it("아이템 목록에서 곧바로 강화(합성)한다 — [⬆️] 버튼이 mergeItem 을 부른다", () => {
    expect(bagSource).toContain("const canMerge = row.count >= 2");
    expect(bagSource).toContain("mergeItem(inventory, target.uid)");
    expect(bagSource).toContain("taerin-gear-merge");
    /* 확률도 그 자리에서(버튼 설명) */
    expect(bagSource).toContain("oddsText(odds.success)");
  });

  it("위 등급이 있으면 아래 등급은 접어 둔다(보유 효과로만)", () => {
    expect(bagSource).toContain("taerin-gear-low");
    expect(bagSource).toContain("lowRows");
  });

  it("세트는 세트 탭으로 옮겨 갔고, 기본 화면은 부위 목록이 먼저다", () => {
    const gearStart = bagSource.indexOf('{tab === "gear" ? (');
    const setsStart = bagSource.indexOf(') : tab === "sets" ? (');
    const gear = bagSource.slice(gearStart, setsStart);
    const sets = bagSource.slice(setsStart);
    expect(gear.indexOf("taerin-slot-grid")).toBeGreaterThan(-1);
    expect(gear.indexOf("taerin-set-strip")).toBe(-1);
    expect(sets.indexOf("taerin-set-strip")).toBeGreaterThan(-1);
    expect(sets.indexOf("전체 세트 보기")).toBeGreaterThan(-1);
  });
});

describe("🌳 던전 통로 겹침 — 보스는 둥지 안에서만 배회한다", () => {
  it("보스 배회 반경 0.7m(일반 몬스터 1.6m 유지)", () => {
    expect(field3dSource).toContain("roam: isBoss ? 0.7 : 1.6");
    expect(field3dSource).toContain("Math.cos(entry.phase) * entry.roam");
  });
});

describe("⚔️ 칼질 검기 — 3D 반달 하나, 칼 궤적에 맞춘다", () => {
  it("화면(DOM) 호는 완전히 제거됐다", () => {
    expect(fieldSource).not.toContain("taerin-field-slash");
    expect(css).not.toContain(".taerin-field-slash");
    expect(field3dSource).not.toContain("slashState");
    expect(field3dSource).toContain("slashArc3d.play(");
  });

  it("검기 평면은 칼이 휘둘러지는 수직 궤적(빌보드 아님)", () => {
    /* 🌙 v3.17.2 — 자세는 캐릭터 heading 만으로(slashFrame) 만들고, 평면 축은 bulge·up·normal 이다 */
    expect(slash3dSource).toContain("export function slashFrame(");
    expect(slash3dSource).toContain("export function slashBulge(heading: number)");
    expect(slash3dSource).not.toContain("camera.getWorldQuaternion");
    /* 검기 중심은 캐릭터 몸(앞 0.12m) — v3.17.2 에서 0.85m 앞 → 몸으로 옮겼다 */
    expect(slash3dSource).toContain("export const SLASH_AHEAD = 0.12;");
    expect(slash3dSource).not.toContain("const ahead = 0.85;");
  });

  it("반달 지오메트리·수명 규칙은 그대로(끝은 뾰족, 0.2초 남짓)", () => {
    const geometry = crescentGeometry(16);
    const position = geometry.getAttribute("position");
    expect(position.count).toBe(34);
    const inner = Math.hypot(position.getX(0), position.getY(0));
    const outerStart = Math.hypot(position.getX(1), position.getY(1));
    expect(outerStart).toBeCloseTo(inner, 3);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    const arc = createSlashArc(scene, camera);
    arc.play({ x: 0, z: 0, heading: 0 });
    expect(arc.state().visible).toBe(true);
    arc.update(0.3);
    expect(arc.state().visible).toBe(false);
    arc.dispose();
  });
});

describe("🏷️ 버전", () => {
  it("v3.17.1 배지", () => {
    expect(TAERIN_VERSION).toBe("v3.18.0");
  });
});
