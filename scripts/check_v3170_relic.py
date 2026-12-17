"""🪬 v3.17.0 — **유물 드롭을 진짜로** 확인 (로컬 office-server-v2 + 로컬 빌드).

유물은 몬스터 처치 응답(`/api/taerin/craft/hunt`) **뒤에** 굴리므로, 서버가 없으면(404)
드롭이 아예 일어나지 않습니다. 그래서 임시 사무실 서버를 띄우고 **임시 아바타를 등록**한 뒤
존 1 몹을 실제로 잡아 유물이 쌓이는지 봅니다(운영 데이터는 건드리지 않습니다 — 임시 폴더).

    VITE_TAERIN_API=http://127.0.0.1:8399 npx vite build --outDir /workspace/.tmp/v3170-api-dist --emptyOutDir
    python3 scripts/check_v3170_relic.py --dist /workspace/.tmp/v3170-api-dist
"""
from __future__ import annotations

import functools
import json
import os
import sys
import tempfile
import threading
import time
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OFFICE_DIR = str(ROOT.parent / "office-server-v2")
API_PORT = 8399
WEB_PORT = 8397
NICK, KEY = "검사", "123"


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):  # noqa: ANN002
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def start_static(dist_dir: str, port: int):
    httpd = ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Quiet, directory=dist_dir))
    httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def start_office(tmp_dir: str):
    if OFFICE_DIR not in sys.path:
        sys.path.insert(0, OFFICE_DIR)
    cwd = os.getcwd()
    os.chdir(OFFICE_DIR)
    try:
        import uvicorn
        from office_config import Config
        from runtime_state import StateStore
        import server as server_module

        cfg = Config.load(Path(tmp_dir) / "office_config.json")
        for key, value in {
            "insight.enabled": False,
            "insight.autostart": False,
            "heartbeat.url": "",
            "update.enabled": False,
            "rate_limit.enabled": True,
            "rate_limit.allow_local": False,
            "server.port": API_PORT,
        }.items():
            cfg.set(key, value)
        store = StateStore(path=Path(tmp_dir) / "runtime" / "office_state.json")
        app = server_module.create_app(cfg, store)
        uv = uvicorn.Config(app, host="127.0.0.1", port=API_PORT, log_level="warning", access_log=False)
        srv = uvicorn.Server(uv)
        srv.install_signal_handlers = lambda: None  # type: ignore[method-assign]
        threading.Thread(target=srv.run, daemon=True).start()
        deadline = time.time() + 30
        while time.time() < deadline:
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{API_PORT}/ping", timeout=2) as resp:
                    if resp.status == 200:
                        return srv
            except Exception:  # noqa: BLE001
                time.sleep(0.25)
        raise RuntimeError("office server did not start")
    finally:
        os.chdir(cwd)


def post(path: str, body: dict) -> dict:
    data = json.dumps(body).encode()
    req = urllib.request.Request(f"http://127.0.0.1:{API_PORT}{path}", data=data, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=10) as resp:
        return json.loads(resp.read().decode())


SEED_TEMPLATE = """
(() => {
  const parts = { gender: "boy", outfit: "tee", hair: "dandy", hairColor: "brown" };
  localStorage.setItem("taerin:avatar:config", JSON.stringify({ version: 1, parts }));
  localStorage.setItem("taerin:avatar:name", "%NAME%");
  localStorage.setItem("taerin:avatar:key", "%KEY%");
  localStorage.setItem("taerin:relic:v1", JSON.stringify({ owned: {}, dry: 0, total: 0 }));
  const ids = ["dun-weapon-15","dun-top-14","dun-bottom-14","dun-gloves-14","dun-shoes-14","dun-ring-14","dun-bracelet-14","dun-necklace-14","dun-earring-14"];
  const slotOf = { "dun-weapon": "weapon", "dun-top": "top", "dun-bottom": "bottom", "dun-gloves": "gloves",
                   "dun-shoes": "shoes", "dun-ring": "ring", "dun-bracelet": "bracelet", "dun-necklace": "necklace", "dun-earring": "earring" };
  const items = ids.map((id, i) => ({ uid: "u" + i, kind: slotOf[id.replace(/-\\d+$/, "")], baseId: id, level: 0, at: i }));
  const equipped = {};
  for (const item of items) equipped[item.kind] = item.uid;
  localStorage.setItem("taerin:dungeon:v1", JSON.stringify({ items, equipped, kills: {}, cleared: {} }));
})();
"""


