import { useEffect, useState } from "react";

/**
 * 의존성 없는 해시 라우터.
 *
 * 정적 호스팅(GitHub Pages, S3 등)에서 새로고침해도 404가 나지 않도록
 * `#/privacy` 같은 해시 경로만 사용합니다.
 *  - `#/` 또는 빈 해시 → 게임(홈)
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
 *  - `#/taerin-field?zone=forest|mountain|ruins` → 🌲 마을 외곽 3D 필드 (채집·사냥)
 *  - `#/taerin-lake` → 🎣 전용 3D 호수 낚시터 (찌·입질·릴)
 *  - `#/about` → 사이트 소개 / 이용안내
 *  - `#/privacy` → 개인정보처리방침
 *  - `#/contact` → 문의 안내
 */

export const ROUTES = [
  "home",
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
  "taerin-field",
  "taerin-lake",
  "about",
  "privacy",
  "contact",
] as const;
export type Route = (typeof ROUTES)[number];

const ALIASES: Record<string, Route> = {
  "": "home",
  home: "home",
  game: "home",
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
  "taerin/field": "taerin-field",
  "taerin-field": "taerin-field",
  field: "taerin-field",
  "taerin/lake": "taerin-lake",
  "taerin-lake": "taerin-lake",
  lake: "taerin-lake",
  fishing: "taerin-lake",
  forest: "taerin-field",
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

export function currentHash(): string {
  if (typeof window === "undefined") return "";
  return window.location.hash;
}

/** 해시가 바뀔 때마다 현재 경로를 돌려줍니다. */
export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(currentHash()));

  useEffect(() => {
    const handleChange = () => setRoute(parseRoute(currentHash()));
    window.addEventListener("hashchange", handleChange);
    // 다른 화면에서 돌아올 때 해시가 이미 바뀌어 있을 수 있어 한 번 맞춰 둡니다.
    handleChange();
    return () => window.removeEventListener("hashchange", handleChange);
  }, []);

  return route;
}

export const ROUTE_TITLES: Record<Route, string> = {
  home: "행동 MBTI 게임 · 태린이 지도 | Behavior Code",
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
  "taerin-field": "🌲 마을 외곽 — 채집·사냥 · 태린이 지도 | Behavior Code",
  "taerin-lake": "🎣 호수 낚시터 — 찌·입질·릴 · 태린이 지도 | Behavior Code",
  about: "사이트 소개 · 이용안내 | Behavior Code",
  privacy: "개인정보처리방침 | Behavior Code",
  contact: "문의 안내 | Behavior Code",
};

export const ROUTE_DESCRIPTIONS: Record<Route, string> = {
  home: "설문 대신 상황 속 선택으로 MBTI 16유형과 LG·UT·ST·AN 심층 성향 코드를 읽는 무료 행동 MBTI 게임. 첫 화면이 3D 마을 길 태린이 지도(태린이의 비밀 놀이터)로 펼쳐지고, 행동 MBTI·심층 MBTI·어린이 MBTI·MZ MBTI·서바이벌 행동 MBTI를 그 길에서 골라 들어가요.",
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
  "taerin-field":
    "태린이 지도 마을 외곽 3D 필드 — 속삭임의 숲과 호수에서 나무·풀·물고기를, 거친 돌산과 광산에서 철·구리·수정을, 고대 유적 외곽에서 금광석·고철·마력 수정을 모아요. 사냥한 부품으로 🔨 공동 작업실에서 벽걸이 TV·별빛 소파 같은 가구를 만들어 내 집에 놓는 무료 놀이. 로그인 없음.",
  "taerin-lake":
    "태린이 지도 호수 낚시터 — 찌를 던지고 물고기 입질을 1.15초 안에 낚아채 릴 긴장 게이지를 감아 올리는 3D 손맛 낚시. 12종 물고기 도감과 별 보상, 무료·회원가입 없음.",
  about:
    "행동 기반 MBTI·심층 성향 게임 Behavior Code의 목적, 라이트·심층 모드 이용 방법, 결과 읽는 법, 운영과 광고 방식을 안내합니다.",
  privacy:
    "Behavior Code 개인정보처리방침. 서버에 저장하지 않는 정보, 브라우저 localStorage 2종, Google AdSense 쿠키와 이용자의 권리, 문의 이메일을 안내합니다.",
  contact:
    "Behavior Code 문의 안내. 오류 제보, 콘텐츠 오류, 개인정보 관련 요청, 광고·제휴 문의를 보낼 수 있는 이메일과 공개 이슈 창구를 안내합니다.",
};
