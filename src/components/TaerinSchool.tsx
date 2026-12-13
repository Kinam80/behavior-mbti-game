import { TaerinExit } from "./TaerinExit";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { claimAchievement, claimBuildingStar } from "../lib/taerinEconomy";
import {
  RoomError,
  createRoom,
  fetchRoom,
  joinRoom,
  leaveRoom,
  recallNickname,
  rememberNickname,
  remainingMs,
  roomAction,
  type RoomState,
  type Seat,
} from "../lib/taerinRooms";

/**
 * 🏫 학교 — 명찰(학년·반·이름)을 달고 4교시 × 3문항 = 12문항 시험을 겨루는 교실.
 *
 * 흐름: 준비(학년·반·이름 + 명찰 미리보기) → 방 만들기/코드 입장 → 로비(2명 이상)
 *       → 교시 안내 → 문제(15초) → 정답 공개 → … → 결과(1·2·3등 명찰)
 *
 * 방 상태·채점·교시 전이는 모두 서버가 정합니다. 이 화면은 1초마다 받아 그립니다.
 */

const POLL_MS = 1000;
const TICK_MS = 150;
const CHOICE_MARKS = ["①", "②", "③", "④", "⑤"];
const GRADES = [1, 2, 3, 4, 5, 6];
const CLASSES = Array.from({ length: 15 }, (_, index) => index + 1);
const COUNT_CHOICES = [2, 3, 4, 5] as const;
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 10;

type View = "setup" | "room";

function useCountdown(state: RoomState | null) {
  const [, force] = useState(0);
  useEffect(() => {
    if (!state?.deadline_ms) return;
    const timer = window.setInterval(() => force((value) => value + 1), TICK_MS);
    return () => window.clearInterval(timer);
  }, [state?.deadline_ms, state?.round, state?.phase]);
  return state ? remainingMs(state) : 0;
}

function nameplateOf(grade: number, classNo: number, nickname: string): string {
  const clean = nickname.trim();
  if (!clean) return "이름을 적어 주세요";
  return `${grade}학년 ${classNo}반 ${clean}`;
}

function seconds(ms: number): string {
  return (Math.max(0, ms) / 1000).toFixed(1);
}

