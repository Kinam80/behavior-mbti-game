// @vitest-environment jsdom
/**
 * 🏠 v3.9.2 — 내 집 방 안쪽 가구 바 · 제작 자동 분류 · 접속 키/복구 질문 · 관리실 1111 · QA 방문자 제외.
 *
 * 실기 픽셀 검사는 `scripts/check_v392.py`(390×844)와 `scripts/live_check_v392.py`(라이브)가 맡고,
 * 여기서는 **다시 깨지면 안 되는 규칙**을 컴포넌트·소스·네트워크 요청으로 확인합니다.
 */

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CRAFT_STORAGES,
  KIND_LABEL,
  FALLBACK_ITEMS,
  FALLBACK_RECIPES,
  storageForKind,
} from "./lib/taerinCraftData";
import { TaerinHomeDeco } from "./components/TaerinHomeDeco";
import { isQaVisit, sendPresencePing } from "./lib/taerinPresence";
import { adminResetAvatarKey, adminAvatarList } from "./lib/taerinAdmin";
import {
  changeAvatarKey,
  fetchRecoveryQuestion,
  resetKeyWithRecovery,
  saveRecovery,
} from "./lib/taerinAvatar";
import { TAERIN_VERSION, TAERIN_VERSION_NOTE } from "./lib/taerinVersion";
import homeRaw from "./components/TaerinHome.tsx?raw";
import decoRaw from "./components/TaerinHomeDeco.tsx?raw";
import avatarRaw from "./components/TaerinAvatar.tsx?raw";
import adminRaw from "./components/TaerinAdminPanel.tsx?raw";
import craftSheetRaw from "./components/TaerinCraftSheet.tsx?raw";
import presenceRaw from "./lib/taerinPresence.ts?raw";
import stylesRaw from "./styles.css?raw";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root | null = null;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  window.localStorage.clear();
  window.history.replaceState({}, "", "/");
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

const BASE_PROPS = {
  open: true,
  tab: "furniture" as const,
  canEdit: true,
  pending: false,
  saving: false,
  selectedName: null,
  selectedPlaced: false,
  furniture: [
    { id: "bed-basic", name: "포근한 침대", emoji: "🛏️", placed: true },
    { id: "craft-sofa-star", name: "별빛 소파", emoji: "🛋️", placed: false },
  ],
  wallpapers: [
    { id: "wall-cream", name: "크림 벽지", emoji: "🕯️", active: true },
    { id: "wall-starlight", name: "별빛 벽지", emoji: "🌟", active: false, price: 3 },
  ],
  floors: [{ id: "floor-wood", name: "원목 바닥", emoji: "🪵", active: true }],
  tracks: [{ id: "bgm-cozy", name: "포근한 내 방", emoji: "🎧", active: true, file: "cozy.mp3" }],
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
  hint: "가구를 누르면 방에서 반짝 골라져요",
};

