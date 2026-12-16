"""🔧 v3.14.1 — 아바타 생성 일원화 · 공용 채널 동기화 · 습격 HUD 실기 확인 (390×844, 두 폰).

    # 로컬: 이 화면은 로컬 사무실 서버를 직접 띄우므로 빌드의 API 주소도 그 포트로 맞춥니다.
    #   VITE_TAERIN_API=http://127.0.0.1:8399 npx vite build --outDir /tmp/v3141-dist
    python3 scripts/check_v3141.py --battle --dist /tmp/v3141-dist --out /workspace/downloads/taerin-v3141/local-battle
    python3 scripts/check_v3141.py          --dist /tmp/v3141-dist --out /workspace/downloads/taerin-v3141/local-peace

  `--battle` 은 임시 서버의 시계를 습격 직후로 옮기고(TAERIN_CLOCK_OFFSET · TAERIN_WAVE_DURATION=600)
  `습격 중!` 상태를 실제로 만든 뒤 HUD 겹침·손님 HUD 차단·간판 겹침을 확인합니다.
  확인하는 것
    ① 손님: 배너+1채널 배지, HP·휴두르기·조이스틱 없음, 배너가 HUD와 겹치지 않음
    ② 신규 유저: 생성 카드·스튜디오의 [✨ 아바타 생성하기] → 서버 등록 → 마을 스폰(배너 사라짐) → 새로고침 유지
    ③ 두 폰이 같은 1채널(2/10명)에서 서로의 3D 아바타를 보고 이동이 동기화
    ④ 다른 폰에서 [📥 불러오기] 로 방금 만든 아바타(새 머리·옷)가 바로 스폰
    ⑤ 실패(409) 시 이유 안내 + 기기에 유령 아바타 없음
    ⑥ 콘솔 오류 0 · 네트워크 오류 0(의도한 409 하나만)
"""
from __future__ import annotations

import argparse
import json
import math
import os
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright  # noqa: E402

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
ROOT = Path(__file__).resolve().parents[1]
OFFICE_DIR = str(ROOT.parent / "office-server-v2")
API_PORT = 8399
WEB_PORT = 8398
BASE = f"http://127.0.0.1:{WEB_PORT}/"

def _office_imports(office_dir: str):
    if office_dir not in sys.path:
        sys.path.insert(0, office_dir)


def start_static(dist_dir: str, port: int):
    import functools as _functools
    import threading as _threading
    from http.server import SimpleHTTPRequestHandler as _Handler, ThreadingHTTPServer as _Server

    class Quiet(_Handler):
        def log_message(self, *args):  # noqa: D401, ANN002
            pass

        def end_headers(self):
            self.send_header("Cache-Control", "no-store")
            super().end_headers()

    httpd = _Server(("127.0.0.1", port), _functools.partial(Quiet, directory=dist_dir))
    httpd.daemon_threads = True
    _threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def start_office(port: int, tmp_dir: str, office_dir: str, env: dict | None = None):
    import threading as _threading
    import time as _time
    import urllib.request as _url

    for key, value in (env or {}).items():
        os.environ[key] = value
    _office_imports(office_dir)
    cwd = os.getcwd()
    os.chdir(office_dir)
    try:
        import uvicorn
        from office_config import Config
        from runtime_state import StateStore
        import server as server_module

        cfg = Config.load(Path(tmp_dir) / "office_config.json")
        cfg.set("insight.enabled", False)
        cfg.set("insight.autostart", False)
        cfg.set("heartbeat.url", "")
        cfg.set("update.enabled", False)
        cfg.set("rate_limit.enabled", True)
        cfg.set("rate_limit.allow_local", False)
        cfg.set("server.port", port)
        store = StateStore(path=Path(tmp_dir) / "runtime" / "office_state.json")
        app = server_module.create_app(cfg, store)
        uv = uvicorn.Config(app, host="127.0.0.1", port=port, log_level="warning", access_log=False)
        srv = uvicorn.Server(uv)
        srv.install_signal_handlers = lambda: None  # type: ignore[method-assign]
        _threading.Thread(target=srv.run, daemon=True).start()
        deadline = _time.time() + 30
        while _time.time() < deadline:
            try:
                with _url.urlopen(f"http://127.0.0.1:{port}/ping", timeout=2) as resp:
                    if resp.status == 200:
                        return srv, app
            except Exception:
                _time.sleep(0.25)
        raise RuntimeError("office server did not start")
    finally:
        os.chdir(cwd)


