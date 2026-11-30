import { useEffect, useState, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** Shown after the first tap; a second tap within a few seconds confirms. */
  confirmLabel: string;
  onConfirm: () => void;
  /** Skip the second tap (e.g. nothing would be lost). */
  needsConfirm?: boolean;
  className?: string;
  'aria-label'?: string;
}

/** A button that asks "tap again" instead of using window.confirm (blocked in some embeds). */
export function ConfirmButton({ children, confirmLabel, onConfirm, needsConfirm = true, className, ...rest }: Props) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);

  return (
    <button
      type="button"
      className={`${className ?? ''}${armed ? ' armed' : ''}`}
      aria-label={armed ? confirmLabel : rest['aria-label']}
      onClick={() => {
        if (!needsConfirm || armed) {
          setArmed(false);
          onConfirm();
        } else setArmed(true);
      }}
    >
      {armed ? confirmLabel : children}
    </button>
  );
}
