# Device open questions

## What this file is

An entry is one thing that the specification does not settle about how the device behaves. Each
entry is a question with a **working default**: the behaviour that the simulator implements, so the
device always does something defined and nothing is decided silently. The statuses mean:

- `open`: new. The simulator does what the working default says, which is the smallest reasonable,
  safe behaviour; nobody has confirmed it yet.
- `adopted`: the working default is confirmed as the behaviour of the simulator.
- `resolved`: the question is answered, and the specification and the code follow the answer.
- `out-of-scope`: the entry belongs to a feature that is not simulated (see
  [`docs/ideas.md`](../../ideas.md)).
- `obsolete`: the entry no longer applies.

Rules:

- When the specification does not say what the device does, specify and implement the smallest
  reasonable, safe behaviour, and add an entry with status `open` that names it as the working
  default.
- Write the entry so that a reader who knows the device can answer it: what is unknown, and what the
  simulator does now.

**How to answer a question.** Open an issue or a pull request in the repository (see the
[README](../../../README.md)) that names the device and the entry (`OQ-nnn`) and describes the
behaviour in your own words. Do not name a manufacturer or a product, and do not paste text or
pictures made by others.

| ID  | Question | Working default | Status |
| --- | -------- | --------------- | ------ |
