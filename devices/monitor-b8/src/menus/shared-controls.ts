import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { choiceControl } from "./controls.js";
import { changed, indexIn, plainChoices } from "./menu-values.js";

import type { ChoiceControl, ChoiceText, ValueChange, ValueOutcome } from "./menu-definition.js";
import type { NumberEntries } from "./menu-values.js";

/**
 * The settings of the `ECG` and the `SpO2` menus that both show (B8-SPO-022, B8-SPO-026): the beat
 * volume and source, the sweep speed and the source of the HR.
 */

type EcgSettings = MonitorB8SetupProfile["ecg"];

/** `Beat Volume` 0 to 10 (B8-ECG-030). */
export const BEAT_VOLUMES: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** The values of `Beat Source` in the order of the list (B8-ECG-031). */
export const BEAT_SOURCES: readonly EcgSettings["beatSource"][] = ["primaryHr", "ecg", "pleth"];

/** The values of `Hemo Sweep Speed` in mm/s (B8-ECG-014). */
export const HEMO_SWEEP_SPEEDS: readonly EcgSettings["hemoSweepSpeedMmPerS"][] = [
  6.25, 12.5, 25, 50,
];

/** The values of `Primary HR Source` (B8-ECG-024). */
export const PRIMARY_HR_SOURCES: readonly EcgSettings["primaryHrSource"][] = [
  "auto",
  "ecg",
  "pleth",
];

const BEAT_SOURCE_CHOICES: readonly ChoiceText[] = [
  { kind: "key", key: "device.monitorB8.menu.choice.primaryHr" },
  { kind: "key", key: "device.monitorB8.menu.choice.ecg" },
  { kind: "key", key: "device.monitorB8.menu.choice.pleth" },
];

const PRIMARY_HR_CHOICES: readonly ChoiceText[] = [
  { kind: "key", key: "device.monitorB8.menu.choice.auto" },
  { kind: "key", key: "device.monitorB8.menu.choice.ecg" },
  { kind: "key", key: "device.monitorB8.menu.choice.pleth" },
];

/** The text of a sweep speed in a list (B8-ECG-014, B8-CO2-007). */
export function speedText(speedMmPerS: number): string {
  return `${String(speedMmPerS)} mm/s`;
}

/** `Beat Volume` with the speakers (B8-ECG-051, B8-ECG-053). */
export function beatVolumeControl(x: number, row: number): ChoiceControl {
  return choiceControl(
    "volume",
    "beatVolume",
    { x, row },
    "device.monitorB8.menu.field.beatVolume",
    plainChoices(BEAT_VOLUMES),
  );
}

/** `Beat Source` with the heart at its right (B8-ECG-051). */
export function beatSourceControl(x: number, row: number): ChoiceControl {
  return choiceControl(
    "list",
    "beatSource",
    { x, row },
    "device.monitorB8.menu.field.beatSource",
    BEAT_SOURCE_CHOICES,
    { symbol: "heart" },
  );
}

/** `Hemo Sweep Speed` (B8-ECG-014, B8-ECG-052). */
export function hemoSweepControl(x: number, row: number): ChoiceControl {
  return choiceControl(
    "list",
    "hemoSweepSpeed",
    { x, row },
    "device.monitorB8.menu.field.hemoSweepSpeed",
    plainChoices(HEMO_SWEEP_SPEEDS.map(speedText)),
  );
}

/** `Primary HR Source` (B8-SPO-022). */
export function primaryHrSourceControl(x: number, row: number): ChoiceControl {
  return choiceControl(
    "list",
    "primaryHrSource",
    { x, row },
    "device.monitorB8.menu.field.primaryHrSource",
    PRIMARY_HR_CHOICES,
  );
}

/**
 * The values the shared controls show.
 *
 * @param settings - The settings in force.
 * @returns Control id and value pairs.
 */
export function sharedValues(settings: MonitorB8SetupProfile): NumberEntries {
  const { ecg } = settings;
  return [
    ["beatVolume", ecg.beatVolume],
    ["beatSource", indexIn(BEAT_SOURCES, ecg.beatSource)],
    ["hemoSweepSpeed", indexIn(HEMO_SWEEP_SPEEDS, ecg.hemoSweepSpeedMmPerS)],
    ["primaryHrSource", indexIn(PRIMARY_HR_SOURCES, ecg.primaryHrSource)],
  ];
}

function withEcg(
  settings: MonitorB8SetupProfile,
  ecg: Partial<EcgSettings>,
): MonitorB8SetupProfile {
  return { ...settings, ecg: { ...settings.ecg, ...ecg } };
}

/**
 * Applies a value of a shared control (B8-ECG-052, B8-ECG-053, B8-SPO-022): a choice applies at
 * once; `Beat Volume` also asks for the preview of B8-SND-014.
 *
 * @param settings - The settings in force.
 * @param change - The value that was set.
 * @returns The outcome, or `undefined` for a control that is not shared.
 */
export function applyShared(
  settings: MonitorB8SetupProfile,
  change: ValueChange,
): ValueOutcome | undefined {
  const { value } = change;
  switch (change.control) {
    case "beatVolume": {
      const volume = BEAT_VOLUMES.at(value);
      return volume === undefined
        ? undefined
        : {
            settings: withEcg(settings, { beatVolume: volume }),
            notice: false,
            beatVolume: volume,
            nibpVolume: undefined,
          };
    }
    case "beatSource": {
      const beatSource = BEAT_SOURCES.at(value);
      return beatSource === undefined ? undefined : changed(withEcg(settings, { beatSource }));
    }
    case "hemoSweepSpeed": {
      const hemoSweepSpeedMmPerS = HEMO_SWEEP_SPEEDS.at(value);
      return hemoSweepSpeedMmPerS === undefined
        ? undefined
        : changed(withEcg(settings, { hemoSweepSpeedMmPerS }));
    }
    case "primaryHrSource": {
      const primaryHrSource = PRIMARY_HR_SOURCES.at(value);
      return primaryHrSource === undefined
        ? undefined
        : changed(withEcg(settings, { primaryHrSource }));
    }
    default:
      return undefined;
  }
}
