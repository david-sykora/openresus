import type { DeviceCommand } from "@openresus/protocol";

import { ContractError } from "./contract-error.js";
import { widenDerivedValues, widenSetupFields } from "./widen-descriptors.js";

import type {
  AnyDeviceDefinition,
  DeviceCommandListener,
  DeviceCommands,
  DeviceCommandUnsubscribe,
  DeviceContext,
  DeviceDefinition,
  DeviceInstance,
} from "./contract-types.js";
import type { ZodType } from "zod";

/** The commands of a host, validated with the schema of the device's model before the device sees them. */
function validatedCommands<TCommand>(
  deviceId: string,
  schema: ZodType<TCommand>,
  commands: DeviceCommands<unknown>,
): DeviceCommands<TCommand> {
  return {
    subscribe: (listener: DeviceCommandListener<TCommand>): DeviceCommandUnsubscribe =>
      commands.subscribe((command: unknown): void => {
        const parsed = schema.safeParse(command);
        if (!parsed.success) {
          throw new ContractError(
            "INVALID_COMMAND",
            `Command for device ${deviceId} is invalid: ${parsed.error.message}`,
          );
        }
        listener(parsed.data);
      }),
  };
}

/**
 * Declares a device definition in registry form.
 *
 * `TSetup`, `TStatus` and `TCommand` are inferred from the definition, so the factory is
 * written against precise types. The result is an {@link AnyDeviceDefinition}:
 * its `createDevice` takes the setup and the commands as `unknown`, validates the setup with
 * `setupProfileSchema` and every command with `commandSchema` and only then calls the typed
 * factory. That keeps the conversion type-safe without `any` or casts, and a host that passes a
 * wrong profile or command gets a {@link ContractError} instead of a broken device.
 *
 * @typeParam TSetup - The device's setup profile type.
 * @typeParam TStatus - The device's status type.
 * @typeParam TCommand - The command type of the device's model.
 * @param definition - The device definition.
 * @returns The definition for use in `[definition] as const satisfies readonly AnyDeviceDefinition[]`.
 */
export function defineDevice<TSetup, TStatus, TCommand = DeviceCommand>(
  definition: DeviceDefinition<TSetup, TStatus, TCommand>,
): AnyDeviceDefinition {
  return {
    manifest: definition.manifest,
    setupProfileSchema: definition.setupProfileSchema,
    setupProfiles: definition.setupProfiles,
    statusSchema: definition.statusSchema,
    commandSchema: definition.commandSchema,
    setupFields: widenSetupFields(
      definition.setupFields,
      definition.setupProfileSchema,
      definition.manifest.id,
    ),
    derivedSetupValues: widenDerivedValues(
      definition.derivedSetupValues,
      definition.setupProfileSchema,
      definition.manifest.id,
    ),
    ...(definition.setupLabels === undefined ? {} : { setupLabels: definition.setupLabels }),
    ...(definition.ecgLeads === undefined ? {} : { ecgLeads: definition.ecgLeads }),
    ...(definition.batterySlotLabelKeys === undefined
      ? {}
      : { batterySlotLabelKeys: definition.batterySlotLabelKeys }),
    ...(definition.profileHintKey === undefined
      ? {}
      : { profileHintKey: definition.profileHintKey }),
    createDevice: (context: DeviceContext<unknown, unknown>): DeviceInstance<unknown> => {
      const setup = definition.setupProfileSchema.safeParse(context.setup);
      if (!setup.success) {
        throw new ContractError(
          "INVALID_SETUP",
          `Setup profile of device ${definition.manifest.id} is invalid: ${setup.error.message}`,
        );
      }
      return definition.createDevice({
        ...context,
        setup: setup.data,
        commands: validatedCommands(
          definition.manifest.id,
          definition.commandSchema,
          context.commands,
        ),
      });
    },
  };
}
