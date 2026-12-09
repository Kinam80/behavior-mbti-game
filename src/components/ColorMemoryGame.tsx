import { useCallback, useEffect, useRef, useState } from "react";

/**
 * 🎨 색깔 기억 — 혼자 노는 사이먼(Simon) 놀이. 서버가 필요 없습니다.
 *
 * - 4색 타일이 차례로 점멸하고, 아이가 같은 순서로 따라 누릅니다.
 * - 라운드마다 순서가 하나씩 길어집니다(3 → 4 → 5 …).
 * - 틀리면 끝. 점수 = 도달한 라운드. 최고 기록은 브라우저에 남깁니다.
 */

const TILES = [
  { id: "red", label: "빨강", hex: "#ef4444", glow: "#ff8b8b" },
  { id: "blue", label: "파랑", hex: "#3b82f6", glow: "#8fbcff" },
  { id: "yellow", label: "노랑", hex: "#facc15", glow: "#ffe680" },
  { id: "green", label: "초록", hex: "#22c55e", glow: "#8ceaa9" },
] as const;

const BEST_KEY = "taerin:color-memory:best";
const FLASH_ON_MS = 420;
const FLASH_GAP_MS = 190;
const START_LENGTH = 3;

type Phase = "ready" | "showing" | "input" | "over";

function readBest(): number {
  try {
    const raw = Number(window.localStorage.getItem(BEST_KEY) ?? "0");
    return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
  } catch {
    return 0;
  }
}

function writeBest(level: number): void {
  try {
    window.localStorage.setItem(BEST_KEY, String(level));
  } catch {
    /* 저장을 못 해도 이번 화면에서는 보입니다 */
  }
}

function randomTile(): number {
  return Math.floor(Math.random() * TILES.length);
}

export function ColorMemoryGame({ onExit }: { onExit: () => void }) {
  const [phase, setPhase] = useState<Phase>("ready");
  const [level, setLevel] = useState(1);
  const [sequence, setSequence] = useState<number[]>([]);
  const [step, setStep] = useState(0);
  const [litTile, setLitTile] = useState<number | null>(null);
  const [wrongTile, setWrongTile] = useState<number | null>(null);
  const [best, setBest] = useState<number>(() => readBest());

  const timers = useRef<number[]>([]);
  const running = useRef(false);

  const clearTimers = useCallback(() => {
    timers.current.forEach((timer) => window.clearTimeout(timer));
    timers.current = [];
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  /** 순서를 하나씩 보여 줍니다. */
  const playSequence = useCallback(
    (next: number[]) => {
      clearTimers();
      running.current = true;
      setPhase("showing");
      setStep(0);
      setWrongTile(null);

      let at = 420;
      next.forEach((tile, index) => {
        timers.current.push(
          window.setTimeout(() => {
            setLitTile(tile);
          }, at),
        );
        timers.current.push(
          window.setTimeout(() => {
            setLitTile(null);
          }, at + FLASH_ON_MS),
        );
        at += FLASH_ON_MS + FLASH_GAP_MS;
        if (index === next.length - 1) {
          timers.current.push(
            window.setTimeout(() => {
              running.current = false;
              setPhase("input");
            }, at + 120),
          );
        }
      });
    },
    [clearTimers],
  );

  const startLevel = useCallback(
    (round: number, base: number[] | null) => {
      // 1라운드는 3개, 그다음부터는 앞 순서에 하나씩만 더합니다.
      const next =
        round === 1 || base === null
          ? Array.from({ length: START_LENGTH }, randomTile)
          : [...base, randomTile()];
      setSequence(next);
      setLevel(round);
      playSequence(next);
    },
    [playSequence],
  );

  const start = useCallback(() => {
    setBest(readBest());
    setWrongTile(null);
    startLevel(1, null);
  }, [startLevel]);

  const finish = useCallback(
    (reached: number) => {
      clearTimers();
      running.current = false;
      setPhase("over");
      setBest((currentBest) => {
        if (reached > currentBest) {
          writeBest(reached);
          return reached;
        }
        return currentBest;
      });
    },
    [clearTimers],
  );

  const tapTile = useCallback(
    (index: number) => {
      if (phase !== "input" || running.current) return;

      if (sequence[step] !== index) {
        setWrongTile(index);
        finish(level);
        return;
      }

      setLitTile(index);
      window.setTimeout(() => setLitTile((current) => (current === index ? null : current)), 180);

      const nextStep = step + 1;
      setStep(nextStep);
      if (nextStep >= sequence.length) {
        window.setTimeout(() => startLevel(level + 1, sequence), 520);
      }
    },
    [finish, level, phase, sequence, startLevel, step],
  );

  return (
    <div className="lounge-panel memory">
      <div className="lounge-panel-head">
        <button type="button" className="lounge-back" onClick={onExit}>
          ← 휴게실
        </button>
        <span className="lounge-badge">1인용</span>
      </div>

      <h2 className="memory-title">🎨 색깔 기억</h2>
      <p className="memory-lede">
        불이 켜진 순서를 그대로 따라 눌러 봐.
        <br />
        한 라운드마다 하나씩 더 길어져.
      </p>

      <div className="memory-status">
        <span className="memory-stat">
          라운드 <strong>{phase === "ready" ? "-" : level}</strong>
        </span>
        <span className="memory-stat">
          최고 기록 <strong>{best}</strong>
        </span>
        {phase === "showing" ? <span className="memory-hint">잘 봐…</span> : null}
        {phase === "input" ? <span className="memory-hint is-go">따라 눌러!</span> : null}
      </div>

      <div className="memory-grid" aria-label="색 타일">
        {TILES.map((tile, index) => (
          <button
            key={tile.id}
            type="button"
            className={[
              "memory-tile",
              litTile === index ? "is-lit" : "",
              wrongTile === index ? "is-wrong" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            style={{
              background: tile.hex,
              boxShadow:
                litTile === index
                  ? `0 0 0 6px ${tile.glow}, 0 18px 30px -14px ${tile.glow}`
                  : undefined,
            }}
            onClick={() => tapTile(index)}
            disabled={phase !== "input"}
            aria-label={tile.label}
          />
        ))}
      </div>

      {phase === "ready" ? (
        <button type="button" className="btn btn--primary lounge-primary" onClick={start}>
          시작하기
        </button>
      ) : null}

      {phase === "over" ? (
        <div className="memory-over" role="status">
          <p className="memory-over-title">{level}라운드까지 갔어!</p>
          <p className="memory-over-note">
            {level >= best ? "최고 기록이야! 🎉" : `최고 기록은 ${best}라운드야.`}
          </p>
          <div className="lounge-actions">
            <button type="button" className="btn btn--primary" onClick={start}>
              다시 하기
            </button>
            <button type="button" className="btn" onClick={onExit}>
              휴게실로
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
