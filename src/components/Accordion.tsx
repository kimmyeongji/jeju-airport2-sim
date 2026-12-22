import { useState, type ReactNode } from 'react';

interface Props {
  title: ReactNode;
  meta?: ReactNode;
  defaultOpen?: boolean;
  className?: string;
  children: ReactNode;
}

/** 상태로 제어되는 접이식 섹션(우측 패널 아코디언). 열림/닫힘을 React 상태로 안정적으로 관리한다. */
export function Accordion({ title, meta, defaultOpen = false, className = '', children }: Props) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`acc ${open ? 'open' : ''} ${className}`}>
      <button type="button" className="acc-head" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className="acc-caret" aria-hidden>
          ▸
        </span>
        <span className="acc-title">{title}</span>
        {meta ? <span className="acc-meta">{meta}</span> : null}
      </button>
      {open && <div className="acc-body">{children}</div>}
    </div>
  );
}
