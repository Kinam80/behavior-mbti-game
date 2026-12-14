"""🌐 v3.9.9 로컬 E2E — 공용 채널(1~N · 정원 10명) · 전체 채팅 · 귓속말 · 우편함 · 하단 비겹침.

    python3 scripts/check_v399.py [--out /workspace/downloads/taerin-v399]

390×844 모바일 · `dist/` 정적 서버 · 서버 API 는 **상태를 기억하는** 가짜 서버(route).

무엇을 보나
  ① 초대 코드 없이 **1채널**로 자동 입장 — 같은 채널 사람이 광장에 함께 서고,
     1채널이 10명이면 새 접속자는 **2채널**로 배정됩니다.
  ② 상단 `1채널 (n/10명)` 표시 — 누르면 **1채널·2채널 목록**이 뜨고 눌러서 바로 옮겨 갑니다.
  ③ 학교·사냥터로 옮겨도 **채널이 풀리지 않습니다**(같은 번호 유지).
  ④ `[전체]` 채팅이 서버의 모든 사람에게 가고, 같은 공간 친구는 **머리 위 말풍선**이 뜹니다.
  ⑤ 받은 귓속말은 **분홍 카드(🔒 ○○님의 귓속말)** 로 뜨고, 누르면 **바로 답장 모드**로 바뀝니다.
  ⑥ 우편함에 빨간 점·새 편지가 보이고, 편지에서 **답장·지우기**가 됩니다.
  ⑦ 하단 채팅창·친구·조이스틱·장소 버튼이 서로 겹치지 않습니다(교차 면적 0).
"""
from __future__ import annotations

import argparse
import json
import os
import threading
import time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, unquote, urlparse

from playwright.sync_api import sync_playwright

LAUNCH = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")
NICK = "검사"
KEY = "1111a"
PARTS = {
    "gender": "girl", "skin": "peach", "hair": "long", "hairColor": "brown",
    "eyes": "sparkle", "mouth": "smile", "outfit": "tee", "outfitColor": "navy",
    "accessory": "none", "back": "none", "hand": "none", "background": "sky",
}
FRIEND = "친구"
MAX = 10

report: dict = {}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report[name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:300]}"), flush=True)
    if not ok:
        problems.append(name)
    return ok


