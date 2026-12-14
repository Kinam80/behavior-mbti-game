import { TaerinExit } from "./TaerinExit";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  STUDY_GRADE_OPTIONS,
  StudyError,
  answerQuestion,
  easierLevel,
  fetchLeaderboard,
  finishSession,
  recallStudyNickname,
  rememberStudyNickname,
  startSession,
  type StudyFinished,
  type StudyLeaderboard,
  type StudyState,
} from "../lib/taerinStudy";
import { EMPTY_LEAGUE, fetchLeague, type League } from "../lib/taerinBoards";
import { recallAvatarName } from "../lib/taerinAvatar";
import { claimAchievement, claimBuildingStar } from "../lib/taerinEconomy";
import { LeagueBadges } from "./TaerinBadges";
import { TaerinLeagueBoard } from "./TaerinLeague";

/**
 * 📚 독서실 — 혼자 문제를 풀수록 단계가 올라가는 계단식 연습.
 *
 * `Lv.1 초등 → Lv.2 중등 → Lv.3 고등 → Lv.4 대학·심화`
 * 3문제를 연속으로 맞히면(또는 5문제를 풀 때마다 3문제 이상 맞히면) 한 단계 위로.
 * 한 세션은 10문항이고, 마치면 명예의 명판에 기록이 올라갑니다.
 */

type Phase = "intro" | "play" | "result";

const CHOICE_MARKS = ["①", "②", "③", "④", "⑤"];

