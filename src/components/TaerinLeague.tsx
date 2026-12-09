/**
 * 👑 이번 주 왕관 리그 — 독서실 점수로 매기는 주간 순위.
 *
 * 이번 주(월~일)에 독서실에서 모은 점수 합계로 1·2·3등을 정하고,
 * 1등에게 금색 왕관, 2등 은색, 3등 동색을 답니다. 같은 사람이 다음 주에도 1등이면
 * 금색 왕관 위에 별이 하나씩 쌓이고, 별 5개는 빨간 별 1개로 승급합니다.
 */

import type { League } from "../lib/taerinBoards";
import { CrownIcon, LeagueBadges } from "./TaerinBadges";

interface TaerinLeagueBoardProps {
  league: League;
  /** 지도에서는 접어 두고, 독서실에서는 크게 */
  compact?: boolean;
}

function weekRange(league: League): string {
  const week = league.week;
  if (!week) return "이번 주";
  const [, startMonth, startDay] = week.start.split("-");
  const [, endMonth, endDay] = week.end.split("-");
  const range = `${Number(startMonth)}/${Number(startDay)}~${Number(endMonth)}/${Number(endDay)}`;
  return week.is_current ? `이번 주 ${range}` : `${week.label} ${range}`;
}

export function TaerinLeagueBoard({ league, compact = false }: TaerinLeagueBoardProps) {
  const top = league.board.slice(0, compact ? 3 : 5);
  return (
    <section className={`taerin-league${compact ? " is-compact" : ""}`} aria-label="이번 주 왕관 리그">
      <header className="taerin-league-head">
        <h2 className="taerin-league-title">👑 이번 주 왕관 리그</h2>
        <span className="taerin-league-week">{weekRange(league)}</span>
      </header>

      {top.length > 0 ? (
        <>
          <ol className="taerin-league-list">
            {top.map((entry) => (
              <li
                key={`${entry.rank}-${entry.nickname}`}
                className={`taerin-league-row${entry.crown ? ` is-${entry.crown}` : ""}`}
              >
                <span className="taerin-league-rank" aria-hidden="true">
                  {entry.crown ? <CrownIcon tone={entry.crown} /> : entry.rank}
                </span>
                <span className="taerin-league-name">
                  {entry.nickname}
                  <LeagueBadges badge={entry} compact showCrown={false} />
                </span>
                <span className="taerin-league-score">{entry.score}점</span>
              </li>
            ))}
          </ol>
          {!compact ? (
            <p className="taerin-league-note">
              이번 주 {league.total}명이 겨뤘어요 · 점수는 독서실에서 푼 문제만큼 쌓여요
            </p>
          ) : null}
        </>
      ) : (
        <p className="taerin-league-empty">
          아직 이번 주 기록이 없어요.
          <br />
          독서실에서 문제를 풀면 여기에 왕관이 걸려요!
        </p>
      )}

      {!compact && league.history.length > 1 ? (
        <div className="taerin-league-history">
          <span className="taerin-league-history-title">지난 주 우승</span>
          {league.history
            .filter((entry) => entry.champion)
            .slice(1, 4)
            .map((entry) => (
              <span className="taerin-league-history-item" key={entry.key}>
                {entry.label} <b>{entry.champion}</b>
              </span>
            ))}
        </div>
      ) : null}
    </section>
  );
}

export default TaerinLeagueBoard;