class FakeChannelServer:
    """공용 채널 서버를 흉내 냅니다 — 번호·정원·자리·맵(place)을 실제로 기억합니다."""

    def __init__(self) -> None:
        self.lock = threading.RLock()  # fill() 안에서도 다시 잡습니다(재진입)
        self.channels: dict[int, list[dict]] = {1: [], 2: []}
        self.counter = 0
        self.seeded_full = False
        self.outbox: list[dict] = []

    # ---------------------------------------------------------------- 도우미
    def fill(self, number: int, count: int, nickname_prefix: str = "사람") -> None:
        """채널을 사람으로 채웁니다(정원 시험용)."""
        with self.lock:
            rows = self.channels.setdefault(number, [])
            while len(rows) < count:
                self.counter += 1
                rows.append(
                    {
                        "id": f"w_seed{self.counter}",
                        "nickname": f"{nickname_prefix}{self.counter}",
                        "token": f"tok{self.counter}",
                        "x": 0.0,
                        "z": 6.0 + self.counter * 0.4,
                        "yaw": 0.0,
                        "walking": False,
                        "place": "world",
                        "avatar": PARTS,
                        "chat": None,
                    }
                )

    def rows(self) -> list[dict]:
        highest = max(list(self.channels) + [1, 2])
        return [
            {
                "number": number,
                "code": f"CH{number}",
                "member_count": len(self.channels.get(number, [])),
                "max_members": MAX,
                "full": len(self.channels.get(number, [])) >= MAX,
                "open": True,
            }
            for number in range(1, highest + 1)
        ]

    def _state(self, number: int, you_id: str = "") -> dict:
        members = self.channels.get(number, [])
        return {
            "code": f"CH{number}",
            "place": "world",
            "host_nickname": "",
            "max_members": MAX,
            "member_count": len(members),
            "server_ms": int(time.time() * 1000),
            "you_id": you_id,
            "host_id": members[0]["id"] if members else None,
            "full": len(members) >= MAX,
            "channel": number,
            "members": members,
        }

    def _find(self, member_id: str) -> tuple[int, dict] | tuple[None, None]:
        for number, rows in self.channels.items():
            for member in rows:
                if member["id"] == member_id:
                    return number, member
        return None, None

    def _pick(self, prefer: int) -> int:
        order = list(range(1, max(list(self.channels) + [2]) + 1))
        if prefer:
            order = [prefer] + [number for number in order if number != prefer]
        for number in order:
            if len(self.channels.get(number, [])) < MAX:
                return number
        number = max(list(self.channels) + [2]) + 1
        self.channels[number] = []
        return number

    # ---------------------------------------------------------------- 라우팅
    def handle(self, route, request) -> None:
        path = unquote(urlparse(request.url).path)

        def ok(payload, status: int = 200):
            route.fulfill(status=status, content_type="application/json", body=json.dumps(payload))

        body: dict = {}
        if request.method == "POST":
            try:
                body = json.loads(request.post_data or "{}")
            except json.JSONDecodeError:
                body = {}

        nickname = str(body.get("nickname") or NICK)

        # ---------------- 🌐 공용 채널
        if path.endswith("/world-channels/enter"):
            welcome = str(body.get("place") or "world") == "welcome"
            prefer = int(body.get("channel") or 0)
            with self.lock:
                if self.seeded_full:
                    self.fill(1, MAX, "먼저온")
                number = self._pick(prefer)
                self.counter += 1
                member = {
                    "id": f"w_me{self.counter}",
                    "nickname": nickname,
                    "token": f"tok{nickname}{self.counter}",
                    "x": 0.0,
                    "z": 20.4,
                    "yaw": 3.14,
                    "walking": False,
                    "place": "world",
                    "avatar": PARTS,
                    "chat": None,
                }
                self.channels[number].append(member)
                state = self._state(number, member["id"])
                wanted = prefer or 1  # 자동은 1채널부터
                return ok(
                    {
                        "ok": True,
                        "channel": number,
                        "code": member_id_code(number),
                        "member_id": member["id"],
                        "token": member["token"],
                        "requested": wanted,
                        "moved": wanted != number,
                        "resumed": False,
                        "state": state,
                        "channels": self.rows(),
                    }
                )

        if path.endswith("/world-channels") and request.method == "GET":
            with self.lock:
                return ok({"ok": True, "max_members": MAX, "channels": self.rows()})

        if path.endswith("/world-channels/move"):
            want = int(body.get("channel") or 0)
            with self.lock:
                number, member = self._find(str(body.get("member_id") or ""))
                if member is None:
                    return ok({"detail": "채널 자리를 찾지 못했어요"}, 404)
                assert number is not None
                if want and len(self.channels.get(want, [])) >= MAX:
                    return ok({"detail": f"{want}채널은 {MAX}명이 다 찼어요. 다른 채널을 골라 주세요.", "channels": self.rows()}, 409)
                self.channels[number].remove(member)
                self.channels.setdefault(want, []).append(member)
                return ok(
                    {
                        "ok": True,
                        "channel": want,
                        "code": member_id_code(want),
                        "member_id": member["id"],
                        "token": member["token"],
                        "moved": True,
                        "from_channel": number,
                        "state": self._state(want, member["id"]),
                        "channels": self.rows(),
                    }
                )

        if path.endswith("/world-channels/heartbeat"):
            with self.lock:
                number, member = self._find(str(body.get("member_id") or ""))
                if member is None:
                    return ok({"detail": "채널 자리를 찾지 못했어요"}, 404)
                assert number is not None
                member["place"] = str(body.get("place") or "world")
                return ok(
                    {
                        "ok": True,
                        "channel": number,
                        "code": member_id_code(number),
                        "member_id": member["id"],
                        "token": member["token"],
                        "state": self._state(number, member["id"]),
                        "channels": self.rows(),
                    }
                )

        if path.endswith("/world-channels/leave"):
            with self.lock:
                number, member = self._find(str(body.get("member_id") or ""))
                if member is not None and number is not None:
                    self.channels[number].remove(member)
                return ok({"ok": True, "left": member is not None, "channels": self.rows()})

        # ---------------- 🚶 마을 3D 위치 동기화 (채널 방 = CHn)
        if "/world-rooms/" in path and path.endswith("/state"):
            code = path.split("/world-rooms/")[1].split("/")[0].upper()
            number = int(code[2:]) if code.startswith("CH") and code[2:].isdigit() else 1
            with self.lock:
                _, member = self._find(str(body.get("member_id") or ""))
                if member is None:
                    return ok({"detail": "이 방의 참가자로 확인되지 않았어요."}, 403)
                member["x"] = float(body.get("x") or 0)
                member["z"] = float(body.get("z") or 0)
                member["walking"] = bool(body.get("walking"))
                if body.get("place"):
                    member["place"] = str(body["place"])
                # 같은 채널 친구 한 명이 늘 광장에 함께 서 있게 합니다(이름표·말풍선 시험용).
                others = [row for row in self.channels.get(number, []) if row["id"] != member["id"]]
                if not others:
                    self.counter += 1
                    others = [
                        {
                            "id": f"w_friend{self.counter}",
                            "nickname": FRIEND,
                            "token": f"tokfriend{self.counter}",
                            "x": 1.4,
                            "z": 19.2,
                            "yaw": 3.0,
                            "walking": False,
                            "place": "world",
                            "avatar": PARTS,
                            "chat": None,
                        }
                    ]
                    self.channels[number].extend(others)
                for row in others:
                    row["place"] = "world"
                    row["chat"] = {"text": "안녕! 같이 걸을래?", "at": int(time.time() * 1000)}
                return ok({"ok": True, "state": self._state(number, member["id"])})

        if "/world-rooms/" in path and path.endswith("/leave"):
            return ok({"ok": True, "state": None})

        # ---------------- 💬 채팅 (전체·귓속말)
        if path.endswith("/world-chat/poll"):
            now = int(time.time() * 1000)
            # `since` 이후의 말만 — 서버와 같은 규칙(같은 말이 계속 쌓이지 않게).
            since = int((parse_qs(urlparse(request.url).query).get("since") or ["0"])[0] or 0)
            if not self.outbox:
                self.outbox.append(
                    {
                        "id": "m_world1",
                        "channel": "world",
                        "from": FRIEND,
                        "to": "",
                        "room": "",
                        "text": "마을 사람들 안녕!",
                        "at": now,
                        "mine": False,
                    }
                )
            if self.whisper_pending:
                self.outbox.append(
                    {
                        "id": "m_whisper1",
                        "channel": "whisper",
                        "from": FRIEND,
                        "to": NICK,
                        "room": "",
                        "text": "우리 2채널에서 만나자!",
                        "at": now + 1,
                        "mine": False,
                    }
                )
                self.whisper_pending = False
            messages = [row for row in self.outbox if row["at"] >= since]
            return ok(
                {
                    "ok": True,
                    "me": NICK,
                    "server_ms": now,
                    "channel": {"world": True, "party": True, "whisper": True},
                    "party_place": "world",
                    "messages": messages,
                    "online": [{"nickname": FRIEND, "where": "마을", "same_space": True}],
                }
            )

        if path.endswith("/world-chat/send"):
            now = int(time.time() * 1000)
            channel = str(body.get("channel") or "world")
            return ok(
                {
                    "ok": True,
                    "server_ms": now,
                    "message": {
                        "id": f"m_sent{now}",
                        "channel": channel,
                        "from": NICK,
                        "to": str(body.get("to") or ""),
                        "room": "",
                        "text": str(body.get("text") or ""),
                        "at": now,
                        "mine": True,
                    },
                }
            )

        # ---------------- 📮 우편함
        if path.endswith("/mail/count"):
            return ok({"ok": True, "nickname": NICK, "total": 1, "unread": 1})
        if path.endswith("/mail/inbox"):
            return ok(
                {
                    "ok": True,
                    "nickname": NICK,
                    "unread": 0,
                    "letters": [
                        {
                            "id": 7,
                            "sender": FRIEND,
                            "recipient": NICK,
                            "title": "우리 2채널에서 만나!",
                            "body": "오늘 오후에 같이 사냥하자",
                            "item": None,
                            "read": False,
                            "claimed": False,
                            "created_at": "2026-12-15T09:10:00+09:00",
                        }
                    ],
                }
            )
        if path.endswith("/mail/send"):
            return ok({"ok": True, "id": 8, "sender": NICK, "recipient": str(body.get("to") or ""), "day": "2026-12-15"})
        if path.endswith("/mail/delete"):
            self.deleted_mail = True
            return ok({"ok": True, "deleted": True, "id": int(body.get("mail_id") or 0), "counts": {"total": 0, "unread": 0}})

        # ---------------- 그 밖의 화면들
        if "/avatar/load" in path and request.method == "POST":
            return ok({"ok": True, "nickname": NICK, "avatar": {"version": 1, "parts": PARTS}, "is_admin": False, "wardrobe": False})
        if "/economy/wallet" in path:
            return ok({"nickname": NICK, "stars": 3, "earned_total": 3, "spent_total": 0, "streak": 0,
                       "best_streak": 0, "attended_today": False, "today_stars": 0, "buildings": {},
                       "inventory": [], "achievements_today": {"stars": 0, "cap": 3, "by_kind": {}}})
        if "/home" in path:
            return ok({"ok": True, "owner": NICK, "level": 1, "furniture": [], "guestbook": [], "visit_allowed": True})
        if "/defense/state" in path or "world-sync/village" in path:
            return ok({"ok": True, "active": False, "number": 1, "remaining_sec": 0, "next_wave_sec": 600})
        if "/daily-mbti" in path:
            return ok({"ok": True, "total_actions": 0, "unlocked": False, "type": "", "title": ""})
        if "/friends" in path:
            return ok({"ok": True, "friends": [], "invites": [], "online": [], "locked": False})
        if "/presence/ping" in path:
            return ok({"ok": True})
        return ok({"ok": True})

    whisper_pending = False
    deleted_mail = False


