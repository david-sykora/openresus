import { WHILE, message } from "./message-spec.js";

/**
 * The pacer status texts of 09 that only the pacer window shows (D3-PAC-012, D3-PAC-014,
 * D3-PAC-015): a catalogue entry each (D3-MSG-009). `Connect Pads Cable` and `Apply Pads` are the
 * entries of 06 that the pacer window shows as well (the table of 12 lists both places). They are
 * part of `MESSAGE_CATALOGUE`.
 */
export const PACER_MESSAGES = [
  message("pacing", "device.monitorD3.msg.pacing", "pacerStatus", "status", WHILE, "v1", "09"),
  message(
    "fourToOnePacing",
    "device.monitorD3.msg.fourToOnePacing",
    "pacerStatus",
    "status",
    WHILE,
    "v1",
    "09",
  ),
  message(
    "applyEcgElectrodes",
    "device.monitorD3.msg.applyEcgElectrodes",
    "pacerStatus",
    "status",
    WHILE,
    "v1",
    "09",
  ),
] as const;
