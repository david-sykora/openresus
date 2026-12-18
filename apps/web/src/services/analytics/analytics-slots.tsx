import { Show } from "solid-js";
import { Dynamic } from "solid-js/web";

import { useAnalytics } from "./analytics-context.js";

import type { Component } from "solid-js";

/**
 * The place of the recording switch in the About dialog (AR-03). It renders nothing until the
 * analytics chunk has loaded, and the chunk loads only when analytics is on (AN-04).
 */
export const ReplaySwitchSlot: Component = () => {
  const analytics = useAnalytics();
  return (
    <Show when={analytics.runtime()}>
      {(runtime) => <Dynamic component={runtime().components.ReplaySwitch} />}
    </Show>
  );
};
