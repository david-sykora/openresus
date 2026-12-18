import type { Translator } from "@openresus/i18n";
import type { MonitorD3Mode } from "@openresus/protocol";

import { flashingOf } from "../alarm/alarm-flash.js";
import { alarmPresentationOf } from "../machine/alarm-view.js";
import {
  ecgBlockContentOf,
  ecgChannelOf,
  ecgPromptsOf,
  ecgSettingsOf,
} from "../machine/ecg-selectors.js";
import { softKeySlotsOf } from "../machine/input-selectors.js";
import {
  co2PromptsOf,
  co2SettingsOf,
  measuredContentOf,
  spo2SettingsOf,
} from "../machine/measurement-selectors.js";
import { nibpBlockViewOf } from "../machine/nibp-selectors.js";
import {
  batterySymbolOf,
  categoryOf,
  dateTimeTextOf,
  missionRuntimeMs,
  markShownOf,
  modeOf,
  rowOriginOf,
  wallTimeOf,
} from "../machine/selectors.js";
import { markNameKeyOf } from "../messages/event-names.js";
import { NO_MESSAGE_INPUTS, selectMessages } from "../messages/message-model.js";
import { messageText } from "../messages/message-text.js";
import { aedPromptKeysOf, manualPromptKeysOf } from "../messages/therapy-prompt.js";
import { plainText } from "../plain-text.js";
import { aedWindowOf } from "./aed-window-model.js";
import { alarmTopRowOf } from "./alarm-top-row.js";
import { flashHideOf } from "./block-flash.js";
import { blockViewOf } from "./block-model.js";
import { formatRuntime, formatTimeOfDay } from "./date-time.js";
import { manualWindowOf } from "./manual-window-model.js";
import { layoutOf } from "./mode-layout.js";
import { VoiceVolumeGlyph } from "./VoiceVolumeGlyph.js";
import { monitorWavesOf, rowViewsOf } from "./wave-rows.js";

import type { LabelledSoftKey, SoftKeySlot } from "../input/soft-keys.js";
import type { MachineSnapshot } from "../machine/selectors.js";
import type { EventMark, PromptAreaContent } from "../messages/prompt-area.js";
import type { AedWindowView } from "./aed-window-model.js";
import type { BlockView } from "./block-model.js";
import type { ManualWindowView } from "./manual-window-model.js";
import type { ScreenLayout } from "./mode-layout.js";
import type {
  BottomRowView,
  SoftLabelStyle,
  SoftLabelView,
  SoftLabelViews,
  TopRowView,
  WindowView,
} from "./screen-views.js";
import type { RowView } from "./wave-rows.js";

/**
 * The views of the main screen as pure functions of the machine state, the settings in force and
 * the clock (D3-SCR-005, UI-41): the main screen component memoises each of them and draws it.
 */

/** The mode of the screen: the mode of the machine, Monitor while the machine has none (a view of a state that does not draw the main screen). */
export function screenModeOf(snapshot: MachineSnapshot): MonitorD3Mode {
  return modeOf(snapshot) ?? "monitor";
}

/**
 * The layout of the main screen for the state (D3-SCR-013 to D3-SCR-019).
 *
 * @param snapshot - The state of the machine.
 * @param panelOpen - Whether a menu panel or a dialog is open.
 * @returns The layout.
 */
export function layoutFor(snapshot: MachineSnapshot, panelOpen: boolean): ScreenLayout {
  const { profile } = snapshot.context;
  return layoutOf({
    mode: screenModeOf(snapshot),
    monitorPara: profile.manual.monitorPara,
    wave2: monitorWavesOf(profile, ecgSettingsOf(snapshot).leadSet).wave2,
    panelOpen,
  });
}

/**
 * The waveform rows of the layout with their kinds and texts.
 *
 * @param snapshot - The state of the machine.
 * @param layout - The layout.
 * @param i18n - The translator of the screen language.
 * @returns The rows.
 */
export function rowsFor(
  snapshot: MachineSnapshot,
  layout: ScreenLayout,
  i18n: Translator,
): readonly RowView[] {
  const channel = ecgChannelOf(snapshot);
  return rowViewsOf(
    layout,
    snapshot.context.profile,
    {
      settings: ecgSettingsOf(snapshot),
      spo2: spo2SettingsOf(snapshot),
      co2: co2SettingsOf(snapshot),
      notchHz: snapshot.context.profile.ecg.notchHz,
      auto1: channel.auto1,
      auto2: channel.auto2,
    },
    i18n,
    (id) => rowOriginOf(snapshot, id),
  );
}

