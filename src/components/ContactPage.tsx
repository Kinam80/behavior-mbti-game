import { GITHUB_PROFILE_URL } from "./SiteChrome";

/**
 * 문의 안내.
 * 실제로 연결 가능한 경로(GitHub @Kinam80)만 안내합니다.
 * 이메일·주소·사업자번호 같은 확인되지 않은 정보는 넣지 않습니다.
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
          <span className="contact-tag">GitHub</span>
          <h3>@Kinam80</h3>
          <p>
            운영자의 GitHub 프로필입니다. 프로필에 안내된 방법으로 연락해 주시면 확인 후 답변드립니다.
          </p>
          <a
            className="btn btn--primary"
            href={GITHUB_PROFILE_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            GitHub 프로필 열기
          </a>
        </div>
        <p className="page-note">
          이 페이지에는 아직 별도의 이메일 주소를 표시하지 않습니다. 확인되지 않은 연락처를 적지
          않기 위한 것이며, 운영용 이메일이 준비되면 이곳에 추가합니다.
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
          운영 · Behavior Code 개인 개발 프로젝트 · GitHub{" "}
          <a
            href={GITHUB_PROFILE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-link"
          >
            @Kinam80
          </a>
        </p>
        <p className="page-note">
          사업자등록번호, 주소, 대표자명 등 확인되지 않은 정보는 기재하지 않습니다. 향후 사업자 정보가
          확정되면 이 페이지에 실제 정보로 추가합니다.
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
