import { routeHref, type Route } from "../lib/router";
import { GITHUB_PROFILE_URL } from "../lib/site";

const NAV_ITEMS: { route: Route; label: string; short: string }[] = [
  { route: "home", label: "테스트", short: "테스트" },
  { route: "about", label: "사이트 소개 · 이용안내", short: "소개·안내" },
  { route: "privacy", label: "개인정보처리방침", short: "개인정보" },
  { route: "contact", label: "문의 안내", short: "문의" },
];
export { GITHUB_PROFILE_URL };

export function SiteHeader({ route }: { route: Route }) {
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <a className="brand brand--link" href={routeHref("home")} aria-label="Behavior Code 홈">
          <span className="brand-mark" aria-hidden="true">
            ◈
          </span>
          <span className="brand-text">BEHAVIOR CODE</span>
        </a>
        <nav className="site-nav" aria-label="주요 메뉴">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.route}
              href={routeHref(item.route)}
              aria-current={route === item.route ? "page" : undefined}
            >
              <span className="nav-label">{item.label}</span>
              <span className="nav-short" aria-hidden="true">
                {item.short}
              </span>
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="footer-brand">
          <span className="brand-mark" aria-hidden="true">
            ◈
          </span>
          <span>BEHAVIOR CODE</span>
        </div>
        <p className="footer-lede">
          설문 대신 상황 속 선택으로 MBTI와 심층 행동 코드를 살펴보는 무료 웹게임입니다. 회원가입도,
          개인정보 입력도 필요하지 않습니다.
        </p>
        <nav className="footer-nav" aria-label="사이트 안내">
          <a href={routeHref("home")}>테스트 홈</a>
          <a href={routeHref("about")}>사이트 소개 · 이용안내</a>
          <a href={routeHref("privacy")}>개인정보처리방침</a>
          <a href={routeHref("contact")}>문의 안내</a>
          <a href={GITHUB_PROFILE_URL} target="_blank" rel="noopener noreferrer">
            GitHub @Kinam80
          </a>
        </nav>
        <p className="footer-note">
          이 게임의 결과는 의학적·심리학적 진단이 아니라 게임 안에서 관찰된 선택 단서로 만든 참고용
          성향 프로파일입니다. · © 2026 Behavior Code
        </p>
      </div>
    </footer>
  );
}
