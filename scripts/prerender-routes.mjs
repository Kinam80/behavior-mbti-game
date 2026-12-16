#!/usr/bin/env node
/**
 * 빌드 후처리: 안내 페이지의 정적 HTML 을 만들어 둡니다.
 *
 * 왜 필요한가
 *   - 이 앱은 해시 라우터라 화면 주소가 `#/about` 형태입니다. 그래서 `/about` 같은 경로는
 *     파일이 없어 GitHub Pages 가 404 로 응답합니다(애드센스 심사·검색엔진·링크 미리보기에는
 *     "없는 페이지"로 보임).
 *   - 그래서 dist/about/index.html 처럼 화면마다 실제 파일을 만들어 **HTTP 200** 으로 응답하게
 *     하고, 열리는 즉시 `#/about` 해시 주소로 넘깁니다.
 *
 * 자산 경로
 *   - 기본 base `./` 빌드에서는 `./assets/...` 를 `../assets/...` 로 바꿔 한 단계 깊은 폴더에서도
 *     같은 파일을 찾게 합니다.
 *   - `VITE_BASE_PATH=/behavior-mbti-game/` 처럼 절대 경로로 빌드했다면 바꿀 것이 없습니다.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(ROOT, "dist");

/** 공개 주소 — src/lib/site.ts 의 SITE_URL 과 같은 값이어야 합니다. */
const SITE_URL = "https://mbti.hancum.com/";