report: dict = {}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:400]}"), flush=True)
    if not ok:
        problems.append(name)
    return ok


def rect(page, selector: str):
    return page.evaluate(
        """(sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) return null;
          const cs = getComputedStyle(el);
          if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) return null;
          return {x: r.x, y: r.y, w: r.width, h: r.height};
        }""",
        selector,
    )


def overlap_area(a, b) -> float:
    if not a or not b:
        return 0.0
    x = max(0.0, min(a["x"] + a["w"], b["x"] + b["w"]) - max(a["x"], b["x"]))
    y = max(0.0, min(a["y"] + a["h"], b["y"] + b["h"]) - max(a["y"], b["y"]))
    return x * y


def label_overlaps(page):
    """보이는 3D 간판·이름표들의 실제 사각형이 서로 겹치는지."""
    return page.evaluate(
        """() => {
          const els = Array.from(document.querySelectorAll('.taerin-world-label'))
            .filter((el) => {
              const cs = getComputedStyle(el);
              return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05;
            });
          const rects = els.map((el) => {
            const r = el.getBoundingClientRect();
            return { text: (el.textContent || '').trim().slice(0, 20), x: r.x, y: r.y, w: r.width, h: r.height };
          }).filter((r) => r.w > 0 && r.h > 0);
          const hits = [];
          for (let i = 0; i < rects.length; i += 1) {
            for (let j = i + 1; j < rects.length; j += 1) {
              const a = rects[i], b = rects[j];
              const ix = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
              const iy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
              if (ix > 2 && iy > 2) hits.push([a.text, b.text, Math.round(ix * iy)]);
            }
          }
          return { count: rects.length, hits };
        }"""
    )


def api_get(path: str):
    with urllib.request.urlopen(f"http://127.0.0.1:{API_PORT}{path}", timeout=8) as resp:
        return json.loads(resp.read().decode("utf-8"))


def api_post(path: str, body: dict):
    req = urllib.request.Request(
        f"http://127.0.0.1:{API_PORT}{path}",
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=8) as resp:
        return json.loads(resp.read().decode("utf-8"))


def new_page(browser, tag: str):
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
    page = ctx.new_page()
    errors: list[str] = []
    bad: list[str] = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append("console:" + m.text) if m.type == "error" else None)
    page.on("response", lambda r: bad.append(f"{r.status} {r.url}") if r.status >= 400 else None)
    page._tag = tag  # type: ignore[attr-defined]
    page._errors = errors  # type: ignore[attr-defined]
    page._bad = bad  # type: ignore[attr-defined]
    return ctx, page


def wait_world(page):
    page.wait_for_function("() => Boolean(window.__taerinVrm)", timeout=120000)
    page.wait_for_timeout(1800)


def pill(page):
    if not page.locator(".taerin-channel-pill").count():
        return "NONE"
    return " ".join(page.locator(".taerin-channel-pill").first.inner_text().split())


