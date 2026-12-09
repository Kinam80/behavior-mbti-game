import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/**
 * 🗺️ 태린이 지도 — 태린 양이 그린 도안대로, 화면 가운데를 세로로 지나는 길 하나에
 * 마을 카드가 좌우로 붙는 지도.
 *
 * - 왼쪽 = 1인용(혼자 놀기): 🏔️ 서술형 언덕, 🎨 색깔 마을, 1인용 놀이 자리
 * - 오른쪽 = 같이 놀기(멀티): 🛋️ 휴게실(준비 중), ☁️ 예정 구름
 * - 맨 위 = 나라 · 세계 · 지구 · 우주로 열린 하늘 (길이 위로 자랄 방향)
 *
 * 아래에서 위로 갈수록 새로 만든 놀이입니다. 휴게실의 인원 선택 · 직접 입력은
 * 자리만 그려 두고, 실제 멀티 기능(방 코드·실시간 동기화)은 다음 단계에서 붙입니다.
 */

interface TaerinMapProps {
  /** 서술형 언덕 — 기존 서바이벌 흐름 열기 */
  onStartSurvival: () => void;
}

interface RoadRowProps {
  side: "left" | "right";
  children: ReactNode;
}

/** 길 한 줄 — 가운데 길(lane)을 두고 카드가 좌우로 붙습니다. */
function RoadRow({ side, children }: RoadRowProps) {
  return (
    <li className={`taerin-row taerin-row--${side}`}>
      <span className="taerin-lane" aria-hidden="true" />
      {children}
    </li>
  );
}

interface CloudCardProps {
  label: string;
  note: string;
  onPress: () => void;
}

/** 아직 길이 나지 않은 자리 — 빈 점선 카드 */
function CloudCard({ label, note, onPress }: CloudCardProps) {
  return (
    <button
      className="taerin-card taerin-card--cloud"
      type="button"
      onClick={onPress}
      aria-label={`${label} · 아직 비어 있어요`}
    >
      <span className="taerin-card-emoji" aria-hidden="true">
        ☁️
      </span>
      <span className="taerin-card-name">{label}</span>
      <span className="taerin-card-desc">{note}</span>
    </button>
  );
}

