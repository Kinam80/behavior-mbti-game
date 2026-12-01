import { useCallback, useEffect, useRef, useState } from "react";
import { GameScreen } from "./components/GameScreen";
import { Landing } from "./components/Landing";
import { ResultScreen } from "./components/ResultScreen";
import {
  answerChoice,
  buildResult,
  continueToDeep,
  createSession,
  currentScenario,
  type SessionState,
  type StartMode,
} from "./engine/session";
import type { ChoiceOption } from "./types/game";

/** 선택 직후 마이크로 피드백이 머무는 시간 */
const FEEDBACK_MS = 700;

export default function App() {
  const [session, setSession] = useState<SessionState | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleStart = useCallback((mode: StartMode) => {
    setFeedback(null);
    setLocked(false);
    setSession(createSession(mode));
  }, []);

  const handleChoose = useCallback(
    (choice: ChoiceOption) => {
      if (!session || locked) return;
      const next = answerChoice(session, choice.id);
      setFeedback(choice.microFeedback);
      setLocked(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        setSession(next);
        setFeedback(null);
        setLocked(false);
      }, FEEDBACK_MS);
    },
    [locked, session],
  );

  const handleContinue = useCallback(() => {
    setSession((current) => (current ? continueToDeep(current) : current));
  }, []);

  const handleRestart = useCallback(() => {
    setFeedback(null);
    setLocked(false);
    setSession(null);
  }, []);

  if (!session) {
    return <Landing onStart={handleStart} />;
  }

  if (session.phase === "result") {
    return (
      <ResultScreen
        result={buildResult(session)}
        session={session}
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
      locked={locked}
      onChoose={handleChoose}
    />
  );
}
