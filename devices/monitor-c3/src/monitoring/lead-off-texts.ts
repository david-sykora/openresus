import type { Attachments } from "@openresus/protocol";

import { electrodeName, offElectrodes } from "./ecg-leads.js";

import type { TechnicalKey } from "../messages/message-keys.js";

/** An electrode or cable text of the status/alarm line (C3-ECG-019). */
export interface LeadOffText {
  readonly key: TechnicalKey;
  /** The electrode letters of `ECG electrode <X> loose`; empty for the other texts. */
  readonly electrode: string;
}

/** Whether the cables delivered a valid lead in this mission; the texts are armed by it (C3-ECG-019, OQ-596). */
export interface CableHistory {
  /** The 4-pole cable delivered a valid limb lead. */
  readonly limbSeen: boolean;
  /** The 6-pole cable delivered a valid chest lead. */
  readonly chestSeen: boolean;
}

/** Each text appears this long after its condition starts (C3-ECG-019, OQ-587). */
export const LEAD_OFF_DELAY_MS = 1000;

/** The text for the electrodes that are off: one names its letters, more give the plural (C3-ECG-019). */
function electrodeTexts(attachments: Attachments, code: "code1" | "code2"): readonly LeadOffText[] {
  const names = offElectrodes(attachments.ecgLeads).flatMap((electrode) => {
    const name = electrodeName(electrode, code);
    return name === undefined ? [] : [name];
  });
  const [first, second] = names;
  if (first === undefined) {
    return [];
  }
  return second === undefined
    ? [{ key: "ecgElectrodeLoose", electrode: first }]
    : [{ key: "ecgElectrodesLoose", electrode: "" }];
}

/**
 * The texts the cables call for now. They are armed once the 4-pole cable has delivered a valid
 * limb lead: one electrode off gives `ECG electrode <X> loose`, two or more `ECG electrodes loose`;
 * when the lead set is `none` afterwards `ECG cable (4-pole) loose` replaces them; a limb lead set
 * after a valid chest lead adds `ECG cable (6-pole) loose` (C3-ECG-019, C3-ECG-030, EC10 to
 * EC14). Before a cable has delivered a valid ECG there is no text, only the no-signal lines
 * (OQ-596).
 *
 * @param attachments - What is attached to the patient.
 * @param history - Which cables delivered a valid lead in this mission.
 * @param code - The colour code of the electrode letters (C3-ECG-031).
 * @returns The texts, at most two.
 */
export function leadOffTextsOf(
  attachments: Attachments,
  history: CableHistory,
  code: "code1" | "code2",
): readonly LeadOffText[] {
  if (!history.limbSeen) {
    return [];
  }
  const { set } = attachments.ecgLeads;
  if (set === "none") {
    return [{ key: "ecgCable4Loose", electrode: "" }];
  }
  const cable6: readonly LeadOffText[] =
    history.chestSeen && set !== "twelveLead" ? [{ key: "ecgCable6Loose", electrode: "" }] : [];
  return [...electrodeTexts(attachments, code), ...cable6];
}

/**
 * Whether two texts are the same text.
 *
 * @param first - A text.
 * @param second - Another text.
 * @returns `true` for equal key and electrode letters.
 */
export function sameLeadOffText(first: LeadOffText, second: LeadOffText): boolean {
  return first.key === second.key && first.electrode === second.electrode;
}
