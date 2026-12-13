import { createContext, useContext } from "react";

/** The header's actions. At most one of them is open at a time. */
export type HeaderAction = "search" | "create";

export interface HeaderActions {
  openAction: HeaderAction | null;
  setOpenAction: (action: HeaderAction | null) => void;
  /** Opens Create and moves focus into it, also when it is open already. */
  openCreate: () => void;
  /** Goes up by one on each openCreate(), so that Create knows to take focus again. */
  createFocusRequest: number;
}

export const HeaderActionsContext = createContext<HeaderActions | null>(null);

export function useHeaderActions(): HeaderActions {
  const actions = useContext(HeaderActionsContext);
  if (!actions) {
    throw new Error("useHeaderActions needs AppLayout above this component");
  }
  return actions;
}

/**
 * On each header action. A pointer down on one doesn't close the other: its click does that, by
 * opening its own. Closing first would move the clicked button away before the click lands.
 */
export const HEADER_ACTION_ATTRIBUTE = "data-header-action";

/**
 * Put on a button that opens Create from elsewhere in the page. A pointer down on it doesn't count
 * as a click outside Create, so an open, empty Create doesn't close and reopen.
 */
export const OPENS_CREATE_ATTRIBUTE = "data-opens-create";
