/**
 * ⭐📅 별·출석부 창 — 상단 유리 바의 `⭐ n` 을 누르면 열립니다.
 *
 * - 이번 달 달력에 출석한 날은 ⭐ 도장이 찍혀 있습니다.
 * - 오늘 출석하면 별 1개(7일 연속이면 +3개 더). 하루 한 번만.
 * - 내가 받은 별·쓴 별, 건물 첫 이용 보너스, 오늘 업적 별(하루 3개까지)을 함께 보여 줍니다.
 */

import { useEffect, useMemo, useState } from "react";
import {
  EconomyError,
  announceStarReward,
  bonusHint,
  checkAttendance,
  monthCalendar,
  type Identity,
  type Wallet,
} from "../lib/taerinEconomy";
import { BUILDING_LABELS } from "../lib/taerinHomeData";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

export interface TaerinAttendanceSheetProps {
  open: boolean;
  onClose: () => void;
  identity: Identity | null;
  wallet: Wallet | null;
  onWallet: (wallet: Wallet) => void;
  onNeedAvatar: () => void;
  onOpenHome: () => void;
}

export function TaerinAttendanceSheet({
  open,
  onClose,
  identity,
  wallet,
  onWallet,
  onNeedAvatar,
  onOpenHome,
}: TaerinAttendanceSheetProps) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  /* 지갑을 막 받아 온 순간에는 출석 정보가 아직 없을 수 있어 한 번 더 확인합니다. */
  const ready = Boolean(wallet && wallet.attendance);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const calendar = useMemo(
    () => (wallet?.attendance ? monthCalendar(wallet.attendance) : []),
    [wallet],
  );

  if (!open) return null;

  const attend = async () => {
    if (!identity || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const result = await checkAttendance(identity);
      if (result.wallet) onWallet(result.wallet);
      if (result.awarded) {
        announceStarReward(
          result.stars_awarded,
          result.bonus ? `${result.streak}일 연속 출석 보너스!` : `${result.streak}일째 출석`,
        );
        setNotice(`⭐ 별 ${result.stars_awarded}개를 받았어요!`);
      } else {
        setNotice("오늘은 이미 출석 도장을 찍었어요. 내일 또 만나요!");
      }
    } catch (caught) {
      setNotice(caught instanceof EconomyError ? caught.message : "출석하지 못했어요");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="taerin-world-sheet-wrap"
      role="dialog"
      aria-modal="true"
      aria-label="별 지갑과 출석부"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="taerin-world-sheet taerin-wallet">
        <header className="taerin-world-sheet-head">
          <h2>⭐ 내 별 · 📅 출석부</h2>
          <button type="button" onClick={onClose} aria-label="별 창 닫기">
            ✕
          </button>
        </header>

        {!identity ? (
          <div className="taerin-wallet-empty">
            <p>
              별은 <b>아바타를 만든 닉네임 + 접속 키</b>에 쌓여요. 먼저 내 아바타를 만들어
              주세요.
            </p>
            <button type="button" className="btn btn--primary" onClick={onNeedAvatar}>
              🧑‍🎨 아바타 만들기
            </button>
          </div>
        ) : !wallet || !ready ? (
          <p className="taerin-mail-empty">내 별을 불러오는 중…</p>
        ) : (
          <>
            <div className="taerin-wallet-hero">
              <div className="taerin-wallet-stars" aria-label={`가진 별 ${wallet.stars}개`}>
                <span aria-hidden="true">⭐</span>
                <strong>{wallet.stars}</strong>
                <em>개</em>
              </div>
              <div className="taerin-wallet-hero-meta">
                <span>모은 별 {wallet.earned_total}</span>
                <span>쓴 별 {wallet.spent_total}</span>
                <span>연속 {wallet.attendance.streak}일</span>
              </div>
            </div>

            <p className="taerin-wallet-lede">
              별은 <b>하루 한 번 출석</b>과 <b>건물 첫 이용</b>, <b>공부·게임 업적</b>으로만
              조금씩 모여요. 그래서 하나하나가 소중해요.
            </p>

            <section className="taerin-wallet-calendar" aria-label="이번 달 출석 달력">
              <div className="taerin-wallet-calendar-head">
                <b>
                  {Number(wallet.attendance.month.split("-")[1])}월 출석
                </b>
                <span>이번 달 {wallet.attendance.days.length}일</span>
              </div>
              <div className="taerin-wallet-weekdays" aria-hidden="true">
                {WEEKDAYS.map((day) => (
                  <span key={day}>{day}</span>
                ))}
              </div>
              <div className="taerin-wallet-grid">
                {calendar.map((week, index) => (
                  <div className="taerin-wallet-week" key={`week-${index}`}>
                    {week.map((cell, cellIndex) => (
                      <span
                        key={cell.key || `empty-${index}-${cellIndex}`}
                        className={`taerin-wallet-day${cell.attended ? " is-on" : ""}${
                          cell.today ? " is-today" : ""
                        }${cell.future ? " is-future" : ""}${
                          cell.day === null ? " is-empty" : ""
                        }`}
                        aria-label={
                          cell.day
                            ? `${cell.day}일${cell.attended ? " 출석" : ""}${cell.today ? " (오늘)" : ""}`
                            : undefined
                        }
                      >
                        {cell.attended ? <span aria-hidden="true">⭐</span> : cell.day ?? ""}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </section>

            <p className="taerin-wallet-bonus">📅 {bonusHint(wallet.attendance)}</p>

            <button
              type="button"
              className={`btn btn--primary taerin-wallet-attend${wallet.attendance.attended_today ? " is-done" : ""}`}
              onClick={() => void attend()}
              disabled={busy || wallet.attendance.attended_today}
            >
              {wallet.attendance.attended_today
                ? "✅ 오늘 출석 완료"
                : busy
                  ? "도장 찍는 중…"
                  : `📅 오늘 출석하고 별 ${wallet.attendance.reward}개 받기`}
            </button>
            {notice ? (
              <p className="taerin-wallet-notice" role="status">
                {notice}
              </p>
            ) : null}

            <section className="taerin-wallet-section" aria-label="건물 첫 이용 보너스">
              <h3>🏫 건물 첫 이용 보너스</h3>
              <ul className="taerin-wallet-buildings">
                {Object.entries(wallet.buildings).map(([key, done]) => (
                  <li key={key} className={done ? "is-done" : ""}>
                    <span aria-hidden="true">{BUILDING_LABELS[key]?.emoji ?? "🏠"}</span>
                    <b>{BUILDING_LABELS[key]?.name ?? key}</b>
                    <em>{done ? "받았어요" : "아직"}</em>
                  </li>
                ))}
              </ul>
            </section>

            <section className="taerin-wallet-section" aria-label="오늘 업적 별">
              <h3>
                🎯 오늘 공부·게임 별{" "}
                <small>
                  {wallet.achievements_today.stars}/{wallet.achievements_today.cap}
                </small>
              </h3>
              <p>
                학교 <b>12문제 만점</b>, 독서실 <b>새 최고 단계</b>, 휴게실·색깔 마을{" "}
                <b>1등</b>이면 별을 받아요. 하루 합쳐 {wallet.achievements_today.cap}개까지.
              </p>
            </section>

            <div className="taerin-wallet-actions">
              <button type="button" className="btn btn--ghost" onClick={onOpenHome}>
                🏠 내 집 꾸미기
              </button>
              <button type="button" className="btn btn--ghost" onClick={onClose}>
                닫기
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
