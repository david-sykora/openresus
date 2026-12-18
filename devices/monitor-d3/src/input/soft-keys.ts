import type { TranslationKey } from "@openresus/i18n";

import { isPausable } from "../aed/aed-model.js";
import { entryOf } from "../lookup.js";

import type { DialogState } from "../dialogs/dialog-types.js";
import type { MonitorD3Event, SoftKeyId } from "../machine/events.js";
import type { TraineeSettings } from "../machine/trainee-settings.js";
import type { PacerFacts } from "../pacer/pacer-facts.js";
import type { VolumeLevel } from "../sound/gain.js";
import type { TherapyFacts } from "../therapy/therapy-facts.js";
import type { TargetView } from "./focus-target.js";

/** A soft key with a label above it: pressing it raises the event of its function (D3-CTL-022). */
export interface LabelledSoftKey {
  /** The catalogue key of the label (the `softkey.` family of the owner chapter). */
  readonly labelKey: TranslationKey;
  /** The event the soft key raises. */
  readonly event: MonitorD3Event;
  /** The focused answer of a dialog is drawn in the `selected` style (D3-SCR-081). */
  readonly selected?: boolean;
  /** `Enter Sync` and `Exit Sync` are drawn in the `sync` style (D3-SCR-055). */
  readonly sync?: boolean;
  /** The key is an icon label: `labelKey` is its accessible name (D3-SCR-056). */
  readonly icon?: VoiceVolumeIcon;
}

/** The voice-volume key draws a speaker symbol with a three-step ramp instead of a text (D3-AED-092, D3-SCR-056). */
export interface VoiceVolumeIcon {
  readonly kind: "voiceVolume";
  /** The volume whose steps are filled: `low` one, `med` two, `high` three. */
  readonly level: VolumeLevel;
}

/** A soft key with a blank label: it is inactive (D3-CTL-022). */
export interface BlankSoftKey {
  readonly labelKey: undefined;
}

/** What one soft-key slot holds. */
export type SoftKeySlot = LabelledSoftKey | BlankSoftKey;

/** The three slots, left to right: `soft1`, `soft2`, `soft3`. */
export type SoftKeySlots = readonly [SoftKeySlot, SoftKeySlot, SoftKeySlot];

/**
 * Builds the three slots from what the machine shows (D3-CTL-022).
 */
export type SoftKeySource = (view: TargetView) => SoftKeySlots;

/** A blank slot. */
export const BLANK_SOFT_KEY: BlankSoftKey = { labelKey: undefined };

/** A soft-key source with every slot blank, for tests. */
export const BLANK_SOFT_KEYS: SoftKeySource = () => [
  BLANK_SOFT_KEY,
  BLANK_SOFT_KEY,
  BLANK_SOFT_KEY,
];

/**
 * The slot of one soft key.
 *
 * @param slots - The three slots.
 * @param key - The soft key.
 * @returns Its slot.
 */
export function slotOf(slots: SoftKeySlots, key: SoftKeyId): SoftKeySlot {
  switch (key) {
    case "soft1":
      return slots[0];
    case "soft2":
      return slots[1];
    case "soft3":
      return slots[2];
  }
}

/** `soft3` while the alarm state offers `Alarm Reset` (D3-ALM-160). */
const ALARM_RESET_SOFT_KEY: LabelledSoftKey = {
  labelKey: "device.monitorD3.softkey.alarmReset",
  event: { type: "alarm.resetPressed" },
};

/** The labelled soft key of a Monitor-mode slot: `Freeze` and `Trends` show the Not Implemented notice (D3-SCR-057, 11). */
function noticeKey(labelKey: TranslationKey): LabelledSoftKey {
  return { labelKey, event: { type: "notice.show" } };
}

/**
 * The soft-key slots of Manual Defib mode (D3-MAN-056, D3-MAN-058, the soft-key table of 07):
 * `soft1` `Disarm` while a charge is filling or stored, `soft2` `Enter Sync` or `Exit Sync` in the
 * `sync` style, `soft3` `Alarm Reset` while the alarm state offers it.
 *
 * @param therapy - What the therapy shows.
 * @returns The three slots.
 */
export function manualSoftKeys(therapy: TherapyFacts): SoftKeySlots {
  return [
    therapy.chargeHeld
      ? { labelKey: "device.monitorD3.softkey.disarm", event: { type: "therapy.disarm" } }
      : BLANK_SOFT_KEY,
    therapy.syncOn
      ? { labelKey: "device.monitorD3.softkey.exitSync", event: { type: "sync.exit" }, sync: true }
      : {
          labelKey: "device.monitorD3.softkey.enterSync",
          event: { type: "sync.enter" },
          sync: true,
        },
    therapy.alarmReset ? ALARM_RESET_SOFT_KEY : BLANK_SOFT_KEY,
  ];
}

/**
 * The soft-key slots of Pacer mode (D3-PAC-026, D3-PAC-027, D3-PAC-030, "Soft keys per state" of
 * 09): while pacing `soft1` `Stop Pacing` and `soft2` `4:1`; stopped with every start condition met
 * `soft1` `Start Pacing`; stopped with one missing both are blank. `soft3` reads `Alarm Reset`
 * while the alarm state offers it.
 *
 * @param pacer - What the pacer shows; `undefined` outside Pacer mode gives blank slots.
 * @returns The three slots.
 */
