import type { Translator } from "@openresus/i18n";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { cycleText, nibpLinesText, resultTime, STAT_BAR_TEXT } from "../nibp/nibp-format.js";
import { NIBP_CUFF_FIELD_DIGITS } from "./nibp-layout.js";
import { timeOfDay } from "./time-of-day.js";

import type { FixedPriority } from "../alarm/alarm-catalogue.js";
import type { WindowAlarms } from "../alarm/alarm-window-signals.js";
import type { NibpWindowView } from "../nibp/nibp-view.js";

/** One line of the NIBP window: the text and the small labels above its parts (B8-SCR-119). */
export interface NibpLine {
  /** `---/---`, `(---)`, `126/ 81`, `(96)`. */
  readonly text: string;
  /** The small labels above the line: `SYS` and `DIA` over the two parts, or `M` over the mean. */
  readonly labels: readonly string[];
  /** The priority fill of the line while it is in the on phase of its alarm (B8-ALM-090, B8-ALM-093, OQ-1471). */
  readonly alarm: FixedPriority | undefined;
}

/** The bar of NIBP Auto or STAT: the filled fraction and the scale text right of it (B8-NBP-007, B8-NBP-008). */
export interface NibpBarText {
  /** The filled fraction, 0 to 1. */
  readonly fill: number;
  /** The cycle time (`15 min`) or the 5 min of STAT. */
  readonly text: string;
}

/** The bottom field of the NIBP window (B8-NBP-005 to B8-NBP-008). */
export interface NibpBottom {
  /** The start mode word `Manual`, `Auto` or `STAT`; `undefined` while a bar or the cuff pressure shows. */
  readonly mode: string | undefined;
  /** The time of the shown result `8:32`; `undefined` before the first result and while a bar or the cuff pressure shows. */
  readonly time: string | undefined;
  /** `Cuff <p>` while a measurement or its venting goes on. */
  readonly cuff: string | undefined;
  /** `STAT` left of the cuff field while STAT runs. */
  readonly stat: string | undefined;
  readonly bar: NibpBarText | undefined;
  /** The widest text of the cuff field, which `STAT` keeps clear of. */
  readonly cuffField: string;
}

/** The body of the NIBP window: the larger line and the smaller one below it, in the order of the display format, the cuff size and the bottom field. */
export interface NibpBody {
  readonly kind: "nibp";
  readonly primary: NibpLine;
  readonly secondary: NibpLine;
  /** `Adult` after the unit in the header (B8-NBP-001). */
  readonly cuffSize: string;
  readonly bottom: NibpBottom;
}

/** The text of the start mode (B8-NBP-005). */
function modeName(mode: NibpWindowView["mode"], i18n: Translator): string {
  switch (mode) {
    case "manual":
      return i18n.t("device.monitorB8.screen.nibpModeManual");
    case "auto":
      return i18n.t("device.monitorB8.screen.nibpModeAuto");
    case "stat":
      return i18n.t("device.monitorB8.screen.nibpModeStat");
  }
}

/** The mode word and the time of the shown result, or the mode alone before the first result (B8-NBP-005). */
function modeFieldsOf(nibp: NibpWindowView, i18n: Translator): Pick<NibpBottom, "mode" | "time"> {
  const mode = modeName(nibp.mode, i18n);
  if (nibp.resultLocalMs === undefined) {
    return { mode, time: undefined };
  }
  const time = timeOfDay(nibp.resultLocalMs);
  return { mode, time: resultTime(time.hours, time.minutes) };
}

function bottomOf(
  nibp: NibpWindowView,
  settings: MonitorB8SetupProfile,
  i18n: Translator,
): NibpBottom {
  const cuff =
    nibp.cuffMmHg === undefined
      ? undefined
      : i18n.t("device.monitorB8.screen.lineCuff", { value: String(nibp.cuffMmHg) });
  const bar: NibpBarText | undefined =
    nibp.bar === undefined
      ? undefined
      : {
          fill: nibp.bar.fill,
          text: nibp.bar.kind === "stat" ? STAT_BAR_TEXT : cycleText(settings.nibp.cycleTimeMin),
        };
  const modeFields =
    bar === undefined && cuff === undefined
      ? modeFieldsOf(nibp, i18n)
      : { mode: undefined, time: undefined };
  return {
    ...modeFields,
    cuff,
    stat: nibp.stat ? i18n.t("device.monitorB8.screen.nibpModeStat") : undefined,
    bar,
    cuffField: i18n.t("device.monitorB8.screen.lineCuff", {
      value: "0".repeat(NIBP_CUFF_FIELD_DIGITS),
    }),
  };
}

/**
 * The body of the NIBP window for the settings in force and what the measurement shows: the lines in
 * the order of the display format, the cuff size and the bottom field (B8-NBP-001 to B8-NBP-008).
 *
 * @param settings - The settings in force.
 * @param i18n - Translator of the session language.
 * @param nibp - What the NIBP shows at the time of the screen.
 * @param alarms - The alarm boxes of the two value lines.
 * @returns The body.
 */
export function nibpBodyOf(
  settings: MonitorB8SetupProfile,
  i18n: Translator,
  nibp: NibpWindowView,
  alarms: Pick<WindowAlarms, "nibpSysDia" | "nibpMean">,
): NibpBody {
  const sys = i18n.t("device.monitorB8.screen.prefixSys");
  const dia = i18n.t("device.monitorB8.screen.prefixDia");
  const mean = i18n.t("device.monitorB8.screen.prefixMean");
  const sysFirst = settings.nibp.displayFormat === "sysDiaMean";
  const texts = nibpLinesText(nibp.shown, sysFirst);
  const pair: NibpLine = {
    text: sysFirst ? texts.primary : texts.secondary,
    labels: [sys, dia],
    alarm: alarms.nibpSysDia,
  };
  const meanLine: NibpLine = {
    text: sysFirst ? texts.secondary : texts.primary,
    labels: [mean],
    alarm: alarms.nibpMean,
  };
  return {
    kind: "nibp",
    primary: sysFirst ? pair : meanLine,
    secondary: sysFirst ? meanLine : pair,
    cuffSize: i18n.t("device.monitorB8.screen.nibpCuffSize"),
    bottom: bottomOf(nibp, settings, i18n),
  };
}
