import { useEffect, useState } from "react";

/**
 * 의존성 없는 해시 라우터.
 *
 * 정적 호스팅(GitHub Pages, S3 등)에서 새로고침해도 404가 나지 않도록
 * `#/privacy` 같은 해시 경로만 사용합니다.
 *  - `#/` 또는 빈 해시 → 2D 테스트 입구(허브) — v3.18.0
 *  - `#/light` · `#/deep` → 행동 MBTI(라이트 8문항) · 심층 MBTI(15문항) 바로 시작 — v3.18.4
 *  - `#/taerin` · `#/world` → 🗺️ 3D 태린이 지도 (원할 때만 들어가는 3D 마을)
 *  - `#/?room=ABCD` · `?room=ABCD` · `?view=world` → 파티·초대 링크는 바로 3D 마을
 *  - `#/kids` → 어린이·초등 동물 테스트 입구
 *  - `#/mz` → MZ 일상·센스 테스트 입구
 *  - `#/survival` → 🎒 서바이벌 행동 MBTI 입구
 *  - `#/taerin` → 🗺️ 태린이 지도 (마을 4곳)
 *  - `#/taerin-color` → 🎨 색깔 MBTI
 *  - `#/taerin-lounge` → 🛋️ 휴게실 (색깔 기억 · 색깔 스피드)
 *  - `#/taerin-school` → 🏫 학교 (4교시 · 12문항 멀티 시험)
 *  - `#/taerin-study` → 📚 독서실 (1인용 계단식 난이도 연습)
 *  - `#/taerin-avatar` → 🧑‍🎨 내 아바타 꾸미기 (접속 키 저장)
 *  - `#/taerin-home` → 🏠 마이홈 (내 집 꾸미기 · BGM · 상점)
 *  - `#/taerin-hunt` → ⚔️ 사냥터 방 (하나로 이어진 야외 필드 · 존 1→2→3→보스)
 *  - `#/taerin-gather` → 🌾 채집·낚시 방 (채집 필드 + 강가 다인원 낚시터)
 *  - `#/taerin-dungeon` → 🏰 파티 던전 방 (1~10번 보스 · 무기/방어구 드롭 · +50 합성)
 *  - `#/about` → 사이트 소개 / 이용안내
 *  - `#/privacy` → 개인정보처리방침
 *  - `#/contact` → 문의 안내
 */

export const ROUTES = [
  "home",
  "light",
  "deep",
  "kids",
  "mz",
  "survival",
  "taerin",
  "taerin-color",
  "taerin-lounge",
  "taerin-school",
  "taerin-study",
  "taerin-avatar",
  "taerin-home",
  "taerin-hunt",
  "taerin-gather",
  "taerin-dungeon",
  "about",
  "privacy",
  "contact",
] as const;
export type Route = (typeof ROUTES)[number];

const ALIASES: Record<string, Route> = {
  "": "home",
  home: "home",
  game: "home",
  /* ⚡ v3.18.4 — 결과 공유 링크가 주던 `#/light`·`#/deep` 이 별칭 없이 home 으로 빠지던 문제 수정 */
  light: "light",
  lite: "light",
  "lite-mode": "light",
  deep: "deep",
  precision: "deep",
  kids: "kids",
  child: "kids",
  children: "kids",
  animal: "kids",
  animals: "kids",
  mz: "mz",
  sense: "mz",
  daily: "mz",
  survival: "survival",
  survive: "survival",
  taerin: "taerin",
  map: "taerin",
  /* 🌍 v3.18.0 — 3D 마을을 직접 여는 옛/별칭 주소 */
  world: "taerin",
  "3d": "taerin",
  "taerin/world": "taerin",
  "taerin-world": "taerin",
  "taerin/color": "taerin-color",
  "taerin/color-mbti": "taerin-color",
  "taerin-color": "taerin-color",
  "taerin/color/mbti": "taerin-color",
  "taerin/lounge": "taerin-lounge",
  "taerin-lounge": "taerin-lounge",
  lounge: "taerin-lounge",
  "taerin/school": "taerin-school",
  "taerin-school": "taerin-school",
  school: "taerin-school",
  "taerin/study": "taerin-study",
  "taerin-study": "taerin-study",
  study: "taerin-study",
  library: "taerin-study",
  "taerin/avatar": "taerin-avatar",
  "taerin-avatar": "taerin-avatar",
  avatar: "taerin-avatar",
  myavatar: "taerin-avatar",
  "taerin/home": "taerin-home",
  "taerin-home": "taerin-home",
  myhome: "taerin-home",
  house: "taerin-home",
  /* 🏞️ v3.11.0 — 옛 주소(마을 외곽 필드·호수 낚시터)는 두 방으로 넘깁니다. */
  "taerin/hunt": "taerin-hunt",
  "taerin-hunt": "taerin-hunt",
  hunt: "taerin-hunt",
  hunting: "taerin-hunt",
  "taerin/field": "taerin-hunt",
  "taerin-field": "taerin-hunt",
  field: "taerin-hunt",
  "taerin/gather": "taerin-gather",
  "taerin-gather": "taerin-gather",
  gather: "taerin-gather",
  gathering: "taerin-gather",
  "taerin/lake": "taerin-gather",
  "taerin-lake": "taerin-gather",
  lake: "taerin-gather",
  fishing: "taerin-gather",
  forest: "taerin-gather",
  /* 🏰 v3.12.0 — 파티 던전 */
  "taerin/dungeon": "taerin-dungeon",
  "taerin-dungeon": "taerin-dungeon",
  dungeon: "taerin-dungeon",
  party: "taerin-dungeon",
  boss: "taerin-dungeon",
  color: "taerin-color",
  about: "about",
  guide: "about",
  intro: "about",
  privacy: "privacy",
  policy: "privacy",
  contact: "contact",
  support: "contact",
};

