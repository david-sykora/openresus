import { ALARM, WHILE, message, timed } from "./message-spec.js";

/** The CO2 and respiration rate messages (12-messages-and-sounds, "CO2 and respiration rate"). */
export const CO2_MESSAGES = [
  message(
    "co2Calibrating",
    "device.monitorB8.msg.co2Calibrating",
    ["param"],
    "status",
    timed(20000),
  ),
  message(
    "checkSampleLine",
    "device.monitorB8.msg.checkSampleLine",
    ["alarm", "param"],
    "tech",
    WHILE,
  ),
  message("apneaDeactivated", "device.monitorB8.msg.apneaDeactivated", ["param"], "status", WHILE),
  message("co2OverScale", "device.monitorB8.msg.co2OverScale", ["wave"], "status", WHILE),
  message("apneaCo2", "device.monitorB8.msg.apneaCo2", ["alarm"], "phys", ALARM),
  message("etco2High", "device.monitorB8.msg.etco2High", ["alarm"], "phys", ALARM),
  message("etco2Low", "device.monitorB8.msg.etco2Low", ["alarm"], "phys", ALARM),
  message("rrCo2High", "device.monitorB8.msg.rrCo2High", ["alarm"], "phys", ALARM),
  message("rrCo2Low", "device.monitorB8.msg.rrCo2Low", ["alarm"], "phys", ALARM),
] as const;

/** The temperature messages (12-messages-and-sounds, "Temperature"). */
export const TEMPERATURE_MESSAGES = [
  message("noTempSensor", "device.monitorB8.msg.noTempSensor", ["param"], "status", WHILE),
  message("t1High", "device.monitorB8.msg.t1High", ["alarm"], "phys", ALARM),
  message("t1Low", "device.monitorB8.msg.t1Low", ["alarm"], "phys", ALARM),
] as const;

/** The messages of the 12-lead view (12-messages-and-sounds, "12-lead analysis"). */
export const TWELVE_LEAD_MESSAGES = [
  message("l12CableOff", "device.monitorB8.msg.l12CableOff", ["lead12"], "status", WHILE),
  message("l12NoCable", "device.monitorB8.msg.l12NoCable", ["lead12"], "status", WHILE),
  message("l12VLeadsOff", "device.monitorB8.msg.l12VLeadsOff", ["lead12"], "status", WHILE),
  message(
    "l12DiagLeadsNeeded",
    "device.monitorB8.msg.l12DiagLeadsNeeded",
    ["lead12"],
    "status",
    WHILE,
  ),
  message(
    "l12GenderNotDefined",
    "device.monitorB8.msg.l12GenderNotDefined",
    ["lead12"],
    "status",
    WHILE,
  ),
  message(
    "l12CollectingWave",
    "device.monitorB8.msg.l12CollectingWave",
    ["lead12"],
    "status",
    WHILE,
  ),
] as const;

/** The power, standby and simulator notice messages (12-messages-and-sounds, "Power, standby and simulator notice"). */
export const POWER_MESSAGES = [
  message("notImplemented", "device.monitorB8.msg.notImplemented", ["alarm"], "info", timed(3000)),
] as const;
