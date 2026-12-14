/**
 * 📊 방문자 통계 — 관리자만 여는 창.
 *
 * `mbti.hancum.com` 에 지금 몇 명이 놀고 있는지, 오늘 몇 명이 왔는지, 어느 화면을 많이 봤는지,
 * 최근 7일이 어떻게 흘렀는지 한 화면에 모읍니다. 숫자는 사무실 서버
 * (`GET /api/taerin/presence/stats`)가 세고, **관리자 열쇠**(아바타 옷장과 같은 키)로만 열립니다.
 * 일반 방문자에게는 이 창을 여는 단추 자체가 보이지 않습니다.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import {
  PresenceAuthError,
  fetchPresenceStats,
  presencePageLabel,
  type PresenceStats,
} from "../lib/taerinPresence";
import { recallAdminPass } from "../lib/taerinAvatar";
import { startPollLoop } from "../lib/taerinPerf";

/** 창이 열려 있는 동안 다시 읽는 간격 — 접속자는 금방 바뀌므로 짧게. */
export const STATS_REFRESH_MS = 15_000;

type Status = "loading" | "ready" | "denied" | "error";

function dayLabel(day: string): string {
  const [, month, date] = day.split("-");
  if (!month || !date) return day;
  return `${Number(month)}/${Number(date)}`;
}

export function TaerinStatsPanel({ onClose }: { onClose: () => void }) {
  const [stats, setStats] = useState<PresenceStats | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [message, setMessage] = useState("");
  const [refreshedAt, setRefreshedAt] = useState<string>("");
  const mounted = useRef(true);

  const load = useCallback(async () => {
    const pass = recallAdminPass();
    if (!pass) {
      setStatus("denied");
      setMessage("관리자 아바타로 들어와야 볼 수 있어요.");
      return;
    }
    try {
      const next = await fetchPresenceStats(pass);
      if (!mounted.current) return;
      setStats(next);
      setStatus("ready");
      setMessage("");
      setRefreshedAt(
        new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }),
      );
    } catch (error) {
      if (!mounted.current) return;
      if (error instanceof PresenceAuthError) {
        setStatus("denied");
        setMessage("관리자만 볼 수 있어요. 태린이 지도에서 관리자 아바타로 들어와 주세요.");
      } else {
        setStatus("error");
        setMessage("통계를 읽지 못했어요. 서버가 잠깐 쉬고 있는지 확인해 주세요.");
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    /* 💓 v3.9.0 — 관리자 통계도 화면이 가려지면 쉬고, 429 면 간격을 늘립니다. */
    const loop = startPollLoop({ baseMs: STATS_REFRESH_MS, tick: () => load() });
    return () => {
      mounted.current = false;
      loop.stop();
    };
  }, [load]);

  /* Esc 로 닫기 — 다른 창들과 같은 습관 */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const daily = stats?.daily ?? [];
  const peak = Math.max(1, ...daily.map((row) => row.visitors));

  return (
    <div
      className="taerin-world-sheet-wrap"
      role="dialog"
      aria-modal="true"
      aria-label="방문자 통계"
      onClick={onClose}
    >
      <div
        className="taerin-world-sheet taerin-stats-sheet"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="taerin-world-sheet-head">
          <h2>📊 방문자 통계</h2>
          <button
            type="button"
            className="taerin-world-sheet-close"
            onClick={onClose}
            aria-label="통계 창 닫기"
          >
            ✕
          </button>
        </header>

        <p className="taerin-world-sheet-lede">
          태린이의 비밀 놀이터에 지금 몇 명이 놀고 있는지 실시간으로 봐요. 이 창은 관리자에게만
          보여요.
        </p>

        {status === "loading" ? <p className="taerin-stats-note">불러오는 중…</p> : null}

        {status === "denied" || status === "error" ? (
          <div className="taerin-stats-note is-error" role="status">
            <p>{message}</p>
            {status === "error" ? (
              <button type="button" className="taerin-stats-refresh" onClick={() => void load()}>
                다시 불러오기
              </button>
            ) : null}
          </div>
        ) : null}

        {stats ? (
          <>
            <div className="taerin-stats-now">
              <div className="taerin-stats-big">
                <span className="taerin-stats-big-label">지금 접속 중</span>
                <b>{stats.concurrent}</b>
                <span className="taerin-stats-big-unit">명</span>
              </div>
              <div className="taerin-stats-big">
                <span className="taerin-stats-big-label">오늘 방문자</span>
                <b>{stats.todayVisitors}</b>
                <span className="taerin-stats-big-unit">명</span>
              </div>
              <div className="taerin-stats-big">
                <span className="taerin-stats-big-label">오늘 조회수</span>
                <b>{stats.todayPageviews}</b>
                <span className="taerin-stats-big-unit">회</span>
              </div>
            </div>

            <ul className="taerin-stats-facts">
              <li>
                <span>누적 아바타</span>
                <b>{stats.avatars === null ? "—" : `${stats.avatars}명`}</b>
              </li>
              <li>
                <span>활성 초대 방</span>
                <b>
                  {stats.activeRooms}개
                  <small>
                    {" "}
                    (마을 {stats.rooms.world} · 휴게실 {stats.rooms.lounge})
                  </small>
                </b>
              </li>
            </ul>

            {stats.todayPages.length > 0 ? (
              <section className="taerin-stats-section" aria-label="오늘 많이 본 화면">
                <h3>오늘 많이 본 화면</h3>
                <ul className="taerin-stats-pages">
                  {stats.todayPages.map((row) => (
                    <li key={row.page}>
                      <span>{presencePageLabel(row.page)}</span>
                      <b>{row.hits}회</b>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <section className="taerin-stats-section" aria-label="최근 7일 방문자">
              <h3>최근 7일 방문자</h3>
              <ol className="taerin-stats-chart">
                {daily.map((row, index) => {
                  const height = Math.round((row.visitors / peak) * 100);
                  const isToday = index === daily.length - 1;
                  return (
                    <li key={row.day} className={isToday ? "is-today" : ""}>
                      <span className="taerin-stats-bar-value">{row.visitors}</span>
                      <span
                        className="taerin-stats-bar"
                        style={{ height: `${Math.max(row.visitors > 0 ? 8 : 2, height)}%` }}
                        aria-hidden="true"
                      />
                      <span className="taerin-stats-bar-day">
                        {isToday ? "오늘" : dayLabel(row.day)}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </section>

            <div className="taerin-stats-foot">
              <span>{refreshedAt ? `${refreshedAt} 기준 · 15초마다 새로 읽어요` : ""}</span>
              <button type="button" className="taerin-stats-refresh" onClick={() => void load()}>
                새로고침
              </button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
