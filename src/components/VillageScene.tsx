/**
 * 🏘️ 태린이 마을 — 3D 마을과 기존 2D 화면을 오가는 껍데기.
 *
 * - 첫 화면(`#/`)과 지도(`#/taerin`) 모두 3D 마을로 열립니다.
 * - 위쪽 '2D 보기'를 누르면 첫 화면은 클래식 카드 목록, 지도는 기존 2D 지도로 바뀝니다.
 * - WebGL 을 쓸 수 없거나 3D 청크를 못 받으면 조용히 2D 화면으로 내려갑니다(저사양 기기·테스트).
 */

import { Component, lazy, Suspense, useMemo, useState, type ReactNode } from "react";
import { TaerinMap } from "./TaerinMap";

const TaerinWorld3D = lazy(() =>
  import("./TaerinWorld3D").then((module) => ({ default: module.TaerinWorld3D })),
);

function supportsWebGL(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  if (typeof WebGLRenderingContext === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

interface BoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

class WorldBoundary extends Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function WorldLoading() {
  return (
    <div className="taerin-world-loading is-page" aria-hidden="true">
      <span>🌳</span>
      <p>마을을 그리는 중…</p>
    </div>
  );
}

export interface VillageSceneProps {
  /** 첫 화면(#/)인지 — 2D 로 볼 때 무엇을 보여 줄지 정합니다 */
  home: boolean;
  /** 첫 화면의 2D 화면(클래식 카드 목록) — App 이 만들어 넘깁니다 */
  classicList?: ReactNode;
  onStart: (mode: "lite" | "deep") => void;
  onStartMode: (mode: "kids" | "mz") => void;
  onStartSurvival: () => void;
}

export function VillageScene({
  home,
  classicList,
  onStart,
  onStartMode,
  onStartSurvival,
}: VillageSceneProps) {
  const supported = useMemo(() => supportsWebGL(), []);
  const [flat, setFlat] = useState(!supported);

  const flatView = home ? classicList : <TaerinMap onStartSurvival={onStartSurvival} />;

  if (!supported || flat) {
    return (
      <div className="village-flat">
        {flatView}
        {supported ? (
          <button type="button" className="village-back3d" onClick={() => setFlat(false)}>
            🧊 3D 마을로
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <Suspense fallback={<WorldLoading />}>
      <WorldBoundary fallback={flatView}>
        <TaerinWorld3D
          home={home}
          onShowFlat={() => setFlat(true)}
          onStart={onStart}
          onStartMode={onStartMode}
          onStartSurvival={onStartSurvival}
          onFail={() => setFlat(true)}
        />
      </WorldBoundary>
    </Suspense>
  );
}
