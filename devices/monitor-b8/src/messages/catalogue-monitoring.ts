import { ALARM, UNTIL_NEXT_START, WHILE, message, timed } from "./message-spec.js";

/** The ECG messages (12-messages-and-sounds, "ECG"). */
export const ECG_MESSAGES = [
  message("leadsOff", "device.monitorB8.msg.leadsOff", ["alarm"], "tech", ALARM),
  message("leadsOffWave", "device.monitorB8.msg.leadsOffWave", ["wave"], "status", WHILE),
  message("leadOffRa", "device.monitorB8.msg.leadOffRa", ["wave"], "status", WHILE),
  message("leadOffLa", "device.monitorB8.msg.leadOffLa", ["wave"], "status", WHILE),
  message("leadOffLl", "device.monitorB8.msg.leadOffLl", ["wave"], "status", WHILE),
  message("leadOffRl", "device.monitorB8.msg.leadOffRl", ["wave"], "status", WHILE),
  message("leadOffV", "device.monitorB8.msg.leadOffV", ["wave"], "status", WHILE),
  message("leadOffV1", "device.monitorB8.msg.leadOffV1", ["wave"], "status", WHILE),
  message("leadOffV2", "device.monitorB8.msg.leadOffV2", ["wave"], "status", WHILE),
  message("leadOffV3", "device.monitorB8.msg.leadOffV3", ["wave"], "status", WHILE),
  message("leadOffV4", "device.monitorB8.msg.leadOffV4", ["wave"], "status", WHILE),
  message("leadOffV5", "device.monitorB8.msg.leadOffV5", ["wave"], "status", WHILE),
  message("leadOffV6", "device.monitorB8.msg.leadOffV6", ["wave"], "status", WHILE),
  message("leadChanged", "device.monitorB8.msg.leadChanged", ["wave"], "status", timed(10000)),
  message("tachy", "device.monitorB8.msg.tachy", ["alarm"], "phys", ALARM),
  message("brady", "device.monitorB8.msg.brady", ["alarm"], "phys", ALARM),
  message("asystole", "device.monitorB8.msg.asystole", ["alarm"], "phys", ALARM),
  message("vfibVtach", "device.monitorB8.msg.vfibVtach", ["alarm"], "phys", ALARM),
  message("vtach", "device.monitorB8.msg.vtach", ["alarm"], "phys", ALARM),
] as const;

/** The SpO2 messages (12-messages-and-sounds, "SpO2"). */
export const SPO2_MESSAGES = [
  message("spo2ProbeOff", "device.monitorB8.msg.spo2ProbeOff", ["alarm"], "tech", ALARM),
  message("probeOff", "device.monitorB8.msg.probeOff", ["param"], "status", WHILE),
  message("noSpo2Pulse", "device.monitorB8.msg.noSpo2Pulse", ["alarm"], "tech", ALARM),
  message("noPulse", "device.monitorB8.msg.noPulse", ["param"], "status", WHILE),
  message("lowPerfusion", "device.monitorB8.msg.lowPerfusion", ["param"], "status", WHILE),
  message("spo2Artifact", "device.monitorB8.msg.spo2Artifact", ["param"], "status", WHILE),
  message("spo2High", "device.monitorB8.msg.spo2High", ["alarm"], "phys", ALARM),
  message("spo2Low", "device.monitorB8.msg.spo2Low", ["alarm"], "phys", ALARM),
  message("prHigh", "device.monitorB8.msg.prHigh", ["alarm"], "phys", ALARM),
  message("prLow", "device.monitorB8.msg.prLow", ["alarm"], "phys", ALARM),
] as const;

/** The NIBP messages; `nibpLimits` is the group of the six NIBP limit texts (12-messages-and-sounds, "NIBP"). */
export const NIBP_MESSAGES = [
  message(
    "nibpWeakPulsation",
    "device.monitorB8.msg.nibpWeakPulsation",
    ["param"],
    "status",
    UNTIL_NEXT_START,
  ),
  message(
    "nibpArtifacts",
    "device.monitorB8.msg.nibpArtifacts",
    ["param"],
    "status",
    UNTIL_NEXT_START,
  ),
  message(
    "nibpLongMeasTime",
    "device.monitorB8.msg.nibpLongMeasTime",
    ["param"],
    "status",
    UNTIL_NEXT_START,
  ),
  message(
    "nibpCuffOverpress",
    "device.monitorB8.msg.nibpCuffOverpress",
    ["param"],
    "status",
    UNTIL_NEXT_START,
  ),
  message(
    "nibpAirLeakage",
    "device.monitorB8.msg.nibpAirLeakage",
    ["param"],
    "status",
    UNTIL_NEXT_START,
  ),
  message(
    "nibpCuffLoose",
    "device.monitorB8.msg.nibpCuffLoose",
    ["param"],
    "status",
    UNTIL_NEXT_START,
  ),
  message("checkNibp", "device.monitorB8.msg.checkNibp", ["alarm"], "tech", ALARM),
  message(
    "nibpAirLeakageAlarm",
    "device.monitorB8.msg.nibpAirLeakageAlarm",
    ["alarm"],
    "tech",
    ALARM,
  ),
  message("nibpCuffOcclusion", "device.monitorB8.msg.nibpCuffOcclusion", ["alarm"], "tech", ALARM),
  message(
    "nibpCuffLooseAlarm",
    "device.monitorB8.msg.nibpCuffLooseAlarm",
    ["alarm"],
    "tech",
    ALARM,
  ),
  message("nibpSysHigh", "device.monitorB8.msg.nibpLimits.sysHigh", ["alarm"], "phys", ALARM),
  message("nibpSysLow", "device.monitorB8.msg.nibpLimits.sysLow", ["alarm"], "phys", ALARM),
  message("nibpDiaHigh", "device.monitorB8.msg.nibpLimits.diaHigh", ["alarm"], "phys", ALARM),
  message("nibpDiaLow", "device.monitorB8.msg.nibpLimits.diaLow", ["alarm"], "phys", ALARM),
  message("nibpMeanHigh", "device.monitorB8.msg.nibpLimits.meanHigh", ["alarm"], "phys", ALARM),
  message("nibpMeanLow", "device.monitorB8.msg.nibpLimits.meanLow", ["alarm"], "phys", ALARM),
] as const;
