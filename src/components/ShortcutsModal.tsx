import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { FingerDragIcon, MouseDragIcon, MouseWheelIcon, PinchIcon, ResetViewIcon, ZoomPmIcon } from './ControlIcons';

interface Props {
  onClose: () => void;
}

interface ShortcutRow {
  keys: string[];
  label: string;
}

interface PointerRow {
  icon: ReactNode;
  label: string;
}

/** 키보드 단축키 목록 — App.tsx의 keydown 처리와 같은 내용으로 유지한다 */
const SHORTCUTS: ShortcutRow[] = [
  { keys: ['1'], label: '제주 전도(제주 섬 전체) 보기' },
  { keys: ['2'], label: '제2공항 상세 화면 보기' },
  { keys: ['O'], label: '오름 절취 주제 켜기 / 끄기' },
  { keys: ['B'], label: '버드스트라이크 주제 켜기 / 끄기' },
  { keys: ['F'], label: '숨골·침수 주제 켜기 / 끄기' },
  { keys: ['R'], label: '지금 보는 방향을 이 주제의 처음 시점으로 되돌리기' },
  { keys: ['?'], label: '이 단축키 안내 열기' },
  { keys: ['Esc'], label: '열린 창이나 안내 닫기' },
];

/** 마우스·손가락으로 지도를 움직이는 방법 — 어려운 말 없이 짧게 */
const POINTER_HELP: PointerRow[] = [
  { icon: <MouseDragIcon className="shortcuts-ico" />, label: '마우스 왼쪽 버튼으로 끌어서 돌리기' },
  { icon: <MouseWheelIcon className="shortcuts-ico" />, label: '마우스 휠을 굴려 확대 · 축소하기' },
  { icon: <FingerDragIcon className="shortcuts-ico" />, label: '한 손가락으로 끌어서 돌리기' },
  { icon: <PinchIcon className="shortcuts-ico" />, label: '두 손가락을 벌려 확대 · 오므려 축소하기' },
  { icon: <ZoomPmIcon className="shortcuts-ico" />, label: '+ / − 버튼으로 확대 · 축소하기' },
  { icon: <ResetViewIcon className="shortcuts-ico" />, label: '↺ 버튼(또는 R 키)으로 처음 시점으로 돌아가기' },
];

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * 키보드 단축키 · 마우스/손가락 조작 안내 모달.
 * 화면에 보이는 문구는 고등학생도 바로 이해할 수 있는 쉬운 말로 쓴다(기술 용어 금지).
 * - 바깥(어두운 배경) 클릭 · 닫기 버튼 · Esc 로 닫힌다.
 * - 열릴 때 대화상자로 포커스를 옮기고, Tab은 모달 안에서만 돌고, 닫히면 원래 자리로 포커스를 돌려준다.
 * - Esc 처리는 App의 전역 keydown이 우선하지만, 단독으로 쓰여도 닫히도록 여기서도 듣는다.
 */
export function ShortcutsModal({ onClose }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      // 모달을 연 버튼(또는 이전에 포커스가 있던 요소)으로 포커스 복원
      if (previous && document.contains(previous)) previous.focus();
    };
  }, [onClose]);

  /** Tab 포커스가 모달 밖으로 빠져나가지 않게 대화상자 안에서 순환시킨다 */
  const onDialogKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab') return;
    const root = dialogRef.current;
    if (!root) return;
    const nodes = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((n) => !n.hasAttribute('disabled') && n.offsetParent !== null);
    if (nodes.length === 0) {
      e.preventDefault();
      root.focus();
      return;
    }
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    const active = document.activeElement;
    if (e.shiftKey) {
      if (active === first || active === root || !root.contains(active)) {
        e.preventDefault();
        last.focus();
      }
    } else if (active === last || !root.contains(active)) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div className="shortcuts-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        className="shortcuts-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-title"
        aria-describedby="shortcuts-desc"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onDialogKeyDown}
      >
        <div className="shortcuts-head">
          <div>
            <span className="shortcuts-kicker">마우스 · 손가락 · 키보드</span>
            <h2 id="shortcuts-title">조작 방법 한눈에 보기</h2>
          </div>
          <button ref={closeRef} type="button" className="shortcuts-close" onClick={onClose} aria-label="조작 방법 안내 닫기">
            ✕ 닫기
          </button>
        </div>
        <p id="shortcuts-desc" className="shortcuts-desc">
          지도는 끌어서 돌리고, 확대·축소는 휠·두 손가락·+/− 버튼으로 할 수 있어요. 키보드 단축키를 누르면 화면 모드와 분석 주제가 바로 바뀌어요.
          글을 입력하는 칸에 커서가 있을 때는 키보드 단축키가 동작하지 않아요.
        </p>

        <h3 className="shortcuts-section">마우스 · 손가락으로 지도 움직이기</h3>
        <ul className="shortcuts-list">
          {POINTER_HELP.map((row) => (
            <li key={row.label} className="shortcuts-row shortcuts-row-pointer">
              <span className="shortcuts-keys shortcuts-keys-icon">{row.icon}</span>
              <span className="shortcuts-label">{row.label}</span>
            </li>
          ))}
        </ul>

        <h3 className="shortcuts-section">키보드 단축키</h3>
        <ul className="shortcuts-list">
          {SHORTCUTS.map((row) => (
            <li key={row.label} className="shortcuts-row">
              <span className="shortcuts-keys">
                {row.keys.map((k) => (
                  <kbd key={k} className="shortcuts-kbd">
                    {k}
                  </kbd>
                ))}
              </span>
              <span className="shortcuts-label">{row.label}</span>
            </li>
          ))}
        </ul>
        <p className="shortcuts-foot">휴대폰에서는 화면 오른쪽의 빠른 버튼(🔗 · ?)과 지도 오른쪽 아래의 + · − · ↺ 버튼을 눌러 보세요.</p>
      </div>
    </div>
  );
}
