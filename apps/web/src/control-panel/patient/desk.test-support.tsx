import { fireEvent, screen, within } from "@solidjs/testing-library";
import { untrack } from "solid-js";

import {
  PatientSnapshotSchema,
  PresetSummarySchema,
  RhythmSummarySchema,
} from "@openresus/protocol";
import type {
  InstructorCommand,
  PatientSnapshot,
  PresetSummary,
  RhythmSummary,
} from "@openresus/protocol";

import { useServices } from "../../services/services-context.js";
import { snapshotWire } from "../../session/fixtures.test-support.js";
import { createDeskDrafts, DeskDraftsContext } from "./desk-drafts.js";
import { renderOnClient } from "./pacing/pacing.test-support.js";
import { PatientTab } from "./PatientTab.js";

import type { FakeClient } from "../client/fake-instructor-client.test-support.js";
import type { DiscardReason } from "./draft-model.js";
import type { RenderOnClientOptions, RenderedOnClient } from "./pacing/pacing.test-support.js";
import type { Component } from "solid-js";

/** The width of a tablet in landscape. */
export const TABLET = 1180;

/** The width of a phone. */
export const PHONE = 390;

export const RHYTHMS: readonly RhythmSummary[] = [
  RhythmSummarySchema.parse({
    id: "sinus",
    labelKey: "physiology.rhythm.sinus",
    category: "perfusing",
    defaultRateBpm: 80,
    rateRange: { minBpm: 60, maxBpm: 100 },
  }),
  RhythmSummarySchema.parse({
    id: "vf-coarse",
    labelKey: "physiology.rhythm.vfCoarse",
    category: "nonPerfusing",
    defaultRateBpm: 300,
    rateRange: { minBpm: 150, maxBpm: 300 },
  }),
];

export const PRESETS: readonly PresetSummary[] = [
  PresetSummarySchema.parse({
    id: "worsening",
    labelKey: "physiology.preset.worsening",
    vitals: {},
    vitalSteps: { hr: 5, systolic: -5, diastolic: -5, rr: 2 },
  }),
  PresetSummarySchema.parse({
    id: "improving",
    labelKey: "physiology.preset.improving",
    vitals: {},
    vitalSteps: { hr: -5, systolic: 5, diastolic: 5, rr: -2 },
  }),
];

/** The fixture snapshot with other vitals, rhythm or flags. */
export interface SnapshotChange {
  readonly vitals?: Readonly<Record<string, unknown>>;
  readonly rhythm?: Readonly<Record<string, unknown>>;
  readonly flags?: Readonly<Record<string, unknown>>;
  /** What is attached; every sensor is on, with the cable of five leads, unless a test says otherwise (MX-62). */
  readonly attachments?: Readonly<Record<string, unknown>>;
  readonly seq?: number;
}

/** Every sensor attached: the channels show no "monitor shows nothing" unless a test turns a sensor off. */
const ALL_ATTACHED: Readonly<Record<string, unknown>> = {
  pads: true,
  spo2Probe: true,
  nibpCuff: true,
  co2Line: true,
  tempProbe: true,
  ecgLeads: { set: "limb5", off: [] },
};

function objectOf(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("expected an object");
  }
  return Object.fromEntries(Object.entries(value));
}

export function snapshotWith(change: SnapshotChange = {}): PatientSnapshot {
  const base = snapshotWire(change.seq ?? 1);
  return PatientSnapshotSchema.parse({
    ...base,
    vitals: { ...objectOf(base["vitals"]), ...change.vitals },
    rhythm: { ...objectOf(base["rhythm"]), ...change.rhythm },
    flags: { ...objectOf(base["flags"]), ...change.flags },
    attachments: { ...ALL_ATTACHED, ...change.attachments },
  });
}

/** VF: no pulse, the heart rate follows the rhythm, SpO2 and the pressure are not measured. */
export const VF: SnapshotChange = {
  rhythm: { id: "vf-coarse", category: "nonPerfusing", rateBpm: null },
  vitals: { hr: 180, spo2: null, systolic: null, diastolic: null, mean: null },
  flags: { pulsePresent: false },
};

/** A perfusing sinus without a palpable pulse: nothing is measured unless it is forced. */
export function noPulse(forced: boolean): SnapshotChange {
  return forced
    ? {
        vitals: { systolic: 40, diastolic: 20, mean: 27 },
        flags: { forceMeasurable: true, pulsePresent: true },
      }
    : {
        vitals: { spo2: null, systolic: null, diastolic: null, mean: null },
        flags: { forceMeasurable: false, pulsePresent: false },
      };
}

/** Options of {@link desk}. */
export interface DeskOptions extends RenderOnClientOptions {
  readonly change?: SnapshotChange;
  /** Receives the reason of every discard of the drafts (MX-57). */
  readonly discarded?: DiscardReason[];
}

/** Props of {@link Wired}. */
interface WiredProps {
  readonly fake: FakeClient;
  readonly enabled: boolean;
  readonly discarded: DiscardReason[] | undefined;
}

/** The rhythm column and the mixing desk inside the mode and the drafts of a run screen, which the services of the test hold. */
const Wired: Component<WiredProps> = (props) => {
  const services = useServices();
  const drafts = createDeskDrafts({
    client: untrack(() => props.fake.client),
    store: services.localStore,
    onDiscarded: (reason) => {
      props.discarded?.push(reason);
    },
  });
  return (
    <DeskDraftsContext.Provider value={drafts}>
      <PatientTab
        client={props.fake.client}
        rhythms={RHYTHMS}
        presets={PRESETS}
        enabled={props.enabled}
      />
    </DeskDraftsContext.Provider>
  );
};

/** The rhythm column and the mixing desk on a fake client at the width of a tablet in landscape. */
export function desk(options: DeskOptions = {}): RenderedOnClient {
  return renderOnClient(
    (fake, enabled) => <Wired fake={fake} enabled={enabled()} discarded={options.discarded} />,
    { snapshot: snapshotWith(options.change), width: TABLET, ...options },
  );
}

export function region(): HTMLElement {
  return screen.getByRole("region", { name: "Vital signs" });
}

export function channel(name: string): HTMLElement {
  return within(region()).getByRole("group", { name });
}

export function slider(name: string): HTMLElement {
  return within(region()).getByRole("slider", { name });
}

/** The commands of the type `setVitals` that were sent. */
export function vitalsSent(rendered: RenderedOnClient): InstructorCommand[] {
  return rendered.fake.commands.filter((command) => command.type === "setVitals");
}

export function openAdvanced(): HTMLElement {
  const toggle = within(region()).getByRole("button", { name: "Advanced" });
  fireEvent.click(toggle);
  return toggle;
}
