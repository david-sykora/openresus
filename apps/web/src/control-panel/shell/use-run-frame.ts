import { createMemo } from "solid-js";

import { RUN_CONNECTION_BANNER_ID } from "./ConnectionBanner.js";
import { createPacingDialogState } from "./pacing-dialog-state.js";
import { runBarKind } from "./run-bar-model.js";
import { useOfflineDescription } from "./use-offline-description.js";
import { usePacingIndicator } from "./use-pacing-indicator.js";
import { useRefusalToasts } from "./use-refusal-toasts.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { PacingDialogState } from "./pacing-dialog-state.js";
import type { PacingIndicatorView } from "./pacing-indicator-model.js";
import type { RunBarModel } from "./run-bar-model.js";
import type { Accessor } from "solid-js";

/** What the grid of the run screen reads from the client (MX-91). */
export interface RunFrameState {
  /** The panel is joined to the session. */
  readonly enabled: Accessor<boolean>;
  /** Whether the Pacing dialog is open (MX-33). */
  readonly pacing: PacingDialogState;
  /** The texts of the pacing chip of the header; `undefined` while no device paces (MX-34). */
  readonly pill: Accessor<PacingIndicatorView | undefined>;
  /** Which bar of the shell stands under the strip (MX-83, MX-85, MX-130). */
  readonly bar: Accessor<RunBarModel["kind"] | undefined>;
}

/**
 * The state of the grid of the run screen: whether the panel is joined, the pacing chip, the Pacing
 * dialog and the bar of the shell.
 *
 * It also watches the commands that were not accepted and shows a toast for each (MX-84), and names the
 * bar of the lost connection as the description of every disabled control while it stands (MX-85).
 *
 * @param client - The instructor client.
 */
export function createRunFrameState(client: InstructorSessionClient): RunFrameState {
  const enabled = (): boolean => client.state() === "joined";
  const bar = createMemo(() =>
    runBarKind(client.state(), client.history(), client.sessionState()?.run),
  );
  useRefusalToasts(client);
  useOfflineDescription(() => bar() === "offline", RUN_CONNECTION_BANNER_ID);
  return {
    enabled,
    pacing: createPacingDialogState(),
    pill: usePacingIndicator(() => client, enabled),
    bar,
  };
}
