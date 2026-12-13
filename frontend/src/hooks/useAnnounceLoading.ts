import { createContext, useContext, useEffect } from "react";

/** Sets the message of the app's polite live region, or clears it with null. */
export type SetLoadingMessage = (message: string | null) => void;

export const LoadingAnnouncerContext = createContext<SetLoadingMessage | null>(null);

/** Announces a message to screen readers while something loads. Sighted users see a skeleton. */
export function useAnnounceLoading(message: string, isLoading: boolean): void {
  const setLoadingMessage = useContext(LoadingAnnouncerContext);
  if (!setLoadingMessage) {
    throw new Error("useAnnounceLoading needs a LoadingAnnouncer above this component");
  }
  useEffect(() => {
    if (!isLoading) return;
    setLoadingMessage(message);
    return () => setLoadingMessage(null);
  }, [message, isLoading, setLoadingMessage]);
}
