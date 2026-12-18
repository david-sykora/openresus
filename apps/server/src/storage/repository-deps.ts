import type { WallClock } from "@openresus/kernel";

import type { StorageLogger } from "./row-reader.js";
import type { DatabaseSync } from "node:sqlite";

/** What every repository is built from. */
export interface RepositoryDeps {
  /** The open, migrated database. */
  readonly db: DatabaseSync;
  /** Source of the timestamps of new and changed records. */
  readonly wallClock: WallClock;
  /** Receives reports of corrupt rows. */
  readonly logger: StorageLogger;
}
