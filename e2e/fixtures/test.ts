import { test as base } from "@playwright/test";

import type { CreateSessionResponse } from "@openresus/protocol";

import { hostMappingArgument } from "../../tools/e2e-config/src/index.js";
import { DevLayoutPage } from "../pages/dev-layout.page.js";
import { PREVIEW_ORIGIN } from "../support/e2e-addresses.js";
import { InstructorConnection } from "../support/instructor-connection.js";
import { ServerControl } from "../support/server-control.js";
import { startWorkerServers } from "./worker-environment.js";

import type { WorkerServers } from "../support/worker-servers.js";
import type { AnalyticsEnvironment } from "./worker-environment.js";

/** Time the servers of a worker get to start; it is not part of any test. */
const WORKER_SETUP_TIMEOUT_MS = 120_000;

/** A session of the test with the instructor connected from the test process. */
export interface TestSession extends CreateSessionResponse {
  readonly instructor: InstructorConnection;
}

/** Fixtures shared by the journeys: fresh objects for every test (TE-05). */
interface JourneyFixtures {
  readonly devLayoutPage: DevLayoutPage;
  readonly serverControl: ServerControl;
  readonly session: TestSession;
}

/**
 * Options of a worker. A file or a group that sets `analyticsEnvironment` with `test.use` gets
 * workers whose session server has analytics on; every other worker has it off.
 */
interface WorkerOptions {
  readonly analyticsEnvironment: AnalyticsEnvironment;
}

/** Fixtures that live as long as a Playwright worker. */
interface WorkerFixtures {
  /** The session server and the preview server of this worker, on ports the operating system assigned. */
  readonly workerServers: WorkerServers;
}

export const test = base.extend<JourneyFixtures, WorkerFixtures & WorkerOptions>({
  analyticsEnvironment: [{}, { option: true, scope: "worker" }],
  workerServers: [
    async ({ browserName, analyticsEnvironment }, use, workerInfo): Promise<void> => {
      const servers = await startWorkerServers(
        `${browserName} worker ${String(workerInfo.workerIndex)}`,
        analyticsEnvironment,
      );
      try {
        await use(servers);
      } finally {
        // Also after a failed test: the servers end and the temporary database is deleted.
        await servers.stop();
      }
    },
    { scope: "worker", timeout: WORKER_SETUP_TIMEOUT_MS },
  ],
  // Every page of the test, also the ones opened with `context.newPage()`, keeps the origin
  // PREVIEW_ORIGIN while the browser connects to the servers of this worker. The browser is
  // launched per worker, after its servers are up. The page-level route of `DeviceSocketTap`
  // connects to the original URL, so it reaches the worker's server through the same mapping.
  launchOptions: [
    async ({ launchOptions, workerServers }, use): Promise<void> => {
      await use({
        ...launchOptions,
        args: [
          ...(launchOptions.args ?? []),
          hostMappingArgument(PREVIEW_ORIGIN, workerServers.previewOrigin),
        ],
      });
    },
    { scope: "worker" },
  ],
  devLayoutPage: async ({ page }, use): Promise<void> => {
    await use(new DevLayoutPage(page));
  },
  serverControl: async ({ request, workerServers }, use): Promise<void> => {
    await use(new ServerControl(request, workerServers));
  },
  session: async ({ serverControl }, use): Promise<void> => {
    const created = await serverControl.createSession();
    const instructor = await InstructorConnection.join(created, serverControl);
    try {
      await use({ ...created, instructor });
    } finally {
      instructor.close();
    }
  },
});

export { expect } from "@playwright/test";
