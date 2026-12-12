import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  /** center：居中弹窗（移动端贴底）；right：右侧抽屉 */
  variant?: 'center' | 'right';
  maxWidthClass?: string;
  footerClassName?: string;
}

/** 弹层：遮罩点击关闭、Esc 关闭、打开时锁定背景滚动并把焦点移入面板。 */
export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  variant = 'center',
  maxWidthClass = 'max-w-md',
  footerClassName = '',
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    panelRef.current?.focus();
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!open) return null;

  const isDrawer = variant === 'right';

  return (
    <div
      onClick={onClose}
      className={`fixed inset-0 z-50 bg-black/30 flex anim-fade ${
        isDrawer ? 'justify-end' : 'items-end sm:items-center justify-center p-4'
      }`}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={`bg-surface outline-none ${
          isDrawer
            ? 'w-full max-w-md h-full border-l border-line overflow-y-auto p-6 anim-slide-right'
            : `w-full ${maxWidthClass} max-h-[90vh] overflow-y-auto rounded-xl border border-line shadow-lg p-5 anim-rise`
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold text-ink">{title}</h2>
            {subtitle && <p className="text-[13px] text-ink-2 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label="关闭"
            className="p-1 -mr-1 rounded-md text-ink-3 hover:text-ink hover:bg-fill transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="mt-4">{children}</div>
        {footer && <div className={`mt-5 flex justify-end gap-2 ${footerClassName}`}>{footer}</div>}
      </div>
    </div>
  );
}