def member_id_code(number: int) -> str:
    return f"CH{number}"


def attach(page, errors: list[str], mock: FakeChannelServer) -> None:
    page.route("https://api.hancum.com/**", lambda route, request: mock.handle(route, request))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))


def real_errors(errors: list[str]) -> list[str]:
    noise = ("503", "Service Unavailable", "Failed to load resource", "favicon", "adsbygoogle", "googlesyndication")
    return [error for error in errors if not any(token in error for token in noise)]


def seed(page) -> None:
    config = {"version": 1, "parts": PARTS}
    page.add_init_script(
        "(() => {"
        f"localStorage.setItem('taerin:avatar:config', {json.dumps(json.dumps(config))});"
        f"localStorage.setItem('taerin:avatar:name', {json.dumps(NICK)});"
        f"localStorage.setItem('taerin:avatar:key', {json.dumps(KEY)});"
        "})()"
    )


def open_world(browser, base: str):
    context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
    page = context.new_page()
    errors: list[str] = []
    mock = FakeChannelServer()
    attach(page, errors, mock)
    seed(page)
    page.goto(f"{base}#/taerin", wait_until="domcontentloaded")
    page.wait_for_function("() => Boolean(window.__taerinVrm)", timeout=120000)
    page.wait_for_timeout(2200)
    return context, page, errors, mock