/* ------------------------------------------------------------------ 준비 */
function SchoolSetup({ onSeat }: { onSeat: (seat: Seat) => void }) {
  const [nickname, setNickname] = useState<string>(() => recallNickname());
  const [grade, setGrade] = useState<number>(5);
  const [classNo, setClassNo] = useState<number>(3);
  const [count, setCount] = useState<number>(4);
  const [codeInput, setCodeInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const cleanName = nickname.trim();
  const plate = nameplateOf(grade, classNo, nickname);

  const guard = useCallback((): boolean => {
    if (cleanName.length > 0) return true;
    setError("명찰에 올릴 이름을 먼저 적어 줘!");
    return false;
  }, [cleanName]);

  const enter = useCallback(
    async (mode: "create" | "join") => {
      if (!guard() || busy) return;
      setBusy(true);
      setError(null);
      try {
        rememberNickname(cleanName);
        const extra = { grade, class_no: classNo };
        const seat =
          mode === "create"
            ? await createRoom("school", cleanName, count, extra)
            : await joinRoom(codeInput, cleanName, extra);
        onSeat(seat);
      } catch (caught) {
        setError(caught instanceof RoomError ? caught.message : "교실에 들어가지 못했어요.");
      } finally {
        setBusy(false);
      }
    },
    [busy, classNo, codeInput, count, grade, guard, cleanName, onSeat],
  );

  return (
    <div className="lounge-panel setup school-setup">
      <div className="lounge-panel-head">
        <TaerinExit />
        <span className="lounge-badge">같이 놀기</span>
      </div>

      <h2 className="setup-title">🏫 학교</h2>
      <p className="setup-lede">
        4교시 · 12문항 시험을 겨루는 교실이야.
        <br />
        한 문제에 15초, 다 같이 같은 문제를 풀어.
      </p>

      <div className={`school-nameplate ${cleanName ? "" : "is-empty"}`}>
        <span className="school-nameplate-label">오늘의 명찰</span>
        <strong className="school-nameplate-text">{plate}</strong>
      </div>

      <div className="school-plate-fields">
        <label className="setup-field school-field--grade">
          <span className="setup-label">학년</span>
          <select
            className="setup-input"
            value={grade}
            onChange={(event) => setGrade(Number(event.target.value))}
            aria-label="학년"
          >
            {GRADES.map((value) => (
              <option key={value} value={value}>
                {value}학년
              </option>
            ))}
          </select>
        </label>
        <label className="setup-field school-field--class">
          <span className="setup-label">반</span>
          <select
            className="setup-input"
            value={classNo}
            onChange={(event) => setClassNo(Number(event.target.value))}
            aria-label="반"
          >
            {CLASSES.map((value) => (
              <option key={value} value={value}>
                {value}반
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* 🏫 v3.6.0 — 학년이 곧 학업 난이도. 학년 문제 풀은 서로 섞이지 않습니다. */}
      <p className="school-grade-note" role="note">
        📚 학업 난이도: <b>{grade <= 1 ? "1학년 기초" : grade === 2 ? "2학년 중급" : "3학년 심화"}</b> —{" "}
        {grade <= 1
          ? "처음 배우는 기초 문제만 나와요"
          : grade === 2
            ? "2학년 몫 문제만 나와요"
            : "3학년 몫 심화 문제만 나와요"}
      </p>

      <label className="setup-field">
        <span className="setup-label">내 이름</span>
        <input
          className="setup-input"
          value={nickname}
          onChange={(event) => setNickname(event.target.value.slice(0, 12))}
          placeholder="이름"
          maxLength={12}
          autoComplete="nickname"
        />
      </label>

      <div className="setup-field">
        <span className="setup-label">몇 명이서?</span>
        <div className="setup-counts">
          {COUNT_CHOICES.map((value) => (
            <button
              key={value}
              type="button"
              className={count === value ? "setup-count is-on" : "setup-count"}
              onClick={() => setCount(value)}
            >
              {value}
            </button>
          ))}
        </div>
        <span className="setup-hint">
          {MIN_PLAYERS}~{MAX_PLAYERS}명 · 지금은 {count}명
        </span>
      </div>

      <button
        type="button"
        className="btn btn--primary lounge-primary"
        onClick={() => enter("create")}
        disabled={busy}
      >
        {busy ? "여는 중…" : "교실 열기"}
      </button>

      <div className="setup-divider">
        <span>또는</span>
      </div>

      <div className="setup-join">
        <label className="setup-field">
          <span className="setup-label">친구가 알려 준 방 코드</span>
          <input
            className="setup-input setup-input--code"
            value={codeInput}
            onChange={(event) =>
              setCodeInput(event.target.value.replace(/[^0-9a-zA-Z]/g, "").toUpperCase().slice(0, 4))
            }
            placeholder="ABCD"
            inputMode="text"
            autoCapitalize="characters"
            autoComplete="off"
            maxLength={4}
            aria-label="방 코드 네 글자"
          />
        </label>
        <button type="button" className="btn lounge-primary" onClick={() => enter("join")} disabled={busy}>
          들어가기
        </button>
      </div>

      {error ? (
        <p className="lounge-error" role="status">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ 교실 */
interface SchoolRoomProps {
  seat: Seat;
  onExit: () => void;
  onSeatChange: (seat: Seat) => void;
}

function SchoolRoom({ seat, onExit, onSeatChange }: SchoolRoomProps) {
  const [state, setState] = useState<RoomState>(seat.state);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  /** 이번 문항에 이미 눌렀는지(서버 응답 1초를 기다리는 동안 또 눌리지 않게) */
  const [chosenRound, setChosenRound] = useState<number | null>(null);

  const alive = useRef(true);
  const seatRef = useRef(seat);
  seatRef.current = seat;

  const apply = useCallback(
    (next: RoomState) => {
      setState(next);
      // 로비로 돌아가면(‘한 번 더’) 다음 시험의 같은 번호 문제를 다시 고를 수 있게 비운다
      if (next.status === "lobby" || next.round === 0) setChosenRound(null);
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
        setError("교실이 닫혔어요. 지도로 돌아갈게요.");
        window.setTimeout(() => onExit(), 1600);
      }
    }
  }, [apply, onExit]);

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
  const school = state.school;
  const me = state.you;
  const isHost = Boolean(me?.is_host);

  /* 🏫 학교에 처음 들어오면 별 1개 — 아바타와 같은 이름일 때만 */
  useEffect(() => {
    void claimBuildingStar("school");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const myChoice = me?.choice ?? null;
  /** 이번 문항에 이미 눌렀는지 — 서버 응답을 기다리는 동안 또 눌리지 않게 */
  const sentThisRound = chosenRound === state.round;

  const run = useCallback(
    async (action: string, payload?: Record<string, unknown>) => {
      if (busy) return;
      setBusy(true);
      try {
        const next = await roomAction(seatRef.current, action, payload);
        apply(next);
        setError(null);
      } catch (caught) {
        setError(caught instanceof RoomError ? caught.message : "잠시 문제가 생겼어요.");
      } finally {
        setBusy(false);
      }
    },
    [apply, busy],
  );

  const answer = useCallback(
    (choice: number) => {
      if (chosenRound === state.round) return;
      setChosenRound(state.round);
      void run("answer", { round: state.round, choice });
    },
    [chosenRound, run, state.round],
  );

  const leave = useCallback(async () => {
    try {
      await leaveRoom(seatRef.current);
    } catch {
      /* 이미 닫힌 방이어도 화면은 나갑니다 */
    }
    alive.current = false;
    onExit();
  }, [onExit]);

  const copyCode = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(state.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      setError(`방 코드는 ${state.code} 야. 친구에게 말해 줘!`);
    }
  }, [state.code]);

  const answeredCount = useMemo(
    () => state.players.filter((player) => player.answered).length,
    [state.players],
  );

  const ranking = state.result?.ranking ?? [];

  /* 🎯 12문제 만점이면 별 1개 — 시험이 끝난 결과마다 한 번만 확인합니다. */
  const scoredResult = useRef<string>("");
  useEffect(() => {
    if (state.status !== "finished" || !state.result || !me) return;
    const key = `${state.round}:${ranking.map((entry) => `${entry.id}-${entry.correct}`).join(",")}`;
    if (scoredResult.current === key) return;
    scoredResult.current = key;
    const mine = ranking.find((entry) => entry.id === me.id);
    if ((mine?.correct ?? 0) >= 12) {
      void claimAchievement("school", { score: 12 }, mine?.nickname);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status, state.result, state.round]);
  const question = school?.question ?? null;
  const reveal = school?.reveal ?? null;
  const myResult = reveal?.results.find((entry) => entry.id === me?.id) ?? null;

  return (
    <div className="lounge-panel school-room">
      <div className="lounge-panel-head">
        <TaerinExit onClick={leave} label="← 나가기" />
        <span className="lounge-badge">
          {state.status === "lobby"
            ? "모이는 중"
            : state.status === "finished"
              ? "시험 끝!"
              : `${school?.period ?? 1}교시 · ${state.round}/${school?.total_questions ?? 12}`}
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

      {/* ---------------------------------------------------------- 로비 */}
      {state.status === "lobby" ? (
        <div className="speed-lobby">
          <p className="speed-lede">
            친구에게 이 네 글자를 알려 줘.
            <br />
            두 명부터 시험을 볼 수 있어(최대 {state.max_players}명).
          </p>

          <ul className="speed-players school-players">
            {state.players.map((player) => (
              <li key={player.id} className="speed-player">
                <span className="speed-player-name">
                  {player.is_host ? "👑 " : ""}
                  <span className="school-plate-mini">{player.nameplate}</span>
                  {player.id === me?.id ? " (나)" : ""}
                </span>
                <span className={player.ready ? "speed-ready is-on" : "speed-ready"}>
                  {player.ready ? "준비 완료" : "기다리는 중"}
                </span>
              </li>
            ))}
          </ul>

          <div className="lounge-actions">
            <button type="button" className="btn" onClick={() => run("ready")} disabled={busy}>
              {me?.ready ? "준비 취소" : "준비!"}
            </button>
            {isHost ? (
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => run("start")}
                disabled={busy || state.players.length < MIN_PLAYERS}
              >
                {state.players.length < MIN_PLAYERS ? "친구를 기다리는 중…" : "시험 시작"}
              </button>
            ) : null}
          </div>
          {isHost && state.players.length >= MIN_PLAYERS ? (
            <p className="speed-note">방장인 내가 시작할 수 있어. 다 들어왔으면 눌러 줘!</p>
          ) : null}
        </div>
      ) : null}

      {/* ------------------------------------------------------ 교시 안내 */}
      {state.status === "playing" && state.phase === "intro" ? (
        <div className="school-intro">
          <p className="school-intro-emoji" aria-hidden="true">
            🔔
          </p>
          <p className="school-intro-title">{school?.period}교시가 시작되었습니다!</p>
          <p className="school-intro-subject">{school?.subject ? `${school.subject} 시간` : "곧 문제가 나와요"}</p>
          <p className="school-intro-note">
            {school?.questions_per_period}문항 · 한 문제에 {school?.question_sec}초
          </p>
          <div className="school-intro-bar" aria-hidden="true">
            <span
              style={{
                width: `${Math.min(100, (remaining / ((school?.intro_sec ?? 3) * 1000)) * 100)}%`,
              }}
            />
          </div>
        </div>
      ) : null}

      {/* ---------------------------------------------------------- 문제 */}
      {state.status === "playing" && (state.phase === "question" || state.phase === "reveal") && question ? (
        <div className="school-play">
          <div className="speed-timer" aria-hidden="true">
            <span
              className="speed-timer-bar"
              style={{
                width: `${
                  state.phase === "question"
                    ? Math.min(100, (remaining / ((school?.question_sec ?? 15) * 1000)) * 100)
                    : Math.min(
                        100,
                        (remaining / ((school?.reveal_sec ?? 3) * 1000)) * 100,
                      )
                }%`,
              }}
            />
          </div>

          <div className="school-meta">
            <span className="school-chip school-chip--period">{school?.period}교시</span>
            <span className="school-chip school-chip--subject">{question.subject}</span>
            <span className="school-chip school-chip--no">
              {question.no} / {school?.total_questions}
            </span>
            {state.phase === "question" ? (
              <span className="school-timer-text" aria-live="off">
                ⏱ {seconds(remaining)}초
              </span>
            ) : null}
          </div>

          <p className="school-prompt">{question.prompt}</p>

          <div className="school-choices" role="group" aria-label="보기">
            {question.choices.map((choice, index) => {
              const isMine = myChoice === index;
              const isAnswer = state.phase === "reveal" && school?.answer === index;
              const isWrongPick = state.phase === "reveal" && isMine && school?.answer !== index;
              return (
                <button
                  key={`${question.no}-${index}`}
                  type="button"
                  className={[
                    "school-choice",
                    isMine ? "is-mine" : "",
                    isAnswer ? "is-answer" : "",
                    isWrongPick ? "is-wrong" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onClick={() => answer(index)}
                  disabled={state.phase !== "question" || Boolean(me?.answered) || sentThisRound || busy}
                  aria-label={`${index + 1}번 ${choice}`}
                >
                  <span className="school-choice-mark" aria-hidden="true">
                    {CHOICE_MARKS[index]}
                  </span>
                  <span className="school-choice-text">{choice}</span>
                  {isAnswer ? <span className="school-choice-tag">정답</span> : null}
                  {isWrongPick ? <span className="school-choice-tag">내 답</span> : null}
                </button>
              );
            })}
          </div>

          {state.phase === "question" ? (
            <p className="school-waiting" role="status">
              {me?.answered
                ? `골랐어요! 친구를 기다리는 중… (${answeredCount}/${state.players.length})`
                : `${answeredCount}/${state.players.length}명이 골랐어요`}
            </p>
          ) : null}

          {state.phase === "reveal" && reveal ? (
            <div className="school-reveal">
              <p className={myResult?.correct ? "school-reveal-title is-good" : "school-reveal-title"}>
                {myResult?.correct ? "정답이에요! 🎉" : myResult?.answered ? "아쉬워요!" : "시간이 다 됐어요!"}
              </p>
              <p className="school-explain">💡 {reveal.explain}</p>
              <ul className="school-results">
                {reveal.results.map((entry) => (
                  <li key={entry.id} className={entry.correct ? "is-good" : ""}>
                    <span className="school-result-name">{entry.nameplate}</span>
                    <span className="school-result-mark">
                      {entry.correct ? "⭕" : entry.answered ? "❌" : "⏰"} {seconds(entry.ms)}초
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <ul className="school-scores">
            {[...state.players]
              .sort((a, b) => b.correct - a.correct || a.total_ms - b.total_ms)
              .map((player) => (
                <li key={player.id} className={player.id === me?.id ? "is-me" : ""}>
                  <span>{player.nameplate}</span>
                  <strong>
                    {player.correct}개 · {seconds(player.total_ms)}초
                  </strong>
                </li>
              ))}
          </ul>
        </div>
      ) : null}

      {/* ---------------------------------------------------------- 결과 */}
      {state.status === "finished" && state.result ? (
        <div className="speed-result school-result">
          <h3 className="speed-result-title">🏫 오늘의 명찰</h3>
          <ol className="school-podium">
            {ranking.slice(0, 3).map((entry) => (
              <li key={entry.id} className={`school-podium-item school-podium-item--${entry.rank}`}>
                <span className="school-podium-rank">{entry.rank}등</span>
                <span className="school-podium-name">{entry.nameplate ?? entry.nickname}</span>
                <span className="school-podium-stat">
                  {entry.correct ?? 0}개 맞힘 · {(Math.max(0, entry.total_ms ?? 0) / 1000).toFixed(1)}초
                </span>
              </li>
            ))}
          </ol>

          {ranking.length > 3 ? (
            <ol className="school-ranking-rest">
              {ranking.slice(3).map((entry) => (
                <li key={entry.id} className={entry.id === me?.id ? "is-me" : ""}>
                  <span>{entry.rank}등</span>
                  <span>{entry.nameplate ?? entry.nickname}</span>
                  <strong>
                    {entry.correct ?? 0}개 · {(Math.max(0, entry.total_ms ?? 0) / 1000).toFixed(1)}초
                  </strong>
                </li>
              ))}
            </ol>
          ) : null}

          <p className="school-result-note">
            맞힌 개수가 같으면 걸린 시간이 짧은 사람이 앞서요.
          </p>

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
    </div>
  );
}

/* ------------------------------------------------------------------ 화면 */
export function TaerinSchool() {
  const [view, setView] = useState<View>("setup");
  const [seat, setSeat] = useState<Seat | null>(null);

  useEffect(() => {
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [view]);

  return (
    <div className="app-shell lounge-shell school-shell">
      <div className="lounge-inner">
        {view === "room" && seat ? (
          <SchoolRoom
            seat={seat}
            onExit={() => {
              setSeat(null);
              setView("setup");
            }}
            onSeatChange={(next) => setSeat(next)}
          />
        ) : (
          <SchoolSetup
            onSeat={(next) => {
              setSeat(next);
              setView("room");
            }}
          />
        )}

        <p className="lounge-foot">시험이 끝나면 1·2·3등 명찰이 지도에 걸려요 🏫</p>
      </div>
    </div>
  );
}