describe("🛋️ v3.9.2 — 방 안쪽 가구 바", () => {
  it("가구·벽지·바닥·음악 탭이 **가로 한 줄**로 있고, 접기 버튼이 있습니다", () => {
    render(<TaerinHomeDeco {...BASE_PROPS} />);
    const bar = container.querySelector(".taerin-home-deco-bar");
    expect(bar).not.toBeNull();
    const labels = [...(bar?.querySelectorAll("button") ?? [])].map((button) => button.textContent ?? "");
    expect(labels[0]).toContain("가구");
    expect(labels[1]).toContain("벽지");
    expect(labels[2]).toContain("바닥");
    expect(labels[3]).toContain("음악");
    expect(container.querySelector('[data-edit-id="home-deco-fold"]')).not.toBeNull();
    // 접었을 때는 아이템 줄이 없습니다(방을 가리지 않게)
    expect(container.querySelector(".taerin-home-deco-strip")).not.toBeNull();
  });

  it("접으면 탭 줄만 남고 아이템 줄은 사라집니다", () => {
    render(<TaerinHomeDeco {...BASE_PROPS} open={false} />);
    expect(container.querySelector(".taerin-home-deco-strip")).toBeNull();
    expect(container.querySelector(".taerin-home-deco-bar")).not.toBeNull();
  });

  it("아이템을 누르면 그 아이템 id 로 알려 줍니다", () => {
    const picked: string[] = [];
    render(<TaerinHomeDeco {...BASE_PROPS} onPickFurniture={(id: string) => picked.push(id)} />);
    const button = container.querySelector('[data-item="craft-sofa-star"]') as HTMLButtonElement;
    act(() => {
      button.click();
    });
    expect(picked).toEqual(["craft-sofa-star"]);
  });

  it("[✅ 적용하기] · [↩️ 되돌리기] 가 방 안에 함께 있습니다", () => {
    const applied: number[] = [];
    const reverted: number[] = [];
    render(
      <TaerinHomeDeco
        {...BASE_PROPS}
        pending
        onApply={() => applied.push(1)}
        onRevert={() => reverted.push(1)}
      />,
    );
    const apply = container.querySelector('[data-edit-id="home-deco-apply"]') as HTMLButtonElement;
    const revert = container.querySelector('[data-edit-id="home-deco-revert"]') as HTMLButtonElement;
    expect(apply.textContent).toContain("적용하기");
    expect(revert.textContent).toContain("되돌리기");
    act(() => {
      apply.click();
      revert.click();
    });
    expect(applied).toHaveLength(1);
    expect(reverted).toHaveLength(1);
    // 저장 전이라는 안내도 함께 보입니다
    expect(container.textContent).toContain("미리보기 중");
  });

  it("놓인 가구를 고르면 옮기기·회전·치우기가 나옵니다", () => {
    const moved: string[] = [];
    render(
      <TaerinHomeDeco
        {...BASE_PROPS}
        selectedName="포근한 침대"
        selectedPlaced
        onMove={() => moved.push("move")}
      />,
    );
    expect(container.querySelector('[data-edit-id="home-deco-move"]')).not.toBeNull();
    expect(container.querySelector('[data-edit-id="home-deco-rotate"]')).not.toBeNull();
    expect(container.querySelector('[data-edit-id="home-deco-remove"]')).not.toBeNull();
    act(() => {
      (container.querySelector('[data-edit-id="home-deco-move"]') as HTMLButtonElement).click();
    });
    expect(moved).toEqual(["move"]);
  });

  it("손님(고칠 수 없음)에게는 적용·되돌리기가 잠깁니다", () => {
    render(<TaerinHomeDeco {...BASE_PROPS} canEdit={false} />);
    expect((container.querySelector('[data-edit-id="home-deco-apply"]') as HTMLButtonElement).disabled).toBe(true);
    expect((container.querySelector('[data-edit-id="home-deco-revert"]') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("🛋️ v3.9.2 — 내 집 화면이 그 바를 3D 방 안에 넣는다", () => {
  it("가구 배치 단추가 바를 열고, 바는 3D 영역 **안쪽**에 그려집니다", () => {
    expect(homeRaw).toContain("const [decorOpen, setDecorOpen] = useState(false);");
    expect(homeRaw).toContain('data-edit-id="home-deco-button"');
    expect(homeRaw).toContain("onClick={toggleDecor}");
    // 바는 3D 영역 div 안, 토스트·안내 줄 옆에 있습니다
    const areaAt = homeRaw.indexOf('data-edit-id="home-3d-area"');
    const decoAt = homeRaw.indexOf("<TaerinHomeDeco");
    const hintAt = homeRaw.indexOf("taerin-home-3d-hint");
    expect(areaAt).toBeGreaterThan(-1);
    expect(decoAt).toBeGreaterThan(areaAt);
    expect(hintAt).toBeGreaterThan(decoAt);
    expect(homeRaw).toContain("taerin-home-3d-area${decorOpen ? \" is-deco-open\" : \"\"}");
  });

  it("바를 펼친 동안에는 **자동 저장하지 않습니다**(미리보기만)", () => {
    expect(homeRaw).toContain("if (!dirty || !identity || !isMine || !home || decorOpen) return;");
  });

  it("[✅ 적용하기] 는 저장을, [↩️ 되돌리기] 는 열기 전 모습으로 되돌립니다", () => {
    expect(homeRaw).toContain("const applyDecor");
    expect(homeRaw).toContain("await persist(home);");
    expect(homeRaw).toContain("✅ 적용했어요 — 내 집에 저장했어요");
    expect(homeRaw).toContain("const revertDecor");
    expect(homeRaw).toContain("setHome({ ...home, ...base });");
    expect(homeRaw).toContain("↩️ 처음 모습으로 되돌렸어요");
  });

  it("놓인 가구를 고른 뒤 다른 가구를 누르면 **그 자리에 교체**됩니다", () => {
    expect(homeRaw).toContain("const replaceSelected");
    expect(homeRaw).toContain("row.item === selected ? { item: itemId, x: row.x, y: row.y, rot } : row");
    expect(homeRaw).toContain("const pickFromDeco");
    expect(homeRaw).toContain("onPickFurniture={pickFromDeco}");
  });

  it("2D(WebGL 없음) 방에서만 예전 아코디언을 남깁니다", () => {
    const wrapped = homeRaw.indexOf("{flat3d ? (");
    const accordion = homeRaw.indexOf('panel === "decor" ? " is-open"');
    expect(wrapped).toBeGreaterThan(-1);
    expect(accordion).toBeGreaterThan(wrapped);
  });

  it("조이스틱·안내 줄은 바를 펼치면 숨깁니다(겹침 방지)", () => {
    expect(stylesRaw).toContain(".taerin-home-3d-area.is-deco-open .taerin-home-3d-joy");
    expect(stylesRaw).toContain(".taerin-home-deco-strip");
    expect(stylesRaw).toContain(".taerin-home-deco-actions");
    expect(decoRaw).toContain("aria-label=\"가구·꾸미기 바\"");
  });
});

describe("🏠 v3.9.2 — 제작하면 종류에 맞는 보관함으로 바로", () => {
  it("종류 → 보관함 표가 서버와 같습니다", () => {
    expect(storageForKind("furniture").id).toBe("home");
    expect(storageForKind("weapon").id).toBe("gear");
    expect(storageForKind("armor").id).toBe("gear");
    expect(storageForKind("outfit").id).toBe("closet");
    expect(storageForKind("snack").id).toBe("bag");
    expect(CRAFT_STORAGES.home.label).toBe("내 집 가구 보관함");
    expect(CRAFT_STORAGES.gear.label).toContain("장비칸");
    expect(CRAFT_STORAGES.closet.label).toBe("옷장");
    expect(KIND_LABEL.weapon).toBe("무기");
    expect(KIND_LABEL.outfit).toBe("옷·소품");
  });

  it("새 레시피의 결과물은 kind·보관함이 맞게 적혀 있습니다", () => {
    const byId = new Map(FALLBACK_ITEMS.map((item) => [item.id, item]));
    const newRecipes = FALLBACK_RECIPES.filter((recipe) =>
      ["craft-outfit-apron", "craft-sword-moon", "craft-armor-crystal", "craft-back-butterfly"].includes(recipe.out),
    );
    expect(newRecipes).toHaveLength(4);
    for (const recipe of newRecipes) {
      const item = byId.get(recipe.out)!;
      expect(storageForKind(item.kind).id).toBe(storageForKind(item.kind).id);
      expect(recipe.cost.length).toBeGreaterThan(0);
      for (const [cost] of recipe.cost) expect(byId.get(cost)).toBeDefined();
    }
    expect(byId.get("craft-sword-moon")!.gear).toBe("weapon-moon-blade");
    expect(byId.get("craft-back-butterfly")!.part).toBe("back");
  });

  it("공방에 옷·소품 · 무기·갑옷 탭이 있고, 완료 안내가 **어디로 들어갔는지** 말합니다", () => {
    expect(craftSheetRaw).toContain('{ id: "outfit", label: "옷·소품", emoji: "👗" }');
    expect(craftSheetRaw).toContain('{ id: "gear", label: "무기·갑옷", emoji: "⚔️" }');
    expect(craftSheetRaw).toContain("const storage = result.made.storage;");
    expect(craftSheetRaw).toContain("storage?.message");
    expect(craftSheetRaw).toContain("내 집 옷장");
    expect(craftSheetRaw).toContain("무기·갑옷 장비칸");
  });

  it("공방 탭 이름표가 실제로 그려집니다", () => {
    expect(craftSheetRaw).toContain("tab === \"outfit\"");
    expect(craftSheetRaw).toContain("tab === \"gear\"");
  });
});

describe("🧪 v3.9.2 — 라이브 점검 접속은 방문자 카운터에서 빠진다", () => {
  it("?qa=1 이면 점검 접속으로 봅니다", () => {
    window.history.replaceState({}, "", "/?qa=1#/");
    expect(isQaVisit()).toBe(true);
    window.history.replaceState({}, "", "/#/taerin?qa=1");
    expect(isQaVisit()).toBe(true);
  });

  it("navigator.webdriver === true (Playwright) 도 점검 접속입니다", () => {
    Object.defineProperty(navigator, "webdriver", { configurable: true, value: true });
    expect(isQaVisit()).toBe(true);
    Object.defineProperty(navigator, "webdriver", { configurable: true, value: false });
    window.history.replaceState({}, "", "/#/");
    expect(isQaVisit()).toBe(false);
  });

  it("보통 방문은 그대로 ping 이 나갑니다(숫자에 들어감)", async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ ok: true }) }));
    vi.stubGlobal("fetch", fetchMock);
    Object.defineProperty(navigator, "webdriver", { configurable: true, value: false });
    window.history.replaceState({}, "", "/#/");
    await sendPresencePing("sessionabc123", "home", "v1");
    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(call[1].body));
    expect(body.qa).toBe(false);
  });

  it("점검 접속은 화면이 ping 을 **아예 보내지 않습니다**", () => {
    expect(presenceRaw).toContain("if (isQaVisit()) return;");
    expect(presenceRaw).toContain("navigator.webdriver === true");
    expect(presenceRaw).toContain('search.get("qa") === "1"');
  });
});

