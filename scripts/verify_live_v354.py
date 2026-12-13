"""v3.5.4 라이브 확인 — https://mbti.hancum.com/ 에서 실제 좌표·버전을 잽니다.

python3 scripts/verify_live_v354.py [출력경로]
"""

from __future__ import annotations

import json
import os
import sys

from playwright.sync_api import sync_playwright

OUT = sys.argv[1] if len(sys.argv) > 1 else "/workspace/downloads/taerin-v354/live"
os.makedirs(OUT, exist_ok=True)
URL = "https://mbti.hancum.com/#/taerin"

SEED = """
() => {
  const parts = { gender: "boy", skin: "peach", hair: "short", hairColor: "black",
    eyes: "sparkle", mouth: "smile", outfit: "hoodie", outfitColor: "navy",
    accessory: "none", back: "none", hand: "none", background: "sky" };
  localStorage.setItem("taerin:avatar:config", JSON.stringify({ version: 1, parts }));
  localStorage.setItem("taerin:avatar:name", "검증");
  localStorage.setItem("taerin:avatar:key", "1234");
}
"""

SNAP = """
() => {
  const box = (sel) => { const el = document.querySelector(sel); if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), right: +r.right.toFixed(1) }; };
  return {
    vw: innerWidth, vh: innerHeight,
    exit: box(".taerin-exit"), tools: box(".taerin-world-bar.is-tools"),
    speed: box(".taerin-world-speed"), weather: box(".taerin-weather-badge"),
    badge: box(".taerin-world-defense"), toggle: box(".taerin-world-dock-toggle"),
    chat: box(".taerin-world-chatbar"), stick: box(".taerin-world-stick-base"),
    version: document.querySelector(".taerin-version-badge")?.textContent ?? null,
  };
}
"""

problems: list[str] = []
report: dict = {}

with sync_playwright() as pw:
    browser = pw.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader"])
    for width, height in ((390, 844), (1280, 800)):
        label = f"live-{width}"
        context = browser.new_context(viewport={"width": width, "height": height})
        page = context.new_page()
        page.add_init_script(f"({SEED})();")
        page.goto(URL, wait_until="load")
        page.wait_for_timeout(7000)
        if not page.evaluate("() => Boolean(document.querySelector('.taerin-world'))"):
            problems.append(f"{label}: 3D 마을이 안 열림")
        found = page.evaluate(SNAP)
        # 버전은 ☰ ▾ 메뉴 안에 있습니다
        try:
            page.locator(".taerin-world-menu-toggle").first.click(timeout=6000)
            page.wait_for_timeout(500)
            found["version"] = page.evaluate(
                "() => document.querySelector('.taerin-version-badge')?.textContent ?? null"
            )
            page.screenshot(path=f"{OUT}/{label}-menu.png")
            page.keyboard.press("Escape")
            page.wait_for_timeout(300)
        except Exception as exc:  # noqa: BLE001
            problems.append(f"{label}: 메뉴를 열지 못함 ({type(exc).__name__})")
        report[label] = found
        page.screenshot(path=f"{OUT}/{label}-idle.png")

        if found["version"] != "v3.5.4":
            problems.append(f"{label}: 버전이 v3.5.4 가 아님 ({found['version']})")
        if found["exit"] and found["weather"] and abs(found["exit"]["y"] - found["weather"]["y"]) > 4:
            problems.append(f"{label}: 날씨가 나가기와 다른 높이")
        if found["weather"] and found["badge"]:
            gap = found["badge"]["y"] - (found["weather"]["y"] + found["weather"]["h"])
            if not (4 <= gap <= 16):
                problems.append(f"{label}: 날씨→습격 텀 {gap}px")
        if found["exit"] and found["tools"] and abs(found["exit"]["h"] - found["tools"]["h"]) > 2:
            problems.append(f"{label}: 도구 알약 높이 {found['tools']['h']} vs 나가기 {found['exit']['h']}")
        if found["toggle"] and found["chat"] and abs(found["toggle"]["x"] - found["chat"]["x"]) > 1.5:
            problems.append(f"{label}: 장소 토글이 채팅창 왼쪽이 아님")
        if found["stick"] and width < 720 and found["stick"]["x"] > 14:
            problems.append(f"{label}: 조이스틱이 왼쪽이 아님")
        if found["stick"] and abs(found["stick"]["w"] - 88) > 1.5:
            problems.append(f"{label}: 조이스틱 지름 {found['stick']['w']}")
        context.close()
    browser.close()

with open(f"{OUT}/report.json", "w", encoding="utf-8") as handle:
    json.dump({"ok": not problems, "problems": problems, "report": report}, handle, ensure_ascii=False, indent=2)
print(json.dumps({"ok": not problems, "problems": problems, "version": [v.get("version") for v in report.values()]}, ensure_ascii=False))
raise SystemExit(0 if not problems else 1)
