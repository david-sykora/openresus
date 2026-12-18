import { describe, expect, it, vi } from "vitest";

import { sendInstructorCommand } from "./send-command.js";

import type { CommandOutcome } from "../client/instructor-session-client.js";
import type { InstructorCommandSender } from "./send-command.js";

function senderOf(outcome: CommandOutcome): InstructorCommandSender {
  return {
    send: (): Promise<CommandOutcome> => Promise.resolve(outcome),
  };
}

describe("send-command", () => {
  it("sets busy around send and reports a refusal", async () => {
    const setBusy = vi.fn();
    const onRefusal = vi.fn();
    const outcome = await sendInstructorCommand(
      senderOf({ ok: false, error: "unavailable" }),
      { type: "setFlags", flags: { motion: true } },
      setBusy,
      onRefusal,
    );
    expect(setBusy.mock.calls).toEqual([[true], [false]]);
    expect(onRefusal).toHaveBeenCalledWith("unavailable");
    expect(outcome).toEqual({ ok: false, error: "unavailable" });
  });

  it("leaves the refusal callback alone on success", async () => {
    const setBusy = vi.fn();
    const onRefusal = vi.fn();
    await sendInstructorCommand(
      senderOf({ ok: true }),
      { type: "setFlags", flags: { motion: false } },
      setBusy,
      onRefusal,
    );
    expect(onRefusal).not.toHaveBeenCalled();
  });
});
