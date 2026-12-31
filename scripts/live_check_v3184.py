"""🔗 v3.18.4 — 초대 링크 `?r=모드:유형` · `#/light`·`#/deep` 버그 수정 · 익명 `vid` 라이브 실기 점검.

    export LD_LIBRARY_PATH=/workspace/.chromium-libs/usr/lib/x86_64-linux-gnu:/workspace/.chromium-libs/lib/x86_64-linux-gnu:$LD_LIBRARY_PATH
    python3 scripts/live_check_v3184.py --base https://mbti.hancum.com/ --out /workspace/downloads

확인하는 것 (데스크톱 1280×720 + 모바일 390×844, 항상 `?qa=1` 로 통계 오염 방지)
  ① `?r=light:INTJ&qa=1` — 첫 화면(fold) 안에 슬림 배너(42px·한 줄) + 질문 1번 + 보기 전부,
     가림·겹침·잘림·가로 스크롤 없음 · 배너 문구 `친구가 INTJ 나왔대요! 나는 뭐 나올까?`
  ② 허브 `hub_view` 페이로드: ref=share · qa=true · vid(영문 소문자·숫자 16~32자) 포함
  ③ [나도 해보기] 클릭 전에는 자동 시작 없음 → 클릭 뒤에만 test_start(light) 정확히 1회, 같은 vid
  ④ `#/light` → 라이트 1 / 8 · `#/deep` → 심층 1 / 15 로 바로 열림(home 으로 안 빠짐)
     + test_start(light/deep) 한 번씩 · hub_view 없음
  ⑤ vid 는 localStorage `mbti:vid:v1` 에 저장되고 새로고침 뒤에도 같은 값 · 세션 id 와 별개
  ⑥ ✕ 를 누르면 오늘은 배너가 사라지고 새로고침해도 안 보임
  ⑦ 콘솔 오류 0건 · 페이지 오류 0건 · 실패한 네트워크 요청 0건
"""

from __future__ import annotations

import argparse
import json
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

LAUNCH = [
    "--use-gl=swiftshader",
    "--enable-webgl",
    "--ignore-gpu-blocklist",
    "--enable-unsafe-swiftshader",
]

DESKTOP = {"width": 1280, "height": 720}
MOBILE = {"width": 390, "height": 844}
MOBILE_UA = (
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 "
    "(KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
)

NOISE_TOKENS = (
    "adsbygoogle",
    "googlesyndication",
    "pagead2",
    "doubleclick",
    "googleads",
    "fundingchoicesmessages",
    "withgoogle.com",
    "favicon",
)

VID_PATTERN = r"^[a-z0-9]{16,32}$"

report: dict = {"checks": {}, "shots": [], "events": {}, "problems": []}
problems: list[str] = []


def check(name: str, ok: bool, detail=None) -> bool:
    report["checks"][name] = {"ok": bool(ok), "detail": detail}
    print(f"  {'✓' if ok else '✗'} {name}" + ("" if ok else f"   {str(detail)[:500]}"), flush=True)
    if not ok:
        problems.append(name)
        report["problems"].append(name)
    return ok


def is_noise(url: str, text: str = "") -> bool:
    blob = f"{url} {text}".lower()
    return any(token in blob for token in NOISE_TOKENS)


def shot(page, out: Path, name: str) -> str:
    path = str(out / name)
    page.screenshot(path=path)
    report["shots"].append(path)
    return path


def http_status(url: str) -> int:
    request = urllib.request.Request(url, headers={"User-Agent": MOBILE_UA})
    try:
        with urllib.request.urlopen(request, timeout=20) as response:  # noqa: S310
            return response.status
    except Exception as error:  # noqa: BLE001
        return int(getattr(error, "code", 0) or 0)


def wait_hub(page) -> None:
    page.wait_for_selector(".hero-q1-choice", timeout=30000)
    page.wait_for_selector(".mode-picker .picker-card", timeout=30000)
    page.wait_for_function("() => Boolean(document.querySelector('.hub-world-banner'))", timeout=30000)


