import { useCallback, useEffect, useRef, useState } from "react";
import { buildDeepInsight } from "../data/deepInsight";
import { DEEP_CODE_INFO, STAGE_DESCRIPTION, STAGE_LABEL } from "../data/deepCodes";
import { buildShareText, computeDeepScores, computeMbti } from "../engine/scoring";
import type { SessionState } from "../engine/session";
import { copyText } from "../lib/clipboard";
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
  const breakdown = computeMbti(session.answers).breakdown;
  const details = computeDeepScores(session.answers);
  const detailByCode = new Map(details.map((detail) => [detail.code, detail]));
  const insight = buildDeepInsight(result);

  const flash = useCallback((message: string) => {
    setToast(message);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  const handleCopy = useCallback(async () => {
    if (await copyText(shareText)) flash("결과 문구를 복사했어요");
  }, [flash, shareText]);

  const challengePayload: SharedChallenge = {
    v: 1,
    m: result.mbti,
    c: primaryCode,
    s: progress.bestScore,
    y: progress.bestSyncRate,
  };
  const challengeUrl = buildShareUrl(challengePayload);

  const handleCopyLink = useCallback(async () => {
    if (await copyText(challengeUrl)) flash("도전장 링크를 복사했어요");
  }, [challengeUrl, flash]);

  const handleNativeShare = useCallback(async () => {
    if (typeof navigator === "undefined" || typeof navigator.share !== "function") return;
    try {
      await navigator.share({
        title: "행동으로 읽는 성향 코드",
        text: buildChallengeText(challengePayload),
        url: challengeUrl,
      });
    } catch {
      // 사용자가 공유를 취소한 경우입니다.
    }
  }, [challengePayload, challengeUrl]);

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
              8상황 기준 잠정치입니다. 남은 7상황까지 반영하면 단계가 달라질 수 있습니다.
            </p>
            <button className="btn btn--primary btn--full" type="button" onClick={onContinue}>
              심층 모드로 이어서 정밀 분석하기 (7상황 추가)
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

        <section className="share-block">
          <p className="share-preview">{shareText}</p>
          <div className="share-actions">
            <button className="btn btn--primary" type="button" onClick={handleCopy}>
              결과 문구 복사
            </button>
            <button className="btn" type="button" onClick={handleCopyLink}>
              도전장 링크 복사
            </button>
            {typeof navigator !== "undefined" && typeof navigator.share === "function" ? (
              <button className="btn" type="button" onClick={handleNativeShare}>
                공유하기
              </button>
            ) : null}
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