export function pacerSoftKeys(pacer: PacerFacts | undefined): SoftKeySlots {
  if (pacer === undefined) {
    return [BLANK_SOFT_KEY, BLANK_SOFT_KEY, BLANK_SOFT_KEY];
  }
  const alarmReset: SoftKeySlot = pacer.alarmReset ? ALARM_RESET_SOFT_KEY : BLANK_SOFT_KEY;
  if (pacer.running) {
    return [
      { labelKey: "device.monitorD3.softkey.stopPacing", event: { type: "pacer.stop" } },
      { labelKey: "device.monitorD3.softkey.fourToOne", event: { type: "pacer.fourToOne" } },
      alarmReset,
    ];
  }
  return [
    pacer.canStart
      ? { labelKey: "device.monitorD3.softkey.startPacing", event: { type: "pacer.start" } }
      : BLANK_SOFT_KEY,
    BLANK_SOFT_KEY,
    alarmReset,
  ];
}

/** The voice volume after a press of the voice-volume key: `Low` to `Med` to `High` to `Low` (D3-AED-093). */
const NEXT_VOICE_VOLUME: Readonly<Record<VolumeLevel, VolumeLevel>> = {
  low: "med",
  med: "high",
  high: "low",
};

/**
 * The soft-key slots of the AED mode (D3-AED-090 to D3-AED-093, the table "Soft keys per state" of
 * 06): `soft1` `Pause for CPR` in the analysis, charge, shock and no-shock states, `Resume
 * Analyzing` in the CPR status and blank otherwise; `soft2` `High Contrast` or `Full Color`;
 * `soft3` the voice-volume key.
 *
 * @param therapy - What the therapy shows.
 * @param settings - The trainee settings in force.
 * @returns The three slots.
 */
export function aedSoftKeys(therapy: TherapyFacts, settings: TraineeSettings): SoftKeySlots {
  const { aedPhase } = therapy;
  const first: SoftKeySlot =
    aedPhase === "cpr"
      ? {
          labelKey: "device.monitorD3.softkey.resumeAnalyzing",
          event: { type: "aed.resumeAnalyzing" },
        }
      : aedPhase !== undefined && isPausable(aedPhase)
        ? { labelKey: "device.monitorD3.softkey.pauseForCpr", event: { type: "aed.pauseForCpr" } }
        : BLANK_SOFT_KEY;
  return [
    first,
    {
      labelKey: settings.highContrast
        ? "device.monitorD3.softkey.fullColor"
        : "device.monitorD3.softkey.highContrast",
      event: {
        type: "trainee.settingsChanged",
        settings: { ...settings, highContrast: !settings.highContrast },
      },
    },
    {
      labelKey: "device.monitorD3.softkey.voiceVolume",
      event: {
        type: "trainee.settingsChanged",
        settings: { ...settings, voiceVolume: entryOf(NEXT_VOICE_VOLUME, settings.voiceVolume) },
      },
      icon: { kind: "voiceVolume", level: settings.voiceVolume },
    },
  ];
}

/**
 * The soft-key slots while a dialog is open (D3-SCR-081, D3-PWR-071): an answer dialog labels the
 * slots of its answers and draws the focused one `selected`; the password dialog leaves them blank
 * (its answers are buttons); the sync source dialog likewise (D3-SYN-021).
 *
 * @param dialog - The open dialog.
 * @returns The three slots.
 */
export function dialogSoftKeys(dialog: DialogState): SoftKeySlots {
  if (dialog.kind !== "answers") {
    return [BLANK_SOFT_KEY, BLANK_SOFT_KEY, BLANK_SOFT_KEY];
  }
  const slotAt = (index: 0 | 1 | 2): SoftKeySlot => {
    const position = dialog.answers.findIndex((answer) => answer.slot === index);
    const answer = dialog.answers.at(position);
    return position < 0 || answer === undefined
      ? BLANK_SOFT_KEY
      : { labelKey: answer.labelKey, event: answer.event, selected: position === dialog.focus };
  };
  return [slotAt(0), slotAt(1), slotAt(2)];
}

/**
 * The soft-key source of the running device (D3-SCR-057, D3-CTL-022): Monitor mode labels `softLabel1`
 * `Freeze` and `softLabel2` `Trends`, both the Not Implemented notice, and `softLabel3` `Alarm
 * Reset` while the alarm state offers it; the other modes have their own sources. The depleted
 * battery dialog takes no input and every control acts as without it (D3-PWR-046), so the labels and
 * their effect stay while it is open. A dialog sets its own slots.
 *
 * @param view - The mode, the settings in force and the dialog.
 * @returns The three slots.
 */
export const DEVICE_SOFT_KEYS: SoftKeySource = (view) => {
  if (view.dialog !== undefined) {
    return dialogSoftKeys(view.dialog);
  }
  if (view.mode === "manual") {
    return manualSoftKeys(view.therapy);
  }
  if (view.mode === "aed") {
    return aedSoftKeys(view.therapy, view.settings);
  }
  if (view.mode === "pacer") {
    return pacerSoftKeys(view.pacer);
  }
  return [
    noticeKey("device.monitorD3.softkey.freeze"),
    noticeKey("device.monitorD3.softkey.trends"),
    view.therapy.alarmReset ? ALARM_RESET_SOFT_KEY : BLANK_SOFT_KEY,
  ];
};
