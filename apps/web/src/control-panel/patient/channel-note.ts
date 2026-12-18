import type { Translator } from "@openresus/i18n";

/** What the note under the value of a channel is (MX-42), in the order the rules are tried. */
export type NoteKind =
  "byRhythm" | "notMeasurable" | "sensorOff" | "draft" | "forced" | "trend" | "range" | "unit";

/** How the note is drawn: the plain muted line, the warn colour, or the danger colour (and always words, UI-32). */
export type NoteTone = "muted" | "warn" | "danger";

/** The note under the value of a channel. */
export interface ChannelNote {
  readonly kind: NoteKind;
  readonly text: string;
  readonly tone: NoteTone;
}

/** What decides the note of a channel; the texts that depend on the channel are made by the caller. */
export interface NoteInputs {
  readonly t: Translator["t"];
  /** The heart rate follows the rhythm (asystole, ventricular fibrillation): "by rhythm". */
  readonly byRhythm: boolean;
  /** The channel has a value; without one (no pulse) it says "not measurable". */
  readonly measurable: boolean;
  /** The sensor of the channel is off: the monitor shows nothing of it, "monitor shows nothing" (MX-62). */
  readonly sensorOff: boolean;
  /** The line "now 100" of a channel with an unsent draft (MX-55); `undefined` without one. */
  readonly draft: string | undefined;
  /** The measurement of SpO2 and the pressure is forced. */
  readonly forced: boolean;
  /** The line of a running trend, "→ 120 in 0:42"; `undefined` when no trend runs. */
  readonly trend: string | undefined;
  /** The warning of a value outside the range of the rhythm; `undefined` inside it and for the other channels. */
  readonly range: string | undefined;
  /** The line that stands when nothing else applies: the unit, for the pressure with the mean. */
  readonly unit: string;
}

/**
 * Chooses the one note of a channel, the first rule that applies (MX-42): the rate follows the
 * rhythm ("by rhythm"), no value ("not measurable", danger), a sensor that is off ("monitor shows
 * nothing", MX-62; the two notes before it say the channel cannot be operated, this one says only
 * what the monitor shows, so it comes right after them), an unsent draft ("now 100", warn, MX-55),
 * a forced measurement ("forced"), a running trend ("→ … in m:ss", warn), a value outside the range
 * of the rhythm ("above the rhythm range (max 100)", warn), else the unit.
 *
 * @param inputs - What the rules read.
 */
export function chooseNote(inputs: NoteInputs): ChannelNote {
  const { t } = inputs;
  if (inputs.byRhythm) {
    return { kind: "byRhythm", text: t("controlPanel.patient.byRhythm"), tone: "muted" };
  }
  if (!inputs.measurable) {
    return {
      kind: "notMeasurable",
      text: t("controlPanel.patient.notMeasurable"),
      tone: "danger",
    };
  }
  if (inputs.sensorOff) {
    return { kind: "sensorOff", text: t("controlPanel.patient.sensorOff"), tone: "muted" };
  }
  if (inputs.draft !== undefined) {
    return { kind: "draft", text: inputs.draft, tone: "warn" };
  }
  if (inputs.forced) {
    return { kind: "forced", text: t("controlPanel.patient.forced"), tone: "muted" };
  }
  if (inputs.trend !== undefined) {
    return { kind: "trend", text: inputs.trend, tone: "warn" };
  }
  if (inputs.range !== undefined) {
    return { kind: "range", text: inputs.range, tone: "warn" };
  }
  return { kind: "unit", text: inputs.unit, tone: "muted" };
}
