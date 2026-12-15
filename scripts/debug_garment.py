"""🛠️ v3.10.1 개발용 — 옷 조각을 하나씩 꺼 보고 어디가 문제인지 눈으로 확인합니다.

    python3 scripts/debug_garment.py tee [hide-name,...]
"""
import json, os, sys, threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright
LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")
OUT = "/workspace/downloads/taerin-v3101/debug"
PARTS = {"gender": "girl", "skin": "peach", "hair": "long", "hairColor": "brown", "eyes": "sparkle", "mouth": "smile",
         "outfit": "tee", "outfitColor": "navy", "accessory": "none", "face": "none", "back": "none", "hand": "none", "background": "sky"}
outfit = sys.argv[1] if len(sys.argv) > 1 else "tee"
gender = sys.argv[3] if len(sys.argv) > 3 else "girl"
os.makedirs(OUT, exist_ok=True)
handler = partial(SimpleHTTPRequestHandler, directory=DIST)
server = ThreadingHTTPServer(("127.0.0.1", 8957), handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as p:
    browser = p.chromium.launch(args=LAUNCH)
    page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
    page.on("pageerror", lambda e: print("pageerror", e))
    page.route("**/api/taerin/**", lambda r: r.fulfill(status=503, body="{}"))
    parts = {**PARTS, "outfit": outfit, "gender": gender, "hair": "short" if gender == "boy" else "long"}
    page.add_init_script("localStorage.setItem('taerin:avatar:config', " + json.dumps(json.dumps({"version": 1, "parts": parts})) + ");localStorage.setItem('taerin:avatar:name','검사');")
    page.goto("http://127.0.0.1:8957/#/taerin-avatar", wait_until="domcontentloaded")
    page.wait_for_function("() => window.__taerinGearPreview && window.__taerinGearPreview().vrmReady", timeout=120000)
    page.wait_for_timeout(700)
    page.click(".taerin-av-studio-card"); page.wait_for_timeout(1500)
    page.locator(".taerin-studio-tab", has_text="옷").first.click(); page.wait_for_timeout(300)
    page.locator(f'.taerin-studio-card[data-option="{outfit}"]').first.click(); page.wait_for_timeout(600)
    page.click('[data-edit-id="av-studio-turn-reset"]'); page.wait_for_timeout(600)
    info = page.evaluate("""() => {
      const host = (window.__taerinLookHosts || [])[0];
      if (!host) return null;
      const out = [];
      host.root.traverse((node) => {
        if (!node.isMesh) return;
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        const names = mats.map((m) => m && m.name).filter(Boolean);
        if (!node.geometry) return;
        node.geometry.computeBoundingBox();
        const b = node.geometry.boundingBox;
        out.push({ id: node.id, names: names.join('+'), visible: node.visible,
          box: b ? [b.min.toArray().map(v=>+v.toFixed(3)), b.max.toArray().map(v=>+v.toFixed(3))] : null,
          decor: node.parent && node.parent.parent && node.parent.parent.userData ? (node.parent.parent.userData.taerinDecor || null) : null });
      });
      return out;
    }""")
    look = page.evaluate("() => (window.__taerinGearPreview() || {}).look || {}")
    print("look:", json.dumps({k: look.get(k) for k in ["outfit", "garmentNames", "hiddenBase", "decorNames"]}, ensure_ascii=False))
    for row in info or []:
        print(row["id"], row["names"], "visible" if row["visible"] else "HIDDEN", row["box"])
    shot = f"{OUT}/{outfit}-{gender}.png"
    page.locator(".taerin-studio-stage").screenshot(path=shot)
    print("shot:", shot)
    hide = sys.argv[2].split(",") if len(sys.argv) > 2 and sys.argv[2] else []
    if hide:
        page.evaluate("""(names) => {
          const host = (window.__taerinLookHosts || [])[0];
          host.root.traverse((node) => {
            if (!node.isMesh || !node.parent) return;
            const label = (node.parent.parent && node.parent.parent.userData && node.parent.parent.userData.taerinDecor) || '';
            if (names.some((n) => label.includes(n))) node.visible = false;
          });
        }""", hide)
        page.wait_for_timeout(400)
        page.locator(".taerin-studio-stage").screenshot(path=f"{OUT}/{outfit}-{gender}-hidden.png")
        print("shot:", f"{OUT}/{outfit}-{gender}-hidden.png")
    browser.close()
server.shutdown()
