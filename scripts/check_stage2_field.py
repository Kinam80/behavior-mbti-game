"""🌲 태린이 마을 2단계(v3.1.0) — 실제 헤드리스 크롬으로 화면 확인 + 스크린샷.

390×844 · 1280×800 두 크기에서
  1) 외곽 필드(숲) — 길 안내 핀·화살표, 노드 앞 [채집] 카드, 채집 결과
  2) 외곽 필드(돌산) — 몬스터 앞 [공격] 카드
  3) 🔨 공동 작업실 — 1차 가공 탭 · 가구·전자 탭
  4) 아이템 상세 — [획득 경로] + 하위 재료 역추적 트리
  5) 마을 안 길 안내 — 공방까지 핀·화살표

서버(api.hancum.com)가 살아 있으면 실제 채집도 해 봅니다. 테스트 아바타는 `검증`/`1234`.
"""

from __future__ import annotations

import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8321"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/workspace/downloads/taerin-stage2-v310"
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
  sessionStorage.setItem("taerin:field:pos:forest", JSON.stringify({ x: -7, z: -2.1 }));
  sessionStorage.setItem("taerin:field:pos:mountain", JSON.stringify({ x: -2, z: 6.2 }));
  sessionStorage.setItem("taerin:world:pos", JSON.stringify({ x: 9.6, z: -34.4 }));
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
  return {
    text: text.replace(/\\s+/g, " ").slice(0, 900),
    zone: document.querySelector(".taerin-field")?.getAttribute("data-zone") ?? null,
    version: document.querySelector(".taerin-version-badge")?.textContent ?? null,
    canvas: box(".taerin-field-canvas"),
    top: box(".taerin-field-top"),
    act: box(".taerin-field-target"),
    action: box(".taerin-field-action"),
    stick: box(".taerin-field-stick-base"),
    guide: box(".taerin-field-guide"),
    drops: box(".taerin-field-drops"),
    sheet: box(".taerin-craft-sheet"),
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    hasGather: text.includes("채집"),
    hasAttack: text.includes("공격"),
    hasPaths: text.includes("획득 경로"),
    hasTrace: text.includes("하위 재료 역추적"),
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
            denied: list[str] = []
            page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
            page.on("pageerror", lambda exc: errors.append(str(exc)))
            page.on(
                "response",
                lambda response: denied.append(f"{response.status} {response.url}")
                if response.status >= 400
                else None,
            )
            page.add_init_script(f"({SEED})({json.dumps(who, ensure_ascii=False)});")
            shots: dict = {}

            def snap(name: str) -> dict:
                page.screenshot(path=f"{OUT}/{label}-{name}.png")
                return page.evaluate(SNAP)

            # 1) 숲 — 길 안내 + 노드 앞 채집 카드
            page.goto(f"{BASE}/#/taerin-field?zone=forest&target=node:forest-oak&label=큰%20참나무", wait_until="load")
            page.wait_for_timeout(4500)
            found = snap("1-forest")
            shots["forest"] = found
            if found["zone"] != "forest":
                problems.append(f"{label}: 숲 필드가 열리지 않음 ({found['zone']})")
            if not found["canvas"]:
                problems.append(f"{label}: 필드 캔버스 없음")
            if not found["hasGather"]:
                problems.append(f"{label}: 채집 카드 없음 — {found['text'][:200]}")
            if found["overflowX"] != 0:
                problems.append(f"{label}: 가로 넘침 {found['overflowX']}")
            if overlap(found["action"], found["stick"]):
                problems.append(f"{label}: 액션 버튼이 조이스틱을 덮음")

            # 채집 눌러 보기(서버가 살아 있으면 실제 지급). 같은 이름은 서버 쿨타임(75초)이 공유되니
            # 화면 크기마다 다른 테스트 아바타를 쓰고, 이미 쿨타임이면 그 화면을 그대로 남깁니다.
            try:
                page.locator(".taerin-field-action").click(timeout=4000)
                page.wait_for_timeout(2200)
                shots["gather"] = snap("2-gather")
                if "채집!" not in shots["gather"]["text"] and "원목" not in shots["gather"]["text"]:
                    problems.append(f"{label}: 채집 결과가 화면에 없음 — {shots['gather']['text'][:160]}")
            except Exception as exc:  # noqa: BLE001 - 버튼이 없으면 화면만 남깁니다
                shots["gather"] = snap("2-gather-wait")
                if "초" not in shots["gather"]["text"]:
                    problems.append(f"{label}: 채집 단추도 쿨타임 표시도 없음 ({exc.__class__.__name__})")

            # 2) 돌산 — 몬스터 앞 공격 카드
            page.goto(f"{BASE}/#/taerin-field?zone=mountain", wait_until="load")
            page.wait_for_timeout(1200)
            page.wait_for_function(
                "() => document.querySelector('.taerin-field')?.getAttribute('data-zone') === 'mountain'",
                timeout=8000,
            )
            page.wait_for_timeout(3200)
            shots["mountain"] = snap("3-mountain")
            if not shots["mountain"]["hasAttack"]:
                problems.append(f"{label}: 공격 카드 없음 — {shots['mountain']['text'][:200]}")

            # 3) 마을 → 공방 문 앞 → 제작 창
            page.goto(f"{BASE}/#/taerin", wait_until="load")
            page.wait_for_timeout(4000)
            try:
                page.get_by_role("button", name="공동 작업실 들어가기").click(timeout=4000)
                page.wait_for_timeout(1800)
                shots["craft"] = snap("4-craft-process")
                page.locator(".taerin-craft-tab", has_text="가구·전자").first.click(timeout=3000)
                page.wait_for_timeout(600)
                shots["craft_build"] = snap("5-craft-build")
                # 벽걸이 TV 상세 — 획득 경로 + 역추적
                page.locator(".taerin-recipe-main", has_text="벽걸이 TV").first.click(timeout=3000)
                page.wait_for_timeout(600)
                shots["detail"] = snap("6-item-detail")
                if not shots["detail"]["hasTrace"]:
                    problems.append(f"{label}: 역추적 트리가 상세에 없음")
            except Exception as exc:  # noqa: BLE001
                problems.append(f"{label}: 공방 창을 열지 못함 ({exc})")

            # 4) 마을 안 길 안내 — 공방까지 화살표 (입구에서 시작하는 새 화면으로)
            page.close()
            page = context.new_page()
            page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
            page.on("pageerror", lambda exc: errors.append(str(exc)))
            page.add_init_script(f"({SEED})({json.dumps(who, ensure_ascii=False)});")
            page.add_init_script(
                'sessionStorage.setItem("taerin:world:pos", JSON.stringify({ x: 0, z: 20.4 }));'
            )
            page.goto(f"{BASE}/#/taerin?guide=craft", wait_until="load")
            page.wait_for_timeout(3800)
            shots["village_guide"] = snap("7-village-guide")
            if not shots["village_guide"]["guide"]:
                problems.append(f"{label}: 마을 길 안내 배너 없음")

            results[label] = {"shots": shots, "errors": errors, "denied": denied[:12]}
            context.close()
        browser.close()

    summary = {"ok": not problems, "problems": problems, "results": results}
    with open(f"{OUT}/report.json", "w", encoding="utf-8") as handle:
        json.dump(summary, handle, ensure_ascii=False, indent=2)
    print(json.dumps({"ok": not problems, "problems": problems[:12]}, ensure_ascii=False, indent=2))
    for label, data in results.items():
        print(f"-- {label}: 버전 {data['shots'].get('forest', {}).get('version')} · 오류 {data['errors'][:3]}")
        print(f"   거절된 요청 {data['denied'][:5]}")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(run())
