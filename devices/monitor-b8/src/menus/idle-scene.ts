import { monitorB8FactoryProfile } from "@openresus/protocol";

import { FRESH_NIBP } from "../nibp/nibp-model.js";
import { nibpSignalsOf } from "../nibp/nibp-signals.js";
import { NO_ALARM_SCENE } from "./menu-values.js";

import type { MenuScene } from "./menu-definition.js";

/** The scene of a device that has nothing to show yet: no cable, the factory settings, nothing running. The menus that adapt to the scene start from it. */
export const IDLE_MENU_SCENE: MenuScene = {
  leadSet: "none",
  settings: monitorB8FactoryProfile,
  nibp: nibpSignalsOf(FRESH_NIBP),
  ...NO_ALARM_SCENE,
};
