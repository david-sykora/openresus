# 0018 A shared 12-lead view in the device SDK, drawn from the device's signal history

Status: accepted

Supersedes: 0015

## Context

ADR 0015 made device reports descriptors that the server validates and stores
and the browser draws, with a printout tray on the device page and a structured 12-lead view in
the control panel, for MonitorL15 only. The 12-lead view needs less:

- both monitors acquire a 12-lead; the result is one shared view, the same for both models, not a
  replica of any device's printout, without interpretation, measurements or ST tables;
- records live only in the device page's memory; the instructor sees only a run-record row;
- MonitorC3 shows a live 12-lead preview on its own display before it acquires.

Neither device keeps a history of the inputs of its curves today. The samplers draw from the
snapshot that is current when a frame asks, so a past window cannot be redrawn from the current
snapshot (rhythm restarts and re-anchored rates start a new beat schedule). The dependency rules
(`docs/architecture/overview.md`) let devices import `device-sdk` and `waveforms`, never
`apps/web`; `apps/web` does not depend on `waveforms`.

## Decision

1. `packages/device-sdk/src/twelve-lead/` (entry `@openresus/device-sdk/twelve-lead`) holds the
   signal history recorder, the record type, the re-sampler, the heart-rate count, the view (sheet
   and records list, Solid components drawn in the fixed stage) and the contract field through
   which a device publishes its records and asks the host to open one.
2. A device records the inputs of its ECG as segments by session time and freezes the 10 s window
   of a record from them. The re-sampler draws the record with `sampleEcgLeads` under the rule of
   the live samplers. The live samplers stay as they are.
3. `apps/web/src/device-host` only mounts the view and the records button: no new dependency
   arrow, no server storage, no report route and no `reports` table use for the 12-lead.
4. The device sends the existing device action `twelveLeadAcquired` (allowed for both models, with
   the window start, age and sex) for the run record.
5. ADR 0015 is superseded. A later printout feature (strip, shock report, Event Summary) needs a
   new decision.

## Consequences

- MonitorC3's preview and the shared view use one history and one re-sampler, so the preview shows
  exactly what `Start` keeps.
- Records are lost on reload, like other device-internal state; the run record keeps the fact that
  a 12-lead was acquired.
- The `reports` table, `report:created` and the documented report routes stay unused.

## Notes

**Note (1.0).** The consequence that the `reports` table, `report:created` and the
documented report routes stay unused is resolved: they were removed (server migration
`0005_drop_reports.sql`, protocol version 22).
