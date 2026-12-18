import { render, screen } from "@solidjs/testing-library";
import { createSignal } from "solid-js";

import { catalogues, createTranslator } from "@openresus/i18n";
import {
  DeviceInstanceIdSchema,
  DeviceStatusEnvelopeSchema,
  PatientSnapshotSchema,
} from "@openresus/protocol";
import type { DeviceStatusEnvelope, PatientSnapshot, PatientTrends } from "@openresus/protocol";

import { createTestServices } from "../../../device-host/services.test-support.js";
import { deviceRegistry } from "../../../devices/registry.js";
import { TranslatorContext } from "../../../i18n/translator-context.js";
import { ServicesContext } from "../../../services/services-context.js";
import { TEST_DEVICE_INSTANCE_ID, testSnapshot } from "../../../session/fixtures.test-support.js";
import { createFakeInstructorClient } from "../../client/fake-instructor-client.test-support.js";
import { ControlledDeviceContext, createControlledDevice } from "../../device/controlled-device.js";
import { fakeWindow } from "../../device/device.test-support.js";
import { FIXTURE_DEVICE_ID } from "../../fixture-device-id.test-support.js";
import { UnitsContext } from "../../shell/units-store.js";

import type { TestServices } from "../../../device-host/services.test-support.js";
import type { FakeClient } from "../../client/fake-instructor-client.test-support.js";
import type { UnitsStore } from "../../shell/units-store.js";
import type { JSX } from "solid-js";

/** A second device of the session. */
export const SECOND_DEVICE_ID = DeviceInstanceIdSchema.parse(
  "423e4567-e89b-82d3-a456-426614174003",
);

/** A connected MonitorL15 as `session:state` lists it. */
export function deviceWire(
  deviceInstanceId: string,
  connected = true,
): Readonly<Record<string, unknown>> {
  return {
    deviceInstanceId,
    deviceId: FIXTURE_DEVICE_ID,
    connected,
    label: null,
    setupProfileId: null,
  };
}

/** The pacer of a status; the defaults are 70/min and 80 mA, demand, not paused. */
export interface PacerOptions {
  readonly on?: boolean;
  readonly rateBpm?: number;
  readonly currentMa?: number;
  readonly mode?: "demand" | "nonDemand";
  readonly paused?: boolean;
}

/** A MonitorL15 status with a pacer (and Sync) for a device. */
export function statusWire(
  deviceInstanceId: string,
  pacer: PacerOptions | undefined,
  syncOn?: boolean,
): DeviceStatusEnvelope {
  return DeviceStatusEnvelopeSchema.parse({
    deviceInstanceId,
    deviceId: FIXTURE_DEVICE_ID,
    status: {
      powered: true,
      setupProfileId: "factory",
      ...(syncOn === undefined ? {} : { syncOn }),
      ...(pacer === undefined
        ? {}
        : {
            pacer: {
              on: pacer.on ?? true,
              rateBpm: pacer.rateBpm ?? 70,
              currentMa: pacer.currentMa ?? 80,
              mode: pacer.mode ?? "demand",
              paused: pacer.paused ?? false,
            },
          }),
    },
  });
}

/** The pacer of a MonitorC3 status; the defaults are FIX at 70/min and 80 mA, not paused. */
export interface C3PacerOptions {
  readonly on?: boolean;
  readonly rateBpm?: number;
  readonly currentMa?: number;
  readonly mode?: "fix" | "demand";
  readonly overdrive?: boolean;
  readonly paused?: boolean;
  readonly pauseKind?: "quarterRate" | "stopped";
}

/** A MonitorC3 status with a pacer for a device (the pacer is on). */
export function c3StatusWire(
  deviceInstanceId: string,
  pacer: C3PacerOptions = {},
): DeviceStatusEnvelope {
  return DeviceStatusEnvelopeSchema.parse({
    deviceInstanceId,
    deviceId: "monitor-c3",
    status: {
      powered: true,
      setupProfileId: "factory",
      batteries: { slot1: 100, slot2: 100, slot3: 100 },
      mains: false,
      pacer: {
        on: pacer.on ?? true,
        rateBpm: pacer.rateBpm ?? 70,
        currentMa: pacer.currentMa ?? 80,
        mode: pacer.mode ?? "fix",
        overdrive: pacer.overdrive ?? false,
        paused: pacer.paused ?? false,
        ...(pacer.pauseKind === undefined ? {} : { pauseKind: pacer.pauseKind }),
      },
    },
  });
}

