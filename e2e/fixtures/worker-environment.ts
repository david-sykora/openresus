import { join } from "node:path";

import { PreviewReadySchema, ServerReadySchema } from "../../tools/e2e-config/src/index.js";
import { E2E_HOST, PREVIEW_ORIGIN } from "../support/e2e-addresses.js";
import { ServerProcess, waitForHealth } from "../support/server-process.js";

import type { WorkerServers } from "../support/worker-servers.js";

/** Repository root, the working directory of the server processes. */
const REPOSITORY_ROOT = join(import.meta.dirname, "..", "..");

/** Time a server process gets to report its ports (loading Vite is the slow part). */
const START_TIMEOUT_MS = 60_000;

/** Time a started server gets to answer its health URL. */
const HEALTH_TIMEOUT_MS = 30_000;

/**
 * The analytics variables of a session server, for a journey that tests analytics. An empty
 * object, the default, leaves analytics off like every other worker.
 */
export interface AnalyticsEnvironment {
  readonly scriptUrl?: string;
  readonly websiteId?: string;
  readonly recorderUrl?: string;
}

/** The variables of the session server process that carry {@link AnalyticsEnvironment}. */
function analyticsVariables(analytics: AnalyticsEnvironment): Readonly<Record<string, string>> {
  const entries: (readonly [string, string | undefined])[] = [
    ["E2E_ANALYTICS_SCRIPT_URL", analytics.scriptUrl],
    ["E2E_ANALYTICS_WEBSITE_ID", analytics.websiteId],
    ["E2E_ANALYTICS_RECORDER_URL", analytics.recorderUrl],
  ];
  return Object.fromEntries(
    entries.filter((entry): entry is readonly [string, string] => entry[1] !== undefined),
  );
}

/** The servers of one worker and how to stop them. */
export interface RunningWorkerServers extends WorkerServers {
  /** Stops both servers with SIGTERM; the session server deletes its temporary database. */
  readonly stop: () => Promise<void>;
}

/**
 * Starts the servers of one Playwright worker: a session server on a temporary SQLite
 * file with a fake clock, and a preview server of the shared build that forwards to it. Every
 * listener is on a port the operating system assigns, so nothing can collide with another worker,
 * another run or the container.
 *
 * @param label - Name of the worker in failure messages.
 * @param analytics - Analytics variables for the session server; none by default (analytics off).
 * @throws {Error} When a server does not start; the message names it and quotes its output.
 */
export async function startWorkerServers(
  label: string,
  analytics: AnalyticsEnvironment = {},
): Promise<RunningWorkerServers> {
  const session = ServerProcess.start(
    `${label}: session server`,
    "e2e/support/e2e-server.ts",
    REPOSITORY_ROOT,
    {
      E2E_HOST,
      E2E_API_PORT: "0",
      E2E_CONTROL_PORT: "0",
      E2E_PUBLIC_ORIGIN: PREVIEW_ORIGIN,
      ...analyticsVariables(analytics),
    },
  );
  let preview: ServerProcess | undefined;
  const stop = async (): Promise<void> => {
    await Promise.all([session.stop(), preview?.stop()]);
  };
  try {
    const ports = await session.waitForReady(ServerReadySchema, START_TIMEOUT_MS);
    const apiOrigin = `http://${E2E_HOST}:${String(ports.apiPort)}`;
    preview = ServerProcess.start(
      `${label}: preview server`,
      "e2e/support/preview-server.ts",
      REPOSITORY_ROOT,
      {
        E2E_HOST,
        E2E_PREVIEW_PORT: "0",
        E2E_API_ORIGIN: apiOrigin,
      },
    );
    const previewPort = await preview.waitForReady(PreviewReadySchema, START_TIMEOUT_MS);
    const servers: WorkerServers = {
      apiOrigin,
      controlOrigin: `http://${E2E_HOST}:${String(ports.controlPort)}`,
      previewOrigin: `http://${E2E_HOST}:${String(previewPort.port)}`,
    };
    await waitForHealth(
      `${label}: session server`,
      `${servers.apiOrigin}/api/health`,
      HEALTH_TIMEOUT_MS,
    );
    await waitForHealth(
      `${label}: preview server`,
      `${servers.previewOrigin}/api/health`,
      HEALTH_TIMEOUT_MS,
    );
    return { ...servers, stop };
  } catch (error: unknown) {
    // A server did not start: stop the one that did, then report which one failed.
    await stop();
    throw error;
  }
}
