import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

export default function ModalDialog({
  open,
  onClose,
  title,
  subtitle = "",
  maxWidth = "640px",
  children,
}) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      onClose?.();
    };

    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, [onClose]);

  function isOutside(event, dialog) {
    const rect = dialog.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    );
  }

  function handlePointerDown(event) {
    const dialog = dialogRef.current;
    if (!dialog) return;
    pressedOutsideRef.current = isOutside(event, dialog);
  }

  function handlePointerUp(event) {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (pressedOutsideRef.current && isOutside(event, dialog)) {
      dialog.close();
    }
    pressedOutsideRef.current = false;
  }

  return (
    <dialog
      ref={dialogRef}
      className="ws-dialog"
      style={{ maxWidth }}
      closedby="any"
      aria-labelledby={titleId}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
    >
      <div className="ws-dialog-header">
        <div>
          <h1 id={titleId} className="ws-dialog-title">
            {title}
          </h1>
          {subtitle && <p className="ws-dialog-subtitle">{subtitle}</p>}
        </div>
        <button
          type="button"
          className="ws-dialog-close"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close dialog"
        >
          <X size={18} />
        </button>
      </div>
      <div className="ws-dialog-body">{children}</div>
    </dialog>
  );
}
