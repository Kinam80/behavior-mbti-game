/**
 * 🛡️ 마을 관리실 — 관리자(123)만 여는 시트.
 *
 * - 📊 개요: 신고·제재·별 지갑 수, 최근 작업
 * - ⭐ 별: 닉네임에게 별 선물(＋)/회수(－)
 * - 🚨 신고: 접수된 방명록·편지 → 24시간 침묵 / 아바타 초기화 / 추방 / 해제
 * - 🔑 비밀번호: 지금 비밀번호를 확인하고 새 비밀번호로 바꿉니다
 *
 * 관리자 키는 `X-Admin-Pass` 로만 나갑니다(화면 코드에 키를 박지 않습니다).
 */

import { useCallback, useEffect, useState } from "react";
import {
  AdminError,
  adminActions,
  adminAvatarList,
  adminOverview,
  adminPassword,
  adminResetAvatarKey,
  adminSanction,
  adminStars,
  fetchReports,
  type AdminAction,
  type AdminAvatar,
  type AdminOverview,
  type AdminReport,
  type SanctionAction,
} from "../lib/taerinAdmin";
import { rememberAdminKeySession } from "../lib/taerinAvatar";

type Tab = "overview" | "stars" | "reports" | "avatars" | "password";

const TABS: { id: Tab; label: string; emoji: string }[] = [
  { id: "overview", label: "개요", emoji: "📊" },
  { id: "stars", label: "별", emoji: "⭐" },
  { id: "reports", label: "신고", emoji: "🚨" },
  /* 👥 v3.9.2 — 생성된 닉네임을 보고 아는 사람의 접속 키를 1111 로 초기화 */
  { id: "avatars", label: "닉네임", emoji: "👥" },
  { id: "password", label: "비밀번호", emoji: "🔑" },
];

export interface TaerinAdminPanelProps {
  open: boolean;
  pass: string;
  onClose: () => void;
  /** 새 비밀번호로 바뀌었을 때(부모가 기억해 둔 키를 바꿉니다) */
  onPassChanged?: (next: string) => void;
}

