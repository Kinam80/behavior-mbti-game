import { useCallback, useEffect, useRef, useState } from "react";
import { DEEP_CODE_INFO } from "../data/deepCodes";
import { iconForOption, sceneForRound, shortLabelFor } from "../data/miniGameVisuals";
import {
  MINI_GAME_RULES,
  answerRound,
  createMiniGameState,
  lastResult,
  summarize,
  timeoutRound,
} from "../engine/minigame";
import {
  canShowInterstitial,
  loadAdState,
  recordInterstitialShown,
  adConfig,
} from "../lib/adManager";
import { copyText } from "../lib/clipboard";
import {
  buildChallengeText,
  buildShareUrl,
  challengeFromSummary,
  type SharedChallenge,
} from "../lib/share";
import type {
  MiniGameProfile,
  MiniGameRun,
  MiniGameSummary,
  RoundResult,
} from "../types/minigame";
import { AdOverlay } from "./AdOverlay";
import { ChoiceIcon } from "./ChoiceIcon";
import { SceneArt } from "./SceneArt";

/** 선택 직후 피드백이 머무는 시간 */
const ROUND_FEEDBACK_MS = 780;

interface MiniGameScreenProps {
  profile: MiniGameProfile;
  seed?: number;
  shield?: boolean;
  challenge?: SharedChallenge | null;
  roundTimeMs?: number;
  remainingAttempts: number;
  onFinish: (summary: MiniGameSummary) => void;
  onPlayAgain: () => void;
  onBack: () => void;
}

interface Feedback {
  text: string;
  tone: "good" | "shield" | "bad";
}

