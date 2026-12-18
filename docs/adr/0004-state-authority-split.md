# 0004 Server owns the patient, devices own device state

Status: accepted

## Context

The old version kept overlapping copies of patient and device state on server
and clients, causing sync glitches and races.

## Decision

- The server is the single authority for the patient model (rhythm, vitals,
  trends, attachments, effects of actions) and the scenario runtime.
- Each device is the single authority for its own state (mode, charge, menus,
  alarms, settings). It reports a status summary for the instructor view but
  the server never changes device state except through documented instructor
  commands (setup profile, simulated battery).
- Devices generate waveforms locally from patient parameters with seeded
  generators and one shared session time base.
- Snapshots carry a sequence number; stale snapshots are dropped.

## Consequences

- No samples are streamed; bandwidth is tiny.
- Effects that need device-local timing (pacing pulses, sync shocks, shock
  artefacts) are computed on the device from server-provided parameters.
