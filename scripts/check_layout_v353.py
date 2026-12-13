"""v3.5.3 화면 배치 검사 — 실제 헤드리스 크롬으로 좌표를 재서 확인합니다.

python3 scripts/check_layout_v353.py [dist경로] [포트] [스크린샷경로]

2026-12-13 사용자 확정 배치
  1) 상단 — 평상시 네 개만, 한 줄:
       왼쪽: `← 나가기` + 바로 아래 `☰ ▾`      오른쪽: `🚶 걷기 속도` + `🔊 소리`
       (그 아래 오른쪽에 작은 `🗺️ 미니맵 ▾` 알약 — 지도는 접힘)
  2) 가운데 배지 — `☀️ 날씨/시간` 이 맨 위, 그 **아래** `⚔️ 다음 습격까지/습격 중!`
  3) 하단 — 맨 아래는 💬 채팅 입력창, 그 위에 `🏠 장소 ▾` 토글,
       누르면 5칸 독이 펼쳐지고 조이스틱이 그만큼 위로 올라가 겹치지 않음.
  4) `☰ ▾` 를 누르면 어두운 백드롭 위로 2열 메뉴 창(⭐별·2D·버전·초대·방명록·안내·
       리그·통계·관리실)이 펼쳐지고, ✕/다시 ☰ ▾/Esc/바깥 누르기로 닫힘.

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

from playwright.sync_api import sync_playwright

ROOT = sys.argv[1] if len(sys.argv) > 1 else "/workspace/behavior-mbti-game/dist"
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8333
OUT = sys.argv[3] if len(sys.argv) > 3 else "/workspace/downloads/taerin-v353"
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
  sessionStorage.setItem("taerin:field:pos:forest", JSON.stringify({ x: -7, z: -2.1 }));
}
"""

WORLD_SNAP = """
() => {
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1),
             right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1) };
  };
  const q = (sel) => box(document.querySelector(sel));
  const left = document.querySelector(".taerin-world-corner.is-left");
  const right = document.querySelector(".taerin-world-corner.is-right");
  return {
    vw: window.innerWidth,
    vh: window.innerHeight,
    top: q(".taerin-world-top"),
    exit: q(".taerin-exit"),
    menuToggle: q(".taerin-world-menu-toggle"),
    leftCorner: box(left),
    rightCorner: box(right),
    speed: q(".taerin-world-speed"),
    sound: q(".taerin-world-bar.is-tools .taerin-glass-btn"),
    toolsBar: q(".taerin-world-bar.is-tools"),
    miniToggle: q(".taerin-world-mini-toggle"),
    minimap: q(".taerin-world-minimap"),
    weather: q(".taerin-weather-badge"),
    defense: q(".taerin-world-defense"),
    menu: q(".taerin-world-menu"),
    menuWrap: q(".taerin-world-menu-wrap"),
    menuItems: [...document.querySelectorAll(".taerin-world-menu-item")].map((el) => ({
      text: (el.textContent || "").trim().slice(0, 16),
      box: box(el),
    })),
    menuCols: [...new Set([...document.querySelectorAll(".taerin-world-menu-item")].map(
      (el) => Math.round(el.getBoundingClientRect().x)))].sort((a, b) => a - b),
    version: (document.querySelector(".taerin-world-menu .taerin-version-badge")
      || document.querySelector(".taerin-version-badge"))?.textContent ?? null,
    topButtons: [...document.querySelectorAll(".taerin-world-top button, .taerin-world-top a")]
      .map((el) => ({ text: (el.textContent || "").trim().slice(0, 10), box: box(el) })),
    dockToggle: q(".taerin-world-dock-toggle"),
    dock: q(".taerin-world-dock"),
    chat: q(".taerin-world-chatbar"),
    stick: q(".taerin-world-stick-base"),
    attack: q(".taerin-world-attack"),
    hudWeatherSlot: getComputedStyle(document.querySelector(".taerin-world")).getPropertyValue("--tw-hud-weather").trim(),
    hudBadgeSlot: getComputedStyle(document.querySelector(".taerin-world")).getPropertyValue("--tw-hud-badge").trim(),
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
}
"""

