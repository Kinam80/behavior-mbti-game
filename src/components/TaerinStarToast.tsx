/**
 * ⭐ 축하 팝업 — 별·선물을 얻었을 때 화면 어디서든 같은 모양으로 뜹니다.
 *
 * `announceReward()` 가 보내는 이벤트만 듣고 그리므로, 어느 화면(마을·학교·독서실·
 * 마이홈·우체통)에서 보상이 생겨도 이 컴포넌트 하나로 보여 줄 수 있습니다.
 * 소리는 지도와 같은 `playTownSound("sparkle")`(CC0 짤랑)를 씁니다.
 */

import { useEffect, useRef, useState } from "react";
import { REWARD_EVENT, type RewardDetail } from "../lib/taerinEconomy";
import { playTownSound } from "../lib/taerinTownAudio";

interface ShownReward extends RewardDetail {
  id: number;
}

const SHOW_MS = 2600;

export function TaerinStarToast() {
  const [reward, setReward] = useState<ShownReward | null>(null);
  const timer = useRef<number | null>(null);
  const counter = useRef(0);

  useEffect(() => {
    const onReward = (event: Event) => {
      const detail = (event as CustomEvent<RewardDetail>).detail;
      if (!detail || !detail.title) return;
      counter.current += 1;
      setReward({ ...detail, id: counter.current });
      playTownSound("sparkle");
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setReward(null), SHOW_MS);
    };
    window.addEventListener(REWARD_EVENT, onReward);
    return () => {
      window.removeEventListener(REWARD_EVENT, onReward);
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  if (!reward) return null;

  return (
    <div className="taerin-star-toast" role="status" aria-live="polite" key={reward.id}>
      <span className="taerin-star-toast-emoji" aria-hidden="true">
        {reward.emoji || "⭐"}
      </span>
      <span className="taerin-star-toast-text">
        <b>{reward.title}</b>
        {reward.label ? <em>{reward.label}</em> : null}
      </span>
    </div>
  );
}