export function TaerinStudy() {
  const [phase, setPhase] = useState<Phase>("intro");
  // 📚 v3.9.5 — 독서실에서 처음 푸는 사람도 바로 시작하게, 저장된 이름이 없으면
  // 마을 아바타 이름을 그대로 씁니다(폰에서 이름을 다시 치지 않게).
  const [nickname, setNickname] = useState<string>(() => recallStudyNickname() || recallAvatarName());
  const [session, setSession] = useState<StudyState | null>(null);
  /**
   * 화면에 보이는 문제 — 서버는 답을 받자마자 **다음 문제**를 함께 내려 주기 때문에,
   * 해설을 읽는 동안에는 방금 푼 문제를 그대로 보여 주고 ‘다음 문제’를 눌렀을 때 바꿉니다.
   */
  const [displayQuestion, setDisplayQuestion] = useState<StudyState["question"]>(null);
  const [finished, setFinished] = useState<StudyFinished | null>(null);
  const [board, setBoard] = useState<StudyLeaderboard | null>(null);
  const [league, setLeague] = useState<League>(EMPTY_LEAGUE);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** 🏫 v3.6.0 — 학년별 학업 난이도(0=계단식 · 1~3학년은 그 학년 문제만) */
  const [grade, setGrade] = useState<number>(0);
  /** 답을 고른 뒤 해설을 보여 주는 동안 true */
  const [showingResult, setShowingResult] = useState(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    return () => {
      alive.current = false;
    };
  }, [phase]);

  const loadBoard = useCallback(async () => {
    try {
      const [next, nextLeague] = await Promise.all([fetchLeaderboard(), fetchLeague()]);
      if (alive.current) {
        setBoard(next);
        setLeague(nextLeague);
      }
    } catch {
      /* 명판을 못 읽어도 연습은 그대로 */
    }
  }, []);

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  /* 📚 독서실에 처음 들어오면 별 1개 — 아바타 이름과 같은 이름으로 연습할 때만 */
  useEffect(() => {
    void claimBuildingStar("study", nickname);
    // 화면에 처음 들어올 때 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const levels = session?.levels ?? board?.levels ?? [];
  const levelMeta = useMemo(
    () => levels.find((entry) => entry.level === (session?.level ?? 1)) ?? null,
    [levels, session?.level],
  );

  const cleanName = nickname.trim();

  const start = useCallback(async () => {
    if (busy) return;
    if (!cleanName) {
      setError("명판에 올릴 이름을 먼저 적어 줘!");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      rememberStudyNickname(cleanName);
      const next = await startSession(grade);
      setSession(next);
      setDisplayQuestion(next.question);
      setFinished(null);
      setShowingResult(false);
      setPhase("play");
    } catch (caught) {
      setError(caught instanceof StudyError ? caught.message : "연습을 시작하지 못했어요.");
    } finally {
      setBusy(false);
    }
  }, [busy, cleanName, grade]);

  const choose = useCallback(
    async (choice: number) => {
      if (busy || !session || showingResult) return;
      setBusy(true);
      setError(null);
      try {
        const next = await answerQuestion(session.session_id, choice);
        if (!alive.current) return;
        setSession(next);
        setShowingResult(true);        if (next.done) {
          // 마지막 문제까지 풀었으면 바로 기록을 남긴다
          try {
            const saved = await finishSession(next.session_id, cleanName || recallStudyNickname());
            if (!alive.current) return;
            setFinished(saved);
            /* 🎯 새 최고 단계를 넘었으면 별 1개(하루 3개까지) */
            void claimAchievement(
              "study",
              { level: saved.max_level },
              cleanName || recallStudyNickname(),
            );
          } catch {
            /* 기록 저장에 실패해도 결과는 보여 준다 */
          }
          setPhase("result");
          void loadBoard();
        }
      } catch (caught) {
        setError(caught instanceof StudyError ? caught.message : "잠시 문제가 생겼어요.");
      } finally {
        setBusy(false);
      }
    },
    [busy, cleanName, loadBoard, session, showingResult],
  );

  const goEasier = useCallback(async () => {
    if (busy || !session) return;
    setBusy(true);
    setError(null);
    try {
      const next = await easierLevel(session.session_id);
      if (!alive.current) return;
      setSession(next);
      setDisplayQuestion(next.question);
      setShowingResult(false);
    } catch (caught) {
      setError(caught instanceof StudyError ? caught.message : "단계를 바꾸지 못했어요.");
    } finally {
      setBusy(false);
    }
  }, [busy, session]);

  const nextQuestion = useCallback(() => {
    setDisplayQuestion(session?.question ?? null);
    setShowingResult(false);
  }, [session?.question]);

  const restart = useCallback(() => {
    setSession(null);
    setDisplayQuestion(null);
    setFinished(null);
    setShowingResult(false);
    setPhase("intro");
    void loadBoard();
  }, [loadBoard]);

  const result = showingResult ? session?.result ?? null : null;
  const question = displayQuestion;

  return (
    <div className="app-shell lounge-shell study-shell">
      <div className="lounge-inner">
        <div className="lounge-panel study-panel">
          <div className="lounge-panel-head">
            <TaerinExit />
            <span className="lounge-badge">{phase === "intro" ? "1인용" : `${session?.index ?? 0}/${session?.total ?? 10}문항`}</span>
          </div>

          <h2 className="study-title">📚 독서실</h2>

          {/* ------------------------------------------------------ 시작 */}
          {phase === "intro" ? (
            <div className="study-intro">
              <p className="study-lede">
                문제를 풀수록 단계가 올라가.
                <br />
                <strong>초등 → 중등 → 고등 → 대학·심화</strong>까지!
              </p>

              <ul className="study-ladder">
                {(board?.levels ?? []).map((entry) => (
                  <li key={entry.level} className={`study-step study-step--${entry.level}`}>
                    <span className="study-step-emoji" aria-hidden="true">
                      {entry.emoji}
                    </span>
                    <span className="study-step-name">{entry.name}</span>
                    <span className="study-step-points">1문제 {entry.points}점</span>
                  </li>
                ))}
                {!board?.levels?.length ? (
                  <li className="study-step">
                    <span className="study-step-name">Lv.1 초등 → Lv.4 대학·심화</span>
                  </li>
                ) : null}
              </ul>

              <div className="study-grade" role="group" aria-label="학년별 학업 난이도">
                <span className="setup-label">학년별 난이도</span>
                <div className="study-grade-row">
                  {STUDY_GRADE_OPTIONS.map((option) => (
                    <button
                      key={option.grade}
                      type="button"
                      className={`study-grade-btn${grade === option.grade ? " is-on" : ""}`}
                      aria-pressed={grade === option.grade}
                      onClick={() => setGrade(option.grade)}
                      title={option.desc}
                    >
                      <span aria-hidden="true">{option.emoji}</span> {option.name}
                    </button>
                  ))}
                </div>
                <p className="study-grade-note">
                  {STUDY_GRADE_OPTIONS.find((option) => option.grade === grade)?.desc}
                  {grade ? " — 학년 문제 풀이 섞이지 않아요." : ""}
                </p>
              </div>

              <label className="setup-field">
                <span className="setup-label">명판에 올릴 이름</span>
                <input
                  className="setup-input"
                  value={nickname}
                  onChange={(event) => setNickname(event.target.value.slice(0, 12))}
                  placeholder="이름"
                  maxLength={12}
                  autoComplete="nickname"
                />
              </label>

              <p className="study-rule">
                3문제를 연속으로 맞히면 한 단계 위로! 틀리면 그대로 있고, 원하면 ‘한 단계 쉽게’를
                누를 수 있어.
              </p>

              <button
                type="button"
                className="btn btn--primary lounge-primary"
                onClick={start}
                disabled={busy}
              >
                {busy ? "문 여는 중…" : "연습 시작"}
              </button>

              <StudyBoard board={board} league={league} />
            </div>
          ) : null}

          {/* ------------------------------------------------------ 연습 */}
          {phase === "play" && session ? (
            <div className="study-play">
              <div className="study-hud">
                <span className={`study-level study-level--${session.level}`}>
                  {levelMeta?.emoji ?? "🌱"} {session.level_name}
                </span>
                <span className="study-score">⭐ {session.score}점</span>
              </div>

              <div className="study-progress" aria-hidden="true">
                <span
                  style={{
                    width: `${Math.min(100, (session.index / Math.max(1, session.total)) * 100)}%`,
                  }}
                />
              </div>

              {session.streak > 0 ? (
                <p className="study-streak">🔥 연속 {session.streak}문제 정답!</p>
              ) : null}

              {session.leveled_up ? (
                <p className="study-levelup" role="status">
                  🎉 한 단계 올라갔어요! {session.level_name}
                </p>
              ) : null}

              {question ? (
                <>
                  <div className="study-question-head">
                    <span className="school-chip school-chip--subject">{question.subject}</span>
                    <span className="school-chip school-chip--no">
                      {question.no} / {question.total}
                    </span>
                  </div>
                  <p className="school-prompt study-prompt">{question.prompt}</p>

                  <div className="school-choices" role="group" aria-label="보기">
                    {question.choices.map((choice, index) => {
                      const isMine = result ? result.choice === index : false;
                      const isAnswer = result ? result.answer === index : false;
                      return (
                        <button
                          key={`${question.id}-${index}`}
                          type="button"
                          className={[
                            "school-choice",
                            isMine ? "is-mine" : "",
                            isAnswer && result ? "is-answer" : "",
                            isMine && result && !result.correct ? "is-wrong" : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                          onClick={() => choose(index)}
                          disabled={busy || showingResult}
                          aria-label={`${index + 1}번 ${choice}`}
                        >
                          <span className="school-choice-mark" aria-hidden="true">
                            {CHOICE_MARKS[index]}
                          </span>
                          <span className="school-choice-text">{choice}</span>
                          {isAnswer && result ? <span className="school-choice-tag">정답</span> : null}
                          {isMine && result && !result.correct ? (
                            <span className="school-choice-tag">내 답</span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <p className="study-loading">문제를 준비하고 있어요…</p>
              )}

              {result ? (
                <div className={`study-feedback ${result.correct ? "is-good" : "is-bad"}`}>
                  <p className="study-feedback-title">
                    {result.correct ? `정답! +${result.points}점` : "아쉬워요, 다음엔 맞힐 수 있어!"}
                  </p>
                  <p className="study-feedback-explain">💡 {result.explain}</p>
                  <div className="study-feedback-actions">
                    {!result.correct ? (
                      <button type="button" className="btn" onClick={goEasier} disabled={busy}>
                        한 단계 쉽게
                      </button>
                    ) : null}
                    {!session.done ? (
                      <button type="button" className="btn btn--primary" onClick={nextQuestion}>
                        다음 문제 →
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* ------------------------------------------------------ 결과 */}
          {phase === "result" && session ? (
            <div className="study-result">
              <h3 className="study-result-title">📚 오늘의 기록</h3>
              <div className="study-result-big">
                <strong>{finished?.score ?? session.score}</strong>
                <span>점</span>
              </div>
              <ul className="study-result-rows">
                <li>
                  <span>맞힌 문제</span>
                  <strong>
                    {finished?.correct_count ?? session.correct_count} / {session.total}
                  </strong>
                </li>
                <li>
                  <span>가장 높은 단계</span>
                  <strong>
                    {levels.find((entry) => entry.level === (finished?.max_level ?? session.best_level))
                      ?.name ?? `Lv.${finished?.max_level ?? session.best_level}`}
                  </strong>
                </li>
                <li>
                  <span>내 칭호</span>
                  <strong className="study-result-title-text">
                    🏅 {finished?.title ?? "오늘의 도전자"}
                  </strong>
                </li>
                {finished?.record ? (
                  <li>
                    <span>명판 순위</span>
                    <strong>
                      {finished.record.rank}등 / {finished.record.total}명
                    </strong>
                  </li>
                ) : null}
              </ul>

              <div className="lounge-actions">
                <button type="button" className="btn btn--primary" onClick={restart}>
                  한 번 더
                </button>
                <a className="btn" href="#/taerin">
                  지도로
                </a>
              </div>

              <StudyBoard board={board} league={league} highlight={cleanName} />
            </div>
          ) : null}

          {error ? (
            <p className="lounge-error" role="status">
              {error}
            </p>
          ) : null}
        </div>

        <p className="lounge-foot">꾸준히 풀면 명예의 명판에 내 이름이 걸려요 📚</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ 명예의 명판 */
function StudyBoard({
  board,
  league,
  highlight,
}: {
  board: StudyLeaderboard | null;
  league: League;
  highlight?: string;
}) {
  const first = board?.plates?.first;
  const star = board?.plates?.star;
  const top = board?.board ?? [];
  const badgeFor = (nickname: string | null | undefined) =>
    nickname ? league.badges[nickname] ?? null : null;

  return (
    <section className="study-board" aria-label="명예의 명판">
      <p className="study-board-title">🏅 명예의 명판</p>
      <div className="taerin-study-plates study-board-plates">
        <span className={first?.nickname ? "taerin-study-plate is-filled" : "taerin-study-plate"}>
          독서실의 1인자
          <strong>{first?.nickname ?? "아직 비어 있어요"}</strong>
          <LeagueBadges badge={badgeFor(first?.nickname)} compact />
        </span>
        <span className={star?.nickname ? "taerin-study-plate is-filled" : "taerin-study-plate"}>
          <span className="taerin-plate-star" aria-hidden="true">
            ⭐
          </span>
          독서실의 우주 대스타
          <strong>{star?.nickname ?? "아직 비어 있어요"}</strong>
          <LeagueBadges badge={badgeFor(star?.nickname)} compact />
        </span>
      </div>

      <TaerinLeagueBoard league={league} />

      {top.length ? (
        <ol className="study-board-list">
          {top.slice(0, 5).map((entry) => (
            <li
              key={`${entry.rank}-${entry.nickname}`}
              className={highlight && entry.nickname === highlight ? "is-me" : ""}
            >
              <span className="study-board-rank">{entry.rank}등</span>
              <span className="study-board-name">{entry.nickname}</span>
              <span className="study-board-title-text">{entry.title}</span>
              <strong>{entry.score}점</strong>
            </li>
          ))}
        </ol>
      ) : (
        <p className="study-board-empty">첫 번째 기록의 주인공이 되어 볼까요?</p>
      )}
    </section>
  );
}
