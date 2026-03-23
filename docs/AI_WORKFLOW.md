# AI / Codex Workflow

This project is intentionally friendly to AI-assisted iteration, but only with strict safety rails.

## Recommended Codex Loop

1. Describe the behavior change in terms of input -> expected output.
2. Add failing fixture/tests first (or in same change set).
3. Implement the smallest code change that passes tests.
4. Run `npm run verify`.
5. Summarize what changed, what was validated, and any known risk.

## Prompting Guidelines

- Ask for narrow, behavior-scoped changes.
- Require test updates in the same request.
- Require command output for `npm run verify`.
- For parser/preprocessor work, ask for explicit edge-case tests.

## Mandatory Gates for AI Changes

- Compile passes.
- Tests pass.
- No unrelated file churn.
- No silent behavior changes without corresponding test deltas.

## Dialect-Specific Safety

- Any change touching `formatExpression` dialect pipeline must include:
  - one standard-mode test
  - one roarpath-mode test
  - one auto-mode fallback test
- Any change touching root/literal preprocessing must include quote/literal safety tests.

## PR Review Checklist for AI Contributions

- Is behavior change clearly stated?
- Are fixtures readable and minimal?
- Are parser fallback errors still understandable?
- Is idempotency preserved?
- Is documentation updated when config/interface changes?
