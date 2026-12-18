import { monitorD3FactoryProfile } from "@openresus/protocol";

import { initialTraineeSettings } from "../machine/trainee-settings.js";
import { DEVICE_MENUS } from "../menus/device-menus.js";
import { NO_THERAPY_FACTS } from "../therapy/therapy-facts.js";
import { BLANK_SOFT_KEY } from "./soft-keys.js";

import type { MonitorD3Event } from "../machine/events.js";
import type { FieldValue, FocusTarget, TargetSource } from "./focus-target.js";
import type { InputView } from "./input-pipeline.js";
import type { SoftKeySlot, SoftKeySlots, SoftKeySource } from "./soft-keys.js";

/** A target whose selection shows the Not Implemented notice. */
export function noticeTarget(id: string, enabled = true): FocusTarget {
  return { id, enabled, select: { type: "notice.show" } };
}

/** An editable field with its values, the value in force and an apply event that sets the key volume of the settings. */
export function fieldTarget(
  id: string,
  values: readonly FieldValue[],
  current: FieldValue,
  enabled = true,
): FocusTarget {
  return {
    id,
    enabled,
    select: { type: "notice.show" },
    field: {
      values,
      current,
      apply: (value): MonitorD3Event => ({
        type: "category.set",
        category: value === "pediatric" ? "pediatric" : "adult",
      }),
    },
  };
}

/** Four targets in a row: `a`, `b`, a disabled `c` and `d`; the last one is an editable field. */
export const FOUR_TARGETS: readonly FocusTarget[] = [
  noticeTarget("a"),
  noticeTarget("b"),
  noticeTarget("c", false),
  fieldTarget("d", ["adult", "pediatric"], "adult"),
];

/** A target source that always gives the same list. */
export function fixedTargets(targets: readonly FocusTarget[]): TargetSource {
  return () => targets;
}

/** A soft key with a label whose press shows the notice. */
export const NOTICE_SOFT_KEY: SoftKeySlot = {
  labelKey: "device.monitorD3.frontPanel.soft1",
  event: { type: "notice.show" },
};

/** A soft-key source with the same three slots in every state. */
export function fixedSoftKeys(slots: SoftKeySlots): SoftKeySource {
  return () => slots;
}

/** Three slots that all show the notice. */
export const ALL_NOTICE_SOFT_KEYS: SoftKeySlots = [
  NOTICE_SOFT_KEY,
  NOTICE_SOFT_KEY,
  NOTICE_SOFT_KEY,
];

/** Three blank slots. */
export const BLANK_SLOTS: SoftKeySlots = [BLANK_SOFT_KEY, BLANK_SOFT_KEY, BLANK_SOFT_KEY];

/** A view of the pipeline for a unit test: monitor mode, no focus, no edit, no target and blank slots. */
export function viewOf(fields: Partial<InputView> = {}): InputView {
  return {
    mode: "monitor",
    focus: undefined,
    edit: undefined,
    targets: [],
    softKeys: BLANK_SLOTS,
    panel: undefined,
    dialog: undefined,
    menus: DEVICE_MENUS,
    view: {
      mode: fields.mode ?? "monitor",
      settings: initialTraineeSettings(monitorD3FactoryProfile),
      profile: monitorD3FactoryProfile,
      dialog: undefined,
      nibpMeasuring: false,
      alarmsRunning: true,
      alarmsOff: false,
      therapy: NO_THERAPY_FACTS,
      pacer: undefined,
    },
    homeId: undefined,
    password: "0000",
    ...fields,
  };
}
