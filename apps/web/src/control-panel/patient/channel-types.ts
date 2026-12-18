import type { Translator } from "@openresus/i18n";
import type { Attachments, PatientTrends, RhythmSummary, Vitals } from "@openresus/protocol";

import type { FaderTone } from "../../ui/Fader.js";
import type { Units } from "../shell/units-store.js";
import type { ChannelNote } from "./channel-note.js";
import type { ChannelKey, ChannelScale, FaderId } from "./channel-units.js";
import type { VitalTargets } from "./coalesced-vitals.js";
import type { VitalDrafts } from "./draft-model.js";
import type { ForceMeasurableMode } from "./force-measurable.js";
import type { VitalTone } from "./vital-tone.js";

/** The − and + of a channel or of one pressure line: their names and whether they can move (MX-41). */
export interface StepperModel {
  /** Accessible name of −, "Decrease HR". */
  readonly decreaseLabel: string;
  /** Accessible name of +, "Increase HR". */
  readonly increaseLabel: string;
  readonly canDecrease: boolean;
  readonly canIncrease: boolean;
}

/** One fader of a channel. */
export interface FaderModel {
  readonly id: FaderId;
  /** Accessible name of the slider, "<name> <unit>". */
  readonly label: string;
  /** The letter under a pressure fader, "S" or "D"; `undefined` for the single fader of a channel. */
  readonly endLabel: string | undefined;
  readonly scale: ChannelScale;
  /**
   * The value the fader stands at, in the unit of the panel, within the scale: the value of the last
   * snapshot (the patient's value now), or the held, dragged or drafted value that the panel shows
   * instead (MX-117, MX-119).
   */
  readonly value: number;
  /**
   * Where the running change of this fader ends, in the unit of the panel, within the scale: the marker
   * of the target (MX-117). `undefined` when no change runs, and for a fader that cannot be operated.
   */
  readonly target: number | undefined;
  /**
   * The fill and the handle glide from one snapshot to the next (MX-118): the value comes from the
   * snapshots, not from a drag, a key press, an entry, a hold or a draft.
   */
  readonly smooth: boolean;
  /** The value as a person says it, with its unit, and the target while a change runs, for `aria-valuetext` (MX-47, MX-117). */
  readonly valueText: string;
  readonly tone: FaderTone;
  /** The − and + of this fader; the phone draws one pair per pressure line. */
  readonly stepper: StepperModel;
}

/** What the desk draws for one channel (MX-40): everything but the texts of the screen is decided here. */
export interface ChannelModel {
  readonly key: ChannelKey;
  /** The name of the channel, "HR". */
  readonly name: string;
  readonly unit: string;
  /** Which vital colour the name has (the others have the text colour). */
  readonly nameTone: VitalTone;
  /** The value on one line: "98", "120/80", or a dash when there is none. */
  readonly valueText: string;
  /** Accessible name of the value button, "Enter HR, 100 /min" (MX-47). */
  readonly valueLabel: string;
  /** The value can be typed: the channel has a value and is operable (MX-42, MX-49). */
  readonly entryEnabled: boolean;
  /** The sensor the monitor reads the channel from is off: the value is grey and the note says so (MX-62). */
  readonly sensorOff: boolean;
  readonly note: ChannelNote;
  /** The channel has an unsent draft (MX-55): the frame, the value and the note say so. */
  readonly draft: boolean;
  /** "Force value" stands in place of − and + (MX-42). */
  readonly offerForce: boolean;
  /** The − and + of the channel; those of NIBP move both pressures. */
  readonly stepper: StepperModel;
  /** One fader, or "S" and "D" for NIBP. */
  readonly faders: readonly FaderModel[];
}

/** What the model of the six channels is made from. */
export interface ChannelInputs {
  readonly t: Translator["t"];
  readonly vitals: Vitals;
  /**
   * What the channels show instead of the snapshot: the values held locally until the session has
   * acknowledged them (CF-11), a value being dragged and the drafts (MX-54).
   */
  readonly targets: VitalTargets;
  /** The unsent drafts, which `targets` already contains (MX-55). */
  readonly drafts: VitalDrafts;
  readonly trends: PatientTrends | undefined;
  /** The session time, for the time left of a trend. */
  readonly nowMs: number;
  /**
   * The change time in force, 0 for "Immediate" (MX-43). A value that is held while a change of
   * more than 0 runs is the target of that change, so its marker stands there at once (MX-119).
   */
  readonly changeTimeMs: number;
  readonly rhythms: readonly RhythmSummary[];
  readonly rhythmId: string | undefined;
  readonly units: Units;
  /** What the offer of a forced measurement is (VO-03). */
  readonly force: ForceMeasurableMode;
  /** The panel is joined; without it every control is disabled (MX-49). */
  readonly enabled: boolean;
  /**
   * What is attached to the patient: a channel whose sensor is off keeps its controls, its value
   * turns grey and its note says "monitor shows nothing" (MX-62). `undefined` counts every sensor
   * as on.
   */
  readonly attachments?: Attachments | undefined;
}