# ------------------------------------------------------------------ ① 자동 채널
def channel_auto(browser, base: str, out: str) -> None:
    print("... 390×844 · ① 초대 코드 없이 1채널 자동 입장", flush=True)
    context, page, errors, mock = open_world(browser, base)
    page.screenshot(path=os.path.join(out, "399-01-channel-auto.png"))

    pill = page.locator(".taerin-channel-pill")
    check("①채널 알약이 보임", pill.count() == 1, pill.count())
    if pill.count():
        text = pill.first.inner_text()
        print(f"     · 알약: {text}", flush=True)
        check("①`1채널 (…/10명)` 표시", "1채널" in text and "/10명" in text, text)
        channel = pill.first.get_attribute("data-channel")
        check("①자동 배정된 채널이 1", channel == "1", channel)

    # 같은 채널에 친구가 서 있는지(광장에 함께 보임)
    names = page.evaluate("() => Array.from(document.querySelectorAll('.taerin-world-friend-tag b')).map((el) => el.textContent)")
    check("①같은 채널 친구가 광장에 보임", any(FRIEND in str(name) for name in names), names[:6])
    check("①콘솔오류없음", not real_errors(errors), real_errors(errors)[:3])
    page.close()
    context.close()


def channel_overflow(browser, base: str, out: str) -> None:
    print("... 390×844 · ① 1채널 정원 10명 → 2채널 자동 배정", flush=True)
    context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True)
    page = context.new_page()
    errors: list[str] = []
    mock = FakeChannelServer()
    mock.seeded_full = True
    attach(page, errors, mock)
    seed(page)
    page.goto(f"{base}#/taerin", wait_until="domcontentloaded")
    page.wait_for_function("() => Boolean(window.__taerinVrm)", timeout=120000)
    page.wait_for_timeout(2600)
    page.screenshot(path=os.path.join(out, "399-02-channel-second.png"))

    pill = page.locator(".taerin-channel-pill")
    text = pill.first.inner_text() if pill.count() else ""
    print(f"     · 알약: {text}", flush=True)
    check("①1채널이 차면 2채널로 들어감", "2채널" in text, text)
    body = page.evaluate("() => document.body.innerText")
    check("①'1채널이 가득 차서 2채널' 안내", "1채널이 가득 차서" in body, body[:200])
    check("①콘솔오류없음", not real_errors(errors), real_errors(errors)[:3])
    page.close()
    context.close()


