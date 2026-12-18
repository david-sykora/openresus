/**
 * The preview server of the end-to-end setup: it serves the production build of the web app
 * (built once per run, `global-setup.config.ts`) and forwards `/api` and the Socket.IO paths,
 * with the WebSocket upgrade, to the session server of the same worker. The web app calls the
 * session server on the origin it was loaded from, so it needs this forwarding.
 *
 * It listens on a port the operating system assigns and reports it in one ready line on its
 * standard output. It ends with the process that started it (`parent-guard.ts`).
 *
 * Vite is a dependency of the web app, not of the repository root, so it is loaded from there.
 */
import { createRequire } from "node:module";
import { join } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

import {
  E2eConfigError,
  formatReadyLine,
  parsePreviewOptions,
} from "../../tools/e2e-config/src/index.js";
import { stopWhenParentIsGone } from "./parent-guard.js";

import type { PreviewOptions } from "../../tools/e2e-config/src/index.js";
import type { AddressInfo } from "node:net";

/** Exit code when the options are invalid or Vite cannot be loaded. */
const EXIT_FAILURE = 2;

/** The part of Vite's preview server this file uses. */
interface RunningPreview {
  readonly httpServer: AddressSource;
  readonly close: () => Promise<void>;
}

/** What reports the address a server is bound to. */
interface AddressSource {
  readonly address: () => AddressInfo | string | null;
}

/** The part of the Vite module this file uses. */
interface VitePreviewModule {
  readonly preview: (config: PreviewConfig) => Promise<RunningPreview>;
}

/** Vite's inline configuration, as far as this file sets it. */
interface PreviewConfig {
  readonly root: string;
  readonly logLevel: "warn";
  readonly preview: PreviewSettings;
}

interface PreviewSettings {
  readonly host: string;
  readonly port: number;
  readonly strictPort: true;
  readonly proxy: Readonly<Record<string, ProxyEntry>>;
}

interface ProxyEntry {
  readonly target: string;
  readonly ws?: boolean;
}

function isVitePreviewModule(value: unknown): value is VitePreviewModule {
  return (
    typeof value === "object" &&
    value !== null &&
    "preview" in value &&
    typeof value.preview === "function"
  );
}

async function loadVite(webRoot: string): Promise<VitePreviewModule> {
  const requireFromWeb = createRequire(join(webRoot, "package.json"));
  const loaded: unknown = await import(pathToFileURL(requireFromWeb.resolve("vite")).href);
  if (!isVitePreviewModule(loaded)) {
    throw new Error("The vite module of the web app has no preview function.");
  }
  return loaded;
}

function boundPort(address: AddressInfo | string | null): number {
  if (address === null || typeof address === "string") {
    throw new Error("The preview server is not listening on a TCP port.");
  }
  return address.port;
}

async function run(options: PreviewOptions): Promise<void> {
  const webRoot = join(import.meta.dirname, "..", "..", "apps", "web");
  const vite = await loadVite(webRoot);
  const server = await vite.preview({
    root: webRoot,
    logLevel: "warn",
    preview: {
      host: options.host,
      port: options.port,
      strictPort: true,
      proxy: {
        "/api": { target: options.apiOrigin },
        "/socket.io": { target: options.apiOrigin, ws: true },
      },
    },
  });
  const stopped = new Promise<void>((resolve) => {
    process.once("SIGTERM", () => {
      void server.close().finally(resolve);
    });
    process.once("SIGINT", () => {
      void server.close().finally(resolve);
    });
  });
  process.stdout.write(
    formatReadyLine({ event: "e2e-preview-ready", port: boundPort(server.httpServer.address()) }),
  );
  await stopped;
}

try {
  const options = parsePreviewOptions(process.env);
  stopWhenParentIsGone();
  await run(options);
} catch (error: unknown) {
  // Invalid options or a failed start: say why on the error output; the fixture reports it with the test run.
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = error instanceof E2eConfigError ? EXIT_FAILURE : 1;
}
