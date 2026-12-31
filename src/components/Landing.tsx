import { DEEP_CODE_INFO, DEEP_CODES, STAGE_LABEL } from "../data/deepCodes";
import { MBTI_PROFILES } from "../data/mbtiProfiles";
import type { StartMode } from "../engine/session";
import type { InviteDisplay } from "../lib/invite";
import type { SharedChallenge } from "../lib/share";
import type { ModeKey } from "../types/modeTest";
import type { ScenarioNode } from "../types/game";

interface LandingProps {
  onStart: (mode: StartMode) => void;
  /** 어린이(kids)·MZ(mz) 테스트 시작 */
  onStartMode?: (mode: ModeKey) => void;
  /** 🎒 서바이벌 행동 MBTI 시작 */
  onStartSurvival?: () => void;
  /** #/kids · #/mz 로 들어왔을 때 해당 카드를 눈에 띄게 */
  highlight?: ModeKey | null;
  /** #/survival 로 들어왔을 때 서바이벌 카드 강조 */
  survivalHighlight?: boolean;
  /** ⚡ v3.18.3 — 첫 화면 히어로에 **바로 보여 줄** 가벼운 행동 MBTI(라이트) 질문 1번 */
  heroQuestion?: ScenarioNode | null;
  /** 히어로의 질문 1번 보기를 골랐을 때 — 1번 답변을 안고 질문 2번으로 바로 이어집니다 */
  onHeroChoose?: (choiceId: string) => void;
  /** 🔗 v3.18.4 — `?r=모드:유형` 초대 링크로 들어왔을 때 맨 위에 띄우는 아주 슬림한 1줄 배너 */
  invite?: InviteDisplay | null;
  /** 배너의 [나도 해보기 →] — 클릭할 때만 그 모드를 시작합니다(자동 시작 금지) */
  onInviteStart?: () => void;
  /** 배너의 ✕ — 오늘 하루 이 초대 배너를 숨깁니다 */
  onInviteDismiss?: () => void;
  challenge?: SharedChallenge | null;
}

