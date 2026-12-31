import { useCallback, useEffect, useRef, useState } from "react";
import { buildDeepInsight } from "../data/deepInsight";
import { CODE_GUIDE, CODE_STAGE_FOCUS } from "../data/deepCodeGuide";
import { DEEP_CODE_INFO, STAGE_DESCRIPTION, STAGE_LABEL } from "../data/deepCodes";
import { MBTI_PROFILES } from "../data/mbtiProfiles";
import { neighborTypes, typeDetailOf } from "../data/typeDetails";
import { buildShareText, computeDeepScores, computeMbti } from "../engine/scoring";
import type { SessionState } from "../engine/session";
import { copyText } from "../lib/clipboard";
import { buildInviteUrl } from "../lib/invite";
import { saveResultCard } from "../lib/resultCard";
import { trackFunnel } from "../lib/taerinFunnel";
import {
  buildChallengeText,
  buildShareUrl,
  type SharedChallenge,
} from "../lib/share";
import type { GameResult } from "../types/game";
import type { MiniGameProgress } from "../types/minigame";
import { AdBanner, RewardedAdButton } from "./AdOverlay";

interface ResultScreenProps {
  result: GameResult;
  session: SessionState;
  progress: MiniGameProgress;
  challenge?: SharedChallenge | null;
  shieldArmed?: boolean;
  onStartMiniGame: () => void;
  onArmShield: () => void;
  onGrantAttempts: () => void;
  onUnlockInsight: () => void;
  onContinue: () => void;
  onRestart: () => void;
}

function CooldownHint({ until }: { until: number }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const remain = Math.max(0, until - now);
  if (remain <= 0) {
    return <p className="challenge-cooldown">무료 1회가 충전됐어요. 앱을 다시 열면 반영됩니다.</p>;
  }
  const minutes = Math.floor(remain / 60_000);
  const seconds = Math.floor((remain % 60_000) / 1000);
  return (
    <p className="challenge-cooldown">
      무료 1회 충전까지 {minutes}:{String(seconds).padStart(2, "0")} · 그 전에는 광고로 +2
    </p>
  );
}

