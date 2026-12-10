/**
 * 🧑‍🎨 내 아바타 꾸미기 — 지도 위에서 걸어다니는 내 캐릭터 만들기.
 *
 * - 로그인 없이 **닉네임 + 자기만의 접속 키**로 저장하고, 다른 기기에서 그 키로 불러옵니다.
 * - 태린 전용 파츠(왕관·한복·날개·별머리띠)는 접속 키로 열립니다. 키는 서버에서만 확인하므로
 *   이 화면의 코드에는 값이 없습니다.
 * - 고른 아바타는 바로 브라우저에 남아, 지도로 돌아가면 길 위를 걷는 캐릭터가 됩니다.
 */

import { useCallback, useMemo, useState } from "react";
import { TaerinAvatarArt } from "./TaerinAvatarArt";
import {
  AVATAR_OPTIONS,
  AVATAR_SECTIONS,
  AvatarError,
  BACKGROUND_GRADIENTS,
  GENDER_PRESETS,
  type AvatarConfig,
  type AvatarParts,
  type AvatarSlot,
  hasAdminPart,
  isAdminUnlocked,
  loadAvatarFromServer,
  loadStoredAvatar,
  randomAvatar,
  recallAvatarKey,
  recallAvatarName,
  rememberAvatarAccount,
  saveAvatarToServer,
  sanitizeAvatar,
  setAdminUnlocked,
  storeAvatar,
  unlockAdminKey,
  defaultAvatar,
  withGender,
} from "../lib/taerinAvatar";

type StatusTone = "ok" | "warn" | "error";

interface Status {
  tone: StatusTone;
  text: string;
}

const ADMIN_KEY_SESSION = "taerin:avatar:admin-key";

function readAdminKeySession(): string {
  try {
    return window.sessionStorage.getItem(ADMIN_KEY_SESSION) ?? "";
  } catch {
    return "";
  }
}

function writeAdminKeySession(value: string): void {
  try {
    if (value) window.sessionStorage.setItem(ADMIN_KEY_SESSION, value);
    else window.sessionStorage.removeItem(ADMIN_KEY_SESSION);
  } catch {
    /* 세션 저장을 못 해도 이번 화면에서는 열려 있습니다 */
  }
}