export function parseRoute(hash: string): Route {
  const cleaned = hash
    .replace(/^#/, "")
    .replace(/^\/+/, "")
    .split("?")[0]
    .replace(/\/+$/, "")
    .trim()
    .toLowerCase();
  return ALIASES[cleaned] ?? "home";
}

export function routeHref(route: Route): string {
  return route === "home" ? "#/" : `#/${route}`;
}

/**
 * 🌍 v3.18.0 — 주소에 붙은 쿼리(해시 뒤 `?` + 검색창 `?`)를 순서대로 합쳐 읽습니다.
 * 같은 이름이 양쪽에 있으면 해시 쪽을 먼저 씁니다(`#/?room=AB12` · `?room=AB12` 둘 다 지원).
 */
export function readEntryParams(
  hash = typeof window !== "undefined" ? window.location.hash : "",
  search = typeof window !== "undefined" ? window.location.search : "",
): URLSearchParams {
  const merged = new URLSearchParams();
  const hashQuery = hash.includes("?") ? hash.slice(hash.indexOf("?") + 1) : "";
  if (hashQuery) {
    new URLSearchParams(hashQuery).forEach((value, key) => merged.set(key, value));
  }
  if (search) {
    new URLSearchParams(search.replace(/^\?/, "")).forEach((value, key) => {
      if (!merged.has(key)) merged.set(key, value);
    });
  }
  return merged;
}

/** 초대 방 코드 모양 — 서버와 같은 4자리(혼동되는 0·1·I·O 제외) */
const WORLD_ROOM_CODE = /^[2-9A-HJ-NP-Z]{4}$/;

/**
 * 🏘️ v3.18.0 — 지금 주소가 **3D 태린이 지도**로 바로 열려야 하는 주소인지 판단합니다.
 *
 * - `#/taerin` · `#/world` (지도 경로 자체)
 * - `#/?view=world` · `?view=world` (첫 화면 주소에 view=world 를 붙인 공유용 링크)
 * - `#/?room=AB12` · `?room=AB12` (파티·친구 초대 링크 — 기존 공유 링크 100% 호환)
 *
 * 기본 첫 화면(`#/` · 빈 해시)은 여기에 해당하지 않아 2D 테스트 입구가 먼저 열립니다.
 */
export function isWorldEntry(
  route: Route,
  hash = typeof window !== "undefined" ? window.location.hash : "",
  search = typeof window !== "undefined" ? window.location.search : "",
): boolean {
  if (route === "taerin") return true;
  if (route !== "home") return false;
  const params = readEntryParams(hash, search);
  const view = (params.get("view") ?? "").trim().toLowerCase();
  if (view === "world" || view === "3d") return true;
  const room = (params.get("room") ?? "").trim().toUpperCase();
  return WORLD_ROOM_CODE.test(room);
}

export function currentHash(): string {
  if (typeof window === "undefined") return "";
  return window.location.hash;
}

/**
 * 해시가 바뀔 때마다 현재 경로를 돌려줍니다.
 * v3.18.0 — 경로 이름은 그대로(`home`)여도 `#/?room=WXYZ` · `#/?view=world` 처럼
 * **해시 안의 쿼리만 바뀐 경우**에도 다시 그려지도록 위치가 바뀔 때마다 버전을 올립니다.
 * (그러지 않으면 허브 → 초대 링크로 같은 탭에서 이동할 때 3D 입구 판정이 굳어 있습니다.)
 */
export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(currentHash()));
  const [, setLocationVersion] = useState(0);

  useEffect(() => {
    const handleChange = () => {
      setRoute(parseRoute(currentHash()));
      setLocationVersion((value) => value + 1);
    };
    window.addEventListener("hashchange", handleChange);
    window.addEventListener("popstate", handleChange);
    // 다른 화면에서 돌아올 때 해시가 이미 바뀌어 있을 수 있어 한 번 맞춰 둡니다.
    handleChange();
    return () => {
      window.removeEventListener("hashchange", handleChange);
      window.removeEventListener("popstate", handleChange);
    };
  }, []);

  return route;
}

