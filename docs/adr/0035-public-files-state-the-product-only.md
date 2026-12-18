# 0035 Public files state the product only: no working notes and no internal ids

Status: accepted (2026-12-17)

Supersedes: 0033 in part (identifiers of internal records in public files); everything else of 0033
stands

## Context

ADR 0033 publishes the files of the development repository without its private folders. A file
written during development easily carries the marks of the work: ids of tasks, decisions and review
findings, dates of decisions, notes on how a change was made. A reader of the public repository
cannot look these ids up. They hide the ids that matter, and a comment that gives an id instead of a
reason explains nothing.

## Decision

1. **A public file states what the simulator does and why.** It holds no working notes, no plan, no
   history of how a change was made and no sentence on who decided it and when. The reason of a
   behaviour stays, in plain words.
2. **Ids that stay** are the ones a reader can look up in the repository: requirement ids
   (of the devices, the app, the container image `DK-` and the Raspberry Pi image `PI-`), the rows of
   the transition tables and the screens of the screen catalogue (`SC-`) of a device, the open
   questions (`OQ-`, `SC-OQ-`), the modelling decisions of a device (`MD-`), ADR numbers and the
   rules of the standards (`TS-`, `UI-`, `TE-`, `SE-`). An id family that no public document defines
   is not used. [`docs/README.md`](../README.md) lists the families.
3. **Test titles** start with a requirement id only when the test checks that requirement. Every
   other test is named after the behaviour it checks.
4. **Unknown device behaviour** is the smallest reasonable, safe behaviour, with an open question
   that names it as the working default.
5. **Documents and comments are English** and name a control by its English label. Text in another
   language stands only in the catalogues, in the scenario translations and in the tests of that
   language.

## Consequences

- An open question, an ADR and a requirement are the places for what a later reader needs; a
  question that a change raises becomes one of them.
- The history of a change is in the description of its pull request and in its commit.
- The conformance matrix has no planning column: a row is a requirement, its specification, its
  tests and its status.
- Comments and test titles are shorter, and a search for an id leads to its definition.
