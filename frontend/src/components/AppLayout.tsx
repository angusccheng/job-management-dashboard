import { Layers } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Outlet, ScrollRestoration, useLocation } from "react-router";
import { type HeaderAction, HeaderActionsContext } from "../hooks/useHeaderActions.ts";
import { APP_NAME } from "../hooks/usePageTitle.ts";
import { scrollKey } from "../utils/listLink.ts";
import styles from "./AppLayout.module.css";
import { HeaderCreate } from "./HeaderCreate.tsx";
import { HeaderSearch } from "./HeaderSearch.tsx";
import { LoadingAnnouncer } from "./LoadingAnnouncer.tsx";
import { Toaster } from "./Toast.tsx";

/**
 * What every page shares: the header with its actions, the main area and what happens on a page
 * change. Toasts are here too, because they outlast a page: deleting a job from its own page
 * leaves that page.
 */
export function AppLayout() {
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const previousPathname = useRef(pathname);
  const [openAction, setOpenAction] = useState<HeaderAction | null>(null);
  const [createFocusRequest, setCreateFocusRequest] = useState(0);

  // Without this, focus would stay on a link that is no longer there, and screen readers would
  // not notice the new page. Filter changes keep the pathname, so focus stays on the chip.
  useEffect(() => {
    if (previousPathname.current === pathname) return;
    previousPathname.current = pathname;
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname]);

  const openCreate = useCallback(() => {
    setOpenAction("create");
    setCreateFocusRequest((count) => count + 1);
  }, []);
  const headerActions = useMemo(
    () => ({ openAction, setOpenAction, openCreate, createFocusRequest }),
    [openAction, openCreate, createFocusRequest],
  );

  // Other pages have a more specific heading of their own.
  const Title = pathname === "/" ? "h1" : "p";

  return (
    <LoadingAnnouncer>
      <HeaderActionsContext value={headerActions}>
        <header className={styles.header} data-sticky-header data-open={openAction ?? undefined}>
          <div className={styles.bar}>
            <Title className={styles.title}>
              <Link to="/" className={styles.home}>
                <Layers className={styles.titleIcon} size={20} aria-hidden="true" />
                <span className={styles.titleText}>{APP_NAME}</span>
              </Link>
            </Title>
            <div className={styles.actions}>
              <HeaderSearch />
              <HeaderCreate />
            </div>
          </div>
        </header>
        <main ref={mainRef} className={styles.main} tabIndex={-1}>
          <Outlet />
        </main>
      </HeaderActionsContext>
      <ScrollRestoration getKey={scrollKey} />
      <Toaster />
    </LoadingAnnouncer>
  );
}
