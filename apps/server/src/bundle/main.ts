import { join } from "node:path";
import process from "node:process";

import { buildServerBundle } from "./build-bundle.js";

const REPOSITORY_ROOT = join(import.meta.dirname, "..", "..", "..", "..");

/** Command `pnpm build:server`: writes the bundle, the migrations and the licence files to `dist/` of the repository. */
const built = await buildServerBundle({ outDirectory: join(REPOSITORY_ROOT, "dist") });
process.stdout.write(
  `server bundle: ${built.bundlePath}\nmigrations: ${built.migrationsDirectory}\nnotices: ${built.noticesPath}\n`,
);