def attach_page(page, errors: list[str], posts: list[dict], statuses: list[int], failed: list[dict]) -> None:
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))

    def on_request(request) -> None:
        if "/api/taerin/funnel" in request.url and request.method == "POST":
            try:
                payload = json.loads(request.post_data or "{}")
            except ValueError:
                payload = {"_raw": request.post_data}
            posts.append({"url": request.url, "payload": payload})

    def on_response(response) -> None:
        if "/api/taerin/funnel" in response.url and response.request.method == "POST":
            statuses.append(response.status)
        if response.status >= 400 and not is_noise(response.url):
            failed.append({"kind": "http", "status": response.status, "url": response.url})

    def on_failed(request) -> None:
        if not is_noise(request.url):
            failed.append({"kind": "requestfailed", "url": request.url, "failure": request.failure})

    page.on("request", on_request)
    page.on("response", on_response)
    page.on("requestfailed", on_failed)


def real_errors(errors: list[str]) -> list[str]:
    return [error for error in errors if not is_noise("", error)]


def wait_event(page, posts: list[dict], event: str, timeout: float = 8.0, count: int = 1, **match):
    deadline = time.time() + timeout
    while time.time() < deadline:
        hits = [
            post["payload"]
            for post in posts
            if post["payload"].get("event") == event
            and all(post["payload"].get(key) == value for key, value in match.items())
        ]
        if len(hits) >= count:
            return hits[count - 1]
        page.wait_for_timeout(120)
    return None


def count_event(posts: list[dict], event: str, **match) -> int:
    return sum(
        1
        for post in posts
        if post["payload"].get("event") == event
        and all(post["payload"].get(key) == value for key, value in match.items())
    )


GEOMETRY_JS = """() => {
  const rect = (sel) => {
    const el = typeof sel === 'string' ? document.querySelector(sel) : sel;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height) };
  };
  const choices = [...document.querySelectorAll('.hero-q1-choice')].map((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { ...rect(el), text: el.innerText.replace(/\\n/g, ' | '), topmost: Boolean(hit && (hit === el || el.contains(hit))) };
  });
  const strip = document.querySelector('.invite-strip');
  const stripMain = document.querySelector('.invite-strip-main');
  const stripText = document.querySelector('.invite-strip-text');
  const stripHit = stripMain ? stripMain.getBoundingClientRect() : null;
  const mainHit = stripHit ? document.elementFromPoint(stripHit.left + stripHit.width / 2, stripHit.top + stripHit.height / 2) : null;
  return {
    vw: window.innerWidth,
    vh: window.innerHeight,
    scrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    scrollY: window.scrollY,
    strip: rect('.invite-strip'),
    stripClose: rect('.invite-strip-close'),
    stripTopmost: Boolean(stripMain && mainHit && (mainHit === stripMain || stripMain.contains(mainHit) || (strip && strip.contains(mainHit)))),
    stripTextText: stripText ? stripText.textContent : '',
    stripTextClipped: stripText ? stripText.scrollWidth > stripText.clientWidth + 1 : null,
    hero: rect('.hero-start'),
    heroTitle: rect('.hero-q1-title'),
    heroTitleText: document.querySelector('.hero-q1-title')?.textContent || '',
    heroDesc: rect('.hero-q1-desc'),
    eyebrowText: document.querySelector('.hero-start-eyebrow')?.textContent || '',
    choices,
    note: rect('.hero-q1-note'),
    heroFacts: rect('.hero-facts'),
    modePicker: rect('.mode-picker'),
    banner: rect('.hub-world-banner'),
    cards: document.querySelectorAll('.mode-picker .picker-card').length,
    legacyHeroButton: Boolean(document.querySelector('.hero-start-btn')),
  };
}"""

