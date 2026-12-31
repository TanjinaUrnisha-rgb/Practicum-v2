import { Button } from "./button.jsx";
import { useEffect, useId, useRef } from "react";
/** Keep keyboard focus inside the dialog and restore focus when it closes. */
function useDialogFocus(dialogRef, onClose, busy = false) {
  const onCloseRef = useRef(onClose);
  const busyRef = useRef(busy);
  useEffect(() => {
    onCloseRef.current = onClose;
    busyRef.current = busy;
  }, [onClose, busy]);
  useEffect(() => {
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const background = [];
    for (
      let node = dialogRef.current;
      node && node !== document.body;
      node = node.parentElement
    ) {
      for (const sibling of Array.from(node.parentElement?.children ?? [])) {
        if (
          sibling !== node &&
          sibling instanceof HTMLElement &&
          !sibling.inert
        ) {
          sibling.inert = true;
          background.push(sibling);
        }
      }
    }
    const focusFirst = () => {
      const first =
        dialogRef.current?.querySelector(
          "[data-dialog-initial-focus]:not([disabled])",
        ) ??
        dialogRef.current?.querySelector(
          "input:not([disabled]),select:not([disabled]),textarea:not([disabled])",
        ) ??
        dialogRef.current?.querySelector("button:not([disabled])");
      (first ?? dialogRef.current)?.focus();
    };
    focusFirst();
    const onKey = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (!busyRef.current) onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = Array.from(
        dialogRef.current?.querySelectorAll(
          'button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter(
        (element) =>
          element.tabIndex >= 0 &&
          !element.matches(":disabled") &&
          !element.closest("[inert],[hidden]") &&
          element.getClientRects().length > 0,
      );
      if (!focusable.length) {
        event.preventDefault();
        dialogRef.current?.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (
        !dialogRef.current?.contains(active) ||
        (active !== dialogRef.current && !focusable.includes(active))
      ) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (
        event.shiftKey &&
        (document.activeElement === first ||
          document.activeElement === dialogRef.current)
      ) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = oldOverflow;
      background.forEach((element) => {
        element.inert = false;
      });
      if (previous?.isConnected) previous.focus();
    };
  }, [dialogRef]);
}
export function FocusedDialog({
  title,
  description,
  children,
  onClose,
  busy = false,
}) {
  const id = useId();
  const dialogRef = useRef(null);
  useDialogFocus(dialogRef, onClose, busy);
  return (
    <div
      className="ss-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="ss-dialog-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={description ? `${id}-description` : undefined}
        tabIndex={-1}
      >
        <div className="ss-dialog-head">
          <div>
            <h2 id={`${id}-title`}>{title}</h2>
            {description ? <p id={`${id}-description`}>{description}</p> : null}
          </div>
          <button
            type="button"
            aria-label="Close dialog"
            disabled={busy}
            className="ss-dialog-dismiss"
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <div className="ss-dialog-body">{children}</div>
      </div>
    </div>
  );
}
export function ConfirmationDialog({
  title,
  description,
  confirmText = "Confirm",
  intent = "danger",
  busy = false,
  onCancel,
  onConfirm,
}) {
  return (
    <FocusedDialog
      title={title}
      description={description}
      busy={busy}
      onClose={onCancel}
    >
      <div className="ss-dialog-actions">
        <Button
          type="button"
          variant="secondary"
          onClick={onCancel}
          disabled={busy}
          data-dialog-initial-focus
        >
          Cancel
        </Button>
        <Button
          type="button"
          variant={intent}
          onClick={onConfirm}
          disabled={busy}
        >
          {busy ? "Working…" : confirmText}
        </Button>
      </div>
    </FocusedDialog>
  );
}