const FAQ_ITEMS: { q: string; a: string }[] = [
  {
    q: "설문 테스트와 무엇이 다른가요?",
    a: "설문은 '나는 ~한 편이다'라고 스스로 답합니다. 이 게임은 남은 자원과 상황이 주어졌을 때 실제로 무엇을 골랐는지를 봅니다. 같은 문장이라도 선택지마다 에너지와 신뢰도가 다르게 움직여, 판단의 우선순위가 드러납니다.",
  },
  {
    q: "얼마나 걸리나요?",
    a: "라이트 모드는 8문항으로 약 1~2분, 심층 모드는 15문항으로 약 3분입니다. 문항은 모드별 문제 은행(라이트 80문항, 심층 100문항)에서 축을 고르게 맞춰 매번 새로 뽑습니다. 선택 직후 짧은 피드백이 지나가고 다음 장면으로 넘어갑니다.",
  },
  {
    q: "MBTI 결과가 평소와 다르게 나왔어요.",
    a: "이 게임은 그날의 선택을 읽습니다. 컨디션, 상황, 최근의 고민에 따라 다른 글자가 나올 수 있습니다. 정확한 진단이 아니라 지금의 판단 경향을 보는 참고 자료로 봐 주세요.",
  },
  {
    q: "결과가 저장되나요? 회원가입이 필요한가요?",
    a: "회원가입과 로그인이 없습니다. 정밀·어린이·MZ 테스트의 선택과 결과는 서버로 전송되지 않고 브라우저 안에서만 계산됩니다. 서바이벌 MBTI만 서술형 풀이를 채점을 위해 서버로 보내며, 저장하지는 않습니다(자세한 내용은 개인정보처리방침 1-1). 최고 기록과 도전 횟수는 브라우저 저장소(localStorage)에만 남습니다.",
  },
  {
    q: "개인정보를 수집하나요?",
    a: "이름, 이메일, 전화번호, 위치 등 개인을 식별하는 정보를 수집하지 않습니다. 서바이벌 MBTI의 서술형 풀이는 채점을 위해서만 서버로 전달되고 저장하지 않습니다. 광고가 켜진 경우 Google AdSense가 쿠키를 사용할 수 있으며, 자세한 내용은 개인정보처리방침에 정리해 두었습니다.",
  },
  {
    q: "같은 문제가 또 나오나요?",
    a: "문제는 모드마다 200문항씩(축마다 50문항) 쌓아 둔 은행에서 축(EI·SN·TF·JP)을 고르게 맞춰 뽑습니다. 한 바퀴를 다 풀기 전에는 같은 문제가 다시 나오지 않습니다. 방금 푼 문항은 브라우저에만 기록해 두었다가 다음 판에서 먼저 피하고, 은행을 다 돌면 기록을 비우고 다시 시작합니다. 기록은 서버로 보내지 않습니다.",
  },
  {
    q: "광고를 꺼도 이용할 수 있나요?",
    a: "네. 광고 차단 프로그램이나 쿠키 차단을 사용해도 테스트, 결과, 챌린지가 모두 동작합니다. 리워드 광고는 도전 횟수 충전 같은 선택 기능에만 쓰이고, 실패하면 광고 없이 계속할 수 있습니다.",
  },
  {
    q: "결과를 공유하거나 친구와 비교할 수 있나요?",
    a: "결과 문구 복사와 도전장 링크 복사가 있습니다. 친구가 링크로 들어오면 첫 화면에 친구의 MBTI·주력 코드·챌린지 점수가 보이고, 같은 방식으로 도전해 기록을 겨룰 수 있습니다.",
  },
  {
    q: "어린이·초등 동물 테스트는 몇 살부터 할 수 있나요?",
    a: "글을 읽을 수 있는 초등학생이라면 바로 할 수 있습니다. 학교·쉬는 시간·급식·친구·놀이처럼 아이 눈높이 문항 200개 중 매번 10개를 뽑아 짧은 보기 3개씩 보여 주고, 결과는 영어 알파벳 대신 16종 동물 캐릭터와 칭찬으로 나옵니다. 부모님과 함께 봐도 좋습니다.",
  },
  {
    q: "서바이벌 행동 MBTI는 어떻게 하나요?",
    a: "아마존·북극·화산 등 6개 지역 중 하나를 고르고, 30가지 물건 중 3개를 가방에 넣어요. 3개의 위기마다 쓸 물건을 톡 누르고 '이 물건으로 어떻게 해결할까?'를 1~2줄 적어요. 1·2라운드는 바로 다음 위기로 넘어가고, 3라운드가 끝나면 세 답을 한 번에 모아 AI가 성향과 그 근거를 정리해 줘요. 결과는 16가지 동물 별명, 네 가지 성향의 행동 근거, 아쉬운 점·보완할 점·바라는 점, 물건 활용 분석으로 나와요. 정답은 없고 짧게 적어도 괜찮아요.",
  },
  {
    q: "MZ 일상·센스 테스트는 정밀 테스트와 무엇이 다른가요?",
    a: "정밀 테스트는 상황 속 자원 선택으로 MBTI와 심층 코드를 계산합니다. MZ 센스 테스트는 단톡방·약속 취소·카페 자리·썸처럼 요즘 일상 200문항 중 매번 12개를 가볍게 고르고, 결과는 '기분 좋은 칭찬 + 유쾌한 팩폭 한 꼬집'으로 읽는 재미에 맞췄습니다. 계산 방식은 같은 MBTI 4축입니다.",
  },
];

