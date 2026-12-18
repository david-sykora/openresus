import { cleanup, fireEvent, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  DeviceStatusEnvelopeSchema,
  MONITOR_CAPABILITIES,
  SessionStateSchema,
  emptyConditionsView,
  monitorStatusViewOf,
} from "@openresus/protocol";
import type { MonitorStatusView } from "@openresus/protocol";

import { TEST_DEVICE_INSTANCE_ID, sessionStateWire } from "../../session/fixtures.test-support.js";
import {
  deviceWire,
  renderOnClient,
  rhythmAdvanced,
  snapshotOf,
} from "../patient/pacing/pacing.test-support.js";
import { PatientTab } from "../patient/PatientTab.js";
import { sessionCapabilities } from "../shell/session-capabilities.js";
import { DeviceSections, hasMainsConnection } from "./DeviceSections.js";
import { hasPowerRows } from "./PowerSection.js";
import { reportedPowerOf } from "./reported-power.js";
import { statusStripBadges, statusStripFields } from "./status-strip-model.js";

import type { RenderedOnClient } from "../patient/pacing/pacing.test-support.js";
import type { StatusStripInput } from "./status-strip-model.js";

afterEach(() => {
  cleanup();
});

/** The status a MonitorG1 reports at the start (G1-PLT-030). */
const G1_STATUS = DeviceStatusEnvelopeSchema.parse({
  deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
  deviceId: "monitor-g1",
  status: {
    powered: true,
    setupProfileId: "factory",
    selectedEnergyJ: 200,
    shockCount: 2,
    sync: { on: true },
    pacer: { on: true, rateBpm: 90, currentMa: 45, mode: "demand", paused: false },
    nibp: { measuring: false },
  },
});

/** The device cards of a session whose only device is a MonitorG1. */
function deviceSections(): RenderedOnClient {
  return renderOnClient(
    (_fake, enabled) => (
      <DeviceSections
        deviceName="Test monitor"
        model="monitor-g1"
        conditions={emptyConditionsView("monitor-g1")}
        slotLabelKeys={undefined}
        reportedPower={reportedPowerOf([G1_STATUS], TEST_DEVICE_INSTANCE_ID)}
        disabled={!enabled()}
        busy={false}
        levelHints={false}
        onBattery={vi.fn()}
        onMains={vi.fn()}
      />
    ),
    { devices: [{ ...deviceWire(TEST_DEVICE_INSTANCE_ID), deviceId: "monitor-g1" }] },
  );
}

/** The run screen of a session whose only device is a MonitorG1. */
function patientTab(): RenderedOnClient {
  return renderOnClient(
    (fake, enabled) => (
      <PatientTab client={fake.client} rhythms={[]} presets={[]} enabled={enabled()} />
    ),
    {
      snapshot: snapshotOf(),
      devices: [{ ...deviceWire(TEST_DEVICE_INSTANCE_ID), deviceId: "monitor-g1" }],
    },
  );
}

