import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { GeneratorIdSchema } from "@openresus/protocol";
import type { InstructorCommand } from "@openresus/protocol";

import { TEST_DEVICE_INSTANCE_ID } from "../../../session/fixtures.test-support.js";
import { createPacingDialogState } from "../../shell/pacing-dialog-state.js";
import {
  SECOND_DEVICE_ID,
  deviceWire,
  renderOnClient,
  snapshotOf,
  statusWire,
} from "./pacing.test-support.js";
import { PacingDialog } from "./PacingDialog.js";

import type { FakeClient } from "../../client/fake-instructor-client.test-support.js";
import type { CommandOutcome } from "../../client/instructor-session-client.js";
import type { PacingDialogState } from "../../shell/pacing-dialog-state.js";
import type { RenderedOnClient } from "./pacing.test-support.js";

afterEach(() => {
  cleanup();
});

const PACING = statusWire(TEST_DEVICE_INSTANCE_ID, {});

/** A rendered dialog with the state of the run screen that opens it. */
interface RenderedDialog extends RenderedOnClient {
  readonly state: PacingDialogState;
}

/** Renders the dialog of a run screen whose state is open (MX-33). */
function card(options: Parameters<typeof renderOnClient>[1] = {}, open = true): RenderedDialog {
  const state = createPacingDialogState();
  state.setOpen(open);
  const rendered = renderOnClient(
    (fake, enabled) => <PacingDialog client={fake.client} enabled={enabled()} state={state} />,
    { snapshot: snapshotOf(), ...options },
  );
  return { ...rendered, state };
}

/** Lets the promises of a sent command settle. */
async function settle(): Promise<void> {
  for (let turn = 0; turn < 8; turn += 1) {
    await Promise.resolve();
  }
}

function stepper(name: string): HTMLElement {
  return screen.getByRole("group", { name });
}

function press(name: string, button: "Increase" | "Decrease"): void {
  fireEvent.click(within(stepper(name)).getByRole("button", { name: button }));
}

function button(name: string | RegExp): HTMLButtonElement {
  const found = screen.getByRole("button", { name });
  if (!(found instanceof HTMLButtonElement)) {
    throw new Error("expected a button");
  }
  return found;
}

function sent(fake: FakeClient): readonly InstructorCommand[] {
  return fake.commands;
}

describe("PacingDialog in a rhythm without mechanical capture", () => {
  const VF = {
    category: "nonPerfusing",
    generator: { id: GeneratorIdSchema.parse("fibrillation"), params: {} },
  } as const;
  const REASON = "This rhythm never captures mechanically.";

  it("PM-03 PS-02 locks the switch off in ventricular fibrillation and says why", () => {
    card({ snapshot: snapshotOf({ rhythm: VF, mechanicalCapture: false }) });

    const toggle = button("Mechanical capture Off");
    expect(toggle.disabled).toBe(true);
    const reason = screen.getByText(REASON);
    expect(toggle.getAttribute("aria-describedby")).toBe(reason.id);
    expect(screen.queryByRole("group", { name: "Values while pacing" })).toBeNull();
    expect(
      within(stepper("Capture threshold")).getByRole("button", { name: "Increase" }),
    ).toBeTruthy();
  });

  it("PM-03 PS-02 gives the switch back when the rhythm changes", () => {
    const { fake } = card({ snapshot: snapshotOf({ rhythm: VF, mechanicalCapture: false }) });

    fake.setSnapshot(snapshotOf({ seq: 2, mechanicalCapture: true }));

    expect(button("Mechanical capture On").disabled).toBe(false);
    expect(screen.queryByText(REASON)).toBeNull();
  });
});