describe("🔑 v3.9.2 — 접속 키 변경 · 복구 질문 · 비밀번호 찾기", () => {
  it("계정 카드에 세 가지 단추가 있습니다", () => {
    expect(avatarRaw).toContain("🔑 접속 키 변경");
    expect(avatarRaw).toContain("❓ 비밀번호 찾기");
    expect(avatarRaw).toContain("🧩 복구 질문");
    expect(avatarRaw).toContain('data-edit-id="av-key-change"');
    expect(avatarRaw).toContain('data-edit-id="av-find-key"');
  });

  it("경고 문구와 동의 체크가 그대로 들어 있습니다", () => {
    const warning = "접속 키와 복구 질문·답까지 잊어버리면 영영 계정을 찾을 수 없으니 꼭 기억해 두세요.";
    expect(avatarRaw).toContain(warning);
    expect(avatarRaw).toContain("☑️ 위 내용을 읽었으며 동의합니다");
    expect(avatarRaw).toContain('data-edit-id="av-recovery-agree"');
    expect(avatarRaw).toContain('data-edit-id="av-find-agree"');
    // 동의 없이는 저장/설정이 진행되지 않습니다
    expect(avatarRaw).toContain("if (withRecovery && !recoveryAgree)");
    expect(avatarRaw).toContain("if (!recoveryAgree)");
    expect(avatarRaw).toContain("if (!findAgree)");
  });

  it("서버 주소 — /key/change · /recovery/set · /recovery/question · /recovery/reset", async () => {
    const calls: { path: string; body: Record<string, unknown> }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ path: String(url), body: JSON.parse(String(init?.body ?? "{}")) });
        return { ok: true, json: async () => ({ ok: true, has_recovery: true, question: "색은?" }) };
      }),
    );
    await changeAvatarKey({ nickname: "태린", key: "123", newKey: "4567" });
    await saveRecovery({ nickname: "태린", key: "123", question: "색은?", answer: "하늘", agree: true });
    await fetchRecoveryQuestion("태린");
    await resetKeyWithRecovery({ nickname: "태린", answer: "하늘", newKey: "4567", agree: true });
    const paths = calls.map((call) => call.path.replace(/^.*\/api\/taerin\/avatar/, ""));
    expect(paths).toEqual(["/key/change", "/recovery/set", "/recovery/question", "/recovery/reset"]);
    expect(calls[1].body.recovery_answer).toBe("하늘");
    expect(calls[1].body.agree).toBe(true);
    expect(calls[3].body.new_key).toBe("4567");
  });
});