# ------------------------------------------------------------------ ② 채널 표시·이동
def channel_switch(browser, base: str, out: str) -> None:
    print("... 390×844 · ② 채널 목록에서 수동 이동", flush=True)
    context, page, errors, _mock = open_world(browser, base)
    page.locator(".taerin-channel-pill").first.click()
    page.wait_for_timeout(500)
    sheet = page.locator(".taerin-channel-sheet")
    check("②채널 고르기 창이 열림", sheet.count() == 1, sheet.count())
    rows = page.evaluate("() => Array.from(document.querySelectorAll('.taerin-channel-row')).map((el) => el.innerText.replace(/\\n/g, ' '))")
    print(f"     · 목록: {rows}", flush=True)
    check("②1채널·2채널이 함께 보임", any("1채널" in row for row in rows) and any("2채널" in row for row in rows), rows)
    check("②인원이 `n/10명` 으로 보임", any("/10명" in row for row in rows), rows)
    page.screenshot(path=os.path.join(out, "399-03-channel-sheet.png"))

    page.locator(".taerin-channel-row", has_text="2채널").first.click()
    page.wait_for_timeout(1600)
    pill = page.locator(".taerin-channel-pill")
    text = pill.first.inner_text() if pill.count() else ""
    print(f"     · 옮긴 뒤 알약: {text}", flush=True)
    check("②2채널로 이동됨", "2채널" in text, text)
    check("②이동 안내가 뜸", "2채널로 옮겼어요" in page.evaluate("() => document.body.innerText"), None)
    page.screenshot(path=os.path.join(out, "399-04-channel-moved.png"))
    check("②콘솔오류없음", not real_errors(errors), real_errors(errors)[:3])
    page.close()
    context.close()


# ------------------------------------------------------------------ ③ 맵 이동 시 유지
def channel_keep_on_map(browser, base: str, out: str) -> None:
    print("... 390×844 · ③ 학교·사냥터로 가도 채널 유지", flush=True)
    context, page, errors, _mock = open_world(browser, base)
    page.locator(".taerin-channel-pill").first.click()
    page.wait_for_timeout(400)
    page.locator(".taerin-channel-row", has_text="2채널").first.click()
    page.wait_for_timeout(1200)

    for route, shot, place in (
        ("taerin-school", "399-05-school-channel.png", "school"),
        ("taerin-field", "399-06-field-channel.png", "field"),
    ):
        page.evaluate(f"() => {{ window.location.hash = '#/{route}'; }}")
        page.wait_for_timeout(2600)
        page.screenshot(path=os.path.join(out, shot))
        pill = page.locator(".taerin-channel-bar .taerin-channel-pill")
        text = pill.first.inner_text() if pill.count() else ""
        print(f"     · {route}: {text}", flush=True)
        check(f"③{route} 에서도 2채널 유지", "2채널" in text, text)
        # 채널 알약이 화면 안에 있고 위쪽 버튼과 겹치지 않는지
        boxes = page.evaluate(
            """() => {
              const pick = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return {l: r.left, r: r.right, t: r.top, b: r.bottom}; };
              return { pill: pick('.taerin-channel-bar .taerin-channel-pill'), exit: pick('.taerin-exit'), zone: pick('.taerin-field-zone') };
            }"""
        )
        if boxes.get("pill"):
            for key in ("exit", "zone"):
                other = boxes.get(key)
                if not other:
                    continue
                a, b = boxes["pill"], other
                dx = min(a["r"], b["r"]) - max(a["l"], b["l"])
                dy = min(a["b"], b["b"]) - max(a["t"], b["t"])
                check(f"③{route} 채널 알약 ↔ {key} 안 겹침", dx <= 0 or dy <= 0, {"pill": a, key: b})
    check("③콘솔오류없음", not real_errors(errors), real_errors(errors)[:3])
    page.close()
    context.close()


