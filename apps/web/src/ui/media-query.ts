import { createSignal, onCleanup } from "solid-js";

import type { LandingServices, MediaQueryChange } from "../services/app-services.js";
import type { Accessor } from "solid-js";

/**
 * A signal that follows one media query of the app services.
 * Call it while a component is setting up, so the listener is removed with the component.
 *
 * @param services - Source of `matchMedia`. Tests pass a fake.
 * @param query - A media query, for example `(min-width: 1100px)`.
 * @returns Whether the query currently matches.
 */
export function createMediaQuery(services: LandingServices, query: string): Accessor<boolean> {
  const media = services.matchMedia(query);
  const [matches, setMatches] = createSignal(media.matches);
  const onChange = (event: MediaQueryChange): void => {
    setMatches(event.matches);
  };
  media.addEventListener("change", onChange);
  onCleanup(() => {
    media.removeEventListener("change", onChange);
  });
  return matches;
}
