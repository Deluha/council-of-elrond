# council-of-elrond

A Claude Code mod: risky tool calls go to a council of reviewers before they run. Lord of the Rings on the council, Warcraft in the raid (loot roll, wipes, Leeroy mode). Public, MIT. The README is the manual and the design; read it first. Its "Developing" section has the file layout and the editor typecheck setup.

## Commands

```sh
claude plugin test .                 # every test, about two seconds
claude plugin validate --strict .    # the manifest and the hooks module
```

- That is the whole gate; CI runs the same two. Run both before saying a change is done.
- There is no single-test filter and no linter. All tests are in `tests/council.test.ts`, so run the lot.
- `validate --strict` also typechecks the hooks module, here and in CI. The README's editor setup is optional.

## Working here

- Do not load this mod into the session that is editing it: a bug in the gate would gate the fix.
- `hooks/rules.ts` and `hooks/council.ts` are pure. `hooks/register.ts` is the only file that touches `$`; keep it that way.
- A new rule is one line in `RULES` and one line in the test's `COMMANDS` or `PATHS` table. If it changes what the README's council table or "Limits" says, change the README in the same commit.
- Keep it small. This replaced a 14,000-line version with a shell parser; it catches honest mistakes and says so. A pattern someone can dodge is not a bug to chase.
- What must hold: a failure never lets a gated call run, block rules and Gollum have no override, and only the person's own command (`composer` or `bridge` origin) loosens anything. Each has a test; keep them.
- Public repository: no real secrets in tests (join fake ones from halves), nothing personal.

## Ask first

- Weakening or removing a test for one of the three things that must hold, or a block rule.
- Renaming the CI jobs: their names are the status checks the rule on `main` requires.
- A version bump, a release, or a change to `.claude-plugin/` (the manifest and the marketplace entry).
- Adding a dependency, a build step, or development machinery. 1.0 removed the development scripts, skills, agents and hooks on purpose.
- Anything that rewrites history or pushes to `main`.

## Sessions

- `/clear` between unrelated tasks.

## Compact instructions

When compacting, keep: the person's decisions, the task and its acceptance criteria, the files changed and what is left to do, and the output of any failing check. Drop: file dumps and finished exploration.
