import type { CSSProperties } from "react";
import { modeProgress, type ModeSession } from "../engine/modeTest";
import type { ModeChoice, ModeKey, ModeScenario } from "../types/modeTest";
import { ModeArt } from "./ModeArt";

interface ModeGameScreenProps {
  session: ModeSession;
  scenario: ModeScenario;
  feedback: string | null;
  pickedId: string | null;
  locked: boolean;
  onChoose: (choice: ModeChoice) => void;
}

const MODE_COPY: Record<ModeKey, { chip: string; hint: string; step: string }> = {
  kids: {
    chip: "🐣 어린이 동물 테스트",
    hint: "마음에 드는 걸 눌러 봐 · 정답은 없어",
    step: "문제",
  },
  mz: {
    chip: "⚡ MZ 센스 테스트",
    hint: "눈에 들어오는 쪽으로 · 정답은 없어요",
    step: "Q",
  },
};

const SPARKS = [
  { x: -30, y: -26, d: 0 },
  { x: 24, y: -34, d: 0.06 },
  { x: 40, y: -4, d: 0.12 },
  { x: -42, y: 6, d: 0.18 },
  { x: 16, y: 24, d: 0.24 },
  { x: -14, y: 30, d: 0.3 },
];

export function ModeGameScreen({
  session,
  scenario,
  feedback,
  pickedId,
  locked,
  onChoose,
}: ModeGameScreenProps) {
  const { current, total } = modeProgress(session);
  const copy = MODE_COPY[session.mode];
  const answered = session.answers.length;

  return (
    <div className={`app-shell game-shell mode-shell mode-shell--${session.mode}`} data-mode={session.mode}>
      <div className="game">
        <header className="hud mode-hud">
          <div className="hud-top">
            <span className="mode-chip">{copy.chip}</span>
            <span className="hud-count" aria-label={`${current} / ${total} 문제`}>
              <strong>{current}</strong> / {total}
            </span>
          </div>

          <div
            className="step-track step-track--mode"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={answered}
            aria-label="진행률"
          >
            {Array.from({ length: total }).map((_, index) => (
              <span
                key={index}
                aria-hidden="true"
                className={`step-dot${index < answered ? " is-done" : ""}${
                  index === answered && !feedback ? " is-now" : ""
                }`}
              />
            ))}
          </div>
        </header>

        <main
          className={`scene-stage scene-stage--mode${feedback ? " is-reacting" : ""}${locked ? " is-locked" : ""}`}
          key={scenario.id}
        >
          <div className="scene-frame">
            <ModeArt scene={scenario.scene} className="scene-stage-art" />

            <div className="scene-top">
              <span className="scene-step">
                {copy.step} {current} / {total}
              </span>
            </div>

            {feedback ? (
              <div className="sparkle-layer" aria-hidden="true">
                {SPARKS.map((spark, index) => (
                  <span
                    key={index}
                    className={`spark spark--${index % 3}`}
                    style={
                      {
                        "--spark-x": `${spark.x}px`,
                        "--spark-y": `${spark.y}px`,
                        "--spark-delay": `${spark.d}s`,
                        "--spark-rotate": `${spark.d * 900}deg`,
                      } as CSSProperties
                    }
                  />
                ))}
              </div>
            ) : null}
          </div>

          <div className="scene-caption">
            <h2 className="scene-headline">{scenario.headline}</h2>
            <p className="scene-bubble">{scenario.bubble}</p>
            {scenario.clue ? <p className="scene-clue">{scenario.clue}</p> : null}
          </div>
        </main>

        <div className="choices choices--mode" role="group" aria-label="선택지">
          {scenario.choices.map((choice, index) => {
            const picked = pickedId === choice.id;
            return (
              <button
                key={choice.id}
                type="button"
                className={`choice choice--mode${picked ? " is-picked" : ""}${
                  locked && !picked ? " is-dimmed" : ""
                }`}
                disabled={locked}
                aria-label={choice.label}
                aria-pressed={picked}
                onClick={() => onChoose(choice)}
              >
                <span className="choice-key" aria-hidden="true">
                  {String.fromCharCode(65 + index)}
                </span>
                <span className="choice-art choice-art--emoji" aria-hidden="true">
                  <span className="choice-emoji">{choice.emoji}</span>
                </span>
                <span className="choice-body">
                  <span className="choice-label">{choice.shortLabel}</span>
                  <span className="choice-detail">{choice.detail}</span>
                </span>
              </button>
            );
          })}
        </div>

        <p className="hint">{copy.hint}</p>
      </div>

      {feedback ? (
        <div className="feedback feedback--splash" role="status" aria-live="polite">
          <span className="feedback-text">{feedback}</span>
        </div>
      ) : null}
    </div>
  );
}
