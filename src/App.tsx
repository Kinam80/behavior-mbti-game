import { useCallback, useEffect, useRef, useState } from "react";
import { GameScreen } from "./components/GameScreen";
import { Landing } from "./components/Landing";
import { MiniGameScreen } from "./components/MiniGameScreen";
import { ResultScreen } from "./components/ResultScreen";
import { buildMiniGameProfile } from "./engine/minigame";
import {
  answerChoice,
  buildResult,
  continueToDeep,
  createSession,
  currentScenario,
  type SessionState,
  type StartMode,
} from "./engine/session";
import { REWARDED_ATTEMPTS_REWARD } from "./lib/adManager";
import { readChallengeFromLocation, type SharedChallenge } from "./lib/share";
import {
  consumeAttempt,
  grantAttempts,
  loadProgress,
  recordRun,
  unlockDeepInsight as persistInsightUnlock,
} from "./lib/storage";
import type { MiniGameProgress, MiniGameSummary } from "./types/minigame";
import type { ChoiceOption } from "./types/game";

/** 선택 직후 마이크로 피드백이 머무는 시간 */
const FEEDBACK_MS = 700;

interface MiniRun {
  id: number;
  seed: number;
  shield: boolean;
}

export default function App() {
  const [session, setSession] = useState<SessionState | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [picked, setPicked] = useState<ChoiceOption | null>(null);
  const [locked, setLocked] = useState(false);
  const [view, setView] = useState<"quiz" | "mini">("quiz");
  const [progress, setProgress] = useState<MiniGameProgress>(() => loadProgress());
  const [challenge] = useState<SharedChallenge | null>(() => readChallengeFromLocation());
  const [shieldArmed, setShieldArmed] = useState(false);
  const [miniRun, setMiniRun] = useState<MiniRun | null>(null);

  const timerRef = useRef<number | null>(null);
  const runCounter = useRef(0);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleStart = useCallback((mode: StartMode) => {
    setFeedback(null);
    setPicked(null);
    setLocked(false);
    setView("quiz");
    setMiniRun(null);
    setSession(createSession(mode));
  }, []);

  const handleChoose = useCallback(
    (choice: ChoiceOption) => {
      if (!session || locked) return;
      const next = answerChoice(session, choice.id);
      setFeedback(choice.microFeedback);
      setPicked(choice);
      setLocked(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        setSession(next);
        setFeedback(null);
        setPicked(null);
        setLocked(false);
      }, FEEDBACK_MS);
    },
    [locked, session],
  );

  const handleContinue = useCallback(() => {
    setFeedback(null);
    setPicked(null);
    setSession((current) => (current ? continueToDeep(current) : current));
  }, []);

  const handleRestart = useCallback(() => {
    setFeedback(null);
    setPicked(null);
    setLocked(false);
    setView("quiz");
    setMiniRun(null);
    setSession(null);
  }, []);

  /* ---------------- 미니게임 ---------------- */

  const startMiniGame = useCallback(() => {
    const { progress: next, allowed } = consumeAttempt();
    setProgress(next);
    if (!allowed) return;
    runCounter.current += 1;
    setMiniRun({
      id: runCounter.current,
      seed: Date.now() + runCounter.current,
      shield: shieldArmed,
    });
    setShieldArmed(false);
    setView("mini");
  }, [shieldArmed]);

  const handleMiniFinish = useCallback((summary: MiniGameSummary) => {
    setProgress(recordRun(summary));
  }, []);

  const handleArmShield = useCallback(() => {
    setShieldArmed(true);
  }, []);

  const handleGrantAttempts = useCallback(() => {
    setProgress(grantAttempts(REWARDED_ATTEMPTS_REWARD));
  }, []);

  const handleUnlockInsight = useCallback(() => {
    setProgress(persistInsightUnlock());
  }, []);

  const handleBackToResult = useCallback(() => {
    setView("quiz");
  }, []);

  if (!session) {
    return <Landing onStart={handleStart} challenge={challenge} />;
  }

  if (session.phase === "result" && view === "mini" && miniRun) {
    return (
      <MiniGameScreen
        key={miniRun.id}
        profile={buildMiniGameProfile(buildResult(session))}
        seed={miniRun.seed}
        shield={miniRun.shield}
        challenge={challenge}
        remainingAttempts={progress.remainingAttempts}
        onFinish={handleMiniFinish}
        onPlayAgain={startMiniGame}
        onBack={handleBackToResult}
      />
    );
  }

  if (session.phase === "result") {
    return (
      <ResultScreen
        result={buildResult(session)}
        session={session}
        progress={progress}
        challenge={challenge}
        shieldArmed={shieldArmed}
        onStartMiniGame={startMiniGame}
        onArmShield={handleArmShield}
        onGrantAttempts={handleGrantAttempts}
        onUnlockInsight={handleUnlockInsight}
        onContinue={handleContinue}
        onRestart={handleRestart}
      />
    );
  }

  const scenario = currentScenario(session);
  if (!scenario) return null;

  return (
    <GameScreen
      session={session}
      scenario={scenario}
      feedback={feedback}
      lastChoice={picked}
      pickedChoiceId={picked?.id ?? null}
      locked={locked}
      onChoose={handleChoose}
    />
  );
}
