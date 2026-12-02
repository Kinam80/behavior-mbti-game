import { DEEP_CODE_INFO, DEEP_CODES } from "../data/deepCodes";
import type { StartMode } from "../engine/session";
import type { SharedChallenge } from "../lib/share";

interface LandingProps {
  onStart: (mode: StartMode) => void;
  challenge?: SharedChallenge | null;
}

export function Landing({ onStart, challenge = null }: LandingProps) {
  return (
    <div className="app-shell landing">
      <div className="landing-inner">
        <header className="brand">
          <span className="brand-mark" aria-hidden="true">
            ◈
          </span>
          <span className="brand-text">BEHAVIOR CODE</span>
        </header>

        <main>
          <p className="eyebrow">설문 대신, 상황 속 선택으로</p>
          <h1 className="hero-title">
            행동으로 읽는
            <br />
            <span className="grad-text">성향 코드</span>
          </h1>
          <p className="lede">
            정답이 없는 상황 8~15개를 지나갑니다.
            <br />
            &ldquo;나는 ~한 편이다&rdquo;라고 답하는 대신, 그 순간 무엇을 했는지가 남습니다.
          </p>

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

          <div className="mode-grid">
            <button className="mode-card" type="button" onClick={() => onStart("lite")}>
              <span className="mode-tag">LITE</span>
              <span className="mode-title">라이트 모드</span>
              <span className="mode-meta">1~2분 · 8상황</span>
              <span className="mode-desc">빠르게 MBTI 16유형과 행동 별칭까지.</span>
              <span className="mode-cta">가볍게 시작하기 →</span>
            </button>

            <button className="mode-card mode-card--deep" type="button" onClick={() => onStart("deep")}>
              <span className="mode-tag mode-tag--deep">DEEP</span>
              <span className="mode-title">심층 모드</span>
              <span className="mode-meta">3~4분 · 15상황</span>
              <span className="mode-desc">MBTI + LG/UT/ST/AN 심층 코드 1~5단계.</span>
              <span className="mode-cta">정밀 분석 시작하기 →</span>
            </button>
          </div>

          <section className="code-legend" aria-label="심층 행동 코드 4축">
            <h2 className="section-title">심층 행동 코드 4축</h2>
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
        </main>

        <footer className="disclaimer">
          <p>
            이 결과는 의학적·심리학적 진단이 아니라, 게임 안에서 관찰된 선택 단서로 만든 성향
            프로파일입니다. 자본 리스크나 사행성 요소는 없습니다.
          </p>
        </footer>
      </div>
    </div>
  );
}
