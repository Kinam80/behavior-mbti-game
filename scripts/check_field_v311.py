"""⚔️ 태린이 마을 외곽 필드 v3.5.0 — 양손 조작(**오른쪽 조이스틱 · 왼쪽 액션**) · 손 도구 3D 동작 · 드롭 흡수.

390×844 · 1280×800 두 크기에서 실제 헤드리스 크롬으로
  1) 숲 — 나무 앞 [🪓 채집] · 도끼를 휘두르는 장면 · 드롭이 바닥에 떨어졌다 몸으로 빨려 들어오는 장면 · 나무가 사라진 자리
  2) 숲 호수 — [🎣 낚시]
  3) 숲 몬스터 — [⚔️ 공격] · 몬스터가 쓰러지고 전리품이 빨려 들어옴
  4) 숲 빈 곳 — [⚔️ 휘두르기]
  5) 돌산 — 광맥 앞 [⛏️ 채굴] · 곡괭이 내려찍기

좌표를 지키는지(오른쪽/왼쪽 아래·겹침 0)도 함께 잽니다. 서버(api.hancum.com)가 살아 있어야
실제 채집·사냥과 드롭 연출이 나옵니다. 테스트 아바타는 `검증`/`검증폰`, 키 `1234`.
"""

from __future__ import annotations

import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8321"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/workspace/downloads/taerin-stage2-v311"
os.makedirs(OUT, exist_ok=True)

SEED = """
(name) => {
  const parts = {
    gender: "girl", skin: "peach", hair: "long", hairColor: "brown",
    eyes: "sparkle", mouth: "smile", outfit: "sailor", outfitColor: "navy",
    accessory: "none", back: "none", hand: "none", background: "sky",
  };
  localStorage.setItem("taerin:avatar:config", JSON.stringify({ version: 1, parts }));
  localStorage.setItem("taerin:avatar:name", name);
  localStorage.setItem("taerin:avatar:key", "1234");
  localStorage.setItem("taerin:avatar:admin", "1");
  sessionStorage.setItem("taerin:avatar:admin-key", "1234");
}
"""

SNAP = """
() => {
  const box = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
  };
  const text = document.body.innerText;
  const button = document.querySelector(".taerin-field-action");
  return {
    text: text.replace(/\\s+/g, " ").slice(0, 700),
    zone: document.querySelector(".taerin-field")?.getAttribute("data-zone") ?? null,
    version: document.querySelector(".taerin-version-badge")?.textContent ?? null,
    label: button?.querySelector(".taerin-field-action-label")?.textContent ?? null,
    emoji: button?.querySelector(".taerin-field-action-emoji")?.textContent ?? null,
    tone: button ? [...button.classList].find((c) => c.startsWith("is-")) ?? null : null,
    target: document.querySelector(".taerin-field-target")?.textContent ?? null,
    stick: box(".taerin-field-stick-base"),
    action: box(".taerin-field-action"),
    pill: box(".taerin-field-target"),
    top: box(".taerin-field-top"),
    toast: box(".taerin-field-toast"),
    drops: box(".taerin-field-drops"),
    guide: box(".taerin-field-guide"),
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
}
"""


def overlap(a, b) -> int:
    if not a or not b:
        return 0
    ox = min(a["x"] + a["w"], b["x"] + b["w"]) - max(a["x"], b["x"])
    oy = min(a["y"] + a["h"], b["y"] + b["h"]) - max(a["y"], b["y"])
    return int(ox * oy) if ox > 0 and oy > 0 else 0


