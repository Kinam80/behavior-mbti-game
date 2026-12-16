// @vitest-environment jsdom
/**
 * ✨ v3.14.1 — 신규 유저 아바타 생성 카드 · 다른 폰에서 불러오기 · 실패 안내 (실제 화면).
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { defaultAvatar } from "../lib/taerinAvatar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage?.clear?.();
  window.history.replaceState({}, "", "/#/taerin-avatar");
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

function renderAvatar() {
  window.history.replaceState({}, "", "/#/taerin-avatar");
  act(() => root.render(<App />));
}

function typeInto(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  act(() => {
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function jsonResponse(body: unknown, status = 200) {
  return { ok: status < 400, status, json: async () => body } as unknown as Response;
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("✨ v3.14.1 — 신규 유저 아바타 생성", () => {
  it("닉네임과 접속 키를 넣고 [✨ 아바타 생성하기]를 누르면 서버에 저장하고 기기에 확정한다", async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}"));
      return jsonResponse({
        ok: true,
        nickname: body.nickname,
        created: true,
        is_admin: false,
        updated_at: "2026-12-16T18:00:00+09:00",
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    renderAvatar();

    const card = container.querySelector('[data-edit-id="av-create"]');
    expect(card).not.toBeNull();
    const go = container.querySelector<HTMLButtonElement>('[data-edit-id="av-create-go"]');
    expect(go?.textContent).toContain("아바타 생성하기");
    // 신규 유저에게는 아래 [✅ 적용하기] 저장줄을 보여 주지 않는다
    expect(container.querySelector(".taerin-av-savebar")).toBeNull();

    const inputs = container.querySelectorAll<HTMLInputElement>('[data-edit-id="av-create"] input');
    expect(inputs).toHaveLength(2);
    typeInto(inputs[0], "새친구");
    typeInto(inputs[1], "newkey1");
    act(() => go?.click());
    await flush();

    const saveCall = fetchMock.mock.calls.find(([url]) => String(url).includes("/api/taerin/avatar/save"));
    expect(saveCall).toBeTruthy();
    const payload = JSON.parse(String(saveCall![1]?.body ?? "{}"));
    expect(payload.nickname).toBe("새친구");
    expect(payload.key).toBe("newkey1");
    expect(payload.avatar.parts.hair).toBe("long");
    expect(window.localStorage.getItem("taerin:avatar:name")).toBe("새친구");
    expect(window.localStorage.getItem("taerin:avatar:key")).toBe("newkey1");
    expect(window.localStorage.getItem("taerin:avatar:config")).toContain('"version":1');
    expect(container.querySelector(".taerin-av-status")?.textContent).toContain("아바타를 만들었어요");
  });

  it("서버가 거절하면 이유를 보여 주고 기기에 유령 아바타를 남기지 않는다", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({ detail: "이미 존재하는 닉네임이에요. 다른 닉네임을 입력해 주세요." }, 409),
      ),
    );
    renderAvatar();
    const inputs = container.querySelectorAll<HTMLInputElement>('[data-edit-id="av-create"] input');
    typeInto(inputs[0], "겹치는이름");
    typeInto(inputs[1], "somekey1");
    act(() => container.querySelector<HTMLButtonElement>('[data-edit-id="av-create-go"]')?.click());
    await flush();

    const status = container.querySelector(".taerin-av-status");
    expect(status?.className).toContain("is-error");
    expect(status?.textContent).toContain("만들지 못했어요");
    expect(status?.textContent).toContain("이미 존재하는 닉네임");
    expect(window.localStorage.getItem("taerin:avatar:name")).toBeNull();
    expect(window.localStorage.getItem("taerin:avatar:config")).toBeNull();
    expect(window.location.hash).toBe("#/taerin-avatar");
  });

  it("다른 폰에서 닉네임·접속 키로 [📥 불러오기] 하면 서버의 외형으로 확정된다", async () => {
    const saved = { version: 1, parts: { ...defaultAvatar().parts, hair: "twin", outfit: "uniform" } };
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes("/api/taerin/avatar/load")) {
        return jsonResponse({
          ok: true,
          nickname: "검사가",
          is_admin: false,
          updated_at: "2026-12-16T18:00:00+09:00",
          avatar: saved,
        });
      }
      return jsonResponse({}, 404);
    });
    vi.stubGlobal("fetch", fetchMock);
    renderAvatar();
    const inputs = container.querySelectorAll<HTMLInputElement>('[data-edit-id="av-create"] input');
    typeInto(inputs[0], "검사가");
    typeInto(inputs[1], "1111a");
    act(() => container.querySelector<HTMLButtonElement>('[data-edit-id="av-create-load"]')?.click());
    await flush();

    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/api/taerin/avatar/load"))).toBe(true);
    expect(window.localStorage.getItem("taerin:avatar:name")).toBe("검사가");
    expect(JSON.parse(window.localStorage.getItem("taerin:avatar:config") ?? "{}").parts.hair).toBe("twin");
    expect(container.querySelector(".taerin-av-status")?.textContent).toContain("불러왔어요");
  });

  it("신규 유저 스튜디오의 완료 버튼은 [✨ 아바타 생성하기]이고 닉네임·키 칸이 함께 있다", () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({}, 404)));
    renderAvatar();
    act(() => container.querySelector<HTMLButtonElement>(".taerin-av-studio-card")?.click());
    expect(container.querySelector(".taerin-studio")).not.toBeNull();
    const create = container.querySelector('[data-edit-id="av-studio-create"]');
    expect(create).not.toBeNull();
    expect(create?.querySelectorAll("input")).toHaveLength(2);
    const apply = container.querySelector<HTMLButtonElement>('[data-edit-id="av-studio-apply-btn"]');
    expect(apply?.textContent).toContain("아바타 생성하기");
  });
});