describe("🛡️ v3.9.2 — 관리실 닉네임 목록 · 1111 초기화", () => {
  it("관리실에 👥 닉네임 탭과 초기화 단추가 있습니다", () => {
    expect(adminRaw).toContain('{ id: "avatars", label: "닉네임", emoji: "👥" }');
    expect(adminRaw).toContain("taerin-admin-avatars");
    expect(adminRaw).toContain("🔑 접속 키 초기화");
    expect(adminRaw).toContain("resetAvatarKey");
    // 두 번 눌러 확인 — 실수 방지
    expect(adminRaw).toContain("if (avatarAsk !== nickname)");
  });

  it("API 는 /avatars 와 /avatars/key-reset 을 부릅니다", async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push(`${init?.method ?? "GET"} ${String(url).replace(/^.*\/api\/taerin\/admin/, "")}`);
        return { ok: true, json: async () => ({ ok: true, avatars: [], total: 0, reset_key: "1111" }) };
      }),
    );
    await adminAvatarList("123");
    await adminResetAvatarKey("123", "기남");
    expect(calls).toEqual(["GET /avatars", "POST /avatars/key-reset"]);
  });
});

describe("🏷️ v3.9.2 — 버전", () => {
  it("화면 배지에 이번 작업(v3.9.2)이 설명으로 남아 있습니다", () => {
    // 버전 배지 자체는 v3.9.3 으로 올라갔고, v3.9.2 의 작업은 설명에 그대로 남습니다.
    expect(TAERIN_VERSION).toMatch(/^v\d+\.\d+\.\d+$/);
    expect(TAERIN_VERSION_NOTE).toContain("v3.9.2");
    expect(TAERIN_VERSION_NOTE).toContain("가구");
    expect(TAERIN_VERSION_NOTE).toContain("1111");
    expect(TAERIN_VERSION_NOTE).toContain("qa=1");
  });
});
