# 0014 Scenario engine as a pure reducer over the run record

Status: accepted (2026-10-31)

## Context

A scenario drives the simulated patient through phases and evaluates the team's tasks. The legacy
version kept scenario state in mutable objects shared across sessions and in timers that survived
pauses, so a paused or restarted scenario could still change the patient.
ADR 0008 chose XState statecharts for device logic. A scenario is different:

- its graph is data written by an author, not code;
- it must be replayed from the append-only run record (ADR 0011) after a server restart;
- every decision must be explainable to the instructor ("Why:").

## Decision

1. **The definition is data.** It is validated by a Zod schema in `@openresus/scenario-engine` and
   deep-frozen. A definition is never mutated; a run holds its own `EngineState`.
2. **The engine is a pure reducer**:
   `step(definition, checklist, state, input) → { state, effects, entries, refusal? }`.
   - Inputs are `started`, `tick { simulationMs, vitals, evaluations }`,
     `entry { item, evaluations, simulationMs }` and the instructor's scenario commands. An `entry`
     is any device action or instructor command of the run as a timeline item, including
     `markCriterion`, with the current evaluation of the compiled checklist; the scenario commands
     carry the same evaluation.
   - Effects are the patient commands the server applies (`setRhythm`, `setVitals`,
     `setHemodynamics`) and nothing else.
   - Entries are the scenario records to append.
   - The engine reads no clock and no random source.
   - The state changes in one place: the entries the engine produces are applied to the state by
     the same function that applies the entries of a stored record, so a live run and a replay
     cannot drift apart.
3. **Scenario time** is the simulation time of the run: it stands still while the run is
   paused. The engine works on a base the caller chooses (counted from the start of the scenario,
   or the simulation time itself) and keeps it for every input. `replay` is told where the start
   lies on that base, because the record holds only the time since the start (`scenarioMs`). Every
   timer is derived from the phase entry time and the current simulation time; the engine keeps no
   countdowns and no hidden counters. Counts and "happened" conditions are computed from the run's
   entries.
4. **Replay.** The server rebuilds `EngineState` by folding the run's entries through `step`.
   Phase changes are authoritative records (`scenarioPhaseEntered`); a replay never re-decides
   them.
5. **Tasks are the checklist.** The definition compiles to a `Checklist` of the run record. The
   engine reads task completion from `markCriterion` entries and from the AUTO matches that the
   fold already computes. There is no second evaluation model.
6. **No XState for scenarios.** Statecharts stay for device logic (ADR 0008).

## Consequences

- Every transition can be tested as a table of `(state, input) → (state, effects, entries)`.
  Property tests check that a replay of the produced entries equals the live state.
- Pause, restart and jumps cannot leave stale timers.
- A scenario file can be previewed and validated without a server (CI, the setup page).
- The server runtime is thin: it feeds the engine, applies its effects and appends its entries.
- Authors edit YAML; an in-app editor stays out of scope.

## Notes

**Note (1.0).** Ideas for later versions, among them custom libraries and an in-app scenario
editor, are in `docs/ideas.md`.
