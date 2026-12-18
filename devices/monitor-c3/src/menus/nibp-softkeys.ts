import type { TranslationKey } from "@openresus/i18n";

import type { NibpIntervalState, NibpMeas } from "../nibp/nibp-model.js";
import type { NibpMenuView } from "./area-hooks.js";
import type { SoftkeyLabel } from "./softkey-label.js";

const MEAS_STATES: readonly NibpMeas[] = [
  "idle",
  "initialEdit",
  "inflate",
  "deflate",
  "noCuff",
  "lockout",
];
const INTERVAL_STATES: readonly NibpIntervalState[] = ["off", "armed", "running", "counting"];

/** The looks a label can have besides its text. */
interface LabelFlags {
  readonly greyed?: boolean;
  readonly inverted?: boolean;
}

function label(textKey: TranslationKey, flags: LabelFlags): SoftkeyLabel {
  return {
    kind: "text",
    textKey,
    ...(flags.greyed === true ? { greyed: true } : {}),
    ...(flags.inverted === true ? { inverted: true } : {}),
  };
}

/**
 * The seven labels while the NIBP user interface is open (C3-NBP-004, C3-NBP-011): `Mode`, `Initial`,
 * `Interv.`, `Auto`, `View`, `Start` (`Stop` while a measurement runs) and `Close`. `Mode` and
 * `Initial` are greyed during a measurement, the 3 s without a cuff and the lockout; `Interv.` is greyed
 * while `Auto` is not selected and in the lockout; `Auto` and `Start` are greyed in the lockout; `Auto`
 * is inverted while the interval mode is selected.
 */
function nibpLine(meas: NibpMeas, interval: NibpIntervalState): readonly SoftkeyLabel[] {
  const settable = meas === "idle" || meas === "initialEdit";
  const stoppable = meas === "inflate" || meas === "deflate" || meas === "noCuff";
  const lockout = meas === "lockout";
  return [
    label("device.monitorC3.softkey.mode", { greyed: !settable }),
    label("device.monitorC3.softkey.initial", { greyed: !settable }),
    label("device.monitorC3.softkey.interval", { greyed: interval === "off" || lockout }),
    label("device.monitorC3.softkey.auto", { greyed: lockout, inverted: interval !== "off" }),
    label("device.monitorC3.softkey.view", {}),
    stoppable
      ? label("device.monitorC3.softkey.stop", {})
      : label("device.monitorC3.softkey.start", { greyed: lockout }),
    label("device.monitorC3.softkey.close", {}),
  ];
}

/** The lines for every state, so that the same list is returned for the same inputs and the screen does not redraw labels that did not change. */
const NIBP_LINES: ReadonlyMap<string, readonly SoftkeyLabel[]> = new Map(
  MEAS_STATES.flatMap((meas) =>
    INTERVAL_STATES.map((interval): readonly [string, readonly SoftkeyLabel[]] => [
      `${meas}:${interval}`,
      nibpLine(meas, interval),
    ]),
  ),
);

/**
 * The softkey line of the NIBP user interface (13-statechart, "Softkey line resolution" order 9).
 *
 * @param nibp - The state of the NIBP as the menus see it.
 * @returns The seven labels.
 */
export function nibpSoftkeys(nibp: NibpMenuView): readonly SoftkeyLabel[] {
  return NIBP_LINES.get(`${nibp.meas}:${nibp.interval}`) ?? nibpLine(nibp.meas, nibp.interval);
}