export function TaerinAvatarScreen() {
  const [config, setConfig] = useState<AvatarConfig>(() => loadStoredAvatar());
  const [unlocked, setUnlocked] = useState<boolean>(() => isAdminUnlocked());
  /** 서버가 "이 아바타는 태린 전용"이라고 확인해 준 상태 — 접속 키를 다시 넣지 않아도 저장됩니다. */
  const [adminOwned, setAdminOwned] = useState(false);
  const [name, setName] = useState<string>(() => recallAvatarName());
  const [passKey, setPassKey] = useState<string>(() => recallAvatarKey());
  const [adminKey, setAdminKey] = useState<string>(() => readAdminKeySession());
  const [adminInput, setAdminInput] = useState("");
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState<"save" | "load" | "unlock" | null>(null);

  const gradient = BACKGROUND_GRADIENTS[config.parts.background] ?? BACKGROUND_GRADIENTS.sky;

  const update = useCallback((slot: AvatarSlot, value: string) => {
    setConfig((current) => {
      const next: AvatarConfig = { version: 1, parts: { ...current.parts, [slot]: value } };
      storeAvatar(next);
      return next;
    });
  }, []);

  /** 성별을 고르면 어울리는 기본 머리·옷까지 함께 (이미 고른 파츠는 그대로) */
  const chooseGender = useCallback((gender: "girl" | "boy") => {
    setConfig((current) => {
      const parts: AvatarParts = withGender(current.parts, gender);
      const next: AvatarConfig = { version: 1, parts };
      storeAvatar(next);
      return next;
    });
  }, []);

  const handleRandom = useCallback(() => {
    const next = randomAvatar(unlocked);
    storeAvatar(next);
    setConfig(next);
    setStatus({ tone: "ok", text: "🎲 새로 골라 봤어! 마음에 안 들면 또 눌러 봐." });
  }, [unlocked]);

  const handleReset = useCallback(() => {
    const next = defaultAvatar();
    storeAvatar(next);
    setConfig(next);
    setStatus({ tone: "ok", text: "처음 모습으로 돌아왔어." });
  }, []);

  const handleUnlock = useCallback(async () => {
    const value = adminInput.trim();
    if (!value) {
      setStatus({ tone: "warn", text: "태린이 접속 키를 넣어 주세요." });
      return;
    }
    setBusy("unlock");
    try {
      const ok = await unlockAdminKey(value);
      if (!ok) {
        setStatus({ tone: "error", text: "접속 키가 맞지 않아요. 다시 확인해 주세요." });
        return;
      }
      setUnlocked(true);
      setAdminUnlocked(true);
      setAdminKey(value);
      writeAdminKeySession(value);
      setAdminInput("");
      setStatus({ tone: "ok", text: "👑 태린 전용 옷과 소품을 열었어요!" });
    } finally {
      setBusy(null);
    }
  }, [adminInput]);

  const handleSave = useCallback(async () => {
    const nickname = name.trim();
    const key = passKey.trim();
    if (!nickname) {
      setStatus({ tone: "warn", text: "닉네임을 넣어 주세요." });
      return;
    }
    if (key.length < 4) {
      setStatus({ tone: "warn", text: "접속 키는 4자부터예요. 나만 아는 걸로 정해 봐." });
      return;
    }
    if (hasAdminPart(config.parts) && !adminKey && !adminOwned) {
      setStatus({ tone: "warn", text: "태린 전용 파츠는 접속 키를 한 번 넣어야 저장돼요." });
      return;
    }
    setBusy("save");
    try {
      const result = await saveAvatarToServer({ nickname, key, config, adminKey });
      rememberAvatarAccount(result.nickname, key);
      setName(result.nickname);
      setAdminOwned(result.is_admin);
      if (result.is_admin) setUnlocked(true);
      setStatus({
        tone: "ok",
        text: result.created
          ? `저장했어요! 이제 다른 기기에서도 '${result.nickname}' + 내 접속 키로 불러올 수 있어요.`
          : "저장했어요. 이전에 저장한 아바타를 새 모습으로 바꿨어요.",
      });
    } catch (error) {
      const message = error instanceof AvatarError ? error.message : "저장하지 못했어요.";
      setStatus({ tone: "error", text: message });
    } finally {
      setBusy(null);
    }
  }, [adminKey, adminOwned, config, name, passKey]);

  const handleLoad = useCallback(async () => {
    const nickname = name.trim();
    const key = passKey.trim();
    if (!nickname || key.length < 4) {
      setStatus({ tone: "warn", text: "닉네임과 접속 키를 넣어 주세요." });
      return;
    }
    setBusy("load");
    try {
      const result = await loadAvatarFromServer({ nickname, key });
      const next = sanitizeAvatar(result.avatar, unlocked || result.is_admin);
      storeAvatar(next);
      setConfig(next);
      rememberAvatarAccount(result.nickname, key);
      if (result.is_admin) {
        // 태린이 아바타는 다른 기기에서도 전용 파츠가 열린 채로 불러옵니다.
        setAdminOwned(true);
        setUnlocked(true);
        setAdminUnlocked(true);
      }
      setStatus({ tone: "ok", text: `'${result.nickname}' 아바타를 불러왔어요.` });
    } catch (error) {
      const message = error instanceof AvatarError ? error.message : "불러오지 못했어요.";
      setStatus({ tone: "error", text: message });
    } finally {
      setBusy(null);
    }
  }, [name, passKey, unlocked]);

  const previewName = name.trim() || "나";
  const adminBadge = useMemo(() => hasAdminPart(config.parts), [config.parts]);
  const gender = config.parts.gender === "boy" ? "boy" : "girl";
  const sections = AVATAR_SECTIONS.filter((section) => section.slot !== "gender");

  /* 맨 위에 두는 저장·불러오기 카드 — 스크롤 없이 이름과 접속 키를 넣고 바로 저장 */
  const accountCard = (
    <section
      className="taerin-av-panel taerin-av-account"
      aria-label="닉네임과 접속 키로 저장하거나 불러오기"
    >
      <div className="taerin-av-row-head">
        <span className="taerin-av-row-title">📝 내 이름 · 접속 키</span>
        <span className="taerin-av-row-hint">로그인 없이, 이 키로 다른 기기에서도 불러와요</span>
      </div>
      <div className="taerin-av-account-fields">
        <label className="taerin-av-field is-compact">
          <span>닉네임</span>
          <input
            type="text"
            value={name}
            maxLength={12}
            placeholder="예: 태린"
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className="taerin-av-field is-compact">
          <span>내 접속 키</span>
          <input
            type="password"
            value={passKey}
            maxLength={32}
            placeholder="4자 이상"
            autoComplete="new-password"
            onChange={(event) => setPassKey(event.target.value)}
          />
        </label>
      </div>
      <div className="taerin-av-actions">
        <button type="button" className="btn" onClick={handleSave} disabled={busy !== null}>
          {busy === "save" ? "저장 중…" : "💾 저장"}
        </button>
        <button type="button" className="btn btn--ghost" onClick={handleLoad} disabled={busy !== null}>
          {busy === "load" ? "불러오는 중…" : "📥 불러오기"}
        </button>
      </div>
    </section>
  );

  return (
    <div className="app-shell taerin-shell">
      <div className="taerin-inner taerin-avatar-inner">
        <header className="taerin-head">
          <a className="taerin-home" href="#/taerin">
            <span aria-hidden="true">←</span> 지도로
          </a>
          <p className="eyebrow">태린이의 비밀 놀이터</p>
          <h1 className="taerin-title">내 아바타</h1>
          <p className="taerin-lede">
            옷·머리·소품을 골라 나만의 캐릭터를 만들어 보자.
            <br />
            지도 위에서 띠리띠리 걸어다닐 거야.
          </p>
        </header>

        {accountCard}

        {status ? (
          <p className={`taerin-av-status is-${status.tone}`} role="status">
            {status.text}
          </p>
        ) : null}

        <section className="taerin-av-stage" aria-label="아바타 미리보기">
          <div
            className="taerin-av-preview"
            style={{
              background: `linear-gradient(180deg, ${gradient[0]} 0%, ${gradient[1]} 100%)`,
            }}
          >
            <TaerinAvatarArt parts={config.parts} className="taerin-av-figure" label="내 아바타" />
            <span className="taerin-av-name">
              {previewName}
              <span className="taerin-av-gender-tag">
                {gender === "boy" ? "👦 남자" : "👧 여자"}
              </span>
              {adminBadge ? <span aria-label="태린 전용 파츠 사용 중"> 👑</span> : null}
            </span>
            <span className="taerin-av-flower" aria-hidden="true">
              🌷
            </span>
          </div>
          <div className="taerin-av-actions">
            <button type="button" className="btn btn--ghost" onClick={handleRandom}>
              🎲 랜덤
            </button>
            <button type="button" className="btn btn--ghost" onClick={handleReset}>
              ↩️ 처음으로
            </button>
            <a className="btn" href="#/taerin">
              지도에 세우기 →
            </a>
          </div>
        </section>

        <section className="taerin-av-panel taerin-av-gender" aria-label="성별 고르기">
          <div className="taerin-av-row-head">
            <span className="taerin-av-row-title">성별</span>
            <span className="taerin-av-row-hint">여자 · 남자 — 모습이 달라져요</span>
          </div>
          <div className="taerin-av-gender-choice" role="group" aria-label="성별">
            {(["girl", "boy"] as const).map((value) => (
              <button
                key={value}
                type="button"
                className={`taerin-av-gender-btn${gender === value ? " is-selected" : ""}`}
                aria-pressed={gender === value}
                onClick={() => chooseGender(value)}
              >
                <span className="taerin-av-gender-emoji" aria-hidden="true">
                  {value === "girl" ? "👧" : "👦"}
                </span>
                <b>{GENDER_PRESETS[value].label}</b>
                <em>{value === "girl" ? "치마 · 긴 머리" : "굵은 눈썹 · 바지 · 숏컷"}</em>
              </button>
            ))}
          </div>
        </section>

        <section className="taerin-av-panel" aria-label="파츠 고르기">
          {sections.map((section) => (
            <div className="taerin-av-row" key={section.slot}>
              <div className="taerin-av-row-head">
                <span className="taerin-av-row-title">{section.title}</span>
                {section.hint ? <span className="taerin-av-row-hint">{section.hint}</span> : null}
              </div>
              <div className="taerin-av-chips" role="group" aria-label={section.title}>
                {AVATAR_OPTIONS[section.slot].map((option) => {
                  const locked = Boolean(option.admin) && !unlocked;
                  const selected = config.parts[section.slot] === option.id;
                  return (
                    <button
                      type="button"
                      key={option.id}
                      className={[
                        "taerin-av-chip",
                        selected ? "is-selected" : "",
                        option.color ? "is-color" : "",
                        locked ? "is-locked" : "",
                        option.admin ? "is-admin" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      aria-pressed={selected}
                      title={option.label}
                      onClick={() => {
                        if (locked) {
                          setStatus({
                            tone: "warn",
                            text: "태린 전용 파츠예요. 아래에 접속 키를 넣으면 열려요.",
                          });
                          return;
                        }
                        update(section.slot, option.id);
                      }}
                    >
                      {option.color ? (
                        <span
                          className="taerin-av-swatch"
                          style={{ background: option.color }}
                          aria-hidden="true"
                        />
                      ) : null}
                      <span className="taerin-av-chip-label">{option.label}</span>
                      {locked ? (
                        <span className="taerin-av-lock" aria-hidden="true">
                          🔒
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </section>

        <section className={`taerin-av-panel taerin-av-admin${unlocked ? " is-open" : ""}`} aria-label="태린 전용">
          <h2 className="taerin-av-panel-title">
            {unlocked ? "👑 태린 전용 열림" : "🔒 태린 전용 옷과 소품"}
          </h2>
          {unlocked ? (
            <p className="taerin-av-panel-note">
              왕관 · 한복 · 날개 · 별머리띠를 쓸 수 있어. 위에서 골라 봐!
              {adminOwned && !adminKey ? " 이 기기에서는 접속 키를 다시 넣지 않아도 저장돼." : ""}
            </p>
          ) : (
            <>
              <p className="taerin-av-panel-note">
                태린이만 쓰는 왕관·한복·날개·별머리띠는 접속 키로 열려. 키는 이 기기에만
                기억해 둘게.
              </p>
              <div className="taerin-av-unlock">
                <input
                  type="password"
                  value={adminInput}
                  maxLength={32}
                  placeholder="태린 접속 키"
                  aria-label="태린 접속 키"
                  onChange={(event) => setAdminInput(event.target.value)}
                />
                <button type="button" className="btn" onClick={handleUnlock} disabled={busy !== null}>
                  {busy === "unlock" ? "확인 중…" : "열기"}
                </button>
              </div>
            </>
          )}
        </section>

        <p className="taerin-foot">태린이 만들고, 아빠가 같이 다듬었어요 🌷</p>
      </div>
    </div>
  );
}

export default TaerinAvatarScreen;
