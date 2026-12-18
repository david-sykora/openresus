import { availableParallelism, totalmem } from "node:os";

import type { WorkerMachine } from "./worker-count.js";

/**
 * Memory a process may use: the total memory of the machine, or the limit of its cgroup when that is
 * smaller (a container with a memory limit; Node reports no limit as 0 or a huge number).
 *
 * @param totalBytes - Total memory of the machine.
 * @param limitBytes - Limit of the cgroup, `undefined` or 0 when there is none.
 */
export function usableMemoryBytes(totalBytes: number, limitBytes: number | undefined): number {
  const limit = limitBytes ?? 0;
  return limit > 0 && limit < totalBytes ? limit : totalBytes;
}

/** The cores and the memory of the machine this process runs on (a container's own limits count). */
export function describeWorkerMachine(): WorkerMachine {
  return {
    availableParallelism: availableParallelism(),
    memoryBytes: usableMemoryBytes(totalmem(), process.constrainedMemory()),
  };
}