export function TaerinAdminPanel({ open, pass, onClose, onPassChanged }: TaerinAdminPanelProps) {
  const [tab, setTab] = useState<Tab>("overview");
  const [activePass, setActivePass] = useState(pass);
  const [passDraft, setPassDraft] = useState("");
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [actions, setActions] = useState<AdminAction[]>([]);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [statusFilter, setStatusFilter] = useState("open");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needPass, setNeedPass] = useState(false);
  /* ⭐ 별 선물/회수 */
  const [starName, setStarName] = useState("");
  const [starAmount, setStarAmount] = useState("5");
  const [starNote, setStarNote] = useState("");
  /* 🔑 비밀번호 */
  const [oldPass, setOldPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [newPass2, setNewPass2] = useState("");
  /* 👥 v3.9.2 — 닉네임 목록 · 접속 키 초기화 */
  const [avatars, setAvatars] = useState<AdminAvatar[]>([]);
  const [avatarTotal, setAvatarTotal] = useState(0);
  const [avatarAsk, setAvatarAsk] = useState<string | null>(null);
  const [resetKeyValue, setResetKeyValue] = useState("1111");

  const fail = useCallback((caught: unknown) => {
    if (caught instanceof AdminError) {
      setError(caught.message);
      if (caught.status === 401 || caught.status === 403) setNeedPass(true);
      return;
    }
    setError("관리실 작업을 마치지 못했어요");
  }, []);

  const loadOverview = useCallback(async () => {
    if (!activePass) {
      setNeedPass(true);
      return;
    }
    try {
      const data = await adminOverview(activePass);
      setOverview(data);
      setNeedPass(false);
      setActions(data.actions ?? []);
    } catch (caught) {
      fail(caught);
    }
  }, [activePass, fail]);

  const loadReports = useCallback(async () => {
    if (!activePass) {
      setNeedPass(true);
      return;
    }
    try {
      const data = await fetchReports(activePass, statusFilter);
      setReports(data.reports ?? []);
    } catch (caught) {
      fail(caught);
    }
  }, [activePass, statusFilter, fail]);

  /* 👥 v3.9.2 — 닉네임 목록(접속 키는 서버도 보내지 않습니다) */
  const loadAvatars = useCallback(async () => {
    if (!activePass) {
      setNeedPass(true);
      return;
    }
    try {
      const data = await adminAvatarList(activePass);
      setAvatars(data.avatars ?? []);
      setAvatarTotal(data.total ?? (data.avatars ?? []).length);
      if (data.reset_key) setResetKeyValue(data.reset_key);
      setNeedPass(false);
    } catch (caught) {
      fail(caught);
    }
  }, [activePass, fail]);

  /** 🔑 접속 키 초기화 — 두 번 눌러 확인한 뒤 바꿉니다(실수 방지). */
  const resetAvatarKey = async (nickname: string) => {
    if (!nickname) return;
    if (avatarAsk !== nickname) {
      setAvatarAsk(nickname);
      setMessage(`${nickname} 님의 접속 키를 ${resetKeyValue} 로 초기화할까요? 한 번 더 누르면 바뀝니다.`);
      return;
    }
    setAvatarAsk(null);
    setBusy(true);
    setError(null);
    try {
      const result = await adminResetAvatarKey(activePass, nickname);
      setMessage(result.message || `${nickname} 님의 접속 키를 초기화했어요`);
      await loadAvatars();
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setError(null);
    setMessage(null);
    void loadOverview();
  }, [open, loadOverview]);

  useEffect(() => {
    if (!open) return;
    if (tab === "reports") void loadReports();
    if (tab === "avatars") void loadAvatars();
    if (tab === "overview") {
      void adminActions(activePass)
        .then((data) => setActions(data.actions ?? []))
        .catch(() => undefined);
    }
  }, [open, tab, activePass, loadReports, loadAvatars]);

  if (!open) return null;

  const submitPass = () => {
    const value = passDraft.trim();
    if (!value) return;
    setActivePass(value);
    rememberAdminKeySession(value);
    setPassDraft("");
    setNeedPass(false);
    setMessage("관리자 비밀번호를 확인하는 중…");
  };

  const giveStars = async (sign: 1 | -1) => {
    const name = starName.trim();
    const amount = Math.abs(Number(starAmount) || 0);
    if (!name || !amount) {
      setError("닉네임과 별 개수를 적어 주세요");
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await adminStars(activePass, name, amount * sign, starNote.trim());
      setMessage(
        `${name}에게 별 ${result.delta > 0 ? "+" : ""}${result.delta}개 — 지금 ${result.after}개`,
      );
      void loadOverview();
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy(false);
    }
  };

  const sanction = async (report: AdminReport, action: SanctionAction) => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await adminSanction(activePass, report.target, action, report.reason, report.id);
      const labels: Record<SanctionAction, string> = {
        mute_24h: "24시간 침묵",
        reset_avatar: "아바타 초기화",
        ban: "추방",
        unban: "차단 해제",
      };
      setMessage(`${report.target} — ${labels[action]} 했어요`);
      await loadReports();
      void loadOverview();
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy(false);
    }
  };

  const changePassword = async () => {
    if (!oldPass || !newPass) {
      setError("지금 비밀번호와 새 비밀번호를 적어 주세요");
      return;
    }
    if (newPass !== newPass2) {
      setError("새 비밀번호를 두 번 똑같이 적어 주세요");
      return;
    }
    if (newPass.trim().length < 4) {
      setError("새 비밀번호는 4자 이상이에요");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await adminPassword(activePass, oldPass, newPass.trim());
      setMessage(result.message);
      setActivePass(newPass.trim());
      rememberAdminKeySession(newPass.trim());
      onPassChanged?.(newPass.trim());
      setOldPass("");
      setNewPass("");
      setNewPass2("");
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="taerin-admin-backdrop" role="presentation" onClick={onClose}>
      <section
        className="taerin-admin"
        role="dialog"
        aria-modal="true"
        aria-label="마을 관리실"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="taerin-admin-head">
          <h2>🛡️ 마을 관리실</h2>
          <button type="button" className="taerin-admin-close" onClick={onClose} aria-label="관리실 닫기">
            ✕
          </button>
        </header>

        <nav className="taerin-admin-tabs" aria-label="관리실 메뉴">
          {TABS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className={tab === entry.id ? "is-on" : ""}
              aria-pressed={tab === entry.id}
              onClick={() => setTab(entry.id)}
            >
              <span aria-hidden="true">{entry.emoji}</span> {entry.label}
            </button>
          ))}
        </nav>

        {needPass ? (
          <div className="taerin-admin-pass">
            <p>관리자 비밀번호가 필요해요</p>
            <input
              type="password"
              value={passDraft}
              onChange={(event) => setPassDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") submitPass();
              }}
              placeholder="관리자 비밀번호"
              aria-label="관리자 비밀번호"
            />
            <button type="button" className="btn btn--primary" onClick={submitPass}>
              열기
            </button>
          </div>
        ) : null}

        {message ? (
          <p className="taerin-admin-message" role="status">
            {message}
          </p>
        ) : null}
        {error ? (
          <p className="taerin-admin-error" role="status">
            {error}
          </p>
        ) : null}

        {tab === "overview" ? (
          <div className="taerin-admin-pane">
            <div className="taerin-admin-stats">
              <div>
                <em>신고</em>
                <b>{overview?.reports?.open ?? 0}</b>
                <small>전체 {overview?.reports?.total ?? 0}</small>
              </div>
              <div>
                <em>제재</em>
                <b>{overview?.sanctions?.banned ?? 0}</b>
                <small>침묵 {overview?.sanctions?.muted ?? 0}</small>
              </div>
              <div>
                <em>지갑</em>
                <b>{overview?.wallets?.wallets ?? 0}</b>
                <small>집 {overview?.wallets?.homes ?? 0}</small>
              </div>
            </div>
            <h3>최근 작업</h3>
            {actions.length === 0 ? (
              <p className="taerin-admin-empty">아직 기록이 없어요</p>
            ) : (
              <ul className="taerin-admin-list">
                {actions.map((entry) => (
                  <li key={entry.id}>
                    <b>{entry.target || "—"}</b>
                    <span>
                      {entry.action === "stars"
                        ? `별 ${entry.amount > 0 ? "+" : ""}${entry.amount}`
                        : entry.action === "password"
                          ? "비밀번호 변경"
                          : entry.action}
                    </span>
                    <em>{entry.created_at.slice(0, 16).replace("T", " ")}</em>
                  </li>
                ))}
              </ul>
            )}
            <p className="taerin-admin-note">
              관리자 비밀번호 {overview?.password_changed ? "바뀜 🔐" : "기본 키(123) 사용 중"}
            </p>
          </div>
        ) : null}

        {tab === "stars" ? (
          <div className="taerin-admin-pane">
            <label className="taerin-admin-field">
              <span>닉네임</span>
              <input
                value={starName}
                onChange={(event) => setStarName(event.target.value)}
                maxLength={12}
                placeholder="예: 태린"
              />
            </label>            <label className="taerin-admin-field">
              <span>별 개수</span>
              <input
                type="number"
                value={starAmount}
                min={1}
                max={1000}
                onChange={(event) => setStarAmount(event.target.value)}
              />
            </label>
            <label className="taerin-admin-field">
              <span>메모(선택)</span>
              <input
                value={starNote}
                onChange={(event) => setStarNote(event.target.value)}
                maxLength={60}
                placeholder="예: 생일 선물"
              />
            </label>
            <div className="taerin-admin-actions">
              <button type="button" className="btn btn--primary" onClick={() => void giveStars(1)} disabled={busy}>
                ⭐ 선물하기
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => void giveStars(-1)} disabled={busy}>
                ↩ 회수하기
              </button>
            </div>
          </div>
        ) : null}

        {tab === "avatars" ? (
          <div className="taerin-admin-pane">
            <p className="taerin-admin-note">
              만들어 둔 닉네임 {avatarTotal}개 · 지인: 다른 사람이 자기 접속 키를 잊었을 때
              <b> [🔑 접속 키 초기화]</b> 를 누르면 키가 <b>{resetKeyValue}</b> 로 바뀝니다
              (아바타·별·집은 그대로).
            </p>
            <div className="taerin-admin-actions">
              <button type="button" className="btn btn--ghost" onClick={() => void loadAvatars()} disabled={busy}>
                🔄 목록 새로 고침
              </button>
            </div>
            {avatars.length === 0 ? (
              <p className="taerin-admin-empty">아직 저장된 닉네임이 없어요</p>
            ) : (
              <ul className="taerin-admin-avatars">
                {avatars.map((entry) => (
                  <li key={entry.nickname}>
                    <b>
                      {entry.is_admin ? "👑 " : ""}
                      {entry.nickname}
                    </b>
                    <em>{entry.updated_at.slice(0, 10)}</em>
                    <span className="taerin-admin-avatar-note">
                      {entry.has_recovery ? "복구 질문 ✓" : "복구 질문 없음"}
                    </span>
                    <button
                      type="button"
                      className={`taerin-admin-reset${avatarAsk === entry.nickname ? " is-ask" : ""}`}
                      data-edit-id={`admin-reset-${entry.nickname}`}
                      onClick={() => void resetAvatarKey(entry.nickname)}
                      disabled={busy}
                    >
                      {avatarAsk === entry.nickname ? `정말 ${resetKeyValue} 로?` : "🔑 접속 키 초기화"}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}

        {tab === "reports" ? (
          <div className="taerin-admin-pane">
            <div className="taerin-admin-filter">
              {(["open", "closed", "all"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  className={statusFilter === value ? "is-on" : ""}
                  onClick={() => setStatusFilter(value)}
                >
                  {value === "open" ? "접수" : value === "closed" ? "처리함" : "전체"}
                </button>
              ))}
            </div>
            {reports.length === 0 ? (
              <p className="taerin-admin-empty">접수된 신고가 없어요</p>
            ) : (
              <ul className="taerin-admin-reports">
                {reports.map((report) => (
                  <li key={report.id} className={`is-${report.status}`}>
                    <header>
                      <span>{report.kind === "guestbook" ? "📝 방명록" : "💌 편지"}</span>
                      <b>{report.target}</b>
                      <em>{report.created_at.slice(5, 16).replace("T", " ")}</em>
                    </header>
                    <p className="taerin-admin-report-body">{report.body}</p>
                    <p className="taerin-admin-report-meta">
                      신고자 {report.reporter || "?"} · 사유 {report.reason || "말 없음"}
                      {report.home ? ` · 집 ${report.home}` : ""}
                    </p>
                    <div className="taerin-admin-actions">
                      <button type="button" onClick={() => void sanction(report, "mute_24h")} disabled={busy}>
                        🤐 24시간 침묵
                      </button>
                      <button type="button" onClick={() => void sanction(report, "reset_avatar")} disabled={busy}>
                        🧑‍🎨 아바타 초기화
                      </button>
                      <button type="button" className="is-danger" onClick={() => void sanction(report, "ban")} disabled={busy}>
                        🚫 추방
                      </button>
                      <button type="button" onClick={() => void sanction(report, "unban")} disabled={busy}>
                        ✅ 해제
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}

        {tab === "password" ? (
          <div className="taerin-admin-pane">
            <label className="taerin-admin-field">
              <span>지금 비밀번호 (기본 123)</span>
              <input
                type="password"
                value={oldPass}
                onChange={(event) => setOldPass(event.target.value)}
                autoComplete="current-password"
              />
            </label>
            <label className="taerin-admin-field">
              <span>새 비밀번호 (4자 이상)</span>
              <input
                type="password"
                value={newPass}
                onChange={(event) => setNewPass(event.target.value)}
                autoComplete="new-password"
              />
            </label>
            <label className="taerin-admin-field">
              <span>새 비밀번호 한 번 더</span>
              <input
                type="password"
                value={newPass2}
                onChange={(event) => setNewPass2(event.target.value)}
                autoComplete="new-password"
              />
            </label>
            <button type="button" className="btn btn--primary" onClick={() => void changePassword()} disabled={busy}>
              🔑 비밀번호 바꾸기
            </button>
            <p className="taerin-admin-note">
              바꾸면 아바타·통계·관리실이 모두 새 비밀번호로 열려요. 잊지 않게 적어 두세요.
            </p>
          </div>
        ) : null}
      </section>
    </div>
  );
}