WORST4_JS = """() => {
  const list = document.querySelector('.hero-q1-choices');
  if (!list) return null;
  const last = list.querySelector('.hero-q1-choice:last-child');
  const copy = last.cloneNode(true);
  list.appendChild(copy);
  const r = copy.getBoundingClientRect();
  const out = { choices: list.children.length, lastBottom: Math.round(r.bottom), vh: window.innerHeight, fits: Math.round(r.bottom) <= window.innerHeight };
  copy.remove();
  return out;
}"""


def overlap(a: dict | None, b: dict | None) -> bool:
    if not a or not b:
        return False
    return not (a["bottom"] <= b["top"] or b["bottom"] <= a["top"] or a["right"] <= b["left"] or b["right"] <= a["left"])


def check_invite_geometry(prefix: str, g: dict) -> None:
    strip = g["strip"]
    check(f"{prefix}-슬림 배너 존재", bool(strip), strip)
    check(
        f"{prefix}-배너 높이 ≤ 48px (한 줄 슬림)",
        bool(strip) and strip["height"] <= 48 and strip["height"] >= 36,
        strip,
    )
    check(f"{prefix}-배너 문구 '친구가 INTJ 나왔대요! 나는 뭐 나올까?'", g["stripTextText"] == "친구가 INTJ 나왔대요! 나는 뭐 나올까?", g["stripTextText"])
    check(f"{prefix}-배너 문구 잘림 없음", g["stripTextClipped"] is False, g["stripTextClipped"])
    check(f"{prefix}-배너가 첫 화면(fold) 안 · 가릴 것 없음", bool(strip) and strip["top"] >= 0 and g["stripTopmost"] is True, {"strip": strip, "topmost": g["stripTopmost"]})
    check(f"{prefix}-배너가 히어로·질문 1번과 겹치지 않음(위에 선다)", bool(strip) and bool(g["hero"]) and strip["bottom"] <= g["hero"]["top"], {"strip": strip, "hero": g["hero"]})
    check(f"{prefix}-질문 1번 제목 표시", len(g["heroTitleText"]) > 3 and bool(g["heroTitle"]), g["heroTitleText"])
    check(f"{prefix}-안내 문구 '질문 1 / 8'", "가벼운 행동 MBTI · 질문 1 / 8" in g["eyebrowText"], g["eyebrowText"])
    check(f"{prefix}-보기 3~4개 존재", 3 <= len(g["choices"]) <= 4, [c["text"] for c in g["choices"]])
    check(f"{prefix}-보기 높이 ≥ 44px", all(c["height"] >= 44 for c in g["choices"]), [c["height"] for c in g["choices"]])
    check(
        f"{prefix}-질문 1번·보기 모두 첫 화면(fold) 안에 보임(스크롤 없음)",
        g["scrollY"] == 0
        and bool(g["heroTitle"])
        and g["heroTitle"]["top"] >= 0
        and all(c["top"] >= 0 and c["bottom"] <= g["vh"] for c in g["choices"]),
        {"vh": g["vh"], "scrollY": g["scrollY"], "title": g["heroTitle"], "choices": [{"top": c["top"], "bottom": c["bottom"]} for c in g["choices"]]},
    )
    check(f"{prefix}-보기 모두 가려지지 않음(최상단 히트)", all(c["topmost"] for c in g["choices"]), [c["topmost"] for c in g["choices"]])
    check(
        f"{prefix}-보기가 히어로 카드 안에 잘림 없이 들어감",
        bool(g["hero"])
        and all(c["left"] >= g["hero"]["left"] - 1 and c["right"] <= g["hero"]["right"] + 1 and c["bottom"] <= g["hero"]["bottom"] + 1 for c in g["choices"]),
        {"hero": g["hero"], "choices": [{"left": c["left"], "right": c["right"], "bottom": c["bottom"]} for c in g["choices"]]},
    )
    check(f"{prefix}-히어로와 hero-facts 겹침 없음", not overlap(g["hero"], g["heroFacts"]), {"hero": g["hero"], "facts": g["heroFacts"]})
    check(f"{prefix}-가로 스크롤 없음", g["scrollWidth"] <= g["vw"] + 1 and g["bodyScrollWidth"] <= g["vw"] + 1, [g["scrollWidth"], g["bodyScrollWidth"], g["vw"]])
    check(f"{prefix}-6종 테스트 카드 유지", g["cards"] >= 6, g["cards"])
    check(f"{prefix}-옛 큰 시작 버튼(hero-start-btn) 없음", g["legacyHeroButton"] is False, g["legacyHeroButton"])


