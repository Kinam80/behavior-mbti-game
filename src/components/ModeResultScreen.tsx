import { useCallback, useEffect, useRef, useState } from "react";
import { modeShareText, modeShareUrl } from "../engine/modeTest";
import { copyText } from "../lib/clipboard";
import { buildInviteUrl } from "../lib/invite";
import { saveResultCard } from "../lib/resultCard";
import { trackFunnel } from "../lib/taerinFunnel";
import type { ModeResult } from "../types/modeTest";
import { AdBanner } from "./AdOverlay";

interface ModeResultScreenProps {
  result: ModeResult;
  onRestart: () => void;
}

const MODE_COPY = {
  kids: {
    chip: "🐣 어린이 동물 테스트 결과",
    eyebrow: "칭찬 카드",
    praiseTitle: "네 안의 반짝이는 힘 3가지",
    praiseNote: "하나도 빠짐없이 진짜 네 이야기예요.",
    whisperTitle: "한 가지 더",
    bestTag: "찰떡 짝꿍",
    worstTag: "조금 다른 친구",
    shareTitle: "친구·부모님께 자랑하기",
    shareButton: "내 동물 자랑하기",
    restart: "다시 해 보기",
    home: "다른 테스트 고르기",
    note: "참고로 MBTI로 보면",
    adNote: "이 테스트는 무료이고, 회원가입도 필요 없어요.",
  },
  mz: {
    chip: "⚡ MZ 센스 테스트 결과",
    eyebrow: "이 사람의 진짜 무기",
    praiseTitle: "굳이 말 안 해도, 이건 네가 낫다",
    praiseNote: "칭찬 80% · 팩폭 20%로 정직하게 썼어요.",
    whisperTitle: "한 꼬집만",
    bestTag: "찰떡 궁합",
    worstTag: "환장 궁합",
    shareTitle: "친구에게 결과 공유하기",
    shareButton: "결과 공유하기",
    restart: "다시 해 보기",
    home: "다른 테스트 고르기",
    note: "참고 · MBTI",
    adNote: "정답 없는 재미용 테스트예요. 회원가입 없이 무료입니다.",
  },
} as const;

