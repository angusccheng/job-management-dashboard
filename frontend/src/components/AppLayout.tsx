import { Layers } from "lucide-react";
import { useEffect, useRef } from "react";
import { Link, Outlet, ScrollRestoration, useLocation } from "react-router";
import { APP_NAME } from "../hooks/usePageTitle.ts";
import { scrollKey } from "../utils/listLink.ts";
import styles from "./AppLayout.module.css";
import { HeaderSearch } from "./HeaderSearch.tsx";
import { LoadingAnnouncer } from "./LoadingAnnouncer.tsx";
import { Toaster } from "./Toast.tsx";

/**
 * What every page shares: the header with its search bar, the main area and what happens on a page
 * change. Toasts are here too, because they outlast a page: deleting a job from its own page
 * leaves that page.
 */
export function AppLayout() {
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const previousPathname = useRef(pathname);

  // Without this, focus would stay on a link that is no longer there, and screen readers would
  // not notice the new page. Filter changes keep the pathname, so focus stays on the chip.
  useEffect(() => {
    if (previousPathname.current === pathname) return;
    previousPathname.current = pathname;
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname]);

  // Other pages have a more specific heading of their own.
  const Title = pathname === "/" ? "h1" : "p";

  return (
    <LoadingAnnouncer>
      <header className={styles.header} data-sticky-header>
        <div className={styles.bar}>
          <Title className={styles.title}>
            <Link to="/" className={styles.home}>
              <Layers className={styles.titleIcon} size={20} aria-hidden="true" />
              <span className={styles.titleText}>{APP_NAME}</span>
            </Link>
          </Title>
          <HeaderSearch />
        </div>
      </header>
      <main ref={mainRef} className={styles.main} tabIndex={-1}>
        <Outlet />
      </main>
      <ScrollRestoration getKey={scrollKey} />
      <Toaster />
    </LoadingAnnouncer>
  );
}