def new_context(browser, viewport: dict, ua: str | None = None, dsf: int = 1):
    return browser.new_context(
        viewport=viewport,
        device_scale_factor=dsf,
        has_touch=ua is not None,
        user_agent=ua,
    )


def run_invite(browser, base: str, out: Path, label: str, viewport: dict, ua: str | None, dsf: int, device: str) -> None:
    print(f"\n=== {label} — `?r=light:INTJ&qa=1` 초대 배너 + 질문 1번 fold + [나도 해보기] + vid ===", flush=True)
    context = new_context(browser, viewport, ua, dsf)
    page = context.new_page()
    errors: list[str] = []
    posts: list[dict] = []
    statuses: list[int] = []
    failed: list[dict] = []
    attach_page(page, errors, posts, statuses, failed)

    response = page.goto(f"{base}?r=light:INTJ&qa=1", wait_until="domcontentloaded")
    wait_hub(page)
    check(f"{label}-문서 HTTP 200", response is not None and response.status == 200, response.status if response else None)
    hub = wait_event(page, posts, "hub_view", timeout=8)
    check(f"{label}-hub_view 전송 · ref=share · qa:true", hub is not None and hub.get("ref") == "share" and hub.get("qa") is True, hub)
    if device == "mobile":
        check(f"{label}-hub_view device=mobile", hub is not None and hub.get("device") == "mobile", hub if hub else None)
    vid = (hub or {}).get("vid") or ""
    check(f"{label}-hub_view 페이로드에 vid 포함(영문 소문자·숫자 16~32자)", bool(vid) and __import__("re").match(VID_PATTERN, vid) is not None, vid)
    if hub:
        report["events"][f"{label}-hub_view"] = hub
    page.wait_for_timeout(600)

    g = page.evaluate(GEOMETRY_JS)
    worst4 = page.evaluate(WORST4_JS)
    report["events"][f"{label}_geometry"] = {**g, "worst4": worst4}
    shot(page, out, f"mbti-v3184-invite-{device}.png")
    check_invite_geometry(label, g)
    check(f"{label}-보기 4개(최악)도 첫 화면(fold) 안에 들어감", bool(worst4) and worst4["fits"] is True, worst4)

    # 배너의 [나도 해보기] 를 누르기 전에는 아무 테스트도 시작되지 않는다
    check(f"{label}-클릭 전에는 test_start 없음(자동 시작 금지)", count_event(posts, "test_start") == 0, [p["payload"] for p in posts])
    check(f"{label}-hub_view 는 한 번", count_event(posts, "hub_view") == 1, count_event(posts, "hub_view"))

    # vid 저장소
    stored = page.evaluate("() => window.localStorage.getItem('mbti:vid:v1')")
    check(f"{label}-localStorage `mbti:vid:v1` == 페이로드 vid", stored == vid, {"stored": stored, "vid": vid})
    presence = page.evaluate("() => window.localStorage.getItem('taerin:presence:v1') || ''")
    check(f"{label}-vid 는 세션 id(하루 회전)와 별개 값", bool(vid) and vid not in presence, {"vid": vid, "presence": presence[:60]})

    # [나도 해보기] 클릭 → 라이트 테스트 시작
    if ua:
        page.locator(".invite-strip-main").tap()
    else:
        page.locator(".invite-strip-main").click()
    start = wait_event(page, posts, "test_start", timeout=8, mode="light")
    check(f"{label}-[나도 해보기] → test_start(light) · qa:true", start is not None and start.get("qa") is True and start.get("ref") == "share", start)
    check(f"{label}-test_start 도 같은 vid", start is not None and start.get("vid") == vid, {"start": (start or {}).get("vid"), "hub": vid})
    if start:
        report["events"][f"{label}-test_start"] = start
    page.wait_for_selector(".scene-headline", timeout=20000)
    page.wait_for_timeout(400)
    hud = page.locator(".hud-count").inner_text().replace("\n", " ")
    check(f"{label}-클릭 뒤 라이트 1번 문제(1 / 8) 화면", "1 / 8" in hud, hud)
    check(f"{label}-test_start 는 정확히 1회", count_event(posts, "test_start", mode="light") == 1, count_event(posts, "test_start"))
    check(f"{label}-테스트 화면에는 배너 없음", page.locator(".invite-strip").count() == 0, page.locator(".invite-strip").count())
    shot(page, out, f"mbti-v3184-after-invite-start-{device}.png")

    check(f"{label}-퍼널 POST 모두 200", bool(statuses) and all(code == 200 for code in statuses), statuses)
    check(f"{label}-콘솔·페이지 오류 0건", not real_errors(errors), real_errors(errors)[:3])
    check(f"{label}-실패한 네트워크 요청 0건", not failed, failed[:5])
    report["events"][f"{label}-posts"] = [post["payload"] for post in posts]
    context.close()


