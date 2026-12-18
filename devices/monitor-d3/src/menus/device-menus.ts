import { ALARM_SETUP_DEFINITION } from "./alarm-setup-menu.js";
import { ARRH_THRESHOLD_DEFINITION } from "./arrh-threshold-menu.js";
import { CO2_SETUP_DEFINITION, CO2_SETUP_KPA_DEFINITION } from "./co2-menu.js";
import { CO2_OTHERS_DEFINITION } from "./co2-others-menu.js";
import { ECG_OTHERS_DEFINITION } from "./ecg-others-menu.js";
import { ARRHYTHMIA_DEFINITION, ECG_SETUP_DEFINITION } from "./ecg-setup-menu.js";
import {
  MAIN_MENU_DEFINITION,
  OTHERS_MENU_DEFINITION,
  REVIEW_MENU_DEFINITION,
} from "./main-menu.js";
import { MARK_EVENT_DEFINITION } from "./mark-event-menu.js";
import { menuCatalogue } from "./menu-types.js";
import { NIBP_SETUP_DEFINITION, NIBP_SETUP_PED_DEFINITION } from "./nibp-menu.js";
import {
  PARA_ALARM_CO2_DEFINITION,
  PARA_ALARM_DEFINITION,
  PARA_ALARM_ECG_DEFINITION,
  PARA_ALARM_NIBP_DEFINITION,
  PARA_ALARM_PR_DEFINITION,
  PARA_ALARM_SPO2_DEFINITION,
} from "./para-alarm-menu.js";
import { SHELL_DEFINITIONS } from "./shell-menus.js";
import { PR_SETUP_DEFINITION, SPO2_SETUP_DEFINITION } from "./spo2-menu.js";

import type { MenuCatalogue } from "./menu-types.js";

/**
 * The menus of the running device: the main menu tree, `Mark Event`, the menus of the parameter
 * blocks and the alarm menus.
 */
export const DEVICE_MENUS: MenuCatalogue = menuCatalogue([
  MAIN_MENU_DEFINITION,
  REVIEW_MENU_DEFINITION,
  OTHERS_MENU_DEFINITION,
  MARK_EVENT_DEFINITION,
  ECG_SETUP_DEFINITION,
  ARRHYTHMIA_DEFINITION,
  ARRH_THRESHOLD_DEFINITION,
  ECG_OTHERS_DEFINITION,
  SPO2_SETUP_DEFINITION,
  PR_SETUP_DEFINITION,
  CO2_SETUP_DEFINITION,
  CO2_SETUP_KPA_DEFINITION,
  CO2_OTHERS_DEFINITION,
  NIBP_SETUP_DEFINITION,
  NIBP_SETUP_PED_DEFINITION,
  ALARM_SETUP_DEFINITION,
  PARA_ALARM_DEFINITION,
  PARA_ALARM_ECG_DEFINITION,
  PARA_ALARM_PR_DEFINITION,
  PARA_ALARM_SPO2_DEFINITION,
  PARA_ALARM_NIBP_DEFINITION,
  PARA_ALARM_CO2_DEFINITION,
  ...SHELL_DEFINITIONS,
]);
