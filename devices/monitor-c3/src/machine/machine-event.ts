import type { InputEvent } from "./events.js";
import type { InternalEvent } from "./internal-events.js";

/** Every event the machine accepts: the inputs of the front panel and server, and the internal events. */
export type MachineEvent = InputEvent | InternalEvent;