export function Landing({
  onStart,
  onStartMode,
  onStartSurvival,
  highlight = null,
  survivalHighlight = false,
  heroQuestion = null,
  onHeroChoose,
  invite = null,
  onInviteStart,
  onInviteDismiss,
  challenge = null,
}: LandingProps) {
  const types = Object.keys(MBTI_PROFILES);

  return (
    <div className={`app-shell landing${invite ? " landing--invite" : ""}`}>
      <div className="landing-inner">
        <main>
          {/* 🔗 v3.18.4 — 친구가 보낸 결과 초대 링크(`?r=모드:유형`)로 들어온 사람에게만 보이는
              아주 슬림한 1줄 배너. 히어로의 질문 1번·보기를 첫 화면(fold) 밖으로 밀지 않도록
              높이 42px·한 줄 고정이고, ✕ 를 누르면 오늘은 다시 보이지 않습니다. */}
          {invite ? (
            <div className="invite-strip" role="region" aria-label="친구의 결과 초대">
              <button
                className="invite-strip-main"
                type="button"
                aria-label={invite.ariaLabel}
                title={invite.ariaLabel}
                onClick={() => onInviteStart?.()}
              >
                <span className="invite-strip-mode" aria-hidden="true">
                  {invite.modeLabel}
                </span>
                <span className="invite-strip-text">{invite.bannerText}</span>
                <span className="invite-strip-go">나도 해보기 →</span>
              </button>
              <button
                className="invite-strip-close"
                type="button"
                aria-label="친구 결과 배너 닫기"
                onClick={() => onInviteDismiss?.()}
              >
                ✕
              </button>
            </div>
          ) : null}
          <p className="eyebrow">로그인도 아바타도 없이, 1초 만에 바로 시작</p>
          <h1 className="hero-title">
            행동으로 읽는
            <br />
            <span className="grad-text">성향 코드</span>
          </h1>
          <p className="lede">
            정답이 없는 상황 8~15개를 지나갑니다.
            <br />
            &ldquo;나는 ~한 편이다&rdquo;라고 답하는 대신, 그 순간 무엇을 했는지가 남습니다.
            <br />
            {heroQuestion ? (
              <>
                바로 아래 <strong>질문 1번</strong>을 골라도, 다른 테스트 카드를 눌러도 돼요.
              </>
            ) : (
              <>
                마음에 드는 테스트 카드를 누르면 <strong>바로 1번 문제</strong>가 열려요.
              </>
            )}
          </p>

          {/* ⚡ v3.18.3 — 첫 화면(2D 테스트 허브) 맨 위에 '가벼운 행동 MBTI' 질문 1번과 보기 3개를
              스크롤 없이 바로 보여 줍니다. 보기를 하나 고르면 별도 시작 화면 없이 곧바로 질문 2번으로
              이어지고, 보기가 아직 준비되기 전(정적 렌더)에는 예전 큰 시작 버튼이 그대로 자리를 지킵니다. */}
          <section className="hero-start" aria-label="가벼운 행동 MBTI 질문 1번 바로 시작">
            {heroQuestion ? (
              <>
                <div className="hero-q1-head">
                  <p className="hero-start-eyebrow">가벼운 행동 MBTI · 질문 1 / 8</p>
                  <span className="hero-q1-badge">1분 대표 테스트 · 무료 · 가입 없음</span>
                </div>
                <h2 className="hero-start-title hero-q1-title">{heroQuestion.headline}</h2>
                {heroQuestion.clue ? (
                  <p className="hero-start-desc hero-q1-desc">{heroQuestion.clue}</p>
                ) : null}
                <div className="hero-q1-choices" role="group" aria-label="질문 1번 선택지">
                  {heroQuestion.choices.map((choice, index) => (
                    <button
                      key={choice.id}
                      className="hero-q1-choice"
                      type="button"
                      aria-label={choice.label}
                      onClick={() => onHeroChoose?.(choice.id)}
                    >
                      <span className="hero-q1-key" aria-hidden="true">
                        {String.fromCharCode(65 + index)}
                      </span>
                      <span className="hero-q1-body">
                        <span className="hero-q1-label">{choice.shortLabel}</span>
                        {choice.detail ? (
                          <span className="hero-q1-detail">{choice.detail}</span>
                        ) : null}
                      </span>
                      <span className="hero-q1-go" aria-hidden="true">
                        →
                      </span>
                    </button>
                  ))}
                </div>
                <p className="hero-q1-note">
                  하나를 고르면 바로 질문 2번으로 이어져요 · 정답은 없어요
                </p>
              </>
            ) : (
              <>
                <p className="hero-start-eyebrow">1분 대표 테스트 · 무료 · 가입 없음</p>
                <h2 className="hero-start-title">가벼운 행동 MBTI</h2>
                <p className="hero-start-desc">
                  상황 8개를 고르면 1분 만에 MBTI 16유형이 나와요. 아바타도 로그인도 없이 바로 1번
                  문제로 이어집니다.
                </p>
                <button className="hero-start-btn" type="button" onClick={() => onStart("lite")}>
                  <span className="hero-start-btn-label">1분 만에 가볍게 시작하기 →</span>
                  <span className="hero-start-btn-sub">라이트 모드 · 8문항 · 약 1~2분</span>
                </button>
              </>
            )}
          </section>

          <ul className="hero-facts" aria-label="이용 요약">
            <li>회원가입 없음</li>
            <li>아바타 없이 바로 시작</li>
            <li>무료 · 테스트 6종</li>
            <li>라이트 1~2분 · 심층 약 3분</li>
          </ul>

          {challenge ? (
            <section className="friend-challenge" aria-label="친구의 도전장">
              <div className="friend-head">
                <span className="friend-tag">친구의 도전장</span>
                <span className="friend-score">
                  {challenge.s}
                  <em>점</em>
                </span>
              </div>
              <p className="friend-line">
                MBTI <strong>{challenge.m}</strong> ·{" "}
                <strong className={`code-text--${challenge.c.toLowerCase()}`}>{challenge.c}</strong>{" "}
                {DEEP_CODE_INFO[challenge.c].nameKo}
              </p>
              <p className="friend-sub">
                성향 싱크로율 {challenge.y}% · 5라운드 성향 결단 챌린지 기록입니다.
              </p>
              <button
                className="btn btn--primary btn--full"
                type="button"
                onClick={() => onStart("deep")}
              >
                나도 테스트 &amp; 기록 깨기
                <span className="btn-sub">진단을 마치면 바로 도전할 수 있어요</span>
              </button>
            </section>
          ) : null}

          <section className="mode-picker" aria-label="테스트 고르기">
            <div className="picker-head">
              <h2 className="picker-title">오늘 끌리는 테스트로 바로 시작해요</h2>
              <p className="picker-sub">
                행동·심층·어린이·MZ·색깔·서바이벌 MBTI까지 6가지 — 모두 무료이고 회원가입·아바타
                없이 카드를 누르면 바로 1번 문제가 열려요.
              </p>
            </div>

            <div className="picker-grid">
              <article className="picker-card picker-card--precision picker-card--lite">
                <div className="picker-head-row">
                  <span className="picker-emoji" aria-hidden="true">
                    🧭
                  </span>
                  <div>
                    <h3 className="picker-name">행동 MBTI</h3>
                    <p className="picker-desc">
                      정밀 행동 MBTI — 상황 속 선택으로 MBTI 16유형과 심층 코드를 가볍게.
                    </p>
                  </div>
                </div>
                <div className="picker-buttons">
                  <button className="mode-btn" type="button" onClick={() => onStart("lite")}>
                    <span className="mode-btn-tag">라이트 모드</span>
                    <span className="mode-btn-meta">약 1~2분 · 8상황</span>
                    <span className="mode-btn-cta">가볍게 시작하기 →</span>
                  </button>
                </div>
              </article>

              <article className="picker-card picker-card--precision picker-card--deep">
                <div className="picker-head-row">
                  <span className="picker-emoji" aria-hidden="true">
                    🔍
                  </span>
                  <div>
                    <h3 className="picker-name">심층 MBTI</h3>
                    <p className="picker-desc">
                      15개 상황으로 MBTI와 LG·UT·ST·AN 심층 행동 코드를 자세히.
                    </p>
                  </div>
                </div>
                <div className="picker-buttons">
                  <button
                    className="mode-btn mode-btn--deep"
                    type="button"
                    onClick={() => onStart("deep")}
                  >
                    <span className="mode-btn-tag">심층 모드</span>
                    <span className="mode-btn-meta">약 3분 · 15상황</span>
                    <span className="mode-btn-cta">정밀 분석 시작하기 →</span>
                  </button>
                </div>
              </article>

              <button
                className={`picker-card picker-card--kids${
                  highlight === "kids" ? " is-highlight" : ""
                }`}
                type="button"
                onClick={() => onStartMode?.("kids")}
              >
                <span className="picker-badge">어린이 MBTI · 초등 추천</span>
                <span className="picker-emoji" aria-hidden="true">
                  🐣
                </span>
                <span className="picker-name">어린이·초등 동물 테스트</span>
                <span className="picker-desc">
                  초등학생도 1초 만에 즐기는 귀여운 동물 찾기. 결과는 칭찬 가득한 동물 캐릭터로.
                </span>
                <span className="picker-meta">10문항 · 약 1분</span>
                <span className="picker-cta">동물 친구 만나러 가기 →</span>
              </button>

              <button
                className={`picker-card picker-card--survival${
                  survivalHighlight ? " is-highlight" : ""
                }`}
                type="button"
                onClick={() => onStartSurvival?.()}
              >
                <span className="picker-badge">물건 3개 · 서술형 탈출 게임</span>
                <span className="picker-emoji" aria-hidden="true">
                  🎒
                </span>
                <span className="picker-name">서바이벌 행동 MBTI</span>
                <span className="picker-desc">
                  아마존·북극·화산에서 물건 3개로 위기를 넘겨라! 세 번의 답을 한 번에 모아 AI가
                  내 방식과 그 근거를 짚어 줘요.
                </span>
                <span className="picker-meta">3라운드 · 서술형 · 약 2분</span>
                <span className="picker-cta">서바이벌 떠나기 →</span>
              </button>

              <button
                className={`picker-card picker-card--mz${
                  highlight === "mz" ? " is-highlight" : ""
                }`}
                type="button"
                onClick={() => onStartMode?.("mz")}
              >
                <span className="picker-badge">MZ MBTI · 요즘 일상</span>
                <span className="picker-emoji" aria-hidden="true">
                  ⚡
                </span>
                <span className="picker-name">MZ 일상·센스 테스트</span>
                <span className="picker-desc">
                  단톡방·약속·썸, 공감 100% 유쾌한 성향 찾기. 기분 좋은 칭찬으로 결과가 나와요.
                </span>
                <span className="picker-meta">12문항 · 약 2분</span>
                <span className="picker-cta">내 센스 확인하기 →</span>
              </button>

              <a className="picker-card picker-card--color" href="#/taerin-color?start=1">
                <span className="picker-badge">색깔 MBTI · 4라운드</span>
                <span className="picker-emoji" aria-hidden="true">
                  🎨
                </span>
                <span className="picker-name">색깔 MBTI</span>
                <span className="picker-desc">
                  좋아하는 색을 네 번 고르면 네 글자 MBTI가 나와요. 끌리는 색만 고르면 끝!
                </span>
                <span className="picker-meta">20색 × 4라운드 · 약 30초</span>
                <span className="picker-cta">색깔 고르러 가기 →</span>
              </a>
            </div>
          </section>

          {/* 🏘️ v3.18.0 — 3D 태린이 지도는 **원하는 사람만** 들어가는 선택 입구입니다.
              v3.18.2 — 대표 테스트 즉시 시작과 6개 테스트 카드(핵심 진입 동선) **아래로 한 단계 내려**
              테스트 전환이 먼저 보이게 했습니다. 삭제하지 않고 자연스럽게 접근할 수 있습니다. */}
          <a className="picker-card picker-card--taerin hub-world-banner" href="#/taerin">
            <span className="hub-world-icon" aria-hidden="true">
              🗺️
            </span>
            <span className="hub-world-body">
              <span className="picker-badge">원할 때만 · 선택 입장 · Made by 태린</span>
              <span className="picker-name">🏘️ 3D 태린이 지도 놀러가기 — 아바타·사냥·파티 던전</span>
              <span className="picker-desc">태린이의 비밀 놀이터 · 3D 마을 길</span>
            </span>
            <span className="hub-world-go" aria-hidden="true">
              입장 →
            </span>
          </a>

          <section className="play-tips" aria-label="플레이 팁">
            <h2 className="section-title">시작 전, 세 가지만</h2>
            <ul className="tip-list">
              <li>
                <span className="tip-no">TIP 1</span>
                <p>첫 직감을 고르세요. 오래 고민한 답보다 지금 실제로 할 행동이 더 정확합니다.</p>
              </li>
              <li>
                <span className="tip-no">TIP 2</span>
                <p>
                  남에게 좋은 답이 아니라 내가 편한 답을 고르세요. 정답은 없고, 점수도 없습니다.
                </p>
              </li>
              <li>
                <span className="tip-no">TIP 3</span>
                <p>
                  라이트 결과가 아쉬우면 심층 모드로 이어서 7개 상황을 더 진행할 수 있습니다. 앞선
                  선택은 그대로 유지됩니다.
                </p>
              </li>
            </ul>
          </section>

          <section className="code-legend" aria-label="심층 행동 코드 4축">
            <h2 className="section-title">심층 행동 코드 4축</h2>
            <p className="legend-intro">
              MBTI와 별개로, 결정할 때 무엇을 먼저 보는지를 1~5단계로 보여 줍니다.
            </p>
            <ul className="legend-list">
              {DEEP_CODES.map((code) => (
                <li key={code} className={`legend-item legend-item--${code.toLowerCase()}`}>
                  <span className="legend-code">{code}</span>
                  <span className="legend-body">
                    <span className="legend-name">{DEEP_CODE_INFO[code].nameKo}</span>
                    <span className="legend-desc">{DEEP_CODE_INFO[code].description}</span>
                  </span>
                </li>
              ))}
            </ul>
            <div className="stage-chips" aria-label="단계 표기">
              {([1, 2, 3, 4, 5] as const).map((stage) => (
                <span key={stage} className={`stage-chip stage-chip--${stage}`}>
                  {stage}단계 · {STAGE_LABEL[stage]}
                </span>
              ))}
            </div>
          </section>

          <section className="how-it-works" aria-label="진행 방식">
            <h2 className="section-title">이렇게 진행됩니다</h2>
            <ol className="step-list">
              <li>
                <span className="step-no">01</span>상황 카드와 남은 자원(에너지·신뢰도)을 봅니다.
              </li>
              <li>
                <span className="step-no">02</span>3~4개의 선택지 중 지금 끌리는 쪽을 고릅니다.
              </li>
              <li>
                <span className="step-no">03</span>선택이 쌓여 MBTI와 심층 코드·단계가 됩니다.
              </li>
              <li>
                <span className="step-no">04</span>결과 화면에서 5라운드 성향 챌린지로 직감을
                확인합니다.
              </li>
            </ol>
          </section>

          <section className="type-preview" aria-label="16가지 성향 유형">
            <h2 className="section-title">16가지 성향, 미리 보기</h2>
            <p className="legend-intro">
              결과 화면에서 만나는 유형 별칭입니다. 유형은 결과에 따라 정해지며, 미리 고를 수는
              없습니다.
            </p>
            <ul className="type-grid">
              {types.map((mbti) => (
                <li key={mbti} className="type-chip">
                  <span className="type-chip-code">{mbti}</span>
                  <span className="type-chip-title">{MBTI_PROFILES[mbti].title}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="faq" id="faq" aria-label="자주 묻는 질문">
            <h2 className="section-title">자주 묻는 질문</h2>
            <div className="faq-list">
              {FAQ_ITEMS.map((item) => (
                <details className="faq-item" key={item.q}>
                  <summary>{item.q}</summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </section>

          <section className="landing-links" aria-label="더 알아보기">
            <p>
              서비스 운영 방식과 결과 해석 기준은{" "}
              <a href="#/about" className="inline-link">
                사이트 소개 · 이용안내
              </a>
              에, 브라우저 저장 정보와 광고 쿠키는{" "}
              <a href="#/privacy" className="inline-link">
                개인정보처리방침
              </a>
              에 정리해 두었습니다.
            </p>
          </section>
        </main>

        <footer className="disclaimer">
          <p>
            이 결과는 의학적·심리학적 진단이 아니라, 게임 안에서 관찰된 선택 단서로 만든 성향
            프로파일입니다. 자본 리스크나 사행성 요소는 없습니다.
          </p>
          <p className="disclaimer-note">
            Behavior Code ·{" "}
            <a href="#/about" className="inline-link">
              이용안내
            </a>{" "}
            ·{" "}
            <a href="#/privacy" className="inline-link">
              개인정보처리방침
            </a>{" "}
            ·{" "}
            <a href="#/contact" className="inline-link">
              문의
            </a>
          </p>
        </footer>
      </div>
    </div>
  );
}