def main() -> int:
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--dist", default="/workspace/.tmp/v3170-api-dist")
    parser.add_argument("--out", default="/workspace/downloads/taerin-v3170/relic-drop")
    args = parser.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    tmp = tempfile.mkdtemp(prefix="v3170-office-")
    httpd = start_static(str(Path(args.dist).resolve()), WEB_PORT)
    srv = start_office(tmp)
    try:
        created = post("/api/taerin/avatar/save", {"nickname": NICK, "key": KEY, "avatar": {"version": 1, "parts": {"gender": "boy"}}})
        print("avatar saved:", created.get("created"), created.get("nickname"))
        seed = SEED_TEMPLATE.replace("%NAME%", NICK).replace("%KEY%", KEY)
        base = f"http://127.0.0.1:{WEB_PORT}/"

        with sync_playwright() as play:
            browser = play.chromium.launch(
                args=["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
            )
            page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
            errors: list[str] = []
            page.on("pageerror", lambda err: errors.append(str(err)))
            page.goto(base, wait_until="domcontentloaded")
            page.evaluate(seed)
            page.goto(base + "#/taerin-hunt", wait_until="domcontentloaded")
            page.wait_for_function("() => Boolean(window.__taerinField)", timeout=45000)
            page.wait_for_timeout(1800)

            kills = 0
            attempts = 0
            trace = []
            while attempts < 40 and kills < 16:
                attempts += 1
                info = page.evaluate("() => window.__taerinField()")
                target = next((m for m in info["monsters"] if not m["boss"] and m["hp"] > 0), None)
                if not target:
                    page.wait_for_timeout(1000)
                    continue
                page.evaluate(f"() => window.__taerinFieldTeleport({target['x']}, {target['z'] + 1.15})")
                page.keyboard.down("w")
                page.wait_for_timeout(70)
                page.keyboard.up("w")
                page.wait_for_timeout(140)
                page.evaluate("() => document.querySelector('.taerin-field-action').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, isPrimary: true }))")
                page.wait_for_timeout(450)
                page.evaluate("() => document.querySelector('.taerin-field-action').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, isPrimary: true }))")
                page.wait_for_timeout(700)
                box = page.evaluate("() => JSON.parse(localStorage.getItem('taerin:relic:v1') || '{}')")
                trace.append({"hp": page.evaluate(
                    f"() => (window.__taerinField().monsters.find(m => m.id === {json.dumps(target['id'])}) || {{}}).hp"), "relicTotal": box.get("total"), "dry": box.get("dry")})
                if box.get("dry") == 0 and (box.get("total") or 0) > 0:
                    kills += 1
                elif (box.get("total") or 0) > 0:
                    kills += 1
                page.wait_for_timeout(200)

            final = page.evaluate("() => JSON.parse(localStorage.getItem('taerin:relic:v1') || '{}')")
            page.screenshot(path=str(out / "hunt-relic.png"))
            report = {
                "attempts": attempts,
                "kills": kills,
                "relicTotal": final.get("total"),
                "kinds": len(final.get("owned") or {}),
                "dry": final.get("dry"),
                "owned": final.get("owned"),
                "trace": trace[-8:],
                "errors": errors[:4],
            }
            (out / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2))
            print(json.dumps(report, ensure_ascii=False, indent=2))
            browser.close()
    finally:
        httpd.shutdown()
        srv.should_exit = True
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