export const ROUTE_TITLES: Record<Route, string> = {
  home: "행동 MBTI 테스트 — 설문 없이 상황 선택으로 보는 무료 16유형 성격 검사",
  light: "행동 MBTI 라이트 — 8문항으로 바로 보는 16유형 성격 검사 | Behavior Code",
  deep: "심층 MBTI — 15문항 · LG·UT·ST·AN 심층 행동 코드 | Behavior Code",
  kids: "어린이·초등 동물 테스트 | Behavior Code",
  mz: "MZ 일상·센스 테스트 | Behavior Code",
  survival: "🎒 서바이벌 행동 MBTI | Behavior Code",
  taerin: "🗺️ 태린이 지도 · 3D 마을 | Behavior Code",
  "taerin-color": "🎨 색깔 MBTI · 태린이 지도 | Behavior Code",
  "taerin-lounge": "🛋️ 휴게실 · 태린이 지도 | Behavior Code",
  "taerin-school": "🏫 학교 · 태린이 지도 | Behavior Code",
  "taerin-study": "📚 독서실 · 태린이 지도 | Behavior Code",
  "taerin-avatar": "🧑‍🎨 내 아바타 꾸미기 · 태린이 지도 | Behavior Code",
  "taerin-home": "🏠 마이홈 — 내 집 꾸미기 · 태린이 지도 | Behavior Code",
  "taerin-hunt": "⚔️ 사냥터 방 — 존 1→2→3→보스 · 태린이 지도 | Behavior Code",
  "taerin-gather": "🌾 채집·낚시 방 — 채집 필드·강가 낚시 · 태린이 지도 | Behavior Code",
  "taerin-dungeon": "🏰 파티 던전 — 보스 1~10 · 드롭·+50 합성 · 태린이 지도 | Behavior Code",
  about: "사이트 소개 · 이용안내 | Behavior Code",
  privacy: "개인정보처리방침 | Behavior Code",
  contact: "문의 안내 | Behavior Code",
};