def run_hash_routes(browser, base: str) -> None:
    print("\n=== `#/light` · `#/deep` — 공유 링크 버그 수정(바로 그 테스트가 열린다) ===", flush=True)
    for path, hud_expect, mode in (("#/light", "1 / 8", "light"), ("#/deep", "1 / 15", "deep")):
        context = new_context(browser, DESKTOP)
        page = context.new_page()
        errors: list[str] = []
        posts: list[dict] = []
        statuses: list[int] = []
        failed: list[dict] = []
        attach_page(page, errors, posts, statuses, failed)
        label = path.replace("#/", "hash-")
        response = page.goto(f"{base}?qa=1{path}", wait_until="domcontentloaded")
        try:
            page.wait_for_selector(".scene-headline", timeout=20000)
        except Exception:  # noqa: BLE001
            pass
        page.wait_for_timeout(700)
        check(f"{label}-문서 HTTP 200", response is not None and response.status == 200, response.status if response else None)
        check(f"{label}-주소 해시 유지", path in page.url, page.url)
        hud_loc = page.locator(".hud-count")
        hud = hud_loc.inner_text().replace("\n", " ") if hud_loc.count() else ""
        check(f"{label}-바로 그 테스트가 열림({hud_expect})", hud_expect in hud, hud)
        check(f"{label}-hero 질문(랜딩)으로 빠지지 않음", page.locator(".hero-q1-choice").count() == 0, page.locator(".hero-q1-choice").count())
        start = wait_event(page, posts, "test_start", timeout=8, mode=mode)
        check(f"{label}-test_start({mode}) · qa:true", start is not None and start.get("qa") is True, start)
        check(f"{label}-test_start 는 정확히 1회", count_event(posts, "test_start") == 1, count_event(posts, "test_start"))
        check(f"{label}-hub_view 없음(허브를 거치지 않음)", count_event(posts, "hub_view") == 0, count_event(posts, "hub_view"))
        check(f"{label}-퍼널 POST 모두 200", bool(statuses) and all(code == 200 for code in statuses), statuses)
        check(f"{label}-콘솔·페이지 오류 0건", not real_errors(errors), real_errors(errors)[:3])
        check(f"{label}-실패한 네트워크 요청 0건", not failed, failed[:5])
        if start:
            report["events"][f"{label}-test_start"] = start
        report["events"][f"{label}-posts"] = [post["payload"] for post in posts]
        context.close()


