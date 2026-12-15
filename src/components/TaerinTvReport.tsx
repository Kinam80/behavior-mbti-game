/**
 * 📺 HANCUM TV — **오늘의 1일 행동 MBTI 방송** (태린이 마을 5단계).
 *
 * 내 집의 TV 를 켜면 이 화면이 방송처럼 열립니다.
 * - 5회 미만: "방송 준비 중!" + 남은 횟수 안내 + [마을로 나가기]
 * - 5회 이상: 아나운서 자막 · 4축 비율 막대 · 오늘 한 행동 배지 · 한 줄 평 · 지난 7일
 *
 * 3D TV 화면이 함께 켜지는 연출은 `TaerinHome` 이 `api3d.current?.setTvOn(true)` 로 맡습니다.
 */

import { useEffect } from "react";
import {
  anchorLine,
  prepareLine,
  weekdayLabel,
  type DailyReport,
} from "../lib/taerinDailyMbti";
import { dayKey, roomSummary } from "../lib/taerinRoomLog";

export interface TaerinTvReportProps {
  open: boolean;
  /** 방 주인(아바타) 이름 — 아나운서 자막에 씁니다 */
  nickname: string;
  report: DailyReport | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
  onGoVillage: () => void;
  onRefresh: () => void;
}

export function TaerinTvReport({
  open,
  nickname,
  report,
  loading,
  error,
  onClose,
  onGoVillage,
  onRefresh,
}: TaerinTvReportProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "Enter") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  /**
   * 🏞️ v3.11.0 — 방(사냥터·채집낚시)이 마을로 넘긴 **딱 두 가지**를 방송에 한 줄로 얹습니다:
   * ① 오늘 획득한 아이템 ② 사냥/채집/낚시를 했다는 행동 횟수.
   * (서버 방송이 따로 세는 행동 수와 섞이지 않게 별도 칸으로 보여 줍니다.)
   */
  const rooms = roomSummary(report?.day || dayKey());
  const total = report ? Math.min(report.total_actions, report.min_actions) : 0;
  const goal = report?.min_actions ?? 5;

  return (
    <div
      className="taerin-tv"
      role="dialog"
      aria-modal="true"
      aria-label="HANCUM TV — 오늘의 행동 MBTI 방송"
      onClick={onClose}
    >
      <div className="taerin-tv-set" onClick={(event) => event.stopPropagation()}>
        <header className="taerin-tv-head">
          <span className="taerin-tv-logo">📡 HANCUM TV</span>
          <span className="taerin-tv-live">● LIVE</span>
          <span className="taerin-tv-title">· 오늘의 행동 MBTI 리포트</span>
          <button type="button" className="taerin-tv-close" aria-label="방송 끄기" onClick={onClose}>
            ✕
          </button>
        </header>

        <div className="taerin-tv-screen">
          <span className="taerin-tv-scan" aria-hidden="true" />
          {loading ? (
            <p className="taerin-tv-loading" role="status">
              📺 방송 신호를 맞추는 중…
            </p>
          ) : !report ? (
            <div className="taerin-tv-error" role="status">
              <p>{error ?? "방송을 켜지 못했어요"}</p>
              <button type="button" className="btn btn--primary" onClick={onRefresh}>
                다시 시도
              </button>
            </div>
          ) : report.unlocked ? (
            <div className="taerin-tv-report">
              <p className="taerin-tv-anchor">“{anchorLine(nickname, report)}”</p>

              <div className="taerin-tv-type">
                <span className="taerin-tv-face" aria-hidden="true">
                  {report.emoji}
                </span>
                <b className="taerin-tv-code">{report.type}</b>
                <span className="taerin-tv-nickname">· {report.title}</span>
              </div>

              <ul className="taerin-tv-axes">
                {report.axes.map((axisInfo) => (
                  <li
                    key={axisInfo.axis}
                    className={`taerin-tv-axis${axisInfo.left_pct >= axisInfo.right_pct ? " is-left" : " is-right"}`}
                    data-axis={axisInfo.axis}
                  >
                    <span className={`taerin-tv-letter${axisInfo.winner === axisInfo.left ? " is-win" : ""}`}>
                      {axisInfo.left} {axisInfo.left_pct}%
                    </span>
                    <span className="taerin-tv-bar" aria-hidden="true">
                      <i style={{ width: `${axisInfo.left_pct}%` }} />
                      <b style={{ width: `${axisInfo.right_pct}%` }} />
                    </span>
                    <span className={`taerin-tv-letter${axisInfo.winner === axisInfo.right ? " is-win" : ""}`}>
                      {axisInfo.right} {axisInfo.right_pct}%
                    </span>
                  </li>
                ))}
              </ul>

              {report.evidence.length > 0 ? (
                <ul className="taerin-tv-evidence" aria-label="오늘 한 행동">
                  {report.evidence.map((entry) => (
                    <li key={entry.action} className="taerin-tv-badge">
                      {entry.emoji} {entry.label} {entry.count}회
                    </li>
                  ))}
                </ul>
              ) : null}

              {rooms.total > 0 ? (
                <div className="taerin-tv-rooms" aria-label="오늘 사냥터·채집터·던전 기록">
                  <span className="taerin-tv-rooms-title">🏞️ 사냥터·채집터·던전에서 남긴 기록</span>
                  <ul>
                    {rooms.hunt ? <li>⚔️ 사냥 {rooms.hunt}</li> : null}
                    {rooms.gather ? <li>🪓 채집 {rooms.gather}</li> : null}
                    {rooms.fish ? <li>🎣 낚시 {rooms.fish}</li> : null}
                    {rooms.dungeon ? <li>🏰 던전 {rooms.dungeon}</li> : null}
                  </ul>
                  {rooms.items.length ? (
                    <p className="taerin-tv-rooms-items">
                      {rooms.items
                        .slice(0, 6)
                        .map((item) => `${item.emoji}${item.name} ×${item.qty}`)
                        .join(" · ")}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <p className="taerin-tv-summary">{report.summary}</p>
              <p className="taerin-tv-line">{report.line}</p>

              {report.recent.length > 0 ? (
                <div className="taerin-tv-recent" aria-label="지난 7일 방송">
                  <span className="taerin-tv-recent-title">지난 7일</span>
                  <ul>
                    {report.recent.map((day) => (
                      <li
                        key={day.day}
                        className={`taerin-tv-day${day.unlocked ? " is-on" : ""}`}
                        title={day.unlocked ? `${day.type} ${day.title}` : `${day.total_actions}회`}
                      >
                        <span>{weekdayLabel(day.day)}</span>
                        <b>{day.unlocked ? day.emoji || day.type : day.total_actions}</b>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="taerin-tv-prepare">
              <p className="taerin-tv-prepare-title">📺 방송 준비 중!</p>
              <p className="taerin-tv-prepare-line" role="status">
                {prepareLine(report)}
              </p>
              <ol className="taerin-tv-dots" aria-hidden="true">
                {Array.from({ length: goal }, (_, index) => (
                  <li key={index} className={index < total ? "is-full" : ""} />
                ))}
              </ol>
              <p className="taerin-tv-prepare-hint">
                {report.evidence.length > 0
                  ? `오늘 한 일: ${report.summary}`
                  : report.total_actions > 0
                    ? "오늘 한 일을 세는 중이에요 — 마을에서 한 번 더 놀이 볼까요?"
                    : "채집·사냥·공부·이웃 놀이 중 무엇이든 좋아요 — 한 번씩 해 보면 금방 열려요!"}
              </p>
              <div className="taerin-tv-actions">
                <button type="button" className="btn btn--primary" onClick={onGoVillage}>
                  🏃 바로 마을로 나가기
                </button>
                <button type="button" className="btn btn--ghost" onClick={onRefresh}>
                  🔄 새로고침
                </button>
              </div>
            </div>
          )}
        </div>

        <footer className="taerin-tv-foot">
          <span>📺 TV를 끄면 마을로 돌아가요</span>
          <b>
            오늘 {total}/{goal}회
          </b>
        </footer>
      </div>
    </div>
  );
}