/**
 * The parameter blocks of the layout with their labels, units and limits.
 *
 * @param snapshot - The state of the machine.
 * @param layout - The layout.
 * @param i18n - The translator of the screen language.
 * @param nowMs - The session clock: the cuff pressure of `nibpBlock` is a function of it (D3-NBP-003).
 * @returns The blocks.
 */
export function blocksFor(
  snapshot: MachineSnapshot,
  layout: ScreenLayout,
  i18n: Translator,
  nowMs: number,
): readonly BlockView[] {
  const { profile } = snapshot.context;
  const category = categoryOf(snapshot);
  const ecg = ecgBlockContentOf(snapshot);
  const measured = measuredContentOf(snapshot);
  const nibp = nibpBlockViewOf(snapshot, nowMs);
  const alarms = snapshot.context.traineeSettings.alarms;
  const flashing = flashingOf(alarmPresentationOf(snapshot, nowMs));
  return layout.blocks.map((slot) =>
    blockViewOf(
      slot,
      profile,
      category,
      i18n,
      ecg,
      measured,
      nibp,
      alarms,
      flashHideOf(slot.id, flashing, nowMs),
    ),
  );
}

/**
 * The top row (D3-SCR-021 to D3-SCR-029): the category, the paced symbol, the date and time, the
 * alarm status symbol and the two alarm areas of the alarm presentation (D3-ALM-090 to D3-ALM-102)
 * and the battery.
 *
 * @param snapshot - The state of the machine.
 * @param nowMs - The session clock.
 * @param i18n - The translator of the screen language.
 * @returns The top row.
 */
export function topRowFor(snapshot: MachineSnapshot, nowMs: number, i18n: Translator): TopRowView {
  const alarms = alarmTopRowOf(snapshot, alarmPresentationOf(snapshot, nowMs), nowMs, i18n);
  return {
    category:
      categoryOf(snapshot) === "adult"
        ? i18n.t("device.monitorD3.screen.category.adult")
        : i18n.t("device.monitorD3.screen.category.pediatric"),
    paced: ecgSettingsOf(snapshot).paced,
    dateTime: dateTimeTextOf(snapshot, nowMs),
    alarmSymbol: alarms.symbol,
    phys: alarms.phys,
    tech: alarms.tech,
    battery: batterySymbolOf(snapshot),
  };
}

/**
 * The therapy window or the pacer window of the layout with the mode label (D3-SCR-047 to D3-SCR-049).
 *
 * @param layout - The layout.
 * @param mode - The mode of the screen.
 * @param i18n - The translator of the screen language.
 * @returns The window, or `undefined` in Monitor mode.
 */
export function windowFor(
  layout: ScreenLayout,
  mode: MonitorD3Mode,
  i18n: Translator,
): WindowView | undefined {
  const { window } = layout;
  if (window === undefined) {
    return undefined;
  }
  return {
    kind: window.kind,
    box: window.box,
    modeLabel:
      window.kind === "pacer"
        ? undefined
        : mode === "aed"
          ? i18n.t("device.monitorD3.screen.mode.aed")
          : i18n.t("device.monitorD3.screen.mode.manual"),
  };
}

/**
 * The Manual Defib window contents (07, 08): the therapy prompt is what the message model selects
 * while the therapy window is shown (D3-MSG-005, D3-MSG-017), the rest comes from the therapy state.
 *
 * @param snapshot - The state of the machine.
 * @param windowShown - The therapy window is drawn (no panel or dialog covers it, D3-SCR-019).
 * @param nowMs - The session clock.
 * @param i18n - The translator of the screen language.
 * @returns The contents, or `undefined` outside Manual Defib mode and while the window is hidden.
 */
export function manualWindowFor(
  snapshot: MachineSnapshot,
  windowShown: boolean,
  nowMs: number,
  i18n: Translator,
): ManualWindowView | undefined {
  if (!windowShown) {
    return undefined;
  }
  const { therapyPrompt } = selectMessages(
    snapshot,
    { ...NO_MESSAGE_INPUTS, therapy: manualPromptKeysOf(snapshot.context.therapy, nowMs) },
    nowMs,
  );
  return manualWindowOf(
    snapshot.context,
    therapyPrompt.map((item) => item.key),
    nowMs,
    i18n,
  );
}

