import { randomInt } from "node:crypto";
import process from "node:process";

import { systemClock, systemWallClock } from "@openresus/kernel";

import { bootstrap } from "./bootstrap.js";
import { systemSecureRandom } from "./security/system-secure-random.js";

const SEED_RANGE = 2 ** 32;

const running = await bootstrap({
  env: process.env,
  clock: systemClock,
  wallClock: systemWallClock,
  secureRandom: systemSecureRandom,
  rngSeed: randomInt(SEED_RANGE),
  signals: process,
  writeError: (text: string): void => {
    process.stderr.write(`${text}\n`);
  },
});
process.exitCode = running === undefined ? 1 : await running.stopped;