export function ResultScreen({
  result,
  session,
  progress,
  challenge = null,
  shieldArmed = false,
  onStartMiniGame,
  onArmShield,
  onGrantAttempts,
  onUnlockInsight,
  onContinue,
  onRestart,
}: ResultScreenProps) {
  const [toast, setToast] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const isDeep = result.mode === "deep";
  const primary = result.deepResults[0];
  const primaryCode = primary?.code ?? "LG";
  const shareText = buildShareText(result);
  /** 🔗 v3.18.4 — 친구에게 보낼 결과 초대 링크 — `?r=light:INTJ&utm_source=share` */
  const inviteUrl = buildInviteUrl(isDeep ? "deep" : "light", result.mbti);
  const breakdown = computeMbti(session.answers).breakdown;
  const details = computeDeepScores(session.answers);
  const detailByCode = new Map(details.map((detail) => [detail.code, detail]));
  const insight = buildDeepInsight(result);
  const typeDetail = typeDetailOf(result.mbti);
  const neighbors = neighborTypes(result.mbti);
  const allTypes = Object.keys(MBTI_PROFILES);

  const flash = useCallback((message: string) => {
    setToast(message);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  const handleCopy = useCallback(async () => {
    /* 🔗 v3.18.4 — 맨 주소 대신 결과 초대 링크(`?r=모드:유형&utm_source=share`)를 함께 복사 */
    const copied = inviteUrl ? `${shareText}\n${inviteUrl}` : shareText;
    if (await copyText(copied)) {
      trackFunnel("result_share", { mode: isDeep ? "deep" : "light" });
      flash("결과 문구와 링크를 복사했어요");
    }
  }, [flash, inviteUrl, isDeep, shareText]);

  const challengePayload: SharedChallenge = {
    v: 1,
    m: result.mbti,
    c: primaryCode,
    s: progress.bestScore,
    y: progress.bestSyncRate,
  };
  const challengeUrl = buildShareUrl(challengePayload);

  const handleCopyLink = useCallback(async () => {
    if (await copyText(challengeUrl)) {
      trackFunnel("result_share", { mode: isDeep ? "deep" : "light" });
      flash("도전장 링크를 복사했어요");
    }
  }, [challengeUrl, flash, isDeep]);

  const handleNativeShare = useCallback(async () => {
    if (typeof navigator === "undefined" || typeof navigator.share !== "function") return;
    try {
      await navigator.share({
        title: "행동으로 읽는 성향 코드",
        text: buildChallengeText(challengePayload),
        url: challengeUrl,
      });
      trackFunnel("result_share", { mode: isDeep ? "deep" : "light" });
    } catch {
      // 사용자가 공유를 취소한 경우입니다.
    }
  }, [challengePayload, challengeUrl, isDeep]);

  /** 🖼️ v3.18.0 — 결과 카드를 1080×1350 PNG 로 저장 */
  const handleSaveCard = useCallback(async () => {
    const profile = MBTI_PROFILES[result.mbti];
    const lines = [
      ...(profile?.summary ?? "").split("\n").filter(Boolean).slice(0, 2),
      primary ? `${primary.code} ${DEEP_CODE_INFO[primary.code].nameKo} · ${primary.stage}단계` : "",
    ].filter(Boolean);
    const saved = await saveResultCard({
      badge: isDeep ? "심층 MBTI 결과" : "행동 MBTI 결과",
      emoji: "🧭",
      title: profile?.title ?? result.mbtiTitle,
      code: `${result.mbti} · ${primaryCode}`,
      lines,
      accent: "#8b7cff",
      accent2: "#4be1c0",
      fileName: `${result.mbti}-${isDeep ? "deep" : "lite"}`,
    });
    flash(saved.ok ? "결과 카드를 저장했어요" : "이 브라우저에서는 카드 저장을 못 했어요");
    if (saved.ok) trackFunnel("result_card_save", { mode: isDeep ? "deep" : "light" });
  }, [flash, isDeep, primary, primaryCode, result.mbti, result.mbtiTitle]);

  const attemptsLeft = progress.remainingAttempts;

  return (
    <div className="app-shell result-shell">
      <div className="result">
        <header className="result-head">
          <span className="mode-chip">{isDeep ? "심층 분석 결과" : "라이트 분석 결과"}</span>
          <span className="result-meta">
            {session.answers.length}개 상황 · 에너지 {Math.round(session.energy)} · 신뢰도{" "}
            {Math.round(session.trust)}
          </span>
        </header>

        <section className="challenge-block" aria-label="성향 결단 챌린지">
          <p className="eyebrow">5라운드 · 라운드당 6초</p>
          <h2 className="challenge-title">🎮 내 성향 챌린지 도전하기</h2>
          <p className="challenge-desc">
            진단된 {result.mbti} · {primaryCode} 기준으로, 순간의 직감이 얼마나 붙어 있는지 점수와
            싱크로율로 나옵니다.
          </p>

          <dl className="challenge-stats">
            <div>
              <dt>남은 도전</dt>
              <dd>{attemptsLeft}회</dd>
            </div>
            <div>
              <dt>최고 점수</dt>
              <dd>{progress.bestScore}점</dd>
            </div>
            <div>
              <dt>최고 싱크</dt>
              <dd>{progress.bestSyncRate}%</dd>
            </div>
          </dl>

          {challenge ? (
            <p className="challenge-friend">
              친구의 도전장 · MBTI {challenge.m} · {challenge.c} · {challenge.s}점
            </p>
          ) : null}

          <button
            className="btn btn--primary btn--full"
            type="button"
            disabled={attemptsLeft <= 0}
            onClick={onStartMiniGame}
          >
            {attemptsLeft > 0 ? "지금 도전 시작" : "오늘 도전 횟수를 다 썼어요"}
            <span className="btn-sub">
              {attemptsLeft > 0
                ? `${attemptsLeft}회 남음 · 최고 ${progress.bestScore}점`
                : "아래에서 광고로 2회 충전할 수 있어요"}
            </span>
          </button>

          <div className="challenge-extra">
            {shieldArmed ? (
              <span className="shield-armed">🛡 이번 도전 보호막 장착됨</span>
            ) : (
              <RewardedAdButton
                className="btn btn--sm"
                label="🛡 기록 보호막 준비"
                hint="광고를 끝까지 보면 이번 도전에서 실수 1회를 보호합니다"
                onReward={onArmShield}
              />
            )}
          </div>

          {attemptsLeft <= 0 ? (
            <div className="challenge-reward">
              <p className="challenge-reward-title">도전 횟수 충전</p>
              <RewardedAdButton
                label="광고 보고 도전 +2"
                hint="끝까지 시청해야 지급됩니다"
                onReward={onGrantAttempts}
              />
              {progress.cooldownUntil !== null ? (
                <CooldownHint until={progress.cooldownUntil} />
              ) : null}
            </div>
          ) : null}
        </section>

        {isDeep && primary ? (
          <section className={`primary-block primary-block--${primary.code.toLowerCase()}`}>
            <p className="eyebrow">주력 코드</p>
            <div className="primary-row">
              <span className={`primary-code code-text--${primary.code.toLowerCase()}`}>
                {primary.code}
              </span>
              <span className="stage-badge stage-badge--lg">
                {primary.stage}단계 · {STAGE_LABEL[primary.stage]}
              </span>
            </div>
            <p className="primary-name">{primary.nameKo}</p>
            <p className="primary-summary">{primary.summary}</p>
          </section>
        ) : null}

        {isDeep && primary ? (
          <section className="code-guide" aria-label="주력 코드 상세 해석">
            <h2 className="section-title">
              {primary.code} · {primary.nameKo} 깊이 읽기
            </h2>
            <p className="code-guide-lead">{CODE_GUIDE[primary.code].headline}</p>
            <div className="detail-grid">
              <div className="detail-card detail-card--strength">
                <h3>강점으로 나오는 순간</h3>
                <ul>
                  {CODE_GUIDE[primary.code].strengths.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
              <div className="detail-card detail-card--caution">
                <h3>과해질 때의 그림자</h3>
                <ul>
                  {CODE_GUIDE[primary.code].watch.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
              <div className="detail-card detail-card--tip">
                <h3>다음 판에 써 볼 것</h3>
                <ul>
                  {CODE_GUIDE[primary.code].tips.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
            </div>
            <p className="code-stage-note">
              <span className={`stage-badge stage-badge--sm stage-badge--${primary.stage}`}>
                {primary.stage}단계 · {STAGE_LABEL[primary.stage]}
              </span>
              {CODE_STAGE_FOCUS[primary.code][primary.stage]}
            </p>
          </section>
        ) : null}

        <section className={`type-detail type-detail--${primaryCode.toLowerCase()}`} aria-label="유형 상세 해석">
          <p className="eyebrow">유형 상세 해석</p>
          <h2 className="detail-title">
            {result.mbti} · {result.mbtiTitle}
          </h2>
          <p className="detail-summary">{result.mbtiSummary.split("\n")[0]}</p>
          <div className="detail-grid">
            <div className="detail-card detail-card--strength">
              <h3>이런 점이 강해요</h3>
              <ul>
                {typeDetail.strengths.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
            <div className="detail-card detail-card--caution">
              <h3>조심할 지점</h3>
              <ul>
                {typeDetail.cautions.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
            <div className="detail-card detail-card--tip">
              <h3>실전에 쓰려면</h3>
              <ul>
                {typeDetail.tips.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="neighbor-block">
            <h3 className="neighbor-title">한 글자만 다른 유형과 비교</h3>
            <p className="detail-lead">{typeDetail.compare}</p>
            <ul className="neighbor-list">
              {neighbors.map((neighbor) => {
                const profile = MBTI_PROFILES[neighbor.mbti];
                return (
                  <li key={neighbor.mbti} className="neighbor-item">
                    <span className="neighbor-code">{neighbor.mbti}</span>
                    <span className="neighbor-change">{neighbor.changed}</span>
                    <span className="neighbor-name">
                      {profile ? profile.title : "다른 결의 유형"}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          <details className="all-types">
            <summary>전체 16유형 · 지표 한눈에 보기</summary>
            <ul className="type-grid">
              {allTypes.map((mbti) => (
                <li
                  key={mbti}
                  className={`type-chip ${mbti === result.mbti ? "is-current" : ""}`}
                >
                  <span className="type-chip-code">{mbti}</span>
                  <span className="type-chip-title">{MBTI_PROFILES[mbti].title}</span>
                </li>
              ))}
            </ul>
            <p className="matrix-note">
              E/I · S/N · T/F · J/P 네 축 중 어느 쪽 선택이 더 자주 나왔는지를 4글자로 정리한
              것입니다. 우세한 글자가 좋고 나쁜 것이 아니라, 이번 플레이의 경향을 뜻합니다.
            </p>
          </details>
        </section>

        <section className="mbti-block">
          <div className="mbti-letters" aria-label={`MBTI ${result.mbti}`}>
            {result.mbti.split("").map((letter, index) => (
              <span key={`${letter}-${index}`} className="mbti-letter">
                {letter}
              </span>
            ))}
          </div>
          <p className="mbti-title">{result.mbtiTitle}</p>
          <p className="mbti-summary">{result.mbtiSummary}</p>

          <div className="axis-bars">
            {breakdown.map((axis) => {
              const sum = axis.leftScore + axis.rightScore;
              const leftPercent = sum === 0 ? 50 : Math.round((axis.leftScore / sum) * 100);
              const winnerIsLeft = axis.winner === axis.left;
              return (
                <div className="axis-row" key={axis.pair}>
                  <span className={`axis-letter ${winnerIsLeft ? "is-win" : ""}`}>
                    {axis.left}
                    <em>{axis.leftLabel}</em>
                  </span>
                  <span className="axis-track">
                    <span
                      className="axis-fill"
                      style={
                        winnerIsLeft
                          ? { left: 0, width: `${leftPercent}%` }
                          : { left: `${leftPercent}%`, width: `${100 - leftPercent}%` }
                      }
                    />
                    <span className="axis-mark" style={{ left: `${leftPercent}%` }} />
                  </span>
                  <span className={`axis-letter ${!winnerIsLeft ? "is-win" : ""}`}>
                    {axis.right}
                    <em>{axis.rightLabel}</em>
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {isDeep ? (
          <section className="matrix-block">
            <h2 className="section-title">복합 성향 매트릭스</h2>
            <ul className="matrix-list">
              {result.deepResults.map((item) => {
                const detail = detailByCode.get(item.code);
                const intensity = detail?.normalized ?? 0;
                return (
                  <li key={item.code} className={`matrix-row matrix-row--${item.code.toLowerCase()}`}>
                    <span className="matrix-code">{item.code}</span>
                    <span className="matrix-body">
                      <span className="matrix-name">
                        {item.nameKo}
                        <em className="matrix-en">{DEEP_CODE_INFO[item.code].nameEn}</em>
                      </span>
                      <span className="matrix-track">
                        <span className="matrix-fill" style={{ width: `${intensity}%` }} />
                      </span>
                    </span>
                    <span className={`stage-badge stage-badge--sm stage-badge--${item.stage}`}>
                      {item.stage}단계
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="matrix-note">
              강도는 이번 플레이에서 각 코드가 받을 수 있었던 최대치 대비 비율입니다. 한 사람 안에서
              여러 코드가 서로 다른 단계로 함께 나타납니다.
            </p>
          </section>
        ) : null}

        {isDeep ? (
          <section className="evidence-block">
            <h2 className="section-title">행동 근거 리포트</h2>
            {result.evidences.length > 0 ? (
              <ol className="evidence-list">
                {result.evidences.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ol>
            ) : (
              <p className="muted-line">이번 플레이는 특정 코드로 뚜렷하게 기울지 않았습니다.</p>
            )}
          </section>
        ) : null}

        {!isDeep ? (
          <section className="continue-block">
            <p className="eyebrow">여기까지는 절반</p>
            <h2 className="continue-title">심층 단서가 먼저 보입니다</h2>
            <ul className="teaser-list">
              {result.deepResults.slice(0, 2).map((item) => (
                <li key={item.code} className={`teaser-item teaser-item--${item.code.toLowerCase()}`}>
                  <span className="teaser-code">{item.code}</span>
                  <span className="teaser-name">{item.nameKo}</span>
                  <span className="stage-badge stage-badge--sm">{item.stage}단계</span>
                </li>
              ))}
            </ul>
            <p className="teaser-note">
              라이트 8문항 기준 잠정치입니다. 심층 15문항까지 반영하면 단계가 달라질 수 있습니다.
            </p>
            <button className="btn btn--primary btn--full" type="button" onClick={onContinue}>
              심층 모드로 이어서 정밀 분석하기 (15문항 추가)
              <span className="btn-sub">지금까지의 선택과 점수는 그대로 이어집니다</span>
            </button>
          </section>
        ) : null}

        <section className="insight-block" aria-label="딥 인사이트">
          <div className="insight-head">
            <h2 className="section-title">딥 인사이트 · 궁합 카드</h2>
            <span className={`insight-state ${progress.unlockedDeepInsight ? "is-unlocked" : ""}`}>
              {progress.unlockedDeepInsight ? "열림" : "🔒 잠김"}
            </span>
          </div>

          {progress.unlockedDeepInsight ? (
            <>
              <p className="insight-headline">{insight.headline}</p>
              <ul className="insight-lines">
                {insight.lines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <p className="insight-caution">주의 · {insight.caution}</p>
              <div className="match-grid">
                <div className="match-card match-card--best">
                  <span className="match-tag">찰떡 궁합</span>
                  <span className="match-type">{insight.bestMatch.mbti}</span>
                  <span className="match-title">{insight.bestMatch.title}</span>
                  <p>{insight.bestMatch.reason}</p>
                </div>
                <div className="match-card match-card--worst">
                  <span className="match-tag">부딪히는 조합</span>
                  <span className="match-type">{insight.worstMatch.mbti}</span>
                  <span className="match-title">{insight.worstMatch.title}</span>
                  <p>{insight.worstMatch.reason}</p>
                </div>
              </div>
            </>
          ) : (
            <>
              <p className="insight-teaser">
                주력 코드 뒤에 숨은 행동 패턴 3가지와 잘 맞는 MBTI·부딪히는 MBTI를 한 장으로
                정리했습니다.
              </p>
              <div className="insight-blurred" aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
              </div>
              <RewardedAdButton
                label="광고 보고 딥 인사이트 열기"
                hint="한 번 열면 이 브라우저에서는 계속 볼 수 있어요"
                onReward={onUnlockInsight}
              />
            </>
          )}
        </section>

        <section className="result-links" aria-label="결과 해석 안내">
          <p>
            결과를 더 읽는 방법과 자주 묻는 질문은{" "}
            <a href="#/about" className="inline-link">
              사이트 소개 · 이용안내
            </a>
            에, 브라우저에 남는 정보와 광고 쿠키는{" "}
            <a href="#/privacy" className="inline-link">
              개인정보처리방침
            </a>
            에 정리해 두었습니다.
          </p>
        </section>

        <section className="share-block">
          <p className="share-preview">{shareText}</p>
          <div className="share-actions">
            <button className="btn btn--primary" type="button" onClick={handleCopy}>
              결과 문구 복사
            </button>
            <button
              className="btn"
              type="button"
              onClick={handleCopyLink}
              aria-label="친구에게 내 결과 공유하기 — 도전장 링크 복사"
            >
              도전장 링크 복사
            </button>
            {typeof navigator !== "undefined" && typeof navigator.share === "function" ? (
              <button className="btn" type="button" onClick={handleNativeShare}>
                공유 창 열기
              </button>
            ) : null}
            <button className="btn" type="button" onClick={() => void handleSaveCard()}>
              📥 결과 카드 저장
            </button>
            <button className="btn btn--ghost" type="button" onClick={onRestart}>
              처음부터
            </button>
          </div>
          {toast ? (
            <div className="toast" role="status" aria-live="polite">
              {toast}
            </div>
          ) : null}
        </section>

        <AdBanner />

        <details className="stage-legend">
          <summary>1~5단계 기준 보기</summary>
          <ul>
            {([1, 2, 3, 4, 5] as const).map((stage) => (
              <li key={stage}>{STAGE_DESCRIPTION[stage]}</li>
            ))}
          </ul>
        </details>

        <footer className="disclaimer">
          <p>
            이 결과는 의학적·심리학적 진단이 아닙니다. 게임 안에서 관찰된 선택 단서를 바탕으로 만든
            성향 프로파일이며, 같은 사람도 상황과 컨디션에 따라 다른 단계가 나올 수 있습니다.
          </p>
          <p className="disclaimer-note">행동 기반 미니게임 · Behavior Code</p>
        </footer>
      </div>
    </div>
  );
}