/** src/lib/router.ts 의 해시 경로와 src/lib/router.ts 의 제목·설명을 그대로 옮겨 적었습니다. */
const PAGES = [
  {
    route: "kids",
    title: "어린이·초등 동물 테스트 | Behavior Code",
    description:
      "초등학생도 1초 만에 즐기는 어린이·초등 동물 테스트. 학교·쉬는 시간·급식·친구 상황 10문항으로 16종 귀여운 동물 캐릭터와 칭찬 가득한 결과를 만나 보세요. 무료, 회원가입 없음.",
  },
  {
    route: "mz",
    title: "MZ 일상·센스 테스트 | Behavior Code",
    description:
      "단톡방·약속 취소·카페 자리·썸까지, 요즘 일상 12문항으로 보는 MZ 일상·센스 테스트. 기분 좋은 칭찬과 유쾌한 팩폭 한 꼬집이 담긴 16종 결과를 친구에게 공유해 보세요. 무료.",
  },
  {
    route: "survival",
    title: "🎒 서바이벌 행동 MBTI | Behavior Code",
    description:
      "아마존 정글·북극 얼음섬·화산 지대 등 6개 지역에서 물건 3개를 골라 3개의 위기를 넘기는 초등학생 서술형 MBTI. 내가 쓴 방법을 AI 선생님이 읽고 칭찬해 주는 서바이벌 행동 MBTI. 무료, 회원가입 없음.",
  },
  {
    route: "taerin",
    title: "🗺️ 태린이 지도 · 3D 마을 | Behavior Code",
    description:
      "태린이 지도(태린이의 비밀 놀이터) — 3D 로우폴리 마을 길을 걸으며 색깔 마을·휴게실·학교·독서실·아바타 공방·서바이벌 행동 MBTI 언덕을 찾아가는 아이들 놀이터. 행동 MBTI·심층 MBTI·어린이 MBTI·MZ MBTI 건물도 같은 길 위에 있어요. 무료, 회원가입 없음.",
  },
  {
    route: "taerin-color",
    title: "🎨 색깔 MBTI · 태린이 지도 | Behavior Code",
    description:
      "좋아하는 색을 네 번 고르면 네 글자 MBTI가 나오는 색깔 MBTI. 진한 밤색·수채색·청록·로열 블루 중 끌리는 색을 고르는 재미로 보는 색깔 놀이예요. 무료, 회원가입 없음.",
  },
  {
    route: "taerin-lounge",
    title: "🛋️ 휴게실 · 태린이 지도 | Behavior Code",
    description:
      "태린이 지도 휴게실 — 혼자 하는 색깔 기억 놀이와 방 코드로 친구와 겨루는 색깔 스피드를 한곳에서. 2~10명, 5라운드, 무료·회원가입 없음.",
  },
  {
    route: "taerin-school",
    title: "🏫 학교 · 태린이 지도 | Behavior Code",
    description:
      "태린이 지도 학교 — 학년·반 명찰을 달고 4교시 12문항(국어·수학·영어·상식) 시험을 친구와 겨루는 교실. 문제마다 15초, 맞힌 개수가 같으면 걸린 시간이 짧은 사람이 이겨요. 2~10명, 무료·회원가입 없음.",
  },
  {
    route: "taerin-study",
    title: "📚 독서실 · 태린이 지도 | Behavior Code",
    description:
      "태린이 지도 독서실 — 초등부터 대학·심화까지, 문제를 연속으로 맞히면 단계가 올라가는 1인용 문제 연습. 10문항마다 칭호와 명예의 명판 기록. 무료·회원가입 없음.",
  },
  {
    route: "taerin-avatar",
    title: "🧑‍🎨 내 아바타 꾸미기 · 태린이 지도 | Behavior Code",
    description:
      "태린이 지도 내 아바타 꾸미기 — 헤어·눈·옷·소품·배경을 골라 나만의 캐릭터를 만들고, 닉네임과 자기만의 접속 키로 저장해 어느 기기에서든 불러오는 무료 놀이. 로그인 없음.",
  },
  {
    route: "taerin-home",
    title: "🏠 마이홈 — 내 집 꾸미기 · 태린이 지도 | Behavior Code",
    description:
      "태린이 지도 마이홈 — 길 위의 내 집에서 벽지·바닥·가구를 바꾸고, 출석·공부·게임으로 모은 별로 산 가구와 무저작권 오리지널 BGM을 내 집에 놓아 두는 무료 꾸미기 놀이. 로그인 없음.",
  },
  {
    route: "taerin-hunt",
    title: "⚔️ 사냥터 방 — 존 1→2→3→보스 · 태린이 지도 | Behavior Code",
    description:
      "태린이 지도 사냥터 방 — 마을과 분리된 하나의 큰 야외 필드를 걸어 들어가며 존 1(초급)→존 2(중급)→존 3(상급)→보스의 둥지까지 이어지는 심리스 사냥. 보스는 처치 후 3~5분마다 다시 나오고 남은 시간이 표시됩니다. 무료·로그인 없음.",
  },
  {
    route: "taerin-gather",
    title: "🌾 채집·낚시 방 — 채집 필드·강가 낚시 · 태린이 지도 | Behavior Code",
    description:
      "태린이 지도 채집·낚시 방 — 나무·돌·약초·열매를 모으는 채집 필드와 필드 끝 강가의 8자리 다인원 낚시터. 찌를 던지고 입질을 낚아채는 손맛 낚시와 12종 물고기 도감. 무료·로그인 없음.",
  },
  {
    route: "taerin-dungeon",
    title: "🏰 파티 던전 — 보스 1~10 · 드롭·+50 합성 · 태린이 지도 | Behavior Code",
    description:
      "태린이 지도 파티 던전 — 1번부터 10번까지 단계별로 강해지는 보스를 혼자서도 차례로 도전하는 방. 보스를 잡으면 무기·방어구가 확률로 떨어지고(꽝도 있어요), 같은 무기를 합치면 +1부터 +50까지 강화됩니다. 무료·로그인 없음.",
  },
  {
    route: "about",
    title: "사이트 소개 · 이용안내 | Behavior Code",
    description:
      "행동 기반 MBTI·심층 성향 게임 Behavior Code의 목적, 라이트·심층 모드 이용 방법, 결과 읽는 법, 운영과 광고 방식을 안내합니다.",
  },
  {
    route: "privacy",
    title: "개인정보처리방침 | Behavior Code",
    description:
      "Behavior Code 개인정보처리방침. 서버에 저장하지 않는 정보, 브라우저 localStorage 2종, Google AdSense 쿠키와 이용자의 권리, 문의 이메일을 안내합니다.",
  },
  {
    route: "contact",
    title: "문의 안내 | Behavior Code",
    description:
      "Behavior Code 문의 안내. 오류 제보, 콘텐츠 오류, 개인정보 관련 요청, 광고·제휴 문의를 보낼 수 있는 이메일과 공개 이슈 창구를 안내합니다.",
  },
];

