import { BLANK_LABEL, BLANK_LINE } from "../../menus/softkey-label.js";
import { drawnModeOf, menuViewOf } from "../menu-view.js";

import type { SoftkeyLabel } from "../../menus/softkey-label.js";
import type { MachineSnapshot } from "../snapshot.js";

/** Who gives the seven labels (13-statechart, "Softkey line resolution"). */
export type SoftkeyOwner = "none" | "start-up" | "offPrompt" | "codeEntry" | "codeRetry" | "mode";

/** The softkey line: its owner and the seven labels, slot 1 first. */
export interface SoftkeyLine {
  readonly owner: SoftkeyOwner;
  readonly labels: readonly SoftkeyLabel[];
}

const OK: SoftkeyLabel = { kind: "text", textKey: "device.monitorC3.softkey.ok" };
const CANCEL: SoftkeyLabel = { kind: "text", textKey: "device.monitorC3.softkey.cancel" };
const YES: SoftkeyLabel = { kind: "text", textKey: "device.monitorC3.softkey.yes" };
const NO: SoftkeyLabel = { kind: "text", textKey: "device.monitorC3.softkey.no" };

/** C3-PWR-023: blank, blank, blank, `OK`, blank, blank, `Cancel`. */
const OFF_PROMPT_LINE: readonly SoftkeyLabel[] = [
  BLANK_LABEL,
  BLANK_LABEL,
  BLANK_LABEL,
  OK,
  BLANK_LABEL,
  BLANK_LABEL,
  CANCEL,
];

/** C3-PWR-087: blank, blank, `Yes`, blank, `No`, blank, blank. */
const CODE_RETRY_LINE: readonly SoftkeyLabel[] = [
  BLANK_LABEL,
  BLANK_LABEL,
  YES,
  BLANK_LABEL,
  NO,
  BLANK_LABEL,
  BLANK_LABEL,
];

function symbol(text: string): SoftkeyLabel {
  return { kind: "symbol", symbol: text };
}

/** C3-PWR-082, C3-PWR-084: `0`..`4`, `➔`, `Cancel`, or on page 2 `5`..`9`, `⬅`, `Cancel`. */
function codeEntryLine(page: 1 | 2): readonly SoftkeyLabel[] {
  const first = page === 1 ? 0 : 5;
  return [
    symbol(String(first)),
    symbol(String(first + 1)),
    symbol(String(first + 2)),
    symbol(String(first + 3)),
    symbol(String(first + 4)),
    symbol(page === 1 ? "➔" : "⬅"),
    CANCEL,
  ];
}

function startupLine(snapshot: MachineSnapshot): readonly SoftkeyLabel[] {
  const { context } = snapshot;
  const labelsDrawn =
    snapshot.matches({ booting: { drawing: "softkeyLabels" } }) ||
    snapshot.matches({ booting: { drawing: "curveArea" } }) ||
    snapshot.matches({ booting: { drawing: "curveLabels" } }) ||
    snapshot.matches({ booting: { drawing: "parameterArea" } }) ||
    snapshot.matches({ booting: { drawing: "statusLine" } });
  return labelsDrawn
    ? context.hooks.modeSoftkeys(menuViewOf(context, context.startMode))
    : BLANK_LINE;
}

/**
 * The labels of the seven softkeys: the first owner wins. During the start-up the labels of the
 * start mode appear 0.5 s after the softkey line is drawn; an open power-off prompt, the code entry
 * and the wrong-code prompt give their own labels and every other slot is blank; otherwise the mode
 * gives them. The power-down count keeps the softkeys of the mode. A softkey context menu stands
 * above the line and changes no label (C3-SCR-039, C3-SCR-057, C3-PWR-048).
 *
 * @param snapshot - The state of the machine.
 * @param drawn - The labels of the mode that is drawn now (the screen), which after the AED key
 *   from monitoring mode are those of monitoring mode for 0.7 s (C3-AED-004); otherwise the labels
 *   of the softkeys as they act.
 * @returns The owner and the labels.
 */
export function softkeyLineOf(snapshot: MachineSnapshot, drawn = false): SoftkeyLine {
  const { context } = snapshot;
  if (snapshot.matches("booting")) {
    return { owner: "start-up", labels: startupLine(snapshot) };
  }
  if (!snapshot.matches("on")) {
    return { owner: "none", labels: BLANK_LINE };
  }
  if (snapshot.matches({ on: { prompt: "offPrompt" } })) {
    return { owner: "offPrompt", labels: OFF_PROMPT_LINE };
  }
  if (snapshot.matches({ on: { prompt: { codePrompt: "entry" } } })) {
    return { owner: "codeEntry", labels: codeEntryLine(context.codePage) };
  }
  if (snapshot.matches({ on: { prompt: { codePrompt: "retry" } } })) {
    return { owner: "codeRetry", labels: CODE_RETRY_LINE };
  }
  const view = drawn ? menuViewOf(context, drawnModeOf(context)) : menuViewOf(context);
  return { owner: "mode", labels: context.hooks.modeSoftkeys(view) };
}
