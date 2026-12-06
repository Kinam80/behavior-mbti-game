import { CONTACT_EMAIL, CONTACT_ISSUES_URL, GITHUB_PROFILE_URL, REPO_URL } from "../lib/site";

/**
 * 문의 안내.
 * 운영자가 실제로 읽는 이메일(주 창구)과 공개 저장소 이슈(보조 창구)만 안내합니다.
 * 주소·사업자번호 같은 확인되지 않은 정보는 넣지 않습니다.
 */
export function ContactPage() {
  return (
    <article className="page">
      <header className="page-head">
        <p className="eyebrow">문의 안내</p>
        <h1 className="page-title">문의는 이렇게 보내 주세요</h1>
        <p className="page-lede">
          Behavior Code는 개인 개발자가 운영하는 무료 웹게임입니다. 오류 제보, 콘텐츠 오류, 개인정보
          관련 요청, 광고·제휴 문의를 아래 경로에서 받고 있습니다. 회원 계정이 없는 서비스라 문의를
          위해 개인정보를 따로 남기실 필요는 없습니다.
        </p>
      </header>

      <section className="page-section">
        <h2>1. 문의 채널</h2>
        <div className="contact-card">
          <span className="contact-tag">이메일 · 주 창구</span>
          <h3>{CONTACT_EMAIL}</h3>
          <p>
            운영자가 직접 읽는 문의 이메일입니다. 아래 버튼을 누르면 메일 앱이 열립니다. 메일 앱이
            열리지 않는 기기에서는 주소를 복사해 보내 주세요.
          </p>
          <a className="btn btn--primary" href={`mailto:${CONTACT_EMAIL}`}>
            이메일로 문의하기
          </a>
          <p>
            <a className="inline-link" href={`mailto:${CONTACT_EMAIL}`}>
              {CONTACT_EMAIL}
            </a>
          </p>
        </div>
        <div className="contact-card contact-card--sub">
          <span className="contact-tag">공개 이슈 · 보조 창구</span>
          <h3>GitHub @Kinam80</h3>
          <p>
            다른 사람도 참고할 만한 오류·개선 의견은 저장소 이슈에 남겨 주세요. 이메일과 함께
            확인합니다.
          </p>
          <a
            className="btn"
            href={CONTACT_ISSUES_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            이슈 게시판 열기
          </a>
        </div>
        <p className="page-note">
          문의를 위해 별도의 회원가입이나 개인정보 입력은 필요하지 않습니다. 보내 주신 메일 주소는
          답변 목적으로만 사용합니다.
        </p>
      </section>

      <section className="page-section">
        <h2>2. 어떤 문의를 받나요</h2>
        <ul className="page-list">
          <li>
            <strong>오류 제보</strong> · 화면이 깨지거나 버튼이 동작하지 않는 경우. 사용한 기기와
            브라우저, 문제가 생긴 화면을 함께 알려 주시면 도움이 됩니다.
          </li>
          <li>
            <strong>콘텐츠 오류</strong> · 설명이 사실과 다르거나 오탈자가 있는 경우.
          </li>
          <li>
            <strong>개인정보 관련 요청</strong> · 브라우저 저장 정보, 광고 쿠키에 관한 문의.
          </li>
          <li>
            <strong>광고·제휴</strong> · 사이트 운영과 관련한 제안.
          </li>
        </ul>
      </section>

      <section className="page-section">
        <h2>3. 보내실 때 알려 주시면 좋은 것</h2>
        <ul className="page-list">
          <li>문제가 생긴 화면(라이트/심층 결과, 챌린지 등)과 그때 누른 버튼</li>
          <li>사용한 기기와 브라우저 이름·버전</li>
          <li>가능하다면 화면 캡처</li>
        </ul>
        <p>
          테스트 선택 내용이나 결과는 서버에 저장되지 않으므로, 운영자가 이용자의 결과를 직접 확인할
          수는 없습니다. 화면 캡처가 있으면 확인이 훨씬 빠릅니다.
        </p>
      </section>

      <section className="page-section">
        <h2>4. 답변 안내</h2>
        <p>
          개인이 운영하는 사이트라 답변이 늦어질 수 있습니다. 확인하는 대로 순서대로 답변드리며,
          같은 문의가 반복되면 먼저 온 문의에 답변으로 안내를 대신할 수 있습니다. 급한 오류는 화면
          이용에 지장이 없는 범위에서 우선 확인합니다.
        </p>
        <p>
          문의 과정에서 비밀번호, 주민등록번호, 카드 정보 같은 민감한 정보는 보내지 마세요. 사이트는
          이런 정보를 요구하지 않습니다.
        </p>
      </section>

      <section className="page-section">
        <h2>5. 운영자 정보</h2>
        <p>
          운영 · Behavior Code 개인 개발 프로젝트
        </p>
        <p>
          문의 이메일{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="inline-link">
            {CONTACT_EMAIL}
          </a>
          {" "}· 공개 저장소{" "}
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-link"
          >
            github.com/Kinam80/behavior-mbti-game
          </a>
          {" "}· GitHub 프로필{" "}
          <a
            href={GITHUB_PROFILE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-link"
          >
            @Kinam80
          </a>
        </p>
      </section>

      <footer className="page-foot">
        <p>
          <a href="#/about" className="inline-link">
            사이트 소개 · 이용안내 보기
          </a>{" "}
          ·{" "}
          <a href="#/privacy" className="inline-link">
            개인정보처리방침 보기
          </a>
        </p>
        <p>
          <a href="#/" className="inline-link">
            테스트로 돌아가기
          </a>
        </p>
      </footer>
    </article>
  );
}
