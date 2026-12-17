"""⚔️ v3.17.0 — 실기 확인 (390×844 · 실제 크롬 · 로컬 빌드).

    npm run build
    python3 scripts/check_v3170.py --dist dist --out /workspace/downloads/taerin-v3170/local

확인하는 것
  ① 마을(평화) — 소굴 토벌 HUD 가 **없다**(v3.15.0 원칙), 자동 달리기 → `🏃 달리기` 표시 + run ≥ 0.9
  ② 측면 달리기 **연속 6컷**(상체 숙임·팔꿈치 굽힘·앞무릎/뒤꿈치) + `__taerinVrm.gait` 숫자
  ③ 소굴 토벌 시작 — 우두머리 HP 바·[내려베기]·[총공격] 이 조이스틱과 **겹치지 않음**(교차 면적 0)
  ④ [내려베기] — 전신 칼질 + 3D 검기(count 증가) · HP 가 실제로 줄어든다
  ⑤ 사냥터 칼질 — 준비 / 스냅(검기) / 팔로스루 3컷(`__taerinFieldFreezeSwing`)
  ⑥ 가방 `🪬 유물` 탭 — 네 출처 합계·치명타·회복 문구, 던전 장비창 `📚 전체 세트 보기` 7세트
  ⑦ 콘솔 오류 0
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
WEB_PORT = 8396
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
  const gear = (id, i, lv) => ({ uid: "u" + i, kind: id.split("-")[1] === "weapon" ? "weapon" : "top", baseId: id, level: lv, at: i });
  const items = [];
  const ids = ["dun-weapon-15","dun-top-14","dun-bottom-14","dun-gloves-14","dun-shoes-14","dun-ring-14","dun-bracelet-14","dun-necklace-14","dun-earring-14",
               "dun-weapon-5","dun-armor-5","dun-bottom-5","dun-gloves-5","dun-shoes-5","dun-ring-5","dun-bracelet-5","dun-necklace-5","dun-earring-5",
               "dun-weapon-10","dun-armor-10","dun-bottom-10","dun-gloves-10","dun-shoes-10","dun-ring-10","dun-bracelet-10","dun-necklace-10","dun-earring-10"];
  const slotOf = { "dun-weapon": "weapon", "dun-top": "top", "dun-armor": "top", "dun-bottom": "bottom", "dun-gloves": "gloves",
                   "dun-shoes": "shoes", "dun-ring": "ring", "dun-bracelet": "bracelet", "dun-necklace": "necklace", "dun-earring": "earring" };
  ids.forEach((id, i) => {
    const base = id.replace(/-\\d+$/, "");
    items.push({ uid: "u" + i, kind: slotOf[base] || "top", baseId: id, level: i < 9 ? 10 : 0, at: i });
  });
  const equipped = {};
  for (const item of items.slice(0, 9)) equipped[item.kind] = item.uid;
  localStorage.setItem("taerin:dungeon:v1", JSON.stringify({ items, equipped, kills: {}, cleared: {} }));
  const relics = [
    ["relic-1", 2], ["relic-8", 1], ["relic-15", 1], ["relic-21", 3], ["relic-28", 1],
    ["relic-34", 1], ["relic-36", 1], ["relic-13", 1], ["relic-30", 2]
  ];
  const owned = {};
  relics.forEach(([id, count], i) => { owned[id] = { count, firstAt: 1700000000000 + i }; });
  localStorage.setItem("taerin:relic:v1", JSON.stringify({ owned, dry: 2, total: relics.reduce((s, r) => s + r[1], 0) }));
})();
"""


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dist", default="dist")
    parser.add_argument("--out", default="/workspace/downloads/taerin-v3170/local")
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
        page.goto(base + "#/", wait_until="domcontentloaded")
        page.wait_for_function("() => Boolean(window.__taerinPose)", timeout=45000)
        page.wait_for_timeout(1600)

        def shot(name: str):
            path = out / f"{name}.png"
            page.screenshot(path=str(path))
            report["shots"].append(str(path))

        # ① 평화로운 마을
        page.wait_for_timeout(1200)
        report["checks"]["peaceLairHidden"] = page.locator(".taerin-world-lair").count() == 0
        shot("01-town-peace")

        # ② 자동 달리기 — W 를 계속 눌러 1.1초 뒤 달리기 → 측면 6컷
        # 달리기는 **카메라 기준 앞**으로 가므로 W 로 가면 늘 등 뒤가 찍힙니다.
        # 측면 연속 컷: 문 밖 **넓은 잔디**로 옮긴 뒤 오른쪽(D)으로 달립니다 — 카메라가 옆에서 봅니다.
        page.evaluate("() => window.__taerinTeleport && window.__taerinTeleport(13, 24.2)")
        page.evaluate("() => window.__taerinOrbit && window.__taerinOrbit(0, -210)")
        page.evaluate("() => window.__taerinZoom && window.__taerinZoom(0.5)")
        page.wait_for_timeout(500)
        page.keyboard.down("a")
        page.wait_for_timeout(1250)
        report["checks"]["runFramesState"] = []
        run_state = page.evaluate("() => window.__taerinRun && window.__taerinRun()")
        report["checks"]["runState"] = run_state
        run_frames = []
        for index in range(6):
            # 검사 중 키가 풀리는 경우가 있어 매 프레임 다시 누릅니다(실제 조이스틱을 계속 미는 것과 같음).
            page.keyboard.down("a")
            report["checks"]["runFramesState"].append(page.evaluate("() => window.__taerinRun && window.__taerinRun().run"))
            if index == 2:
                report["checks"]["runGait"] = page.evaluate("() => window.__taerinVrm && window.__taerinVrm().gait")
            path = out / f"02-run-side-{index + 1}.png"
            page.screenshot(path=str(path))
            report["shots"].append(str(path))
            run_frames.append(str(path))
            page.wait_for_timeout(70)
        report["checks"]["runCamera"] = page.evaluate("() => window.__taerinCam && window.__taerinCam()")
        page.keyboard.up("a")
        page.wait_for_timeout(700)
        report["checks"]["runStopped"] = page.evaluate("() => window.__taerinRun && window.__taerinRun().run")

        # ③ 소굴 토벌 — 방어 창 → 소굴 토벌 → 혼자 가기
        page.click(".taerin-world-defense", timeout=8000)
        page.wait_for_timeout(400)
        page.get_by_role("tab", name="소굴 토벌").click(timeout=8000)
        page.wait_for_timeout(300)
        shot("03-lair-sheet")
        report["checks"]["poseBeforeLair"] = page.evaluate("() => window.__taerinPose && window.__taerinPose()")
        page.get_by_role("button", name="혼자 가기").first.click(timeout=8000)
        page.wait_for_timeout(500)
        report["checks"]["poseAfterStart"] = page.evaluate("() => window.__taerinPose && window.__taerinPose()")
        # 우두머리가 앞 9m 에 나타나 2.6 m/s 로 다가옵니다. 사거리(7m) 밖이면 앞으로 걸어가
        #   실제 유저처럼 **칼이 닿는 자리**까지 갑니다.
        page.keyboard.down("w")
        page.wait_for_timeout(700)
        page.keyboard.up("w")
        page.wait_for_timeout(600)
        lair = page.evaluate("() => window.__taerinLair && window.__taerinLair()")
        report["checks"]["lairHud"] = lair
        shot("04-lair-hud")

        # 겹침 — 조이스틱 / 내려베기 버튼 교차 면적 0
        boxes = page.evaluate(
            """() => {
              const rect = (sel) => { const el = document.querySelector(sel); if (!el) return null;
                const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
              return { stick: rect(".taerin-world-stick-base"), hit: rect(".taerin-world-lair-hit"),
                       blast: rect(".taerin-world-lair-blast"), card: rect(".taerin-world-lair-card") };
            }"""
        )
        def overlap(a, b):
            if not a or not b:
                return 0
            dx = min(a["x"] + a["w"], b["x"] + b["w"]) - max(a["x"], b["x"])
            dy = min(a["y"] + a["h"], b["y"] + b["h"]) - max(a["y"], b["y"])
            return max(0, dx) * max(0, dy)
        report["checks"]["boxes"] = boxes
        report["checks"]["overlapStickHit"] = overlap(boxes.get("stick"), boxes.get("hit"))
        report["checks"]["overlapCardHit"] = overlap(boxes.get("card"), boxes.get("hit"))
        report["checks"]["overlapBlastHit"] = overlap(boxes.get("blast"), boxes.get("hit"))

        # ④ 내려베기 — 누르고 있으면 연속, HP 감소 · 검기 count 증가
        before = page.evaluate("() => window.__taerinLair().hud")
        page.locator(".taerin-world-lair-hit").dispatch_event("pointerdown", {"pointerId": 1, "bubbles": True})
        page.wait_for_timeout(230)
        shot("05-lair-strike")
        page.wait_for_timeout(380)
        after = page.evaluate("() => window.__taerinLair()")
        page.locator(".taerin-world-lair-hit").dispatch_event("pointerup", {"pointerId": 1, "bubbles": True})
        report["checks"]["lairBefore"] = before
        report["checks"]["lairAfter"] = after
        page.wait_for_timeout(400)
        shot("06-lair-after")

        # ⑤ 사냥터 칼질 3컷 — 준비 / 스냅 / 팔로스루
        page.goto(base + "#/taerin-hunt", wait_until="domcontentloaded")
        page.wait_for_function("() => Boolean(window.__taerinField)", timeout=45000)
        page.wait_for_timeout(1800)
        page.evaluate("() => window.__taerinFieldZoom && window.__taerinFieldZoom(0.85)")
        # 사냥터는 **캐릭터가 카메라 쪽을 등지고** 서므로, 살짝 옆으로 걸어 몸을 돌린 뒤 멈춥니다 → 옆모습.
        page.keyboard.down("d")
        page.wait_for_timeout(140)
        page.keyboard.up("d")
        page.wait_for_timeout(420)
        for name, progress in (("07-swing-windup", 0.18), ("08-swing-snap", 0.5), ("09-swing-follow", 0.86)):
            page.evaluate(f"() => window.__taerinFieldFreezeSwing && window.__taerinFieldFreezeSwing({progress})")
            page.wait_for_timeout(260)
            shot(name)
        report["checks"]["fieldSwing"] = page.evaluate("() => window.__taerinFieldFreezeSwing && window.__taerinFieldFreezeSwing(null)")
        page.wait_for_timeout(200)
        slash = page.evaluate("() => window.__taerinSlash3d && window.__taerinSlash3d()")

        # 실제 칼질 한 번 → 3D 검기
        page.locator(".taerin-field-action").click(timeout=8000, force=True)
        page.wait_for_timeout(210)
        shot("10-field-slash")
        page.wait_for_timeout(160)
        slash_after = page.evaluate("() => window.__taerinSlash3d && window.__taerinSlash3d()")
        report["checks"]["slashBefore"] = slash
        report["checks"]["slashAfter"] = slash_after

        # ⑥ 유물 탭 — 공방 가방(🎒) → 🪬 유물
        page.locator(".taerin-field-tool").first.click(timeout=8000)
        page.wait_for_timeout(700)
        page.get_by_role("button", name="유물").first.click(timeout=8000)
        page.wait_for_timeout(700)
        shot("11-relic-panel")
        relic_text = page.locator(".taerin-relic-panel").inner_text()
        report["checks"]["relicPanel"] = {
            "kinds": page.locator(".taerin-relic-panel").get_attribute("data-relic-kinds"),
            "total": page.locator(".taerin-relic-panel").get_attribute("data-relic-total"),
            "hasTotal": "합계" in relic_text,
            "hasCrit": "치명타" in relic_text,
            "hasRegen": "회복" in relic_text,
            "hasCollection": "보유 효과" in relic_text,
        }
        # 가방 창 닫기 — ✕ (Esc 로 닫히지 않는 창이 있어 버튼을 씁니다)
        close = page.locator(".taerin-sheet-close")
        if close.count():
            close.first.click(timeout=5000)
        page.wait_for_timeout(400)

        # ⑦ 던전 장비창 — 전체 세트 보기 7세트
        page.goto(base + "#/taerin-dungeon", wait_until="domcontentloaded")
        page.wait_for_function("() => Boolean(window.__taerinField)", timeout=45000)
        page.wait_for_timeout(1600)
        page.locator(".taerin-field-tool").first.click(timeout=8000)
        page.wait_for_timeout(700)
        page.locator(".taerin-set-book summary").click(timeout=8000)
        page.wait_for_timeout(400)
        set_rows = page.locator(".taerin-set-book-list li").count()
        report["checks"]["setBook"] = set_rows
        shot("12-dungeon-set-book")

        # ⑧ 유물이 **일반 몹 처치로 실제 드롭**되는지 — 존 1 몹을 잡아 봅니다.
        #    칼질은 **정면 ±60°** 만 맞으므로 몹 **남쪽 1.2m** 로 옮긴 뒤 w 로 몹을 바라보게 합니다.
        page.goto(base + "#/taerin-hunt", wait_until="domcontentloaded")
        page.wait_for_function("() => Boolean(window.__taerinField)", timeout=45000)
        page.wait_for_timeout(1600)
        start_state = page.evaluate("() => JSON.parse(localStorage.getItem('taerin:relic:v1') || '{}')")
        kills = 0
        attempts = 0
        hits = []
        while attempts < 26 and kills < 14:
            attempts += 1
            info = page.evaluate("() => window.__taerinField()")
            target = next((m for m in info["monsters"] if not m["boss"] and m["hp"] > 0), None)
            if not target:
                page.wait_for_timeout(900)
                continue
            page.evaluate(f"() => window.__taerinFieldTeleport({target['x']}, {target['z'] + 1.2})")
            page.keyboard.down("w")
            page.wait_for_timeout(70)
            page.keyboard.up("w")
            page.wait_for_timeout(120)
            before = page.evaluate(f"() => (window.__taerinField().monsters.find(m => m.id === {json.dumps(target['id'])}) || {{}}).hp")
            # 실제 유저처럼 **꾹 눌러** 연속 칼질(한 번 클릭은 빗나가는 경우가 있습니다).
            page.evaluate("() => document.querySelector('.taerin-field-action').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, isPrimary: true }))")
            page.wait_for_timeout(480)
            page.evaluate("() => document.querySelector('.taerin-field-action').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, isPrimary: true }))")
            page.wait_for_timeout(320)
            after = page.evaluate(f"() => (window.__taerinField().monsters.find(m => m.id === {json.dumps(target['id'])}) || {{}}).hp")
            hits.append([before, after])
            if after is not None and before is not None and after < before:
                kills += 1
            page.wait_for_timeout(220)
        end_state = page.evaluate("() => JSON.parse(localStorage.getItem('taerin:relic:v1') || '{}')")
        report["checks"]["relicDrop"] = {
            "attempts": attempts,
            "kills": kills,
            "hpTrace": hits[-6:],
            "totalBefore": start_state.get("total"),
            "totalAfter": end_state.get("total"),
            "dryBefore": start_state.get("dry"),
            "dryAfter": end_state.get("dry"),
            "kindsAfter": len(end_state.get("owned") or {}),
        }
        shot("13-relic-drop")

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
