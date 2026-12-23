# Changelog

## Unreleased

- The reviewer and the loot roll see the whole call, or are told how much of it was cut.
- The combat log, the meter and `/council test` say what happened, shadow mode included.
- Block rules look for the command itself, so quoting `git push --force origin main` or a `dd` line in a message no longer refuses the call. A `dd` that does not start its command is no longer matched.
- A `git push` that names no branch is treated by the branch checked out, which the mod asks git for.
- What Claude writes into a `.sh`, `.bash` or `.zsh` file is read by the council's command rules, and reviewed when one matches.
- `/council <number>` shows that many entries of the combat log.
- The README states the oldest Claude Code version that works, and more of the limits.

## 1.0.0

A rewrite. The mod is now three source files and one test file.

- Rules are plain patterns in one table (`hooks/rules.ts`); the shell parser is gone, and the README says plainly what that means.
- One reviewer per gated call: Gandalf, Aragorn, Gimli or Legolas, by the rule that matched. Gollum scans for secrets without a model.
- The loot roll (Need, Greed, Pass), wipes with a raid lockout, Leeroy mode, and loot on a commit.
- `/council`, `/council test`, `/council allow`, `/council leeroy`.
- Four options: the reviewer model, shadow mode, and one extra pattern each for the council and for blocking.
- Removed: per-project rules files and their trust model, the audit log on disk, the full council and project checks, read-only previews, plain mode, the development skills, agents and scripts.
- The mod is the repository root, so it installs with `/plugin install council-of-elrond --marketplace Deluha/council-of-elrond`.

Everything before this is in the git history, up to commit `9420d47`.
