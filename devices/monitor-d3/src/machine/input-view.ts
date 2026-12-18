import type { MonitorD3Mode } from "@openresus/protocol";

import { homeIdOf } from "../cursor/cursor-targets.js";
import { isMeasuring } from "../nibp/nibp-model.js";
import { pacerFactsOfContext } from "./pacer-selectors.js";
import { therapyFactsOfContext } from "./therapy-selectors.js";

import type { TargetView } from "../input/focus-target.js";
import type { InputView } from "../input/input-pipeline.js";
import type { MachineContext } from "./context.js";

/**
 * What a target source and a soft-key source read of the machine.
 *
 * @param context - The context of the machine.
 * @param mode - The mode the device runs in.
 * @returns The view.
 */
export function targetViewOf(context: MachineContext, mode: MonitorD3Mode): TargetView {
  return {
    mode,
    settings: context.traineeSettings,
    profile: context.profile,
    dialog: context.dialog,
    nibpMeasuring: isMeasuring(context.nibp),
    alarmsRunning: context.alarms.running,
    alarmsOff: context.alarms.running && context.alarmState.name === "off",
    therapy: therapyFactsOfContext(context),
    pacer: pacerFactsOfContext(context),
  };
}

/**
 * What the input pipeline reads of the machine: the mode, the focus and the edit state, the focus
 * targets and the soft-key slots, built by the sources of the context.
 *
 * @param context - The context of the machine.
 * @param mode - The mode the device runs in.
 * @returns The view.
 */
export function inputViewOf(context: MachineContext, mode: MonitorD3Mode): InputView {
  const view = targetViewOf(context, mode);
  const targets = context.targets(view);
  const home = homeIdOf(mode);
  return {
    mode,
    focus: context.focus,
    edit: context.edit,
    targets,
    softKeys: context.softKeys(view),
    panel: context.panel,
    dialog: context.dialog,
    menus: context.menus,
    view,
    homeId: targets.some((target) => target.enabled && target.id === home) ? home : undefined,
    password: context.profile.manual.therapyPassword,
  };
}