/** What a snapshot of a test changes. */
export interface SnapshotOptions {
  readonly seq?: number;
  readonly pacingCaptured?: boolean;
  readonly pulsePresent?: boolean;
  readonly captureThresholdMa?: number;
  readonly mechanicalCapture?: boolean;
  /** Changes to the rhythm of the fixture (sinus). */
  readonly rhythm?: Partial<PatientSnapshot["rhythm"]>;
}

/** The fixture snapshot (threshold 70 mA, mechanical capture on, paced vitals 90/55, 94 %) with changes. */
export function snapshotOf(options: SnapshotOptions = {}): PatientSnapshot {
  const base = testSnapshot(options.seq ?? 1);
  return PatientSnapshotSchema.parse({
    ...base,
    rhythm: { ...base.rhythm, ...options.rhythm },
    flags: {
      ...base.flags,
      pacingCaptured: options.pacingCaptured ?? false,
      pulsePresent: options.pulsePresent ?? true,
    },
    pacingResponse: {
      ...base.pacingResponse,
      captureThresholdMa: options.captureThresholdMa ?? 70,
      mechanicalCapture: options.mechanicalCapture ?? true,
    },
  });
}

/**
 * The disclosure "Advanced" of the rhythm column. The desk "Vital signs" has a disclosure of the same
 * name (MX-45), so the one outside that region is meant.
 */
export function rhythmAdvanced(): HTMLElement {
  const found = screen
    .getAllByRole("button", { name: /^(Advanced|Pokročilé)$/u })
    .find(
      (toggle) =>
        toggle.closest('[aria-label="Vital signs"], [aria-label="Vitální funkce"]') === null,
    );
  if (found === undefined) {
    throw new Error("The rhythm column has no Advanced");
  }
  return found;
}

/** A rendered component on a fake client. */
export interface RenderedOnClient {
  readonly fake: FakeClient;
  readonly harness: TestServices;
  /** Changes whether the panel is joined. */
  readonly setEnabled: (enabled: boolean) => void;
}

/** Options of {@link renderOnClient}. */
export interface RenderOnClientOptions {
  readonly snapshot?: PatientSnapshot | undefined;
  readonly statuses?: readonly DeviceStatusEnvelope[];
  readonly devices?: readonly Readonly<Record<string, unknown>>[];
  readonly locale?: "en" | "cs";
  /** The width of the window in px; without it no breakpoint matches (a phone). */
  readonly width?: number;
  /** The running trends the client reports. */
  readonly trends?: PatientTrends;
  /** The units of the panel; the defaults (mmHg, °C) without it. */
  readonly units?: UnitsStore;
  /** Called with the services before anything is mounted, for example to seed the local store. */
  readonly before?: (harness: TestServices) => void;
}

/**
 * Mounts `view` on a fake client with one connected device by default. The clock of the client is
 * the clock of the services.
 */
export function renderOnClient(
  view: (fake: FakeClient, enabled: () => boolean) => JSX.Element,
  options: RenderOnClientOptions = {},
): RenderedOnClient {
  const harness = createTestServices({ devices: deviceRegistry });
  options.before?.(harness);
  const fake = createFakeInstructorClient({
    clock: harness.clock,
    startedAtMs: 0,
    devices: options.devices ?? [deviceWire(TEST_DEVICE_INSTANCE_ID)],
    ...(options.snapshot === undefined ? {} : { snapshot: options.snapshot }),
    ...(options.statuses === undefined ? {} : { statuses: options.statuses }),
  });
  const translator = createTranslator({ locale: options.locale ?? "en", catalogues });
  const [enabled, setEnabled] = createSignal(true);
  if (options.trends !== undefined) {
    const { trends } = options;
    Object.assign(fake.client, { trends: () => trends });
  }
  const controlled = createControlledDevice(fake.client, harness.services.localStore);
  const services =
    options.width === undefined
      ? harness.services
      : { ...harness.services, matchMedia: fakeWindow(options.width).matchMedia };
  const rendered = (): JSX.Element => (
    <ControlledDeviceContext.Provider value={controlled}>
      {view(fake, enabled)}
    </ControlledDeviceContext.Provider>
  );
  render(() => (
    <TranslatorContext.Provider value={translator}>
      <ServicesContext.Provider value={services}>
        {options.units === undefined ? (
          rendered()
        ) : (
          <UnitsContext.Provider value={options.units}>{rendered()}</UnitsContext.Provider>
        )}
      </ServicesContext.Provider>
    </TranslatorContext.Provider>
  ));
  return { fake, harness, setEnabled };
}
