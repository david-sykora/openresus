import { createContext, useContext } from "solid-js";

import type { Accessor } from "solid-js";

/** The id of the banner that says the link is lost (SX-14); a control that cannot send names it. */
export const LINK_REASON_ID = "setup-link-reason";

const NO_REASON = (): string | undefined => undefined;

/**
 * What a control that sends a command names in `aria-describedby` while it is disabled because the
 * panel is reconnecting (SX-14): the id of the banner, or `undefined` while the link is up.
 */
const LinkReasonContext = createContext<Accessor<string | undefined>>(NO_REASON);

/** Provides the reason to the controls of the setup screen. */
export const LinkReasonProvider = LinkReasonContext.Provider;

/** The id of the element that says why commands cannot be sent now, or `undefined` while they can. */
export function useLinkReason(): Accessor<string | undefined> {
  return useContext(LinkReasonContext);
}
