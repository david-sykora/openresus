/**
 * The instructor link carries the instructor token in its fragment (`#t=<token>`), and the control
 * route removes it before anything else reads it (CP-01). The analytics scripts must not see the
 * address before that, so they wait at this gate (AN-05, AN-07).
 */

import { ADDRESS_CLEANED_EVENT } from "./analytics-context.js";

import type { AddressGateWindow } from "./analytics-context.js";

/**
 * Whether the address holds a `#t=` fragment, the form of the instructor link. Any fragment that
 * names a `t` parameter counts, so a changed link form cannot slip through.
 *
 * @param hash - `location.hash`.
 * @returns Whether the fragment names a `t` parameter.
 */
export function holdsTokenFragment(hash: string): boolean {
  return hash.includes("t=");
}

/**
 * Resolves as soon as the address holds no `#t=` fragment: at once when it holds none now, otherwise
 * when the app announces that it removed it, or when a `hashchange` or `popstate` shows that it is
 * gone. A page that never removes the fragment never opens the gate, so nothing is loaded there.
 *
 * @param target - The window of the page.
 */
export function whenAddressIsClean(target: AddressGateWindow): Promise<void> {
  if (!holdsTokenFragment(target.location.hash)) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    const events = [ADDRESS_CLEANED_EVENT, "hashchange", "popstate"];
    const check = (): void => {
      if (holdsTokenFragment(target.location.hash)) {
        return;
      }
      for (const name of events) {
        target.removeEventListener(name, check);
      }
      resolve();
    };
    for (const name of events) {
      target.addEventListener(name, check);
    }
  });
}
