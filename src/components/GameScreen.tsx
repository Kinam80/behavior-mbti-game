import type { CSSProperties } from "react";
import { CATEGORY_LABEL } from "../data/scenarios";
import { progress, type SessionState } from "../engine/session";
import type { ChoiceOption, ScenarioNode } from "../types/game";
import { ChoiceIcon } from "./ChoiceIcon";
import { SceneArt } from "./SceneArt";

interface GameScreenProps {
  session: SessionState;
  scenario: ScenarioNode;
  feedback: string | null;
  lastChoice?: ChoiceOption | null;
  pickedChoiceId?: string | null;
  locked: boolean;
  onChoose: (choice: ChoiceOption) => void;
}

const SPARKS = [
  { x: -34, y: -30, d: 0 },
  { x: 26, y: -40, d: 0.06 },
  { x: 44, y: -8, d: 0.12 },
  { x: -46, y: 4, d: 0.18 },
  { x: 18, y: 22, d: 0.24 },
  { x: -18, y: 30, d: 0.3 },
];

function Gauge({
  label,
  value,
  tone,
  icon,
}: {
  label: string;
  value: number;
  tone: "energy" | "trust";
  icon: string;
}) {
  return (
    <div className={`gauge gauge--${tone}`}>
      <div className="gauge-head">
        <span className="gauge-label">
          <span aria-hidden="true">{icon}</span> {label}
        </span>
        <span className="gauge-value">{Math.round(value)}</span>
      </div>
      <div className="gauge-track">
        <span className="gauge-fill" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      </div>
    </div>
  );
}

export function GameScreen({
  session,
  scenario,
  feedback,
  lastChoice = null,
  pickedChoiceId = null,
  locked,
  onChoose,
}: GameScreenProps) {
  const { current, total } = progress(session);
  const answered = session.answers.length;
  const modeLabel =
    session.mode === "lite" ? "라이트 모드" : session.continued ? "심층 모드 · 이어서" : "심층 모드";

  return (
    <div className="app-shell game-shell">
      <div className="game">
        <header className="hud">
          <div className="hud-top">
            <span className="mode-chip">{modeLabel}</span>
            <span className="hud-count" aria-label={`${current} / ${total} 상황`}>
              <strong>{current}</strong> / {total}
            </span>
          </div>

          <div
            className="step-track"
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

          <div className="gauges">
            <Gauge label="에너지" value={session.energy} tone="energy" icon="⚡" />
            <Gauge label="신뢰도" value={session.trust} tone="trust" icon="💬" />
          </div>
        </header>

        <main
          className={`scene-stage${feedback ? " is-reacting" : ""}${locked ? " is-locked" : ""}`}
          key={scenario.id}
        >
          <div className="scene-frame">
            <SceneArt scene={scenario.scene} className="scene-stage-art" />

            <div className="scene-top">
              <span className={`category-chip category-chip--${scenario.category}`}>
                {CATEGORY_LABEL[scenario.category]}
              </span>
              <span className="scene-step">STEP {current}</span>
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
            {scenario.bubble ? (
              <p className="scene-bubble">{scenario.bubble}</p>
            ) : null}
            {scenario.clue ? <p className="scene-clue">{scenario.clue}</p> : null}
          </div>
        </main>

        <div className={`choices${scenario.choices.length === 3 ? " choices--three" : ""}`} role="group" aria-label="선택지">
          {scenario.choices.map((choice, index) => {
            const picked = pickedChoiceId === choice.id;
            return (
              <button
                key={choice.id}
                type="button"
                className={`choice${picked ? " is-picked" : ""}${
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
                <span className="choice-art" aria-hidden="true">
                  <ChoiceIcon name={choice.icon} />
                </span>
                <span className="choice-body">
                  <span className="choice-label">{choice.shortLabel}</span>
                  {choice.detail ? <span className="choice-detail">{choice.detail}</span> : null}
                </span>
              </button>
            );
          })}
        </div>

        <p className="hint">눈에 들어오는 쪽을 누르세요 · 정답은 없어요</p>
      </div>

      {feedback ? (
        <div className="feedback feedback--splash" role="status" aria-live="polite">
          <span className="feedback-text">{feedback}</span>
          {lastChoice?.resourceDelta ? (
            <span className="feedback-deltas">
              {typeof lastChoice.resourceDelta.energy === "number" ? (
                <span className={lastChoice.resourceDelta.energy >= 0 ? "is-up" : "is-down"}>
                  ⚡ {lastChoice.resourceDelta.energy > 0 ? "+" : ""}
                  {lastChoice.resourceDelta.energy}
                </span>
              ) : null}
              {typeof lastChoice.resourceDelta.trust === "number" ? (
                <span className={lastChoice.resourceDelta.trust >= 0 ? "is-up" : "is-down"}>
                  💬 {lastChoice.resourceDelta.trust > 0 ? "+" : ""}
                  {lastChoice.resourceDelta.trust}
                </span>
              ) : null}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
