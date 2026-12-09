/**
 * 지도 한가운데를 가로지르는 동네 길 — 횡단보도 · 신호등 · 지나가는 차.
 *
 * 모두 장식입니다(aria-hidden, pointer-events:none). 움직임은 `transform` 만 쓰고,
 * `prefers-reduced-motion` 이면 CSS 쪽에서 애니메이션을 멈춥니다.
 */

/** 🚗 승용차 — 낮고 둥근 지붕 */
function Sedan() {
  return (
    <svg viewBox="0 0 64 28" role="presentation" focusable="false">
      <path
        d="M5 20.5c0-2.2 1.2-3.3 3.4-3.3h3.1l6.2-8.1c1-1.3 2.1-1.7 3.7-1.7h16.9c1.6 0 2.6.5 3.5 1.6l6.4 8.2h8.3c2 0 3.3 1.1 3.3 3.3v3.2H5v-3.2Z"
        fill="#f7a0b8"
      />
      <path d="M19.4 10.6h8.1v6.6H15.6l3.8-6.6Z" fill="#eaf5ff" />
      <path d="M30.2 10.6h7.4l5.1 6.6h-12.5v-6.6Z" fill="#eaf5ff" />
      <path d="M5 20.5h58" stroke="#e0768f" strokeWidth="1.2" />
      <circle cx="18" cy="23.6" r="3.9" fill="#5b5670" />
      <circle cx="18" cy="23.6" r="1.6" fill="#d9d6e6" />
      <circle cx="48" cy="23.6" r="3.9" fill="#5b5670" />
      <circle cx="48" cy="23.6" r="1.6" fill="#d9d6e6" />
      <circle cx="61" cy="17.4" r="1.7" fill="#ffe9a8" />
    </svg>
  );
}

/** 🚌 버스 — 길고 네모난 차체에 창문 줄 */
function Bus() {
  return (
    <svg viewBox="0 0 64 30" role="presentation" focusable="false">
      <rect x="3" y="5" width="58" height="19" rx="4" fill="#ffd166" />
      <rect x="3" y="5" width="58" height="5" rx="2.5" fill="#ffe3a1" />
      <rect x="7" y="11" width="9" height="6.2" rx="1.4" fill="#eaf5ff" />
      <rect x="18" y="11" width="9" height="6.2" rx="1.4" fill="#eaf5ff" />
      <rect x="29" y="11" width="9" height="6.2" rx="1.4" fill="#eaf5ff" />
      <rect x="40" y="11" width="7" height="6.2" rx="1.4" fill="#eaf5ff" />
      <rect x="52" y="10" width="6" height="10" rx="1.6" fill="#f3c14f" />
      <rect x="3" y="19.4" width="58" height="1.6" fill="#e8b64a" />
      <circle cx="15" cy="25.6" r="3.6" fill="#5b5670" />
      <circle cx="15" cy="25.6" r="1.4" fill="#d9d6e6" />
      <circle cx="49" cy="25.6" r="3.6" fill="#5b5670" />
      <circle cx="49" cy="25.6" r="1.4" fill="#d9d6e6" />
      <circle cx="62" cy="14.5" r="1.7" fill="#ffe9a8" />
    </svg>
  );
}

/** 🚚 트럭 — 앞은 낮은 운전석, 뒤는 높은 짐칸 */
function Truck() {
  return (
    <svg viewBox="0 0 66 30" role="presentation" focusable="false">
      <rect x="2" y="9" width="33" height="17" rx="2.4" fill="#8ed8bd" />
      <rect x="5" y="12" width="27" height="9" rx="1.4" fill="#a9e5cf" />
      <path d="M35 13h11l8 7.4V26H35V13Z" fill="#78c9ac" />
      <path d="M38.5 15.4h7.6v5H38.5v-5Z" fill="#eaf5ff" />
      <rect x="2" y="24" width="52" height="2.4" rx="1.2" fill="#66b89c" />
      <circle cx="12" cy="26.4" r="3.4" fill="#5b5670" />
      <circle cx="12" cy="26.4" r="1.3" fill="#d9d6e6" />
      <circle cx="24" cy="26.4" r="3.4" fill="#5b5670" />
      <circle cx="24" cy="26.4" r="1.3" fill="#d9d6e6" />
      <circle cx="47" cy="26.4" r="3.4" fill="#5b5670" />
      <circle cx="47" cy="26.4" r="1.3" fill="#d9d6e6" />
      <circle cx="57.5" cy="20.6" r="1.7" fill="#ffe9a8" />
    </svg>
  );
}

function Vehicle({ kind }: { kind: "sedan" | "bus" | "truck" }) {
  return (
    <span className={`taerin-vehicle taerin-vehicle--${kind}`} aria-hidden="true">
      {kind === "sedan" ? <Sedan /> : kind === "bus" ? <Bus /> : <Truck />}
    </span>
  );
}

/**
 * 한 층을 가로지르는 길 — 세로 길과 만나는 곳에 횡단보도와 신호등.
 * 차는 세 차선을 하나씩 달립니다.
 */
export function TaerinCrossing() {
  return (
    <li className="taerin-crossing" aria-hidden="true">
      <span className="taerin-crossing-line" />
      <span className="taerin-crosswalk" />
      <span className="taerin-signal">
        <span className="taerin-signal-box">
          <span className="taerin-signal-lamp taerin-signal-lamp--red" />
          <span className="taerin-signal-lamp taerin-signal-lamp--green" />
        </span>
        <span className="taerin-signal-pole" />
      </span>

      <span className="taerin-car-lane taerin-car-lane--one">
        <span className="taerin-car">
          <Vehicle kind="bus" />
        </span>
      </span>

      <span className="taerin-car-lane taerin-car-lane--two">
        <span className="taerin-car">
          <Vehicle kind="sedan" />
        </span>
      </span>

      <span className="taerin-car-lane taerin-car-lane--three">
        <span className="taerin-car">
          <Vehicle kind="truck" />
        </span>
      </span>
    </li>
  );
}
