import process from "node:process";

import { createPatientCatalogue } from "@openresus/physiology";

import { scenarioReferencesOf } from "../../domain/scenarios/scenario-references.js";
import { openScenarioFile } from "./read-file.js";
import { runScenarioCheck } from "./scenario-check.js";

process.exitCode = await runScenarioCheck({
  files: process.argv.slice(2),
  references: scenarioReferencesOf(createPatientCatalogue()),
  openFile: openScenarioFile,
  writeOut: (line: string): void => {
    process.stdout.write(`${line}\n`);
  },
  writeError: (line: string): void => {
    process.stderr.write(`${line}\n`);
  },
});
