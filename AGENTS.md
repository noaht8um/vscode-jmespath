# AGENTS.md

## Purpose

Guidance for AI coding agents working in this repository.

## Guardrails

- Keep changes narrow and behavior-focused.
- Do not change formatter semantics without adding/updating tests.
- Prefer fixture-based tests for syntax/formatting output.
- Run `npm run verify` before concluding any implementation task.

## Required Validation

- Compile succeeds.
- Test suite passes.
- If packaging behavior changed, run `npm run package:vsix`.

## Dialect Rules

- `standard` mode must remain strict.
- `roarpath` mode must keep `~` root behavior and legacy literal compatibility.
- `auto` mode must remain standard-first fallback.

## Change Hygiene

- Avoid mixing large refactors with feature work.
- Preserve docs parity when adding/changing settings.
- Do not commit generated artifacts from local tooling unless explicitly requested.