export function MiniGameScreen({
  profile,
  seed,
  shield = false,
  challenge = null,
  roundTimeMs = MINI_GAME_RULES.roundTimeMs,
  remainingAttempts,
  onFinish,
  onPlayAgain,
  onBack,
}: MiniGameScreenProps) {
  const [game, setGame] = useState<MiniGameRun>(() =>
    createMiniGameState(profile, seed ?? Date.now(), { shield }),
  );
  const [remainingMs, setRemainingMs] = useState(roundTimeMs);
  const [locked, setLocked] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [summary, setSummary] = useState<MiniGameSummary | null>(null);
  const [pending, setPending] = useState<MiniGameSummary | null>(null);
  const [interstitialOpen, setInterstitialOpen] = useState(false);

  const settlingRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const schedule = useCallback((callback: () => void, delay: number) => {
    if (typeof window === "undefined") return;
    const id = window.setTimeout(callback, delay);
    timersRef.current.push(id);
  }, []);

  useEffect(() => {
    const timers = timersRef;
    return () => {
      for (const id of timers.current) window.clearTimeout(id);
      timers.current = [];
    };
  }, []);

  const finishRun = useCallback(
    (run: MiniGameRun) => {
      const next = summarize(run);
      onFinish(next);
      const now = Date.now();
      if (canShowInterstitial(loadAdState(), now)) {
        setPending(next);
        setInterstitialOpen(true);
      } else {
        setSummary(next);
      }
    },
    [onFinish],
  );

  const present = useCallback(
    (next: MiniGameRun, result: RoundResult) => {
      if (settlingRef.current) return;
      settlingRef.current = true;
      setGame(next);
      setLocked(true);

      if (result.success) {
        setFeedback({
          text: `${result.kind === "judgment" ? "정답" : "성향 일치"}! +${result.points}점`,
          tone: "good",
        });
      } else if (result.shielded) {
        setFeedback({ text: `🛡 보호막이 콤보를 지켰습니다 +${result.points}점`, tone: "shield" });
      } else if (result.timedOut) {
        setFeedback({ text: "시간 초과! 콤보가 끊겼습니다", tone: "bad" });
      } else {
        setFeedback({ text: "아쉬워요. 콤보가 끊겼습니다", tone: "bad" });
      }

      schedule(() => {
        settlingRef.current = false;
        setLocked(false);
        setFeedback(null);
        if (next.status === "finished") finishRun(next);
      }, ROUND_FEEDBACK_MS);
    },
    [finishRun, schedule],
  );

  const handleAnswer = useCallback(
    (optionId: string) => {
      if (game.status !== "playing" || locked) return;
      const next = answerRound(game, optionId, remainingMs);
      if (next === game) return;
      const result = lastResult(next);
      if (result) present(next, result);
    },
    [game, locked, present, remainingMs],
  );

  // 라운드가 바뀌면 타이머를 되돌립니다.
  useEffect(() => {
    setRemainingMs(roundTimeMs);
  }, [game.index, roundTimeMs]);

  // 라운드 제한 시간 카운트다운
  useEffect(() => {
    if (game.status !== "playing" || locked || interstitialOpen || summary) return;
    const timer = window.setInterval(() => {
      setRemainingMs((value) => Math.max(0, value - 100));
    }, 100);
    return () => window.clearInterval(timer);
  }, [game.index, game.status, interstitialOpen, locked, summary]);

  // 시간 초과 처리
  useEffect(() => {
    if (game.status !== "playing" || locked || remainingMs > 0 || interstitialOpen || summary) return;
    if (settlingRef.current) return;
    const next = timeoutRound(game);
    const result = lastResult(next);
    if (result) present(next, result);
  }, [game, interstitialOpen, locked, present, remainingMs, summary]);

  const closeInterstitial = useCallback(
    (record: boolean) => {
      if (record) {
        try {
          recordInterstitialShown();
        } catch {
          // 저장 실패는 무시 (광고 노출 자체는 이미 끝났습니다)
        }
      }
      setInterstitialOpen(false);
      setSummary(pending);
      setPending(null);
    },
    [pending],
  );

  if (summary) {
    return (
      <MiniGameSummaryView
        profile={profile}
        summary={summary}
        challenge={challenge}
        remainingAttempts={remainingAttempts}
        onPlayAgain={onPlayAgain}
        onBack={onBack}
      />
    );
  }

  const round = game.rounds[game.index] ?? game.rounds[game.rounds.length - 1];
  const multiplier = 1 + MINI_GAME_RULES.comboStep * Math.max(0, game.combo);
  const instinctTotal = game.rounds.filter((item) => item.kind === "instinct").length;
  const liveSync =
    instinctTotal === 0 ? 0 : Math.round((game.alignedCount / instinctTotal) * 100);
  const timerRatio = Math.max(0, Math.min(1, remainingMs / roundTimeMs));

  return (
    <div className="app-shell mini-shell">
      <div className="mini">
        <header className="mini-hud">
          <div className="mini-hud-top">
            <span className="mode-chip">성향 결단 챌린지</span>
            <span className="mini-round-count">
              <strong>{Math.min(game.index + 1, game.rounds.length)}</strong> / {game.rounds.length}
            </span>
          </div>

          <div className="mini-stats" aria-label="현재 점수">
            <span className="mini-stat">
              <em>점수</em>
              <strong>{game.score}</strong>
            </span>
            <span className="mini-stat">
              <em>콤보</em>
              <strong>
                {game.combo}
                <small> ×{Math.min(MINI_GAME_RULES.comboMax, Math.round(multiplier * 10) / 10)}</small>
              </strong>
            </span>
            <span className="mini-stat">
              <em>싱크로율</em>
              <strong>{liveSync}%</strong>
            </span>
          </div>

          <div className={`mini-timer ${timerRatio <= 0.25 ? "is-urgent" : ""}`}>
            <span className="mini-timer-fill" style={{ width: `${timerRatio * 100}%` }} />
            <span className="mini-timer-text">{(remainingMs / 1000).toFixed(1)}초</span>
          </div>
        </header>

        {round ? (
          <main className="mini-card" key={round.id}>
            <div className="mini-scene">
              <SceneArt scene={sceneForRound(round)} className="mini-scene-art" />
              <div className="mini-scene-top">
                <span className={`mini-tag mini-tag--${round.kind}`}>{round.tag}</span>
                <span className="mini-basis">
                  기준 · {profile.primaryCode}
                  <span className="mini-basis-name"> {DEEP_CODE_INFO[profile.primaryCode].nameKo}</span>
                </span>
              </div>
            </div>

            <p className="mini-prompt">{round.prompt}</p>
            {round.hint ? <p className="mini-hint">{round.hint}</p> : null}

            <div
              className={`mini-options${round.options.length === 2 ? " mini-options--two" : ""}`}
              role="group"
              aria-label="선택지"
            >
              {round.options.map((option, index) => (
                <button
                  key={option.id}
                  type="button"
                  className="mini-option"
                  disabled={locked}
                  aria-label={option.label}
                  onClick={() => handleAnswer(option.id)}
                >
                  <span className="mini-option-key" aria-hidden="true">
                    {String.fromCharCode(65 + index)}
                  </span>
                  <span className="mini-option-art" aria-hidden="true">
                    <ChoiceIcon name={iconForOption(round, option)} />
                  </span>
                  <span className="mini-option-label">{shortLabelFor(option)}</span>
                </button>
              ))}
            </div>
          </main>
        ) : null}

        <div className="mini-footer">
          <span className="mini-shield">
            {game.shieldRemaining > 0 ? "🛡 보호막 1회 대기 중" : "보호막 없음"}
          </span>
          <span className="mini-attempts">남은 도전 {remainingAttempts}회</span>
        </div>

        {feedback ? (
          <div className={`mini-feedback mini-feedback--${feedback.tone}`} role="status" aria-live="polite">
            {feedback.text}
          </div>
        ) : null}
      </div>

      {interstitialOpen ? (
        <AdOverlay
          kind="interstitial"
          config={adConfig()}
          durationSec={Math.max(3, Math.round(adConfig().mockDurationMs / 1000))}
          onComplete={() => closeInterstitial(true)}
          onCancel={() => closeInterstitial(true)}
          onFailed={() => closeInterstitial(false)}
        />
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * 결과 요약
 * ------------------------------------------------------------------ */

interface MiniGameSummaryViewProps {
  profile: MiniGameProfile;
  summary: MiniGameSummary;
  challenge?: SharedChallenge | null;
  remainingAttempts: number;
  onPlayAgain: () => void;
  onBack: () => void;
}

export function MiniGameSummaryView({
  profile,
  summary,
  challenge = null,
  remainingAttempts,
  onPlayAgain,
  onBack,
}: MiniGameSummaryViewProps) {
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const flash = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  const challengePayload = challengeFromSummary(profile, summary);
  const shareUrl = buildShareUrl(challengePayload);
  const shareText = buildChallengeText(challengePayload);

  const copyShareText = useCallback(async () => {
    if (await copyText(shareText)) flash("도전 결과 문구를 복사했어요");
  }, [flash, shareText]);

  const copyShareLink = useCallback(async () => {
    if (await copyText(shareUrl)) flash("도전장 링크를 복사했어요");
  }, [flash, shareUrl]);

  const nativeShare = useCallback(async () => {
    if (typeof navigator === "undefined" || typeof navigator.share !== "function") return;
    try {
      await navigator.share({ title: "성향 결단 챌린지", text: shareText, url: shareUrl });
    } catch {
      // 사용자가 공유를 취소했습니다.
    }
  }, [shareText, shareUrl]);

  const friendScore = challenge?.s ?? null;
  const diff = friendScore === null ? null : summary.score - friendScore;

  return (
    <div className="app-shell mini-shell">
      <div className="mini mini-summary">
        <p className="eyebrow">성향 결단 챌린지 결과</p>

        <div className="summary-hero">
          <span className={`rank-badge rank-badge--${summary.rank.grade.toLowerCase()}`}>
            {summary.rank.grade}
          </span>
          <div className="summary-hero-body">
            <p className="summary-score">
              {summary.score}
              <em>점</em>
            </p>
            <p className="summary-rank-label">{summary.rank.label}</p>
          </div>
        </div>
        <p className="summary-blurb">{summary.rank.blurb}</p>

        <ul className="summary-stats">
          <li>
            <span>성향 싱크로율</span>
            <strong>{summary.syncRate}%</strong>
          </li>
          <li>
            <span>최고 콤보</span>
            <strong>{summary.bestCombo}</strong>
          </li>
          <li>
            <span>정답·일치</span>
            <strong>
              {summary.correctCount}/{summary.totalRounds}
            </strong>
          </li>
          <li>
            <span>보호막</span>
            <strong>{summary.shieldUsed ? "사용" : "미사용"}</strong>
          </li>
        </ul>

        {diff !== null ? (
          <p className={`summary-friend ${diff > 0 ? "is-win" : ""}`}>
            {diff > 0
              ? `친구 기록 ${friendScore}점을 ${diff}점 차로 넘었습니다 🎉`
              : diff === 0
                ? `친구 기록 ${friendScore}점과 동점입니다`
                : `친구 기록 ${friendScore}점까지 ${Math.abs(diff)}점 남았습니다`}
          </p>
        ) : null}

        <div className="share-actions">
          <button
            className="btn btn--primary"
            type="button"
            onClick={onPlayAgain}
            disabled={remainingAttempts <= 0}
          >
            {remainingAttempts > 0 ? `한 번 더 도전 (${remainingAttempts}회 남음)` : "도전 횟수 소진"}
          </button>
          <button className="btn" type="button" onClick={onBack}>
            결과로 돌아가기
          </button>
          <button className="btn" type="button" onClick={copyShareText}>
            결과 문구 복사
          </button>
          <button className="btn" type="button" onClick={copyShareLink}>
            도전장 링크 복사
          </button>
          {typeof navigator !== "undefined" && typeof navigator.share === "function" ? (
            <button className="btn btn--ghost" type="button" onClick={nativeShare}>
              공유하기
            </button>
          ) : null}
        </div>

        <p className="summary-note">
          {profile.mbti} · {profile.primaryCode} 기준으로 채점했습니다. 같은 성향이라도 컨디션에 따라
          1~2라운드씩 흔들릴 수 있습니다.
        </p>

        {toast ? (
          <div className="toast" role="status" aria-live="polite">
            {toast}
          </div>
        ) : null}
      </div>
    </div>
  );
}