def friend_names(page):
    return page.evaluate("() => Array.from(document.querySelectorAll('.taerin-world-friend-tag b')).map((e) => e.textContent.trim())")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dist", default=str(ROOT / "dist"))
    parser.add_argument("--battle", action="store_true")
    parser.add_argument("--out", default="/workspace/downloads/taerin-v3141/local")
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)

    env = {}
    if args.battle:
        _office_imports(OFFICE_DIR)
        from taerin_defense import WAVE_ANCHOR_TS, WAVE_PERIOD

        now = time.time()
        idx = int((now - WAVE_ANCHOR_TS) // WAVE_PERIOD)
        start = WAVE_ANCHOR_TS + idx * WAVE_PERIOD
        env = {"TAERIN_CLOCK_OFFSET": str(start + 5 - now), "TAERIN_WAVE_DURATION": "600"}

    tmp = tempfile.mkdtemp(prefix="v3141-e2e-")
    srv, app = start_office(API_PORT, tmp, OFFICE_DIR, env)
    httpd = start_static(args.dist, WEB_PORT)
    print("servers up", "(battle)" if args.battle else "(peace)", flush=True)

    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=LAUNCH)
        try:
            # ---------- 폰 A: 신규 손님 → 스튜디오에서 꾸미고 ✨ 아바타 생성하기 ----------
            print("\n[A] 신규 손님으로 마을 입장", flush=True)
            actx, a = new_page(browser, "A")
            a.goto(f"{BASE}#/taerin", wait_until="domcontentloaded")
            wait_world(a)
            check("A-손님 배너 보임", a.locator(".taerin-world-guest").count() == 1, a.locator(".taerin-world-guest").count())
            banner_btn = a.locator(".taerin-world-guest button").first.inner_text() if a.locator(".taerin-world-guest button").count() else ""
            check("A-배너 버튼 글자", "내 아바타 만들기" in banner_btn, banner_btn)
            a.wait_for_timeout(1200)
            check("A-손님도 1채널 배지", "1채널" in pill(a), pill(a))
            check("A-손님은 HP·휘두르기·조이스틱 없음",
                  a.locator(".taerin-vitals").count() == 0 and a.locator(".taerin-world-attack").count() == 0 and a.locator(".taerin-world-stick").count() == 0,
                  {"vitals": a.locator(".taerin-vitals").count(), "attack": a.locator(".taerin-world-attack").count(), "stick": a.locator(".taerin-world-stick").count()})
            check("A-손님 배너에 엉뚱한 방 초대 문구 없음", a.locator(".taerin-world-guest-invite").count() == 0, a.locator(".taerin-world-guest-invite").count())
            # 겹침 검사: 배너 vs 휘두르기/HP/조이스틱/채팅/함께사냥/방어배지
            banner = rect(a, ".taerin-world-guest")
            overlap_hits = []
            for sel in [".taerin-world-attack", ".taerin-vitals", ".taerin-world-stick", ".taerin-world-chatbar", ".taerin-world-dock-toggle", ".taerin-world-hunt", ".taerin-world-defense", ".taerin-world-top", ".taerin-world-friends-btn"]:
                el = rect(a, sel)
                if el and overlap_area(banner, el) > 1:
                    overlap_hits.append((sel, round(overlap_area(banner, el))))
            check("A-손님 배너가 HUD와 겹치지 않음", not overlap_hits, overlap_hits)
            a.screenshot(path=os.path.join(args.out, f"{'battle' if args.battle else 'peace'}-01-guest.png"))

            print("\n[A] 아바타 꾸미기 화면(생성 카드) → 스튜디오에서 꾸미고 생성", flush=True)
            a.locator(".taerin-world-guest button").first.click()
            a.wait_for_timeout(700)
            check("A-아바타 화면 이동", "#/taerin-avatar" in a.url, a.url)
            check("A-생성 카드 보임", a.locator('[data-edit-id="av-create"]').count() == 1)
            go = a.locator('[data-edit-id="av-create-go"]')
            check("A-생성 버튼 글자", go.count() == 1 and "아바타 생성하기" in go.inner_text(), go.inner_text() if go.count() else "")
            a.screenshot(path=os.path.join(args.out, "02-create-panel.png"))
            # 스튜디오 열기 → 머리·옷 고르기
            a.locator(".taerin-av-studio-card").click()
            a.wait_for_timeout(600)
            studio_btn = a.locator('[data-edit-id="av-studio-apply-btn"]')
            check("A-스튜디오 버튼이 ✨ 아바타 생성하기", studio_btn.count() == 1 and "아바타 생성하기" in studio_btn.inner_text(), studio_btn.inner_text() if studio_btn.count() else "")
            check("A-스튜디오 안 닉네임·키 입력칸", a.locator('[data-edit-id="av-studio-create"] input').count() == 2, a.locator('[data-edit-id="av-studio-create"] input').count())
            # 닉네임·키
            inputs = a.locator('[data-edit-id="av-studio-create"] input')
            inputs.nth(0).fill("검사가")
            inputs.nth(1).fill("1111a")
            # 머리: 양갈래 트윈테일
            a.locator(".taerin-studio-tab", has_text="머리").first.click()
            a.wait_for_timeout(200)
            a.locator('.taerin-studio-card[title="양갈래 트윈테일"]').first.click()
            a.wait_for_timeout(200)
            # 옷: 교복 블레이저
            a.locator(".taerin-studio-tab", has_text="옷").first.click()
            a.wait_for_timeout(200)
            a.locator('.taerin-studio-card[title="교복 블레이저"]').first.click()
            a.wait_for_timeout(300)
            a.screenshot(path=os.path.join(args.out, "03-studio-create.png"))
            studio_btn.click()
            a.wait_for_function("() => location.hash === '#/taerin'", timeout=15000)
            wait_world(a)
            ls = a.evaluate("() => ({name: localStorage.getItem('taerin:avatar:name'), key: localStorage.getItem('taerin:avatar:key'), config: localStorage.getItem('taerin:avatar:config')})")
            check("A-로컬 저장 닉네임", ls["name"] == "검사가", ls["name"])
            parts = json.loads(ls["config"])["parts"] if ls["config"] else {}
            check("A-로컬 외형 저장(머리·옷)", parts.get("hair") == "twin" and parts.get("outfit") == "uniform", (parts.get("hair"), parts.get("outfit")))
            loaded = api_post("/api/taerin/avatar/load", {"nickname": "검사가", "key": "1111a"})
            check("A-서버에 아바타 등록됨", loaded.get("ok") and loaded["avatar"]["parts"].get("hair") == "twin", loaded.get("nickname"))
            a.wait_for_timeout(1800)
            check("A-배너 사라짐", a.locator(".taerin-world-guest").count() == 0, a.locator(".taerin-world-guest").count())
            check("A-상단 채널 배지", "1채널" in pill(a), pill(a))
            tag = a.locator(".taerin-world-tag").inner_text() if a.locator(".taerin-world-tag").count() else ""
            check("A-내 이름표 '검사가'", "검사가" in tag, tag)
            a.screenshot(path=os.path.join(args.out, f"{'battle' if args.battle else 'peace'}-04-a-world.png"))

            # 새로고침 후 유지
            a.reload(wait_until="domcontentloaded")
            wait_world(a)
            check("A-새로고침 후 배너 없음", a.locator(".taerin-world-guest").count() == 0)
            check("A-새로고침 후 이름표 유지", "검사가" in (a.locator(".taerin-world-tag").inner_text() if a.locator(".taerin-world-tag").count() else ""))

            # ---------- 폰 B: 손님 → 생성 카드에서 기본 외형으로 ✨ 아바타 생성하기 ----------
            print("\n[B] 두 번째 폰: 손님 → 생성 카드에서 아바타 생성", flush=True)
            bctx, b = new_page(browser, "B")
            b.goto(f"{BASE}#/taerin", wait_until="domcontentloaded")
            wait_world(b)
            b.wait_for_timeout(1200)
            check("B-손님으로 1채널에 들어감", "1채널" in pill(b), pill(b))
            b.locator(".taerin-world-guest button").first.click()
            b.wait_for_timeout(700)
            b.locator('[data-edit-id="av-create-name"]').fill("검사나")
            b.locator('[data-edit-id="av-create-key"]').fill("2222b")
            b.locator('[data-edit-id="av-create-go"]').click()
            b.wait_for_function("() => location.hash === '#/taerin'", timeout=15000)
            wait_world(b)
            b.wait_for_timeout(2200)
            check("B-배너 사라짐", b.locator(".taerin-world-guest").count() == 0, b.locator(".taerin-world-guest").count())
            check("B-채널 배지 2/10명", "1채널" in pill(b) and "(2/10명)" in pill(b), pill(b))
            check("B-내 이름표 '검사나'", "검사나" in (b.locator(".taerin-world-tag").inner_text() if b.locator(".taerin-world-tag").count() else ""), b.locator(".taerin-world-tag").inner_text() if b.locator(".taerin-world-tag").count() else "")
            a.wait_for_timeout(2500)
            check("A-채널 배지 2/10명", "(2/10명)" in pill(a), pill(a))
            a_names = friend_names(a)
            b_names = friend_names(b)
            check("A-화면에 검사나 아바타 보임", any("검사나" in n for n in a_names), a_names)
            check("B-화면에 검사가 아바타 보임", any("검사가" in n for n in b_names), b_names)
            # 서버 공용 채널 상태: 두 사람 모두, 외형 전송
            state = api_get("/api/taerin/world-rooms/CH1")
            members = state["state"]["members"]
            by_name = {m["nickname"]: m for m in members}
            check("서버 채널에 두 사람", "검사가" in by_name and "검사나" in by_name, list(by_name))
            if "검사가" in by_name:
                av = by_name["검사가"]["avatar"]
                check("서버가 검사가 외형을 그대로 보관(twin/uniform)", av.get("hair") == "twin" and av.get("outfit") == "uniform", av)
            a.screenshot(path=os.path.join(args.out, f"{'battle' if args.battle else 'peace'}-05-a-sees-b.png"))
            b.screenshot(path=os.path.join(args.out, f"{'battle' if args.battle else 'peace'}-05-b-sees-a.png"))

            # 이동 동기화
            print("\n[이동 동기화]", flush=True)
            before = rect(a, ".taerin-world-friend-tag")
            pose_a = a.evaluate("() => window.__taerinPose && window.__taerinPose()")
            h = pose_a["heading"] if pose_a else 3.14159
            tx = round(pose_a["x"] + math.sin(h) * 4.2 + math.cos(h) * 1.4, 2) if pose_a else 1.4
            tz = round(pose_a["z"] + math.cos(h) * 4.2 - math.sin(h) * 1.4, 2) if pose_a else 16.2
            b.evaluate("([x, z]) => window.__taerinTeleport && window.__taerinTeleport(x, z)", [tx, tz])
            b.wait_for_timeout(2600)
            after = rect(a, ".taerin-world-friend-tag")
            moved = before and after and (abs(before["x"] - after["x"]) > 4 or abs(before["y"] - after["y"]) > 4)
            check("A 화면에서 B 아바타가 이동함", bool(moved), {"before": before, "after": after, "target": [tx, tz]})
            b_pose = api_get("/api/taerin/world-rooms/CH1")["state"]["members"]
            nb = next((m for m in b_pose if m["nickname"] == "검사나"), None)
            check("서버에 B 새 위치 반영", nb is not None and abs(nb["x"] - tx) < 0.4 and abs(nb["z"] - tz) < 0.4, nb and (nb["x"], nb["z"]))
            a.screenshot(path=os.path.join(args.out, f"{'battle' if args.battle else 'peace'}-06-after-move-a.png"))

            # 겹침 검사 (아바타 있는 유저 · 습격 중/평화)
            hud_selectors = [".taerin-world-attack", ".taerin-vitals", ".taerin-world-stick", ".taerin-world-chatbar", ".taerin-world-dock-toggle", ".taerin-world-hunt", ".taerin-world-defense", ".taerin-world-friends-btn", ".taerin-exit", ".taerin-world-menu-toggle", ".taerin-world-speed", ".taerin-channel", ".taerin-world-mini-toggle", ".taerin-world-guest"]
            if args.battle:
                hrects = {sel: rect(a, sel) for sel in hud_selectors}
                names = [n for n in hrects if hrects[n]]
                hits = []
                for i in range(len(names)):
                    for j in range(i + 1, len(names)):
                        area = overlap_area(hrects[names[i]], hrects[names[j]])
                        if area > 1:
                            hits.append((names[i], names[j], round(area)))
                check("A 습격 HUD 서로 겹치지 않음", not hits, {"hits": hits, "seen": sorted(names)})
                la = label_overlaps(a)
                check("A 3D 간판 라벨 겹침 없음", not la["hits"], la)
                a.screenshot(path=os.path.join(args.out, "battle-07-a-hud.png"))

            # ---------- 손님 G: 아바타 없이도 다른 사람 아바타가 보이고 HUD 가 없다 ----------
            print("\n[G] 손님 — 다른 사람 아바타 보기", flush=True)
            gctx, g = new_page(browser, "G")
            g.goto(f"{BASE}#/taerin", wait_until="domcontentloaded")
            wait_world(g)
            g.wait_for_timeout(2200)
            check("G-손님 1채널 배지", "1채널" in pill(g), pill(g))
            check("G-손님도 다른 사람 3D 아바타가 보임", any("검사" in n for n in friend_names(g)), friend_names(g))
            check("G-손님은 HP·휘두르기·조이스틱 없음",
                  g.locator(".taerin-vitals").count() == 0 and g.locator(".taerin-world-attack").count() == 0 and g.locator(".taerin-world-stick").count() == 0,
                  {"vitals": g.locator(".taerin-vitals").count(), "attack": g.locator(".taerin-world-attack").count(), "stick": g.locator(".taerin-world-stick").count()})
            g.screenshot(path=os.path.join(args.out, f"{'battle' if args.battle else 'peace'}-08-guest-sees-others.png"))

            # ---------- 폰 C: 다른 폰에서 방금 만든 '검사가' 불러오기 ----------
            print("\n[C] 새 폰에서 [📥 불러오기] 로 검사가 불러오기", flush=True)
            cctx, c = new_page(browser, "C")
            c.goto(f"{BASE}#/taerin-avatar", wait_until="domcontentloaded")
            c.wait_for_timeout(600)
            c.locator('[data-edit-id="av-create-name"]').fill("검사가")
            c.locator('[data-edit-id="av-create-key"]').fill("1111a")
            c.locator('[data-edit-id="av-create-load"]').click()
            c.wait_for_function("() => location.hash === '#/taerin'", timeout=15000)
            wait_world(c)
            c.wait_for_timeout(2200)
            ls_c = c.evaluate("() => ({name: localStorage.getItem('taerin:avatar:name'), config: localStorage.getItem('taerin:avatar:config')})")
            parts_c = json.loads(ls_c["config"])["parts"] if ls_c["config"] else {}
            check("C-불러온 이름", ls_c["name"] == "검사가", ls_c["name"])
            check("C-불러온 외형(twin/uniform)", parts_c.get("hair") == "twin" and parts_c.get("outfit") == "uniform", (parts_c.get("hair"), parts_c.get("outfit")))
            check("C-배너 없음·내 이름표", c.locator(".taerin-world-guest").count() == 0 and "검사가" in (c.locator(".taerin-world-tag").inner_text() if c.locator(".taerin-world-tag").count() else ""))
            check("C-채널 1채널", "1채널" in pill(c), pill(c))
            c.screenshot(path=os.path.join(args.out, "06-c-loaded-world.png"))

            # 실패 안내: 이미 있는 닉네임을 다른 키로 만들면 명확한 오류 + 재시도
            print("\n[실패 안내] 이미 있는 닉네임을 다른 키로 생성 시도", flush=True)
            dctx, d = new_page(browser, "D")
            d.goto(f"{BASE}#/taerin-avatar", wait_until="domcontentloaded")
            d.wait_for_timeout(500)
            d.locator('[data-edit-id="av-create-name"]').fill("검사가")
            d.locator('[data-edit-id="av-create-key"]').fill("9999z")
            d.locator('[data-edit-id="av-create-go"]').click()
            d.wait_for_timeout(1800)
            st = d.locator(".taerin-av-status").inner_text() if d.locator(".taerin-av-status").count() else ""
            check("D-실패하면 화면에 이유 표시 + 페이지 유지", "만들지 못했어요" in st and "#/taerin-avatar" in d.url, {"status": st, "url": d.url})
            check("D-실패 시 로컬에 유령 아바타 없음", d.evaluate("() => localStorage.getItem('taerin:avatar:name')") is None)
            d.screenshot(path=os.path.join(args.out, "07-create-error.png"))

            # 콘솔/네트워크 오류 0 (모든 페이지 — D 는 일부러 낸 409 하나만 기대)
            for p in (a, b, c, g):
                errs = [e for e in p._errors if "404" not in e]  # 404 는 응답 목록(bad)에서 따로 판정
                check(f"콘솔 오류 없음 ({p._tag})", not errs, errs[:4])
                check(f"네트워크 4xx/5xx 없음 ({p._tag})", not p._bad, p._bad[:4])
            allowed_errors = [e for e in d._errors if "409" not in e]
            check("콘솔 오류 없음 (D, 예상 409 제외)", not allowed_errors, allowed_errors[:4])
            check("네트워크 오류 D 는 예상한 409 하나뿐", len(d._bad) == 1 and "/api/taerin/avatar/save" in d._bad[0] and d._bad[0].startswith("409"), d._bad[:4])
        finally:
            browser.close()

    httpd.shutdown()
    report["problems"] = problems
    with open(os.path.join(args.out, f"report-local-{'battle' if args.battle else 'peace'}.json"), "w", encoding="utf-8") as fh:
        json.dump(report, fh, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 로컬 통과' if not problems else '❌ 실패: ' + ', '.join(problems)}")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
