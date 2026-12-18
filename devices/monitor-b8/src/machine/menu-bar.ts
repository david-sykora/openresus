import type { TranslationKey } from "@openresus/i18n";

import { entryOf } from "../lookup.js";
import { KEY_SPECS, keyBox } from "../screen/menu-bar-layout.js";

import type { AlarmSignals } from "../alarm/alarm-signals.js";
import type { NibpSignals } from "../nibp/nibp-signals.js";
import type { ScreenBox } from "../screen/layout.js";
import type { KeyFill, KeySpec, MenuKeyId } from "../screen/menu-bar-layout.js";
import type { SelectionEvent } from "./events.js";

/** What the audio pause key reads of the alarm system (B8-ALM-106). */
type PauseKeySignal = Pick<AlarmSignals, "audioPauseKeyYellow">;

/** A key as the menu bar draws it (B8-SCR-049 to B8-SCR-066). */
export interface MenuKeyView {
  readonly id: MenuKeyId;
  readonly box: ScreenBox;
  /** The fill token (B8-SCR-064); the active and alarm fills while the key's function runs. */
  readonly fill: KeyFill;
  /** The label with `\n` for the line break; `undefined` for a key that shows an icon. */
  readonly labelKey: TranslationKey | undefined;
  /** The icon of the key that has one (B8-SCR-049, B8-SCR-061). */
  readonly icon: "house" | "bell" | undefined;
}

const LABELS: Readonly<Record<MenuKeyId, TranslationKey | undefined>> = {
  home: undefined,
  alarmsSetup: "device.monitorB8.menuBar.alarmsSetup",
  monitorSetup: "device.monitorB8.menuBar.monitorSetup",
  procedures: "device.monitorB8.menuBar.procedures",
  dataPages: "device.monitorB8.menuBar.dataPages",
  trends: "device.monitorB8.menuBar.trends",
  printWaveforms: "device.monitorB8.menuBar.printWaveforms",
  freezeSnapshot: "device.monitorB8.menuBar.freezeSnapshot",
  nibpStart: "device.monitorB8.menuBar.nibpStart",
  nibpAuto: "device.monitorB8.menuBar.nibpAutoStart",
  zeroAll: "device.monitorB8.menuBar.zeroAll",
  audioPause: undefined,
};

/** A key of the group `quickKey` whose function can run: `quickKeyActive` and its other label while it does (B8-SCR-065). */
function quickKeyView(
  base: MenuKeyView,
  running: boolean,
  idle: TranslationKey,
  active: TranslationKey,
): MenuKeyView {
  return running
    ? { ...base, fill: "quickKeyActive", labelKey: active }
    : { ...base, labelKey: idle };
}

function viewOf(spec: KeySpec, nibp: NibpSignals, alarm: PauseKeySignal): MenuKeyView {
  const base: MenuKeyView = {
    id: spec.id,
    box: keyBox(spec),
    fill: spec.fill,
    labelKey: entryOf(LABELS, spec.id),
    icon: undefined,
  };
  if (spec.id === "home") {
    return { ...base, icon: "house" };
  }
  if (spec.id === "audioPause") {
    return {
      ...base,
      fill: alarm.audioPauseKeyYellow ? "audioKeyAlarm" : "audioKeyIdle",
      icon: "bell",
    };
  }
  if (spec.id === "nibpStart") {
    return quickKeyView(
      base,
      nibp.measuring,
      "device.monitorB8.menuBar.nibpStart",
      "device.monitorB8.menuBar.nibpCancel",
    );
  }
  if (spec.id === "nibpAuto") {
    return quickKeyView(
      base,
      nibp.cycling,
      "device.monitorB8.menuBar.nibpAutoStart",
      "device.monitorB8.menuBar.nibpAutoStop",
    );
  }
  return base;
}

/**
 * The keys of the menu bar as they are drawn: the NIBP labels and fills follow the NIBP state in the
 * frame it changes (B8-SCR-065) and the audio pause key follows the alarm state (B8-SCR-066).
 *
 * @param nibp - Whether a measurement runs and cycling is on.
 * @param alarm - The alarm signals.
 * @returns The twelve keys, left to right.
 */
export function menuKeysOf(nibp: NibpSignals, alarm: PauseKeySignal): readonly MenuKeyView[] {
  return KEY_SPECS.map((spec) => viewOf(spec, nibp, alarm));
}

/** The function of every key: the event its release raises (B8-SCR-049 to B8-SCR-061, B8-OPT-010 to B8-OPT-014, B8-OPT-017). */
export const KEY_EVENTS: Readonly<Record<MenuKeyId, SelectionEvent>> = {
  home: { type: "key.home" },
  alarmsSetup: { type: "panel.open", menu: "alarmsSetup" },
  monitorSetup: { type: "panel.open", menu: "monitorSetup" },
  procedures: { type: "panel.open", menu: "procedures" },
  dataPages: { type: "notice.show" },
  trends: { type: "notice.show" },
  printWaveforms: { type: "notice.show" },
  freezeSnapshot: { type: "notice.show" },
  nibpStart: { type: "nibp.startKey" },
  nibpAuto: { type: "nibp.autoKey" },
  zeroAll: { type: "notice.show" },
  audioPause: { type: "audio.pauseKey" },
};
