import type { Translator } from "@openresus/i18n";

import { pacerStatusKeyOf } from "../machine/pacer-selectors.js";
import { NO_MESSAGE_INPUTS, selectMessages } from "../messages/message-model.js";
import { messageText } from "../messages/message-text.js";
import { plainText } from "../plain-text.js";

import type { MachineSnapshot } from "../machine/selectors.js";
import type { PacerMode } from "../pacer/pacer-model.js";

/**
 * What the pacer window draws besides its frame (09 "Panels", D3-PAC-009): the pacer mode, the
 * status line, and the rate and output with their labels and units. The values are what the pacer
 * has now; the focused field is drawn by the cursor (D3-SCR-050).
 */
export interface PacerWindowView {
  readonly mode: string;
  /** The status text of the pacer window; `undefined` while it is empty (D3-PAC-013). */
  readonly status: string | undefined;
  readonly rateLabel: string;
  readonly rate: string;
  readonly rateUnit: string;
  readonly outputLabel: string;
  readonly output: string;
  readonly outputUnit: string;
}

/** The text of a pacer mode on the screen: `Demand Mode` or `Fixed Mode`. */
export function pacerModeText(mode: PacerMode, i18n: Translator): string {
  return plainText(
    i18n,
    mode === "demand"
      ? "device.monitorD3.screen.pacer.demandMode"
      : "device.monitorD3.screen.pacer.fixedMode",
  );
}

/**
 * The pacer window contents (D3-PAC-009 to D3-PAC-016): the status is what the message model
 * selects while the pacer window is shown (D3-MSG-006, D3-MSG-017), the rest comes from the pacer.
 *
 * @param snapshot - The state of the machine.
 * @param windowShown - The pacer window is drawn (no panel or dialog covers it, D3-SCR-019).
 * @param nowMs - The session clock.
 * @param i18n - The translator of the screen language.
 * @returns The contents, or `undefined` outside Pacer mode and while the window is hidden.
 */
export function pacerWindowFor(
  snapshot: MachineSnapshot,
  windowShown: boolean,
  nowMs: number,
  i18n: Translator,
): PacerWindowView | undefined {
  const { pacer } = snapshot.context;
  if (!windowShown || pacer === undefined) {
    return undefined;
  }
  const { pacerStatus } = selectMessages(
    snapshot,
    { ...NO_MESSAGE_INPUTS, pacer: pacerStatusKeyOf(snapshot.context) },
    nowMs,
  );
  return {
    mode: pacerModeText(pacer.mode, i18n),
    status: pacerStatus === undefined ? undefined : messageText(pacerStatus.key, i18n),
    rateLabel: plainText(i18n, "device.monitorD3.screen.pacer.rateLabel"),
    rate: String(pacer.rate),
    rateUnit: plainText(i18n, "device.monitorD3.screen.pacer.rateUnit"),
    outputLabel: plainText(i18n, "device.monitorD3.screen.pacer.outputLabel"),
    output: String(pacer.output),
    outputUnit: plainText(i18n, "device.monitorD3.screen.pacer.outputUnit"),
  };
}