# ------------------------------------------------------------------ ④ 전체 채팅
def world_chat(browser, base: str, out: str) -> None:
    print("... 390×844 · ④ [전체] 채팅 + 머리 위 말풍선", flush=True)
    context, page, errors, _mock = open_world(browser, base)
    page.wait_for_timeout(2600)
    bubble = page.locator(".taerin-world-say-bubble.is-friend")
    check("④같은 공간 친구 머리 위 말풍선", bubble.count() > 0, bubble.count())
    page.screenshot(path=os.path.join(out, "399-07-world-bubble.png"))

    page.locator(".taerin-world-chat-more").first.click()
    page.wait_for_timeout(500)
    tabs = page.evaluate("() => Array.from(document.querySelectorAll('.taerin-chat-tab')).map((el) => el.innerText)")
    print(f"     · 탭: {tabs}", flush=True)
    check("④[전체] 탭이 있음", any("전체" in tab for tab in tabs), tabs)
    check("④[귓속말] 탭이 있음", any("귓속말" in tab for tab in tabs), tabs)

    page.locator(".taerin-world-chat-form input").fill("반가워요! 같이 걸어요")
    page.locator(".taerin-world-chat-send").click()
    page.wait_for_timeout(1500)
    log = page.evaluate("() => Array.from(document.querySelectorAll('.taerin-world-chat-log li')).map((el) => el.innerText.replace(/\\n/g, ' '))")
    print(f"     · 기록: {log[-3:]}", flush=True)
    check("④내 전체 채팅이 기록에 남음", any("같이 걸어요" in row for row in log), log[-3:])
    check("④친구의 전체 채팅도 보임", any("마을 사람들 안녕" in row for row in log), log[-3:])
    page.screenshot(path=os.path.join(out, "399-08-world-chat.png"))
    check("④콘솔오류없음", not real_errors(errors), real_errors(errors)[:3])
    page.close()
    context.close()


# ------------------------------------------------------------------ ⑤ 귓속말
def whisper(browser, base: str, out: str) -> None:
    print("... 390×844 · ⑤ 귓속말 분홍 알림 + 눌러서 답장", flush=True)
    context, page, errors, mock = open_world(browser, base)
    mock.whisper_pending = True
    page.wait_for_timeout(3000)
    alert = page.locator(".taerin-whisper-alert")
    check("⑤분홍 귓속말 카드가 뜸", alert.count() > 0, alert.count())
    if alert.count():
        text = alert.first.inner_text()
        print(f"     · 알림: {text}", flush=True)
        check("⑤`🔒 친구님의 귓속말` 표시", "🔒" in text and f"{FRIEND}님의 귓속말" in text, text)
        color = page.evaluate(
            "() => { const el = document.querySelector('.taerin-whisper-alert'); const s = getComputedStyle(el); return s.backgroundImage; }"
        )
        check("⑤분홍·보라 계열 색", "linear-gradient" in str(color), color)
        page.screenshot(path=os.path.join(out, "399-09-whisper-alert.png"))
        # 상단 HUD(나가기·속도·습격 타이머·채널·미니맵)와 겹치지 않아야 합니다.
        boxes = page.evaluate(
            """() => {
              const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return {l: r.left, r: r.right, t: r.top, b: r.bottom}; };
              return {
                alert: rect(document.querySelector('.taerin-whisper-alert')),
                left: rect(document.querySelector('.taerin-world-corner.is-left')),
                right: rect(document.querySelector('.taerin-world-corner.is-right')),
                defense: rect(document.querySelector('.taerin-world-defense')),
              };
            }"""
        )
        for key in ("left", "right", "defense"):
            a, b = boxes.get("alert"), boxes.get(key)
            if not a or not b:
                continue
            dx = min(a["r"], b["r"]) - max(a["l"], b["l"])
            dy = min(a["b"], b["b"]) - max(a["t"], b["t"])
            check(f"⑤귓속말 카드 ↔ 상단 {key} 안 겹침", dx <= 0 or dy <= 0, {"alert": a, key: b})

        alert.first.click()
        page.wait_for_timeout(900)
        placeholder = page.evaluate(
            "() => { const el = document.querySelector('.taerin-world-chat-form input'); return el ? el.placeholder : ''; }"
        )
        print(f"     · 입력창: {placeholder}", flush=True)
        check("⑤누르면 바로 답장 모드", f"{FRIEND} 님에게 귓속말" in placeholder, placeholder)
        tab_whisper = page.evaluate(
            "() => { const el = document.querySelector('.taerin-chat-tab.is-whisper'); return el ? el.getAttribute('aria-selected') : ''; }"
        )
        check("⑤귓속말 탭이 켜짐", tab_whisper == "true", tab_whisper)
        page.screenshot(path=os.path.join(out, "399-10-whisper-reply.png"))

        # 기록에서 받은 귓속말은 보라색 계열로 구분됩니다
        row_bg = page.evaluate(
            "() => { const el = document.querySelector('.taerin-world-chat-log li.is-whisper'); return el ? getComputedStyle(el).backgroundColor : ''; }"
        )
        check("⑤귓속말 기록이 색으로 구분", "rgba" in str(row_bg), row_bg)
    check("⑤콘솔오류없음", not real_errors(errors), real_errors(errors)[:3])
    page.close()
    context.close()


