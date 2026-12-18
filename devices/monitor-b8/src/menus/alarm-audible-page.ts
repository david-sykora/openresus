import type { TranslationKey } from "@openresus/i18n";

import { AUDIO_OFF_GROUPS } from "../alarm/audio-off-groups.js";
import { entryOf } from "../lookup.js";
import {
  LIGHT_ID,
  LIGHT_STEPS,
  VOLUME_HIGH_MEDIUM_ID,
  VOLUME_LOW_ID,
  VOLUME_STEPS,
} from "./alarm-controls.js";
import {
  AUDIO_GROUP_X,
  AUDIO_HEADING,
  AUDIO_KEYS_X,
  AUDIO_RADIO_FIRST_ROW,
  AUDIO_TEXT_SIZE,
  LIGHT_LABEL_GAP_PX,
  LIGHT_ROW,
  VOLUME_HEADING,
  VOLUME_HIGH_MEDIUM,
  VOLUME_LOW,
  VOLUME_X,
  rowOfTop,
  textPlace,
} from "./alarm-geometry.js";
import { buttonControl, choiceControl, radioControl, tabOf } from "./controls.js";
import { textControl } from "./display-controls.js";
import { plainChoices } from "./menu-values.js";

import type { AudioOffGroup } from "../alarm/audio-off-groups.js";
import type { VolumeBlockPlace } from "./alarm-geometry.js";
import type { ChoiceText, ControlDefinition, TabDefinition } from "./menu-definition.js";

/**
 * The `Audible & Visual` tab of `Alarms Setup` (B8-ALM-169 to B8-ALM-171, OQ-1481): the two keys for
 * the pause and the activation, the radio group of the audio-off groups with its heading, the two
 * alarm volumes with their section labels, bells and speakers, and `Alarm Light %`.
 */

/** The id of the radio button of a group. */
export function audioRadioId(group: AudioOffGroup): string {
  return `audioOff.${group}`;
}

/** The label of each radio button (B8-ALM-150, B8-ALM-169): `None` of the setup editor, the others with the line break of the device. */
const RADIO_LABELS: Readonly<Record<AudioOffGroup, TranslationKey>> = {
  none: "device.monitorB8.setup.choice.none",
  apnea: "device.monitorB8.menu.choice.audioOffApnea",
  ecg: "device.monitorB8.menu.choice.audioOffEcg",
  apneaEcg: "device.monitorB8.menu.choice.audioOffApneaEcg",
  all: "device.monitorB8.menu.choice.audioOffAll",
};

/** The id of the radio group, the value id its buttons share (B8-ALM-150). */
const AUDIO_GROUP_ID = "audioOffGroup";

function radios(): readonly ControlDefinition[] {
  return AUDIO_OFF_GROUPS.map((group, option) =>
    radioControl(
      audioRadioId(group),
      { x: AUDIO_GROUP_X, row: AUDIO_RADIO_FIRST_ROW + option },
      entryOf(RADIO_LABELS, group),
      AUDIO_GROUP_ID,
      option,
    ),
  );
}

const VOLUME_CHOICES: readonly ChoiceText[] = plainChoices(VOLUME_STEPS);

/** The volume spinner of a priority and the text above its bell: the section label at its left edge and cap top (B8-ALM-169). */
function volumeBlock(
  id: string,
  block: VolumeBlockPlace,
  labelKey: TranslationKey,
  symbol: "bell" | "bellLow",
): readonly ControlDefinition[] {
  return [
    textControl(`${id}Label`, textPlace(block.labelLeft, block.labelCapTop), AUDIO_TEXT_SIZE, {
      labelKey,
    }),
    choiceControl(
      "volume",
      id,
      { x: VOLUME_X, row: rowOfTop(block.spinnerTop) },
      undefined,
      VOLUME_CHOICES,
      { symbol },
    ),
  ];
}

/**
 * The tab `Audible & Visual`.
 *
 * @returns The tab.
 */
export function audibleVisualTab(): TabDefinition {
  return tabOf("audibleVisual", "device.monitorB8.menu.tab.audibleVisual", [
    buttonControl(
      "activateAll",
      { x: AUDIO_KEYS_X, row: 0 },
      "device.monitorB8.menu.button.activateAllAudible",
      { chevron: false, outcome: { kind: "event", event: { type: "audio.activateAll" } } },
    ),
    buttonControl(
      "pauseAll5",
      { x: AUDIO_KEYS_X, row: 1 },
      "device.monitorB8.menu.button.pauseAll5",
      { chevron: false, outcome: { kind: "event", event: { type: "audio.pauseAll5" } } },
    ),
    textControl(
      "audioOffHeading",
      textPlace(AUDIO_HEADING.left, AUDIO_HEADING.capTop),
      AUDIO_TEXT_SIZE,
      { labelKey: "device.monitorB8.menu.field.audioOffHeading" },
    ),
    ...radios(),
    textControl(
      "volumeHeading",
      textPlace(VOLUME_HEADING.left, VOLUME_HEADING.capTop),
      AUDIO_TEXT_SIZE,
      { labelKey: "device.monitorB8.menu.field.volumeFor" },
    ),
    ...volumeBlock(
      VOLUME_HIGH_MEDIUM_ID,
      VOLUME_HIGH_MEDIUM,
      "device.monitorB8.menu.field.volumeHighMedium",
      "bell",
    ),
    ...volumeBlock(VOLUME_LOW_ID, VOLUME_LOW, "device.monitorB8.menu.field.volumeLow", "bellLow"),
    choiceControl(
      "spinner",
      LIGHT_ID,
      { x: VOLUME_X, row: LIGHT_ROW },
      "device.monitorB8.menu.field.alarmLight",
      plainChoices(LIGHT_STEPS),
      { labelGap: LIGHT_LABEL_GAP_PX },
    ),
  ]);
}
