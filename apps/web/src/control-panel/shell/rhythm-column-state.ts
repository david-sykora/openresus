import { createContext, createSignal, useContext } from "solid-js";

import type { Accessor } from "solid-js";

/**
 * Whether the two disclosures of the rhythm column are open, "Change rhythm" and "Advanced". They
 * start collapsed and live in the run screen, in memory only, so a column that is mounted again
 * (another view) keeps what the instructor chose; a reload collapses them.
 */
export interface RhythmColumnState {
  readonly rhythmsOpen: Accessor<boolean>;
  readonly setRhythmsOpen: (open: boolean) => void;
  readonly advancedOpen: Accessor<boolean>;
  readonly setAdvancedOpen: (open: boolean) => void;
}

/** Creates the state: both disclosures collapsed. */
export function createRhythmColumnState(): RhythmColumnState {
  const [rhythmsOpen, setRhythmsOpen] = createSignal(false);
  const [advancedOpen, setAdvancedOpen] = createSignal(false);
  return { rhythmsOpen, setRhythmsOpen, advancedOpen, setAdvancedOpen };
}

/** The state of the nearest run screen; `undefined` for a column shown outside it. */
export const RhythmColumnStateContext = createContext<RhythmColumnState | undefined>(undefined);

/** Returns the state of the nearest run screen, if there is one. */
export function useRhythmColumnState(): RhythmColumnState | undefined {
  return useContext(RhythmColumnStateContext);
}
