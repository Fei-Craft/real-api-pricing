import { useCallback, useEffect, useId, useRef } from "react";
import { X } from "@phosphor-icons/react";
export default function Modal({
  title,
  children,
  onClose,
  wide = false,
  closeLabel = "Close",
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  wide?: boolean;
  closeLabel?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const close = useRef(onClose);
  close.current = onClose;
  const headRef = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const update = () => {
      const height = el.getBoundingClientRect().height || el.offsetHeight;
      if (height > 0) {
        dialog.current?.style.setProperty(
          "--modal-head-offset",
          `${Math.ceil(height + 12)}px`,
        );
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const el = dialog.current;
    const previous = document.activeElement as HTMLElement | null;
    el?.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      el?.close();
      document.body.style.overflow = old;
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      className={wide ? "modal wide" : "modal"}
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        close.current();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const r = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            close.current();
        }
      }}
      aria-labelledby={headingId}
    >
      <div className="modal-head" ref={headRef}>
        <h2 id={headingId}>{title}</h2>
        <button
          className="icon-button"
          onClick={onClose}
          aria-label={closeLabel}
        >
          <X size={18} />
        </button>
      </div>
      <div className="modal-body">{children}</div>
    </dialog>
  );
}