const indexPath = join(DIST, "index.html");
if (!existsSync(indexPath)) {
  console.error("❌ dist/index.html 이 없습니다. 먼저 vite build 를 실행하세요.");
  process.exit(1);
}

const source = readFileSync(indexPath, "utf8");

/**
 * 애드센스 소유권 확인용 메타 태그가 dist/index.html 에 있는지 검사합니다.
 * 아래 안내 페이지 3종은 이 HTML 을 복사해 만들기 때문에, 여기서 한 번만 확인하면
 * /about/·/privacy/·/contact/ 에도 같은 태그가 들어간 것이 보장됩니다.
 * (태그를 지우면 심사·소유권 확인이 풀리므로 빌드를 실패시킵니다.)
 */
const ADSENSE_CLIENT = "ca-pub-6398827381664797";
if (!source.includes(`google-adsense-account`) || !source.includes(ADSENSE_CLIENT)) {
  console.error(
    `❌ dist/index.html 에 애드센스 태그(<meta name="google-adsense-account" content="${ADSENSE_CLIENT}">)가 없습니다.`,
  );
  process.exit(1);
}

const nestedAssets = source
  .replaceAll('"./assets/', '"../assets/')
  .replaceAll("'./assets/", "'../assets/");

let made = 0;
for (const { route, title, description } of PAGES) {
  const hash = `../#/${route}`;
  const pageUrl = `${SITE_URL}${route}/`;
  const html = nestedAssets
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${title}</title>`)
    .replace(
      /(<link\s+rel="canonical"\s+href=")[^"]*(")/,
      `$1${pageUrl}$2`,
    )
    .replace(
      /(<meta\s+property="og:url"\s+content=")[^"]*(")/,
      `$1${pageUrl}$2`,
    )
    .replace(
      /(<meta\s+property="og:title"\s+content=")[^"]*(")/,
      `$1${title}$2`,
    )
    .replace(
      /(<meta\s+name="description"\s+content=")[^"]*(")/,
      `$1${description}$2`,
    )
    .replace(
      /(<meta\s+property="og:description"\s+content=")[^"]*(")/,
      `$1${description}$2`,
    )
    .replace(
      /(<meta\s+name="twitter:description"\s+content=")[^"]*(")/,
      `$1${description}$2`,
    )
    // v3.14.2 → v3.15.0 — 하위 정적 페이지도 공유 카드 제목이 루트와 섞이지 않게 twitter:title 도 바꿉니다.
    .replace(
      /(<meta\s+name="twitter:title"\s+content=")[^"]*(")/,
      `$1${title}$2`,
    )
    .replace(
      /<meta name="viewport"/,
      `<script>location.replace(${JSON.stringify(hash)});</script>\n    <meta name="viewport"`,
    )
    .replace(
      /<div id="root"><\/div>/,
      `<div id="root"></div>\n    <noscript><p style="padding:24px;font-family:sans-serif;color:#e7ebf5;background:#0b0d15">` +
        `이 화면은 자바스크립트가 필요합니다. <a href="${hash}" style="color:#8b7cff">여기</a>를 눌러 이동해 주세요.</p></noscript>`,
    );

  const dir = join(DIST, route);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), html);
  made += 1;
}

console.log(`✓ 안내 페이지 정적 HTML ${made}개 생성 (${PAGES.map((p) => p.route).join(", ")})`);
