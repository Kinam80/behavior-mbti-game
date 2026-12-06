import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AboutPage } from "./AboutPage";
import { ContactPage } from "./ContactPage";
import { PrivacyPage } from "./PrivacyPage";
import { SiteFooter, SiteHeader } from "./SiteChrome";

/**
 * 정책/안내 페이지가 실제 동작과 맞는 내용을 담고,
 * 확인되지 않은 사업자 정보·연락처를 만들지 않았는지 확인합니다.
 */

function stripTags(html: string): string {
  return html.replace(/<[^>]+>/g, " ");
}

describe("사이트 소개 · 이용안내", () => {
  const html = renderToStaticMarkup(<AboutPage />);
  const text = stripTags(html);

  it("목적·모드·소요 시간·이용 방법이 보인다", () => {
    expect(text).toContain("행동으로 읽는 성향 코드");
    expect(text).toContain("라이트 모드");
    expect(text).toContain("심층 모드");
    expect(text).toContain("약 1~2분");
    expect(text).toContain("약 3분");
    expect(text).toContain("15개 상황");
    expect(text).toContain("이용 방법");
    expect(text).toContain("정답이 없습니다");
  });

  it("4축과 16유형 안내가 포함된다", () => {
    for (const code of ["LG", "UT", "ST", "AN"]) {
      expect(text).toContain(code);
    }
    for (const mbti of ["ISTJ", "ENFP", "INTJ", "ESFP"]) {
      expect(text).toContain(mbti);
    }
    expect(text).toContain("1단계");
    expect(text).toContain("5단계");
  });

  it("유의사항과 정책 링크가 있다", () => {
    expect(text).toContain("의학적·심리학적 진단이 아닙니다");
    expect(html).toContain('href="#/privacy"');
    expect(html).toContain('href="#/contact"');
  });
});

describe("개인정보처리방침", () => {
  const html = renderToStaticMarkup(<PrivacyPage />);
  const text = stripTags(html);

  it("수집하지 않는 정보와 localStorage 항목을 실제 키로 안내한다", () => {
    expect(text).toContain("수집하지 않습니다");
    expect(text).toContain("bc:minigame:progress:v1");
    expect(text).toContain("bc:ads:state:v1");
    expect(text).toContain("localStorage");
    expect(text).toContain("쿠키");
    expect(text).toContain("Google");
    expect(text).toContain("AdSense");
  });

  it("광고 쿠키 안내 링크가 실제 Google 문서를 가리킨다", () => {
    expect(html).toContain("https://policies.google.com/technologies/ads?hl=ko");
    expect(html).toContain("https://policies.google.com/privacy?hl=ko");
    expect(html).toContain("https://adssettings.google.com/");
  });

  it("문의·권리 행사 경로가 운영자 이메일로 연결된다", () => {
    expect(text).toContain("2026년 12월 5일");
    expect(html).toContain('href="#/contact"');
    expect(html).toContain('href="mailto:hancum2@gmail.com"');
    expect(text).toContain("개인정보 문의");
  });
});

describe("문의 안내", () => {
  const html = renderToStaticMarkup(<ContactPage />);
  const text = stripTags(html);

  it("운영자 이메일을 주 창구로, GitHub 이슈를 보조 창구로 안내한다", () => {
    expect(html).toContain('href="mailto:hancum2@gmail.com"');
    expect(text).toContain("hancum2@gmail.com");
    expect(html).toContain("https://github.com/Kinam80/behavior-mbti-game/issues");
    expect(text).toContain("@Kinam80");
    expect(text).toContain("오류 제보");
    expect(text).toContain("개인정보");
  });

  it("지어낸 이메일·사업자등록번호가 없다", () => {
    const mails = html.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) ?? [];
    expect(new Set(mails)).toEqual(new Set(["hancum2@gmail.com"]));
    expect(text).not.toMatch(/\d{3}-\d{2}-\d{5}/);
    expect(text).not.toContain("사업자등록번호 1");
  });
});

describe("공통 헤더 · 푸터", () => {
  it("주요 메뉴와 정책 링크가 모든 화면에서 같은 경로를 쓴다", () => {
    const header = renderToStaticMarkup(<SiteHeader route="privacy" />);
    expect(header).toContain('href="#/"');
    expect(header).toContain('href="#/about"');
    expect(header).toContain('href="#/privacy"');
    expect(header).toContain('href="#/contact"');
    expect(header).toContain('aria-current="page"');

    const footer = renderToStaticMarkup(<SiteFooter />);
    expect(footer).toContain("개인정보처리방침");
    expect(footer).toContain("의학적·심리학적 진단이 아니라");
    expect(footer).toContain("https://github.com/Kinam80");
  });
});
