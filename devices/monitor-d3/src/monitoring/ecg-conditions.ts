import { electrodesOffOf, isPadsValid, isChoiceValid, leadOffMessageOf } from "./ecg-leads.js";

import type { EcgSourceInput, LeadOffMessage } from "./ecg-leads.js";
import type { EcgSettings } from "./ecg-settings.js";

/** The ECG conditions the alarm system raises (D3-ECG-060 to D3-ECG-063): this module only detects them. */
export interface EcgConditions {
  /** The lead-off message that is active, or `undefined` for none (D3-ECG-060 to D3-ECG-062). */
  readonly leadOff: LeadOffMessage | undefined;
  /** `Pads/Paddles Off` is active (D3-ECG-063). */
  readonly padsOff: boolean;
}

/**
 * The lead-off and pads-off conditions (D3-ECG-060 to D3-ECG-064). Lead off is active while ECG1 is
 * a cable lead and either it is not valid or an electrode of the set in use is off (also when no
 * cable has been connected since switch-on); the text is chosen by D3-ECG-061. Pads off is active
 * while ECG1 is `Pads` and not valid. Both end in the frame the source is valid again (D3-ECG-064),
 * because they are a function of the sources.
 *
 * @param sources - The cable, the pads and the pads cable.
 * @param settings - The ECG settings in force.
 * @returns The two conditions.
 */
export function ecgConditionsOf(sources: EcgSourceInput, settings: EcgSettings): EcgConditions {
  if (settings.ecg1 === "pads") {
    return { leadOff: undefined, padsOff: !isPadsValid(sources) };
  }
  const off = electrodesOffOf(sources.leads, settings.leadSet);
  const active = off.length > 0 || !isChoiceValid(settings.ecg1, sources);
  return { leadOff: active ? leadOffMessageOf(off) : undefined, padsOff: false };
}