def run() -> int:
    results: dict = {}
    problems: list[str] = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
        )
        for label, width, height, who in (
            ("1280", 1280, 800, "검증"),
            ("390", 390, 844, "검증폰"),
        ):
            context = browser.new_context(viewport={"width": width, "height": height})
            page = context.new_page()
            errors: list[str] = []
            page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
            page.on("pageerror", lambda exc: errors.append(str(exc)))

            def open_field(zone: str, x: float, z: float, query: str = "", zoom: int = 0, orbit: int = 0) -> dict:
                nonlocal page
                page.close()
                page = context.new_page()
                page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
                page.on("pageerror", lambda exc: errors.append(str(exc)))
                page.add_init_script(f"({SEED})({json.dumps(who, ensure_ascii=False)});")
                page.add_init_script(
                    f'sessionStorage.setItem("taerin:field:pos:{zone}", JSON.stringify({{ x: {x}, z: {z} }}));'
                )
                page.goto(f"{BASE}/#/taerin-field?zone={zone}{query}", wait_until="load")
                page.wait_for_function(
                    f"() => document.querySelector('.taerin-field')?.getAttribute('data-zone') === '{zone}'",
                    timeout=15000,
                )
                page.wait_for_timeout(3800)
                box = page.locator(".taerin-field-canvas").bounding_box()
                if box:
                    cx = box["x"] + box["width"] / 2
                    cy = box["y"] + box["height"] * 0.55
                    if zoom:
                        page.mouse.move(cx, cy)
                        for _ in range(zoom):
                            page.mouse.wheel(0, -120)
                        page.wait_for_timeout(600)
                    if orbit:
                        # 옆모습 3/4 — 손에 든 도구가 몸에 가리지 않게
                        page.mouse.move(cx, cy)
                        page.mouse.down()
                        page.mouse.move(cx + orbit, cy, steps=8)
                        page.mouse.up()
                        page.wait_for_timeout(700)
                return page.evaluate(SNAP)

            def shot(name: str) -> None:
                page.screenshot(path=f"{OUT}/{label}-{name}.png")

            def burst(prefix: str, waits: list[int]) -> None:
                for index, wait in enumerate(waits):
                    page.wait_for_timeout(wait)
                    shot(f"{prefix}-{index + 1}")

            # 첫 페이지는 입력이 붙기 전일 수 있어 한 번 미리 열어 둡니다(웜업)
            open_field("forest", 0, 8.2)

            # ---------- 1) 숲 · 호수 앞 — 낚싯대 ----------
            state = open_field("forest", 3.0, 7.2, zoom=16, orbit=150)
            results[f"{label}:fish"] = state
            shot("5-fish-ready")
            if state["label"] != "낚시" or state["emoji"] != "🎣":
                problems.append(f"{label}: 호수 앞 버튼이 낚시/🎣 가 아님 — {state['label']} {state['emoji']}")
            page.locator(".taerin-field-action").click()
            shot("6-fish-action-1")
            burst("6-fish-action", [110, 130, 160, 220])

            # ---------- 2) 숲 · 슬라임 앞 — 칼 공격 ----------
            state = open_field("forest", -3, 0.6, zoom=16, orbit=150)
            results[f"{label}:attack"] = state
            shot("7-attack-ready")
            if state["label"] != "공격" or state["tone"] != "is-attack":
                problems.append(f"{label}: 몬스터 앞 버튼이 공격/빨강이 아님 — {state['label']} {state['tone']}")
            page.locator(".taerin-field-action").click()
            shot("8-attack-action-1")
            burst("8-attack-action", [90, 110, 140, 180, 240])
            burst("9-attack-loot", [220, 260, 320, 400])
            after_attack = page.evaluate(SNAP)
            results[f"{label}:attack_after"] = after_attack
            page.wait_for_timeout(1000)
            shot("10-attack-after")

            # ---------- 3) 숲 · 빈 곳 — 휘두르기 ----------
            state = open_field("forest", -9.5, 8.5, zoom=16, orbit=150)
            results[f"{label}:swing"] = state
            shot("11-swing-ready")
            if state["label"] != "휘두르기":
                problems.append(f"{label}: 빈 곳 버튼이 휘두르기가 아님 — {state['label']}")
            page.locator(".taerin-field-action").click()
            shot("12-swing-action-1")
            burst("12-swing-action", [90, 110, 140])

            # ---------- 4) 돌산 · 철광맥 앞 — 곡괭이 채굴 ----------
            state = open_field("mountain", 6.5, -1.2, zoom=16, orbit=150)
            results[f"{label}:mine"] = state
            shot("13-mine-ready")
            if state["label"] != "채굴" or state["emoji"] != "⛏️":
                problems.append(f"{label}: 광맥 앞 버튼이 채굴/⛏️ 가 아님 — {state['label']} {state['emoji']}")
            page.locator(".taerin-field-action").click()
            shot("14-mine-action-1")
            burst("14-mine-action", [90, 120, 150, 200, 260])
            burst("15-mine-loot", [220, 280, 360])

            # ---------- 5) 숲 · 큰 참나무 앞 — 도끼 채집 ----------
            state = open_field("forest", -7, -5.9, zoom=16, orbit=150)
            results[f"{label}:chop"] = state
            shot("1-chop-ready")
            if state["label"] != "채집" or state["emoji"] != "🪓":
                problems.append(f"{label}: 나무 앞 버튼이 채집/🪓 가 아님 — {state['label']} {state['emoji']}")
            if state["tone"] != "is-chop":
                problems.append(f"{label}: 채집 버튼 색이 초록 계열이 아님 — {state['tone']}")
            if not state["target"] or "큰 참나무" not in state["target"]:
                problems.append(f"{label}: 대상 배지에 큰 참나무가 없음 — {state['target']}")
            if state["version"] and "v3.5.0" not in state["version"]:
                problems.append(f"{label}: 버전 배지가 v3.5.0 이 아님 — {state['version']}")

            stick, action = state["stick"], state["action"]
            if not stick or not action:
                problems.append(f"{label}: 조이스틱 또는 액션 버튼이 없음")
            else:
                # 2026-12-13 v3.5.0 — 조이스틱은 **오른쪽 아래**, 액션 버튼은 **왼쪽 아래**(사용자 지시).
                if stick["x"] < width * 0.5:
                    problems.append(f"{label}: 조이스틱이 오른쪽이 아님 — x {stick['x']} w {stick['w']}")
                if action["x"] + action["w"] > width * 0.5:
                    problems.append(f"{label}: 액션 버튼이 왼쪽이 아님 — x {action['x']} w {action['w']}")
                if overlap(stick, action):
                    problems.append(f"{label}: 조이스틱과 액션 버튼이 겹침 {overlap(stick, action)}")
                if action["y"] + action["h"] > height:
                    problems.append(f"{label}: 액션 버튼이 화면 밖으로 나감")
                if overlap(state["pill"], action):
                    problems.append(f"{label}: 대상 배지가 액션 버튼을 덮음")
                if overlap(state["top"], action):
                    problems.append(f"{label}: 상단 바와 액션 버튼이 겹침")
                if overlap(state["stick"], state["top"]):
                    problems.append(f"{label}: 상단 바와 조이스틱이 겹침")
            if state["overflowX"] != 0:
                problems.append(f"{label}: 가로 넘침 {state['overflowX']}")

            page.locator(".taerin-field-action").click()
            shot("2-chop-action-1")
            burst("2-chop-action", [90, 120, 150, 200, 260, 320])
            burst("3-chop-loot", [200, 240, 300, 400])
            after = page.evaluate(SNAP)
            results[f"{label}:chop_after"] = after
            page.wait_for_timeout(1200)
            shot("4-chop-after")
            if "채집!" not in after["text"] and "원목" not in after["text"]:
                problems.append(f"{label}: 채집 결과 문구가 없음 — {after['text'][:180]}")
            if after["label"] == "채집" and after["target"] and "초" not in after["target"]:
                problems.append(f"{label}: 채집 뒤 쿨타임 표시가 없음 — {after['target']}")

            results[f"{label}:errors"] = errors[:10]
            if errors:
                problems.append(f"{label}: 콘솔 오류 {errors[:3]}")
            context.close()
        browser.close()

    summary = {"ok": not problems, "problems": problems, "results": results}
    with open(f"{OUT}/report.json", "w", encoding="utf-8") as handle:
        json.dump(summary, handle, ensure_ascii=False, indent=2)
    print(json.dumps({"ok": not problems, "problems": problems[:14]}, ensure_ascii=False, indent=2))
    for key in sorted(results):
        if key.endswith("errors"):
            continue
        data = results[key]
        print(f"-- {key}: {data.get('emoji')} {data.get('label')} · {data.get('target')}")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(run())
