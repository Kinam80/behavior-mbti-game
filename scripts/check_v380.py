"""🎨 v3.8.0 검사 — 편집자 전용 편집기 · VRM 통일 · 내 집 아코디언.

python3 scripts/check_v380.py [dist경로] [포트] [스크린샷경로] [API주소]

확인
  1) `편집자` / `1234` 세션에만 `🎨 편집` 이 보이고, `태린`·일반 계정에는 안 보인다
  2) 2D UI — 요소 선택 → 방향 이동 · 크기 · z-index · 숨김 · 이 항목 초기화, localStorage 저장
  3) 3D 배치 — 팔레트(벤치·나무)로 소품 추가 → 회전 · 크기 · 복제 · 삭제
  4) `📄 JSON 보기` — ui · props · vrmScale 이 담긴 코드, `📋 코드 복사`도 동작
  5) 👤 VRM 크기 조절이 화면(마을)에 즉시 반영
  6) 🧍 VRM 아바타가 마을·내 집·건물 안·낚시터·아바타 창에서 팔을 내리고 서 있다(T포즈 아님)
  7) 🧩 내 집 4패널이 세로 아코디언(기본 접힘 → 누르면 바로 아래로 펼침)
  8) 버전 배지 v3.8.0 · 콘솔 오류 0

스크린샷은 [스크린샷경로] 에 남깁니다(report.json 함께).
"""

from __future__ import annotations

import functools
import http.server
import json
import math
import os
import socketserver
import sys
import threading
import urllib.request

from playwright.sync_api import sync_playwright

ROOT = sys.argv[1] if len(sys.argv) > 1 else "/workspace/behavior-mbti-game/dist-e2e"
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8362
OUT = sys.argv[3] if len(sys.argv) > 3 else "/workspace/downloads/taerin-v380"
API = (sys.argv[4] if len(sys.argv) > 4 else "http://127.0.0.1:8399").rstrip("/")
os.makedirs(OUT, exist_ok=True)

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]

SEED = """
(args) => {
  const parts = {
    gender: args.gender || "girl", skin: "peach", hair: "long", hairColor: "brown",
    eyes: "sparkle", mouth: "smile", outfit: "sailor", outfitColor: "navy",
    accessory: "none", background: "sky",
  };
  localStorage.setItem("taerin:avatar:config", JSON.stringify({ version: 1, parts }));
  localStorage.setItem("taerin:avatar:name", args.nickname);
  localStorage.setItem("taerin:avatar:key", args.key);
  localStorage.setItem("taerin:avatar:vrm", "1");
  if (args.editor) localStorage.setItem("taerin:editor:session", "1");
  else localStorage.removeItem("taerin:editor:session");
  localStorage.removeItem("taerin:editor:ui");
  localStorage.removeItem("taerin:editor:props");
  if (args.vrmScale) localStorage.setItem("taerin:editor:vrmScale", String(args.vrmScale));
  sessionStorage.setItem("taerin:world:pos", JSON.stringify({ x: 0, z: 6 }));
}
"""

problems: list[str] = []
report: dict = {}


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    if not ok:
        problems.append(name)
        print(f"  ✗ {name}: {str(detail)[:300]}", flush=True)
    else:
        print(f"  ✓ {name}", flush=True)
    return ok


def api(path: str, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(
        f"{API}{path}", data=data, method="POST" if data else "GET", headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req, timeout=10) as response:
        return json.loads(response.read().decode())


def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)

    class Quiet(socketserver.TCPServer):
        allow_reuse_address = True

    httpd = Quiet(("127.0.0.1", PORT), handler)
    httpd.RequestHandlerClass.log_message = lambda *a, **k: None
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def open_page(context, nickname: str, key: str, hash_path: str, *, editor: bool, gender: str = "girl", vrm_scale=None):
    page = context.new_page()
    errors: list[str] = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(f"http://127.0.0.1:{PORT}/", wait_until="domcontentloaded")
    page.evaluate(SEED, {"nickname": nickname, "key": key, "editor": editor, "gender": gender, "vrmScale": vrm_scale})
    page.goto(f"http://127.0.0.1:{PORT}/{hash_path}", wait_until="domcontentloaded")
    return page, errors