export const ROUTE_DESCRIPTIONS: Record<Route, string> = {
  home: "지루한 O/X 설문 대신 3D 마을에서 펼쳐지는 상황 선택으로 진짜 내 성격을 알아보세요. 행동 MBTI·심층 성향·어린이 동물·MZ 센스·AI 서바이벌 테스트까지, 회원가입·설치 없이 무료로 바로 시작!",
  light:
    "행동 MBTI 라이트 모드 — 상황 8개를 고르면 1분 만에 16유형과 심층 코드 잠정치가 나오는 무료 성격 검사. 회원가입·로그인 없이 바로 1번 문제로 이어집니다.",
  deep: "심층 MBTI — 상황 15개로 16유형과 LG·UT·ST·AN 심층 행동 코드의 단계까지 보는 무료 정밀 성격 검사. 회원가입·로그인 없이 바로 1번 문제로 이어집니다.",
  kids: "초등학생도 1초 만에 즐기는 어린이·초등 동물 테스트. 학교·쉬는 시간·급식·친구 상황 200문항 중 매번 10문항으로 16종 귀여운 동물 캐릭터와 칭찬 가득한 결과를 만나 보세요. 무료, 회원가입 없음.",
  mz: "단톡방·약속 취소·카페 자리·썸까지, 요즘 일상 200문항 중 매번 12문항으로 보는 MZ 일상·센스 테스트. 기분 좋은 칭찬과 유쾌한 팩폭 한 꼬집이 담긴 16종 결과를 친구에게 공유해 보세요. 무료.",
  survival:
    "아마존 정글·북극 얼음섬·화산 지대 등 6개 지역에서 물건 3개를 골라 3개의 위기를 넘기는 초등학생 서술형 MBTI. 내가 쓴 방법을 AI 선생님이 읽고 칭찬해 주는 서바이벌 행동 MBTI. 무료, 회원가입 없음.",
  taerin:
    "태린이 지도(태린이의 비밀 놀이터) — 3D 로우폴리 마을 길을 걸으며 색깔 마을·휴게실·학교·독서실·아바타 공방·서바이벌 행동 MBTI 언덕을 찾아가는 아이들 놀이터. 행동 MBTI·심층 MBTI·어린이 MBTI·MZ MBTI 건물도 같은 길 위에 있어요. 무료, 회원가입 없음.",
  "taerin-color":
    "좋아하는 색을 네 번 고르면 네 글자 MBTI가 나오는 색깔 MBTI. 진한 밤색·수채색·청록·로열 블루 중 끌리는 색을 고르는 재미로 보는 색깔 놀이예요. 무료, 회원가입 없음.",
  "taerin-lounge":
    "태린이 지도 휴게실 — 혼자 하는 색깔 기억 놀이와 방 코드로 친구와 겨루는 색깔 스피드를 한곳에서. 2~10명, 5라운드, 무료·회원가입 없음.",
  "taerin-school":
    "태린이 지도 학교 — 학년·반 명찰을 달고 4교시 12문항(국어·수학·영어·상식) 시험을 친구와 겨루는 교실. 문제마다 15초, 맞힌 개수가 같으면 걸린 시간이 짧은 사람이 이겨요. 2~10명, 무료·회원가입 없음.",
  "taerin-study":
    "태린이 지도 독서실 — 초등부터 대학·심화까지, 문제를 연속으로 맞히면 단계가 올라가는 1인용 문제 연습. 10문항마다 칭호와 명예의 명판 기록. 무료·회원가입 없음.",
  "taerin-avatar":
    "태린이 지도 내 아바타 꾸미기 — 헤어·눈·옷·소품·배경을 골라 나만의 캐릭터를 만들고, 닉네임과 자기만의 접속 키로 저장해 어느 기기에서든 불러오는 무료 놀이. 로그인 없음.",
  "taerin-home":
    "태린이 지도 마이홈 — 길 위의 내 집에서 벽지·바닥·가구를 바꾸고, 출석·공부·게임으로 모은 별로 산 가구와 무저작권 오리지널 BGM을 내 집에 놓아 두는 무료 꾸미기 놀이. 로그인 없음.",
  "taerin-hunt":
    "태린이 지도 사냥터 방 — 마을과 분리된 하나의 큰 야외 필드를 걸어 들어가며 존 1(초급)→존 2(중급)→존 3(상급)→보스의 둥지까지 이어지는 심리스 사냥. 보스는 처치 후 3~5분마다 다시 나오고, 남은 시간이 화면에 표시됩니다. 사냥한 재료는 마을 집 TV '1일 행동 MBTI' 기록으로 이어져요. 무료·로그인 없음.",
  "taerin-gather":
    "태린이 지도 채집·낚시 방 — 나무·돌·약초·열매를 모으는 채집 필드와, 필드 끝 강가에 8자리로 나뉜 다인원 낚시터가 한 방에 있습니다. 찌를 던지고 입질을 낚아채는 손맛 낚시와 12종 물고기 도감, 채집·낚시 기록은 마을 집 TV 로 이어져요. 무료·로그인 없음.",
  "taerin-dungeon":
    "태린이 지도 파티 던전 — 1번부터 10번까지 단계별로 강해지는 보스를 혼자서도 차례로 도전하는 방. 보스를 잡으면 무기·방어구가 확률로 떨어지고(아무것도 안 나오는 꽝도 있어요), 같은 무기를 합치면 +1부터 +50까지 강화됩니다. 강화 단계가 높을수록 성공은 줄고 실패·파괴는 커지며, 세 확률을 합성 전에 그대로 보여 줍니다. 던전 기록은 마을 집 TV '1일 행동 MBTI'로 이어져요. 무료·로그인 없음.",
  about:
    "행동 기반 MBTI·심층 성향 게임 Behavior Code의 목적, 라이트·심층 모드 이용 방법, 결과 읽는 법, 운영과 광고 방식을 안내합니다.",
  privacy:
    "Behavior Code 개인정보처리방침. 서버에 저장하지 않는 정보, 브라우저 localStorage 2종, Google AdSense 쿠키와 이용자의 권리, 문의 이메일을 안내합니다.",
  contact:
    "Behavior Code 문의 안내. 오류 제보, 콘텐츠 오류, 개인정보 관련 요청, 광고·제휴 문의를 보낼 수 있는 이메일과 공개 이슈 창구를 안내합니다.",
};
