"""🤝 v3.17.3 — **라이브** 실기 확인 (`https://mbti.hancum.com/` · 390×844 + 데스크톱 1280×800).

    export LD_LIBRARY_PATH=/workspace/.chromium-libs/usr/lib/x86_64-linux-gnu:/workspace/.chromium-libs/lib/x86_64-linux-gnu:$LD_LIBRARY_PATH
    python3 scripts/live_check_v3173.py

- 실제 배포본(`mbti.hancum.com`) · 실제 서버(`api.hancum.com`)로 2명(검사A3173·검사B3173)이
  채팅·파티 초대·파티 유지·친구 채널로 가기를 확인합니다.
- 결과 스크린샷은 `/workspace/downloads/taerin-v3173/live/`, 숫자는 같은 폴더 `report.json`.
"""
from __future__ import annotations

import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
BASE = "https://mbti.hancum.com/"
API = "https://api.hancum.com"
OUT = Path("/workspace/downloads/taerin-v3173/live")
NAME_A = "검사A3173"
NAME_B = "검사B3173"
KEY_A = "qa3173-a"
KEY_B = "qa3173-b"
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
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:400]}"), flush=True)
    if not ok:
        problems.append(name)
    return ok


def api(method: str, path: str, body: dict | None = None, timeout: float = 15.0):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {
        # Cloudflare 가 기본 python-urllib UA 를 403 으로 막아, 일반 브라우저 UA 로 부릅니다.
        "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36",
        "Accept": "application/json",
    }
    if data:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(f"{API}{path}", data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as response:
            return response.status, json.loads(response.read().decode("utf-8") or "null")
    except urllib.error.HTTPError as error:
        try:
            payload = json.loads(error.read().decode("utf-8") or "null")
        except Exception:  # noqa: BLE001
            payload = None
        return error.code, payload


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


def blur(page) -> None:
    page.evaluate("() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }")


def send_chat(page, text: str) -> float:
    box = page.locator(".taerin-world-chat-form input")
    box.click()
    box.fill(text)
    page.wait_for_function(
        "(want) => { const e = document.querySelector('.taerin-world-chat-form input'); return Boolean(e && e.value === want); }",
        arg=text, timeout=5000,
    )
    page.wait_for_timeout(260)
    start = time.time()
    page.keyboard.press("Enter")
    return start


def wait_channel(page, channel: int, timeout: int = 30000) -> None:
    page.wait_for_function(
        "(n) => { const el = document.querySelector('.taerin-channel-pill'); return el && el.dataset.channel === String(n); }",
        arg=channel, timeout=timeout,
    )


def wait_room(page, room: str, timeout: int = 90000) -> None:
    page.wait_for_function(
        "(name) => Boolean(window.__taerinRoom && window.__taerinRoom().room === name)",
        arg=room, timeout=timeout,
    )


INVITE_PROBE = """() => {
  if (window.__inviteProbe) return true;
  window.__inviteProbe = true;
  window.__inviteShownAt = 0; window.__inviteJumps = [];
  const orig = window.fetch.bind(window);
  window.fetch = (...args) => {
    const url = String(args[0] && args[0].url ? args[0].url : args[0]);
    const p = orig(...args);
    if (url.includes('/api/taerin/party/invites')) {
      p.then((res) => {
        try {
          res.clone().json().then((data) => {
            for (const inv of (data && data.invites) || []) window.__inviteJumps.push({ id: inv.id, at: inv.at, gotAt: Date.now() });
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

CHAT_PROBE = """() => {
  window.__chatMarks = []; window.__peekAt = 0;
  const obs = new MutationObserver(() => {
    const e = document.querySelector('.taerin-chat-peek');
    if (e && !window.__peekAt) window.__peekAt = Date.now();
  });
  obs.observe(document.body, { childList: true, subtree: true });
  return true;
}"""


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    print("▶ 라이브 서버 상태", flush=True)
    status_h, health = api("GET", "/health")
    report["server_version"] = (health or {}).get("version")
    check("live-server-health", status_h == 200 and (health or {}).get("status") == "ok", (health or {}).get("version"))

    print("▶ 검사 계정 준비(없으면 만든다)", flush=True)
    for name, key, parts in ((NAME_A, KEY_A, PARTS_A), (NAME_B, KEY_B, PARTS_B)):
        status, body = api("POST", "/api/taerin/avatar/save", {"nickname": name, "key": key, "avatar": parts})
        report.setdefault("avatars", {})[name] = status
        if status != 200:
            print("  avatar save:", name, status, body)
    status_f, body_f = api("POST", "/api/taerin/friends", {"nickname": NAME_A, "key": KEY_A, "friend": NAME_B})
    check("live-friends-added", status_f == 200, (status_f, body_f))

    def shot(page, name: str):
        path = OUT / f"{name}.png"
        page.screenshot(path=str(path))
        report["shots"].append(str(path))

    errors: list[str] = []
    external_console: list[str] = []
    failures: list[str] = []

    def on_console(msg, who: str):
        if msg.type != "error":
            return
        url = str((msg.location or {}).get("url", "") or "")
        text = f"{who}:{msg.text} @{url[:100]}"
        if url and not (url.startswith(BASE) or url.startswith(API)):
            external_console.append(text)
        else:
            errors.append(text)

    def attach(page, who: str):
        page.on("console", lambda msg, who=who: on_console(msg, who))
        page.on("pageerror", lambda err, who=who: errors.append(f"{who}:{err}"))
        page.on("response", lambda res, who=who: failures.append(f"{who}:{res.status} {res.url[:140]}") if res.status >= 400 else None)

    try:
        with sync_playwright() as play:
            browser = play.chromium.launch(args=LAUNCH)
            mobile = {"width": 390, "height": 844}
            ctx_a = browser.new_context(viewport=mobile, device_scale_factor=2, is_mobile=True, has_touch=True)
            ctx_b = browser.new_context(viewport=mobile, device_scale_factor=2, is_mobile=True, has_touch=True)
            page_a = ctx_a.new_page()
            page_b = ctx_b.new_page()
            seed(page_a, NAME_A, KEY_A, PARTS_A)
            seed(page_b, NAME_B, KEY_B, PARTS_B)
            attach(page_a, "A")
            attach(page_b, "B")

            print("\n① 라이브 마을 — 390×844 · 버전 v3.17.3 · 채널", flush=True)
            page_a.goto(BASE + "#/taerin", wait_until="domcontentloaded")
            page_b.goto(BASE + "#/taerin", wait_until="domcontentloaded")
            page_a.wait_for_function("() => Boolean(window.__taerinPose)", timeout=120000)
            page_b.wait_for_function("() => Boolean(window.__taerinPose)", timeout=120000)
            wait_channel(page_a, 1, 40000)
            wait_channel(page_b, 1, 40000)
            check("live-village-loaded-390", rect(page_a, ".taerin-world") is not None and rect(page_a, ".taerin-world")["width"] <= 391)
            page_a.click(".taerin-world-menu-toggle")
            page_a.wait_for_selector(".taerin-version-badge", timeout=6000)
            check("live-version-badge-v3173", "v3.17.3" in page_a.inner_text(".taerin-version-badge"), page_a.inner_text(".taerin-version-badge"))
            page_a.click(".taerin-world-menu-close")
            page_a.wait_for_timeout(400)
            page_a.wait_for_timeout(800)
            shot(page_a, "01-live-mobile-village")
            page_b.wait_for_timeout(400)

            print("\n② 미리보기 바 — 장소 독 위로 올라가 겹침 0 · 3초 뒤 사라짐", flush=True)
            page_a.click(".taerin-world-dock-toggle")
            page_a.wait_for_selector(".taerin-world-dock", timeout=6000)
            page_a.wait_for_timeout(300)
            send_chat(page_a, "어")
            page_a.wait_for_selector(".taerin-chat-peek", timeout=8000)
            blur(page_a)
            page_a.wait_for_timeout(320)
            peek = rect(page_a, ".taerin-chat-peek")
            dock = rect(page_a, ".taerin-world-dock")
            toggle = rect(page_a, ".taerin-world-dock-toggle")
            peek_class = page_a.get_attribute(".taerin-chat-peek", "class") or ""
            check("live-peek-dock-open-class", "is-dock-open" in peek_class, peek_class)
            check("live-peek-dock-no-overlap", inter_area(peek, dock) == 0, {"peek": peek, "dock": dock})
            check("live-peek-toggle-no-overlap", inter_area(peek, toggle) == 0, {"peek": peek, "toggle": toggle})
            shot(page_a, "02-live-mobile-peek-above-dock")
            page_a.wait_for_timeout(3400)
            check("live-own-peek-gone", page_a.locator(".taerin-chat-peek").count() == 0)
            page_a.click(".taerin-world-dock-toggle")
            page_a.wait_for_timeout(400)

            print("\n③ 상대가 보낸 말 — 도착 지연 · 한 번만 · 되풀이 없음", flush=True)
            page_a.evaluate(CHAT_PROBE)
            chat_text = f"대장 어 {str(int(time.time()))[-4:]}"
            t_send = send_chat(page_b, chat_text)
            page_a.wait_for_selector(".taerin-chat-peek", timeout=8000)
            latency_ms = int((time.time() - t_send) * 1000)
            report["latency"]["chat_wall_ms"] = latency_ms
            peek_at = page_a.evaluate("() => window.__peekAt")
            check("live-chat-latency-under-2500", latency_ms <= 2500, latency_ms)
            peek_text = page_a.inner_text(".taerin-chat-peek")
            check("live-peek-shows-received", chat_text in peek_text and NAME_B in peek_text, peek_text)
            shot(page_a, "03-live-mobile-peek-received")
            blur(page_b)
            page_a.wait_for_timeout(3300)
            check("live-received-peek-gone", page_a.locator(".taerin-chat-peek").count() == 0)
            page_a.wait_for_timeout(4300)
            check("live-received-peek-no-flicker", page_a.locator(".taerin-chat-peek").count() == 0)
            page_a.click(".taerin-world-chat-more")
            page_a.wait_for_timeout(500)
            log_items = page_a.locator(".taerin-world-chat-log li").all_inner_texts()
            same_rows = [r for r in log_items if chat_text in r]
            check("live-chat-log-once", len(same_rows) == 1, {"same": same_rows, "total": len(log_items)})
            page_a.click(".taerin-world-chat-more")
            page_a.wait_for_timeout(300)

            print("\n④ 친구 창 — 🤝 파티 맺기 · 친구 채널로 가기 · 방 초대 없음", flush=True)
            page_b.evaluate(INVITE_PROBE)
            page_a.click(".taerin-world-friends-btn")
            page_a.wait_for_selector(".taerin-fw", timeout=6000)
            page_a.wait_for_timeout(500)
            party_btns = page_a.locator(".taerin-fw button.is-party").all_inner_texts()
            check("live-party-buttons-both-lists", len([t for t in party_btns if "파티 맺기" in t]) >= 2, party_btns)
            channel_btns = page_a.locator(".taerin-fw button.is-channel").all_inner_texts()
            check("live-channel-button-label", any("친구 채널로 가기" in t for t in channel_btns), channel_btns)
            all_btn_text = page_a.evaluate("() => [...document.querySelectorAll('.taerin-fw button')].map(b => b.textContent.trim())")
            check("live-no-room-invite-label", not any("방 초대" in t for t in all_btn_text), all_btn_text)
            shot(page_a, "04-live-mobile-friends-window")

            print("\n⑤ [🤝 파티 맺기] → 상대 초대 팝업 → 수락 → 2명", flush=True)
            page_b.evaluate("() => { window.__inviteShownAt = 0; window.__inviteJumps = []; }")
            click_at = page_a.evaluate("() => Date.now()")
            t_party = time.time()
            page_a.locator(".taerin-fw button.is-party").first.click()
            page_b.wait_for_selector(".taerin-party-invite-wrap", timeout=12000)
            invite_ms = int((time.time() - t_party) * 1000)
            report["latency"]["party_invite_wall_ms"] = invite_ms
            jumps = page_b.evaluate("() => window.__inviteJumps")
            shown_at = page_b.evaluate("() => window.__inviteShownAt")
            invite_made = int(jumps[0]["at"] - click_at) if jumps else -1
            invite_server_to_ui = int(shown_at - jumps[0]["at"]) if jumps and shown_at else -1
            report["latency"]["party_invite_click_to_server_ms"] = invite_made
            report["latency"]["party_invite_server_to_ui_ms"] = invite_server_to_ui
            report["debug_invite"] = {"jumps": jumps, "shownAt": shown_at, "clickAt": click_at}
            check("live-party-invite-server-to-ui-under-2000", -800 <= invite_server_to_ui <= 2000, invite_server_to_ui)
            check("live-party-invite-latency-wall-under-6000", invite_ms <= 6000, invite_ms)
            invite_text = page_b.inner_text(".taerin-party-invite")
            check("live-party-invite-shows-sender", NAME_A in invite_text and "파티에 초대했어요" in invite_text, invite_text)
            shot(page_b, "05-live-mobile-party-invite-b")
            page_b.click(".taerin-party-invite-actions .is-primary")
            page_b.wait_for_selector(".taerin-party-notice", timeout=6000)
            shot(page_b, "06-live-mobile-party-joined-b")
            page_a.wait_for_selector(".taerin-fw-party", timeout=8000)
            page_a.wait_for_function(
                "() => { const e = document.querySelector('.taerin-fw-party'); return Boolean(e && e.textContent.includes('2/4명')); }",
                timeout=9000,
            )
            banner = page_a.inner_text(".taerin-fw-party")
            check("live-party-banner-two-members", "2/4명" in banner and NAME_B in banner, banner)
            code = (re.search(r"[2-9A-Z]{6}", banner) or [""])[0] if re.search(r"[2-9A-Z]{6}", banner) else ""
            report["party_code"] = code
            check("live-party-code", len(code) == 6, banner)
            page_a.wait_for_function(
                "() => { const e = document.querySelector(\".taerin-fw-list[aria-label='내 친구']\"); return Boolean(e && e.textContent.includes('파티 중')); }",
                timeout=6000,
            )
            shot(page_a, "07-live-mobile-friends-party-joined-a")
            status_p, state_p = api("GET", f"/api/taerin/party/{code}?nickname={urllib.parse.quote(NAME_A)}&key={urllib.parse.quote(KEY_A)}")
            names_p = [m["nickname"] for m in (state_p or {}).get("members", [])]
            check("live-server-party-two-active", status_p == 200 and (state_p or {}).get("member_count") == 2 and set(names_p) == {NAME_A, NAME_B}, {"status": status_p, "names": names_p})

            print("\n⑥ [친구 채널로 가기] — 2채널에 있는 친구의 채널로 이동", flush=True)
            page_b.click(".taerin-channel-pill")
            page_b.wait_for_selector(".taerin-channel-sheet", timeout=6000)
            page_b.locator(".taerin-channel-row", has_text="2채널").first.click()
            wait_channel(page_b, 2, 15000)
            page_a.wait_for_timeout(2200)
            page_a.locator(".taerin-fw button.is-channel").first.click()
            wait_channel(page_a, 2, 12000)
            check("live-a-moved-to-friend-channel", page_a.get_attribute(".taerin-channel-pill", "data-channel") == "2")
            page_a.wait_for_timeout(450)
            toast_text = page_a.locator(".taerin-world-toast").all_inner_texts()
            check("live-channel-toast-names-friend", any("2채널로 갔어요" in t for t in toast_text), toast_text)
            shot(page_a, "08-live-mobile-channel-moved-a")

            print("\n⑦ 파티 유지 — 사냥터·채집·파티 던전 어디로 옮겨도 이어진다", flush=True)
            for route, band in (("taerin-hunt", "hunt"), ("taerin-gather", "gather")):
                page_a.goto(BASE + "#/" + route, wait_until="domcontentloaded")
                page_b.goto(BASE + "#/" + route, wait_until="domcontentloaded")
                wait_room(page_a, band)
                wait_room(page_b, band)
                page_a.wait_for_timeout(3000)
                status_r, state_r = api("GET", f"/api/taerin/party/{code}?nickname={urllib.parse.quote(NAME_A)}&key={urllib.parse.quote(KEY_A)}")
                names_r = [m["nickname"] for m in (state_r or {}).get("members", [])]
                places = {m["nickname"]: m.get("place") for m in (state_r or {}).get("members", [])}
                check(f"live-party-alive-in-{route}", status_r == 200 and set(names_r) == {NAME_A, NAME_B}, {"names": names_r, "places": places})
                check(f"live-place-{band}-reported", set(places.values()) == {band}, places)
                shot(page_a, f"09-live-mobile-{route}-a")

            page_a.goto(BASE + "#/taerin-dungeon", wait_until="domcontentloaded")
            page_b.goto(BASE + "#/taerin-dungeon", wait_until="domcontentloaded")
            wait_room(page_a, "dungeon")
            wait_room(page_b, "dungeon")
            page_a.wait_for_timeout(2800)
            check("live-dungeon-no-party-guard", page_a.locator("[data-party-guard]").count() == 0)
            room_a = page_a.evaluate("() => window.__taerinRoom()")
            party_a = (room_a or {}).get("party") or {}
            check("live-dungeon-auto-recognised-party", party_a.get("members") == 2 and party_a.get("code") == code and party_a.get("canEnter") is True, party_a)
            page_a.click(".taerin-party-btn")
            page_a.wait_for_selector(".taerin-party-sheet", timeout=8000)
            page_a.wait_for_timeout(400)
            member_rows = page_a.locator(".taerin-party-members li").all_inner_texts()
            check("live-sheet-lists-both-members", len(member_rows) == 2 and any(NAME_B in r for r in member_rows), member_rows)
            shot(page_a, "10-live-mobile-dungeon-party-sheet")
            page_a.click(".taerin-party-sheet .taerin-sheet-close")
            page_a.wait_for_timeout(300)
            page_a.evaluate("() => window.__taerinFieldTeleport(-5.5, -2.0)")
            page_b.evaluate("() => window.__taerinFieldTeleport(-3.9, -1.4)")
            page_a.wait_for_timeout(3200)
            mates_a = (page_a.evaluate("() => window.__taerinField()") or {}).get("mates") or []
            mates_b = (page_b.evaluate("() => window.__taerinField()") or {}).get("mates") or []
            check("live-dungeon-sees-mate-a", any(m.get("nickname") == NAME_B for m in mates_a), mates_a)
            check("live-dungeon-sees-mate-b", any(m.get("nickname") == NAME_A for m in mates_b), mates_b)
            shot(page_a, "11-live-mobile-dungeon-mates")

            print("\n⑧ 데스크톱 1280×800 — 저장된 파티 자동 복원 · 미리보기 겹침 0", flush=True)
            browser.close()
            browser = play.chromium.launch(args=LAUNCH)
            ctx_d = browser.new_context(viewport={"width": 1280, "height": 800})
            page_d = ctx_d.new_page()
            page_d.add_init_script("localStorage.setItem('taerin:party:code', " + json.dumps(code) + ");")
            seed(page_d, NAME_A, KEY_A, PARTS_A)
            attach(page_d, "D")
            page_d.goto(BASE + "#/taerin", wait_until="domcontentloaded")
            page_d.wait_for_function("() => Boolean(window.__taerinPose)", timeout=120000)
            wait_channel(page_d, 1, 40000)
            page_d.wait_for_function(
                "() => { const e = document.querySelector('.taerin-world-friends-btn .is-party'); return Boolean(e && e.textContent.includes('2')); }",
                timeout=10000,
            )
            check("live-desktop-party-restored", True)
            page_d.wait_for_timeout(600)
            shot(page_d, "12-live-desktop-village")
            page_d.click(".taerin-world-dock-toggle")
            page_d.wait_for_selector(".taerin-world-dock", timeout=6000)
            page_d.wait_for_timeout(300)
            send_chat(page_d, "데스크톱 확인")
            page_d.wait_for_selector(".taerin-chat-peek", timeout=10000)
            blur(page_d)
            page_d.wait_for_timeout(320)
            peek_d = rect(page_d, ".taerin-chat-peek")
            dock_d = rect(page_d, ".taerin-world-dock")
            check("live-desktop-peek-dock-no-overlap", inter_area(peek_d, dock_d) == 0, {"peek": peek_d, "dock": dock_d})
            check("live-desktop-dock-centered", bool(dock_d and abs((dock_d["left"] + dock_d["right"]) / 2 - 640) < 4), dock_d)
            shot(page_d, "13-live-desktop-peek-above-dock")

            check("live-console-errors-zero", len(errors) == 0, errors[:8])
            report["external_console"] = external_console[:6]
            report["http_failures"] = failures[:8]
            browser.close()

            # 검사 계정 정리 — 파티에서 나갑니다(다음 방문에 초대가 남지 않게)
            for name, key in ((NAME_A, KEY_A), (NAME_B, KEY_B)):
                api("POST", f"/api/taerin/party/{code}/leave", {"nickname": name, "key": key})
    finally:
        report["problems"] = problems
        (OUT / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    print("\n" + ("✅ 라이브 모두 통과" if not problems else f"❌ 라이브 실패 {len(problems)}: {problems}"))
    return 0 if not problems else 1


if __name__ == "__main__":
    import traceback

    try:
        raise SystemExit(main())
    except SystemExit:
        raise
    except Exception:  # noqa: BLE001
        traceback.print_exc()
        report["problems"] = problems + ["exception"]
        OUT.mkdir(parents=True, exist_ok=True)
        (OUT / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
        raise SystemExit(1)
