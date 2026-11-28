import { ConfirmDialog } from "@/frontend/components/ui";
import { closeConfirm, getFeedback, subscribeFeedback } from "@/frontend/lib/feedback";
import { useEnter } from "@/frontend/lib/animate";
import { MOTION } from "@/lib/motion";
import { useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

function Toast({ message }: { message: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEnter(ref, { y: 6, duration: MOTION.fade });
  return (
    <div ref={ref} className="toast">
      {message}
    </div>
  );
}

/** Renders toasts and the imperative confirm dialog. Mount once, inside the app root. */
export function FeedbackHost() {
  const { toasts, confirm } = useSyncExternalStore(subscribeFeedback, getFeedback, getFeedback);

  return (
    <>
      {confirm ? (
        <ConfirmDialog
          {...confirm}
          onConfirm={async () => {
            await confirm.onConfirm();
            closeConfirm();
          }}
          onCancel={closeConfirm}
        />
      ) : null}
      {createPortal(
        <div className="toast-stack" role="status" aria-live="polite">
          {toasts.map((t) => (
            <Toast key={t.id} message={t.message} />
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
