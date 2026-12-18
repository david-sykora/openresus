import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { createInterface } from "node:readline";

import { io } from "socket.io-client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";

import {
  BUNDLE_DIRECTORY,
  BUNDLE_FILE_NAME,
  FONT_LICENCE_FILE_NAME,
  LICENCE_FILE_NAME,
  MIGRATIONS_DIRECTORY_NAME,
  NOTICES_FILE_NAME,
  buildServerBundle,
} from "./build-bundle.js";

import type { ChildProcess } from "node:child_process";
import type { Readable } from "node:stream";

/** Building and starting the bundle takes a few seconds; a slow machine gets a lot of room. */
const SMOKE_TIMEOUT_MS = 90_000;
const LISTENING_MESSAGE = /Server listening at http:\/\/127\.0\.0\.1:(\d+)/u;
const INDEX_HTML = "<!doctype html><title>fixture</title>";
const MIGRATIONS_SOURCE = join(import.meta.dirname, "..", "..", MIGRATIONS_DIRECTORY_NAME);
const REPOSITORY_ROOT = join(import.meta.dirname, "..", "..", "..", "..");
/** The comment esbuild writes above the code of every npm module of the bundle. */
const MODULE_COMMENT = /^ *\/\/ \S*node_modules\/(\S+)$/gmu;
const HealthSchema = z.object({ status: z.literal("ok") });

/** A started bundle: the child process and the port the operating system gave it. */
interface RunningBundle {
  readonly process: ChildProcess;
  readonly port: number;
}

let workDirectory = "";
let running: ChildProcess | undefined;
let errorOutput = "";

beforeEach(() => {
  workDirectory = mkdtempSync(join(tmpdir(), "openresus-bundle-"));
  errorOutput = "";
});

afterEach(async () => {
  const child = running;
  running = undefined;
  if (child?.exitCode === null && child.signalCode === null) {
    const exited = new Promise<void>((resolve) => {
      child.once("exit", () => {
        resolve();
      });
    });
    child.kill("SIGKILL");
    await exited;
  }
  rmSync(workDirectory, { recursive: true, force: true });
});

