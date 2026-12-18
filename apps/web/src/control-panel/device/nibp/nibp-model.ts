import type { Translator } from "@openresus/i18n";
import { NIBP_FAILURE_KINDS, NibpFailureKindSchema } from "@openresus/protocol";
import type { MonitorNibpView, NibpFailureKind } from "@openresus/protocol";

import type { SelectOption } from "../../../ui/Select.js";

/** The value of the "No" option of the arm select: no failure is armed. */
export const NO_FAILURE_VALUE = "none";

/** The kind "Fail now" starts with when no failure is armed. */
export const DEFAULT_FAIL_NOW_KIND: NibpFailureKind = "weakPulse";

/** The text of a failure kind in the arm select and in the "Fail now" dialog (NX-01). */
export function nibpKindLabel(t: Translator["t"], kind: NibpFailureKind): string {
  switch (kind) {
    case "weakPulse":
      return t("controlPanel.device.nibpGroup.kind.weakPulse");
    case "motion":
      return t("controlPanel.device.nibpGroup.kind.motion");
    case "timeOut":
      return t("controlPanel.device.nibpGroup.kind.timeOut");
    case "overpressure":
      return t("controlPanel.device.nibpGroup.kind.overpressure");
    case "airLeak":
      return t("controlPanel.device.nibpGroup.kind.airLeak");
    default: {
      const unexpected: never = kind;
      return unexpected;
    }
  }
}

/** The options of the arm select: "No", then the five kinds in the order of the protocol (NX-01). */
export function armOptions(t: Translator["t"]): readonly SelectOption[] {
  return [
    { value: NO_FAILURE_VALUE, label: t("controlPanel.device.nibpGroup.none") },
    ...NIBP_FAILURE_KINDS.map((kind) => ({ value: kind, label: nibpKindLabel(t, kind) })),
  ];
}

/** The options of the kind select of the "Fail now" dialog: the five kinds, without "No" (NX-01). */
export function failNowOptions(t: Translator["t"]): readonly SelectOption[] {
  return NIBP_FAILURE_KINDS.map((kind) => ({ value: kind, label: nibpKindLabel(t, kind) }));
}

/** The value the arm select shows for an armed kind, or "No" (NX-01). */
export function armValueOf(armed: NibpFailureKind | undefined): string {
  return armed ?? NO_FAILURE_VALUE;
}

/**
 * Reads the value of the arm select: a kind, `null` for "No", `undefined` for anything else.
 *
 * @param value - The value of the chosen option.
 */
export function parseArmValue(value: string): NibpFailureKind | null | undefined {
  if (value === NO_FAILURE_VALUE) {
    return null;
  }
  const kind = NibpFailureKindSchema.safeParse(value);
  return kind.success ? kind.data : undefined;
}

/**
 * Reads the value of the kind select of the dialog: a kind, or `undefined` for anything else.
 *
 * @param value - The value of the chosen option.
 */
export function parseFailNowValue(value: string): NibpFailureKind | undefined {
  const kind = NibpFailureKindSchema.safeParse(value);
  return kind.success ? kind.data : undefined;
}

/** The kind the "Fail now" dialog preselects: the armed one, else "Weak pulse". */
export function preselectedFailNowKind(armed: NibpFailureKind | undefined): NibpFailureKind {
  return armed ?? DEFAULT_FAIL_NOW_KIND;
}

/** What the group says about the module: the measurement and the interval (NX-01). */
export interface NibpLines {
  /** A measurement is running ("Measuring…"). */
  readonly measuring: boolean;
  /** The interval in minutes, `undefined` when Off or not reported. */
  readonly intervalMin: number | undefined;
}

/**
 * The lines of the group from the NIBP part of the status; none while the status has no NIBP part
 * (the device is off or has not reported) or the interval is Off.
 *
 * @param nibp - `nibp` of the status view.
 */
export function nibpLines(nibp: MonitorNibpView | undefined): NibpLines {
  return { measuring: nibp?.measuring === true, intervalMin: nibp?.intervalMin ?? undefined };
}
