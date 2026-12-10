import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { claimAchievement, claimBuildingStar } from "../lib/taerinEconomy";
import {
  RoomError,
  colorOf,
  fetchRoom,
  leaveRoom,
  remainingMs,
  roomAction,
  type RoomPlayer,
  type RoomState,
  type Seat,
} from "../lib/taerinRooms";

/**
 * 🎨 색깔 스피드 — 친구와 같이 노는 방.
 *
 * 방 상태는 서버가 정하고, 이 화면은 1초마다 상태를 받아 그립니다.
 * 로비(코드·친구 기다리기·시작) → 라운드(목표 색을 가장 먼저!) → 순위.
 */

const POLL_MS = 1000;
const TICK_MS = 150;

interface ColorSpeedRoomProps {
  seat: Seat;
  onExit: () => void;
  onSeatChange: (seat: Seat) => void;
}

function useCountdown(state: RoomState | null) {
  const [, force] = useState(0);
  useEffect(() => {
    if (!state?.deadline_ms) return;
    const timer = window.setInterval(() => force((value) => value + 1), TICK_MS);
    return () => window.clearInterval(timer);
  }, [state?.deadline_ms, state?.round, state?.phase]);
  return state ? remainingMs(state) : 0;
}

export function ColorSpeedRoom({ seat, onExit, onSeatChange }: ColorSpeedRoomProps) {
  const [state, setState] = useState<RoomState>(seat.state);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  /** 이번 라운드에 이미 골랐는지 — 서버 응답을 기다리는 1초 동안 또 눌리지 않게 */
  const [pickedRound, setPickedRound] = useState<number | null>(null);

  const alive = useRef(true);
  const seatRef = useRef(seat);
  seatRef.current = seat;

  const apply = useCallback(
    (next: RoomState) => {
      setState(next);
      if (next.status === "lobby") setPickedRound(null);
      onSeatChange({ ...seatRef.current, state: next });
    },
    [onSeatChange],
  );

  const poll = useCallback(async () => {
    try {
      const next = await fetchRoom(seatRef.current.code, seatRef.current.playerId);
      if (!alive.current) return;
      setError(null);
      apply(next);
    } catch (caught) {
      if (!alive.current) return;
      if (caught instanceof RoomError && caught.status === 404) {
        setError("방이 닫혔어요. 휴게실로 돌아갈게요.");
        window.setTimeout(() => onExit(), 1600);
        return;
      }
      // 잠깐 끊긴 것일 수 있으니 화면은 그대로 두고 다음 차례에 다시 시도합니다.
    }
  }, [apply, onExit]);

  /* 🛋️ 휴게실에 처음 들어오면 별 1개 */
  useEffect(() => {
    void claimBuildingStar("lounge");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    alive.current = true;
    const timer = window.setInterval(() => {
      void poll();
    }, POLL_MS);
    return () => {
      alive.current = false;
      window.clearInterval(timer);
    };
  }, [poll]);

  const remaining = useCountdown(state);

  const run = useCallback(
    async (action: string, payload?: Record<string, unknown>) => {
      if (busy) return;
      setBusy(true);
      try {
        const next = await roomAction(seatRef.current, action, payload);
        apply(next);
        setError(null);
      } catch (caught) {
        const message = caught instanceof RoomError ? caught.message : "잠시 문제가 생겼어요.";
        setError(message);
      } finally {
        setBusy(false);
      }
    },
    [apply, busy],
  );

  const pick = useCallback(
    (colorId: string) => {
      const current = seatRef.current;
      if (!current) return;
      setPickedRound(state.round);
      void run("pick", { round: state.round, color: colorId });
    },
    [run, state.round],
  );

  const leave = useCallback(async () => {
    try {
      await leaveRoom(seatRef.current);
    } catch {
      /* 이미 사라진 방이어도 화면은 나갑니다 */
    }
    alive.current = false;
    onExit();
  }, [onExit]);

  const copyCode = useCallback(async () => {
    const text = state.code;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      setNotice(`코드는 ${text} 야. 친구에게 말해 줘!`);
      window.setTimeout(() => setNotice(null), 2200);
    }
  }, [state.code]);

  const sorted = useMemo(
    () => [...state.players].sort((a, b) => b.score - a.score),
    [state.players],
  );

  const me = state.you;
  const isHost = Boolean(me?.is_host);

  /* 🎯 1등으로 이기면 별 1개 — 끝난 판마다 한 번만 확인합니다. */
  const scoredResult = useRef<string>("");
  useEffect(() => {
    if (state.status !== "finished" || !state.result) return;
    const key = state.result.ranking.map((entry) => `${entry.id}-${entry.score}`).join(",");
    if (scoredResult.current === key) return;
    scoredResult.current = key;
    const mine = state.result.ranking.find((entry) => entry.id === me?.id);
    if (mine?.rank === 1) {
      void claimAchievement("game", { score: 1 }, mine.nickname);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status, state.result]);

  const pickedThisRound = pickedRound === state.round;
  const roundResult = state.round_result;

  return (
    <div className="lounge-panel speed">
      <div className="lounge-panel-head">
        <button type="button" className="lounge-back" onClick={leave}>
          ← 나가기
        </button>
        <span className="lounge-badge">
          {state.status === "lobby" ? "모이는 중" : state.status === "finished" ? "끝!" : `라운드 ${state.round}/${state.total_rounds}`}
        </span>
      </div>

      <div className="speed-code-row">
        <div className="speed-code">
          <span className="speed-code-label">방 코드</span>
          <strong className="speed-code-value">{state.code}</strong>
        </div>
        <button type="button" className="speed-copy" onClick={copyCode}>
          {copied ? "복사됨!" : "복사"}
        </button>
      </div>

      {state.status === "lobby" ? (
        <div className="speed-lobby">
          <p className="speed-lede">
            친구에게 이 네 글자를 알려 줘.
            <br />
            {state.max_players}명까지 들어올 수 있어.
          </p>

          <ul className="speed-players">
            {state.players.map((player: RoomPlayer) => (
              <li key={player.id} className="speed-player">
                <span className="speed-player-name">
                  {player.is_host ? "👑 " : ""}
                  {player.nickname}
                  {player.id === me?.id ? " (나)" : ""}
                </span>
                <span className={player.ready ? "speed-ready is-on" : "speed-ready"}>
                  {player.ready ? "준비 완료" : "기다리는 중"}
                </span>
              </li>
            ))}
          </ul>

          <div className="lounge-actions">
            <button
              type="button"
              className="btn"
              onClick={() => run("ready")}
              disabled={busy}
            >
              {me?.ready ? "준비 취소" : "준비!"}
            </button>
            {isHost ? (
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => run("start")}
                disabled={busy || state.players.length < 2}
              >
                {state.players.length < 2 ? "친구를 기다리는 중…" : "시작하기"}
              </button>
            ) : null}
          </div>
          {isHost && state.players.length >= 2 ? (
            <p className="speed-note">방장인 내가 시작할 수 있어. 친구가 다 들어왔으면 눌러 줘!</p>
          ) : null}
        </div>
      ) : null}

      {state.status !== "lobby" && state.status !== "finished" ? (
        <div className="speed-play">
          <div className="speed-timer" aria-hidden="true">
            <span
              className="speed-timer-bar"
              style={{ width: `${Math.min(100, (remaining / 8000) * 100)}%` }}
            />
          </div>

          {state.phase === "reveal" && roundResult ? (
            <p className="speed-callout">
              {roundResult.reason === "timeout"
                ? "아무도 못 맞췄어! 정답은 " + colorOf(state, roundResult.answer ?? "").label
                : `${roundResult.winner_nickname} 정답! 🎉`}
            </p>
          ) : (
            <p className="speed-callout">이 색을 가장 먼저 눌러!</p>
          )}

          <div
            className="speed-target"
            style={{ background: colorOf(state, state.target ?? "").hex }}
            aria-label={`목표 색 ${colorOf(state, state.target ?? "").label}`}
          >
            <span>{colorOf(state, state.target ?? "").label}</span>
          </div>

          <div className="speed-tiles">
            {state.tiles.map((tileId) => {
              const color = colorOf(state, tileId);
              const isAnswer = state.phase === "reveal" && roundResult?.answer === tileId;
              return (
                <button
                  key={tileId}
                  type="button"
                  className={[
                    "speed-tile",
                    isAnswer ? "is-answer" : "",
                    pickedThisRound ? "is-done" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  style={{ background: color.hex }}
                  onClick={() => pick(tileId)}
                  disabled={busy || state.phase !== "playing" || pickedThisRound}
                  aria-label={color.label}
                >
                  <span>{color.label}</span>
                </button>
              );
            })}
          </div>

          <ul className="speed-scores">
            {sorted.map((player) => (
              <li key={player.id} className="speed-score">
                <span>
                  {player.nickname}
                  {player.id === me?.id ? " (나)" : ""}
                </span>
                <strong>{player.score}</strong>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {state.status === "finished" && state.result ? (
        <div className="speed-result">
          <h3 className="speed-result-title">🏆 오늘의 순위</h3>
          <ol className="speed-ranking">
            {state.result.ranking.map((entry) => (
              <li key={entry.id} className={entry.id === me?.id ? "is-me" : ""}>
                <span className="speed-rank">{entry.rank}등</span>
                <span className="speed-rank-name">{entry.nickname}</span>
                <strong>{entry.score}점</strong>
              </li>
            ))}
          </ol>
          <div className="lounge-actions">
            {isHost ? (
              <button type="button" className="btn btn--primary" onClick={() => run("again")}>
                한 번 더
              </button>
            ) : null}
            <button type="button" className="btn" onClick={leave}>
              나가기
            </button>
          </div>
        </div>
      ) : null}

      {error ? (
        <p className="lounge-error" role="status">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="lounge-notice" role="status">
          {notice}
        </p>
      ) : null}
    </div>
  );
}
