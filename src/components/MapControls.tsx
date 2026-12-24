interface Props {
  onZoomIn: () => void;
  onZoomOut: () => void;
  /** 처음 시점으로 되돌리기 — 상세: 현재 주제의 기본 시점 / 전도: 전체 시점 */
  onReset: () => void;
  /** 현재 화면에 맞는 버튼 설명(쉬운 말) */
  resetLabel: string;
  resetTitle: string;
}

/**
 * 지도 위에 항상 떠 있는 조작 버튼 그룹: 확대(+), 축소(−), 처음 시점으로(↺).
 * - 마우스가 없어도(터치·키보드) 지도를 확대·축소하고 처음 시점으로 되돌릴 수 있다.
 * - 버튼은 44px 정사각형으로 손가락으로 누르기 넉넉한 크기를 유지한다.
 * - 위치·겹침 방지는 styles-controls.css의 .map-controls 규칙에서 처리한다.
 */
export function MapControls({ onZoomIn, onZoomOut, onReset, resetLabel, resetTitle }: Props) {
  return (
    <div className="map-controls" role="group" aria-label="지도 조작 버튼">
      <button type="button" className="mc-btn" onClick={onZoomIn} aria-label="지도 확대" title="지도를 더 가까이 보기">
        <span aria-hidden>+</span>
      </button>
      <button type="button" className="mc-btn" onClick={onZoomOut} aria-label="지도 축소" title="지도를 더 멀리 보기">
        <span aria-hidden>−</span>
      </button>
      <button type="button" className="mc-btn mc-reset" onClick={onReset} aria-label={resetLabel} title={resetTitle}>
        <span aria-hidden>↺</span>
      </button>
    </div>
  );
}
