import { Check, X } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ToastContext } from "../hooks/useToast.ts";
import { IconButton } from "./IconButton.tsx";
import styles from "./ToastProvider.module.css";

const TOAST_DURATION_MS = 4000;
const MAX_TOASTS = 4;

interface Toast {
  id: number;
  action: string;
  jobName: string;
}

/** Toasts for the pages inside it, and the app's only polite live region. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [loadingMessage, setLoadingMessage] = useState<string | null>(null);
  const nextId = useRef(0);
  const stackRef = useRef<HTMLElement>(null);

  const showToast = useCallback((action: string, jobName: string) => {
    const toast = { id: nextId.current++, action, jobName };
    setToasts((current) => [...current, toast].slice(-MAX_TOASTS));
  }, []);

  const removeToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const context = useMemo(() => ({ showToast, setLoadingMessage }), [showToast]);

  return (
    <ToastContext value={context}>
      {children}
      {/* Announces each new line once, and nothing when one goes away. Errors use role="alert"
          where they appear. */}
      <div className="visually-hidden" role="status" aria-atomic="false">
        {loadingMessage && <p>{loadingMessage}</p>}
        {toasts.map(({ id, action, jobName }) => (
          <p key={id}>{`${action} · ${jobName}`}</p>
        ))}
      </div>
      {/* Not a live region, or everything would be announced twice. */}
      <section ref={stackRef} className={styles.stack} aria-label="Notifications" tabIndex={-1}>
        {toasts.map((toast) => (
          <ToastCard
            key={toast.id}
            toast={toast}
            onExpire={removeToast}
            onDismiss={() => {
              removeToast(toast.id);
              // The button that had focus is gone, so keep focus nearby.
              stackRef.current?.focus({ preventScroll: true });
            }}
          />
        ))}
      </section>
    </ToastContext>
  );
}

interface ToastCardProps {
  toast: Toast;
  onExpire: (id: number) => void;
  onDismiss: () => void;
}

function ToastCard({ toast: { id, action, jobName }, onExpire, onDismiss }: ToastCardProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [hasFocus, setHasFocus] = useState(false);
  const isPaused = isHovered || hasFocus;

  // Waits while someone is reading or using it, then starts over.
  useEffect(() => {
    if (isPaused) return;
    const timer = setTimeout(() => onExpire(id), TOAST_DURATION_MS);
    return () => clearTimeout(timer);
  }, [id, isPaused, onExpire]);

  return (
    <div
      className={styles.toast}
      data-testid="toast"
      onPointerEnter={() => setIsHovered(true)}
      onPointerLeave={() => setIsHovered(false)}
      onFocus={() => setHasFocus(true)}
      onBlur={() => setHasFocus(false)}
    >
      <Check className={styles.icon} size={18} aria-hidden="true" />
      <p className={styles.message}>
        <strong>{action}</strong>
        {` · ${jobName}`}
      </p>
      <IconButton icon={X} label="Dismiss" onClick={onDismiss} />
    </div>
  );
}