describe("a session with only a MonitorG1 shows the controls its capabilities allow", () => {
  it("G1-PLT-080 the session capabilities are shock, pacing and sync, no battery and no therapy cable", () => {
    const state = SessionStateSchema.parse(
      sessionStateWire({
        devices: [
          {
            deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
            deviceId: "monitor-g1",
            connected: true,
            label: null,
            setupProfileId: null,
          },
        ],
      }),
    );

    expect(sessionCapabilities(state)).toEqual(MONITOR_CAPABILITIES["monitor-g1"]);
    expect(sessionCapabilities(state)).toMatchObject({
      shock: true,
      pacing: true,
      sync: true,
      therapyCable: false,
      batteries: false,
    });
  });

  it("G1-PLT-080 MX-32 the open Advanced of the run screen has the next-shock section and the Pacing row", () => {
    patientTab();
    fireEvent.click(rhythmAdvanced());

    expect(screen.queryByText("After the next shock")).not.toBeNull();
    expect(screen.queryByRole("button", { name: /^Pacing/u })).not.toBeNull();
  });

  it("G1-PLT-080 MX-66 the desk has the pads card and the icon of NIBP opens the NIBP dialog", () => {
    patientTab();

    expect(screen.queryByRole("switch", { name: "attached" })).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Advanced: NIBP" }));
    const nibp = screen.getByRole("dialog", { name: "Blood pressure (NIBP)" });
    expect(within(nibp).getByRole("button", { name: "Fail now" })).toBeDefined();
  });

  it("G1-PLT-080 G1-PWR-003 MX-66 the dialog of the pads has no therapy-cable control", () => {
    patientTab();
    fireEvent.click(screen.getByRole("button", { name: "Advanced: Defibrillation pads" }));

    const dialog = screen.getByRole("dialog", { name: "Defibrillation pads" });
    expect(within(dialog).queryByRole("radiogroup", { name: "Therapy cable" })).toBeNull();
    expect(screen.queryByText(/after connect/iu)).toBeNull();
  });

  it("G1-PLT-080 G1-PWR-003 the panel Monitor has no battery select, level or reported battery", () => {
    deviceSections();

    expect(screen.queryByLabelText(/battery/iu)).toBeNull();
    expect(screen.queryByText(/battery/iu)).toBeNull();
    expect(screen.queryByText(/Device reports: \d/u)).toBeNull();
  });

  it("OQ-2600 G1-PWR-003 MX-69 the panel Monitor has no Mains switch and no power card for MonitorG1, and no NIBP group", () => {
    deviceSections();

    expect(screen.queryByRole("switch", { name: "Mains" })).toBeNull();
    expect(screen.queryByText(/mains/iu)).toBeNull();
    expect(screen.queryByText("Power")).toBeNull();
    expect(screen.queryByRole("region", { name: "NIBP" })).toBeNull();
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("OQ-2600 hasPowerRows is false for a model with neither a battery slot nor mains, true with either", () => {
    const none = emptyConditionsView("monitor-g1");
    expect(none.batteries).toHaveLength(0);
    expect(hasPowerRows(none, false)).toBe(false);
    expect(hasPowerRows(none, undefined)).toBe(true);
    expect(hasPowerRows(none, true)).toBe(true);
    expect(hasPowerRows(emptyConditionsView("monitor-c3"), false)).toBe(true);
  });

  it("OQ-2600 hasMainsConnection is false for MonitorG1 only: every other model keeps the switch", () => {
    expect(
      (["monitor-l15", "monitor-c3", "monitor-b8", "monitor-d3", "monitor-g1"] as const).map(
        (model) => [model, hasMainsConnection(model)],
      ),
    ).toEqual([
      ["monitor-l15", true],
      ["monitor-c3", true],
      ["monitor-b8", true],
      ["monitor-d3", true],
      ["monitor-g1", false],
    ]);
    expect(hasMainsConnection(undefined)).toBe(true);
  });
});

describe("the status strip shows a MonitorG1 status with no new code path", () => {
  const view: MonitorStatusView = monitorStatusViewOf(G1_STATUS);

  const input: StatusStripInput = {
    connected: true,
    status: view,
    definition: undefined,
    profiles: [],
    profileName: (_summary, id) => id,
    formatPendingProfile: (active, pending) => `${active} · after power-on ${pending}`,
    modeLabel: (mode) => mode.toUpperCase(),
    startModeLabel: (mode) => mode,
    energyUnit: "J",
  };

  it("shows the mode, the selected energy, the shock count and the profile, and no power-on field", () => {
    const fields = statusStripFields(input);

    expect(fields.map((field) => [field.id, field.value])).toEqual([
      ["mode", "PACER"],
      ["energy", "200 J"],
      ["shocks", "2"],
      ["profile", "factory"],
    ]);
  });

  it("shows the mode manual while the pacer is off", () => {
    const off = monitorStatusViewOf(
      DeviceStatusEnvelopeSchema.parse({
        ...G1_STATUS,
        status: {
          ...G1_STATUS.status,
          pacer: { on: false, rateBpm: 70, currentMa: 60, mode: "demand", paused: false },
        },
      }),
    );

    expect(
      statusStripFields({ ...input, status: off }).find((field) => field.id === "mode")?.value,
    ).toBe("MANUAL");
  });

  it("shows the SYNC and the pacer badge, with no sync mode word", () => {
    const badges = statusStripBadges({
      status: view,
      syncLabel: "SYNC",
      syncModeLabel: (mode) => `mode ${mode}`,
      pacerLabel: (pacer) => `PACER ${String(pacer.rateBpm)}/${String(pacer.currentMa)}`,
    });

    expect(badges.map((badge) => badge.label)).toEqual(["SYNC", "PACER 90/45"]);
    expect(badges.some((badge) => badge.warn === true)).toBe(false);
  });

  it("shows no badge while SYNC and the pacer are off", () => {
    const idle = monitorStatusViewOf(
      DeviceStatusEnvelopeSchema.parse({
        ...G1_STATUS,
        status: {
          ...G1_STATUS.status,
          sync: { on: false },
          pacer: { on: false, rateBpm: 70, currentMa: 60, mode: "demand", paused: false },
        },
      }),
    );

    expect(
      statusStripBadges({
        status: idle,
        syncLabel: "SYNC",
        syncModeLabel: (mode) => mode,
        pacerLabel: () => "PACER",
      }),
    ).toEqual([]);
  });
});
