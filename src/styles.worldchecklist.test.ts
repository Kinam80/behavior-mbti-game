import cssRaw from "./styles.css?raw";
import fieldRaw from "./components/TaerinField.tsx?raw";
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
const field: string = fieldRaw;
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

describe("태린이 외곽 필드 — 양손 조작 배치 규칙(v3.5.1: 왼쪽 이동 · 오른쪽 액션)", () => {
  it("왼쪽 아래 이동 · 오른쪽 아래 액션 — 가운데 transform 을 쓰지 않는다", () => {
    const hud = css.slice(css.indexOf(".taerin-field-hud {"), css.indexOf(".taerin-field-stick {"));
    expect(hud).toContain("justify-content: space-between");
    // 2026-12-13 실기 피드백: "조이스틱이 오른쪽에 있으니 손과 반대다" → 왼쪽 이동 · 오른쪽 액션.
    expect(hud).toContain("flex-direction: row");
    expect(hud).not.toContain("row-reverse");
    // 예전처럼 position:absolute 로 화면 가운데에 붙이지 않습니다
    expect(hud).not.toContain("translateX(-50%)");
    expect(css).not.toContain(".taerin-field-act {");
    expect(css).not.toContain(".taerin-field-act-go");
  });

  it("조이스틱이 먼저, 액션 버튼이 뒤 — 왼쪽에 조이스틱 · 오른쪽 끝에 액션", () => {
    const stickFirst = field.indexOf("taerin-field-stick");
    const actionLater = field.indexOf("className=\"taerin-field-actions\"");
    expect(stickFirst).toBeGreaterThan(0);
    expect(actionLater).toBeGreaterThan(stickFirst);
    const actions = css.slice(css.indexOf(".taerin-field-actions {"), css.indexOf(".taerin-field-actions > *"));
    expect(actions).toContain("align-items: flex-end");
  });

  it("조이스틱과 액션 버튼은 **같은 지름**(--tw-pad)이고 액션은 원형 (v3.5.3 좌우 대칭)", () => {
    const stick = css.slice(css.indexOf(".taerin-field-stick {"), css.indexOf(".taerin-field-stick-base {"));
    expect(stick).toContain("width: var(--tw-pad)");
    const action = css.slice(css.indexOf(".taerin-field-action {"), css.indexOf(".taerin-field-action.is-attack"));
    expect(action).toContain("width: var(--tw-pad)");
    expect(action).toContain("border-radius: 50%");
    // 한 곳에서 정한 지름을 두 화면이 같이 씁니다
    expect(css).toContain("--tw-pad: 88px");
    // 아래로 밀어내는 음수 여백이 남아 있으면 바닥이 어긋납니다
    const actions = css.slice(css.indexOf(".taerin-field-actions {"), css.indexOf(".taerin-field-actions > *"));
    expect(actions).not.toContain("margin-bottom: -8px");
  });

  it("마을 습격 — 조이스틱과 휘두르기는 같은 지름·같은 바닥 높이 (v3.5.3)", () => {
    const base = css.slice(css.indexOf('[data-hud="battle"] .taerin-world-stick-base'), css.indexOf(".taerin-world.is-battle .taerin-world-attack"));
    expect(base).toContain("width: var(--tw-pad)");
    expect(base).toContain("height: var(--tw-pad)");
    const attack = css.slice(css.indexOf(".taerin-world.is-battle .taerin-world-attack {"), css.indexOf(".taerin-world.is-battle .taerin-world-attack {") + 300);
    expect(attack).toContain("width: var(--tw-pad)");
    expect(attack).toContain("bottom: var(--tw-stick-bottom)");
    const stick = css.slice(css.indexOf('[data-hud="battle"] .taerin-world-stick {'), css.indexOf('[data-hud="battle"] .taerin-world-stick {') + 300);
    expect(stick).toContain("bottom: var(--tw-pad-bottom, var(--tw-stick-bottom))");
  });

  it("내 HP 바는 좌우 컨트롤 사이 가로 정중앙 — margin auto, transform 미사용 (v3.5.3)", () => {
    for (const cls of [".taerin-vitals.is-world {", ".taerin-vitals.is-field {"]) {
      const block = css.slice(css.indexOf(cls), css.indexOf(cls) + 420);
      expect(block, cls).toContain("margin: 0 auto");
      expect(block, cls).toContain("max-width");
      expect(block, cls).not.toContain("translateX");
      expect(block, cls).not.toContain("left: 12px");
    }
    // 두 줄(게이지 줄 + 무기·갑옷 줄)로 커진 카드
    const grid = css.slice(css.indexOf(".taerin-vitals {"), css.indexOf(".taerin-vitals {") + 900);
    expect(grid).toContain('"heart bar hp"');
    expect(grid).toContain('"gear gear gear"');
    // 채팅창(장소 토글)과 겹치지 않는 자리
    const world = css.slice(css.indexOf(".taerin-vitals.is-world {"), css.indexOf(".taerin-vitals.is-world {") + 420);
    expect(world).toContain("bottom: calc(var(--tw-stick-bottom)");
  });

  it("대상에 따라 색이 바뀌는 다섯 종류가 있다(공격·채굴·채집·낚시·빈 곳)", () => {
    for (const tone of ["attack", "mine", "chop", "fish", "idle"]) {
      expect(css, tone).toContain(`.taerin-field-action.is-${tone}`);
    }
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

describe("🦸 4단계 — 각성 컷인·긴급 속보 정렬 규칙 (v3.3.0)", () => {
  it("긴급 속보·각성 컷인은 transform 이 아니라 left/right·grid 로 가운데를 잡는다", () => {
    const breaking = css.slice(css.indexOf(".taerin-breaking {"), css.indexOf(".taerin-breaking.is-hero {"));
    expect(breaking).toContain("left: 0");
    expect(breaking).toContain("right: 0");
    expect(breaking).toContain("margin: 0 auto");
    expect(breaking).not.toContain("translateX(-50%)");
    const cutin = css.slice(css.indexOf(".taerin-cutin {"), css.indexOf(".taerin-cutin-card {"));
    expect(cutin).toContain("display: grid");
    expect(cutin).toContain("place-items: center");
    expect(cutin).not.toContain("translateX(-50%)");
  });

  it("히어로 빠른 각성 버튼은 왼쪽 아래 · 공격 버튼(오른쪽)과 겹치지 않는 자리다", () => {
    const quick = css.slice(css.indexOf(".taerin-hero-quick {"), css.indexOf(".taerin-hero-quick-label {"));
    expect(quick).toContain("left:");
    expect(quick).toContain("position: absolute");
    expect(quick).not.toContain("right: 14px");
    const attack = css.slice(css.indexOf(".taerin-world-attack {"), css.indexOf(".taerin-world-attack span {"));
    expect(attack).toContain("right: 14px");
  });

  it("마을 방어 창은 탭 4개를 한 줄에 고르게 놓는다", () => {
    expect(css).toContain(".taerin-defense-sheet .taerin-craft-tabs");
    const block = css.slice(css.indexOf(".taerin-defense-sheet .taerin-craft-tabs"), css.indexOf(".taerin-hero-balance {"));
    expect(block).toContain("grid-template-columns: repeat(4, 1fr)");
  });
});

describe("📺 5단계 — HANCUM TV 방송 정렬 규칙 (v3.4.0)", () => {
  it("방송 창은 화면 가운데를 grid 로 잡고 translateX 를 쓰지 않는다", () => {
    const overlay = css.slice(css.indexOf(".taerin-tv {"), css.indexOf(".taerin-tv-set {"));
    expect(overlay).toContain("position: fixed");
    expect(overlay).toContain("inset: 0");
    expect(overlay).toContain("display: grid");
    expect(overlay).toContain("place-items: center");
    expect(overlay).not.toContain("translateX(-50%)");
    const set = css.slice(css.indexOf(".taerin-tv-set {"), css.indexOf(".taerin-tv-head {"));
    expect(set).toContain("width: min(420px, 100%)");
    expect(set).toContain("max-height");
  });

  it("TV 화면에는 흐르는 스캔라인과 LIVE 표시가 있다", () => {
    expect(css).toContain(".taerin-tv-scan");
    expect(css).toContain("@keyframes taerinTvScan");
    expect(css).toContain(".taerin-tv-live");
    expect(css).toContain("@keyframes taerinTvLive");
  });

  it("4축 막대는 양쪽 비율을 한 줄에 나란히 둔다", () => {
    const axis = css.slice(css.indexOf(".taerin-tv-axis {"), css.indexOf(".taerin-tv-letter {"));
    expect(axis).toContain("grid-template-columns: 58px 1fr 58px");
    expect(css).toContain(".taerin-tv-bar i");
    expect(css).toContain(".taerin-tv-bar b");
  });

  it("움직임을 줄이는 설정에서는 스캔라인·LIVE 애니메이션을 끈다", () => {
    const block = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(block).toContain(".taerin-tv-scan");
    expect(block).toContain(".taerin-tv-live");
    expect(block).toContain("animation: none");
  });
});

describe("공통 나가기 · 상단 겹침 · 내 집 순서 (v3.5.0)", () => {
  it("모든 화면의 나가기 단추는 한 가지 모양(.taerin-exit)이고 맨 위 왼쪽에 고정할 수 있다", () => {
    expect(css).toContain(".taerin-exit {");
    expect(css).toContain(".taerin-exit.is-floating");
    const floating = css.slice(css.indexOf(".taerin-exit.is-floating"), css.indexOf(".taerin-exit.is-top"));
    expect(floating).toContain("position: fixed");
    expect(floating).toContain("top: calc(8px + env(safe-area-inset-top))");
    expect(floating).toContain("left: 10px");
  });

  it("습격 배지·날씨·변신·긴급 속보·토스트는 위아래 칸으로 갈라져 겹치지 않는다", () => {
    // v3.5.2: 칸은 `.taerin-world` 의 `--tw-hud-*` **한 곳**에서만 정합니다.
    // (사진 6664 — `⚔️ 습격 중!` 배지 위에 처치 토스트가 겹쳐 글자가 가려짐)
    const root = css.slice(css.indexOf(".taerin-world {"), css.indexOf(".taerin-world {") + 2600);
    for (const name of ["--tw-hud-badge", "--tw-hud-weather", "--tw-hud-room", "--tw-hud-transform", "--tw-hud-news", "--tw-hud-toast"]) {
      expect(root).toContain(`${name}:`);
    }
    const slot = (selector: string, name: string) => {
      const block = css.slice(css.indexOf(selector), css.indexOf(selector) + 700);
      expect(block).toContain(`var(${name}`);
      expect(block).toContain("env(safe-area-inset-top)");
    };
    slot(".taerin-world-defense {", "--tw-hud-badge");
    slot(".taerin-weather {", "--tw-hud-weather");
    slot(".taerin-world-transform {", "--tw-hud-transform");
    slot(".taerin-breaking {", "--tw-hud-news");
    slot(".taerin-world-toast {", "--tw-hud-toast");
    // 토스트는 배지(62)보다 **아래** 칸이어야 합니다 — 같은 줄로 돌아가면 실패.
    const num = (name: string) => Number((root.split(`${name}: `)[1] ?? "").split("px")[0] ?? 0) || 0;
    expect(num("--tw-hud-toast")).toBeGreaterThan(num("--tw-hud-badge"));
    expect(num("--tw-hud-news")).toBeGreaterThan(num("--tw-hud-transform"));
    expect(num("--tw-hud-toast")).toBeGreaterThan(num("--tw-hud-news"));
  });

  it("상단 바는 어떤 폭에서도 한 줄 — 왼쪽 '나가기+☰ ▾' · 오른쪽 '걷기 속도+소리' (v3.5.3)", () => {
    const top = css.slice(css.indexOf(".taerin-world-top {"), css.indexOf(".taerin-world-top {") + 700);
    expect(top).toContain("flex-wrap: nowrap");
    expect(top).not.toContain("flex-wrap: wrap");
    // 왼쪽 칸은 세로(나가기 위 · ☰ ▾ 아래), 오른쪽 칸은 가로
    const corner = css.slice(css.indexOf(".taerin-world-corner {"), css.indexOf(".taerin-world-corner {") + 300);
    expect(corner).toContain("flex-direction: column");
    expect(css).toContain(".taerin-world-corner.is-right");
    // 펼친 메뉴보다 위 — ☰ ▾ 로 다시 닫을 수 있게
    const topZ = css.slice(css.indexOf(".taerin-world-top {"), css.indexOf(".taerin-world-top {") + 400);
    expect(topZ).toContain("z-index: 42");
    // 평상시 상단에 남는 것은 네 개뿐 — 나머지 단추·배지는 메뉴 창 안
    const bar = world3d.slice(world3d.indexOf('className="taerin-world-top"'), world3d.indexOf("taerin-world-menu-wrap"));
    for (const gone of ['TaerinVersionBadge className="is-world"', "taerin-glass-stars", "📮", "👑", "📊", "🛡️", "🔗"]) {
      expect(bar, gone).not.toContain(gone);
    }
    for (const kept of ["← 나가기", "☰", "taerin-world-speed", "🔊", "taerin-world-mini-toggle"]) {
      expect(bar, kept).toContain(kept);
    }
  });

  it("☰ ▾ 를 누르면 어두운 백드롭 위 2열 메뉴 창이 펼쳐지고 Esc·바깥·다시 누르기로 닫힌다 (v3.5.3)", () => {
    const wrap = css.slice(css.indexOf(".taerin-world-menu-wrap {"), css.indexOf(".taerin-world-menu-wrap {") + 700);
    expect(wrap).toContain("position: absolute");
    expect(wrap).toContain("inset: 0");
    expect(wrap).toContain("rgba(12, 18, 34, 0.52)");
    expect(wrap).toContain("backdrop-filter: blur(");
    const grid = css.slice(css.indexOf(".taerin-world-menu-grid {"), css.indexOf(".taerin-world-menu-grid {") + 300);
    expect(grid).toContain("grid-template-columns: repeat(2, minmax(0, 1fr))");
    expect(world3d).toContain("taerin-world-menu-toggle");
    expect(world3d).toContain("setMenuOpen");
    // 닫는 길 세 가지: 다시 ☰ ▾ · 백드롭 · Esc
    expect(world3d).toContain("else if (menuOpen) setMenuOpen(false);");
    expect(world3d).toContain("if (event.target === event.currentTarget) setMenuOpen(false);");
    expect(world3d).toContain("const menuGo = useCallback");
    // 메뉴 안에 나머지 기능이 모두 있다(⭐ 별·2D·버전·초대·방명록·안내·리그·관리자)
    for (const label of [
      "내 별",
      "2D 보기",
      "버전 {TAERIN_VERSION}",
      "초대 링크",
      "친구 초대 방",
      "방명록 · 우체통",
      "마을 안내",
      "왕관 리그",
      "방문자 통계",
      "마을 관리실",
    ]) {
      expect(world3d, label).toContain(label);
    }
    expect(world3d).toContain('TaerinVersionBadge className="is-menu"');
  });

  it("가운데 배지는 날씨/시간이 맨 위(버튼과 같은 높이), 습격 타이머가 8px 텀 아래 (v3.5.4 확정 순서)", () => {
    const root = css.slice(css.indexOf(".taerin-world {"), css.indexOf(".taerin-world {") + 3200);
    const num = (name: string) => Number((root.split(`${name}: `)[1] ?? "").split("px")[0] ?? 0) || 0;
    // ☀️ 날씨/시계가 상단 버튼과 같은 맨 윗줄 — 8px(상단 바 top) ~ 14px 사이에서 시작
    expect(num("--tw-hud-weather")).toBeGreaterThanOrEqual(8);
    expect(num("--tw-hud-weather")).toBeLessThanOrEqual(14);
    // ⚔️ 습격 타이머는 그 아래 — 날씨 배지 높이(약 26px) + 6~10px 텀
    expect(num("--tw-hud-badge")).toBeGreaterThan(num("--tw-hud-weather") + 26);
    expect(num("--tw-hud-badge")).toBeLessThanOrEqual(num("--tw-hud-weather") + 40);
    // 한 줄이므로 두 줄 밀림 변수는 0
    expect(root).toContain("--tw-top-shift: 0px");
  });

  it("전역 레이어 — HUD(4) < 팝오버(50) < 모달(60) < 받은 초대(70) (v3.5.4)", () => {
    const root = css.slice(css.indexOf(".taerin-world {"), css.indexOf(".taerin-world {") + 3200);
    const num = (name: string) => Number((root.split(`${name}: `)[1] ?? "").split(";")[0] ?? 0) || 0;
    expect(num("--tw-z-hud")).toBe(4);
    expect(num("--tw-z-popover")).toBeGreaterThan(num("--tw-z-hud"));
    expect(num("--tw-z-modal")).toBeGreaterThan(num("--tw-z-popover"));
    expect(num("--tw-z-alert")).toBeGreaterThan(num("--tw-z-modal"));
    // 열린 창은 상단 바(42)보다도 위 — 뒤 HUD 는 백드롭에 가립니다
    expect(num("--tw-z-modal")).toBeGreaterThan(42);
    const sheet = css.slice(css.indexOf(".taerin-world-sheet-wrap {"), css.indexOf(".taerin-world-sheet-wrap {") + 500);
    expect(sheet).toContain("z-index: var(--tw-z-modal");
    expect(sheet).toContain("rgba(12, 18, 34, 0.46)");
    const menuWrap = css.slice(css.indexOf(".taerin-world-menu-wrap {"), css.indexOf(".taerin-world-menu-wrap {") + 300);
    expect(menuWrap).toContain("z-index: var(--tw-z-modal");
    const pop = css.slice(css.indexOf(".taerin-invite-pop-wrap {"), css.indexOf(".taerin-invite-pop-wrap {") + 400);
    expect(pop).toContain("z-index: var(--tw-z-alert");
  });

  it("🗺️ 미니맵은 평상시 접힌 알약만, 누르면 카드가 펼쳐지고 한 번 더 누르면 큰 지도 (v3.5.3)", () => {
    expect(world3d).toContain("taerin-world-mini-toggle");
    expect(world3d).toContain("const [miniOpen, setMiniOpen] = useState(false)");
    const card = css.slice(css.indexOf(".taerin-world-minimap {"), css.indexOf(".taerin-world-minimap {") + 500);
    expect(card).toContain("position: static");
    expect(card).not.toContain("position: absolute");
    expect(css).toContain(".taerin-world-mini-close");
    expect(world3d).toContain("setMapOpen(true)");
  });

  it("내 집은 머리글(나가기) → 3D 방 → 나머지 순서로 놓인다", () => {
    const page = css.slice(css.indexOf(".taerin-home-page {"), css.indexOf(".taerin-home-page {") + 900);
    expect(page).toContain("display: flex");
    expect(page).toContain("flex-direction: column");
    expect(css).toContain(".taerin-home-page > .taerin-home-3d-area {");
    const room = css.slice(css.indexOf(".taerin-home-page > .taerin-home-3d-area {"));
    expect(room.slice(0, 120)).toContain("order: 1");
    expect(css).toContain(".taerin-home-page > .taerin-home-top {");
  });
});

/**
 * ⚔️ 조이스틱 전역 위치 원칙 (v3.5.2, 사용자 확정)
 * 1) 이동만 하는 상태(오른쪽 액션 없음 — 평화 마을·내 집): **가로 가운데 아래**
 * 2) 공격/채집 버튼이 있는 상태(필드·마을 습격·소굴): **왼쪽 아래 + 오른쪽 아래**
 * 화면마다 조건이 흩어져 하나가 빠지는 일을 막으려고 루트의 `data-hud` 로 한꺼번에 겁니다.
 */
describe("⚔️ 조이스틱·전투 HUD 전역 원칙 (v3.5.2)", () => {
  it("공격이 있는 화면은 data-hud=\"battle\", 이동만 하는 화면은 data-hud=\"move\"", () => {
    expect(field).toContain('data-hud="battle"');
    expect(world3d).toContain('waveRunning ? " is-battle" : ""');
    expect(world3d).toContain('data-hud={waveRunning ? "battle" : "move"}');
    const home = css; // 내 집은 CSS 로 가운데를 지킵니다(아래 검사)
    expect(home).toContain(".taerin-home-3d-joy {");
  });

  it("조이스틱은 전 화면 왼쪽 아래 고정 — 가운데 transform 을 쓰지 않는다 (v3.5.4)", () => {
    const block = css.slice(css.indexOf('[data-hud="battle"] .taerin-world-stick'), css.indexOf('[data-hud="battle"] .taerin-world-stick') + 300);
    expect(block).toContain("left: max(12px, calc(50% - 198px))");
    expect(block).toContain("transform: none");
    expect(block).not.toContain("translateX");
    // 휘두르기 버튼은 오른쪽 아래 — 조이스틱과 좌우 대칭
    const attack = css.slice(css.indexOf(".taerin-world.is-battle .taerin-world-attack {"), css.indexOf(".taerin-world.is-battle .taerin-world-attack {") + 260);
    expect(attack).toContain("right: max(12px, calc(50% - 198px))");
    expect(attack).toContain("bottom: var(--tw-stick-bottom)");
    expect(attack).toContain("top: auto");
    // 평화 마을도 같은 자리 — 가운데(left: 50%) 아님
    const stick = css.slice(css.indexOf(".taerin-world-stick {"), css.indexOf(".taerin-world-stick {") + 400);
    expect(stick).toContain("left: max(12px, calc(50% - 198px))");
    expect(stick).not.toContain("left: 50%");
    expect(stick).not.toContain("translateX(-50%)");
    // 내 집도 왼쪽 아래 고정 — 가운데(auto) 아님
    const joy = css.slice(css.indexOf(".taerin-home-3d-joy {"), css.indexOf(".taerin-home-3d-joy {") + 500);
    expect(joy).toContain("left: max(12px, calc(50% - 198px))");
    expect(joy).not.toContain("margin: 0 auto");
    // 크기는 전투/필드와 같은 --tw-pad
    expect(joy).toContain("var(--tw-pad)");
    const base = css.slice(css.indexOf(".taerin-world-stick-base {"), css.indexOf(".taerin-world-stick-base {") + 400);
    expect(base).toContain("width: var(--tw-pad)");
  });

  it("내 HP 게이지·데미지 숫자·기절 안내 — 필드에 있고, 마을에서는 없앴다(v3.15.0)", () => {
    /* 2026-12-16 사용자 확정 사양(#20032): "마을 내 무기·방어구 UI(HUD/스탯) 완전 삭제".
       마을 방어는 방어 타워가 맡으므로 HP·공격력·방어력 HUD 를 마을에서 그리지 않습니다. */
    expect(world3d).not.toContain("<TaerinVitals");
    expect(world3d).toContain("<TaerinDamagePops");
    expect(world3d).toContain("<TaerinFaint");
    /* 사냥터 방·파티 던전은 그대로 */
    expect(field).toContain("<TaerinVitals");
    expect(field).toContain("<TaerinDamagePops");
    expect(field).toContain("<TaerinFaint");
    expect(css).toContain(".taerin-vitals.is-field");
    expect(css).toContain("@keyframes taerinPopFloat");
  });
});

/**
 * 🧩 v3.5.4 (2026-12-13) — 사용자 확정 배치·레이어·친구
 *  ① 날씨 맨 윗줄 + 텀 + 습격, ② 걷기 속도 카드를 나가기와 같은 높이,
 *  ③ 🏠 장소 ▾ 는 왼쪽, ④ 전 화면 조이스틱 왼쪽 아래,
 *  ⑤ 전역 단일 활성 레이어(연 창만 최상위), ⑥ 닉네임 친구·접속자·인앱 초대.
 */
describe("🧩 v3.5.4 — 배치 · 전역 단일 레이어 · 친구 초대", () => {
  it("v3.7.0 — 👥 친구 버튼은 조이스틱 바로 위(8px)에서 **같은 변수**로 함께 오른다", async () => {
    const block = css.slice(css.indexOf(".taerin-world-friends-btn {"), css.indexOf(".taerin-world-friends-btn {") + 500);
    expect(block).toContain("bottom: calc(var(--tw-pad-bottom, var(--tw-stick-bottom)) + var(--tw-pad, 88px) + 24px)");
    expect(block).toContain("left: max(12px, calc(50% - 198px))");
    // 조이스틱도 같은 변수를 쓰고, 카드가 뜨면 변수가 한 곳에서 올라간다
    const stick = css.slice(css.indexOf(".taerin-world-stick {"), css.indexOf(".taerin-world-stick {") + 400);
    expect(stick).toContain("bottom: var(--tw-pad-bottom, var(--tw-stick-bottom))");
    expect(css).toContain("--tw-pad-bottom: calc(var(--tw-stick-bottom) + var(--tw-door-h) + var(--tw-gap));");
    expect(css).toContain(".taerin-world-friends-btn.is-lifted");
  });

  it("버전 배지는 최신 화면 버전", async () => {
    const version = await import("./lib/taerinVersion");
    expect(version.TAERIN_VERSION).toBe("v3.17.3");
    expect(version.TAERIN_VERSION_NOTE).toContain("v3.9.6");
    expect(version.TAERIN_VERSION_NOTE).toContain("v3.9.4");
  });

  it("🏠 장소 ▾ 는 채팅창 위 **왼쪽**에 붙는다", () => {
    const toggle = css.slice(css.indexOf(".taerin-world-dock-toggle {"), css.indexOf(".taerin-world-dock-toggle {") + 400);
    expect(toggle).toContain("left: var(--tw-edge)");
    expect(toggle).toContain("right: auto");
    expect(toggle).toContain("margin: 0");
    expect(toggle).not.toContain("margin: 0 auto");
    // 넓은 화면에서는 채팅창(420px) 왼쪽 끝에 맞춘다
    const wide = wideBlock(".taerin-world-dock-toggle");
    expect(wide).toContain("left: calc(50% - 210px)");
  });

  it("🚶 걷기 속도·🔊 소리 알약은 ← 나가기와 같은 높이(30px)로 줄었다", () => {
    const bar = css.slice(css.indexOf(".taerin-world-bar.is-tools {"), css.indexOf(".taerin-world-bar.is-tools {") + 300);
    expect(bar).toContain("height: 30px");
    const exit = css.slice(css.indexOf(".taerin-exit {"), css.indexOf(".taerin-exit {") + 500);
    expect(exit).toContain("height: 30px");
    const speed = css.slice(css.indexOf(".taerin-world-speed {"), css.indexOf(".taerin-world-speed {") + 400);
    expect(speed).toContain("height: 24px");
    expect(speed).toContain("font-size: 10.5px");
    // 막대 그래프도 작아져 카드가 커 보이지 않는다
    expect(css).toContain(".taerin-world-speed-dots i:nth-child(5) {\n  height: 12px;");
  });

  it("어떤 창을 열어도 먼저 열린 창은 닫힌다 — openLayer 하나로", () => {
    expect(world3d).toContain("const openLayer = useCallback(");
    expect(world3d).toContain("const closeAll = useCallback(");
    // 열기 호출은 모두 openLayer 를 거친다(팝오버·모달·HUD 패널)
    for (const layer of ["menu", "dock", "chat", "mini", "sky", "sound", "invite", "sheet", "league", "map", "profile", "wallet", "mail", "defense", "craft", "admin", "stats", "gate"]) {
      expect(world3d, layer).toMatch(new RegExp(`openLayer\\([^)]*"${layer}"`));
    }
    // 직접 setX(true) 로 겹쳐 여는 길이 남아 있지 않다
    expect(world3d).not.toContain("setMenuOpen((open) => !open)");
    expect(world3d).not.toContain("setDockOpen((open) => !open)");
    expect(world3d).not.toContain("setMiniOpen((open) => !open)");
    expect(world3d).not.toContain("setChatOpen((open) => !open)");
  });

  it("😊 스마일 칩을 펼치면 채팅창이 팝오버 레이어로 올라가 🏠 장소 버튼을 덮는다", () => {
    const open = css.slice(css.indexOf(".taerin-world-chatbar.is-open {"), css.indexOf(".taerin-world-chatbar.is-open {") + 200);
    expect(open).toContain("z-index: var(--tw-z-popover");
    const base = css.slice(css.indexOf(".taerin-world-chatbar {"), css.indexOf(".taerin-world-chatbar {") + 500);
    expect(base).toContain("z-index: var(--tw-z-hud");
  });

  it("👋 친구 창 — 닉네임 등록 · 내 친구(접속 점) · 지금 접속 중 · 받은 초대 · 🔕 잠금", () => {
    expect(world3d).toContain('className="taerin-friends"');
    expect(world3d).toContain("친구 닉네임으로 등록");
    expect(world3d).toContain("registerFriendNow");
    expect(world3d).toContain("지금 접속 중");
    expect(world3d).toContain("taerin-friends-dot");
    expect(world3d).toContain("받은 초대");
    expect(world3d).toContain("바로 들어가기");
    expect(world3d).toContain("초대 안 받기");
    expect(world3d).toContain("toggleInviteLock");
    // 기존 링크/카톡 공유도 그대로
    expect(world3d).toContain("카톡·문자로 보내기");
    expect(world3d).toContain("sendInvite");
  });

  it("💌 받은 초대는 최상위 팝업 — [바로 들어가기]/[거절]/[초대 안 받기]", () => {
    expect(world3d).toContain('className="taerin-invite-pop-wrap"');
    expect(world3d).toContain("acceptIncoming");
    expect(world3d).toContain("declineIncoming");
    const pop = css.slice(css.indexOf(".taerin-invite-pop-wrap {"), css.indexOf(".taerin-invite-pop-wrap {") + 300);
    expect(pop).toContain("z-index: var(--tw-z-alert");
    expect(pop).toContain("position: absolute");
  });


  it("외곽 필드도 한 번에 한 창 — 가방/도감을 열면 지역 선택 창이 닫힌다", () => {
    expect(field).toContain("setZonePickerOpen(false);");
    const zone = field.slice(field.indexOf("taerin-field-zone"), field.indexOf("taerin-field-zone") + 300);
    expect(zone).toContain("setSheetOpen(false);");
    expect(zone).toContain("setZonePickerOpen(true)");
  });

  it("15초마다 접속을 알리고, 친구가 새로 들어오면 알린다", () => {
    expect(world3d).toContain("pingFriends(");
    // v3.9.0 — 공용 폴링 루프(가려지면 쉬고 429 면 간격을 늘림)로 15초마다
    expect(world3d).toContain("baseMs: 15000");
    expect(world3d).toContain("startPollLoop(");
    expect(world3d).toContain("newlyOnlineFriends");
    expect(world3d).toContain("freshInvites");
  });
});
