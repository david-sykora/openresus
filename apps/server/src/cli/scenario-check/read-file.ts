import { openAsBlob } from "node:fs";

/** A file whose size is known before its bytes are read. */
export interface ScenarioFileSource {
  readonly size: number;
  readonly arrayBuffer: () => Promise<ArrayBuffer>;
}

/**
 * Opens a file of the author for reading. It only reads: the command never writes a file. The size
 * is known first, so a file over the limit of the import is not read at all. The path is what the
 * author typed on their own machine, not input of a network client.
 *
 * @param file - The path the author gave.
 * @returns The file, not yet read.
 * @throws {Error} The error of the file system when the file does not exist.
 */
export async function openScenarioFile(file: string): Promise<ScenarioFileSource> {
  return openAsBlob(file);
}