def run_dismiss_and_persist(browser, base: str, out: Path) -> None:
    print("\n=== ✕ 닫기(하루 기억) · 새로고침 뒤 vid 유지 ===", flush=True)
    context = new_context(browser, DESKTOP)
    page = context.new_page()
    errors: list[str] = []
    posts: list[dict] = []
    statuses: list[int] = []
    failed: list[dict] = []
    attach_page(page, errors, posts, statuses, failed)
    page.goto(f"{base}?r=kids:ENFP&qa=1", wait_until="domcontentloaded")
    wait_hub(page)
    page.wait_for_timeout(500)
    check("dismiss-처음에는 kids 초대 배너가 보임", page.locator(".invite-strip").count() == 1, page.locator(".invite-strip").count())
    text = page.locator(".invite-strip-text").inner_text() if page.locator(".invite-strip-text").count() else ""
    check("dismiss-문구 '친구가 ENFP 나왔대요! 나는 뭐 나올까?'", text == "친구가 ENFP 나왔대요! 나는 뭐 나올까?", text)
    vid_before = page.evaluate("() => window.localStorage.getItem('mbti:vid:v1')")
    page.locator(".invite-strip-close").click()
    page.wait_for_timeout(400)
    check("dismiss-✕ 를 누르면 배너가 사라짐", page.locator(".invite-strip").count() == 0, page.locator(".invite-strip").count())
    saved = page.evaluate("() => window.localStorage.getItem('mbti:invite_dismiss:v1')")
    check("dismiss-닫은 기록이 오늘 날짜·초대 값으로 남음", bool(saved) and "kids:ENFP" in saved, saved)
    # 새로고침해도 그날은 배너가 다시 안 보이고, vid 는 같은 값
    page.reload(wait_until="domcontentloaded")
    wait_hub(page)
    page.wait_for_timeout(500)
    check("dismiss-새로고침 뒤에도 오늘은 배너 없음", page.locator(".invite-strip").count() == 0, page.locator(".invite-strip").count())
    vid_after = page.evaluate("() => window.localStorage.getItem('mbti:vid:v1')")
    check("vid-새로고침 뒤에도 같은 vid 유지", bool(vid_before) and vid_before == vid_after, {"before": vid_before, "after": vid_after})
    check("dismiss-질문 1번은 그대로", page.locator(".hero-q1-choice").count() >= 3, page.locator(".hero-q1-choice").count())
    check("dismiss-콘솔·페이지 오류 0건", not real_errors(errors), real_errors(errors)[:3])
    check("dismiss-실패한 네트워크 요청 0건", not failed, failed[:5])
    shot(page, out, "mbti-v3184-invite-dismissed-desktop.png")
    context.close()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="https://mbti.hancum.com/")
    parser.add_argument("--out", default="/workspace/downloads")
    parser.add_argument("--name", default="report-mbti-v3184")
    args = parser.parse_args()
    if not args.base.endswith("/"):
        args.base += "/"
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    status = http_status(args.base + "?qa=1")
    check("live-HTTP 200 (Python UA)", status == 200, status)

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=LAUNCH)
        run_invite(browser, args.base, out, "desktop", DESKTOP, None, 1, "desktop")
        run_invite(browser, args.base, out, "mobile", MOBILE, MOBILE_UA, 2, "mobile")
        run_hash_routes(browser, args.base)
        run_dismiss_and_persist(browser, args.base, out)
        browser.close()

    report["problems"] = problems
    report_path = out / f"{args.name}.json"
    with open(report_path, "w", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
    print(f"\n{'✅ v3.18.4 모두 통과' if not problems else '❌ v3.18.4 실패: ' + ', '.join(problems)}")
    print(f"   스크린샷 {len(report['shots'])}장 · 보고서 {report_path}")
    return 0 if not problems else 1


if __name__ == "__main__":
    raise SystemExit(main())
