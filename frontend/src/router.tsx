import { createBrowserRouter } from "react-router";
import { AppLayout } from "./components/AppLayout.tsx";
import { CrashPage } from "./pages/CrashPage.tsx";
import { JobsPage } from "./pages/JobsPage.tsx";
import { loadJobDetailPage, loadNotFoundPage } from "./pages/lazyPages.ts";

// nginx serves index.html for every path it doesn't know, so these also work on a reload.
export const router = createBrowserRouter([
  {
    element: <AppLayout />,
    // A first visit straight to a lazy page waits a moment for it, with a blank page.
    HydrateFallback: () => null,
    children: [
      {
        // Inside the layout, so that a broken page keeps the header and its link home. A page
        // that fails to download, say after a new version replaced its file, ends up here too.
        errorElement: <CrashPage />,
        children: [
          { index: true, element: <JobsPage /> },
          {
            path: "jobs/:id",
            lazy: { Component: async () => (await loadJobDetailPage()).JobDetailPage },
          },
          {
            path: "*",
            lazy: { Component: async () => (await loadNotFoundPage()).NotFoundPage },
          },
        ],
      },
    ],
  },
]);
