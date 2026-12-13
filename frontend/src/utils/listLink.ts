/**
 * Getting from the list to a job's page and back to the same filter, sort and scroll position.
 * The way back is kept in the history entry of the job's page, so it survives a reload.
 */
import type { Location } from "react-router";

interface ListLinkState {
  listSearch: string;
  listScrollKey: string;
}

function readState({ state }: Location<unknown>): Partial<ListLinkState> {
  return typeof state === "object" && state !== null ? state : {};
}

/**
 * Which saved scroll position belongs to a page, for <ScrollRestoration>. Normally each visit has
 * its own. A list reached through a job's back link takes over the one it had before.
 */
export function scrollKey(location: Location<unknown>): string {
  return (location.pathname === "/" && readState(location).listScrollKey) || location.key;
}

/** For links from the list to a job. `location` is the list's. */
export function listLinkState(location: Location<unknown>): ListLinkState {
  return { listSearch: location.search, listScrollKey: scrollKey(location) };
}

/**
 * For links to a job from anywhere, such as search results. From the list, the way back is to that
 * list; from another job's page, it is the way back that page already had.
 */
export function jobLinkState(location: Location<unknown>): Partial<ListLinkState> {
  return location.pathname === "/" ? listLinkState(location) : readState(location);
}

/** Where a job's back link goes. If the page was opened directly, that is the default list. */
export function backToList(location: Location<unknown>) {
  const state = readState(location);
  return { to: { pathname: "/", search: state.listSearch ?? "" }, state };
}
