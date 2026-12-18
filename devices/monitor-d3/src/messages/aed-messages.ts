import { WHILE, message } from "./message-spec.js";

/**
 * The AED prompts of 06 ("AED window texts", D3-AED-014): each is one line of the therapy prompt
 * and a catalogue entry of its own (D3-MSG-009). They are part of `MESSAGE_CATALOGUE`.
 */
export const AED_MESSAGES = [
  message(
    "connectPadsCable",
    "device.monitorD3.msg.connectPadsCable",
    "therapyPrompt",
    "status",
    WHILE,
    "v1",
    "06",
  ),
  message(
    "applyPads",
    "device.monitorD3.msg.applyPads",
    "therapyPrompt",
    "status",
    WHILE,
    "v1",
    "06",
  ),
  message(
    "analyzing",
    "device.monitorD3.msg.analyzing",
    "therapyPrompt",
    "status",
    WHILE,
    "v1",
    "06",
  ),
  message(
    "shockAdvised",
    "device.monitorD3.msg.shockAdvised",
    "therapyPrompt",
    "status",
    WHILE,
    "v1",
    "06",
  ),
  message(
    "noShockAdvised",
    "device.monitorD3.msg.noShockAdvised",
    "therapyPrompt",
    "status",
    WHILE,
    "v1",
    "06",
  ),
  message(
    "monitoring",
    "device.monitorD3.msg.monitoring",
    "therapyPrompt",
    "status",
    WHILE,
    "v1",
    "06",
  ),
  message("paused", "device.monitorD3.msg.paused", "therapyPrompt", "status", WHILE, "v1", "06"),
  message(
    "ifNeededBeginCpr",
    "device.monitorD3.msg.ifNeededBeginCpr",
    "therapyPrompt",
    "status",
    WHILE,
    "v1",
    "06",
  ),
] as const;
