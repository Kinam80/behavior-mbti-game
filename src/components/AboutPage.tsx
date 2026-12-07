import { DEEP_CODES, DEEP_CODE_INFO, STAGE_LABEL } from "../data/deepCodes";
import { MBTI_PROFILES } from "../data/mbtiProfiles";
import { GITHUB_PROFILE_URL } from "./SiteChrome";

/**
 * 사이트 소개 / 이용안내.
 * 심사자가 사이트의 목적·운영 방식·콘텐츠 기준을 한 페이지에서 확인할 수 있게 합니다.
 */
export function AboutPage() {
  const types = Object.keys(MBTI_PROFILES);

  return (
    <article className="page">
      <header className="page-head">
        <p className="eyebrow">사이트 소개 · 이용안내</p>
        <h1 className="page-title">행동으로 읽는 성향 코드, Behavior Code</h1>
        <p className="page-lede">
          Behavior Code는 설문 문항에 자기 자신을 끼워 맞추는 대신, 짧은 상황 속에서 실제로 고른
          선택을 모아 성향을 읽는 무료 웹게임입니다. 회원가입도, 개인정보 입력도, 앱 설치도 필요하지
          않습니다. 브라우저에서 바로 시작하고 결과 화면까지 한 번에 이어집니다.
        </p>
      </header>

      <nav className="page-toc" aria-label="페이지 목차">
        <a href="#about-purpose">무엇을 하는 곳인가요</a>
        <a href="#about-how">이용 방법</a>
        <a href="#about-result">결과 읽는 법</a>
        <a href="#about-tips">잘 즐기는 팁</a>
        <a href="#about-operate">운영과 광고</a>
        <a href="#about-caution">유의사항</a>
      </nav>

      <section className="page-section" id="about-purpose">
        <h2>1. 무엇을 하는 곳인가요</h2>
        <p>
          상황 카드에는 정답이 없습니다. 남은 자원(에너지·신뢰도)을 보면서 3~4개의 선택지 중 지금
          끌리는 쪽을 고르면, 그 선택이 쌓여 MBTI 4글자와 심층 행동 코드로 정리됩니다. 같은 사람이라도
          그날의 컨디션과 상황에 따라 다른 선택을 할 수 있다는 점을 전제로 만들었습니다.
        </p>
        <p>
          라이트 모드는 8문항으로 MBTI 16유형과 행동 별칭을 빠르게 확인합니다(80문항 은행에서 축 균형으로
          출제). 심층 모드는 15문항으로 MBTI에 더해 LG·UT·ST·AN 네 가지 행동 코드의 1~5단계와 선택 근거 리포트까지
          보여 줍니다. 두 모드 모두 무료이며, 라이트 결과에서 심층 모드로 이어서 진행할 수 있습니다.
        </p>
        <ul className="page-list">
          <li>
            <strong>라이트 모드</strong> · 8문항 · 약 1~2분 · MBTI 16유형과 한 줄 요약
          </li>
          <li>
            <strong>심층 모드</strong> · 15문항 · 약 3분 · MBTI + 4개 행동 코드 1~5단계 + 근거
            리포트
          </li>
          <li>
            <strong>성향 결단 챌린지</strong> · 결과를 본 뒤 6초×5라운드로 직감을 확인하는 미니게임
          </li>
          <li>
            <strong>🎒 태린&rsquo;s 서바이벌 MBTI</strong> · 6개 지역에서 물건 3개를 골라 3개의 위기를
            서술형으로 넘기는 어린이용 모드. AI가 풀이를 읽고 칭찬과 성향 점수를 알려 줍니다.
          </li>
        </ul>
        <p>
          사이트에는 이 밖에 어린이·초등 동물 테스트(10문항)와 MZ 일상·센스 테스트(12문항)가
          있습니다. 모두 무료이고 회원가입이 없습니다.
        </p>
      </section>

      <section className="page-section" id="about-how">
        <h2>2. 이용 방법</h2>
        <ol className="page-steps">
          <li>
            <span className="step-no">01</span>
            <div>
              <strong>모드를 고릅니다.</strong>
              <p>처음이라면 라이트 모드로 1~2분 안에 전체 흐름을 익혀 보세요.</p>
            </div>
          </li>
          <li>
            <span className="step-no">02</span>
            <div>
              <strong>상황을 읽고 하나를 고릅니다.</strong>
              <p>
                각 선택지는 에너지와 신뢰도에 다른 영향을 줍니다. 정답은 없으니 오래 고민하지 않아도
                됩니다.
              </p>
            </div>
          </li>
          <li>
            <span className="step-no">03</span>
            <div>
              <strong>결과 화면을 읽습니다.</strong>
              <p>
                MBTI 유형, 주력 행동 코드, 단계, 행동 근거, 유형별 강점·주의점·실전 팁을 확인합니다.
              </p>
            </div>
          </li>
          <li>
            <span className="step-no">04</span>
            <div>
              <strong>챌린지와 공유는 선택입니다.</strong>
              <p>
                성향 결단 챌린지는 하루 3회까지 무료입니다. 결과 문구와 도전장 링크는 원할 때만
                복사하거나 공유하세요.
              </p>
            </div>
          </li>
        </ol>
      </section>

      <section className="page-section" id="about-result">
        <h2>3. 결과 읽는 법</h2>
        <p>
          MBTI 4글자는 네 가지 축의 우세한 쪽을 보여 줍니다. 어느 쪽이 좋고 나쁜 것이 아니라, 이번
          플레이에서 어느 쪽 선택이 더 자주 나왔는지를 뜻합니다.
        </p>
        <ul className="page-list">
          <li>
            <strong>E / I</strong> · 에너지를 바깥에서 얻는지, 혼자 정리하는지
          </li>
          <li>
            <strong>S / N</strong> · 구체적인 사실을 먼저 보는지, 가능성과 맥락을 먼저 보는지
          </li>
          <li>
            <strong>T / F</strong> · 논리와 일관성을 먼저 보는지, 사람과 관계를 먼저 보는지
          </li>
          <li>
            <strong>J / P</strong> · 미리 정하고 움직이는지, 상황에 맞춰 조정하는지
          </li>
        </ul>
        <p>
          심층 모드의 네 가지 행동 코드는 MBTI와 별개로, 판단할 때 무엇을 먼저 보는지를 1~5단계로
          보여 줍니다. 단계가 높을수록 그 기준이 판단의 앞자리에 섰다는 뜻입니다.
        </p>
        <ul className="page-list">
          {DEEP_CODES.map((code) => (
            <li key={code}>
              <strong className={`code-text--${code.toLowerCase()}`}>{code}</strong> ·{" "}
              {DEEP_CODE_INFO[code].nameKo} — {DEEP_CODE_INFO[code].description}
            </li>
          ))}
        </ul>
        <div className="stage-chips" aria-label="1~5단계 표기">
          {([1, 2, 3, 4, 5] as const).map((stage) => (
            <span key={stage} className={`stage-chip stage-chip--${stage}`}>
              {stage}단계 · {STAGE_LABEL[stage]}
            </span>
          ))}
        </div>
      </section>

      <section className="page-section" id="about-tips">
        <h2>4. 잘 즐기는 팁</h2>
        <ul className="page-list page-list--tips">
          <li>너무 오래 고민하지 마세요. 첫 직감이 이 게임이 읽으려는 신호입니다.</li>
          <li>남에게 좋은 답이 아니라, 지금 내가 실제로 할 행동을 고르세요.</li>
          <li>라이트 결과가 아쉬우면 심층 모드로 이어서 7개 상황을 더 진행해 보세요.</li>
          <li>결과가 평소 성격과 다르게 나와도 괜찮습니다. 그날의 컨디션도 선택에 들어갑니다.</li>
          <li>휴대폰 세로 화면(360px 이상)과 데스크톱 모두에서 같은 흐름으로 이용할 수 있습니다.</li>
        </ul>
      </section>

      <section className="page-section" id="about-operate">
        <h2>5. 운영과 광고</h2>
        <p>
          Behavior Code는 개인 개발자가 만든 무료 서비스입니다. 서버에 결과를 저장하지 않고, 회원
          계정도 만들지 않습니다. 운영 비용은 화면 일부의 광고로 충당하며, 광고가 표시되지 않는
          환경에서도 모든 기능을 그대로 이용할 수 있습니다.
        </p>
        <p>
          광고는 Google AdSense를 통해 제공될 수 있습니다. 광고와 관련된 쿠키 및 맞춤 광고 설정에
          대해서는{" "}
          <a href="#/privacy" className="inline-link">
            개인정보처리방침
          </a>
          에서 자세히 안내합니다. 리워드 광고(도전 횟수 충전, 딥 인사이트 열기 등)는 이용자가 버튼을
          눌렀을 때만 재생되고, 끝까지 시청한 경우에만 보상이 지급됩니다.
        </p>
        <p>
          운영자와 연락하는 방법은{" "}
          <a href="#/contact" className="inline-link">
            문의 안내
          </a>
          에 정리해 두었습니다. GitHub{" "}
          <a href={GITHUB_PROFILE_URL} target="_blank" rel="noopener noreferrer" className="inline-link">
            @Kinam80
          </a>
          에서 활동하고 있습니다.
        </p>
      </section>

      <section className="page-section" id="about-caution">
        <h2>6. 유의사항</h2>
        <ul className="page-list">
          <li>
            이 게임의 결과는 의학적·심리학적 진단이 아닙니다. 게임 안에서 관찰된 선택 단서로 만든
            참고용 성향 프로파일입니다.
          </li>
          <li>같은 사람도 상황과 컨디션에 따라 다른 유형과 단계가 나올 수 있습니다.</li>
          <li>결과를 채용·평가·관계 판단의 근거로 사용해서는 안 됩니다.</li>
          <li>콘텐츠와 화면 구성의 권리는 운영자에게 있습니다. 출처를 밝히지 않은 복제·재배포는 삼가 주세요.</li>
          <li>서비스 내용과 화면은 개선을 위해 예고 없이 바뀔 수 있습니다.</li>
        </ul>
      </section>

      <section className="page-section" id="about-types">
        <h2>7. 16가지 성향 한눈에 보기</h2>
        <p>결과 화면에서 만나는 16유형의 별칭입니다. 유형은 게임의 선택에 따라 정해지며, 미리 고를 수는 없습니다.</p>
        <ul className="type-grid">
          {types.map((mbti) => (
            <li key={mbti} className="type-chip">
              <span className="type-chip-code">{mbti}</span>
              <span className="type-chip-title">{MBTI_PROFILES[mbti].title}</span>
            </li>
          ))}
        </ul>
        <p className="page-note">
          마음에 드는 유형이 있더라도 결과를 미리 정하지 마세요. 게임은 지금의 선택을 읽습니다.
        </p>
      </section>

      <footer className="page-foot">
        <p>최종 수정 · 2026년 12월 5일</p>
        <p>
          <a href="#/" className="inline-link">
            테스트로 돌아가기
          </a>
        </p>
      </footer>
    </article>
  );
}