export function ModeResultScreen({ result, onRestart }: ModeResultScreenProps) {
  const { profile } = result;
  const copy = MODE_COPY[result.mode];
  const [toast, setToast] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const flash = useCallback((message: string) => {
    setToast(message);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  const shareText = modeShareText(result);
  /* 🔗 v3.18.4 — 맨 주소(`#/kids`) 대신 결과 초대 링크(`?r=kids:ENFP&utm_source=share`).
     만들 수 없는 유형이면 옛 해시 주소로 조용히 물러섭니다. */
  const shareUrl =
    (typeof window === "undefined"
      ? buildInviteUrl(result.mode, result.mbti)
      : buildInviteUrl(result.mode, result.mbti, window.location.origin, window.location.pathname)) ??
    (typeof window === "undefined"
      ? modeShareUrl(result.mode)
      : modeShareUrl(result.mode, window.location.origin, window.location.pathname));

  const handleCopy = useCallback(async () => {
    if (await copyText(`${shareText}\n${shareUrl}`)) {
      trackFunnel("result_share", { mode: result.mode });
      flash("결과 문구를 복사했어요");
    }
  }, [flash, result.mode, shareText, shareUrl]);

  const handleNativeShare = useCallback(async () => {
    if (typeof navigator === "undefined" || typeof navigator.share !== "function") return;
    try {
      await navigator.share({
        title: `나의 결과 · ${profile.name}`,
        text: shareText,
        url: shareUrl,
      });
      trackFunnel("result_share", { mode: result.mode });
    } catch {
      // 사용자가 공유를 취소한 경우입니다.
    }
  }, [profile.name, result.mode, shareText, shareUrl]);

  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  /** 🖼️ v3.18.0 — 결과 카드를 1080×1350 PNG 로 저장 */
  const handleSaveCard = useCallback(async () => {
    const saved = await saveResultCard({
      badge: result.mode === "kids" ? "어린이 MBTI 결과" : "MZ MBTI 결과",
      emoji: profile.emoji,
      title: profile.name,
      code: result.mbti,
      lines: [profile.tagline, ...profile.praise.slice(0, 2)],
      accent: result.mode === "kids" ? "#ffd166" : "#4be1c0",
      accent2: result.mode === "kids" ? "#ff9494" : "#8b7cff",
      fileName: `${result.mode}-${result.mbti}`,
    });
    flash(saved.ok ? "결과 카드를 저장했어요" : "이 브라우저에서는 카드 저장을 못 했어요");
    if (saved.ok) trackFunnel("result_card_save", { mode: result.mode });
  }, [flash, profile, result.mbti, result.mode]);

  return (
    <div className={`app-shell result-shell mode-result mode-result--${result.mode}`} data-mode={result.mode}>
      <div className="result">
        <header className="result-head">
          <span className="mode-chip">{copy.chip}</span>
          <span className="result-meta">
            {result.answerCount}문항 완주 · 참고 MBTI {result.mbti}
          </span>
        </header>

        <section className={`mode-hero mode-hero--${profile.tone}`} aria-label="나의 결과 캐릭터">
          <span className="mode-hero-emoji" aria-hidden="true">
            {profile.emoji}
          </span>
          <p className="eyebrow">{copy.eyebrow}</p>
          <h1 className="mode-hero-name">{profile.name}</h1>
          <p className="mode-hero-tagline">{profile.tagline}</p>
          <span className="mode-hero-code">참고 MBTI {result.mbti}</span>
        </section>

        <section className="praise-block" aria-label={copy.praiseTitle}>
          <h2 className="section-title">{copy.praiseTitle}</h2>
          <ul className="praise-list">
            {profile.praise.map((line, index) => (
              <li key={line} className="praise-item">
                <span className="praise-no" aria-hidden="true">
                  {index + 1}
                </span>
                <p>{line}</p>
              </li>
            ))}
          </ul>
          <p className="praise-note">{copy.praiseNote}</p>
        </section>

        <section className="whisper-block" aria-label={copy.whisperTitle}>
          <h2 className="section-title">{copy.whisperTitle}</h2>
          <p className="whisper-line">{profile.whisper}</p>
        </section>

        <section className="match-block" aria-label="궁합">
          <div className="match-card match-card--best">
            <span className="match-tag">{copy.bestTag}</span>
            <span className="match-title mode-match-name">
              {profile.bestMatch.name}
              <em>{profile.bestMatch.mbti}</em>
            </span>
            <p>{profile.bestMatch.reason}</p>
          </div>
          <div className="match-card match-card--worst">
            <span className="match-tag">{copy.worstTag}</span>
            <span className="match-title mode-match-name">
              {profile.worstMatch.name}
              <em>{profile.worstMatch.mbti}</em>
            </span>
            <p>{profile.worstMatch.reason}</p>
          </div>
        </section>

        <section className="share-block" aria-label={copy.shareTitle}>
          <h2 className="section-title">{copy.shareTitle}</h2>
          <p className="share-preview">{shareText}</p>
          <div className="share-actions">
            <button className="btn btn--primary" type="button" onClick={handleCopy}>
              {copy.shareButton}
            </button>
            {canNativeShare ? (
              <button className="btn" type="button" onClick={handleNativeShare}>
                공유 창 열기
              </button>
            ) : null}
            <button className="btn" type="button" onClick={() => void handleSaveCard()}>
              📥 결과 카드 저장
            </button>
            <button className="btn btn--ghost" type="button" onClick={onRestart}>
              {copy.restart}
            </button>
            <a className="btn btn--ghost" href="#/">
              {copy.home}
            </a>
          </div>
          {toast ? (
            <div className="toast" role="status" aria-live="polite">
              {toast}
            </div>
          ) : null}
        </section>

        <AdBanner />

        <details className="stage-legend">
          <summary>결과는 이렇게 읽어요</summary>
          <ul>
            <li>
              {copy.note} {result.mbti}예요. 영어 네 글자는 참고용이고, 앞에 있는 이름이 이 테스트의
              진짜 결과예요.
            </li>
            <li>같은 사람도 그날의 기분과 상황에 따라 다른 결과가 나올 수 있어요.</li>
            <li>재미로 보는 테스트예요. 사람을 판단하는 기준으로 쓰지 않아요.</li>
          </ul>
        </details>

        <footer className="disclaimer">
          <p>{copy.adNote}</p>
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
