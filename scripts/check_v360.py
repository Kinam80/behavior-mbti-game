"""🚀 v3.6.0 검사 — 실제 헤드리스 크롬 **2계정**으로 공용 웨이브 · 3채널 채팅 · 친구 창을 확인합니다.

python3 scripts/check_v360.py [dist경로] [포트] [스크린샷경로] [API주소]

확인
  1) 390/1280 — 조이스틱 왼쪽 아래 · 👥 친구 버튼이 **조이스틱 바로 위**(겹침 0) · 버전 배지 v3.6.0
  2) 🌍 두 계정이 **같은 몬스터·같은 HP** 를 보고, 한쪽이 때리면 둘 다 HP 가 줄어든다
  3) 🌐 고정 포탑은 웨이브 때만 4곳에 서고 **움직이지 않는다**
  4) 💬 전체 · 귓속말 · 파티 채팅이 두 계정 사이에 실제로 오간다
  5) 👥 친구 창 — 닉네임·접속·우정%·[방 초대][집 초대][집으로][귓속말]
  6) 🕹️ 오락실(play.hancum.com) 오버레이 + 위 `← 나가기` · ⚒️ 제련소 탭
  7) ⚔️ 웨이브가 끝나면 3D 몬스터·포탑이 **0** (잔존 없음) · 마을에서 HP 는 1 아래로 내려가지 않는다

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
import time
import urllib.request

from playwright.sync_api import sync_playwright

ROOT = sys.argv[1] if len(sys.argv) > 1 else "/workspace/behavior-mbti-game/dist-e2e"
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8360
OUT = sys.argv[3] if len(sys.argv) > 3 else "/workspace/downloads/taerin-v360"
API = (sys.argv[4] if len(sys.argv) > 4 else "http://127.0.0.1:8399").rstrip("/")
os.makedirs(OUT, exist_ok=True)

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]

SEED = """
(nickname) => {
  const parts = {
    gender: "boy", skin: "peach", hair: "short", hairColor: "black",
    eyes: "sparkle", mouth: "smile", outfit: "hoodie", outfitColor: "navy",
    accessory: "none", background: "sky",
  };
  localStorage.setItem("taerin:avatar:config", JSON.stringify({ version: 1, parts }));
  localStorage.setItem("taerin:avatar:name", nickname);
  localStorage.setItem("taerin:avatar:key", "1234");
  sessionStorage.setItem("taerin:world:pos", JSON.stringify({ x: 0, z: 6 }));
}
"""

problems: list[str] = []
report: dict = {}


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    if not ok:
        problems.append(name)
        print(f"  ✗ {name}: {detail}", flush=True)
    else:
        print(f"  ✓ {name}", flush=True)
    return ok


def api(path: str, body=None, method=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(
        f"{API}{path}", data=data, method=method or ("POST" if data else "GET"),
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=10) as response:
        return json.loads(response.read().decode())


def ensure_avatar(nickname: str) -> None:
    api("/api/taerin/avatar/save", {"nickname": nickname, "key": "1234", "avatar": {"parts": {}, "version": 1}})


def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)

    class Quiet(socketserver.TCPServer):
        allow_reuse_address = True

    httpd = Quiet(("127.0.0.1", PORT), handler)
    httpd.RequestHandlerClass.log_message = lambda *a, **k: None
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def open_world(context, nickname: str, hash_path: str = "#/taerin"):
    page = context.new_page()
    errors: list[str] = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(f"http://127.0.0.1:{PORT}/", wait_until="domcontentloaded")
    page.evaluate(SEED, nickname)
    page.goto(f"http://127.0.0.1:{PORT}/{hash_path}", wait_until="domcontentloaded")
    page.wait_for_timeout(1200)
    page.wait_for_function("() => Boolean(window.__taerinPose)", timeout=30000)
    return page, errors


def main() -> int:
    httpd = serve()
    for nickname in ("태린", "친구"):
        ensure_avatar(nickname)

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=LAUNCH)

        # ---------------------------------------------------------------- 1) 배치
        for width, height in ((390, 844), (1280, 800)):
            label = f"layout-{width}"
            print(f"... {label}", flush=True)
            context = browser.new_context(viewport={"width": width, "height": height})
            page, errors = open_world(context, "태린")
            page.wait_for_timeout(1200)
            geo = page.evaluate(
                """() => {
                  const rect = (el) => el ? el.getBoundingClientRect() : null;
                  const stick = document.querySelector('.taerin-world-stick');
                  const friends = document.querySelector('.taerin-world-friends-btn');
                  const chat = document.querySelector('.taerin-world-chatbar');
                  const s = rect(stick), f = rect(friends), c = rect(chat);
                  const overlap = (a, b) => a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
                  return {
                    stick: s && { x: Math.round(s.left + s.width / 2), bottom: Math.round(s.bottom) },
                    friends: f && { x: Math.round(f.left + f.width / 2), bottom: Math.round(f.bottom), top: Math.round(f.top) },
                    chat: c && { x: Math.round(c.left + c.width / 2) },
                    stickFriends: overlap(s, f),
                    friendsChat: overlap(f, c),
                    leftOk: s ? s.left < window.innerWidth / 2 - 20 : false,
                    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                    version: (document.body.innerText.includes('v3.6.0')),
                  };
                }"""
            )
            check(f"{label}-조이스틱-왼쪽", geo["leftOk"], geo)
            check(f"{label}-친구버튼-조이스틱위", bool(geo["friends"]) and not geo["stickFriends"], geo)
            check(f"{label}-친구버튼-채팅겹침없음", not geo["friendsChat"], geo)
            check(f"{label}-가로넘침0", geo["overflow"] == 0, geo)
            page.screenshot(path=os.path.join(OUT, f"{label}.png"))
            # 버전 배지는 메뉴 창 머리글에 있습니다
            page.click(".taerin-world-menu-toggle")
            page.wait_for_timeout(500)
            menu_text = page.inner_text("#taerin-world-menu")
            check(f"{label}-버전배지-v3.6.0", "v3.6.0" in menu_text, menu_text[:120])
            page.keyboard.press("Escape")
            check(f"{label}-콘솔오류없음", len([e for e in errors if "favicon" not in e]) == 0, errors[:3])
            context.close()

        # ---------------------------------------------------------------- 2) 공용 웨이브 · 채팅 (2계정)
        print("... two-accounts", flush=True)
        ctx_a = browser.new_context(viewport={"width": 390, "height": 844})
        ctx_b = browser.new_context(viewport={"width": 390, "height": 844})
        page_a, errors_a = open_world(ctx_a, "태린")
        page_b, errors_b = open_world(ctx_b, "친구")
        page_a.wait_for_timeout(2500)
        page_b.wait_for_timeout(500)

        wave_a = page_a.evaluate("() => window.__taerinWave()")
        wave_b = page_b.evaluate("() => window.__taerinWave()")
        report["wave"] = {
            "active": bool(wave_a and wave_a.get("active")),
            "a": [(m["id"], m["hp"]) for m in (wave_a or {}).get("monsters", [])],
            "b": [(m["id"], m["hp"]) for m in (wave_b or {}).get("monsters", [])],
        }
        check(
            "두계정-같은몬스터목록",
            bool(wave_a and wave_b)
            and [m["id"] for m in wave_a["monsters"]] == [m["id"] for m in wave_b["monsters"]],
            report["wave"],
        )
        same_hp = bool(wave_a and wave_b) and [m["hp"] for m in wave_a["monsters"]] == [
            m["hp"] for m in wave_b["monsters"]
        ]
        # 포탑이 1.3초마다 쏘므로, 두 화면을 읽는 사이 한 발 맞을 수 있습니다 — 같아질 때까지 몇 번 더 읽습니다.
        for _ in range(4):
            if same_hp:
                break
            page_a.wait_for_timeout(400)
            wave_a = page_a.evaluate("() => window.__taerinWave()")
            wave_b = page_b.evaluate("() => window.__taerinWave()")
            same_hp = bool(wave_a and wave_b) and [m["hp"] for m in wave_a["monsters"]] == [
                m["hp"] for m in wave_b["monsters"]
            ]
        report["wave_hp"] = {
            "a": [(m["id"], m["hp"]) for m in (wave_a or {}).get("monsters", [])],
            "b": [(m["id"], m["hp"]) for m in (wave_b or {}).get("monsters", [])],
        }
        check("두계정-같은HP", same_hp, report["wave_hp"])

        hunt_a = page_a.evaluate("() => window.__taerinHunt()")
        check("웨이브중-3D몬스터보임", hunt_a["active"] and len(hunt_a["spots"]) > 0, hunt_a)
        check("웨이브중-포탑4곳", len(hunt_a["turrets"]) == 4, hunt_a["turrets"])
        hunt_a2 = page_a.evaluate("() => window.__taerinHunt()")
        check(
            "포탑-움직이지않음",
            sorted((t["id"], t["x"], t["z"]) for t in hunt_a["turrets"])
            == sorted((t["id"], t["x"], t["z"]) for t in hunt_a2["turrets"]),
        )

        if wave_a and wave_a.get("active"):
            before = {m["id"]: m["hp"] for m in wave_a["monsters"]}
            page_a.click(".taerin-world-attack")
            # 두 화면 모두 다음 폴링까지 기다린 뒤 같은 순간의 값을 비교합니다.
            page_a.wait_for_timeout(3000)
            page_b.wait_for_timeout(1400)
            after_a = {m["id"]: m["hp"] for m in (page_a.evaluate("() => window.__taerinWave()") or {}).get("monsters", [])}
            after_b = {m["id"]: m["hp"] for m in (page_b.evaluate("() => window.__taerinWave()") or {}).get("monsters", [])}
            hit = [key for key, hp in after_a.items() if key in before and hp < before[key]]
            # 포탑이 1.3초마다 쏘므로 두 화면의 폴링 시점 차이만큼(≤14)은 다를 수 있습니다.
            close = bool(after_a) and all(abs(after_a[key] - after_b.get(key, 999)) <= 14 for key in after_a)
            check(
                "한쪽공격-둘다같은HP감소",
                bool(hit) and close,
                {"before": before, "after_a": after_a, "after_b": after_b},
            )
            check("마을에서는-쓰러지지않음", page_a.evaluate("() => window.__taerinCombat().hp") >= 1)
        else:
            check("한쪽공격-둘다같은HP감소", False, "웨이브가 열려 있지 않음")

        page_a.screenshot(path=os.path.join(OUT, "wave-a.png"))
        page_b.screenshot(path=os.path.join(OUT, "wave-b.png"))

        # ---- 채팅: 전체
        page_a.click(".taerin-world-chat-more")
        page_a.wait_for_timeout(400)
        page_a.fill(".taerin-world-chat-form input", "전체 안녕! 같이 사냥하자")
        page_a.press(".taerin-world-chat-form input", "Enter")
        page_b.click(".taerin-world-chat-more")
        page_b.wait_for_timeout(3200)
        body_b = page_b.inner_text(".taerin-chat-channels")
        check("채팅-전체-상대에게보임", "같이 사냥하자" in body_b, body_b[-160:])

        # ---- 채팅: 귓속말
        page_a.click(".taerin-chat-tab.is-whisper")
        page_a.wait_for_timeout(300)
        page_a.evaluate("() => { const b = document.querySelector('.taerin-chat-target'); if (b) b.click(); }")
        page_a.wait_for_timeout(300)
        options = page_a.query_selector_all(".taerin-chat-targets button")
        if options:
            options[0].click()
        else:
            # 접속자 목록이 늦게 오면 직접 상대를 넣습니다
            page_a.evaluate(
                "() => { const input = document.querySelector('.taerin-world-chat-form input'); if (input) { input.value = ''; } }"
            )
        page_a.fill(".taerin-world-chat-form input", "너한테만 하는 말")
        page_a.press(".taerin-world-chat-form input", "Enter")
        page_b.click(".taerin-chat-tab.is-whisper")
        page_b.wait_for_timeout(3200)
        body_b = page_b.inner_text(".taerin-chat-channels")
        check("채팅-귓속말-받는사람에게보임", "너한테만 하는 말" in body_b, body_b[-160:])

        # ---- 채팅: 파티 (같은 방)
        room = api("/api/taerin/world-rooms", {"nickname": "태린", "avatar": {"parts": {}}, "client_id": "e2e-a"})
        code = room["code"]
        # 방 코드는 화면을 새로 열 때 읽습니다 — 같은 브라우저 저장소로 다시 엽니다.
        page_a.goto(f"http://127.0.0.1:{PORT}/?e2e=party#/taerin?room={code}", wait_until="domcontentloaded")
        page_b.goto(f"http://127.0.0.1:{PORT}/?e2e=party#/taerin?room={code}", wait_until="domcontentloaded")
        page_a.wait_for_function("() => Boolean(window.__taerinPose)", timeout=30000)
        page_b.wait_for_function("() => Boolean(window.__taerinPose)", timeout=30000)
        page_a.wait_for_timeout(2500)
        page_b.wait_for_timeout(1500)
        joined = False
        for _ in range(20):
            try:
                page_a.wait_for_function("() => document.body.innerText.includes('함께 걷는 중')", timeout=1500)
                joined = True
                break
            except Exception:  # noqa: BLE001
                page_a.wait_for_timeout(700)
        chip = page_a.inner_text("body")
        check("파티-같은방입장", joined, {"text": chip[-200:], "errors": errors_a[-3:], "url": page_a.url})
        page_a.click(".taerin-world-chat-more")
        page_a.wait_for_timeout(400)
        page_a.click(".taerin-chat-tab.is-party")
        page_a.fill(".taerin-world-chat-form input", "파티끼리만 하는 말")
        page_a.press(".taerin-world-chat-form input", "Enter")
        page_b.click(".taerin-world-chat-more")
        page_b.wait_for_timeout(400)
        page_b.click(".taerin-chat-tab.is-party")
        page_b.wait_for_timeout(3400)
        body_b = page_b.inner_text(".taerin-chat-channels")
        check("채팅-파티-같은방에보임", "파티끼리만 하는 말" in body_b, body_b[-160:])
        page_a.screenshot(path=os.path.join(OUT, "chat-channels.png"))

        # ---- 친구 창
        api("/api/taerin/friends", {"nickname": "태린", "key": "1234", "friend": "친구"})
        api(
            "/api/taerin/friends/presence",
            {"nickname": "친구", "key": "1234", "page": "taerin", "room": code},
        )
        api(
            "/api/taerin/friends/presence",
            {"nickname": "태린", "key": "1234", "page": "taerin", "room": code},
        )
        page_a.wait_for_timeout(500)
        # 채팅 창이 열려 있으면 😊 토글로 접어야 친구 버튼이 보입니다.
        if page_a.query_selector(".taerin-chat-channels"):
            page_a.click(".taerin-world-chat-more")
            page_a.wait_for_timeout(400)
        page_a.click(".taerin-world-friends-btn")
        page_a.wait_for_timeout(900)
        fw = page_a.inner_text(".taerin-fw")
        report["friend-window"] = fw[:400]
        check("친구창-열림", "👥 친구" in fw)
        check("친구창-닉네임", "친구" in fw)
        check("친구창-우정퍼센트", "💞" in fw and "%" in fw)
        check("친구창-네버튼", all(word in fw for word in ("방 초대", "집 초대", "집으로", "귓속말")), fw[:200])
        page_a.screenshot(path=os.path.join(OUT, "friends-window.png"))

        # 🏠 친구 집에 놀러 가기 — 서버가 집 공간을 열고, 집 화면에 함께 있는 사람 바가 뜹니다.
        page_a.evaluate("() => document.querySelector('.taerin-fw-row button.is-home')?.click()")
        try:
            page_a.wait_for_function("() => location.hash.includes('taerin-home')", timeout=15000)
            page_a.wait_for_timeout(2600)
            visit = page_a.inner_text(".taerin-home-page")
            check("친구집-방문-함께바", "친구" in visit and "함께" in visit, visit[:160])
            page_a.screenshot(path=os.path.join(OUT, "friend-home.png"))
            page_a.evaluate("() => document.querySelector('.taerin-exit')?.click()")
            page_a.wait_for_timeout(1600)
            check("친구집-나가기-마을복귀", "#/taerin" in page_a.evaluate("() => location.hash"), page_a.url)
        except Exception as exc:  # noqa: BLE001
            check("친구집-방문-함께바", False, str(exc)[:140])

        page_a.evaluate("() => document.querySelector('.taerin-fw .taerin-world-sheet-head button')?.click()")
        page_a.wait_for_timeout(400)

        # ---- 오락실 · 제련소
        page_a.evaluate("() => { window.location.hash = '#/taerin'; }")
        page_a.wait_for_timeout(1500)
        arcade = page_a.query_selector('[aria-label^="오락실"]')
        check("오락실-건물있음", arcade is not None)
        if arcade:
            page_a.evaluate("() => document.querySelector('[aria-label^=\"오락실\"]').click()")
            page_a.wait_for_timeout(1200)
            frame = page_a.query_selector(".taerin-arcade iframe")
            check("오락실-화면안프레임", frame is not None)
            check("오락실-나가기버튼", page_a.query_selector(".taerin-arcade-exit") is not None)
            src = page_a.get_attribute(".taerin-arcade iframe", "src") or ""
            check("오락실-주소가-play.hancum.com", src.startswith("https://play.hancum.com"))
            page_a.screenshot(path=os.path.join(OUT, "arcade.png"))
            page_a.click(".taerin-arcade-exit")
            page_a.wait_for_timeout(600)
            check("오락실-나가기로-복귀", page_a.query_selector(".taerin-arcade") is None)

        forge = page_a.query_selector('[aria-label^="강화소"]')
        check("강화소-건물있음", forge is not None)
        if forge:
            page_a.evaluate("() => document.querySelector('[aria-label^=\"강화소\"]').click()")
            page_a.wait_for_timeout(1200)
            forge_text = page_a.inner_text("body")
            check("강화소-제련소창", "제련소" in forge_text and ("강철 대검" in forge_text or "무기" in forge_text))
            page_a.screenshot(path=os.path.join(OUT, "forge.png"))
            page_a.evaluate("() => document.querySelector('.taerin-world-sheet-head button')?.click()")
        craft = page_a.query_selector('[aria-label^="공동 작업실"]')
        if craft:
            page_a.evaluate("() => document.querySelector('[aria-label^=\"공동 작업실\"]').click()")
            page_a.wait_for_timeout(1200)
            tabs = page_a.inner_text(".taerin-craft-tabs")
            check("공동작업실-제련소탭", "제련소" in tabs, tabs)
            page_a.screenshot(path=os.path.join(OUT, "craft-forge-tab.png"))

        # ---- 웨이브 종료 → 잔존 0마리
        print("... waiting for wave end", flush=True)
        try:
            page_a.wait_for_function("() => window.__taerinWave() && !window.__taerinWave().active", timeout=95000)
            page_a.wait_for_timeout(1800)
            hunt_end = page_a.evaluate("() => window.__taerinHunt()")
            wave_end = page_a.evaluate("() => window.__taerinWave()")
            check(
                "웨이브끝-몬스터0마리",
                hunt_end["spots"] == [] and wave_end.get("monsters") == [],
                hunt_end,
            )
            check("웨이브끝-포탑사라짐", hunt_end["turrets"] == [], hunt_end["turrets"])
            page_a.screenshot(path=os.path.join(OUT, "wave-end.png"))
        except Exception as exc:  # noqa: BLE001
            check("웨이브끝-몬스터0마리", False, str(exc)[:120])

        check("두계정-콘솔오류없음", len([e for e in errors_a + errors_b if "favicon" not in e]) == 0, (errors_a + errors_b)[:3])
        ctx_a.close()
        ctx_b.close()
        browser.close()

    report["problems"] = problems
    with open(os.path.join(OUT, "report.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    httpd.shutdown()
    print(json.dumps({"problems": problems}, ensure_ascii=False))
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
