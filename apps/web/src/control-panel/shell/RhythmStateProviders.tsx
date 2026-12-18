import { untrack } from "solid-js";

import { PacingDialogStateContext } from "./pacing-dialog-state.js";
import { RhythmColumnStateContext, createRhythmColumnState } from "./rhythm-column-state.js";

import type { PacingDialogState } from "./pacing-dialog-state.js";
import type { Component, JSX } from "solid-js";

/** Props of {@link RhythmStateProviders}. */
export interface RhythmStateProvidersProps {
  /** The state of the Pacing dialog (the run screen draws the dialog and the header chip opens it). */
  readonly pacing: PacingDialogState;
  readonly children: JSX.Element;
}

/**
 * Gives the rhythm column the states that live in the run screen: the Pacing dialog's (made by the
 * run screen) and the two disclosures' (made here, collapsed), so a column mounted again keeps what
 * the instructor chose.
 */
export const RhythmStateProviders: Component<RhythmStateProvidersProps> = (props) => {
  const pacing = untrack(() => props.pacing);
  const column = createRhythmColumnState();
  return (
    <PacingDialogStateContext.Provider value={pacing}>
      <RhythmColumnStateContext.Provider value={column}>
        {props.children}
      </RhythmColumnStateContext.Provider>
    </PacingDialogStateContext.Provider>
  );
};