export function TaerinMap({ onStartSurvival }: TaerinMapProps) {
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  const soon = useCallback(() => showToast("아직 길이 나고 있어요 ☁️"), [showToast]);
  const soonLounge = useCallback(() => showToast("곧 친구랑 놀 수 있어요 🛋️"), [showToast]);
  const soonSchool = useCallback(() => showToast("학교는 곧 문을 열어요 🏫"), [showToast]);
  const soonStudy = useCallback(() => showToast("독서실은 곧 불이 켜져요 📚"), [showToast]);

  return (
    <div className="app-shell taerin-shell">
      <div className="taerin-inner">
        <header className="taerin-head">
          <a className="taerin-home" href="#/">
            <span aria-hidden="true">←</span> 홈으로
          </a>
          <p className="eyebrow">태린이의 아이디어 놀이터</p>
          <h1 className="taerin-title">태린이 지도</h1>
          <p className="taerin-lede">
            가운데 길을 따라 걸어 봐.
            <br />
            놀이가 늘어날 때마다 길도 위로 자라.
          </p>
        </header>

        <div className="taerin-board">
          {/* 맨 위 — 앞으로 자랄 방향(나라 → 세계 → 지구 → 우주) */}
          <div className="taerin-sky">
            <span className="taerin-star taerin-star--1" aria-hidden="true" />
            <span className="taerin-star taerin-star--2" aria-hidden="true" />
            <span className="taerin-star taerin-star--3" aria-hidden="true" />
            <span className="taerin-star taerin-star--4" aria-hidden="true" />
            <span className="taerin-moon" aria-hidden="true" />
            <span className="taerin-sky-cloud taerin-sky-cloud--one" aria-hidden="true" />
            <span className="taerin-sky-cloud taerin-sky-cloud--two" aria-hidden="true" />

            <span className="taerin-lane taerin-lane--sky" aria-hidden="true" />

            <ol className="taerin-zones" aria-label="앞으로 길이 자랄 곳">
              <li className="taerin-zone taerin-zone--space">🌌 우주</li>
              <li className="taerin-zone taerin-zone--earth">🌍 지구</li>
              <li className="taerin-zone taerin-zone--world">🗺️ 세계</li>
              <li className="taerin-zone taerin-zone--land">🏡 나라</li>
            </ol>

            <p className="taerin-sky-note">길은 위로 계속 자라요</p>
          </div>

          {/* 왼쪽은 혼자, 오른쪽은 같이 */}
          <div className="taerin-sides">
            <span className="taerin-side taerin-side--solo">🙂 1인용</span>
            <span className="taerin-side taerin-side--multi">👫 같이 놀기</span>
          </div>

          <ol className="taerin-road">
            <RoadRow side="right">
              <CloudCard label="예정 구름" note="아직 길이 나지 않았어요" onPress={soon} />
            </RoadRow>

            <RoadRow side="right">
              <CloudCard label="예정 구름" note="새 아이디어를 기다려요" onPress={soon} />
            </RoadRow>

            <RoadRow side="right">
              <CloudCard label="예정 구름" note="친구랑 놀 자리를 준비 중" onPress={soon} />
            </RoadRow>

            <RoadRow side="left">
              <CloudCard label="1인용 놀이 자리" note="혼자 놀 새 놀이가 들어와요" onPress={soon} />
            </RoadRow>

            <RoadRow side="right">
              <div className="taerin-card taerin-card--lounge" onClick={soonLounge}>
                <span className="taerin-card-tag">같이 놀기 · 공사 중 🔒</span>
                <span className="taerin-card-emoji" aria-hidden="true">
                  🛋️
                </span>
                <span className="taerin-card-name">휴게실</span>
                <span className="taerin-card-desc">친구랑 모여 노는 자리</span>

                {/* 인원 고르기 — 다음 단계에서 실제 기능이 붙습니다 */}
                <span className="taerin-lounge-preview" aria-hidden="true">
                  <span className="taerin-lounge-label">몇 명이서?</span>
                  <span className="taerin-lounge-chips">
                    {["2", "3", "4", "5"].map((count) => (
                      <span key={count} className="taerin-lounge-chip">
                        {count}
                      </span>
                    ))}
                  </span>
                  <span className="taerin-lounge-more">5명 넘으면 직접 입력</span>
                </span>

                <button
                  className="taerin-lounge-btn"
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    soonLounge();
                  }}
                >
                  곧 열려요
                </button>
              </div>
            </RoadRow>

            <RoadRow side="right">
              <div className="taerin-card taerin-card--school" onClick={soonSchool}>
                <span className="taerin-card-tag">같이 놀기 · 공사 중 🔒</span>
                <span className="taerin-card-emoji" aria-hidden="true">
                  🏫
                </span>
                <span className="taerin-card-name">학교</span>
                <span className="taerin-card-desc">12문항 시험으로 겨루는 교실</span>

                {/* 간판에 1·2·3등 명찰이 붙을 자리 — 다음 단계에서 채워집니다 */}
                <span className="taerin-school-board" aria-hidden="true">
                  <span className="taerin-school-board-title">🏫 오늘의 명찰</span>
                  <span className="taerin-school-plates">
                    {["1등", "2등", "3등"].map((rank) => (
                      <span key={rank} className="taerin-school-plate">
                        {rank}
                      </span>
                    ))}
                  </span>
                </span>

                <button
                  className="taerin-school-btn"
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    soonSchool();
                  }}
                >
                  곧 열려요
                </button>
              </div>
            </RoadRow>

            <RoadRow side="left">
              <div className="taerin-card taerin-card--study" onClick={soonStudy}>
                <span className="taerin-card-tag">혼자 놀기 · 공사 중 🔒</span>
                <span className="taerin-card-emoji" aria-hidden="true">
                  📚
                </span>
                <span className="taerin-card-name">독서실</span>
                <span className="taerin-card-desc">혼자 문제를 풀어 기록을 세워요</span>

                {/* 입구에 걸릴 칭호 명판 자리 — 다음 단계에서 채워집니다 */}
                <span className="taerin-study-board" aria-hidden="true">
                  <span className="taerin-study-board-title">🏅 명예의 명판</span>
                  <span className="taerin-study-plates">
                    <span className="taerin-study-plate">독서실의 1인자</span>
                    <span className="taerin-study-plate">독서실의 우주 대스타</span>
                  </span>
                </span>

                <button
                  className="taerin-study-btn"
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    soonStudy();
                  }}
                >
                  곧 열려요
                </button>
              </div>
            </RoadRow>

            <RoadRow side="left">
              <a className="taerin-card taerin-card--color is-now" href="#/taerin-color">
                <span className="taerin-card-tag">이번에 만든 놀이</span>
                <span className="taerin-card-emoji" aria-hidden="true">
                  🎨
                </span>
                <span className="taerin-card-name">색깔 마을</span>
                <span className="taerin-card-desc">좋아하는 색으로 내 네 글자를 찾아요</span>
                <span className="taerin-card-cta">들어가기 →</span>
              </a>
            </RoadRow>

            <RoadRow side="left">
              <button className="taerin-card taerin-card--hill" type="button" onClick={onStartSurvival}>
                <span className="taerin-card-tag">처음 만든 놀이</span>
                <span className="taerin-card-emoji" aria-hidden="true">
                  🏔️
                </span>
                <span className="taerin-card-name">서술형 언덕</span>
                <span className="taerin-card-desc">물건 3개로 위기를 넘어가요</span>
                <span className="taerin-card-cta">올라가기 →</span>
              </button>
            </RoadRow>
          </ol>

          <div className="taerin-ground" aria-hidden="true">
            <span className="taerin-ground-bush" />
            <span className="taerin-ground-bush taerin-ground-bush--two" />
          </div>
        </div>

        <p className="taerin-foot">태린이 만들고, 아빠가 같이 다듬었어요 🌷</p>
      </div>

      {toast ? (
        <div className="taerin-toast" role="status">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
