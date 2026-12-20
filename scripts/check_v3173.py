"""🤝 v3.17.3 — **실기 확인** (390×844 · 2브라우저 · 로컬 사무실 서버 · 실제 크롬).

    python3 scripts/check_v3173.py

- 진짜 `office-server-v2` 를 `127.0.0.1:8399` 에 띄우고, 앱은 `VITE_TAERIN_API` 를 그 주소로
  잡아 `dist-e2e` 로 빌드해 씁니다(라이브에는 영향 없음).
- 확인하는 것
  ① 🐞 채팅 미리보기 바 — 장소 독을 펼쳐도 **겹치지 않고**(교차 면적 0), 3초 뒤 사라지며,
     상대가 보낸 말이 폴링으로 다시 와도 **깜빡이며 되살아나지 않는다**.
  ② ⚡ 채팅 도착 지연 ≤ 2초 · 파티 초대 팝업 지연 ≤ 2.5초.
  ③ 👥 친구 창 — 내 친구·지금 접속 중 두 목록 모두에 `🤝 파티 맺기`, `친구 채널로 가기`,
     `방 초대` 없음, 같은 파티면 `파티 중`·`파티 탈퇴`.
  ④ 🤝 파티 맺기 → 상대 [파티 들어가기] → 2명 · 마을·사냥터·채집에서도 파티 유지(서버 2명 active)
     → 파티 던전에서 안내 없이 바로 2명 인식·파티원 3D 확인.
  ⑤ 🌐 친구 채널로 가기 — 2채널에 있는 친구의 채널로 이동.
  ⑥ 데스크톱 1280×800 — 새로고침 후에도 저장해 둔 파티가 자동으로 되살아난다.
  ⑦ 콘솔 오류 0.
"""
from __future__ import annotations

import functools
import json
import os
import subprocess
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
GAME_DIR = "/workspace/behavior-mbti-game"
DIST = f"{GAME_DIR}/dist-e2e"
SERVER_DIR = "/workspace/office-server-v2"
SERVER_PORT = 8399
API = f"http://127.0.0.1:{SERVER_PORT}"
PORT = 8333
BASE = f"http://127.0.0.1:{PORT}/"
OUT = "/workspace/downloads/taerin-v3173/local"

PARTS_A = {
    "gender": "boy", "skin": "peach", "hair": "braid", "hairColor": "black", "eyes": "cat",
    "mouth": "pout", "outfit": "uniform", "outfitColor": "navy", "accessory": "halo",
    "face": "none", "back": "none", "hand": "none", "background": "sky",
}
PARTS_B = {
    "gender": "girl", "skin": "light", "hair": "twin", "hairColor": "pink", "eyes": "sparkle",
    "mouth": "smile", "outfit": "sailor", "outfitColor": "mint", "accessory": "cat-ears",
    "face": "none", "back": "none", "hand": "none", "background": "sky",
}

report: dict = {"checks": {}, "shots": [], "latency": {}}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report["checks"][name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:500]}"), flush=True)
    if not ok:
        problems.append(name)
    return ok


