import { CATEGORY_LABEL } from "../data/scenarios";
import { progress, type SessionState } from "../engine/session";
import type { ChoiceOption, ScenarioNode } from "../types/game";

interface GameScreenProps {
  session: SessionState;
  scenario: ScenarioNode;
  feedback: string | null;
  locked: boolean;
  onChoose: (choice: ChoiceOption) => void;
}

function Gauge({ label, value, tone }: { label: string; value: number; tone: "energy" | "trust" }) {
  return (
    <div className={`gauge gauge--${tone}`}>
      <div className="gauge-head">
        <span className="gauge-label">{label}</span>
        <span className="gauge-value">{Math.round(value)}</span>
      </div>
      <div className="gauge-track">
        <span className="gauge-fill" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      </div>
    </div>
  );
}

export function GameScreen({ session, scenario, feedback, locked, onChoose }: GameScreenProps) {
  const { current, total, ratio } = progress(session);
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
            className="progress"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={session.answers.length}
            aria-label="진행률"
          >
            <span className="progress-fill" style={{ width: `${ratio * 100}%` }} />
          </div>

          <div className="gauges">
            <Gauge label="에너지" value={session.energy} tone="energy" />
            <Gauge label="신뢰도" value={session.trust} tone="trust" />
          </div>
        </header>

        <main className="situation" key={scenario.id}>
          <div className="situation-head">
            <span className={`category-chip category-chip--${scenario.category}`}>
              {CATEGORY_LABEL[scenario.category]}
            </span>
            <span className="situation-no">{current}번째 상황</span>
          </div>
          <p className="prompt">{scenario.prompt}</p>
          {scenario.clue ? <p className="clue">{scenario.clue}</p> : null}
        </main>

        <div className="choices" role="group" aria-label="선택지">
          {scenario.choices.map((choice, index) => (
            <button
              key={choice.id}
              type="button"
              className="choice"
              disabled={locked}
              onClick={() => onChoose(choice)}
            >
              <span className="choice-key" aria-hidden="true">
                {String.fromCharCode(65 + index)}
              </span>
              <span className="choice-label">{choice.label}</span>
            </button>
          ))}
        </div>

        <p className="hint">정답은 없습니다. 지금 끌리는 쪽을 고르세요.</p>
      </div>

      {feedback ? (
        <div className="feedback" role="status" aria-live="polite">
          {feedback}
        </div>
      ) : null}
    </div>
  );
}
