import { cleanup, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DeviceStatusEnvelopeSchema, emptyConditionsView } from "@openresus/protocol";
import type { DeviceId, MonitorConditionsView } from "@openresus/protocol";

import { TEST_DEVICE_INSTANCE_ID } from "../../session/fixtures.test-support.js";
import { deviceWire, renderOnClient } from "../patient/pacing/pacing.test-support.js";
import { DeviceSections } from "./DeviceSections.js";
import { reportedPowerOf } from "./reported-power.js";

import type { RenderedOnClient } from "../patient/pacing/pacing.test-support.js";

afterEach(() => {
  cleanup();
});

const B8_STATUS = DeviceStatusEnvelopeSchema.parse({
  deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
  deviceId: "monitor-b8",
  status: { powered: true, setupProfileId: "factory", mains: true },
});

/** The power card of the controlled monitor of a model, in a session whose first joined device is of a model, with more devices joined. */
function sections(
  model: DeviceId,
  sessionModel: DeviceId,
  devices: readonly Readonly<Record<string, unknown>>[] = [],
  conditions: MonitorConditionsView = emptyConditionsView(model),
): RenderedOnClient {
  return renderOnClient(
    (_fake, enabled) => (
      <DeviceSections
        deviceName="Test monitor"
        model={model}
        conditions={conditions}
        slotLabelKeys={{ well1: "controlPanel.device.battery1" }}
        reportedPower={reportedPowerOf(
          model === "monitor-b8" ? [B8_STATUS] : [],
          TEST_DEVICE_INSTANCE_ID,
        )}
        disabled={!enabled()}
        busy={false}
        levelHints={false}
        onBattery={vi.fn()}
        onMains={vi.fn()}
      />
    ),
    { devices: [{ ...deviceWire(TEST_DEVICE_INSTANCE_ID), deviceId: sessionModel }, ...devices] },
  );
}

describe("NT-06 a model without batteries shows the mains switch only in the power card", () => {
  it("NT-06 has no battery select, battery text or battery level for a MonitorB8", () => {
    sections("monitor-b8", "monitor-b8");

    const power = screen.getByRole("region", { name: "Power" });
    expect(within(power).getAllByRole("switch")).toHaveLength(1);
    expect(within(power).getByRole("switch", { name: "Mains" })).toBeDefined();
    expect(within(power).queryByRole("combobox")).toBeNull();
    expect(within(power).queryByText(/battery/iu)).toBeNull();
    expect(screen.queryByLabelText(/battery/iu)).toBeNull();
    expect(screen.queryByText(/Device reports: \d/u)).toBeNull();
  });

  it("NT-06 shows the mains line the MonitorB8 reports", () => {
    sections("monitor-b8", "monitor-b8");

    expect(screen.getByText("Device reports: mains connected")).toBeDefined();
  });

  it("NT-06 keeps the battery selects of a MonitorL15", () => {
    sections("monitor-l15", "monitor-l15");

    expect(screen.getByLabelText("Battery 1")).toBeDefined();
  });
});
