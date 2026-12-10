import cssRaw from "./styles.css?raw";
import world3dRaw from "./components/TaerinWorld3D.tsx?raw";
import { describe, expect, it } from "vitest";
// 원본 글자를 그대로 읽습니다 (Vite `?raw`)

/**
 * 🧾 태린이 마을 — 되풀이된 UI 실수를 막는 소스 점검.
 *
 * 2026-12-11 PC(1280×800)에서 문 앞 입장 카드만 오른쪽으로 밀려 보인 원인:
 *  - 넓은 화면 미디어쿼리가 `left: 50% + transform: translateX(-50%)` 로 가운데를 잡는데,
 *    입장 카드의 등장 애니메이션(`taerinDoorIn`, fill-mode both)이 마지막에
 *    `transform: translateY(0)` 을 남겨 **translateX(-50%) 를 덮어썼습니다.**
 * → 가운데는 transform 이 아니라 `margin: 0 auto` 로 잡고, 애니메이션은 Y 만 움직입니다.
 *
 * 여기서는 그 규칙이 다시 깨지지 않는지 CSS 원문으로 확인합니다.
 * (실제 픽셀 확인은 scripts/check_predeploy_world.py — 390·1280 두 화면)
 */
const css: string = cssRaw;
const world3d: string = world3dRaw;
/** `@media (min-width: 720px)` 블록 중 대상 선택자가 들어 있는 것 하나를 꺼냅니다 */
function wideBlock(selector: string): string {
  const blocks = css.split("@media (min-width: 720px)");
  for (const block of blocks.slice(1)) {
    const end = block.indexOf("\n}\n");
    const body = end >= 0 ? block.slice(0, end) : block;
    if (body.includes(selector)) return body;
  }
  return "";
}

function keyframes(name: string): string {
  const start = css.indexOf(`@keyframes ${name}`);
  if (start < 0) return "";
  const open = css.indexOf("{", start);
  let depth = 0;
  for (let index = open; index < css.length; index += 1) {
    if (css[index] === "{") depth += 1;
    else if (css[index] === "}") {
      depth -= 1;
      if (depth === 0) return css.slice(open, index + 1);
    }
  }
  return "";
}

describe("태린이 마을 — 아래 바·입장 카드 정렬 규칙", () => {
  it("넓은 화면에서 독·채팅창·입장 카드는 같은 폭을 margin auto 로 가운데 맞춘다", () => {
    const dock = wideBlock(".taerin-world-dock");
    const chat = wideBlock(".taerin-world-chatbar");
    const door = wideBlock(".taerin-world-door");
    expect(dock).toContain("width: 420px");
    expect(chat).toContain("width: 420px");
    expect(door).toContain("width: 420px");
    for (const [name, block] of [
      ["독", dock],
      ["채팅창", chat],
      ["입장 카드", door],
    ] as const) {
      expect({ name, centered: block.includes("margin: 0 auto") }).toEqual({ name, centered: true });
      // transform 으로 가운데를 잡으면 애니메이션과 싸웁니다.
      expect({ name, transform: block.includes("translateX(-50%)") }).toEqual({
        name,
        transform: false,
      });
    }
  });

  it("입장 카드 등장 애니메이션은 Y 만 움직인다 (가운데 정렬을 덮지 않게)", () => {
    const frames = keyframes("taerinDoorIn");
    expect(frames).toContain("translateY");
    expect(frames).not.toContain("translateX");
    expect(frames).not.toContain("translate3d");
  });

  it("입장 카드가 뜨면 조이스틱은 카드 높이만큼 위로 비켜선다", () => {
    expect(css).toContain(".taerin-world-stick.is-lifted");
    expect(css).toContain("calc(var(--tw-stick-bottom) + var(--tw-door-h) + var(--tw-gap))");
    // 세로 쌓기 순서: 독 → 채팅바 → 카드·조이스틱
    expect(css).toContain("--tw-chat-bottom: calc(");
    expect(css).toContain("--tw-stick-bottom: calc(");
  });
});

describe("태린이 마을 — WASD 키가 눌린 채 굳지 않는 규칙", () => {
  it("창 포커스·탭 가림·입력창 포커스에서 키 상태를 비운다", () => {
    expect(world3d).toContain('window.addEventListener("blur", clearKeys)');
    expect(world3d).toContain('document.addEventListener("visibilitychange", onVisibility)');
    expect(world3d).toContain('document.addEventListener("focusin", onFocusIn, true)');
    // 안쪽 요소가 stopPropagation 해도 놓치지 않도록 capture 로 받습니다.
    expect(world3d).toContain('window.addEventListener("keydown", down, true)');
    expect(world3d).toContain('window.addEventListener("keyup", up, true)');
  });

  it("창(모달)·문 앞 카드·채팅 칩이 열리면 눌린 키를 모두 놓는다", () => {
    expect(world3d).toContain("clearKeysRef.current()");
    expect(world3d).toContain("if (anyWindowOpen) clearKeysRef.current();");
  });
});
