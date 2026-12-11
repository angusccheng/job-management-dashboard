import { useEffect, useState } from "react";

type ApiHealth = "checking" | "ok" | "unavailable";

// Walking-skeleton page: proves the browser → nginx → Django → Postgres path works end to end.
// Replaced by the real dashboard in Phase 2.
function App() {
  const [health, setHealth] = useState<ApiHealth>("checking");

  useEffect(() => {
    const controller = new AbortController();

    async function checkHealth(): Promise<void> {
      try {
        const response = await fetch("/api/health/", { signal: controller.signal });
        const body: unknown = await response.json();
        const isOk =
          response.ok &&
          typeof body === "object" &&
          body !== null &&
          "status" in body &&
          body.status === "ok";
        setHealth(isOk ? "ok" : "unavailable");
      } catch {
        if (!controller.signal.aborted) {
          setHealth("unavailable");
        }
      }
    }

    void checkHealth();
    return () => controller.abort();
  }, []);

  return (
    <main>
      <h1>Job Management Dashboard</h1>
      <p role="status">API: {health}</p>
    </main>
  );
}

export default App;
