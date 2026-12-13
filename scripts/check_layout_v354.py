"""v3.5.4 화면 배치·레이어·친구 초대 검사 — 실제 헤드리스 크롬으로 좌표를 재서 확인합니다.

python3 scripts/check_layout_v354.py [dist경로] [포트] [스크린샷경로]

2026-12-13 사용자 확정 (v3.5.4)
  1) 맨 윗줄 — 왼쪽 `← 나가기`(+아래 `☰ ▾`) · 오른쪽 `🚶 걷기 속도`+`🔊 소리`(나가기와 같은 높이) ·
     가운데 `☀️ 날씨/시계` **같은 높이**, 그 아래 6~14px 텀에 `⚔️ 습격 시간`.
  2) 아래 — 💬 채팅창(맨 아래) → `🏠 장소 ▾` **왼쪽** → 펼치면 5칸 독 → **왼쪽 아래** 조이스틱(88px).
  3) 😊 스마일 칩을 펼치면 채팅창이 팝오버(50)로 올라가 `🏠 장소`(4)를 덮는다.
  4) 전역 단일 활성 레이어 — 새 창을 열면 먼저 열린 창은 닫히고, 열린 창은 뒤 HUD 를 백드롭으로 가린다.
  5) 친구 창 — 닉네임 등록 · 내 친구 · 지금 접속 중 · 받은 초대 · 🔕 잠금 · 받은 초대 최상위 팝업.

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
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8334
OUT = sys.argv[3] if len(sys.argv) > 3 else "/workspace/downloads/taerin-v354"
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
  window.__friendCalls = [];
}
"""

# 친구 서버 대신 돌려줄 상태 — 검사 중에는 실제 서버에 닿지 않습니다.
FRIEND_STATE = {
    "ok": True,
    "me": "검증",
    "locked": False,
    "friends": [
        {"nickname": "친구", "online": True, "where": "방 AB34", "last_seen_sec": 4},
        {"nickname": "지나", "online": False, "where": "", "last_seen_sec": -1},
    ],
    "online": [
        {"nickname": "친구", "where": "방 AB34", "last_seen_sec": 4, "friend": True, "me": False},
        {"nickname": "낯선이", "where": "마을", "last_seen_sec": 9, "friend": False, "me": False},
    ],
    "invites": [],
    "cooldown_sec": 30,
}

INVITE_STATE = {
    **FRIEND_STATE,
    "invites": [
        {"id": "i_test", "from": "친구", "code": "AB34", "kind": "room", "at": 1, "age_sec": 3}
    ],
}

SNAP = """
() => {
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1),
             right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1) };
  };
  const q = (sel) => box(document.querySelector(sel));
  const z = (sel) => {
    const el = document.querySelector(sel);
    return el ? Number(getComputedStyle(el).zIndex) || 0 : 0;
  };
  return {
    vw: window.innerWidth,
    vh: window.innerHeight,
    exit: q(".taerin-exit"),
    menuToggle: q(".taerin-world-menu-toggle"),
    toolness: q(".taerin-world-corner.is-right"),
    speed: q(".taerin-world-speed"),
    sound: q(".taerin-world-bar.is-tools .taerin-glass-btn"),
    toolsBar: q(".taerin-world-bar.is-tools"),
    miniToggle: q(".taerin-world-mini-toggle"),
    weather: q(".taerin-weather-badge"),
    weatherWrap: q(".taerin-weather"),
    defense: q(".taerin-world-defense"),
    dockToggle: q(".taerin-world-dock-toggle"),
    dock: q(".taerin-world-dock"),
    chat: q(".taerin-world-chatbar"),
    chips: q(".taerin-world-chat-chips"),
    stick: q(".taerin-world-stick-base"),
    stickWrap: q(".taerin-world-stick"),
    menu: q(".taerin-world-menu"),
    invite: q(".taerin-invite"),
    friendsBox: q(".taerin-friends"),
    friendRows: [...document.querySelectorAll(".taerin-friends-list li")].map((el) => ({
      text: (el.textContent || "").trim().slice(0, 40),
      box: box(el),
    })),
    incoming: q(".taerin-invite-pop"),
    incomingWrap: q(".taerin-invite-pop-wrap"),
    zChat: z(".taerin-world-chatbar"),
    zDockToggle: z(".taerin-world-dock-toggle"),
    zSheetWrap: z(".taerin-world-menu-wrap, .taerin-world-sheet-wrap"),
    zTop: z(".taerin-world-top"),
    zWeather: z(".taerin-weather"),
    zIncoming: z(".taerin-invite-pop-wrap"),
    dockOpen: Boolean(document.querySelector(".taerin-world-dock")),
    menuOpen: Boolean(document.querySelector(".taerin-world-menu")),
    miniOpen: Boolean(document.querySelector(".taerin-world-minimap")),
    chatOpen: Boolean(document.querySelector(".taerin-world-chat-chips")),
    inviteOpen: Boolean(document.querySelector(".taerin-invite")),
    version: document.querySelector(".taerin-version-badge")?.textContent ?? null,
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
}
"""