# ------------------------------------------------------------------ ⑥ 우편함
def mailbox(browser, base: str, out: str) -> None:
    print("... 390×844 · ⑥ 우편함 빨간 점 · 답장 · 지우기", flush=True)
    context, page, errors, mock = open_world(browser, base)
    page.wait_for_timeout(1500)
    page.locator(".taerin-world-menu-toggle").first.click()
    page.wait_for_timeout(500)
    badge = page.evaluate("() => Array.from(document.querySelectorAll('.taerin-world-menu-count')).map((el) => el.innerText)")
    check("⑥메뉴에 새 편지 배지", any(str(number).isdigit() for number in badge), badge)
    page.locator(".taerin-world-menu-item", has_text="우체통").first.click()
    page.wait_for_timeout(1200)
    dot = page.locator(".taerin-mail-dot, .taerin-mail-letter.is-new")
    check("⑥우편함에 빨간 점", dot.count() > 0, dot.count())
    page.screenshot(path=os.path.join(out, "399-11-mailbox.png"))

    page.locator(".taerin-mail-letter-head").first.click()
    page.wait_for_timeout(400)
    buttons = page.evaluate("() => Array.from(document.querySelectorAll('.taerin-mail-letter-body button')).map((el) => el.innerText.trim())")
    print(f"     · 편지 단추: {buttons}", flush=True)
    check("⑥답장하기 단추", any("답장" in text for text in buttons), buttons)
    check("⑥지우기 단추", any("지우기" in text for text in buttons), buttons)

    page.locator(".taerin-mail-reply").first.click()
    page.wait_for_timeout(400)
    to_value = page.evaluate("() => { const el = document.querySelector('.taerin-mail-field input'); return el ? el.value : ''; }")
    check("⑥답장 누르면 받는 사람이 채워짐", to_value == FRIEND, to_value)

    page.locator(".taerin-mail-tabs button").first.click()
    page.wait_for_timeout(300)
    # 편지가 이미 펼쳐져 있으면 그대로, 접혀 있으면 한 번 눌러 폅니다.
    if page.locator(".taerin-mail-letter-body").count() == 0:
        page.locator(".taerin-mail-letter-head").first.click()
        page.wait_for_timeout(300)
    page.locator(".taerin-mail-delete").first.click()
    page.wait_for_timeout(300)
    confirm_text = page.locator(".taerin-mail-delete").first.inner_text()
    check("⑥한 번 더 눌러 확인", "정말" in confirm_text, confirm_text)
    page.locator(".taerin-mail-delete").first.click()
    page.wait_for_timeout(1200)
    check("⑥지우기가 서버에 전달됨", mock.deleted_mail is True, mock.deleted_mail)
    page.screenshot(path=os.path.join(out, "399-12-mail-deleted.png"))
    check("⑥콘솔오류없음", not real_errors(errors), real_errors(errors)[:3])
    page.close()
    context.close()


