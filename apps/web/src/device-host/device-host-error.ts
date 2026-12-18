import { AppError } from "@openresus/kernel";

/**
 * Machine-readable reason of a {@link DeviceHostError}.
 *
 * - `NOT_JOINED`: a device was started before the client joined the session.
 * - `MISSING_FACTORY_PROFILE`: the device definition has no `factory` setup profile.
 * - `UNKNOWN_SETUP_PROFILE`: the page asked for a setup profile the device definition does not have.
 */
export type DeviceHostErrorCode =
  "NOT_JOINED" | "MISSING_FACTORY_PROFILE" | "UNKNOWN_SETUP_PROFILE";

/** Error raised when the host cannot give a device what it needs. Branch on {@link DeviceHostError.code}. */
export class DeviceHostError extends AppError<DeviceHostErrorCode> {}
