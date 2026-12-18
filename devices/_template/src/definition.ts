import { createComponent } from "solid-js";

import { defineDevice } from "@openresus/device-sdk";
import type { AnyDeviceDefinition, DeviceContext, DeviceInstance } from "@openresus/device-sdk";

import { TemplateCommandSchema } from "./command.js";
import { createTemplateRuntime } from "./runtime.js";
import { SetupProfileSchema, templateSetupProfiles } from "./setup-profile.js";
import { TemplateStatusSchema } from "./status.js";
import { TemplateView } from "./TemplateView.js";

import type { TemplateCommand } from "./command.js";
import type { SetupProfile } from "./setup-profile.js";
import type { TemplateStatus } from "./status.js";
import type { JSX } from "solid-js";

function createTemplateDevice(
  context: DeviceContext<SetupProfile, TemplateCommand>,
): DeviceInstance<TemplateStatus> {
  const runtime = createTemplateRuntime(context);
  return {
    View: (): JSX.Element => createComponent(TemplateView, { runtime, i18n: context.i18n }),
    status: runtime.status,
    dispose: runtime.dispose,
  };
}

/**
 * The template device definition: manifest, one setup profile (`factory`),
 * status schema, and the running device. It is not registered anywhere.
 *
 * Two fields of the manifest only compile with values that already exist,
 * because the protocol and the catalogues are typed lists. `id` is the ID
 * the protocol knows and `titleKey` an existing catalogue key; both are only
 * the documented placeholders of the "Adding a device" checklist. A real
 * device adds its own ID to `@openresus/protocol` and its own title key to the
 * i18n catalogues first (step 3 of "Adding a device" in
 * `docs/architecture/device-sdk.md`) and uses them here. The command schema
 * is the template's own and accepts no command; a real device uses the entry
 * of its own model in `DEVICE_COMMAND_SCHEMAS`.
 */
export const templateDevice: AnyDeviceDefinition = defineDevice<
  SetupProfile,
  TemplateStatus,
  TemplateCommand
>({
  manifest: {
    id: "monitor-l15",
    kind: "monitor",
    titleKey: "common.app.name",
    stage: { width: 1920, height: 1080 },
    parameters: [],
    actions: [],
  },
  setupProfileSchema: SetupProfileSchema,
  setupProfiles: templateSetupProfiles,
  statusSchema: TemplateStatusSchema,
  commandSchema: TemplateCommandSchema,
  setupFields: [
    {
      path: "startsPowered",
      group: "startsPowered",
      control: "toggle",
      labelKey: "common.app.name",
      frequency: "rare",
      applies: "nextPowerOn",
      requirementId: "TPL-SET-001",
    },
  ],
  derivedSetupValues: [],
  createDevice: createTemplateDevice,
});
