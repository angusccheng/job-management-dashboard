import { useEffect, useState } from "react";

const TICK_MS = 30_000;

/** The current time in ms, updated every 30 s. One clock keeps all relative times in step. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}
