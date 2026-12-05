import { useCallback, useEffect, useRef, useState } from "react";
import {
  adConfig,
  hasLiveAdSlot,
  loadAdsenseScript,
  pushAdsenseSlot,
  showsMockAdUi,
  type AdConfig,
  type AdMode,
} from "../lib/adManager";

/**
 * 광고 UI.
 *
 * - `AdOverlay`: 전환형(interstitial) / 리워드(rewarded) 광고 모달.
 *   리워드 보상은 `onComplete`(끝까지 시청)에서만 지급됩니다.
 * - `AdBanner`: 결과 화면 하단의 비침습 배너.
 * - `RewardedAdButton`: 실패 시 "다시 시도 / 광고 없이 계속" 폴백을 제공합니다.
 *
 * 광고 스크립트가 없거나 차단(AdBlock)돼도 화면이 멈추지 않습니다.
 */

type AdStatus = "loading" | "playing" | "done" | "failed";

interface AdOverlayProps {
  kind: "interstitial" | "rewarded";
  config?: AdConfig;
  /** 끝까지 시청 완료 */
  onComplete: () => void;
  /** 사용자가 닫음/건너뜀 (보상 없음) */
  onCancel: () => void;
  /** 광고 로드 실패 (AdBlock, 네트워크 오류) */
  onFailed: () => void;
  /** 목업/AdSense 재생 시간 (초) */
  durationSec?: number;
}

