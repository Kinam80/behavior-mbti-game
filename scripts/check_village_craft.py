"""🔨 공동 작업실(공방) · 🏷️ 버전 배지 확인 — 3D 마을 실제 헤드리스 크롬.

- 공방 문 앞에 서서 '들어가기' 카드가 뜨는지
- 카드를 눌렀을 때 "곧 채집 재료로 멋진 가구를 만드는 공방이 열려요!" 안내가 뜨는지
- 상단 바에 버전 배지(v3.0.1)가 보이고, 다른 버튼과 겹치지 않는지
"""

from __future__ import annotations

import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8321"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/workspace/downloads/taerin-3d-home-v1"
os.makedirs(OUT, exist_ok=True)

SEED = """
(() => {
  const parts = {
    gender: "girl", skin: "peach", hair: "long", hairColor: "brown",
    eyes: "sparkle", mouth: "smile", outfit: "sailor", outfitColor: "navy",
    accessory: "none", back: "none", hand: "none", background: "sky",
  };
  localStorage.setItem("taerin:avatar:config", JSON.stringify({ version: 1, parts }));
  localStorage.setItem("taerin:avatar:name", "검증");
  localStorage.setItem("taerin:avatar:key", "123");
  localStorage.setItem("taerin:avatar:admin", "1");
  sessionStorage.setItem("taerin:avatar:admin-key", "123");
  sessionStorage.setItem("taerin:world:pos", JSON.stringify({ x: 9.6, z: -34.4 }));
})();
"""

SNAP = """
() => {
  const text = document.body.innerText;
  const box = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
  };
  const hit = (a, b) => {
    if (!a || !b) return 0;
    const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return ox > 0 && oy > 0 ? Math.round(ox * oy) : 0;
  };
  const badge = box('.taerin-version-badge.is-world');
  return {
    doorCard: text.includes('공동 작업실'),
    version: document.querySelector('.taerin-version-badge.is-world')?.textContent ?? null,
    badge,
    bar: box('.taerin-world-bar'),
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    badgeOverlap: hit(badge, box('.taerin-world-bar')),
    text: text.slice(0, 400),
  };
}
"""

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
    )
    results: dict = {}
    for label, width, height in (("1280", 1280, 800), ("390", 390, 844)):
        context = browser.new_context(viewport={"width": width, "height": height})
        page = context.new_page()
        errors: list[str] = []
        page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.add_init_script(SEED)
        page.goto(f"{BASE}/#/", wait_until="load")
        page.wait_for_timeout(4000)
        data = page.evaluate(SNAP)
        page.screenshot(path=f"{OUT}/village-{label}-craft.png", full_page=False)
        # 문 앞 카드의 버튼을 눌러 안내 문구 확인
        try:
            card = page.get_by_role("button", name="들어가기").first
            card.click(timeout=3000)
            page.wait_for_timeout(900)
            data["toast"] = page.evaluate("() => document.body.innerText.includes('채집 재료')")
            page.screenshot(path=f"{OUT}/village-{label}-craft-toast.png", full_page=False)
        except Exception as exc:  # noqa: BLE001
            data["toast"] = False
            errors.append(f"door card: {exc}")
        data["errors"] = errors
        results[label] = data
        context.close()
    browser.close()

with open(f"{OUT}/report-village.json", "w", encoding="utf-8") as handle:
    json.dump(results, handle, ensure_ascii=False, indent=2)
print(json.dumps({key: {k: v for k, v in value.items() if k in ("doorCard", "toast", "version", "overflowX", "badgeOverlap", "errors")} for key, value in results.items()}, ensure_ascii=False, indent=2))
