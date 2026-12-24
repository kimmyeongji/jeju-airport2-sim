/**
 * 지도 조작 안내(첫 조작 안내 · 단축키 도움말)에서 함께 쓰는 작은 아이콘들.
 * 모두 currentColor를 쓰므로 주변 글자색에 맞춰 색이 바뀐다.
 */
interface IconProps {
  className?: string;
}

/** 마우스 — 왼쪽 버튼을 누른 채 끌기 */
export function MouseDragIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 18 24" width="16" height="21" aria-hidden fill="none">
      <rect x="1.5" y="1.5" width="15" height="21" rx="7.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M9 2v7" stroke="currentColor" strokeWidth="1.6" />
      <path d="M9 5.2h7.2" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" />
    </svg>
  );
}

/** 마우스 — 가운데 휠로 확대·축소 */
export function MouseWheelIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 18 24" width="16" height="21" aria-hidden fill="none">
      <rect x="1.5" y="1.5" width="15" height="21" rx="7.5" stroke="currentColor" strokeWidth="1.6" />
      <rect x="7" y="4.2" width="4" height="6.6" rx="2" fill="currentColor" />
    </svg>
  );
}

/** 손가락 하나로 끌기 */
export function FingerDragIcon({ className }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      width="19"
      height="19"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M9.2 12.2V5.4a1.7 1.7 0 0 1 3.4 0v5.2" />
      <path d="M12.6 10.6a1.5 1.5 0 0 1 3 0v1.2" />
      <path d="M15.6 11.8a1.5 1.5 0 0 1 3 0v3.6c0 3.4-2.1 5.8-5.4 5.8-2.3 0-3.9-1-5-2.9l-2-3.4a1.55 1.55 0 0 1 2.6-1.6l1.4 1.6" />
    </svg>
  );
}

/** 두 손가락을 벌려 확대·축소(핀치) */
export function PinchIcon({ className }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      width="19"
      height="19"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M9.5 9.5 3.5 3.5M3.5 8.5v-5h5" />
      <path d="M14.5 14.5l6 6M20.5 15.5v5h-5" />
      <circle cx="9.8" cy="14.2" r="2.2" />
      <circle cx="14.2" cy="9.8" r="2.2" />
    </svg>
  );
}

/** + / − 확대·축소 버튼 */
export function ZoomPmIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 22 24" width="19" height="21" aria-hidden fill="none">
      <circle cx="11" cy="6.2" r="4.6" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8.6 6.2h4.8M11 3.8v4.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="11" cy="17.8" r="4.6" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8.6 17.8h4.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/** 처음 시점으로 되돌리기(↺) */
export function ResetViewIcon({ className }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      width="19"
      height="19"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5" />
      <path d="M4.2 4.2v4.2H8.4" />
    </svg>
  );
}