FIELD_SNAP = """
() => {
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1),
             right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1) };
  };
  return {
    vw: window.innerWidth,
    vh: window.innerHeight,
    version: document.querySelector(".taerin-version-badge")?.textContent ?? null,
    stick: box(document.querySelector(".taerin-field-stick-base")),
    action: box(document.querySelector(".taerin-field-action")),
    vitals: box(document.querySelector(".taerin-vitals")),
    bag: box(document.querySelector(".taerin-field-side.is-left .taerin-field-tool")),
    book: box(document.querySelector(".taerin-field-actions .taerin-field-tool")),
    target: box(document.querySelector(".taerin-field-target")),
    top: box(document.querySelector(".taerin-field-top")),
    zone: document.querySelector(".taerin-field")?.getAttribute("data-zone") ?? null,
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
}
"""

HOME_SNAP = """
() => {
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1),
             right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1) };
  };
  return {
    vw: window.innerWidth,
    version: document.querySelector(".taerin-version-badge")?.textContent ?? null,
    joy: box(document.querySelector(".taerin-home-3d-joy")),
    hint: box(document.querySelector(".taerin-home-3d-hint")),
    overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
}
"""


BATTLE_SNAP = """
() => {
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1),
             right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1),
             text: (el.textContent || "").trim().slice(0, 30) };
  };
  return {
    vw: window.innerWidth,
    vh: window.innerHeight,
    stick: box(document.querySelector(".taerin-world-stick-base")),
    attack: box(document.querySelector(".taerin-world-attack")),
    vitals: box(document.querySelector(".taerin-vitals")),
    chat: box(document.querySelector(".taerin-world-chatbar")),
    dockToggle: box(document.querySelector(".taerin-world-dock-toggle")),
  };
}
"""


def tap(page, selector: str, tries: int = 4, timeout: int = 6000) -> bool:
    """누르기 — 3D 화면은 잠깐 멈칫할 때가 있어 몇 번 다시 시도합니다."""
    for _ in range(tries):
        try:
            page.locator(selector).first.click(timeout=timeout)
            return True
        except Exception:
            page.wait_for_timeout(400)
    return False


def ensure_world(page, attempts: int = 3) -> bool:
    """3D(WebGL)이 검은 화면·2D 폴백으로 떨어지면 한 번 더 열어 봅니다(검사 환경 흔들림 대비)."""
    for _ in range(attempts):
        if page.evaluate("() => Boolean(document.querySelector('.taerin-world'))"):
            return True
        page.reload(wait_until="domcontentloaded")
        page.wait_for_timeout(4200)
    return False


