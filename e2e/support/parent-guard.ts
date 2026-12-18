import process from "node:process";

/**
 * Makes a server process end with the process that started it. The parent starts it with
 * an IPC channel; that channel closes when the parent exits for any reason, also when it is killed
 * with SIGKILL or lost its output pipe, and the process then stops as if it had received SIGTERM,
 * so its normal shutdown (closing the listeners, deleting the temporary database) runs.
 * Started without a parent (by hand), nothing happens.
 */
export function stopWhenParentIsGone(): void {
  process.once("disconnect", () => {
    process.kill(process.pid, "SIGTERM");
  });
}