def api(method: str, path: str, body: dict | None = None, timeout: float = 8.0):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(
        f"{API}{path}", data=data, method=method,
        headers={"Content-Type": "application/json"} if data else {},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as response:
            return response.status, json.loads(response.read().decode("utf-8") or "null")
    except urllib.error.HTTPError as error:  # noqa: PERF203
        try:
            payload = json.loads(error.read().decode("utf-8") or "null")
        except Exception:  # noqa: BLE001
            payload = None
        return error.code, payload


def build_e2e() -> None:
    env = dict(
        os.environ,
        VITE_TAERIN_API=API,
        PATH=f"/workspace/.node/bin:{GAME_DIR}/node_modules/.bin:" + os.environ.get("PATH", ""),
    )
    subprocess.run(["vite", "build", "--outDir", "dist-e2e", "--emptyOutDir"], cwd=GAME_DIR, env=env, check=True)


def start_server() -> subprocess.Popen:
    env = dict(os.environ, PYTHONUNBUFFERED="1")
    process = subprocess.Popen(
        ["python3", "server.py", "--host", "127.0.0.1", "--port", str(SERVER_PORT), "--log-level", "warning"],
        cwd=SERVER_DIR, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT,
    )
    for _ in range(80):
        try:
            with urllib.request.urlopen(f"{API}/health", timeout=2) as response:
                if response.status == 200:
                    return process
        except Exception:  # noqa: BLE001
            time.sleep(0.5)
    process.terminate()
    raise RuntimeError("사무실 서버가 뜨지 않았습니다")


def serve_dist() -> None:
    handler = functools.partial(SimpleHTTPRequestHandler, directory=DIST)
    server = ThreadingHTTPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()


def seed(page, name: str, key: str, parts: dict) -> None:
    page.add_init_script(
        "localStorage.setItem('taerin:avatar:config', " + json.dumps(json.dumps({"version": 1, "parts": parts})) + ");"
        "localStorage.setItem('taerin:avatar:name', " + json.dumps(name) + ");"
        "localStorage.setItem('taerin:avatar:key', " + json.dumps(key) + ");"
        "localStorage.setItem('taerin:vrms:enabled','0');"
        "localStorage.setItem('taerin:world:speed','3');"
    )


def rect(page, selector: str):
    return page.evaluate(
        """(sel) => {
          const e = document.querySelector(sel);
          if (!e) return null;
          const r = e.getBoundingClientRect();
          return {x: r.x, y: r.y, width: r.width, height: r.height, top: r.top, bottom: r.bottom, left: r.left, right: r.right};
        }""",
        selector,
    )


def inter_area(a, b) -> float:
    if not a or not b:
        return -1.0
    x = max(0.0, min(a["right"], b["right"]) - max(a["left"], b["left"]))
    y = max(0.0, min(a["bottom"], b["bottom"]) - max(a["top"], b["top"]))
    return x * y


def send_chat(page, text: str) -> float:
    box = page.locator(".taerin-world-chat-form input")
    box.click()
    box.fill(text)
    # 제어 입력(React)이 글자를 받을 때까지 — 소프트웨어 렌더링이 느릴 때 80ms 로는
    # Enter 시점의 클로저가 옛 빈 글자를 볼 수 있습니다.
    page.wait_for_function(
        "(want) => { const e = document.querySelector('.taerin-world-chat-form input'); return Boolean(e && e.value === want); }",
        arg=text, timeout=4000,
    )
    page.wait_for_timeout(260)
    start = time.time()
    page.keyboard.press("Enter")
    return start


def blur(page) -> None:
    page.evaluate("() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }")


CHAT_PROBE = """() => {
  if (window.__chatProbe) return true;
  window.__chatProbe = true;
  window.__chatMarks = [];
  window.__peekAt = 0;
  const orig = window.fetch.bind(window);
  window.fetch = (...args) => {
    const url = String(args[0] && args[0].url ? args[0].url : args[0]);
    const p = orig(...args);
    if (url.includes('/world-chat/poll')) {
      p.then((res) => {
        try {
          res.clone().json().then((data) => {
            for (const m of (data && data.messages) || []) {
              if (String(m.text || '').includes('대장 어')) window.__chatMarks.push({ id: m.id, at: m.at, gotAt: Date.now() });
            }
          }).catch(() => undefined);
        } catch (e) { /* ignore */ }
      }).catch(() => undefined);
    }
    return p;
  };
  const obs = new MutationObserver(() => {
    const e = document.querySelector('.taerin-chat-peek');
    if (e && !window.__peekAt) window.__peekAt = Date.now();
  });
  obs.observe(document.body, { childList: true, subtree: true });
  return true;
}"""

INVITE_PROBE = """() => {
  if (window.__inviteProbe) return true;
  window.__inviteProbe = true;
  window.__inviteShownAt = 0;
  window.__inviteJumps = [];
  const orig = window.fetch.bind(window);
  window.fetch = (...args) => {
    const url = String(args[0] && args[0].url ? args[0].url : args[0]);
    const p = orig(...args);
    if (url.includes('/api/taerin/party/invites')) {
      p.then((res) => {
        try {
          res.clone().json().then((data) => {
            for (const inv of (data && data.invites) || []) {
              window.__inviteJumps.push({ id: inv.id, at: inv.at, gotAt: Date.now() });
            }
          }).catch(() => undefined);
        } catch (e) { /* ignore */ }
      }).catch(() => undefined);
    }
    return p;
  };
  const obs = new MutationObserver(() => {
    if (document.querySelector('.taerin-party-invite-wrap') && !window.__inviteShownAt) window.__inviteShownAt = Date.now();
  });
  obs.observe(document.body, { childList: true, subtree: true });
  return true;
}"""


def wait_room(page, room: str, timeout: int = 60000):
    page.wait_for_function(
        "(name) => Boolean(window.__taerinRoom && window.__taerinRoom().room === name)",
        arg=room, timeout=timeout,
    )


def wait_channel(page, channel: int, timeout: int = 15000):
    page.wait_for_function(
        "(n) => { const el = document.querySelector('.taerin-channel-pill'); return el && el.dataset.channel === String(n); }",
        arg=channel, timeout=timeout,
    )


def main() -> int:
    out = Path(OUT)
    out.mkdir(parents=True, exist_ok=True)
    print("▶ 빌드(dist-e2e, VITE_TAERIN_API=%s)" % API, flush=True)
    build_e2e()
    print("▶ 로컬 사무실 서버 시작", flush=True)
    server = start_server()
    serve_dist()
    stamp = str(int(time.time()))[-6:]
    name_a = f"검사A{stamp}"[:12]
    name_b = f"검사B{stamp}"[:12]
    key_a = f"qa-key-a{stamp}"
    key_b = f"qa-key-b{stamp}"

    def shot(page, name: str):
        path = out / f"{name}.png"
        page.screenshot(path=str(path))
        report["shots"].append(str(path))

    try:
        print(f"▶ 검사 계정 준비 — {name_a} / {name_b}", flush=True)
        status_a, body_a = api("POST", "/api/taerin/avatar/save", {"nickname": name_a, "key": key_a, "avatar": PARTS_A})
        status_b, body_b = api("POST", "/api/taerin/avatar/save", {"nickname": name_b, "key": key_b, "avatar": PARTS_B})
        check("avatars-created", status_a == 200 and status_b == 200, {"a": (status_a, body_a), "b": (status_b, body_b)})
        status_f, body_f = api("POST", "/api/taerin/friends", {"nickname": name_a, "key": key_a, "friend": name_b})
        check("friends-added", status_f == 200, (status_f, body_f))

        with sync_playwright() as play:
            browser = play.chromium.launch(args=LAUNCH)
            errors: list[str] = []
            mobile = {"width": 390, "height": 844}
            ctx_a = browser.new_context(viewport=mobile, device_scale_factor=2, is_mobile=True, has_touch=True)
            ctx_b = browser.new_context(viewport=mobile, device_scale_factor=2, is_mobile=True, has_touch=True)
            page_a = ctx_a.new_page()
            page_b = ctx_b.new_page()
            seed(page_a, name_a, key_a, PARTS_A)
            seed(page_b, name_b, key_b, PARTS_B)
            failures: list[str] = []
            external_console: list[str] = []

            def on_console(msg, who: str):
                if msg.type != "error":
                    return
                url = str((msg.location or {}).get("url", "") or "")
                text = f"{who}:{msg.text} @{url[:100]}"
                if url and not (url.startswith(BASE) or url.startswith(API)):
                    external_console.append(text)  # 광고 등 바깥 스크립트
                else:
                    errors.append(text)

            for page, who in ((page_a, "A"), (page_b, "B")):
                page.on("console", lambda msg, who=who: on_console(msg, who))
                page.on("pageerror", lambda err, who=who: errors.append(f"{who}:{err}"))
                page.on("response", lambda res, who=who: failures.append(f"{who}:{res.status} {res.url[:140]}") if res.status >= 400 else None)

            print("\n① 마을 입장 — 두 사람 모두 1채널", flush=True)
            page_a.goto(BASE + "#/taerin", wait_until="domcontentloaded")
            page_b.goto(BASE + "#/taerin", wait_until="domcontentloaded")
            page_a.wait_for_function("() => Boolean(window.__taerinPose)", timeout=90000)
            page_b.wait_for_function("() => Boolean(window.__taerinPose)", timeout=90000)
            wait_channel(page_a, 1, 30000)
            wait_channel(page_b, 1, 30000)
            check("village-loaded-390", rect(page_a, ".taerin-world") is not None and rect(page_a, ".taerin-world")["width"] <= 391)
            page_a.click(".taerin-world-menu-toggle")
            page_a.wait_for_selector(".taerin-version-badge", timeout=5000)
            check("version-badge-v3173", "v3.17.3" in page_a.inner_text(".taerin-version-badge"))
            page_a.click(".taerin-world-menu-close")
            page_a.wait_for_timeout(350)
            page_a.wait_for_timeout(1200)
            shot(page_a, "01-mobile-village")

            print("\n② 미리보기 바 — 장소 독을 펼쳐도 겹치지 않고, 3초 뒤 사라진다", flush=True)
            page_a.click(".taerin-world-dock-toggle")
            page_a.wait_for_selector(".taerin-world-dock", timeout=5000)
            page_a.wait_for_timeout(300)
            t_self = send_chat(page_a, "어")
            page_a.wait_for_selector(".taerin-chat-peek", timeout=5000)
            blur(page_a)
            page_a.wait_for_timeout(320)
            peek = rect(page_a, ".taerin-chat-peek")
            dock = rect(page_a, ".taerin-world-dock")
            toggle = rect(page_a, ".taerin-world-dock-toggle")
            peek_class = page_a.get_attribute(".taerin-chat-peek", "class") or ""
            check("peek-has-dock-open-class", "is-docked" in peek_class and "is-dock-open" in peek_class, peek_class)
            check("peek-dock-no-overlap", inter_area(peek, dock) == 0, {"peek": peek, "dock": dock, "area": inter_area(peek, dock)})
            check("peek-toggle-no-overlap", inter_area(peek, toggle) == 0, {"peek": peek, "toggle": toggle})
            check("peek-above-dock", bool(peek and dock and peek["bottom"] <= dock["top"] + 1), {"peek": peek, "dock": dock})
            shot(page_a, "02-mobile-peek-above-dock")
            page_a.wait_for_timeout(3300)
            check("own-peek-gone-after-3s", page_a.locator(".taerin-chat-peek").count() == 0)
            page_a.wait_for_timeout(1400)
            check("own-peek-stays-gone", page_a.locator(".taerin-chat-peek").count() == 0)
            page_a.click(".taerin-world-dock-toggle")
            page_a.wait_for_timeout(350)
            check("dock-closed", page_a.locator(".taerin-world-dock").count() == 0)

            print("\n③ 상대가 보낸 말 — 도착 지연 · 깜빡임 없이 한 번만 · 3초 뒤 사라짐", flush=True)
            page_a.evaluate(CHAT_PROBE)
            page_b.evaluate(INVITE_PROBE)
            page_a.evaluate("() => { window.__peekAt = 0; window.__chatMarks = []; }")
            t_send = send_chat(page_b, "대장 어")
            page_a.wait_for_selector(".taerin-chat-peek", timeout=5000)
            latency_ms = int((time.time() - t_send) * 1000)
            report["latency"]["chat_wall_ms"] = latency_ms
            chat_marks = page_a.evaluate("() => window.__chatMarks")
            peek_at = page_a.evaluate("() => window.__peekAt")
            server_to_ui = int(peek_at - chat_marks[0]["at"]) if chat_marks and peek_at else -1
            report["latency"]["chat_server_to_ui_ms"] = server_to_ui
            report["debug_chat"] = {
                "marks": chat_marks,
                "peekAt": peek_at,
                "pollsA": page_a.evaluate("() => performance.getEntriesByType('resource').filter(e => e.name.includes('world-chat/poll')).slice(-6).map(e => [Math.round(e.startTime), Math.round(e.duration)])"),
            }
            check("chat-latency-server-to-ui-under-1500", 0 <= server_to_ui <= 1500, server_to_ui)
            check("chat-latency-wall-under-3500", latency_ms <= 3500, latency_ms)
            peek_text = page_a.inner_text(".taerin-chat-peek")
            check("peek-shows-received", "대장 어" in peek_text and name_b in peek_text, peek_text)
            peek_root = rect(page_a, ".taerin-chat-peek")
            toggle_root = rect(page_a, ".taerin-world-dock-toggle")
            check("peek-above-toggle-when-closed", bool(peek_root and toggle_root and peek_root["bottom"] <= toggle_root["top"] + 1), {"peek": peek_root, "toggle": toggle_root})
            shot(page_a, "03-mobile-peek-received")
            blur(page_b)
            page_a.wait_for_timeout(3300)
            check("received-peek-gone-after-3s", page_a.locator(".taerin-chat-peek").count() == 0)
            # 폴링 3~4번이 지나도 되살아나지 않는다(예전 2초마다 깜빡임)
            page_a.wait_for_timeout(4300)
            re_peek = page_a.locator(".taerin-chat-peek").count()
            check("received-peek-no-flicker", re_peek == 0, re_peek)

            # 채팅 기록에 같은 말이 한 번만 남았는지(😊 동작 칩 펼치기 = 채팅 기록 열기)
            page_a.click(".taerin-world-chat-more")
            page_a.wait_for_timeout(400)
            log_items = page_a.locator(".taerin-world-chat-log li").all_inner_texts()
            same = [row for row in log_items if "대장 어" in row]
            check("chat-log-once", len(same) == 1, {"same": same, "count": len(log_items)})
            shot(page_a, "04-mobile-chat-open")
            page_a.click(".taerin-world-chat-more")
            page_a.wait_for_timeout(300)

            print("\n④ 친구 창 — 🤝 파티 맺기 · 친구 채널로 가기 · 방 초대 없음", flush=True)
            page_a.click(".taerin-world-friends-btn")
            page_a.wait_for_selector(".taerin-fw", timeout=5000)
            page_a.wait_for_timeout(400)
            check("friends-window-open", page_a.locator(".taerin-fw").count() == 1)
            row_text = page_a.inner_text(".taerin-fw-list[aria-label='내 친구']")
            check("friend-row-online", name_b in row_text and "온라인" not in row_text, row_text[:200])
            party_btns = page_a.locator(".taerin-fw button.is-party").all_inner_texts()
            check("party-buttons-both-lists", len([t for t in party_btns if "파티 맺기" in t]) >= 2, party_btns)
            channel_btns = page_a.locator(".taerin-fw button.is-channel").all_inner_texts()
            check("channel-button-label", any("친구 채널로 가기" in t for t in channel_btns), channel_btns)
            check("channel-button-enabled", page_a.locator(".taerin-fw button.is-channel").first.is_enabled())
            all_btn_text = page_a.evaluate("() => [...document.querySelectorAll('.taerin-fw button')].map(b => b.textContent.trim())")
            check("no-room-invite-label", not any("방 초대" in t for t in all_btn_text), all_btn_text)
            shot(page_a, "05-mobile-friends-window")

            print("\n⑤ [🤝 파티 맺기] → 상대 초대 팝업 → [파티 들어가기] → 2명", flush=True)
            page_b.evaluate("() => { window.__inviteShownAt = 0; window.__inviteJumps = []; }")
            t_party = time.time()
            page_a.locator(".taerin-fw button.is-party").first.click()
            page_b.wait_for_selector(".taerin-party-invite-wrap", timeout=6000)
            invite_ms = int((time.time() - t_party) * 1000)
            report["latency"]["party_invite_wall_ms"] = invite_ms
            jumps = page_b.evaluate("() => window.__inviteJumps")
            shown_at = page_b.evaluate("() => window.__inviteShownAt")
            invite_server_to_ui = int(shown_at - jumps[0]["at"]) if jumps and shown_at else -1
            report["latency"]["party_invite_server_to_ui_ms"] = invite_server_to_ui
            report["debug_party"] = {
                "jumps": jumps,
                "shownAt": shown_at,
                "netB": page_b.evaluate("() => performance.getEntriesByType('resource').filter(e => e.name.includes('/api/taerin/party/invites')).slice(-5).map(e => [Math.round(e.startTime), Math.round(e.duration)])"),
            }
            check("party-invite-latency-server-to-ui-under-1800", 0 <= invite_server_to_ui <= 1800, invite_server_to_ui)
            check("party-invite-latency-wall-under-6000", invite_ms <= 6000, invite_ms)
            invite_text = page_b.inner_text(".taerin-party-invite")
            check("party-invite-shows-sender", name_a in invite_text and "파티에 초대했어요" in invite_text, invite_text)
            shot(page_b, "06-mobile-party-invite-b")
            page_b.click(".taerin-party-invite-actions .is-primary")
            page_b.wait_for_selector(".taerin-party-notice", timeout=4000)
            shot(page_b, "08-mobile-party-joined-b")
            page_a.wait_for_selector(".taerin-fw-party", timeout=6000)
            page_a.wait_for_function(
                "() => { const e = document.querySelector('.taerin-fw-party'); return Boolean(e && e.textContent.includes('2/4명')); }",
                timeout=8000,
            )
            page_a.wait_for_timeout(200)
            banner = page_a.inner_text(".taerin-fw-party")
            check("party-banner-two-members", "2/4명" in banner and name_b in banner, banner)
            import re
            matched = re.search(r"[2-9A-Z]{6}", banner)
            code = matched.group(0) if matched else ""
            report["party_code"] = code
            check("party-code-shown", len(code) == 6, banner)
            page_a.wait_for_function(
                "() => { const e = document.querySelector(\".taerin-fw-list[aria-label='내 친구']\"); return Boolean(e && e.textContent.includes('파티 중')); }",
                timeout=5000,
            )
            page_a_row = page_a.inner_text(".taerin-fw-list[aria-label='내 친구']")
            check("friend-row-party-in", "파티 중" in page_a_row and "파티 탈퇴" in page_a_row, page_a_row[:300])
            shot(page_a, "07-mobile-friends-party-joined-a")
            page_b.wait_for_timeout(300)
            status_p, state_p = api("GET", f"/api/taerin/party/{code}?nickname={urllib.parse.quote(name_a)}&key={urllib.parse.quote(key_a)}")
            names_p = [m["nickname"] for m in (state_p or {}).get("members", [])]
            check("server-party-two-active", status_p == 200 and (state_p or {}).get("member_count") == 2 and set(names_p) == {name_a, name_b}, {"status": status_p, "names": names_p, "count": (state_p or {}).get("member_count")})

            print("\n⑥ [친구 채널로 가기] — 2채널에 있는 친구의 채널로 이동", flush=True)
            page_b.click(".taerin-channel-pill")
            page_b.wait_for_selector(".taerin-channel-sheet", timeout=5000)
            page_b.locator(".taerin-channel-row", has_text="2채널").first.click()
            wait_channel(page_b, 2, 12000)
            page_a.wait_for_timeout(1900)  # A 의 1.5초 친구 확인이 B 의 채널을 받을 때까지
            report["debug_channel_before"] = {
                "pillA": page_a.get_attribute(".taerin-channel-pill", "data-channel"),
                "seatA": page_a.evaluate("() => localStorage.getItem('taerin:channel:seat')"),
                "pillB": page_b.get_attribute(".taerin-channel-pill", "data-channel"),
                "failures": failures[-6:],
            }
            ch_btn = page_a.locator(".taerin-fw button.is-channel").first
            check("channel-button-now-enabled", ch_btn.is_enabled())
            ch_btn.click()
            wait_channel(page_a, 2, 10000)
            check("a-moved-to-friend-channel", page_a.get_attribute(".taerin-channel-pill", "data-channel") == "2")
            page_a.wait_for_timeout(450)
            toast_text = page_a.locator(".taerin-world-toast").all_inner_texts()
            check("channel-toast-names-friend", any("2채널로 갔어요" in t for t in toast_text), toast_text)
            page_a.wait_for_timeout(400)
            check("friends-window-closed-after-channel", page_a.locator(".taerin-fw").count() == 0)
            shot(page_a, "09-mobile-channel-moved-a")

            print("\n⑦ 파티 유지 — 사냥터·채집·파티 던전 어디로 옮겨도 이어진다", flush=True)
            for idx, route in enumerate(("taerin-hunt", "taerin-gather")):
                page_a.goto(BASE + "#/" + route, wait_until="domcontentloaded")
                page_b.goto(BASE + "#/" + route, wait_until="domcontentloaded")
                wait_room(page_a, "hunt" if route == "taerin-hunt" else "gather", 90000)
                wait_room(page_b, "hunt" if route == "taerin-hunt" else "gather", 90000)
                page_a.wait_for_timeout(2900)
                status_r, state_r = api("GET", f"/api/taerin/party/{code}?nickname={urllib.parse.quote(name_a)}&key={urllib.parse.quote(key_a)}")
                names_r = [m["nickname"] for m in (state_r or {}).get("members", [])]
                check(f"party-alive-in-{route}", status_r == 200 and set(names_r) == {name_a, name_b}, {"status": status_r, "names": names_r})
                places = {m["nickname"]: m.get("place") for m in (state_r or {}).get("members", [])}
                check(f"place-{route}-reported", set(places.values()) == {"hunt" if route == "taerin-hunt" else "gather"}, places)
                shot(page_a, f"10-mobile-{route}-a")

            page_a.goto(BASE + "#/taerin-dungeon", wait_until="domcontentloaded")
            page_b.goto(BASE + "#/taerin-dungeon", wait_until="domcontentloaded")
            wait_room(page_a, "dungeon", 90000)
            wait_room(page_b, "dungeon", 90000)
            page_a.wait_for_timeout(2600)
            check("dungeon-no-party-guard", page_a.locator("[data-party-guard]").count() == 0)
            badge = page_a.locator(".taerin-party-pill").all_inner_texts()
            check("dungeon-party-badge-two", any(t.strip() == "2" for t in badge), badge)
            room_a = page_a.evaluate("() => window.__taerinRoom()")
            party_a = (room_a or {}).get("party") or {}
            check("dungeon-auto-recognised-party", party_a.get("members") == 2 and party_a.get("code") == code and party_a.get("canEnter") is True, party_a)
            page_a.click(".taerin-party-btn")
            page_a.wait_for_selector(".taerin-party-sheet", timeout=6000)
            page_a.wait_for_timeout(300)
            member_rows = page_a.locator(".taerin-party-members li").all_inner_texts()
            check("sheet-lists-both-members", len(member_rows) == 2 and any(name_b in r for r in member_rows) and any(name_a in r for r in member_rows), member_rows)
            entry_text = page_a.inner_text(".taerin-party-entry")
            check("sheet-says-enter-ok", "함께 입장" in entry_text, entry_text)
            shot(page_a, "11-mobile-dungeon-party-sheet")
            page_a.click(".taerin-party-sheet .taerin-sheet-close")
            page_a.wait_for_timeout(300)

            # 두 사람이 1번 방 앞에 서면 서로의 파티원 아바타가 보인다
            page_a.evaluate("() => window.__taerinFieldTeleport(-5.5, -2.0)")
            page_b.evaluate("() => window.__taerinFieldTeleport(-3.9, -1.4)")
            page_a.wait_for_timeout(3200)
            mates_a = (page_a.evaluate("() => window.__taerinField()") or {}).get("mates") or []
            mates_b = (page_b.evaluate("() => window.__taerinField()") or {}).get("mates") or []
            check("dungeon-sees-mate-a", any(m.get("nickname") == name_b for m in mates_a), mates_a)
            check("dungeon-sees-mate-b", any(m.get("nickname") == name_a for m in mates_b), mates_b)
            shot(page_a, "12-mobile-dungeon-mates")

            print("\n⑧ 데스크톱 1280×800 — 새로고침 후에도 저장된 파티가 되살아난다 · 겹침 0", flush=True)
            # 모바일 브라우저를 통째로 닫고 **새 브라우저**로 데스크톱을 엽니다.
            # (같은 브라우저에서 이어 쓰면 소프트웨어 WebGL 컨텍스트가 회수되며 마을이 2D 로 내려가는
            #  검사 환경 현상이 있어, 실제 기기와 같은 깨끗한 GPU 프로세스에서 확인합니다.)
            browser.close()
            browser = play.chromium.launch(args=LAUNCH)
            ctx_d = browser.new_context(viewport={"width": 1280, "height": 800})
            page_d = ctx_d.new_page()
            page_d.add_init_script("localStorage.setItem('taerin:party:code', " + json.dumps(code) + ");")
            seed(page_d, name_a, key_a, PARTS_A)
            page_d.on("console", lambda msg: on_console(msg, "D"))
            page_d.on("pageerror", lambda err: errors.append(f"D:{err}"))
            page_d.on("response", lambda res: failures.append(f"D:{res.status} {res.url[:140]}") if res.status >= 400 else None)
            page_d.goto(BASE + "#/taerin", wait_until="domcontentloaded")
            page_d.wait_for_function("() => Boolean(window.__taerinPose)", timeout=90000)
            wait_channel(page_d, 1, 30000)
            page_d.wait_for_function(
                "() => { const e = document.querySelector('.taerin-world-friends-btn .is-party'); return Boolean(e && e.textContent.includes('2')); }",
                timeout=9000,
            )
            check("desktop-party-restored-from-saved-code", True)
            page_d.wait_for_timeout(500)
            shot(page_d, "13-desktop-village")
            page_d.click(".taerin-world-friends-btn")
            page_d.wait_for_selector(".taerin-fw-party", timeout=5000)
            page_d.wait_for_timeout(300)
            banner_d = page_d.inner_text(".taerin-fw-party")
            check("desktop-friends-party-banner", "2/4명" in banner_d and code in banner_d, banner_d)
            shot(page_d, "14-desktop-friends-party")
            page_d.click(".taerin-fw .taerin-world-sheet-head button")
            page_d.wait_for_timeout(400)
            page_d.click(".taerin-world-dock-toggle")
            page_d.wait_for_selector(".taerin-world-dock", timeout=5000)
            page_d.wait_for_timeout(300)
            send_chat(page_d, "데스크톱 확인")
            try:
                page_d.wait_for_selector(".taerin-chat-peek", timeout=10000)
            except Exception:  # noqa: BLE001
                report["debug_desktop_fail"] = page_d.evaluate("() => ({world: Boolean(document.querySelector('.taerin-world')), input: (document.querySelector('.taerin-world-chat-form input') || {}).value, active: document.activeElement ? document.activeElement.tagName + '.' + document.activeElement.className : '', toast: [...document.querySelectorAll('.taerin-world-toast')].map(e => e.textContent), sends: performance.getEntriesByType('resource').filter(e => e.name.includes('world-chat')).slice(-4).map(e => [e.name.split('/world-chat')[1], Math.round(e.startTime), Math.round(e.duration)]), errs: window.__errs || []})")
                raise
            report["debug_desktop_pre"] = page_d.evaluate("() => ({url: location.href, world: Boolean(document.querySelector('.taerin-world')), dock: Boolean(document.querySelector('.taerin-world-dock')), peek: Boolean(document.querySelector('.taerin-chat-peek')), cls: document.querySelector('.taerin-world') ? document.querySelector('.taerin-world').className : null})")
            blur(page_d)
            page_d.wait_for_timeout(320)
            report["debug_desktop_post"] = page_d.evaluate("() => ({url: location.href, world: Boolean(document.querySelector('.taerin-world')), flat: Boolean(document.querySelector('.village-flat')), dock: Boolean(document.querySelector('.taerin-world-dock')), peek: Boolean(document.querySelector('.taerin-chat-peek')), cls: document.querySelector('.taerin-world') ? document.querySelector('.taerin-world').className : null, text: (document.body.innerText || '').slice(0, 160)})")
            shot(page_d, "15a-desktop-after-blur")
            peek_d = rect(page_d, ".taerin-chat-peek")
            dock_d = rect(page_d, ".taerin-world-dock")
            check("desktop-peek-dock-no-overlap", inter_area(peek_d, dock_d) == 0, {"peek": peek_d, "dock": dock_d})
            check("desktop-dock-centered", bool(dock_d and abs((dock_d["left"] + dock_d["right"]) / 2 - 640) < 4), dock_d)
            shot(page_d, "15-desktop-peek-above-dock")

            check("console-errors-zero", len(errors) == 0, errors[:8])
            report["http_failures"] = failures[:10]
            report["external_console"] = external_console[:6]
            browser.close()
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except Exception:  # noqa: BLE001
            pass

    report["problems"] = problems
    (out / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\n" + ("✅ 모두 통과" if not problems else f"❌ 실패 {len(problems)}: {problems}"))
    return 0 if not problems else 1


def _run(out: Path) -> int:
    import traceback
    try:
        return main()
    except Exception:  # noqa: BLE001
        traceback.print_exc()
        report["problems"] = problems + ["exception"]
        (out / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
        return 1


if __name__ == "__main__":
    raise SystemExit(_run(Path(OUT)))
