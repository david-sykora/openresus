import { createSignal } from "solid-js";
import { z } from "zod";

import { defineDevice } from "@openresus/device-sdk";
import type {
  AnyDeviceDefinition,
  DeviceContext,
  TwelveLeadOpenRequest,
  TwelveLeadPublication,
} from "@openresus/device-sdk";
import { useFixedStage } from "@openresus/device-sdk/stage";
import type { StageSize } from "@openresus/device-sdk/stage";
import type { TwelveLeadRecord } from "@openresus/device-sdk/twelve-lead";
import { DEVICE_COMMAND_SCHEMAS } from "@openresus/protocol";

import type { Component, JSX } from "solid-js";

const SetupSchema = z.strictObject({ language: z.enum(["en", "cs"]) });
const StatusSchema = z.strictObject({ powered: z.boolean() });

type Setup = z.infer<typeof SetupSchema>;
type Status = z.infer<typeof StatusSchema>;

/** What a test does to the 12-lead publication of a test device that has one. */
export interface TestTwelveLeadControls {
  /** Replaces the records the device publishes. */
  readonly setRecords: (records: readonly TwelveLeadRecord[]) => void;
  /** Sets the device's request to open a record. */
  readonly setOpenRequest: (request: TwelveLeadOpenRequest | undefined) => void;
}

/** What a test learns about the device the host created. */
export interface TestDeviceProbe {
  /** The context of every instance that was created. */
  readonly contexts: DeviceContext<unknown>[];
  /** How often an instance was disposed. */
  disposed: number;
  /** How often the view of a device without art was created (it is not created again when the stage changes). */
  scenesCreated: number;
  /** The controls of the latest instance's 12-lead publication; absent for a device without one. */
  twelveLead?: TestTwelveLeadControls;
}

/** Options of {@link createTestDevice}. */
export interface TestDeviceOptions {
  /** Makes `createDevice` throw. */
  readonly failToCreate?: boolean;
  /** The language of the `factory` profile; English when omitted. */
  readonly factoryLanguage?: Setup["language"];
  /** Publishes 12-lead records that the test controls through `probe.twelveLead`. */
  readonly twelveLead?: boolean;
  /**
   * A device without art (ADR 0029): stage 1280 x 720 and portrait stage 390 x 844, no layout, no
   * image and no hotspot; its view draws one rectangle per orientation.
   */
  readonly screen?: boolean;
}

/** A device definition for host tests, with a probe on what the host did with it. */
export interface TestDevice {
  readonly definition: AnyDeviceDefinition;
  readonly probe: TestDeviceProbe;
}

/** A publication whose signals the probe controls. */
function publishTwelveLead(probe: TestDeviceProbe): TwelveLeadPublication {
  const [records, setRecords] = createSignal<readonly TwelveLeadRecord[]>([]);
  const [openRequest, setOpenRequest] = createSignal<TwelveLeadOpenRequest | undefined>(undefined);
  probe.twelveLead = { setRecords, setOpenRequest };
  return { records, openRequest };
}

const SCREEN_STAGE: StageSize = { width: 1280, height: 720 };
const SCREEN_PORTRAIT_STAGE: StageSize = { width: 390, height: 844 };

/** The view of a device without art: one rectangle, as large as the stage in force, tagged with the orientation. */
function screenView(probe: TestDeviceProbe): JSX.Element {
  probe.scenesCreated += 1;
  const stage = useFixedStage();
  return (
    <div
      data-testid="test-device"
      data-orientation={stage.orientation()}
      style={{
        width: `${String(stage.stage().width)}px`,
        height: `${String(stage.stage().height)}px`,
      }}
    />
  );
}

/** Creates the device `monitor-l15` as a test double whose view shows the tagline in its language. */
export function createTestDevice(options: TestDeviceOptions = {}): TestDevice {
  const probe: TestDeviceProbe = { contexts: [], disposed: 0, scenesCreated: 0 };
  const definition = defineDevice({
    manifest: {
      id: "monitor-l15",
      kind: "monitor",
      titleKey: "common.app.name",
      stage: options.screen === true ? SCREEN_STAGE : { width: 1920, height: 1080 },
      ...(options.screen === true ? { portraitStage: SCREEN_PORTRAIT_STAGE } : {}),
      parameters: ["hr"],
      actions: ["powerChanged"],
    },
    setupProfileSchema: SetupSchema,
    setupProfiles: {
      factory: { language: options.factoryLanguage ?? "en" },
      czech: { language: "cs" },
    },
    statusSchema: StatusSchema,
    commandSchema: DEVICE_COMMAND_SCHEMAS["monitor-l15"],
    setupFields: [],
    derivedSetupValues: [],
    createDevice: (context: DeviceContext<Setup>) => {
      if (options.failToCreate === true) {
        throw new Error("The test device cannot be created");
      }
      probe.contexts.push(context);
      const [status] = createSignal<Status>({ powered: true });
      const publication = options.twelveLead === true ? publishTwelveLead(probe) : undefined;
      const View: Component =
        options.screen === true
          ? (): JSX.Element => screenView(probe)
          : (): JSX.Element => (
              <p data-testid="test-device">{context.i18n.t("common.app.tagline")}</p>
            );
      return {
        View,
        status,
        ...(publication === undefined ? {} : { twelveLead: publication }),
        dispose: (): void => {
          probe.disposed += 1;
        },
      };
    },
  });
  return { definition, probe };
}