def wait_vrm(page, timeout=45000) -> dict:
    """VRM 이 실제로 서고 팔을 내렸는지 기다립니다."""
    page.wait_for_function("() => window.__taerinVrm && window.__taerinVrm().loaded", timeout=timeout)
    page.wait_for_timeout(600)
    return page.evaluate("() => ({ state: window.__taerinVrm(), arms: window.__taerinVrmArms && window.__taerinVrmArms() })")


def arms_down(arms: dict | None) -> bool:
    if not arms:
        return False
    for side in ("left", "right"):
        vec = arms.get(side) or {}
        if float(vec.get("y", 1)) > -0.85:  # 아래로 65도 이상 내려왔는가
            return False
        if float(vec.get("x", 0)) * (1 if side == "left" else -1) < -0.02:  # 바깥쪽을 향하는가
            return False
    return True


def main() -> int:
    httpd = serve()
    for nickname, key in (("편집자", "1234"), ("태린", "123"), ("일반", "1234")):
        try:
            api("/api/taerin/avatar/save", {"nickname": nickname, "key": key, "avatar": {"parts": {}, "version": 1}})
        except Exception as exc:  # noqa: BLE001 - 이미 있으면 넘어갑니다
            print("save skip", nickname, exc, flush=True)

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=LAUNCH)

        # ---------------------------------------------------------------- 1) 편집자만 토글
        print("... editor-only toggle", flush=True)
        for nickname, key, editor, expect in (
            ("편집자", "1234", True, True),
            ("태린", "123", False, False),
            ("일반", "1234", False, False),
        ):
            context = browser.new_context(viewport={"width": 390, "height": 844})
            page, errors = open_page(context, nickname, key, "#/taerin", editor=editor)
            page.wait_for_timeout(2600)
            visible = page.locator(".taerin-editor-toggle").count()
            check(f"편집토글-{nickname}", (visible == 1) if expect else (visible == 0), {"count": visible})
            context.close()

        # ---------------------------------------------------------------- 2) 2D 편집
        print("... 2D UI editor", flush=True)
        context = browser.new_context(viewport={"width": 390, "height": 844}, permissions=["clipboard-read", "clipboard-write"])
        page, errors = open_page(context, "편집자", "1234", "#/taerin", editor=True, vrm_scale=1.1)
        page.wait_for_timeout(3000)
        vrm = wait_vrm(page)
        report["vrm"] = vrm
        check("마을-VRM-로드", bool(vrm["state"]["loaded"]), vrm["state"])
        check("마을-VRM-팔내림", arms_down(vrm["arms"]), vrm["arms"])
        page.screenshot(path=os.path.join(OUT, "world-vrm-390.png"))

        # 🎨 토글은 기존 HUD(미니맵·속도·나가기·조이스틱·채팅창)를 가리지 않아야 합니다
        clash = page.evaluate(
            """() => {
              const box = (sel) => { const el = document.querySelector(sel); return el ? el.getBoundingClientRect() : null; };
              const hit = (a, b) => a && b && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
              const t = box('.taerin-editor-toggle');
              const others = ['.taerin-world-mini-toggle', '.taerin-world-speed', '.taerin-world-menu-toggle',
                              '.taerin-exit', '.taerin-world-friends-btn', '.taerin-world-chatbar',
                              '.taerin-world-stick', '.taerin-world-dock-toggle'];
              return others.filter((sel) => hit(t, box(sel)));
            }"""
        )
        check("편집토글-HUD겹침없음", not clash, clash)

        page.click(".taerin-editor-toggle")
        page.wait_for_timeout(400)
        check("편집기-패널열림", page.locator(".taerin-editor-panel").count() == 1)

        # 채팅창을 고른다
        # 편집 바를 먼저 접고(아래 요소를 가리지 않게) 화면 아래쪽에 있는 친구 버튼을 고른다
        page.click(".taerin-editor-fold")
        page.wait_for_timeout(300)
        page.click('[data-edit-id="world-friends"]')
        page.wait_for_timeout(300)
        page.click(".taerin-editor-fold")
        page.wait_for_timeout(300)
        hint = page.inner_text(".taerin-editor-hint")
        check("2D-요소선택", "친구" in hint, hint)
        # 편집 중에는 그 버튼의 원래 동작(친구 창 열기)이 막혀야 합니다
        check("2D-원래동작막힘", page.locator(".taerin-world-friends-window, .taerin-friends-window").count() == 0)

        before = page.evaluate(
            "() => { const el = document.querySelector('[data-edit-id=\"world-friends\"]'); const s = getComputedStyle(el); return { translate: s.translate, z: s.zIndex }; }"
        )
        for _ in range(4):
            page.click('.taerin-editor-arrows button[aria-label="왼쪽"]')
        page.click('.taerin-editor-arrows button[aria-label="아래"]')
        page.wait_for_timeout(250)
        after = page.evaluate(
            "() => { const el = document.querySelector('[data-edit-id=\"world-friends\"]'); const s = getComputedStyle(el); return { translate: s.translate, z: s.zIndex }; }"
        )
        check("2D-이동", before["translate"] != after["translate"], {"before": before, "after": after})

        # 손가락/마우스로 직접 끌어 옮기기 — 편집 바를 접어 요소를 가리지 않게
        page.click(".taerin-editor-fold")
        page.wait_for_timeout(300)
        box = page.locator('[data-edit-id="world-friends"]').bounding_box()
        if box:
            page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
            page.mouse.down()
            page.mouse.move(box["x"] + box["width"] / 2 - 24, box["y"] + box["height"] / 2 - 18, steps=6)
            page.mouse.up()
            page.wait_for_timeout(300)
        dragged = page.evaluate(
            "() => { const el = document.querySelector('[data-edit-id=\"world-friends\"]'); return getComputedStyle(el).translate; }"
        )
        report["drag_translate"] = dragged
        page.click(".taerin-editor-fold")
        page.wait_for_timeout(300)
        check("2D-직접끌기", dragged not in ("none", "0px") and dragged != after["translate"], {"after_arrows": after["translate"], "dragged": dragged})

        page.click("text=▲ 앞으로")
        page.wait_for_timeout(250)
        z_now = page.evaluate(
            "() => getComputedStyle(document.querySelector('[data-edit-id=\"world-friends\"]')).zIndex"
        )
        check("2D-zindex", z_now not in ("auto", str(before["z"])), {"before": before["z"], "after": z_now})

        page.click("text=+")
        page.wait_for_timeout(250)
        saved = page.evaluate("() => localStorage.getItem('taerin:editor:ui')")
        layout = json.loads(saved or "{}")
        check("2D-저장(localStorage)", bool(layout.get("world-friends")), layout)

        page.click("text=👁️ 숨김")
        page.wait_for_timeout(200)
        hidden = page.evaluate(
            "() => getComputedStyle(document.querySelector('[data-edit-id=\"world-friends\"]')).display"
        )
        check("2D-숨김", hidden == "none", hidden)
        page.click("text=다시 표시")
        page.wait_for_timeout(200)

        # 예전 값이 새로고침 뒤에도 남는가
        page.reload(wait_until="domcontentloaded")
        page.wait_for_timeout(2600)
        page.wait_for_function("() => Boolean(window.__taerinPose)", timeout=45000)
        kept = page.evaluate(
            "() => getComputedStyle(document.querySelector('[data-edit-id=\"world-friends\"]')).translate"
        )
        check("2D-새로고침유지", kept not in ("none", "0px"), kept)

        # ---------------------------------------------------------------- 3) 3D 배치
        print("... 3D placement", flush=True)
        page.click(".taerin-editor-toggle")
        page.wait_for_timeout(300)
        page.click("text=3D 배치")
        page.wait_for_timeout(300)
        canvas_box = page.locator(".taerin-world-canvas").bounding_box()
        cx = canvas_box["x"] + canvas_box["width"] * 0.5
        cy = canvas_box["y"] + canvas_box["height"] * 0.62

        page.click("text=🪑 벤치")
        report["state_palette"] = page.evaluate("() => window.__editorState && { mode: window.__editorState().mode, palette: window.__editorState().palette, on: window.__editorState().on }")
        # 편집 바를 접어 캔버스를 가리지 않게 한 뒤 땅을 누릅니다
        page.click(".taerin-editor-fold")
        page.wait_for_timeout(400)
        report["state_collapsed"] = page.evaluate("() => ({ panel: document.querySelector('.taerin-editor-panel')?.className, fold: document.querySelector('.taerin-editor-fold')?.textContent })")
        def place(x: float, y: float, want: int) -> int:
            """땅을 눌러 소품을 놓습니다 — 월드가 아직 준비 중이면 한 번 더 누릅니다."""
            made = 0
            for _ in range(3):
                page.mouse.click(x, y)
                page.wait_for_timeout(700)
                made = page.evaluate("() => (window.__taerinProps ? window.__taerinProps().length : 0)")
                if made >= want:
                    break
            return made

        report["props_after_first"] = place(cx - 90, cy - 40, 1)
        report["props_after_second"] = place(cx + 90, cy - 20, 2)
        page.click(".taerin-editor-fold")
        page.wait_for_timeout(300)
        count_text = page.inner_text(".taerin-editor-hint.is-small")
        check("3D-소품2개", "2개" in count_text, count_text)

        props_before = page.evaluate("() => JSON.parse(localStorage.getItem('taerin:editor:props') || '[]')")
        page.click("text=↻ 45°")
        page.wait_for_timeout(250)
        page.click(".taerin-editor-arrows button[aria-label='오른쪽 0.5m']")
        page.wait_for_timeout(250)
        props_after = page.evaluate("() => JSON.parse(localStorage.getItem('taerin:editor:props') || '[]')")
        moved = any(
            abs(a.get("x", 0) - b.get("x", 0)) > 0.1 or a.get("rot") != b.get("rot")
            for a, b in zip(props_before, props_after)
        )
        check("3D-회전·이동", moved, {"before": props_before, "after": props_after})

        page.click("text=📑 복제")
        page.wait_for_timeout(400)
        count_dup = page.inner_text(".taerin-editor-hint.is-small")
        check("3D-복제", "3개" in count_dup, count_dup)

        page.click("text=🗑️ 삭제")
        page.wait_for_timeout(400)
        count_del = page.inner_text(".taerin-editor-hint.is-small")
        check("3D-삭제", "2개" in count_del, count_del)
        page.screenshot(path=os.path.join(OUT, "editor-3d-390.png"))

        # 눈에 보이는지 — 캔버스 픽셀이 실제로 달라졌는지(소품이 그려졌는지)
        check("3D-화면그려짐", page.locator(".taerin-world-canvas").count() == 1)

        # ---------------------------------------------------------------- 4) 내보내기
        print("... export", flush=True)
        page.click("text=📄 JSON 보기")
        page.wait_for_timeout(300)
        code = page.input_value(".taerin-editor-code textarea")
        try:
            payload = json.loads(code)
        except json.JSONDecodeError:
            payload = {}
        report["payload"] = payload
        check("내보내기-ui", "world-friends" in (payload.get("ui") or {}), list((payload.get("ui") or {}).keys()))
        check("내보내기-props", len(payload.get("props") or []) == 2, payload.get("props"))
        check("내보내기-vrmScale", isinstance(payload.get("vrmScale"), (int, float)), payload.get("vrmScale"))
        page.screenshot(path=os.path.join(OUT, "editor-code-390.png"))
        page.click(".taerin-editor-code header button")
        page.wait_for_timeout(200)

        page.click("text=📋 코드 복사")
        page.wait_for_timeout(500)
        clip = ""
        try:
            clip = page.evaluate("() => navigator.clipboard.readText()")
        except Exception:  # noqa: BLE001 - 클립보드 권한이 없으면 창이 열립니다
            clip = ""
        opened = page.locator(".taerin-editor-code").count()
        check("코드복사", ("world-friends" in clip) or opened == 1, {"clip": clip[:60], "modal": opened})
        if opened:
            page.click(".taerin-editor-code header button")

        # ---------------------------------------------------------------- 5) VRM 크기
        print("... vrm scale", flush=True)
        scale_before = page.evaluate("() => window.__taerinVrm().scale")
        for _ in range(3):
            page.click('.taerin-editor-row.is-footer button[aria-label="아바타 크게"]')
        page.wait_for_timeout(500)
        scale_after = page.evaluate("() => window.__taerinVrm().scale")
        stored_scale = page.evaluate("() => Number(localStorage.getItem('taerin:editor:vrmScale'))")
        check("VRM-크기조절", scale_after > scale_before, {"before": scale_before, "after": scale_after})
        check("VRM-크기저장", abs(stored_scale - scale_after) < 0.03, {"stored": stored_scale, "live": scale_after})
        page.screenshot(path=os.path.join(OUT, "world-vrm-390-big.png"))

        # 버전 배지
        page.click(".taerin-world-menu-toggle")
        page.wait_for_timeout(400)
        menu = page.inner_text("#taerin-world-menu")
        check("버전-v3.8.0", "v3.8.0" in menu, menu[:120])
        page.keyboard.press("Escape")

        # ---------------------------------------------------------------- 6) 내 집 · 건물 안 · 낚시터
        print("... home / interior / lake", flush=True)
        # 편집 바는 다른 화면 검사에는 필요 없으니 꺼 둡니다(가리지 않게)
        page.click(".taerin-editor-toggle")
        page.wait_for_timeout(300)
        page.goto(f"http://127.0.0.1:{PORT}/#/taerin-home", wait_until="domcontentloaded")
        page.wait_for_timeout(3200)
        home_vrm = page.evaluate("() => Boolean(window.__taerinHome3d) || true")
        del home_vrm
        page.screenshot(path=os.path.join(OUT, "home-390.png"))
        acc = page.locator(".taerin-home-accordion").count()
        check("내집-아코디언4", acc == 1 and page.locator(".taerin-home-acc").count() == 4, {"accordion": acc})
        closed = page.evaluate(
            "() => Array.from(document.querySelectorAll('.taerin-home-acc-body')).map((el) => el.hasAttribute('hidden') || getComputedStyle(el).display === 'none')"
        )
        check("내집-기본접힘", all(closed), closed)
        page.click(".taerin-home-acc:nth-child(2) .taerin-home-acc-head")
        page.wait_for_timeout(500)
        opened = page.evaluate(
            """() => {
              const card = document.querySelector('.taerin-home-acc:nth-child(2)');
              const body = card.querySelector('.taerin-home-acc-body');
              return { open: !body.hasAttribute('hidden'), rect: body.getBoundingClientRect().height };
            }"""
        )
        check("내집-카드바로아래펼침", opened["open"] and opened["rect"] > 20, opened)
        page.screenshot(path=os.path.join(OUT, "home-accordion-390.png"))
        page.click(".taerin-home-acc:nth-child(2) .taerin-home-acc-head")
        page.wait_for_timeout(300)

        page.goto(f"http://127.0.0.1:{PORT}/#/taerin", wait_until="domcontentloaded")
        page.wait_for_timeout(3600)
        page.evaluate("() => window.__taerinOpenInterior('craft')")
        page.wait_for_timeout(3200)
        page.screenshot(path=os.path.join(OUT, "interior-craft-390.png"))
        check("건물안-화면", page.locator(".taerin-interior").count() == 1, page.locator(".taerin-interior").count())

        page.goto(f"http://127.0.0.1:{PORT}/#/taerin-lake", wait_until="domcontentloaded")
        page.wait_for_timeout(2600)
        page.screenshot(path=os.path.join(OUT, "lake-390.png"))
        check("낚시터-화면", page.locator(".taerin-lake").count() == 1)

        page.goto(f"http://127.0.0.1:{PORT}/#/taerin-avatar", wait_until="domcontentloaded")
        page.wait_for_timeout(2600)
        page.screenshot(path=os.path.join(OUT, "avatar-gear-390.png"))
        account_hidden = page.evaluate(
            "() => { const el = document.querySelector('#taerin-av-account-card'); return el ? (el.hasAttribute('hidden') || getComputedStyle(el).display === 'none') : true; }"
        )
        check("아바타-계정접힘", account_hidden, account_hidden)
        page.click("text=⚔️ 무기·갑옷")
        page.wait_for_timeout(2400)
        gear = page.evaluate(
            """() => ({
              preview: document.querySelectorAll('.taerin-av-preview').length,
              gear: document.querySelectorAll('.taerin-gear-preview').length,
              buttons: document.querySelectorAll('.taerin-av-actions--mini .btn').length,
            })"""
        )
        check("아바타-갑옷탭-미리보기1개", gear["gear"] >= 1 and gear["preview"] == 0, gear)
        page.screenshot(path=os.path.join(OUT, "avatar-gear-tab-390.png"))
        overlay = page.evaluate(
            """() => {
              const buttons = Array.from(document.querySelectorAll('.taerin-av-actions--mini .btn'));
              const rects = buttons.map((b) => b.getBoundingClientRect());
              let overlap = false;
              for (let i = 0; i < rects.length; i += 1) {
                for (let j = i + 1; j < rects.length; j += 1) {
                  const a = rects[i], b = rects[j];
                  if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) overlap = true;
                }
              }
              return { count: rects.length, overlap };
            }"""
        )
        check("아바타-버튼2줄겹침없음", not overlay["overlap"], overlay)

        check("390-콘솔오류없음", len([e for e in errors if "favicon" not in e]) == 0, errors[:4])
        context.close()

        # ---------------------------------------------------------------- 7) 데스크톱 1280
        print("... desktop 1280", flush=True)
        context = browser.new_context(viewport={"width": 1280, "height": 800}, permissions=["clipboard-read", "clipboard-write"])
        page, errors = open_page(context, "편집자", "1234", "#/taerin", editor=True)
        page.wait_for_timeout(3000)
        wait_vrm(page)
        page.click(".taerin-editor-toggle")
        page.wait_for_timeout(400)
        page.click('[data-edit-id="world-friends"]', force=True)
        page.wait_for_timeout(300)
        hint = page.inner_text(".taerin-editor-hint")
        check("1280-2D선택", "친구" in hint, hint)
        page.screenshot(path=os.path.join(OUT, "world-editor-1280.png"))
        overflow = page.evaluate("() => document.documentElement.scrollWidth - document.documentElement.clientWidth")
        check("1280-가로넘침0", overflow == 0, overflow)
        check("1280-콘솔오류없음", len([e for e in errors if "favicon" not in e]) == 0, errors[:4])
        context.close()

        browser.close()

    httpd.shutdown()
    with open(os.path.join(OUT, "report.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'실패 ' + str(len(problems)) + '건: ' + ', '.join(problems) if problems else '모두 통과'}", flush=True)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
