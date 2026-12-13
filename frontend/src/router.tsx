import { createBrowserRouter } from "react-router";
import { AppLayout } from "./components/AppLayout.tsx";
import { CrashPage } from "./pages/CrashPage.tsx";
import { JobDetailPage } from "./pages/JobDetailPage.tsx";
import { JobsPage } from "./pages/JobsPage.tsx";
import { NotFoundPage } from "./pages/NotFoundPage.tsx";

// nginx serves index.html for every path it doesn't know, so these also work on a reload.
export const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      {
        // Inside the layout, so that a broken page keeps the header and its link home.
        errorElement: <CrashPage />,
        children: [
          { index: true, element: <JobsPage /> },
          { path: "jobs/:id", element: <JobDetailPage /> },
          { path: "*", element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);