describe("PacingDialog readout (MX-33)", () => {
  it("MX-33 is a dialog named Pacing that is closed until it is opened and never opens by itself", () => {
    const { fake, state } = card({}, false);
    expect(screen.queryByRole("dialog")).toBeNull();

    fake.setStatuses([PACING]);

    expect(state.open()).toBe(false);
    expect(screen.queryByRole("dialog")).toBeNull();
    state.setOpen(true);
    expect(screen.getByRole("dialog", { name: "Pacing" })).toBeTruthy();
  });

  it("MX-33 PS-01 shows 'No device is pacing.' and the capture line while nothing paces", () => {
    card();

    expect(screen.getByText("No device is pacing.")).toBeTruthy();
    expect(screen.getByText("No capture")).toBeTruthy();
    expect(stepper("Capture threshold")).toBeTruthy();
  });

  it("MX-33 closes with the × button, and the form starts again from the snapshot at the next opening", () => {
    const { state } = card();
    press("Capture threshold", "Increase");
    expect(
      within(stepper("Capture threshold")).getByRole("button", { name: "Value 75" }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(state.open()).toBe(false);
    expect(screen.queryByRole("dialog")).toBeNull();
    state.setOpen(true);

    expect(
      within(stepper("Capture threshold")).getByRole("button", { name: "Value 70" }),
    ).toBeTruthy();
  });

  it("PS-01 shows Non-Demand and the Paused badge of a paused pacer", () => {
    card({
      statuses: [statusWire(TEST_DEVICE_INSTANCE_ID, { mode: "nonDemand", paused: true })],
    });

    expect(screen.getByText("MonitorL15 · Non-Demand · 70/min · 80 mA")).toBeTruthy();
    expect(screen.getByText("Paused")).toBeTruthy();
  });

  it("PS-01 shows a row for each pacing device with its short id, and none for a device that does not pace", () => {
    card({
      devices: [deviceWire(TEST_DEVICE_INSTANCE_ID), deviceWire(SECOND_DEVICE_ID)],
      statuses: [PACING, statusWire(SECOND_DEVICE_ID, { rateBpm: 100, currentMa: 30 })],
    });

    expect(screen.getByText("MonitorL15 4002 · Demand · 70/min · 80 mA")).toBeTruthy();
    expect(screen.getByText("MonitorL15 4003 · Demand · 100/min · 30 mA")).toBeTruthy();
  });

  it("PS-01 keeps the row of a disconnected device, muted, with its word", () => {
    card({
      devices: [deviceWire(TEST_DEVICE_INSTANCE_ID, false)],
      statuses: [PACING],
    });

    expect(screen.getByText("MonitorL15 · Demand · 70/min · 80 mA")).toBeTruthy();
    expect(screen.getByText("disconnected")).toBeTruthy();
  });

  it("PS-01 shows no row for a device that is not in the session", () => {
    card({ devices: [], statuses: [PACING] });

    expect(screen.queryByText(/Demand/u)).toBeNull();
  });

  it.each([
    ["electrical", { pacingCaptured: true, pulsePresent: false }, "Captured electrically"],
    ["mechanical", { pacingCaptured: true, pulsePresent: true }, "Captured mechanically"],
    ["none", { pacingCaptured: false, pulsePresent: true }, "No capture"],
  ] as const)("PS-01 the %s capture line is a polite live region", (_name, flags, text) => {
    card({ snapshot: snapshotOf(flags), statuses: [PACING] });

    const line = screen.getByText(text);
    expect(line.getAttribute("role")).toBe("status");
    expect(line.getAttribute("aria-live")).toBe("polite");
  });

  it("PS-01 changes the capture line text in place when the capture changes", () => {
    const { fake } = card({ snapshot: snapshotOf(), statuses: [PACING] });
    const line = screen.getByText("No capture");

    fake.setSnapshot(snapshotOf({ seq: 2, pacingCaptured: true, pulsePresent: false }));

    expect(line.textContent).toBe("Captured electrically");
    expect(line.isConnected).toBe(true);
  });

  it("PS-01 uses the Czech texts of the task", () => {
    card({ locale: "cs", statuses: [PACING], snapshot: snapshotOf({ pacingCaptured: true }) });

    expect(screen.getByText("MonitorL15 · Demand · 70/min · 80 mA")).toBeTruthy();
    expect(screen.getByText("Zachyceno mechanicky")).toBeTruthy();
    expect(stepper("Práh zachycení")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Použít" })).toBeTruthy();
  });
});

describe("PacingDialog controls (MX-33, PS-02)", () => {
  it("PS-02 shows the snapshot's response and disables Apply and Cancel until something changed", () => {
    card();

    expect(
      within(stepper("Capture threshold")).getByRole("button", { name: "Value 70" }),
    ).toBeTruthy();
    expect(button("Mechanical capture On").getAttribute("aria-pressed")).toBe("true");
    expect(within(stepper("Systolic")).getByRole("button", { name: "Value 90" })).toBeTruthy();
    expect(within(stepper("Diastolic")).getByRole("button", { name: "Value 55" })).toBeTruthy();
    expect(within(stepper("SpO2")).getByRole("button", { name: "Value 94" })).toBeTruthy();
    expect(button("Apply").disabled).toBe(true);
    expect(button("Cancel").disabled).toBe(true);
  });

  it("PS-02 steps the threshold by 5 mA within 0 to 200 mA", () => {
    card({ snapshot: snapshotOf({ captureThresholdMa: 0 }) });
    const decrease = within(stepper("Capture threshold")).getByRole("button", { name: "Decrease" });
    expect(decrease.hasAttribute("disabled")).toBe(true);

    press("Capture threshold", "Increase");

    expect(
      within(stepper("Capture threshold")).getByRole("button", { name: "Value 5" }),
    ).toBeTruthy();
  });

  it("PS-02 stops the threshold at 200 mA", () => {
    card({ snapshot: snapshotOf({ captureThresholdMa: 200 }) });

    expect(
      within(stepper("Capture threshold"))
        .getByRole("button", { name: "Increase" })
        .hasAttribute("disabled"),
    ).toBe(true);
  });

  it("PS-02 shows an off-grid snapshot threshold as it is", () => {
    card({ snapshot: snapshotOf({ captureThresholdMa: 72 }) });

    expect(
      within(stepper("Capture threshold")).getByRole("button", { name: "Value 72" }),
    ).toBeTruthy();
  });

  it("PS-02 sends one setPacingResponse with only the changed field", async () => {
    const { fake } = card();

    press("Capture threshold", "Decrease");
    press("Capture threshold", "Decrease");
    expect(button("Apply").disabled).toBe(false);
    fireEvent.click(button("Apply"));
    await settle();

    expect(sent(fake)).toEqual([{ type: "setPacingResponse", captureThresholdMa: 60 }]);
  });

  it("PS-02 sends mechanicalCapture alone when only the switch changed", async () => {
    const { fake } = card();

    fireEvent.click(button("Mechanical capture On"));
    fireEvent.click(button("Apply"));
    await settle();

    expect(sent(fake)).toEqual([{ type: "setPacingResponse", mechanicalCapture: false }]);
  });

  it("PS-02 sends pacedVitals whole when one of the three changed", async () => {
    const { fake } = card();

    press("SpO2", "Decrease");
    press("Systolic", "Increase");
    fireEvent.click(button("Apply"));
    await settle();

    expect(sent(fake)).toEqual([
      { type: "setPacingResponse", pacedVitals: { systolic: 95, diastolic: 55, spo2: 93 } },
    ]);
  });

  it("PS-02 sends threshold, switch and vitals in one command", async () => {
    const { fake } = card();

    press("Diastolic", "Increase");
    press("Capture threshold", "Increase");
    fireEvent.click(button("Apply"));
    await settle();

    expect(sent(fake)).toHaveLength(1);
    expect(sent(fake)[0]).toEqual({
      type: "setPacingResponse",
      captureThresholdMa: 75,
      pacedVitals: { systolic: 90, diastolic: 60, spo2: 94 },
    });
  });

  it("PS-02 shows the paced vitals only while mechanical capture is on", () => {
    card();

    fireEvent.click(button("Mechanical capture On"));

    expect(button("Mechanical capture Off").getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryByRole("group", { name: "Systolic" })).toBeNull();
    expect(screen.queryByRole("group", { name: "SpO2" })).toBeNull();
  });

  it("PS-02 shows no paced vitals for a snapshot with mechanical capture off", () => {
    card({ snapshot: snapshotOf({ mechanicalCapture: false }) });

    expect(screen.queryByRole("group", { name: "Values while pacing" })).toBeNull();
  });

  it("PS-02 Cancel restores the snapshot's values", () => {
    const { fake } = card();
    press("Capture threshold", "Increase");
    fireEvent.click(button("Mechanical capture On"));

    fireEvent.click(button("Cancel"));

    expect(
      within(stepper("Capture threshold")).getByRole("button", { name: "Value 70" }),
    ).toBeTruthy();
    expect(button("Mechanical capture On").getAttribute("aria-pressed")).toBe("true");
    expect(button("Apply").disabled).toBe(true);
    expect(sent(fake)).toEqual([]);
  });

  it("PS-02 follows the snapshot while nothing is edited", () => {
    const { fake } = card();

    fake.setSnapshot(snapshotOf({ seq: 2, captureThresholdMa: 45 }));

    expect(
      within(stepper("Capture threshold")).getByRole("button", { name: "Value 45" }),
    ).toBeTruthy();
    expect(button("Apply").disabled).toBe(true);
  });

  it("PS-02 keeps an edit when another field of the snapshot changes, and sends only the edit", async () => {
    const { fake } = card();
    press("Capture threshold", "Increase");

    fake.setSnapshot(snapshotOf({ seq: 2, mechanicalCapture: false }));
    fireEvent.click(button("Apply"));
    await settle();

    expect(sent(fake)).toEqual([{ type: "setPacingResponse", captureThresholdMa: 75 }]);
  });

  it("PS-02 a refused acknowledgement shows the error and keeps the edits", async () => {
    const { fake } = card();
    fake.outcome = { ok: false, error: "invalidPayload" };
    press("Capture threshold", "Increase");

    fireEvent.click(button("Apply"));
    await settle();

    expect(screen.getByText("The training refused the change.")).toBeTruthy();
    expect(
      within(stepper("Capture threshold")).getByRole("button", { name: "Value 75" }),
    ).toBeTruthy();
    expect(button("Apply").disabled).toBe(false);
  });

  it("PS-02 clears the error when the next attempt is sent", async () => {
    const { fake } = card();
    fake.outcome = { ok: false, error: "invalidPayload" };
    press("Capture threshold", "Increase");
    fireEvent.click(button("Apply"));
    await settle();

    fake.outcome = { ok: true };
    fireEvent.click(button("Apply"));
    await settle();

    expect(screen.queryByText("The training refused the change.")).toBeNull();
  });

  it("PS-02 Apply is aria-busy and the controls are locked while the command is in flight", async () => {
    let answer: (outcome: CommandOutcome) => void = () => undefined;
    const commands: InstructorCommand[] = [];
    const state = createPacingDialogState();
    state.setOpen(true);
    renderOnClient(
      (fake, enabled) => (
        <PacingDialog
          state={state}
          client={{
            ...fake.client,
            send: (command) => {
              commands.push(command);
              return new Promise<CommandOutcome>((resolve) => {
                answer = resolve;
              });
            },
          }}
          enabled={enabled()}
        />
      ),
      { snapshot: snapshotOf() },
    );
    press("Capture threshold", "Increase");

    fireEvent.click(button("Apply"));
    await settle();

    expect(button("Apply").getAttribute("aria-busy")).toBe("true");
    expect(button("Apply").disabled).toBe(true);
    expect(button("Cancel").disabled).toBe(true);
    expect(
      within(stepper("Capture threshold"))
        .getByRole("button", { name: "Increase" })
        .hasAttribute("disabled"),
    ).toBe(true);
    fireEvent.click(button("Apply"));
    expect(commands).toHaveLength(1);

    answer({ ok: true });
    await settle();
    expect(button("Apply").getAttribute("aria-busy")).toBeNull();
  });

  it("PS-02 keeps the sent values until the next snapshot carries them", async () => {
    const { fake } = card();
    press("Capture threshold", "Increase");
    fireEvent.click(button("Apply"));
    await settle();

    expect(
      within(stepper("Capture threshold")).getByRole("button", { name: "Value 75" }),
    ).toBeTruthy();
    expect(button("Apply").disabled).toBe(true);

    fake.setSnapshot(snapshotOf({ seq: 2, captureThresholdMa: 75 }));

    expect(
      within(stepper("Capture threshold")).getByRole("button", { name: "Value 75" }),
    ).toBeTruthy();
    press("Capture threshold", "Increase");
    expect(button("Apply").disabled).toBe(false);
  });

  it("PS-02 lets go of the sent values after 3 s when no snapshot comes", async () => {
    const { fake, harness } = card();
    press("Capture threshold", "Increase");
    fireEvent.click(button("Apply"));
    await settle();
    expect(fake.commands).toHaveLength(1);

    harness.clock.advanceBy(3_000);

    expect(
      within(stepper("Capture threshold")).getByRole("button", { name: "Value 70" }),
    ).toBeTruthy();
  });

  it("PS-02 disables every control while the panel is not joined, and the edits wait", () => {
    const { setEnabled } = card();
    press("Capture threshold", "Increase");

    setEnabled(false);

    expect(button("Apply").disabled).toBe(true);
    expect(button("Cancel").disabled).toBe(true);
    expect(button("Mechanical capture On").disabled).toBe(true);
    expect(
      within(stepper("Capture threshold"))
        .getByRole("button", { name: "Increase" })
        .hasAttribute("disabled"),
    ).toBe(true);
  });

  it("PS-02 offers no controls before the first snapshot", () => {
    card({ snapshot: undefined });

    expect(screen.queryByRole("group", { name: "Capture threshold" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Apply" })).toBeNull();
  });
});