/**
 * The AED window contents (06): the therapy prompt is what the message model selects while the
 * therapy window is shown (D3-MSG-005, D3-MSG-017), the rest comes from the therapy state.
 *
 * @param snapshot - The state of the machine.
 * @param windowShown - The therapy window is drawn (no panel or dialog covers it, D3-SCR-019).
 * @param nowMs - The session clock.
 * @param i18n - The translator of the screen language.
 * @returns The contents, or `undefined` outside AED mode and while the window is hidden.
 */
export function aedWindowFor(
  snapshot: MachineSnapshot,
  windowShown: boolean,
  nowMs: number,
  i18n: Translator,
): AedWindowView | undefined {
  if (!windowShown) {
    return undefined;
  }
  const { therapyPrompt } = selectMessages(
    snapshot,
    { ...NO_MESSAGE_INPUTS, therapy: aedPromptKeysOf(snapshot.context.therapy, nowMs) },
    nowMs,
  );
  return aedWindowOf(
    snapshot.context,
    therapyPrompt.map((item) => item.key),
    nowMs,
    i18n,
  );
}

/** The text of the prompt area for what the message model selected (D3-MSG-004). */
export function promptTextOf(
  content: PromptAreaContent | undefined,
  i18n: Translator,
): string | undefined {
  switch (content?.source) {
    case undefined:
      return undefined;
    case "notice":
      return messageText("notImplemented", i18n);
    case "mark":
      return content.mark.text;
    case "prompt":
      return messageText(content.prompt.key, i18n);
  }
}

/** The marked event as the prompt area shows it, `<name> <hh:mm:ss>` (D3-EVT-008), while the region `mark` holds it (D3-EVT-009). */
function eventMarkOf(snapshot: MachineSnapshot, i18n: Translator): EventMark | undefined {
  const mark = markShownOf(snapshot);
  return mark === undefined
    ? undefined
    : {
        text: `${plainText(i18n, markNameKeyOf(mark.key))} ${formatTimeOfDay(wallTimeOf(snapshot, mark.markedAt))}`,
        markedAt: mark.markedAt,
      };
}

/** The style of a labelled slot: `selected` for the focused answer of a dialog, `sync` for `Enter Sync` and `Exit Sync` (D3-SCR-055). */
function softStyleOf(slot: LabelledSoftKey): SoftLabelStyle {
  if (slot.selected === true) {
    return "selected";
  }
  return slot.sync === true ? "sync" : "default";
}

/** A soft-key label: the text of the slot's catalogue key in its style, or blank. */
function softLabelOf(slot: SoftKeySlot, i18n: Translator): SoftLabelView {
  if (slot.labelKey !== undefined && slot.icon !== undefined) {
    // D3-SCR-056, D3-AED-092: an icon label is the default style with its glyph; the label key is its accessible name.
    const { level } = slot.icon;
    return {
      kind: "icon",
      glyph: (props) => VoiceVolumeGlyph({ ...props, level }),
      name: plainText(i18n, slot.labelKey),
      picture: `${slot.icon.kind}-${level}`,
    };
  }
  return slot.labelKey === undefined
    ? { kind: "blank" }
    : {
        kind: "text",
        style: softStyleOf(slot),
        text: plainText(i18n, slot.labelKey),
      };
}

/**
 * The bottom row (D3-SCR-051 to D3-SCR-058): the runtime, the prompt text the message model selects
 * and the three soft-key labels.
 *
 * @param snapshot - The state of the machine.
 * @param nowMs - The session clock.
 * @param i18n - The translator of the screen language.
 * @returns The bottom row.
 */
export function bottomRowFor(
  snapshot: MachineSnapshot,
  nowMs: number,
  i18n: Translator,
): BottomRowView {
  const places = selectMessages(
    snapshot,
    {
      ...NO_MESSAGE_INPUTS,
      mark: eventMarkOf(snapshot, i18n),
      prompts: [...co2PromptsOf(snapshot), ...ecgPromptsOf(snapshot)],
    },
    nowMs,
  );
  const [first, second, third] = softKeySlotsOf(snapshot);
  const softLabels: SoftLabelViews = [
    softLabelOf(first, i18n),
    softLabelOf(second, i18n),
    softLabelOf(third, i18n),
  ];
  return {
    runtime: formatRuntime(missionRuntimeMs(snapshot, nowMs)),
    prompt: promptTextOf(places.promptArea, i18n),
    softLabels,
  };
}
