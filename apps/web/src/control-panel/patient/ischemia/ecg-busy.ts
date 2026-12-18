import { createSignal } from "solid-js";

import type { Accessor } from "solid-js";

/** The busy flag of the "Myocardial ischemia" card (IC-07). */
export interface EcgBusy {
  /** At least one `setEcgPathology` is in flight. */
  readonly busy: Accessor<boolean>;
  /** Called with `true` when a command goes out and with `false` when its answer is in. */
  readonly setBusy: (busy: boolean) => void;
}

/**
 * Counts the commands in flight: the ST value may go out while an earlier command waits for its
 * answer, and the flag must stay set until the last one is answered.
 */
export function createEcgBusy(): EcgBusy {
  const [inFlight, setInFlight] = createSignal(0);
  return {
    busy: () => inFlight() > 0,
    setBusy: (busy: boolean): void => {
      setInFlight((count) => count + (busy ? 1 : -1));
    },
  };
}
