"""🧹 v3.17.1 — 던전 정리 실기 확인 (390×844 · 실제 크롬 · 로컬 빌드).

    npm run build
    python3 scripts/check_v3171.py --dist dist --out /workspace/downloads/taerin-v3171/local

확인하는 것
  ① 던전 14번 방 — 보스 앞에서 방 팻말이 보스·캐릭터를 가리지 않는다 + HP 숫자가 상자 안에 있다
  ② 던전 통로 — 보스(나무처럼 보이던 반달 검기 보스 포함)가 통로 가운데로 나오지 않는다
  ③ 던전 장비창 — 탭 3장 · 부위 목록 · 그 자리 [⬆️ 강화] · 낮은 등급 접기 · 스크롤 잘림 0
  ④ 세트 효과 탭 · 유물 탭
  ⑤ 칼질 — 화면(DOM) 호가 없고, 3D 반달 검기만 뜬다
  ⑥ 콘솔 오류 0
"""
from __future__ import annotations

import argparse
import functools
import json
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
VIEW = {"width": 390, "height": 844}
WEB_PORT = 8397
BASE = f"http://127.0.0.1:{WEB_PORT}/"


def start_static(dist_dir: str, port: int):
    class Quiet(SimpleHTTPRequestHandler):
        def log_message(self, *args):  # noqa: ANN002
            pass

        def end_headers(self):
            self.send_header("Cache-Control", "no-store")
            super().end_headers()

    httpd = ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Quiet, directory=dist_dir))
    httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