function MockCreative({ kind }: { kind: "interstitial" | "rewarded" }) {
  return (
    <div className="ad-creative" aria-hidden="true">
      <span className="ad-creative-tag">SPONSORED</span>
      <p className="ad-creative-title">
        {kind === "rewarded" ? "성향 리포트를 더 깊게" : "잠깐, 다음 라운드 준비 중"}
      </p>
      <p className="ad-creative-sub">이 영역은 실제 광고가 들어갈 자리입니다 · 목업 모드</p>
      <div className="ad-creative-bars">
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}

export function AdOverlay({
  kind,
  config,
  onComplete,
  onCancel,
  onFailed,
  durationSec = 5,
}: AdOverlayProps) {
  const resolved = config ?? adConfig();
  const [status, setStatus] = useState<AdStatus>(resolved.mode === "adsense" ? "loading" : "playing");
  const [remaining, setRemaining] = useState(durationSec);
  const failedRef = useRef(false);
  const pushedRef = useRef(false);

  // AdSense: 스크립트 로드 성공/실패 판정
  useEffect(() => {
    if (resolved.mode !== "adsense") return;
    let cancelled = false;
    loadAdsenseScript(resolved.clientId).then((ok) => {
      if (cancelled) return;
      if (!ok) {
        setStatus("failed");
        return;
      }
      if (!pushedRef.current) {
        pushedRef.current = true;
        pushAdsenseSlot();
      }
      setStatus("playing");
    });
    return () => {
      cancelled = true;
    };
  }, [resolved.mode, resolved.clientId]);

  // 카운트다운
  useEffect(() => {
    if (status !== "playing") return;
    const timer = window.setInterval(() => {
      setRemaining((value) => Math.max(0, value - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status]);

  useEffect(() => {
    if (status === "playing" && remaining <= 0) setStatus("done");
  }, [remaining, status]);

  // 리워드: 끝까지 본 뒤 보상 버튼을 눌러야 완료 처리
  useEffect(() => {
    if (kind !== "interstitial" || status !== "done") return;
    const timer = window.setTimeout(() => onComplete(), 800);
    return () => window.clearTimeout(timer);
  }, [kind, onComplete, status]);

  useEffect(() => {
    if (status !== "failed" || failedRef.current) return;
    failedRef.current = true;
    onFailed();
  }, [onFailed, status]);

  // 모달이 열린 동안 배경 스크롤 잠금
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const progress = Math.min(100, Math.max(0, ((durationSec - remaining) / durationSec) * 100));

  return (
    <div className="ad-overlay" role="dialog" aria-modal="true" aria-label="광고">
      <div className="ad-modal">
        <header className="ad-modal-head">
          <span className="ad-pill">AD</span>
          <span className="ad-modal-title">
            {kind === "rewarded" ? "리워드 광고" : "잠깐 광고"}
          </span>
          <span className="ad-modal-mode">{resolved.mode}</span>
        </header>

        <div className="ad-frame">
          {resolved.mode === "adsense" && status !== "failed" ? (
            <ins
              className="adsbygoogle ad-frame-ins"
              style={{ display: "block" }}
              data-ad-client={resolved.clientId ?? undefined}
              data-ad-slot={resolved.slotId ?? undefined}
              data-ad-format="auto"
              data-full-width-responsive="true"
            />
          ) : (
            <MockCreative kind={kind} />
          )}
        </div>

        {status === "loading" ? (
          <p className="ad-status" role="status">
            광고를 불러오는 중…
          </p>
        ) : null}

        {status === "playing" ? (
          <>
            <div className="ad-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
              <span className="ad-progress-fill" style={{ width: `${progress}%` }} />
            </div>
            <p className="ad-status" role="status">
              {kind === "rewarded" ? "끝까지 보면 보상이 지급됩니다" : "곧 결과 화면으로 이동합니다"} ·{" "}
              <strong>{remaining}초</strong>
            </p>
          </>
        ) : null}

        {status === "done" && kind === "rewarded" ? (
          <button className="btn btn--primary btn--full" type="button" onClick={onComplete}>
            보상 받기
            <span className="btn-sub">광고 시청 완료</span>
          </button>
        ) : null}

        {status === "done" && kind === "interstitial" ? (
          <p className="ad-status">광고가 끝났습니다. 결과로 이동합니다.</p>
        ) : null}

        <div className="ad-modal-actions">
          {status === "done" && kind === "interstitial" ? null : (
            <button className="btn btn--ghost" type="button" onClick={onCancel}>
              {kind === "rewarded" ? "보상 없이 닫기" : "광고 건너뛰기"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface AdBannerProps {
  config?: AdConfig;
  mode?: AdMode;
}

/**
 * 결과 화면 하단의 비침습 배너.
 *
 * - AdSense 클라이언트/슬롯이 모두 설정된 경우에만 슬롯을 그립니다.
 * - 목업 모드이거나 스크립트/광고가 채워지지 않으면 아무것도 그리지 않습니다.
 *   (승인 전 빈 광고 박스·깨진 레이아웃 방지)
 */
export function AdBanner({ config }: AdBannerProps) {
  const resolved = config ?? adConfig();
  const [failed, setFailed] = useState(false);
  const insRef = useRef<HTMLDivElement | null>(null);
  const pushedRef = useRef(false);
  const live = hasLiveAdSlot(resolved);

  useEffect(() => {
    if (!live || !insRef.current) return;
    let cancelled = false;
    loadAdsenseScript(resolved.clientId).then((ok) => {
      if (cancelled) return;
      if (!ok) {
        setFailed(true);
        return;
      }
      if (!pushedRef.current) {
        pushedRef.current = true;
        pushAdsenseSlot();
      }
      // 광고가 실제로 채워지지 않으면(빈 ins) 자리를 남기지 않고 숨깁니다.
      window.setTimeout(() => {
        if (cancelled) return;
        const ins = insRef.current?.querySelector<HTMLElement>("ins.adsbygoogle");
        if (!ins || ins.getBoundingClientRect().height < 20) setFailed(true);
      }, 2_000);
    });
    return () => {
      cancelled = true;
    };
  }, [live, resolved.clientId]);

  if (!live || failed) return null;

  return (
    <section className="ad-slot ad-slot--live" aria-label="광고">
      <div ref={insRef}>
        <ins
          className="adsbygoogle"
          style={{ display: "block" }}
          data-ad-client={resolved.clientId ?? undefined}
          data-ad-slot={resolved.slotId ?? undefined}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      </div>
      <span className="ad-slot-label">AD</span>
    </section>
  );
}

interface RewardedAdButtonProps {
  label: string;
  hint?: string;
  className?: string;
  config?: AdConfig;
  disabled?: boolean;
  onReward: () => void;
}

/**
 * 리워드 광고 버튼.
 * - 완료 콜백에서만 onReward 호출
 * - 로드 실패 시: 다시 시도 / 광고 없이 계속(폴백) → 사용자를 가두지 않음
 */
export function RewardedAdButton({
  label,
  hint,
  className,
  config,
  disabled,
  onReward,
}: RewardedAdButtonProps) {
  const resolved = config ?? adConfig();
  const mockUi = showsMockAdUi();
  const adFreeFallback = resolved.mode === "mock" && !mockUi;
  const displayLabel = adFreeFallback ? label.replace(/^광고 보고 /, "") : label;
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const grantedRef = useRef(false);

  const grant = useCallback(() => {
    if (grantedRef.current) return;
    grantedRef.current = true;
    onReward();
  }, [onReward]);

  const handleComplete = useCallback(() => {
    setOpen(false);
    grant();
  }, [grant]);

  const handleOpen = useCallback(() => {
    // 실제 배포 빌드에서 광고가 설정되지 않았으면(승인 전) 목업 광고를 띄우지 않고 바로 지급합니다.
    if (resolved.mode === "mock" && !mockUi) {
      grant();
      return;
    }
    setFailed(false);
    setOpen(true);
  }, [grant, mockUi, resolved.mode]);

  return (
    <div className="rewarded">
      <button className={`btn ${className ?? "btn--primary"}`} type="button" disabled={disabled} onClick={handleOpen}>
        {displayLabel}
      </button>
      {hint ? (
        <p className="rewarded-hint">
          {adFreeFallback ? "지금은 광고 없이 바로 적용됩니다" : hint}
        </p>
      ) : null}

      {failed ? (
        <div className="ad-fallback" role="status">
          <p>광고를 불러오지 못했어요. 차단 프로그램이 켜져 있다면 잠시 꺼 보세요.</p>
          <div className="ad-fallback-actions">
            <button className="btn btn--sm" type="button" onClick={handleOpen}>
              다시 시도
            </button>
            <button className="btn btn--sm btn--ghost" type="button" onClick={grant}>
              광고 없이 계속
            </button>
          </div>
        </div>
      ) : null}

      {open ? (
        <AdOverlay
          kind="rewarded"
          config={resolved}
          onComplete={handleComplete}
          onCancel={() => setOpen(false)}
          onFailed={() => {
            setOpen(false);
            setFailed(true);
          }}
        />
      ) : null}
    </div>
  );
}
