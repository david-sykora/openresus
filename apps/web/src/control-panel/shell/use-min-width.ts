import { createSignal, onCleanup } from "solid-js";

import { useServices } from "../../services/services-context.js";
import { minWidthQuery } from "../../ui/breakpoints.js";

import type { MediaQueryChange } from "../../services/app-services.js";
import type { Accessor } from "solid-js";

/** Whether a `min-width` query matches, including later changes. */
export function useMinWidth(widthPx: number): Accessor<boolean> {
  const services = useServices();
  const query = services.matchMedia(minWidthQuery(widthPx));
  const [matches, setMatches] = createSignal(query.matches);
  const onChange = (event: MediaQueryChange): void => {
    setMatches(event.matches);
  };
  query.addEventListener("change", onChange);
  onCleanup(() => {
    query.removeEventListener("change", onChange);
  });
  return matches;
}