SEED = """
(() => {
  const parts = { gender: "boy", outfit: "tee", hair: "dandy", hairColor: "brown" };
  localStorage.setItem("taerin:avatar:config", JSON.stringify({ version: 1, parts }));
  localStorage.setItem("taerin:avatar:name", "검사");
  localStorage.setItem("taerin:avatar:key", "123");
  localStorage.setItem("taerin:avatar:admin", "1");  // 검사 계정 — 파티 던전 1인 입장(관리자)
  localStorage.setItem("taerin:world:speed", "3");
  /* 🧪 검사용 — 칼질 검기를 6배 오래 남겨 방향을 확인합니다(3D 엔진이 켜질 때 읽습니다) */
  localStorage.setItem("taerin:debug:slash", "slow");
  const slotOf = { "dun-weapon": "weapon", "dun-top": "top", "dun-armor": "top", "dun-bottom": "bottom", "dun-gloves": "gloves",
                   "dun-shoes": "shoes", "dun-ring": "ring", "dun-bracelet": "bracelet", "dun-necklace": "necklace", "dun-earring": "earring" };
  const items = [];
  const push = (id, level) => items.push({ uid: "u" + items.length, kind: slotOf[id.replace(/-\\d+$/, "")] || "top", baseId: id, level, at: items.length });
  /* 착용 9부위 — 심연(11~13) 섞음 */
  push("dun-weapon-12", 10); push("dun-top-11", 0); push("dun-bottom-12", 0); push("dun-gloves-12", 0);
  push("dun-shoes-11", 0); push("dun-ring-11", 0); push("dun-bracelet-12", 0); push("dun-necklace-13", 0); push("dun-earring-11", 0);
  /* 무기 중복 3개 — 같은 등급 → 그 자리 [⬆️ 강화] */
  push("dun-weapon-12", 10); push("dun-weapon-12", 10);
  /* 위 등급 + 아래 등급 섞임 — 낮은 등급은 접힘 */
  push("dun-weapon-15", 0); push("dun-weapon-5", 0); push("dun-weapon-8", 2);
  push("dun-top-13", 0); push("dun-top-5", 0);
  push("dun-ring-14", 0); push("dun-ring-5", 0);
  const equipped = {};
  for (const item of items.slice(0, 9)) equipped[item.kind] = item.uid;
  localStorage.setItem("taerin:dungeon:v1", JSON.stringify({ items, equipped, kills: {}, cleared: {} }));
  const relics = [["relic-1", 2], ["relic-8", 1], ["relic-15", 1], ["relic-21", 3], ["relic-28", 1]];
  const owned = {};
  relics.forEach(([id, count], i) => { owned[id] = { count, firstAt: 1700000000000 + i }; });
  localStorage.setItem("taerin:relic:v1", JSON.stringify({ owned, dry: 2, total: relics.reduce((s, r) => s + r[1], 0) }));
})();
"""


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dist", default="dist")
    parser.add_argument("--out", default="/workspace/downloads/taerin-v3171/local")
    parser.add_argument("--base", default="", help="라이브 주소를 주면 로컬 서버 없이 그 주소로 확인합니다")
    args = parser.parse_args()
    base = args.base or BASE
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    report: dict = {"shots": [], "checks": {}}

    httpd = None if args.base else start_static(str(Path(args.dist).resolve()), WEB_PORT)
    with sync_playwright() as play:
        browser = play.chromium.launch(args=LAUNCH)
        page = browser.new_page(viewport=VIEW, device_scale_factor=2, is_mobile=True, has_touch=True)
        errors: list[str] = []
        page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.goto(base, wait_until="domcontentloaded")
        page.evaluate(SEED)
        page.goto(base + "#/taerin-dungeon", wait_until="domcontentloaded")
        page.wait_for_function("() => Boolean(window.__taerinField)", timeout=45000)
        page.wait_for_timeout(1600)

        def shot(name: str):
            path = out / f"{name}.png"
            page.screenshot(path=str(path))
            report["shots"].append(str(path))

        # ① 14번 방 — 보스 바로 앞 (팻말·HP 확인)
        page.evaluate("() => window.__taerinFieldTeleport(2.6, -127.5)")
        page.keyboard.down("w")
        page.wait_for_timeout(500)
        page.keyboard.up("w")
        page.wait_for_timeout(500)
        shot("01-dungeon-boss14-approach")

        # 보스를 정면으로 — 팻말이 보스를 가리면 안 된다
        page.evaluate("() => window.__taerinFieldTeleport(4.6, -130.5)")
        page.wait_for_timeout(500)
        shot("02-dungeon-boss14-front")

        # HP 숫자가 상자 안에 있는지 — DOM 좌표로 확인(4~5자리)
        page.wait_for_timeout(300)
        boxes = page.evaluate(
            """() => {
              const box = document.querySelector('.taerin-vitals.is-field');
              const num = box ? box.querySelector('b') : null;
              if (!box || !num) return null;
              const a = box.getBoundingClientRect();
              const b = num.getBoundingClientRect();
              return { boxRight: a.right, boxLeft: a.left, numRight: b.right, numLeft: b.left,
                       inside: b.right <= a.right + 0.5, text: num.textContent };
            }"""
        )
        report["checks"]["hpInside"] = boxes

        # ② 통로 — 보스가 길 가운데로 나오지 않는지(14·15·16번 x 위치)
        monsters = page.evaluate("() => window.__taerinField().monsters.filter(m => m.boss).map(m => ({ no: m.name, x: m.x }))")
        report["checks"]["bossX"] = monsters[:6]

        # 통로 한가운데 산책 화면 — 나무·바위 겹침 0
        page.evaluate("() => window.__taerinFieldTeleport(0, -110)")
        page.wait_for_timeout(500)
        shot("03-dungeon-path-clean")

        # ③ 던전 장비창 — 탭 3장 · 기본은 9부위 목록
        page.locator(".taerin-field-tool").first.click(timeout=8000)
        page.wait_for_timeout(700)
        tabs = page.locator(".taerin-dungeon-tabs button")
        report["checks"]["bagTabs"] = tabs.count()
        shot("04-bag-gear-tab")
        report["checks"]["bagGearVisible"] = page.locator(".taerin-slot-grid").is_visible()
        report["checks"]["bagFirstList"] = page.locator(".taerin-dungeon-items li").count()

        # 무기 칸 선택 → 보유 목록 + [⬆️ 강화] + 낮은 등급 접힘
        page.locator('.taerin-slot-chip[data-slot="weapon"]').click(timeout=8000)
        page.wait_for_timeout(400)
        report["checks"]["weaponRows"] = page.locator(".taerin-dungeon-items li").count()
        report["checks"]["mergeButtons"] = page.locator(".taerin-gear-merge").count()
        report["checks"]["lowFolded"] = page.locator(".taerin-gear-low").count()
        shot("05-bag-weapon-merge")

        # 스크롤 잘림 0 — 본문 스크롤 가능 + 닫기 버튼이 화면 안
        page.wait_for_timeout(200)
        body = page.evaluate(
            """() => {
              const body = document.querySelector('.taerin-dungeon-body');
              const close = document.querySelector('.taerin-dungeon-bag .taerin-sheet-close');
              return {
                scrollable: body ? body.scrollHeight >= body.clientHeight : null,
                closeVisible: close ? close.getBoundingClientRect().bottom <= window.innerHeight : null,
              };
            }"""
        )
        report["checks"]["bagScroll"] = body

        # 강화 버튼 눌러 보기 — 결과 줄이 뜨는지(재료 2개 → 합성 1회)
        if report["checks"]["mergeButtons"]:
            page.locator(".taerin-gear-merge").first.click(timeout=5000)
            page.wait_for_timeout(400)
            report["checks"]["mergeResultShown"] = page.locator(".taerin-merge-result").count() > 0
            shot("06-bag-after-merge")

        # ④ 세트 탭 · 유물 탭
        page.get_by_role("tab", name="세트 효과").click(timeout=8000)
        page.wait_for_timeout(400)
        shot("07-bag-sets-tab")
        page.locator(".taerin-set-book summary").click(timeout=8000)
        page.wait_for_timeout(400)
        shot("08-bag-sets-book")
        page.get_by_role("tab", name="유물").click(timeout=8000)
        page.wait_for_timeout(500)
        shot("09-bag-relic-tab")

        # ⑤ 칼질 — DOM 호 없음 · 3D 반달 검기만 (SEED 에서 slow 를 켜 검기를 6배 오래 남깁니다)
        page.locator(".taerin-sheet-close").last.click(timeout=5000)
        page.wait_for_timeout(400)
        page.evaluate("() => window.__taerinFieldTeleport(0, -128)")
        page.keyboard.down("w")
        page.wait_for_timeout(600)
        page.keyboard.up("w")
        page.wait_for_timeout(500)
        report["checks"]["domArcGone"] = page.locator(".taerin-field-slash").count() == 0
        before = page.evaluate("() => window.__taerinSlash3d && window.__taerinSlash3d()")
        page.locator(".taerin-field-action").click(timeout=8000, force=True)
        page.wait_for_timeout(330)
        shot("10-slash-arc")
        page.wait_for_timeout(250)
        shot("10b-slash-arc-late")
        slash_after = page.evaluate("() => window.__taerinSlash3d && window.__taerinSlash3d()")
        report["checks"]["slash3dBefore"] = before
        report["checks"]["slash3dAfter"] = slash_after
        # 측면에서 — 검기가 칼 방향과 일치하는지 확인용 2컷
        page.evaluate("() => window.__taerinFieldOrbit(70, 0)")
        page.wait_for_timeout(500)
        page.locator(".taerin-field-action").click(timeout=8000, force=True)
        page.wait_for_timeout(120)
        shot("11-slash-arc-side")
        page.evaluate("() => localStorage.removeItem('taerin:debug:slash')")

        report["checks"]["consoleErrors"] = errors[:8]
        report["checks"]["errorCount"] = len(errors)
        browser.close()
    if httpd:
        httpd.shutdown()
    (out / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2))
    print(json.dumps(report["checks"], ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
