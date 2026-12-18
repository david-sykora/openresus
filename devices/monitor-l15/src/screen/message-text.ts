import type {
  TranslateArguments,
  TranslationKey,
  TranslationParams,
  Translator,
} from "@openresus/i18n";

import { pacerModeText, pacerRateText } from "./pacer-text.js";

import type { ActiveMessage, MessageParams } from "../messages/index.js";

/**
 * The text of an active message (L15-MSG-004): the catalogue text of
 * `device.monitorL15.msg.<key>` with the placeholders filled from the message
 * parameters. Messages with placeholders are listed here with the parameters
 * their text needs; every other message is shown as it is.
 */

type MessageTranslator = (translator: Translator, params: MessageParams) => string;

/** The argument lists of `t` for the message keys that take no parameters. */
type PlainMessageArguments = Extract<
  TranslateArguments<TranslationParams>,
  readonly [`device.monitorL15.msg.${string}`]
>;

function param(params: MessageParams, name: string): string | number {
  return new Map(Object.entries(params)).get(name) ?? "";
}

/** The name of a CPR setting in the message `CPR: <setting> <ratio>` (L15-CPR-013). */
function cprSettingText(i18n: Translator, setting: string | number): string {
  switch (setting) {
    case "adultAirway":
      return i18n.t("device.monitorL15.msg.cprAdultAirway");
    case "youthNoAirway":
      return i18n.t("device.monitorL15.msg.cprYouthNoAirway");
    case "youthAirway":
      return i18n.t("device.monitorL15.msg.cprYouthAirway");
    default:
      return i18n.t("device.monitorL15.msg.cprAdultNoAirway");
  }
}

/** The messages with placeholders and how their parameters are named. */
const PARAMETRISED: ReadonlyMap<string, MessageTranslator> = new Map(
  Object.entries({
    alarmNoBreath: (i18n, p) =>
      i18n.t("device.monitorL15.msg.alarmNoBreath", { counter: param(p, "counter") }),
    availableEnergy: (i18n, p) =>
      i18n.t("device.monitorL15.msg.availableEnergy", { energy: param(p, "energy") }),
    batteryLow: (i18n, p) =>
      i18n.t("device.monitorL15.msg.batteryLow", { battery: param(p, "battery") }),
    cannotChargeBattery: (i18n, p) =>
      i18n.t("device.monitorL15.msg.cannotChargeBattery", { battery: param(p, "battery") }),
    chargingTo: (i18n, p) =>
      i18n.t("device.monitorL15.msg.chargingTo", { energy: param(p, "energy") }),
    connectingTo: (i18n, p) =>
      i18n.t("device.monitorL15.msg.connectingTo", { site: param(p, "site") }),
    cprRatio: (i18n, p) =>
      i18n.t("device.monitorL15.msg.cprRatio", {
        setting: cprSettingText(i18n, param(p, "setting")),
        ratio: param(p, "ratio"),
      }),
    energyValue: (i18n, p) =>
      i18n.t("device.monitorL15.msg.energyValue", { energy: param(p, "energy") }),
    leadOff: (i18n, p) => i18n.t("device.monitorL15.msg.leadOff", { label: param(p, "label") }),
    pacerLine: (i18n, p) =>
      i18n.t("device.monitorL15.msg.pacerLine", {
        mode: pacerModeText(i18n, param(p, "mode")),
        rate: pacerRateText(i18n, param(p, "rate"), param(p, "paused")),
        current: param(p, "current"),
      }),
    replaceBattery: (i18n, p) =>
      i18n.t("device.monitorL15.msg.replaceBattery", { battery: param(p, "battery") }),
    transmittedPercent: (i18n, p) =>
      i18n.t("device.monitorL15.msg.transmittedPercent", { percent: param(p, "percent") }),
    transmittingTo: (i18n, p) =>
      i18n.t("device.monitorL15.msg.transmittingTo", { site: param(p, "site") }),
  }),
);

function isPlainArguments(
  args: readonly [TranslationKey],
  key: string,
): args is PlainMessageArguments {
  return !PARAMETRISED.has(key) && args[0].startsWith("device.monitorL15.msg.");
}

/**
 * Translates an active message.
 *
 * @param translator - Translator of the session language.
 * @param message - The active message.
 * @returns The text with its placeholders filled; the key of a message that is not in the catalogue.
 */
export function messageText(translator: Translator, message: ActiveMessage): string {
  const parametrised = PARAMETRISED.get(message.key);
  if (parametrised !== undefined) {
    return parametrised(translator, message.params);
  }
  const args: readonly [TranslationKey] = [`device.monitorL15.msg.${message.key}`];
  return isPlainArguments(args, message.key) ? translator.t(...args) : args[0];
}
