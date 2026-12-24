import { useEffect, useRef } from 'react';

interface Props {
  onStartTour: () => void;
  onDismiss: () => void;
}

const FOCUSABLE_SELECTOR = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * 첫 방문 시작 안내 모달 (v0.17).
 * 첫 화면 중앙에 큰 질문 카드를 띄워 무엇을 볼 수 있는지 먼저 알려 주고,
 * 버튼 한 번으로 4단계 투어를 시작하거나 같은 지도에서 자유 탐색을 시작하게 한다.
 * 기본 시나리오 수치는 넣지 않는다.
 * 키보드 접근성: 열릴 때 기본 버튼에 포커스를 두고, Tab/Shift+Tab 을 카드 안에서 순환시키며,
 * Escape 로 닫고, 닫힐 때 이전에 포커스가 있던 요소로 되돌린다.
 */
export function WelcomeCard({ onStartTour, onDismiss }: Props) {
  const dialogRef = useRef<HTMLElement | null>(null);
  const primaryRef = useRef<HTMLButtonElement | null>(null);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;
  // autoFocus 가 커밋 단계에서 기본 버튼으로 포커스를 옮기기 전에, 모달을 열기 직전의 포커스를 기억해 둔다.
  const previouslyFocusedRef = useRef<HTMLElement | null>(
    typeof document !== 'undefined' && document.activeElement instanceof HTMLElement ? document.activeElement : null,
  );

  useEffect(() => {
    const previouslyFocused = previouslyFocusedRef.current;
    const dialog = dialogRef.current;

    const getFocusable = (): HTMLElement[] => {
      if (!dialog) return [];
      return Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
        if (el.hasAttribute('disabled') || el.getAttribute('aria-hidden') === 'true') return false;
        return el.getClientRects().length > 0;
      });
    };

    primaryRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onDismissRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = getFocusable();
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const inside = !!dialog && !!active && dialog.contains(active);
      if (e.shiftKey) {
        if (!inside || active === first) {
          e.preventDefault();
          last.focus();
        }
      } else if (!inside || active === last) {
        e.preventDefault();
        first.focus();
      }
    };

    // 포커스가 다른 요소로 빠져나가면(예: 보조기술·프로그램적 포커스 이동) 모달 안으로 되돌린다.
    const onFocusIn = (e: FocusEvent) => {
      if (!dialog) return;
      const target = e.target;
      if (target instanceof Node && dialog.contains(target)) return;
      (getFocusable()[0] ?? primaryRef.current)?.focus();
    };

    document.addEventListener('keydown', onKey, true);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('focusin', onFocusIn);
      if (previouslyFocused && previouslyFocused !== document.body && previouslyFocused.isConnected) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, []);

  return (
    <>
      <div className="welcome-scrim" aria-hidden />
      <section ref={dialogRef} className="welcome-card" role="dialog" aria-modal="true" aria-label="시작 안내">
        <div className="welcome-card-body">
          <span className="welcome-kicker">제주 제2공항 시뮬레이션</span>
          <h2 className="welcome-title">제2공항이 들어서면 제주는 어떻게 바뀔까요?</h2>
          <p className="welcome-desc">조류 충돌, 오름 절취, 숨골과 침수 등 세 가지 문제를 중심으로 제2공항 문제를 살펴봅시다</p>
        </div>
        <div className="welcome-actions">
          <button ref={primaryRef} type="button" className="welcome-btn welcome-primary" onClick={onStartTour} autoFocus>
            지도에서 둘러보기
          </button>
          <button type="button" className="welcome-btn welcome-secondary" onClick={onDismiss}>
            바로 지도 보기
          </button>
        </div>
      </section>
    </>
  );
}
