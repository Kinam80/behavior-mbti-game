"""UV 좌표 확인용 — 네 칸(빨강·초록·파랑·노랑)을 입힌 VRM 을 찍습니다(설계용, 배포 검사 아님).

    python3 scripts/uv_quadrant_shot.py [--out /workspace/scratch-v396/uv]

`localStorage['taerin:debug:cloth'] = 'quad'` 로 켜고, 정면/측면 두 장을 남깁니다.
"""

from __future__ import annotations

import argparse
import json
import os
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")

PARTS = {
    "gender": "girl",
    "skin": "peach",
    "hair": "long",
    "hairColor": "brown",
    "eyes": "sparkle",
    "mouth": "smile",
    "outfit": "gym",
    "outfitColor": "navy",
    "accessory": "none",
    "back": "none",
    "hand": "none",
    "background": "sky",
}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/scratch-v396/uv")
    parser.add_argument("--port", type=int, default=8937)
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    handler = partial(SimpleHTTPRequestHandler, directory=DIST)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{args.port}/"

    with sync_playwright() as p:
        browser = p.chromium.launch(args=LAUNCH)
        page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=3)
        page.route("**/api/taerin/**", lambda route: route.fulfill(status=503, body="{}"))
        page.add_init_script(
            "(() => {"
            f"localStorage.setItem('taerin:avatar:config', {json.dumps(json.dumps({'version': 1, 'parts': PARTS}))});"
            "localStorage.setItem('taerin:debug:cloth', 'cols');"
            "})()"
        )
        page.goto(f"{base}#/taerin-avatar", wait_until="domcontentloaded")
        page.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=120000)
        page.wait_for_timeout(800)
        page.click(".taerin-av-studio-card")
        page.wait_for_selector(".taerin-studio", timeout=15000)
        page.wait_for_timeout(1500)
        page.locator(".taerin-studio-stage").screenshot(path=os.path.join(args.out, "uv-cols-front.png"))
        page.click('[data-edit-id="av-studio-spin"]')
        page.wait_for_timeout(2600)
        page.locator(".taerin-studio-stage").screenshot(path=os.path.join(args.out, "uv-cols-back.png"))
        browser.close()
    server.shutdown()
    print("saved", args.out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
