import { AppError } from "@openresus/kernel";

/**
 * Machine-readable reason of a {@link ContractError}.
 *
 * - `INVALID_SETUP`: the setup profile given to a device does not match the device's setup schema.
 * - `INVALID_COMMAND`: a command the host gave to a device does not match the command schema of the model.
 */
export type ContractErrorCode = "INVALID_SETUP" | "INVALID_COMMAND";

/** Error raised when the host breaks the device contract. Branch on {@link ContractError.code}, never on the message. */
export class ContractError extends AppError<ContractErrorCode> {}
