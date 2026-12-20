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
import {
  FUNNEL_MODES,
  FUNNEL_MODE_LABELS,
  FunnelAuthError,
  fetchFunnelSummary,
  funnelChannelLabel,
  type FunnelSummary,
  type FunnelWindow,
} from "../lib/taerinFunnel";
import { recallAdminPass } from "../lib/taerinAvatar";
import { startPollLoop } from "../lib/taerinPerf";

/** 창이 열려 있는 동안 다시 읽는 간격 — 접속자는 금방 바뀌므로 짧게. */
export const STATS_REFRESH_MS = 15_000;

/** 📈 v3.18.1 — 방문자 행동 퍼널 단계(서버 funnel-summary 의 stages 키와 같음) */
export const FUNNEL_STAGE_ROWS: { key: string; label: string; rateKey: string | null }[] = [
  { key: "hub_view", label: "허브 진입 (첫 화면)", rateKey: null },
  { key: "test_start", label: "테스트 시작", rateKey: "hub_to_start" },
  { key: "test_complete", label: "테스트 완료", rateKey: "start_to_complete" },
  { key: "result_share", label: "결과 공유", rateKey: "complete_to_share" },
  { key: "result_card_save", label: "결과 카드 저장", rateKey: "complete_to_card" },
  { key: "world_enter", label: "3D 마을 입장", rateKey: "hub_to_world" },
];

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
  const [funnel, setFunnel] = useState<FunnelSummary | null>(null);
  const [funnelError, setFunnelError] = useState("");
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
    /* 📈 v3.18.1 — 방문자 행동 퍼널(오늘/7일) — 실패해도 접속 현황은 그대로 보여 줍니다. */
    try {
      const nextFunnel = await fetchFunnelSummary(pass);
      if (!mounted.current) return;
      setFunnel(nextFunnel);
      setFunnelError("");
    } catch (error) {
      if (!mounted.current) return;
      setFunnelError(
        error instanceof FunnelAuthError
          ? "퍼널 통계는 관리자만 볼 수 있어요."
          : "퍼널 통계를 읽지 못했어요.",
      );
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

            {funnel ? <FunnelSummarySection summary={funnel} /> : null}
            {!funnel && funnelError ? (
              <section className="taerin-stats-section" aria-label="방문자 행동 퍼널">
                <h3>
                  📈 방문자 행동 퍼널 <small>오늘 / 최근 7일</small>
                </h3>
                <p className="taerin-stats-note">{funnelError}</p>
              </section>
            ) : null}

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

function stageCount(window: FunnelWindow, key: string): number {
  const value = window.stages?.[key];
  return typeof value === "number" ? value : 0;
}

function stageRate(window: FunnelWindow, rateKey: string | null): number | null {
  if (!rateKey) return null;
  const value = window.rates?.[rateKey];
  return typeof value === "number" ? value : null;
}

/**
 * 📈 v3.18.1 — “방문자 행동 퍼널 (오늘 / 7일)” 요약 — 관리자 `📊` 창 안에 붙는 섹션.
 *
 * 허브 진입 → 테스트 시작 → 완료 → 공유·카드 저장 → 3D 마을 입장의 전환 수와 비율,
 * 모드별 시작→완료, 모바일 비율, 공유·초대 링크 유입 비율을 폰에서도 한눈에 봅니다.
 */
export function FunnelSummarySection({ summary }: { summary: FunnelSummary }) {
  const today = summary.windows.today;
  const week = summary.windows.week;
  const total = summary.windows.all;
  const channelTop = Object.entries(week.channels ?? {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  const desktopPct = Math.round((100 - (week.devices?.mobile_pct ?? 0)) * 10) / 10;
  return (
    <section className="taerin-stats-section taerin-funnel-section" aria-label="방문자 행동 퍼널">
      <h3>
        📈 방문자 행동 퍼널 <small>오늘 / 최근 7일</small>
      </h3>
      <table className="taerin-funnel-table">
        <thead>
          <tr>
            <th scope="col">단계</th>
            <th scope="col">오늘</th>
            <th scope="col">최근 7일</th>
          </tr>
        </thead>
        <tbody>
          {FUNNEL_STAGE_ROWS.map((row) => {
            const todayCount = stageCount(today, row.key);
            const weekCount = stageCount(week, row.key);
            const todayRate = stageRate(today, row.rateKey);
            const weekRate = stageRate(week, row.rateKey);
            return (
              <tr key={row.key}>
                <th scope="row">{row.label}</th>
                <td>
                  <b>{todayCount}</b>명
                  {todayRate !== null ? <small> {todayRate}%</small> : null}
                </td>
                <td>
                  <b>{weekCount}</b>명
                  {weekRate !== null ? <small> {weekRate}%</small> : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="taerin-stats-note">
        누적 {total.sessions}명 · 방문자는 익명 세션 수예요. 점검·관리자 접속은 집계에서 빠져요
        {summary.excludedQa > 0 ? ` (제외 ${summary.excludedQa}건)` : ""}.
      </p>

      <h4 className="taerin-funnel-sub">
        모드별 시작 → 완료 <small>최근 7일</small>
      </h4>
      <ul className="taerin-funnel-modes">
        {FUNNEL_MODES.map((mode) => {
          const row = week.modes?.[mode] ?? {
            start: 0,
            complete: 0,
            share: 0,
            card_save: 0,
            complete_rate: 0,
          };
          const zero = row.start === 0 && row.complete === 0;
          return (
            <li key={mode} className={zero ? "is-zero" : ""}>
              <span>{FUNNEL_MODE_LABELS[mode]}</span>
              <b>
                {row.start} → {row.complete}
              </b>
              <small>{row.start > 0 ? `${row.complete_rate}%` : "—"}</small>
            </li>
          );
        })}
      </ul>

      <div className="taerin-funnel-mix">
        <span>
          📱 모바일 <b>{week.devices?.mobile_pct ?? 0}%</b> · PC <b>{desktopPct}%</b>
        </span>
        <span>
          🔗 공유·초대 링크 유입 <b>{week.share_pct}%</b>
        </span>
      </div>
      {channelTop.length > 0 ? (
        <ul className="taerin-stats-pages taerin-funnel-channels">
          {channelTop.map(([key, count]) => (
            <li key={key}>
              <span>{funnelChannelLabel(key)}</span>
              <b>{count}명</b>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
