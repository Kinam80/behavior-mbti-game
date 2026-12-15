"""v3.10.0 — 스타일별 머리·옷·얼굴을 한 번에 캡처(눈으로 확인용)."""
import json, os, sys, threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright
LAUNCH = ["--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist","--enable-unsafe-swiftshader"]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")
OUT = "/workspace/downloads/taerin-v3100/preview"
PARTS = {"gender":"girl","skin":"peach","hair":"long","hairColor":"brown","eyes":"sparkle","mouth":"smile","outfit":"tee","outfitColor":"navy","accessory":"none","face":"none","back":"none","hand":"none","background":"sky"}
os.makedirs(OUT, exist_ok=True)
kind = sys.argv[1] if len(sys.argv) > 1 else "hair"
items = sys.argv[2].split(",") if len(sys.argv) > 2 else []
gender = sys.argv[3] if len(sys.argv) > 3 else "girl"
handler = partial(SimpleHTTPRequestHandler, directory=DIST)
server = ThreadingHTTPServer(("127.0.0.1", 8951), handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as p:
    browser = p.chromium.launch(args=LAUNCH)
    page = browser.new_page(viewport={"width":390,"height":844}, device_scale_factor=2)
    page.on("pageerror", lambda e: print("pageerror", e))
    page.route("**/api/taerin/**", lambda r: r.fulfill(status=503, body="{}"))
    parts = {**PARTS, "gender": gender, "hair": "short" if gender == "boy" else "long"}
    page.add_init_script("localStorage.setItem('taerin:avatar:config', "+json.dumps(json.dumps({"version":1,"parts":parts}))+");localStorage.setItem('taerin:avatar:name','검사');")
    page.goto("http://127.0.0.1:8951/#/taerin-avatar", wait_until="domcontentloaded")
    page.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=120000)
    page.wait_for_timeout(700); page.click(".taerin-av-studio-card"); page.wait_for_timeout(1500)
    tab = {"hair":"머리","outfit":"옷","face":"얼굴","accessory":"머리 위","back":"등/몸","hairColor":"머리색"}[kind]
    page.locator(".taerin-studio-tab", has_text=tab).first.click(); page.wait_for_timeout(300)
    for item in items:
        sel = f'.taerin-studio-card[data-option="{item}"]' if kind != "hairColor" else f'.taerin-studio-dot[data-option="{item}"]'
        page.locator(sel).first.click(); page.wait_for_timeout(320)
        page.click('[data-edit-id="av-studio-turn-reset"]'); page.wait_for_timeout(420)
        page.locator(".taerin-studio-stage").screenshot(path=f"{OUT}/{kind}-{gender}-{item}.png")
        st = page.evaluate("() => window.__taeriGearPreview ? null : (window.__taerinGearPreview ? window.__taerinGearPreview().look : null)")
        print(item, (st or {}).get("decorNames"))
    browser.close()
server.shutdown()