# ------------------------------------------------------------------ ⑦ 하단 비겹침
def layout(browser, base: str, out: str) -> None:
    print("... 390×844 · ⑦ 하단 채팅창·친구·조이스틱·장소 비겹침", flush=True)
    context, page, errors, _mock = open_world(browser, base)
    boxes = page.evaluate(
        """() => {
          const one = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return {l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height)}; };
          return {
            chat: one('.taerin-world-chatbar'),
            friends: one('.taerin-world-friends-btn'),
            stick: one('.taerin-world-stick, .taerin-stick, [aria-label="이동 조이스틱"]'),
            dock: one('.taerin-world-dock-toggle, [data-edit-id="world-dock"]'),
            channel: one('.taerin-channel-pill'),
          };
        }"""
    )
    print(f"     · 자리: {json.dumps(boxes, ensure_ascii='false')}", flush=True)

    def overlap(a, b):
        if not a or not b:
            return 0
        dx = min(a["r"], b["r"]) - max(a["l"], b["l"])
        dy = min(a["b"], b["b"]) - max(a["t"], b["t"])
        return max(0, dx) * max(0, dy)

    pairs = [("chat", "friends"), ("chat", "stick"), ("chat", "dock"), ("friends", "stick"), ("channel", "chat")]
    for left, right in pairs:
        area = overlap(boxes.get(left), boxes.get(right))
        check(f"⑦{left} ↔ {right} 안 겹침", area == 0, {"area": area, left: boxes.get(left), right: boxes.get(right)})

    for key in ("chat", "friends", "stick", "dock"):
        box = boxes.get(key)
        if not box:
            report[f"⑦{key} 없음"] = {"ok": None, "detail": "화면에 없음"}
            continue
        check(f"⑦{key} 화면 안", box["l"] >= 0 and box["r"] <= 390 and box["t"] >= 0 and box["b"] <= 844, box)
    page.screenshot(path=os.path.join(out, "399-13-layout.png"))

    # 채팅을 펼친 상태에서도 겹치지 않아야 합니다(채팅창이 위로 자라는 순간).
    page.locator(".taerin-world-chat-more").first.click()
    page.wait_for_timeout(700)
    open_boxes = page.evaluate(
        """() => {
          const one = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return {l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom)}; };
          return {
            chat: one('.taerin-world-chatbar'),
            friends: one('.taerin-world-friends-btn'),
            stick: one('.taerin-world-stick, .taerin-stick, [aria-label="이동 조이스틱"]'),
            dock: one('.taerin-world-dock-toggle, [data-edit-id="world-places"]'),
          };
        }"""
    )
    print(f"     · 채팅 펼침: {json.dumps(open_boxes, ensure_ascii='false')}", flush=True)
    check("⑦채팅 펼치면 친구 버튼이 숨음", open_boxes.get("friends") is None, open_boxes.get("friends"))
    check("⑦채팅 펼치면 장소 토글이 숨음", open_boxes.get("dock") is None, open_boxes.get("dock"))
    check("⑦채팅 펼쳐도 조이스틱과 안 겹침", overlap(open_boxes.get("chat"), open_boxes.get("stick")) == 0, open_boxes)
    page.screenshot(path=os.path.join(out, "399-14-layout-chat-open.png"))
    check("⑦콘솔오류없음", not real_errors(errors), real_errors(errors)[:3])
    page.close()
    context.close()


SECTIONS = {
    "auto": channel_auto,
    "overflow": channel_overflow,
    "switch": channel_switch,
    "map": channel_keep_on_map,
    "chat": world_chat,
    "whisper": whisper,
    "mail": mailbox,
    "layout": layout,
}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/workspace/downloads/taerin-v399")
    parser.add_argument("--port", type=int, default=8939)
    # 3D 마을을 매번 새로 띄우면 오래 걸립니다 — 한 번에 몇 개씩 나눠 돌릴 수 있게.
    parser.add_argument("--only", default="", help="auto,overflow,switch,map,chat,whisper,mail,layout")
    args = parser.parse_args()
    os.makedirs(args.out, exist_ok=True)
    picked = [name.strip() for name in args.only.split(",") if name.strip()] or list(SECTIONS)
    unknown = [name for name in picked if name not in SECTIONS]
    if unknown:
        raise SystemExit(f"모르는 구역: {unknown} (가능: {list(SECTIONS)})")

    handler = partial(SimpleHTTPRequestHandler, directory=DIST)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{args.port}/"

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=LAUNCH)
        try:
            for name in picked:
                SECTIONS[name](browser, base, args.out)
        finally:
            browser.close()
    server.shutdown()

    report["problems"] = problems
    report_name = "report-v399.json" if len(picked) == len(SECTIONS) else f"report-v399-{'-'.join(picked)}.json"
    with open(os.path.join(args.out, report_name), "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ 모두 통과' if not problems else '❌ 실패: ' + ', '.join(problems)}")
    print("스크린샷:", args.out)
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