def tap(page, selector: str, tries: int = 4, timeout: int = 6000) -> bool:
    for _ in range(tries):
        try:
            page.locator(selector).first.click(timeout=timeout)
            return True
        except Exception:
            page.wait_for_timeout(350)
    return False


def ensure_world(page, attempts: int = 3) -> bool:
    for _ in range(attempts):
        if page.evaluate("() => Boolean(document.querySelector('.taerin-world'))"):
            return True
        page.reload(wait_until="domcontentloaded")
        page.wait_for_timeout(4000)
    return False


def overlap(a, b) -> float:
    if not a or not b:
        return 0.0
    ox = min(a["right"], b["right"]) - max(a["x"], b["x"])
    oy = min(a["bottom"], b["bottom"]) - max(a["y"], b["y"])
    return round(ox * oy, 1) if ox > 0 and oy > 0 else 0.0


def inside(box, vw: float) -> bool:
    return bool(box) and box["x"] >= -0.5 and box["right"] <= vw + 0.5


def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)

    class Quiet(socketserver.TCPServer):
        allow_reuse_address = True

    httpd = Quiet(("127.0.0.1", PORT), handler)
    httpd.RequestHandlerClass.log_message = lambda *a, **k: None
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]


def main() -> int:
    httpd = serve()
    problems: list[str] = []
    report: dict = {}

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=LAUNCH)

        for width, height in ((320, 720), (390, 844), (1280, 800)):
            label = f"world-{width}"
            print(f"... {label}", flush=True)
            context = browser.new_context(viewport={"width": width, "height": height})
            page = context.new_page()
            errors: list[str] = []
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: errors.append(str(e)))

            def friends_route(route, request):
                url = request.url
                page.evaluate(
                    "() => window.__friendCalls.push(%s)" % json.dumps(f"{request.method} {url.split('?')[0]}")
                )
                if "/invite" in url and request.method == "POST":
                    body = INVITE_STATE
                elif "/accept" in url:
                    body = {
                        **FRIEND_STATE,
                        "ok": True,
                        "invite": {"id": "i_test", "from": "친구", "code": "AB34", "kind": "room", "status": "accepted"},
                    }
                else:
                    body = FRIEND_STATE
                route.fulfill(status=200, content_type="application/json", body=json.dumps(body))

            page.route("**/api/taerin/friends**", friends_route)
            page.add_init_script(f"({SEED})();")
            page.goto(f"http://127.0.0.1:{PORT}/#/taerin", wait_until="load")
            page.wait_for_timeout(5200)
            ensure_world(page)
            found = page.evaluate(SNAP)
            found["errors"] = errors[:4]
            report[label] = found
            if width in (390, 1280):
                page.screenshot(path=f"{OUT}/{label}-idle.png")

            if found["overflowX"] != 0:
                problems.append(f"{label}: 가로 넘침 {found['overflowX']}")

            # --- ① 맨 윗줄: ☀️ 날씨가 ← 나가기와 같은 높이
            for name in ("exit", "toolsBar", "speed", "sound", "weather", "defense", "dockToggle", "chat", "stickWrap"):
                if not found[name]:
                    problems.append(f"{label}: {name} 없음")
                elif not inside(found[name], found["vw"]):
                    problems.append(f"{label}: {name} 화면 밖 {found[name]}")
            if found["exit"] and found["weather"]:
                gap = found["weather"]["y"] - found["exit"]["y"]
                if abs(gap) > 4:
                    problems.append(
                        f"{label}: 날씨가 나가기와 같은 높이가 아님 ({found['weather']['y']} vs {found['exit']['y']})"
                    )
                if overlap(found["weather"], found["exit"]):
                    problems.append(f"{label}: 날씨가 ← 나가기와 겹침")
            if found["weather"] and found["defense"]:
                gap = found["defense"]["y"] - found["weather"]["bottom"]
                if not (4 <= gap <= 16):
                    problems.append(f"{label}: 날씨→습격 텀이 {gap}px (6~14px 이어야 함)")
                if overlap(found["weather"], found["defense"]):
                    problems.append(f"{label}: 날씨와 습격 배지 겹침")
                for name in ("menuToggle", "speed", "sound", "miniToggle"):
                    if overlap(found["defense"], found[name]):
                        problems.append(f"{label}: 습격 배지가 {name} 와 겹침")
                    if overlap(found["weather"], found[name]):
                        problems.append(f"{label}: 날씨가 {name} 와 겹침")

            # --- ② 걷기 속도·소리 알약 = 나가기와 같은 높이
            if found["exit"] and found["toolsBar"]:
                diff = abs(found["toolsBar"]["h"] - found["exit"]["h"])
                if diff > 2:
                    problems.append(
                        f"{label}: 도구 알약 높이 {found['toolsBar']['h']} ≠ 나가기 {found['exit']['h']}"
                    )
                if abs(found["toolsBar"]["y"] - found["exit"]["y"]) > 4:
                    problems.append(f"{label}: 도구 알약이 나가기와 다른 줄")
                for name in ("speed", "sound"):
                    item = found[name]
                    if item and (
                        item["y"] < found["toolsBar"]["y"] - 0.5
                        or item["bottom"] > found["toolsBar"]["bottom"] + 0.5
                    ):
                        problems.append(f"{label}: {name} 가 도구 알약 밖")
                if found["speed"] and found["sound"] and abs(found["speed"]["h"] - found["sound"]["h"]) > 6:
                    problems.append(f"{label}: 걷기 속도/소리 높이가 서로 다름")

            # --- ③ 🏠 장소 ▾ 는 채팅창 위 왼쪽
            narrow = width < 720
            if found["chat"] and found["dockToggle"]:
                if narrow and found["dockToggle"]["x"] > 14:
                    problems.append(f"{label}: 장소 토글이 왼쪽이 아님 x={found['dockToggle']['x']}")
                if abs(found["dockToggle"]["x"] - found["chat"]["x"]) > 1.5:
                    problems.append(
                        f"{label}: 장소 토글 x={found['dockToggle']['x']} ≠ 채팅창 x={found['chat']['x']}"
                    )
                if overlap(found["chat"], found["dockToggle"]):
                    problems.append(f"{label}: 채팅창과 장소 토글 겹침")

            # --- ④ 조이스틱은 왼쪽 아래 · 88px · 장소 토글/채팅창과 겹침 0
            if found["stick"]:
                if narrow and found["stick"]["x"] > 14:
                    problems.append(f"{label}: 조이스틱이 왼쪽이 아님 x={found['stick']['x']}")
                elif found["chat"] and found["stick"]["x"] > found["chat"]["x"] + 20:
                    problems.append(f"{label}: 조이스틱이 채팅창 왼쪽보다 20px 넘게 안쪽 x={found['stick']['x']}")
                if abs(found["stick"]["w"] - 88) > 1.5:
                    problems.append(f"{label}: 조이스틱 지름 {found['stick']['w']} (88 이어야 함)")
                for name in ("chat", "dockToggle"):
                    if overlap(found["stickWrap"], found[name]):
                        problems.append(f"{label}: 조이스틱이 {name} 와 겹침")

            # --- ⑤ 😊 스마일을 펼치면 채팅창이 장소 버튼을 덮는다
            tap(page, ".taerin-world-chat-more")
            page.wait_for_timeout(320)
            smile = page.evaluate(SNAP)
            report[f"{label}-smile"] = {
                "chips": smile["chips"],
                "toggle": smile["dockToggle"],
                "zChat": smile["zChat"],
                "zDock": smile["zDockToggle"],
            }
            if width in (390, 1280):
                page.screenshot(path=f"{OUT}/{label}-smile.png")
            if not smile["chatOpen"]:
                problems.append(f"{label}: 😊 를 눌러도 동작 칩이 안 펼쳐짐")
            else:
                if smile["zChat"] <= smile["zDockToggle"]:
                    problems.append(
                        f"{label}: 스마일 펼침 z {smile['zChat']} ≤ 장소 버튼 {smile['zDockToggle']}"
                    )
                if smile["chips"] and smile["dockToggle"] and overlap(smile["chips"], smile["dockToggle"]):
                    point = {
                        "x": max(smile["chips"]["x"], smile["dockToggle"]["x"]) + 4,
                        "y": max(smile["chips"]["y"], smile["dockToggle"]["y"]) + 4,
                    }
                    on_top = page.evaluate(
                        "([x, y]) => { const el = document.elementFromPoint(x, y); "
                        "return el ? (el.closest('.taerin-world-chatbar') ? 'chat' : "
                        "(el.closest('.taerin-world-dock-toggle') ? 'dock' : el.className || el.tagName)) : 'none'; }",
                        [point["x"], point["y"]],
                    )
                    report[f"{label}-smile"]["onTop"] = on_top
                    if on_top == "dock":
                        problems.append(f"{label}: 겹친 자리에서 🏠 장소 버튼이 위에 있음")
            tap(page, ".taerin-world-chat-more")
            page.wait_for_timeout(260)

            # --- ⑥ 단일 레이어: 독 → 메뉴(독 자동 닫힘), 메뉴 → Esc
            tap(page, ".taerin-world-dock-toggle")
            page.wait_for_timeout(360)
            dock = page.evaluate(SNAP)
            report[f"{label}-dock"] = {"dock": dock["dock"], "toggle": dock["dockToggle"], "stick": dock["stickWrap"]}
            if width in (390, 1280):
                page.screenshot(path=f"{OUT}/{label}-dock.png")
            if not dock["dockOpen"]:
                problems.append(f"{label}: 장소 토글을 눌러도 독이 안 펼쳐짐")
            else:
                if dock["dock"]["bottom"] > dock["dockToggle"]["y"] + 0.5:
                    problems.append(f"{label}: 독이 장소 토글 위가 아님")
                for name in ("chat", "dockToggle"):
                    if overlap(dock["dock"], dock[name]):
                        problems.append(f"{label}: 독이 {name} 와 겹침")
                if overlap(dock["dock"], dock["stickWrap"]):
                    problems.append(f"{label}: 조이스틱이 펼친 독과 겹침")

            tap(page, ".taerin-world-menu-toggle")
            page.wait_for_timeout(360)
            menu = page.evaluate(SNAP)
            report[f"{label}-menu"] = {"menu": menu["menu"], "dockOpen": menu["dockOpen"], "zSheet": menu["zSheetWrap"], "zTop": menu["zTop"]}
            if width in (390, 1280):
                page.screenshot(path=f"{OUT}/{label}-menu.png")
            if not menu["menuOpen"]:
                problems.append(f"{label}: ☰ ▾ 를 눌러도 메뉴가 안 열림")
            if menu["dockOpen"]:
                problems.append(f"{label}: 메뉴를 열었는데 장소 독이 그대로 열려 있음(단일 레이어 위반)")
            if menu["zSheetWrap"] <= 42:
                problems.append(f"{label}: 모달 z({menu['zSheetWrap']}) 가 상단 바(42)보다 낮음")
            if menu["menu"] and menu["dockToggle"] and overlap(menu["menu"], menu["dockToggle"]):
                problems.append(f"{label}: 메뉴 창이 장소 버튼과 겹침")
            page.keyboard.press("Escape")
            page.wait_for_timeout(220)

            # --- ⑦ 친구 초대 창 — 5요소 + 뒤 HUD 가 백드롭에 가림
            tap(page, ".taerin-world-menu-toggle")
            page.wait_for_timeout(300)
            tap(page, ".taerin-world-menu-item:nth-of-type(5)")
            page.wait_for_timeout(500)
            if not page.evaluate("() => Boolean(document.querySelector('.taerin-invite'))"):
                # 메뉴 항목 순서가 달라졌으면 글자로 다시 찾습니다
                page.keyboard.press("Escape")
                page.wait_for_timeout(200)
                tap(page, ".taerin-world-menu-toggle")
                page.wait_for_timeout(250)
                try:
                    page.get_by_text("친구 초대 방").first.click(timeout=4000)
                except Exception:
                    problems.append(f"{label}: 메뉴에서 '친구 초대 방' 을 열지 못함")
                page.wait_for_timeout(500)
            invite = page.evaluate(SNAP)
            report[f"{label}-invite"] = {
                "invite": invite["invite"],
                "friends": invite["friendsBox"],
                "rows": invite["friendRows"],
                "zSheet": invite["zSheetWrap"],
                "zDock": invite["zDockToggle"],
            }
            if width in (390, 1280):
                page.screenshot(path=f"{OUT}/{label}-friends.png")
                page.locator(".taerin-invite").screenshot(path=f"{OUT}/{label}-friends-card.png")
            if not invite["inviteOpen"]:
                problems.append(f"{label}: 친구 초대 창이 안 열림")
            else:
                if not invite["friendsBox"]:
                    problems.append(f"{label}: 친구 영역(.taerin-friends) 없음")
                rows = " ".join(row["text"] for row in invite["friendRows"])
                for need in ("친구", "지나", "낯선이"):
                    if need not in rows:
                        problems.append(f"{label}: 친구 창에 '{need}' 없음")
                if "방 초대" not in rows and "초대" not in rows:
                    problems.append(f"{label}: 친구 창에 [초대] 버튼 없음")
                if not page.evaluate("() => Boolean(document.querySelector('.taerin-friends-lock-btn'))"):
                    problems.append(f"{label}: 🔕 초대 안 받기 토글 없음")
                if not page.evaluate("() => Boolean(document.querySelector('.taerin-friends-add input'))"):
                    problems.append(f"{label}: 닉네임 등록 입력란 없음")
                if invite["zSheetWrap"] <= invite["zDockToggle"]:
                    problems.append(f"{label}: 모달 z 가 장소 버튼보다 낮음")
                if invite["dockToggle"]:
                    on_top = page.evaluate(
                        "([x, y]) => { const el = document.elementFromPoint(x, y); "
                        "return el ? (el.closest('.taerin-invite') ? 'modal' : "
                        "(el.closest('.taerin-world-sheet-wrap') ? 'backdrop' : "
                        "(el.closest('.taerin-world-dock-toggle') ? 'dock' : 'other'))) : 'none'; }",
                        [invite["dockToggle"]["x"] + invite["dockToggle"]["w"] / 2, invite["dockToggle"]["y"] + 6],
                    )
                    report[f"{label}-invite"]["dockOnTop"] = on_top
                    if on_top == "dock":
                        problems.append(f"{label}: 모달이 열렸는데 장소 버튼이 위에 보임")
                # 친구 초대 보내기 → 서버 호출 기록
                invited = False
                for button in page.locator(".taerin-friends-list li button.is-invite").all():
                    if button.is_enabled():
                        button.click()
                        invited = True
                        break
                page.wait_for_timeout(600)
                calls = page.evaluate("() => window.__friendCalls.slice()")
                report[f"{label}-invite"]["calls"] = calls
                if invited and not any("/invite" in call for call in calls):
                    problems.append(f"{label}: [방 초대] 를 눌러도 서버 /invite 호출이 없음")
            page.keyboard.press("Escape")
            page.wait_for_timeout(220)
            if page.evaluate("() => Boolean(document.querySelector('.taerin-invite'))"):
                problems.append(f"{label}: Esc 로 친구 창이 안 닫힘")

            # --- ⑧ 받은 초대 팝업 — 최상위(70) · [바로 들어가기]/[거절]
            page.unroute("**/api/taerin/friends**")
            page.route(
                "**/api/taerin/friends**",
                lambda route, request: route.fulfill(
                    status=200,
                    content_type="application/json",
                    body=json.dumps(INVITE_STATE),
                ),
            )
            page.reload(wait_until="load")
            page.wait_for_timeout(4800)
            ensure_world(page)
            for _ in range(20):
                if page.evaluate("() => Boolean(document.querySelector('.taerin-invite-pop-wrap'))"):
                    break
                page.wait_for_timeout(400)
            pop = page.evaluate(SNAP)
            report[f"{label}-incoming"] = {
                "incoming": pop["incoming"],
                "zIncoming": pop["zIncoming"],
                "zTop": pop["zTop"],
            }
            if width in (390, 1280):
                page.screenshot(path=f"{OUT}/{label}-incoming.png")
            if not pop["incoming"]:
                problems.append(f"{label}: 받은 초대 팝업이 안 떴어요")
            else:
                if pop["zIncoming"] <= max(pop["zSheetWrap"], pop["zTop"]):
                    problems.append(f"{label}: 받은 초대 z({pop['zIncoming']}) 가 최상위가 아님")
                if pop["incoming"]["x"] < 0 or pop["incoming"]["right"] > pop["vw"] + 0.5:
                    problems.append(f"{label}: 받은 초대 카드가 화면 밖")
                text = page.evaluate("() => document.querySelector('.taerin-invite-pop')?.textContent ?? ''")
                for need in ("친구", "초대", "바로 들어가기", "거절", "초대 안 받기"):
                    if need not in text:
                        problems.append(f"{label}: 받은 초대 팝업에 '{need}' 없음")
            context.close()

        # ---------- ⑨ 내 집 · 외곽 필드 — 조이스틱도 왼쪽 아래 고정 (v3.5.4) ----------
        for width, height in ((390, 844), (1280, 800)):
            for route_name, url, selector in (
                ("home", f"http://127.0.0.1:{PORT}/#/taerin-home", ".taerin-home-3d-joy"),
                ("field", f"http://127.0.0.1:{PORT}/#/taerin-field?zone=forest&target=node:forest-oak", ".taerin-field-stick"),
            ):
                label = f"{route_name}-{width}"
                context = browser.new_context(viewport={"width": width, "height": height})
                page = context.new_page()
                page.add_init_script(f"({SEED})();")
                page.goto(url, wait_until="load")
                page.wait_for_timeout(6000)
                box = page.evaluate(
                    "(sel) => { const el = document.querySelector(sel); if (!el) return null;"
                    " const r = el.getBoundingClientRect();"
                    " return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), right: +r.right.toFixed(1) }; }",
                    selector,
                )
                report[label] = {"stick": box}
                if width in (390, 1280):
                    page.screenshot(path=f"{OUT}/{label}.png")
                if not box:
                    problems.append(f"{label}: 조이스틱 없음")
                else:
                    # 내 집은 카드 안쪽 여백(약 13px)만큼 더 들어가므로 30px 까지 허용
                    if width < 720 and box["x"] > 30:
                        problems.append(f"{label}: 조이스틱이 왼쪽이 아님 x={box['x']}")
                    if box["x"] + box["w"] / 2 > width / 2:
                        problems.append(f"{label}: 조이스틱이 화면 오른쪽 절반에 있음")
                    if abs(box["w"] - 88) > 1.5:
                        problems.append(f"{label}: 조이스틱 지름 {box['w']} (88 이어야 함)")
                context.close()

        browser.close()

    httpd.shutdown()

    with open(f"{OUT}/report.json", "w", encoding="utf-8") as handle:
        json.dump({"ok": not problems, "problems": problems, "report": report}, handle, ensure_ascii=False, indent=2)

    for label, data in report.items():
        if label.startswith("world") and "-" not in label:
            print(
                f"== {label} exit={data['exit']} tools={data['toolsBar']} weather={data['weather']} "
                f"badge={data['defense']} toggle={data['dockToggle']} stick={data['stick']} v={data['version']}"
            )
    print(json.dumps({"ok": not problems, "problems": problems[:30]}, ensure_ascii=False, indent=2))
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
