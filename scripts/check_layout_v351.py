"""v3.5.1 화면 배치 검사 — 실제 헤드리스 크롬으로 좌표를 재서 확인합니다.

python3 scripts/check_layout_v351.py [dist경로] [포트] [스크린샷경로]

  1) 외곽 필드 — 왼쪽 아래 조이스틱 · 오른쪽 아래 액션 버튼 (360·390·1280)
  2) 마을 상단 바 — 320·360·390·414·430·768·1280 에서 모든 아이콘·⭐ 숫자가 화면 안,
     두 알약·아래 배지(최소지도·습격·날씨·속도·시점)와 겹침 0
  3) 내 집 3D — 조이스틱이 가로 가운데, 안내 문구와 겹침 0 (360·390·1280)

실패가 하나라도 있으면 exit 1. 결과는 [스크린샷경로]/report.json.
"""

from __future__ import annotations

import functools
import http.server
import json
import os
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = sys.argv[1] if len(sys.argv) > 1 else "/workspace/behavior-mbti-game/dist"
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8332
OUT = sys.argv[3] if len(sys.argv) > 3 else "/workspace/downloads/taerin-v351"
os.makedirs(OUT, exist_ok=True)

SEED = """
() => {
  const parts = {
    gender: "boy", skin: "peach", hair: "short", hairColor: "black",
    eyes: "sparkle", mouth: "smile", outfit: "hoodie", outfitColor: "navy",
    accessory: "none", back: "none", hand: "none", background: "sky",
  };
  localStorage.setItem("taerin:avatar:config", JSON.stringify({ version: 1, parts }));
  localStorage.setItem("taerin:avatar:name", "검증");
  localStorage.setItem("taerin:avatar:key", "1234");
  localStorage.setItem("taerin:avatar:admin", "1");
  sessionStorage.setItem("taerin:avatar:admin-key", "1234");
  sessionStorage.setItem("taerin:world:pos", JSON.stringify({ x: 9.6, z: -34.4 }));
  sessionStorage.setItem("taerin:field:pos:forest", JSON.stringify({ x: -7, z: -2.1 }));
}
"""

WORLD_SNAP = """
() => {
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1),
             right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1) };
  };
  const bars = [...document.querySelectorAll(".taerin-world-top .taerin-world-bar")].map((bar) => ({
    bar: box(bar),
    buttons: [...bar.children].map((el) => ({ text: (el.textContent || "").trim().slice(0, 12), box: box(el) })),
  }));
  const root = document.querySelector(".taerin-world");
  return {
    vw: window.innerWidth,
    version: document.querySelector(".taerin-version-badge")?.textContent ?? null,
    shift: root ? getComputedStyle(root).getPropertyValue("--tw-top-shift").trim() : null,
    bars,
    overlays: {
      minimap: box(document.querySelector(".taerin-world-minimap")),
      defense: box(document.querySelector(".taerin-world-defense")),
      weather: box(document.querySelector(".taerin-weather-badge")),
      speed: box(document.querySelector(".taerin-world-speed")),
      view: box(document.querySelector(".taerin-world-view")),
    },
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
}
"""

FIELD_SNAP = """
() => {
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1),
             right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1) };
  };
  return {
    vw: window.innerWidth,
    vh: window.innerHeight,
    version: document.querySelector(".taerin-version-badge")?.textContent ?? null,
    stick: box(document.querySelector(".taerin-field-stick-base")),
    action: box(document.querySelector(".taerin-field-action")),
    target: box(document.querySelector(".taerin-field-target")),
    guide: box(document.querySelector(".taerin-field-guide")),
    top: box(document.querySelector(".taerin-field-top")),
    zone: document.querySelector(".taerin-field")?.getAttribute("data-zone") ?? null,
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
}
"""

HOME_SNAP = """
() => {
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1),
             right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1) };
  };
  return {
    vw: window.innerWidth,
    version: document.querySelector(".taerin-version-badge")?.textContent ?? null,
    joy: box(document.querySelector(".taerin-home-3d-joy")),
    hint: box(document.querySelector(".taerin-home-3d-hint")),
    canvas: box(document.querySelector(".taerin-home-3d")),
    acts: box(document.querySelector(".taerin-home-3d-acts")),
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
}
"""


def overlap(a, b) -> float:
    if not a or not b:
        return 0.0
    ox = min(a["right"], b["right"]) - max(a["x"], b["x"])
    oy = min(a["bottom"], b["bottom"]) - max(a["y"], b["y"])
    return round(ox * oy, 1) if ox > 0 and oy > 0 else 0.0


def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)

    class Quiet(socketserver.TCPServer):
        allow_reuse_address = True

    httpd = Quiet(("127.0.0.1", PORT), handler)
    httpd.RequestHandlerClass.log_message = lambda *a, **k: None
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]