function importSources(bundleText: string): readonly string[] {
  return [...bundleText.matchAll(/^import\s[^"'\n]*?["']([^"']+)["'];?$/gmu)].map(
    (match) => match[1] ?? "",
  );
}

/** The names of the npm packages whose code is in the bundle. */
function npmPackages(bundleText: string): readonly string[] {
  const names = [...bundleText.matchAll(MODULE_COMMENT)].map((match) => {
    const [first = "", second = ""] = (match[1] ?? "").split("/");
    return first.startsWith("@") ? `${first}/${second}` : first;
  });
  return [...new Set(names)];
}

async function readPort(output: Readable): Promise<number> {
  for await (const line of createInterface({ input: output })) {
    const port = LISTENING_MESSAGE.exec(line)?.[1];
    if (port !== undefined) {
      return Number(port);
    }
  }
  throw new Error("the bundled server ended before it listened");
}

function writeWebRoot(): string {
  const webRoot = join(workDirectory, "web");
  mkdirSync(join(webRoot, "assets"), { recursive: true });
  writeFileSync(join(webRoot, "index.html"), INDEX_HTML);
  writeFileSync(join(webRoot, "assets", "app-abc123.js"), "export {};\n");
  return webRoot;
}

/** Starts `node <bundle>` with only what it needs: a folder without `node_modules`, a free port. */
async function startBundle(bundlePath: string, webRoot: string): Promise<RunningBundle> {
  const child = spawn(process.execPath, [bundlePath], {
    cwd: workDirectory,
    env: {
      PORT: "0",
      OPENRESUS_DB_PATH: join(workDirectory, "openresus.sqlite"),
      PUBLIC_ORIGIN: "http://localhost:8080",
      WEB_ROOT: webRoot,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  running = child;
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (text: string) => {
    errorOutput += text;
  });
  return { process: child, port: await readPort(child.stdout) };
}

async function stopBundle(bundle: RunningBundle): Promise<number | null> {
  const exited = new Promise<number | null>((resolve) => {
    bundle.process.once("exit", (code) => {
      resolve(code);
    });
  });
  bundle.process.kill("SIGTERM");
  return exited;
}

describe("buildServerBundle", () => {
  it(
    "writes one bundle file that imports only node built-ins, and the migrations",
    async () => {
      const outDirectory = join(workDirectory, "out");
      const built = await buildServerBundle({ outDirectory });
      expect(built.bundlePath).toBe(join(outDirectory, BUNDLE_DIRECTORY, BUNDLE_FILE_NAME));
      expect(built.migrationsDirectory).toBe(join(outDirectory, MIGRATIONS_DIRECTORY_NAME));
      expect(readdirSync(join(outDirectory, BUNDLE_DIRECTORY))).toEqual([BUNDLE_FILE_NAME]);
      expect(readdirSync(built.migrationsDirectory)).toEqual(readdirSync(MIGRATIONS_SOURCE));
      const sources = importSources(readFileSync(built.bundlePath, "utf8"));
      expect(sources.length).toBeGreaterThan(0);
      expect(sources.filter((source) => !source.startsWith("node:"))).toEqual([]);
    },
    SMOKE_TIMEOUT_MS,
  );

  it(
    "SE-07 writes the GPL text, the font licence and a notice for every npm package of the bundle",
    async () => {
      const outDirectory = join(workDirectory, "out");
      const built = await buildServerBundle({ outDirectory });
      expect(built.noticesPath).toBe(join(outDirectory, NOTICES_FILE_NAME));
      const notices = readFileSync(built.noticesPath, "utf8");
      const names = npmPackages(readFileSync(built.bundlePath, "utf8"));
      expect(names.length).toBeGreaterThan(50);
      expect(names.filter((name) => !notices.includes(`\n${name} `))).toEqual([]);
      // A prebuilt file of one package carries this one; only its source map tells.
      expect(notices).toMatch(/\nminimatch \S+ \(included in glob \S+\)\n/u);
      expect(notices).not.toContain(REPOSITORY_ROOT);
      expect(readFileSync(join(outDirectory, LICENCE_FILE_NAME), "utf8")).toBe(
        readFileSync(join(REPOSITORY_ROOT, "LICENSE"), "utf8"),
      );
      expect(readFileSync(join(outDirectory, FONT_LICENCE_FILE_NAME), "utf8")).toContain(
        "SIL OPEN FONT LICENSE Version 1.1",
      );
    },
    SMOKE_TIMEOUT_MS,
  );

  it(
    "replaces the files of an earlier build",
    async () => {
      const outDirectory = join(workDirectory, "out");
      await buildServerBundle({ outDirectory });
      writeFileSync(join(outDirectory, MIGRATIONS_DIRECTORY_NAME, "9999_stale.sql"), "select 1;");
      writeFileSync(join(outDirectory, BUNDLE_DIRECTORY, "stale.mjs"), "");
      writeFileSync(join(outDirectory, "keep.txt"), "not ours");
      const built = await buildServerBundle({ outDirectory });
      expect(readdirSync(built.migrationsDirectory)).toEqual(readdirSync(MIGRATIONS_SOURCE));
      expect(readdirSync(join(outDirectory, BUNDLE_DIRECTORY))).toEqual([BUNDLE_FILE_NAME]);
      expect(readFileSync(join(outDirectory, "keep.txt"), "utf8")).toBe("not ours");
    },
    SMOKE_TIMEOUT_MS,
  );

  it(
    "the bundle starts alone, answers /api/health, / and a WebSocket and stops on SIGTERM",
    async () => {
      const built = await buildServerBundle({ outDirectory: join(workDirectory, "out") });
      const bundle = await startBundle(built.bundlePath, writeWebRoot());
      const origin = `http://127.0.0.1:${String(bundle.port)}`;

      const health = await fetch(`${origin}/api/health`);
      expect(health.status).toBe(200);
      expect(HealthSchema.parse(await health.json())).toEqual({ status: "ok" });

      const index = await fetch(`${origin}/`);
      expect(index.status).toBe(200);
      expect(await index.text()).toBe(INDEX_HTML);

      const route = await fetch(`${origin}/d/ABC123`, { headers: { accept: "text/html" } });
      expect(route.status).toBe(200);
      expect(await route.text()).toBe(INDEX_HTML);

      const unknown = await fetch(`${origin}/api/unknown`, { headers: { accept: "text/html" } });
      expect(unknown.status).toBe(404);

      const socket = io(`${origin}/session`, {
        forceNew: true,
        reconnection: false,
        transports: ["websocket"],
      });
      try {
        await new Promise<void>((resolve, reject) => {
          socket.once("connect", resolve);
          socket.once("connect_error", reject);
        });
        expect(socket.io.engine.transport.name).toBe("websocket");
      } finally {
        // The probe is done; close the connection so the server can stop gracefully.
        socket.disconnect();
      }

      expect(await stopBundle(bundle)).toBe(0);
    },
    SMOKE_TIMEOUT_MS,
  );

  it(
    "the bundle refuses to start when WEB_ROOT has no index.html",
    async () => {
      const built = await buildServerBundle({ outDirectory: join(workDirectory, "out") });
      const emptyRoot = join(workDirectory, "empty");
      mkdirSync(emptyRoot);
      await expect(startBundle(built.bundlePath, emptyRoot)).rejects.toThrow(
        "ended before it listened",
      );
      expect(errorOutput).toContain("WEB_ROOT: must contain index.html");
    },
    SMOKE_TIMEOUT_MS,
  );
});
