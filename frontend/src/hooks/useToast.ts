import { createContext, useContext, useEffect } from "react";

export interface ToastContextValue {
  /** Shows "{action} · {jobName}" for a few seconds, and announces it to screen readers. */
  showToast: (action: string, jobName: string) => void;
  setLoadingMessage: (message: string | null) => void;
}

export const ToastContext = createContext<ToastContextValue | null>(null);

function useToastContext(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("Toasts need a ToastProvider above this component");
  }
  return context;
}

/** For actions that succeeded. Errors are shown where they happened instead. */
export function useToast(): ToastContextValue["showToast"] {
  return useToastContext().showToast;
}

/** Announces a message to screen readers while something loads. Sighted users see a skeleton. */
export function useAnnounceLoading(message: string, isLoading: boolean): void {
  const { setLoadingMessage } = useToastContext();
  useEffect(() => {
    if (!isLoading) return;
    setLoadingMessage(message);
    return () => setLoadingMessage(null);
  }, [message, isLoading, setLoadingMessage]);
}
