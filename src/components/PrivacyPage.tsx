import { CONTACT_EMAIL, GITHUB_PROFILE_URL, REPO_URL } from "../lib/site";

/**
 * 개인정보처리방침.
 * 실제 동작(서버 저장 없음, localStorage 2종, AdSense 선택적 로드)과 일치하게 작성합니다.
 * 문의 창구는 운영자가 실제로 확인하는 이메일과 공개 저장소이고,
 * 존재하지 않는 사업자등록번호·주소는 넣지 않습니다.
 */
export function PrivacyPage() {
  return (
    <article className="page">
      <header className="page-head">
        <p className="eyebrow">개인정보처리방침</p>
        <h1 className="page-title">Behavior Code 개인정보처리방침</h1>
        <p className="page-lede">
          Behavior Code(이하 &ldquo;사이트&rdquo;)는 이용자의 개인정보를 수집하지 않는 것을 기본 원칙으로
          운영됩니다. 이 문서는 사이트가 브라우저에 남기는 정보, 광고 제공 과정에서 발생할 수 있는
          정보, 이용자가 이를 직접 관리하는 방법을 실제 동작에 맞춰 설명합니다.
        </p>
        <p className="page-meta">시행일 2026년 12월 7일 · 버전 1.1</p>
      </header>

      <nav className="page-toc" aria-label="페이지 목차">
        <a href="#privacy-collect">수집하는 정보</a>
        <a href="#privacy-ai">서바이벌 AI 채점</a>
        <a href="#privacy-local">브라우저 저장 정보</a>
        <a href="#privacy-cookie">쿠키와 광고</a>
        <a href="#privacy-third">제3자 제공</a>
        <a href="#privacy-rights">이용자의 권리</a>
        <a href="#privacy-child">아동의 개인정보</a>
        <a href="#privacy-change">변경 및 문의</a>
      </nav>

      <section className="page-section" id="privacy-collect">
        <h2>1. 수집하는 개인정보</h2>
        <p>사이트는 다음 정보를 수집하거나 서버에 저장하지 않습니다.</p>
        <ul className="page-list">
          <li>이름, 생년월일, 전화번호, 이메일, 주소 등 이용자를 식별할 수 있는 정보</li>
          <li>위치 정보, 연락처, 사진, 기기 식별자</li>
          <li>테스트에서 고른 선택지와 그 결과</li>
        </ul>
        <p>
          회원가입, 로그인, 결제, 댓글 기능이 없으며, 정밀·어린이·MZ 테스트의 선택과 결과는 서버로
          전송되지 않습니다. 결과는 이용자의 브라우저 안에서만 계산되고 화면에 표시됩니다. 사이트를
          닫으면 다시 볼 수 없으며, 결과를 보관하려면 이용자가 직접 화면을 캡처하거나 공유 문구를
          복사해야 합니다.
        </p>
        <p>
          <strong>&ldquo;🎒 태린&rsquo;s 서바이벌 MBTI&rdquo; 모드</strong>는 아이가 서술형 입력창에
          적은 풀이 문장을 채점을 위해서만, <strong>&ldquo;🛋️ 휴게실&rdquo;의 같이 놀기</strong>는
          방을 맞추기 위해서만 사무실 서버(<code>api.hancum.com</code>)를 씁니다. 자세한 내용은
          바로 아래 항목에서 설명합니다.
        </p>
      </section>

      <section className="page-section" id="privacy-ai">
        <h2>1-1. 서바이벌 MBTI의 AI 채점</h2>
        <p>
          서바이벌 MBTI는 &ldquo;이 물건으로 어떻게 해결할까?&rdquo;에 적은 짧은 글을 읽고 성향 분석을
          만들어야 해서, 이 모드에서만 입력한 문장이 사이트 밖으로 나갑니다. 1·2라운드에서는
          보내지 않고, <strong>3라운드를 모두 마쳤을 때 세 답변을 한 번에</strong> 보냅니다.
        </p>
        <ul className="page-list">
          <li>
            <strong>보내는 것:</strong> 아이가 고른 지역 이름, 위기 상황 문장 3개, 고른 물건 3개의
            이름과 라운드마다 쓴 물건 이름, 아이가 적은 풀이 3개(각 최대 300자)
          </li>
          <li>
            <strong>보내지 않는 것:</strong> 이름, 나이, 학교, 연락처, 위치, 기기 정보, 로그인 정보
            — 입력창에 이런 내용을 적지 않도록 안내하고 있습니다.
          </li>
          <li>
            <strong>처리 방식:</strong> 사무실 서버가 Google Gemini(또는 예비로 Groq) API에 세 답변을
            한 번에 전달해 성향 점수와 분석을 받아오고, 결과를 브라우저로 돌려줍니다. 서버는 문장을
            데이터베이스에 저장하지 않으며, 응답을 만든 뒤 메모리에서 사라집니다. 접속 기록(IP·시각)은
            서버 운영 과정에서 일시적으로 남을 수 있습니다.
          </li>
          <li>
            <strong>AI가 막힐 때:</strong> 서버가 응답하지 않으면 브라우저 안에서 같은 규칙(키워드)으로
            채점하며, 이때는 입력한 문장이 전송되지 않습니다.
          </li>
        </ul>
        <p className="page-note">
          AI 채점에는 Google의 API 이용약관이 함께 적용됩니다. 입력창에는 실명·연락처 같은 개인정보를
          적지 말아 주세요. 보호자가 원하지 않으면 이 모드를 쓰지 않아도 사이트의 다른 테스트는 모두
          그대로 이용할 수 있습니다.
        </p>
      </section>

      <section className="page-section" id="privacy-lounge">
        <h2>1-2. 휴게실 &lsquo;같이 놀기&rsquo;에서 서버로 가는 것</h2>
        <p>
          친구와 같은 방에서 색깔 놀이를 하려면 방 코드가 필요해서, 이때만 아래 정보가 사무실
          서버(<code>api.hancum.com</code>)로 갑니다.
        </p>
        <ul className="page-list">
          <li>
            <strong>보내는 것:</strong> 놀이방에서 쓰기로 적은 이름(최대 12자, 별명을 권합니다),
            방 코드, 그 방의 점수와 라운드 진행 상황
          </li>
          <li>
            <strong>보내지 않는 것:</strong> 이메일, 전화번호, 학교, 위치, 기기 정보, 로그인 정보
          </li>
          <li>
            <strong>처리 방식:</strong> 방은 서버 메모리에만 있고 데이터베이스에 저장하지 않습니다.
            마지막 활동이 있은 뒤 <strong>30분이 지나면 자동으로 지워지고</strong>, 방장이
            &lsquo;나가기&rsquo;를 누르면 바로 사라집니다. 혼자 하는 &lsquo;색깔 기억&rsquo; 놀이는
            서버를 쓰지 않습니다.
          </li>
        </ul>
        <p className="page-note">
          이름 칸에는 실명 대신 별명을 적어 주세요. 방 코드를 아는 사람은 그 방에 들어올 수 있으니
          낯선 사람에게는 알려 주지 않는 것이 좋습니다.
        </p>
      </section>

      <section className="page-section" id="privacy-local">
        <h2>2. 브라우저에 저장되는 정보(localStorage)</h2>
        <p>
          사이트는 편의 기능을 위해 이용자의 브라우저 저장소(localStorage)에 아래 항목만
          저장합니다. 이 값은 서버로 전송되지 않고, 같은 브라우저에서만 읽힙니다.
        </p>
        <div className="table-wrap">
          <table className="page-table">
            <caption>localStorage 저장 항목</caption>
            <thead>
              <tr>
                <th scope="col">저장 키</th>
                <th scope="col">내용</th>
                <th scope="col">목적</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td data-label="저장 키">
                  <code>bc:minigame:progress:v1</code>
                </td>
                <td data-label="내용">
                  성향 결단 챌린지의 최고 점수·최고 콤보·최고 싱크로율·남은 도전 횟수·쿨다운
                  시각·딥 인사이트 열람 여부
                </td>
                <td data-label="목적">하루 도전 횟수 제한과 최고 기록 표시</td>
              </tr>
              <tr>
                <td data-label="저장 키">
                  <code>bc:quiz:drawn:v1</code>
                </td>
                <td data-label="내용">
                  모드별로 최근에 낸 문항(상황)의 아이디 목록 — 선택 내용이나 점수는 포함하지 않음
                </td>
                <td data-label="목적">같은 문항이 연달아 나오지 않게 하기 위한 기록</td>
              </tr>
              <tr>
                <td data-label="저장 키">
                  <code>bc:ads:state:v1</code>
                </td>
                <td data-label="내용">전환형 광고를 마지막으로 본 시각</td>
                <td data-label="목적">광고 노출 간격(90초)을 지키기 위한 기록</td>
              </tr>
              <tr>
                <td data-label="저장 키">
                  <code>taerin:color-memory:best</code>
                </td>
                <td data-label="내용">휴게실 &lsquo;색깔 기억&rsquo; 놀이의 최고 라운드</td>
                <td data-label="목적">내 최고 기록 보여 주기</td>
              </tr>
              <tr>
                <td data-label="저장 키">
                  <code>taerin:lounge:nickname</code>
                </td>
                <td data-label="내용">휴게실에서 마지막으로 쓴 별명</td>
                <td data-label="목적">다음에 방을 만들 때 다시 적지 않게</td>
              </tr>
              <tr>
                <td data-label="저장 키">
                  <code>taerin:town:score</code> · <code>taerin:town:muted</code>
                </td>
                <td data-label="내용">지도에서 모은 별 점수와 소리 끄기 설정</td>
                <td data-label="목적">점수 누적과 음소거 유지</td>
              </tr>
              <tr>
                <td data-label="저장 키">
                  <code>mbti:vid:v1</code>
                </td>
                <td data-label="내용">
                  무작위로 만든 익명 영구 방문자 id(영문 소문자·숫자 20자 — 이름·이메일·IP 등
                  개인정보 없음)
                </td>
                <td data-label="목적">
                  같은 브라우저가 며칠에 걸쳐 다시 오는지(D1·D7 재방문)를 익명으로 세기 위해
                  방문 사건과 함께 전송
                </td>
              </tr>
              <tr>
                <td data-label="저장 키">
                  <code>mbti:invite_dismiss:v1</code>
                </td>
                <td data-label="내용">오늘 닫은 &lsquo;친구 결과&rsquo; 배너의 초대 값과 날짜(하루짜리)</td>
                <td data-label="목적">닫은 배너를 그날 다시 띄우지 않기</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          어떤 항목도 개인을 식별하지 않으며, 연락처·테스트 선택 내용은 포함되지 않습니다.
          브라우저의 사이트 데이터 삭제 기능을 사용하면 언제든지 바로 지울 수 있습니다. 저장이
          차단된 환경(시크릿 모드 등)에서도 테스트와 결과 확인은 정상적으로 동작하며, 이때 기록은
          유지되지 않습니다.
        </p>
        <p>
          <code>mbti:vid:v1</code> 은 방문 통계(익명 방문 사건)에 함께 실려 서버로 전송되는
          값이며, 무작위로 만든 영문·숫자 20자뿐입니다. 이름·이메일·전화번호·위치·IP 주소는
          담지 않습니다. 방문 사건은 익명 세션 id와 기기 종류(모바일·PC)·유입 경로만 남깁니다.
        </p>
        <p>
          사이트 자체는 쿠키를 발급하지 않습니다. 세션 쿠키, 로그인 쿠키, 분석용 쿠키를 사용하지
          않습니다.
        </p>
      </section>

      <section className="page-section" id="privacy-cookie">
        <h2>3. 쿠키와 광고(Google AdSense)</h2>
        <p>
          사이트는 운영 비용을 충당하기 위해 Google AdSense 광고를 사용할 수 있습니다. 광고가
          설정된 빌드에서만 Google의 광고 스크립트가 로드되며, 광고가 설정되지 않은 빌드에서는
          스크립트를 불러오지 않습니다.
        </p>
        <p>
          Google을 비롯한 제3자 광고 사업자는 광고 제공 과정에서 이용자의 브라우저에 쿠키를 저장하거나
          웹 비콘을 사용할 수 있습니다. 이를 통해 이용자의 이전 방문 기록에 기반한 맞춤 광고가
          표시될 수 있습니다. Google의 광고 쿠키 사용에 대한 자세한 내용은 아래 문서에서 확인할 수
          있습니다.
        </p>
        <ul className="page-list page-list--links">
          <li>
            <a
              href="https://policies.google.com/technologies/ads?hl=ko"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-link"
            >
              Google 광고 정책 및 쿠키 안내
            </a>
          </li>
          <li>
            <a
              href="https://policies.google.com/privacy?hl=ko"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-link"
            >
              Google 개인정보처리방침
            </a>
          </li>
          <li>
            <a
              href="https://adssettings.google.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-link"
            >
              Google 광고 설정(맞춤 광고 끄기)
            </a>
          </li>
        </ul>
        <p>
          맞춤 광고를 원하지 않으면 위 Google 광고 설정에서 끌 수 있습니다. 브라우저의 쿠키 차단
          설정이나 광고 차단 프로그램을 사용해도 사이트의 모든 기능을 그대로 이용할 수 있습니다.
        </p>
      </section>

      <section className="page-section" id="privacy-third">
        <h2>4. 제3자 제공 및 처리위탁</h2>
        <p>
          사이트는 이용자의 개인정보를 판매하거나 제3자에게 제공하지 않습니다. 다만 광고가 활성화된
          경우 Google이 광고 제공을 위해 쿠키 등 브라우저 정보를 처리할 수 있으며, 이는 Google의
          개인정보처리방침을 따릅니다. 그 밖의 외부 분석 도구, 소셜 로그인, 결제 대행은 사용하지
          않습니다.
        </p>
        <p>
          사이트의 정적 파일은 일반적인 웹 호스팅 서비스를 통해 제공될 수 있으며, 호스팅 사업자는
          접속 기록(IP 주소, 접속 시각 등)을 자체 정책에 따라 처리할 수 있습니다. 이는 사이트가
          직접 수집하거나 보관하는 정보가 아닙니다.
        </p>
      </section>

      <section className="page-section" id="privacy-rights">
        <h2>5. 이용자의 권리와 관리 방법</h2>
        <ul className="page-list">
          <li>
            브라우저 설정에서 사이트 데이터를 삭제하면 localStorage에 저장된 기록이 즉시 지워집니다.
            (Chrome: 설정 → 개인정보 및 보안 → 인터넷 사용 기록 삭제)
          </li>
          <li>시크릿 모드에서 이용하면 저장 없이 테스트할 수 있습니다.</li>
          <li>Google 맞춤 광고는 Google 광고 설정에서 언제든지 끌 수 있습니다.</li>
          <li>광고 차단 프로그램을 사용해도 테스트와 결과 확인에는 영향이 없습니다.</li>
        </ul>
        <p>
          사이트가 별도로 보관하는 개인정보가 없으므로, 열람·정정·삭제를 요청할 대상 정보는
          존재하지 않습니다. 그래도 개인정보 처리에 관한 문의나 권리 행사 요청이 있으면{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="inline-link">
            {CONTACT_EMAIL}
          </a>
          로 보내 주세요.{" "}
          <a href="#/contact" className="inline-link">
            문의 안내
          </a>
          에 채널별 안내가 있습니다.
        </p>
      </section>

      <section className="page-section" id="privacy-child">
        <h2>6. 아동의 개인정보</h2>
        <p>
          사이트는 연령과 관계없이 이름·연락처 같은 개인정보를 수집하지 않습니다. 어린이용
          테스트(동물 테스트·서바이벌 MBTI)도 같은 원칙입니다. 서바이벌 MBTI의 서술형 풀이는 채점을
          위해서만 전송되고 저장되지 않지만, 보호자가 함께 보면서 실명·학교·연락처를 적지 않도록
          살펴 주세요. 아동의 정보가 처리되었다고 판단할 만한 근거를 발견하면 문의 안내를 통해 알려
          주세요. 확인 후 필요한 조치를 하겠습니다.
        </p>
      </section>

      <section className="page-section" id="privacy-change">
        <h2>7. 변경 및 문의</h2>
        <p>
          이 방침의 내용이 바뀌면 이 페이지에 변경 내용과 시행일을 함께 표시합니다. 중요한 변경이
          있는 경우에는 사이트 화면에서도 안내합니다. 개인정보 처리와 관련한 문의는 아래 경로로
          보내 주세요.
        </p>
        <div className="contact-card">
          <span className="contact-tag">개인정보 문의 · 주 창구</span>
          <h3>{CONTACT_EMAIL}</h3>
          <p>
            운영자가 직접 읽는 문의 이메일입니다. 개인정보 관련 문의와 권리 행사 요청을 이 주소로
            보내 주세요.
          </p>
          <a className="btn btn--primary" href={`mailto:${CONTACT_EMAIL}`}>
            개인정보 문의 메일 보내기
          </a>
          <p>
            <a className="inline-link" href={`mailto:${CONTACT_EMAIL}`}>
              {CONTACT_EMAIL}
            </a>
          </p>
        </div>
        <ul className="page-list page-list--links">
          <li>
            <a href="#/contact" className="inline-link">
              문의 안내 페이지
            </a>
            에 문의 유형별 안내가 있습니다.
          </li>
          <li>
            공개 저장소 이슈{" "}
            <a
              href={`${REPO_URL}/issues`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-link"
            >
              github.com/Kinam80/behavior-mbti-game/issues
            </a>
            {" "}— 다른 사람도 참고할 만한 문의에 쓸 수 있는 보조 창구입니다.
          </li>
          <li>
            GitHub{" "}
            <a
              href={GITHUB_PROFILE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-link"
            >
              @Kinam80
            </a>
          </li>
        </ul>
        <p className="page-note">
          이 방침은 실제 서비스 동작을 기준으로 작성되었습니다. 광고 설정, 호스팅 방식, 문의 채널이
          바뀌면 방침도 함께 갱신합니다.
        </p>
      </section>

      <footer className="page-foot">
        <p>공고일 2026년 12월 7일 · 시행일 2026년 12월 7일</p>
        <p>
          <a href="#/" className="inline-link">
            테스트로 돌아가기
          </a>
        </p>
      </footer>
    </article>
  );
}
