import { useCallback, useEffect, useRef, useState } from "react";
import { DEEP_CODE_INFO, STAGE_DESCRIPTION, STAGE_LABEL } from "../data/deepCodes";
import { buildShareText, computeDeepScores, computeMbti } from "../engine/scoring";
import type { SessionState } from "../engine/session";
import { copyText } from "../lib/clipboard";
import type { GameResult } from "../types/game";

interface ResultScreenProps {
  result: GameResult;
  session: SessionState;
  onContinue: () => void;
  onRestart: () => void;
}

export function ResultScreen({ result, session, onContinue, onRestart }: ResultScreenProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const isDeep = result.mode === "deep";
  const primary = result.deepResults[0];
  const shareText = buildShareText(result);
  const breakdown = computeMbti(session.answers).breakdown;
  const details = computeDeepScores(session.answers);
  const detailByCode = new Map(details.map((detail) => [detail.code, detail]));

  const flashCopied = useCallback(() => {
    setCopied(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopied(false), 2200);
  }, []);

  const handleCopy = useCallback(async () => {
    const ok = await copyText(shareText);
    if (ok) flashCopied();
  }, [flashCopied, shareText]);

  const handleNativeShare = useCallback(async () => {
    if (typeof navigator.share !== "function") return;
    try {
      await navigator.share({ title: "행동으로 읽는 성향 코드", text: shareText });
    } catch {
      // 사용자가 공유를 취소한 경우입니다.
    }
  }, [shareText]);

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

        <section className="share-block">
          <p className="share-preview">{shareText}</p>
          <div className="share-actions">
            <button className="btn btn--primary" type="button" onClick={handleCopy}>
              {copied ? "복사했어요 ✓" : "결과 문구 복사"}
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
        </section>

        <section className="ad-slot" aria-label="추후 광고·연계 영역">
          {/* 향후 광고/제휴 링크 슬롯: 이 영역만 교체하면 됩니다. */}
          <span className="ad-slot-label">AD</span>
          <span className="ad-slot-text">추후 광고 · 연계 링크가 들어갈 자리</span>
        </section>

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