def run() -> int:
    httpd = serve()
    problems: list[str] = []
    report: dict = {}
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=LAUNCH)

        # ---- 2) 마을 상단 바 (여러 폭) ----
        for width, height in ((320, 720), (360, 800), (390, 844), (414, 896), (430, 932), (768, 1024), (1280, 800)):
            label = f"world-{width}"
            context = browser.new_context(viewport={"width": width, "height": height})
            page = context.new_page()
            errors: list[str] = []
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.add_init_script(f"({SEED})();")
            page.goto(f"http://127.0.0.1:{PORT}/#/taerin", wait_until="load")
            page.wait_for_timeout(5200)
            found = page.evaluate(WORLD_SNAP)
            if width in (390, 1280):
                page.screenshot(path=f"{OUT}/{label}.png")
            found["errors"] = errors[:4]
            report[label] = found

            if found["version"] != "v3.5.1":
                problems.append(f"{label}: 버전이 v3.5.1 이 아님 ({found['version']})")
            if found["overflowX"] != 0:
                problems.append(f"{label}: 가로 넘침 {found['overflowX']}")
            for index, bar in enumerate(found["bars"]):
                if bar["bar"]["right"] > found["vw"] + 0.5:
                    problems.append(f"{label}: bar{index} 오른쪽 {bar['bar']['right']} > {found['vw']}")
                if bar["bar"]["x"] < -0.5:
                    problems.append(f"{label}: bar{index} 왼쪽 {bar['bar']['x']} < 0")
                for button in bar["buttons"]:
                    bb = button["box"]
                    if bb["right"] > found["vw"] + 0.5 or bb["x"] < -0.5:
                        problems.append(f"{label}: '{button['text']}' 화면 밖 x={bb['x']} right={bb['right']}")
            if len(found["bars"]) == 2:
                if overlap(found["bars"][0]["bar"], found["bars"][1]["bar"]):
                    problems.append(f"{label}: 두 알약이 겹침")
                for name, area in found["overlays"].items():
                    if overlap(area, found["bars"][0]["bar"]):
                        problems.append(f"{label}: {name} 가 왼쪽 알약과 겹침 {area}")
                    if overlap(area, found["bars"][1]["bar"]):
                        problems.append(f"{label}: {name} 가 오른쪽 알약과 겹침 {area}")
            context.close()

        # ---- 1) 외곽 필드 — 왼쪽 조이스틱 · 오른쪽 액션 ----
        for width, height in ((320, 720), (360, 800), (390, 844), (1280, 800)):
            label = f"field-{width}"
            context = browser.new_context(viewport={"width": width, "height": height})
            page = context.new_page()
            errors: list[str] = []
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.add_init_script(f"({SEED})();")
            page.goto(
                f"http://127.0.0.1:{PORT}/#/taerin-field?zone=forest&target=node:forest-oak&label=큰%20참나무",
                wait_until="load",
            )
            page.wait_for_timeout(5000)
            found = page.evaluate(FIELD_SNAP)
            if width in (390, 1280):
                page.screenshot(path=f"{OUT}/{label}.png")
            found["errors"] = errors[:4]
            report[label] = found

            stick, action = found["stick"], found["action"]
            if not stick or not action:
                problems.append(f"{label}: 조이스틱/액션 버튼 없음")
            else:
                if stick["x"] + stick["w"] / 2 > found["vw"] / 2:
                    problems.append(f"{label}: 조이스틱이 화면 오른쪽에 있음 x={stick['x']}")
                if action["x"] + action["w"] / 2 < found["vw"] / 2:
                    problems.append(f"{label}: 액션 버튼이 화면 왼쪽에 있음 x={action['x']}")
                if overlap(stick, action):
                    problems.append(f"{label}: 조이스틱과 액션 버튼 겹침")
                if action["right"] > found["vw"] + 0.5:
                    problems.append(f"{label}: 액션 버튼이 화면 밖 right={action['right']}")
                if found["top"] and found["top"]["right"] > found["vw"] + 0.5:
                    problems.append(f"{label}: 필드 상단 바가 화면 밖 right={found['top']['right']}")
            context.close()

        # ---- 3) 내 집 3D 조이스틱 가운데 ----
        for width, height in ((360, 800), (390, 844), (1280, 800)):
            label = f"home-{width}"
            context = browser.new_context(viewport={"width": width, "height": height})
            page = context.new_page()
            errors: list[str] = []
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.add_init_script(f"({SEED})();")
            page.goto(f"http://127.0.0.1:{PORT}/#/taerin-home", wait_until="load")
            page.wait_for_timeout(6000)
            found = page.evaluate(HOME_SNAP)
            if width in (390, 1280):
                page.screenshot(path=f"{OUT}/{label}.png")
            found["errors"] = errors[:4]
            report[label] = found

            joy = found["joy"]
            if not joy:
                problems.append(f"{label}: 내 집 조이스틱 없음")
            else:
                center = joy["x"] + joy["w"] / 2
                if abs(center - found["vw"] / 2) > 2:
                    problems.append(f"{label}: 조이스틱 중심 {center} ≠ 화면 가운데 {found['vw'] / 2}")
                if overlap(joy, found["hint"]):
                    problems.append(f"{label}: 조이스틱이 안내 문구와 겹침")
            context.close()

        browser.close()
    httpd.shutdown()

    with open(f"{OUT}/report.json", "w", encoding="utf-8") as handle:
        json.dump({"ok": not problems, "problems": problems, "report": report}, handle, ensure_ascii=False, indent=2)

    for label, data in report.items():
        if label.startswith("world"):
            print(f"== {label} shift={data['shift']} version={data['version']} overflow={data['overflowX']}")
            for index, bar in enumerate(data["bars"]):
                print(f"   bar{index} {bar['bar']}")
                print("      " + " ".join(f"{b['text']}={b['box']['x']}~{b['box']['right']}" for b in bar["buttons"]))
            print(f"   overlays {data['overlays']}")
        elif label.startswith("field"):
            print(f"== {label} zone={data['zone']} stick={data['stick']} action={data['action']}")
        else:
            print(f"== {label} joy={data['joy']} hint={data['hint']} acts={data['acts']}")
    print(json.dumps({"ok": not problems, "problems": problems[:20]}, ensure_ascii=False, indent=2))
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(run())