def wave_shift_ms() -> int:
    """다음 10분 칸 3초 전으로 시계를 옮깁니다(로드 3초 뒤 습격이 열림)."""
    now = time.time() * 1000
    period = 600_000
    anchor_ms = 1_767_193_200_000
    index = int((now - anchor_ms) // period)
    boundary = anchor_ms + (index + 1) * period
    return int(boundary - 3000 - now)


def overlap(a, b) -> float:
    if not a or not b:
        return 0.0
    ox = min(a["right"], b["right"]) - max(a["x"], b["x"])
    oy = min(a["bottom"], b["bottom"]) - max(a["y"], b["y"])
    return round(ox * oy, 1) if ox > 0 and oy > 0 else 0.0


def inside(box, vw) -> bool:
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


def run() -> int:
    httpd = serve()
    problems: list[str] = []
    report: dict = {}
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=LAUNCH)

        # ---------- 1) 마을 상단 · 메뉴 · 미니맵 · 하단 ----------
        for width, height in ((320, 720), (360, 800), (390, 844), (414, 896), (430, 932), (768, 1024), (1280, 800)):
            label = f"world-{width}"
            print(f"... {label} 시작", flush=True)
            context = browser.new_context(viewport={"width": width, "height": height})
            page = context.new_page()
            errors: list[str] = []
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.add_init_script(f"({SEED})();")
            page.goto(f"http://127.0.0.1:{PORT}/#/taerin", wait_until="load")
            page.wait_for_timeout(5200)
            ensure_world(page)

            found = page.evaluate(WORLD_SNAP)
            found["errors"] = errors[:4]
            report[label] = found
            if width in (390, 1280):
                page.screenshot(path=f"{OUT}/{label}-idle.png")

            if found["overflowX"] != 0:
                problems.append(f"{label}: 가로 넘침 {found['overflowX']}")

            # 평상시 상단은 네 개(+미니맵 알약) — 모두 화면 안
            for name in ("exit", "menuToggle", "speed", "sound", "miniToggle", "toolsBar", "leftCorner", "rightCorner"):
                if not found[name]:
                    problems.append(f"{label}: {name} 없음")
                elif not inside(found[name], found["vw"]):
                    problems.append(f"{label}: {name} 화면 밖 {found[name]}")

            # 한 줄: 왼쪽 칸·오른쪽 칸이 같은 줄에서 시작 (아래로 접히지 않음)
            if found["leftCorner"] and found["rightCorner"]:
                if abs(found["leftCorner"]["y"] - found["rightCorner"]["y"]) > 1.5:
                    problems.append(
                        f"{label}: 상단이 한 줄이 아님 left.y={found['leftCorner']['y']} right.y={found['rightCorner']['y']}"
                    )
                if overlap(found["leftCorner"], found["rightCorner"]):
                    problems.append(f"{label}: 왼쪽/오른쪽 칸 겹침")

            # 순서: 나가기 위, ☰ ▾ 바로 아래 (왼쪽) / 걷기 속도·소리 아래 미니맵 (오른쪽)
            if found["exit"] and found["menuToggle"]:
                if found["menuToggle"]["y"] < found["exit"]["bottom"] - 0.5:
                    problems.append(f"{label}: ☰ ▾ 가 나가기 아래가 아님")
                if overlap(found["exit"], found["menuToggle"]):
                    problems.append(f"{label}: 나가기와 ☰ ▾ 겹침")
            if found["toolsBar"] and found["miniToggle"]:
                if found["miniToggle"]["y"] < found["toolsBar"]["bottom"] - 0.5:
                    problems.append(f"{label}: 🗺️ 미니맵 알약이 걷기 속도·소리 아래가 아님")
                if overlap(found["toolsBar"], found["miniToggle"]):
                    problems.append(f"{label}: 미니맵 알약과 도구 알약 겹침")

            # 평상시 미니맵 카드는 접혀 있음
            if found["minimap"]:
                problems.append(f"{label}: 미니맵이 평상시에 펼쳐져 있음")

            # 가운데 배지 순서: 날씨가 위, 습격 타이머가 아래 · 상단 칸과 겹치지 않음
            if found["weather"] and found["defense"]:
                if found["weather"]["y"] > found["defense"]["y"]:
                    problems.append(
                        f"{label}: 날씨가 습격 타이머보다 아래 weather.y={found['weather']['y']} badge.y={found['defense']['y']}"
                    )
                if overlap(found["weather"], found["defense"]):
                    problems.append(f"{label}: 날씨와 습격 배지 겹침")
                for corner in ("leftCorner", "rightCorner"):
                    if overlap(found["weather"], found[corner]):
                        problems.append(f"{label}: 날씨가 {corner} 와 겹침")
                    if overlap(found["defense"], found[corner]):
                        problems.append(f"{label}: 습격 배지가 {corner} 와 겹침")

            # 하단: 맨 아래 채팅 → 그 위 장소 토글, 독은 접힘
            if not found["chat"] or not found["dockToggle"]:
                problems.append(f"{label}: 채팅창/장소 토글 없음")
            else:
                if found["chat"]["y"] < found["dockToggle"]["bottom"] - 0.5:
                    problems.append(
                        f"{label}: 채팅창이 장소 토글 아래가 아님 chat.y={found['chat']['y']} toggle.bottom={found['dockToggle']['bottom']}"
                    )
                if overlap(found["chat"], found["dockToggle"]):
                    problems.append(f"{label}: 채팅창과 장소 토글 겹침")
                if found["dock"]:
                    problems.append(f"{label}: 장소 독이 평상시에 펼쳐져 있음")
                if found["stick"] and overlap(found["stick"], found["chat"]):
                    problems.append(f"{label}: 조이스틱이 채팅창과 겹침")
                if found["stick"] and overlap(found["stick"], found["dockToggle"]):
                    problems.append(f"{label}: 조이스틱이 장소 토글과 겹침")

            # ------ 메뉴 펼치기 ------
            tap(page, ".taerin-world-menu-toggle")
            page.wait_for_timeout(420)
            menu = page.evaluate(WORLD_SNAP)
            report[f"{label}-menu"] = {
                "menu": menu["menu"],
                "wrap": menu["menuWrap"],
                "items": menu["menuItems"],
                "cols": menu["menuCols"],
                "version": menu["version"],
            }
            if width in (390, 1280):
                page.screenshot(path=f"{OUT}/{label}-menu.png")
            if not menu["menu"]:
                problems.append(f"{label}: ☰ ▾ 를 눌러도 메뉴가 안 열림")
            else:
                if not inside(menu["menu"], menu["vw"]):
                    problems.append(f"{label}: 메뉴 창 화면 밖 {menu['menu']}")
                if menu["menuWrap"] is None:
                    problems.append(f"{label}: 백드롭 없음")
                if menu["version"] != "v3.5.3":
                    problems.append(f"{label}: 메뉴 안 버전이 v3.5.3 이 아님 ({menu['version']})")
                labels = " ".join(item["text"] for item in menu["menuItems"])
                for need in ("내 별", "2D", "버전", "초대 링크", "방명록", "마을 안내", "왕관", "시점"):
                    if need not in labels:
                        problems.append(f"{label}: 메뉴에 '{need}' 없음")
                for need in ("방문자 통계", "마을 관리실"):
                    if need not in labels:
                        problems.append(f"{label}: 관리자 메뉴에 '{need}' 없음")
                if len(menu["menuCols"]) != 2:
                    problems.append(f"{label}: 메뉴가 2열이 아님 cols={menu['menuCols']}")
                for item in menu["menuItems"]:
                    if item["box"]["right"] > menu["vw"] + 0.5 or item["box"]["x"] < -0.5:
                        problems.append(f"{label}: 메뉴 항목 '{item['text']}' 화면 밖")
                # 상단 ☰ ▾ 는 메뉴 위에서도 눌린다
                if menu["menuToggle"] and overlap(menu["menuToggle"], menu["menu"]):
                    problems.append(f"{label}: 메뉴 창이 ☰ ▾ 를 가림")

            # Esc 로 닫기
            page.keyboard.press("Escape")
            page.wait_for_timeout(200)
            if page.evaluate("() => Boolean(document.querySelector('.taerin-world-menu'))"):
                problems.append(f"{label}: Esc 로 메뉴가 닫히지 않음")

            # 다시 ☰ ▾ 로 닫기
            tap(page, ".taerin-world-menu-toggle")
            page.wait_for_timeout(200)
            tap(page, ".taerin-world-menu-toggle")
            page.wait_for_timeout(220)
            if page.evaluate("() => Boolean(document.querySelector('.taerin-world-menu'))"):
                problems.append(f"{label}: ☰ ▾ 다시 누르기로 메뉴가 닫히지 않음")

            # 바깥(백드롭) 누르기로 닫기
            tap(page, ".taerin-world-menu-toggle")
            page.wait_for_timeout(200)
            page.mouse.click(6, height - 6)
            page.wait_for_timeout(260)
            if page.evaluate("() => Boolean(document.querySelector('.taerin-world-menu'))"):
                problems.append(f"{label}: 바깥 누르기로 메뉴가 닫히지 않음")

            # ------ 미니맵 3단계 ------
            tap(page, ".taerin-world-mini-toggle")
            page.wait_for_timeout(320)
            mini = page.evaluate(WORLD_SNAP)
            report[f"{label}-mini"] = {"minimap": mini["minimap"], "close": mini["miniToggle"], "chat": mini["chat"]}
            if width in (390, 1280):
                page.screenshot(path=f"{OUT}/{label}-mini.png")
            if not mini["minimap"]:
                problems.append(f"{label}: 🗺️ 미니맵을 눌러도 카드가 안 펼쳐짐")
            else:
                if not inside(mini["minimap"], mini["vw"]):
                    problems.append(f"{label}: 미니맵 카드 화면 밖 {mini['minimap']}")
                if not page.evaluate("() => Boolean(document.querySelector('.taerin-world-mini-close'))"):
                    problems.append(f"{label}: 미니맵 접기(✕) 단추 없음")
                if mini["chat"] and overlap(mini["minimap"], mini["chat"]):
                    problems.append(f"{label}: 미니맵이 채팅창과 겹침")
            tap(page, ".taerin-world-mini-toggle")
            page.wait_for_timeout(220)
            if page.evaluate("() => Boolean(document.querySelector('.taerin-world-minimap'))"):
                problems.append(f"{label}: 미니맵을 다시 눌러도 안 접힘")
            # 펼친 뒤 카드를 누르면 큰 지도
            tap(page, ".taerin-world-mini-toggle")
            page.wait_for_timeout(260)
            tap(page, ".taerin-world-minimap")
            page.wait_for_timeout(600)
            if not page.evaluate("() => Boolean(document.querySelector('.taerin-world-map-sheet'))"):
                problems.append(f"{label}: 미니맵 카드를 눌러도 큰 지도가 안 열림")
            if width in (390, 1280):
                page.screenshot(path=f"{OUT}/{label}-map.png")
            page.keyboard.press("Escape")
            page.wait_for_timeout(250)

            # ------ 하단: 장소 독 펼치기 ------
            tap(page, ".taerin-world-dock-toggle")
            page.wait_for_timeout(420)
            dock = page.evaluate(WORLD_SNAP)
            report[f"{label}-dock"] = {
                "dock": dock["dock"],
                "toggle": dock["dockToggle"],
                "chat": dock["chat"],
                "stick": dock["stick"],
            }
            if width in (390, 1280):
                page.screenshot(path=f"{OUT}/{label}-dock.png")
            if not dock["dock"]:
                problems.append(f"{label}: 장소 토글을 눌러도 독이 안 펼쳐짐")
            else:
                if dock["dock"]["bottom"] > dock["dockToggle"]["y"] + 0.5:
                    problems.append(f"{label}: 독이 장소 토글 위에 있지 않음")
                if overlap(dock["dock"], dock["chat"]):
                    problems.append(f"{label}: 독이 채팅창과 겹침")
                if overlap(dock["dock"], dock["dockToggle"]):
                    problems.append(f"{label}: 독이 장소 토글과 겹침")
                if dock["stick"] and overlap(dock["stick"], dock["dock"]):
                    problems.append(f"{label}: 조이스틱이 펼친 독과 겹침")
                if dock["stick"] and overlap(dock["stick"], dock["chat"]):
                    problems.append(f"{label}: 조이스틱이 채팅창과 겹침")
            tap(page, ".taerin-world-dock-toggle")
            page.wait_for_timeout(260)
            if page.evaluate("() => Boolean(document.querySelector('.taerin-world-dock'))"):
                problems.append(f"{label}: 장소 토글을 다시 눌러도 독이 안 접힘")
            context.close()

        # ---------- 1-b) 습격 중 — 좌우 대칭 조이스틱·휘두르기 + 가운데 HP 바 ----------
        for width, height in ((390, 844), (1280, 800)):
            label = f"battle-{width}"
            context = browser.new_context(viewport={"width": width, "height": height})
            page = context.new_page()
            page.route("**api.hancum.com**", lambda route: route.abort())
            page.add_init_script(f"({SEED})();")
            # 습격 시계는 **열 때마다** 다시 계산합니다(앞 화면 검사에 몇 분이 걸려 값이 낡지 않게)
            page.add_init_script(
                "(() => { const real = Date.now.bind(Date); const shift = %d; Date.now = () => real() + shift; })();"
                % wave_shift_ms()
            )
            page.goto(f"http://127.0.0.1:{PORT}/#/taerin", wait_until="domcontentloaded")
            page.wait_for_timeout(3500)
            ensure_world(page)
            # 습격이 열릴 때까지(최대 12초) 기다립니다
            for _ in range(24):
                if page.evaluate("() => Boolean(document.querySelector('.taerin-vitals'))"):
                    break
                page.wait_for_timeout(500)
            page.wait_for_timeout(700)  # 조이스틱 bottom 전환(0.22s)이 끝난 뒤 잽니다
            found = page.evaluate(BATTLE_SNAP)
            report[label] = found
            if width in (390, 1280):
                page.screenshot(path=f"{OUT}/{label}.png")
            stick, attack, vitals = found["stick"], found["attack"], found["vitals"]
            if not stick or not attack:
                problems.append(f"{label}: 습격 조이스틱/휘두르기 없음")
            else:
                if abs(stick["w"] - attack["w"]) > 1 or abs(stick["h"] - attack["h"]) > 1:
                    problems.append(
                        f"{label}: 조이스틱 {stick['w']}x{stick['h']} ≠ 휘두르기 {attack['w']}x{attack['h']}"
                    )
                if abs(stick["bottom"] - attack["bottom"]) > 1:
                    problems.append(
                        f"{label}: 바닥 높이 다름 조이스틱 {stick['bottom']} 휘두르기 {attack['bottom']}"
                    )
                # 좌우 대칭 여백
                if abs(stick["x"] - (found["vw"] - attack["right"])) > 1.5:
                    problems.append(f"{label}: 좌우 여백 비대칭 stick.x={stick['x']} right={found['vw'] - attack['right']}")
                if overlap(stick, attack):
                    problems.append(f"{label}: 조이스틱과 휘두르기 겹침")
            if not vitals:
                problems.append(f"{label}: 습격 중 내 HP 바 없음")
            else:
                center = vitals["x"] + vitals["w"] / 2
                if abs(center - found["vw"] / 2) > 2:
                    problems.append(f"{label}: HP 바가 가로 가운데가 아님 center={center} / {found['vw'] / 2}")
                for name in ("stick", "attack", "chat", "dockToggle"):
                    if overlap(vitals, found[name]):
                        problems.append(f"{label}: HP 바가 {name} 와 겹침")
                if found["chat"] and vitals["bottom"] > found["chat"]["y"] + 0.5:
                    problems.append(f"{label}: HP 바가 채팅창 위가 아님")
                if vitals["h"] < 36:
                    problems.append(f"{label}: HP 바가 너무 낮음 h={vitals['h']}")
            context.close()

        # ---------- 2) 외곽 필드 — 왼쪽 조이스틱 · 오른쪽 액션 (회귀) ----------
        for width, height in ((390, 844), (1280, 800)):
            label = f"field-{width}"
            context = browser.new_context(viewport={"width": width, "height": height})
            page = context.new_page()
            errors: list[str] = []
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.add_init_script(f"({SEED})();")
            page.goto(
                f"http://127.0.0.1:{PORT}/#/taerin-field?zone=forest&target=node:forest-oak&label=큰%20참나무",
                wait_until="load",
            )
            page.wait_for_timeout(5000)
            found = page.evaluate(FIELD_SNAP)
            found["errors"] = errors[:4]
            report[label] = found
            if width in (390, 1280):
                page.screenshot(path=f"{OUT}/{label}.png")
            stick, action = found["stick"], found["action"]
            if not stick or not action:
                problems.append(f"{label}: 조이스틱/액션 버튼 없음")
            else:
                if stick["x"] + stick["w"] / 2 > found["vw"] / 2:
                    problems.append(f"{label}: 조이스틱이 화면 오른쪽에 있음")
                if action["x"] + action["w"] / 2 < found["vw"] / 2:
                    problems.append(f"{label}: 액션 버튼이 화면 왼쪽에 있음")
                if overlap(stick, action):
                    problems.append(f"{label}: 조이스틱과 액션 버튼 겹침")
                if abs(stick["w"] - action["w"]) > 1 or abs(stick["h"] - action["h"]) > 1:
                    problems.append(
                        f"{label}: 조이스틱 {stick['w']}x{stick['h']} ≠ 액션 {action['w']}x{action['h']}"
                    )
                if abs(stick["bottom"] - action["bottom"]) > 1:
                    problems.append(f"{label}: 바닥 높이 다름 조이스틱 {stick['bottom']} 액션 {action['bottom']}")
                if abs(stick["x"] - (found["vw"] - action["right"])) > 1.5:
                    problems.append(f"{label}: 좌우 여백 비대칭")
            bag, book = found["bag"], found["book"]
            if not bag or not book:
                if "flat" not in page.url:
                    problems.append(f"{label}: 🎒 가방/📖 도감이 하단에 없음")
            else:
                if stick and bag["bottom"] > stick["y"] + 0.5:
                    problems.append(f"{label}: 🎒 가방이 조이스틱 위가 아님")
                if action and book["bottom"] > action["y"] + 0.5:
                    problems.append(f"{label}: 📖 도감이 공격 버튼 위가 아님")
                if bag["x"] + bag["w"] / 2 > found["vw"] / 2:
                    problems.append(f"{label}: 🎒 가방이 왼쪽이 아님")
                if book["x"] + book["w"] / 2 < found["vw"] / 2:
                    problems.append(f"{label}: 📖 도감이 오른쪽이 아님")
                for name, area in (("가방", bag), ("도감", book)):
                    if overlap(area, found["target"]):
                        problems.append(f"{label}: {name}이 타겟 배지와 겹침")
                    if overlap(area, found["vitals"]):
                        problems.append(f"{label}: {name}이 HP 바와 겹침")
                    if overlap(area, stick) or overlap(area, action):
                        problems.append(f"{label}: {name}이 조이스틱/공격 버튼과 겹침")
            if found["vitals"] and stick:
                center = found["vitals"]["x"] + found["vitals"]["w"] / 2
                if abs(center - found["vw"] / 2) > 2:
                    problems.append(f"{label}: 필드 HP 바가 가로 가운데가 아님 center={center}")
                if overlap(found["vitals"], stick) or overlap(found["vitals"], action):
                    problems.append(f"{label}: 필드 HP 바가 조이스틱/액션과 겹침")
            context.close()

        # ---------- 3) 내 집 3D 조이스틱 가운데 (회귀) ----------
        for width, height in ((390, 844), (1280, 800)):
            label = f"home-{width}"
            context = browser.new_context(viewport={"width": width, "height": height})
            page = context.new_page()
            page.add_init_script(f"({SEED})();")
            page.goto(f"http://127.0.0.1:{PORT}/#/taerin-home", wait_until="load")
            page.wait_for_timeout(6000)
            found = page.evaluate(HOME_SNAP)
            report[label] = found
            joy = found["joy"]
            if not joy:
                problems.append(f"{label}: 내 집 조이스틱 없음")
            else:
                center = joy["x"] + joy["w"] / 2
                if abs(center - found["vw"] / 2) > 2:
                    problems.append(f"{label}: 조이스틱 중심 {center} ≠ 가운데 {found['vw'] / 2}")
            context.close()

        browser.close()
    httpd.shutdown()

    with open(f"{OUT}/report.json", "w", encoding="utf-8") as handle:
        json.dump({"ok": not problems, "problems": problems, "report": report}, handle, ensure_ascii=False, indent=2)

    for label, data in report.items():
        if label.startswith("world") and "menu" not in label and "mini" not in label and "dock" not in label:
            print(
                f"== {label} exit={data['exit']} menu={data['menuToggle']} tools={data['toolsBar']} "
                f"weather={data['weather']} badge={data['defense']} chat={data['chat']} toggle={data['dockToggle']}"
            )
        elif label.endswith("-menu"):
            print(f"== {label} cols={data['cols']} version={data['version']} items={len(data['items'] or [])}")
        elif label.endswith("-dock"):
            print(f"== {label} dock={data['dock']} toggle={data['toggle']} stick={data['stick']}")
    print(json.dumps({"ok": not problems, "problems": problems[:25]}, ensure_ascii=False, indent=2))
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(run())
