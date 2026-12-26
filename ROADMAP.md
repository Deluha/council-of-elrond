# Roadmap

Work that closes the gaps the README lists under "Limits" without making the mod heavy again. Each item is sized for one development session and can be picked up on its own.

Versions before 1.0 closed most of these gaps properly and grew to about 14,000 lines of hooks and 18,000 of tests (in the git history, up to commit `9420d47`). So the bar for an item here is: it fits the three source files and the one test file, it catches an honest mistake, and it adds no dependency, option or subsystem. What does not clear that bar is under [Not planned](#not-planned), with the reason.

## Items

| # | Item | Closes | Size | Decision | Status |
| :- | :- | :- | :- | :- | :- |
| 1 | [Stop block rules firing on a mention](#1-stop-block-rules-firing-on-a-mention) | part of "a mention is read as a command" | ~3 lines | decided | done |
| 2 | [See a plain `git push` on main](#2-see-a-plain-git-push-on-main) | "a plain `git push` on main is not seen" | ~45 lines | decided | done |
| 3 | [Point at `permissions.deny` for reads](#3-point-at-permissionsdeny-for-reads) | "reading `.env` meets no rule" (by documentation) | 1 README line | none needed | done |
| 4 | [Review shell scripts as they are written](#4-review-shell-scripts-as-they-are-written) | part of "a script is a script" | ~6 lines | none needed | open |
| 5 | [Remember an approval within a turn](#5-remember-an-approval-within-a-turn-parked) | part of "a review costs a model call" | ~7 lines | decided: not now | parked |
| 6 | [Show the whole combat log](#6-show-the-whole-combat-log-optional) (optional) | part of "nothing is written to disk" | ~3 lines | none needed | done |
| 7 | [See the commands that delete a whole database](#7-see-the-commands-that-delete-a-whole-database) | database and volume deletes that meet no rule | ~2 lines | none needed | open |

Sizes are source lines; tests and README lines come on top. Items 1 to 4 are in the order worth doing them. Item 5 is parked until the meter shows a need. Item 6 is small enough to fit, but waits on a reason to want it.

The decisions were settled with the owner on 2026-12-10. Each is written under "Decided" in its item.

## Picking one up

- One item per session, on its own branch. Set its status to `done` in the table in the same commit.
- Read `.claude/CLAUDE.md` first. Do not load the mod into the session that edits it.
- Where an item says "Decided", build to that. If the work shows the decision cannot hold, stop and ask the owner; do not pick another answer.
- An item that changes what the README's council table or "Limits" says changes the README in the same commit.
- Done means both pass: `claude plugin test .` and `claude plugin validate --strict .`.
- No item here needs a version bump, a manifest change or a dependency. If one turns out to, stop and ask.

## 1. Stop block rules firing on a mention

**Why.** A council rule that matches a mention costs one review, and the member waves it through. A block rule that matches a mention refuses an honest command with no override. Checked against the 1.0.0 patterns:

| Command | Meets today |
| :- | :- |
| `git commit -m "revert the git push --force origin main from yesterday"` | `force-push-main`, blocked |
| `git log --grep "push --force" main` | `force-push-main`, blocked |
| `echo "never run git push --force origin main"` | `force-push-main`, blocked |
| `git commit -m "docs: say dd of=/dev/sda is blocked"` | `disk-write`, blocked |

`rm-root` has less of the problem: it is anchored to where a command starts (`START`), and the other two are not. An anchor does not end it. `echo "a; rm -rf /"` and a heredoc line that starts with `rm -rf /` are still blocked, and telling those apart needs a shell parser.

**Decided.** The anchored pattern also reads git options that take a value (`-C <dir>`, `-c <k=v>`), so `git -C repo push --force origin main` stays blocked. A plain anchor would have narrowed a block rule for a form Claude really writes. What the tighter pattern still misses (a quoted path with spaces, `then git push -f origin main`) falls to the unanchored `force-push` and `push-main` council rules: it is reviewed, never let through.

**Do.** In `hooks/rules.ts`:

- `force-push-main`: `push` must be git's subcommand at the start of a command (`START`, `git`, options including `-C <dir>` and `-c <k=v>`, then `push`), not any `push` later in the segment.
- Give it the `m` flag. Without it `START` finds only the first line, and a force push to main on a later line of a command would leave the block tier.
- `disk-write`: put `START` before the `dd` branch, as the `mkfs` branch already has. The third branch, `> /dev/sda`, stays as it is: a redirect does not come at the start of a command, so `echo "writes > /dev/sda are blocked"` is still blocked.
- No council rule stands behind `disk-write`. A `dd` to a disk that does not start its command (`nohup dd …`, `then dd …`) now meets no rule.
- Leave the council rules alone. `force-push` and `push-main` stay unanchored, so a mention still goes to Aragorn; anchoring `rm-recursive` would lose `xargs rm -r` and `then rm -rf` to save a cheap review.

**Tests.** `COMMANDS` lines for the four commands above, each expecting the council rule it falls to (or passing, for the `dd` one). Two more that must be blocked: `git -C repo push --force origin main` and `git -c k=v push -f origin main`. The existing lines for `git push --force origin main`, `git push -f origin refs/heads/main` and `sudo mkfs.ext4 /dev/sdb1` must still hold. One each with the command on a second line.

**README.** One line under "Limits": most mentions are reviewed or pass, and which are still refused.

**Done when.** The four commands are no longer blocked, every existing block test passes unchanged, and a real force push to main is still refused, with or without `-C` or `-c`.

## 2. See a plain `git push` on main

**Why.** `git push`, `git push origin` and `git push -u origin HEAD` pass untouched whatever branch is checked out. Claude committing on main without noticing and then pushing is the likeliest way to push to main by mistake.

**Decided.**

- The mod may run one process, `git rev-parse`, in `hooks/register.ts` only, and only for a push that names no branch.
- A bare force push becomes `force-push-main`, a block, only when the branch is known to be `main` or `master`.
- An unknown branch (git fails, times out, detached HEAD) counts as main for review: the push meets `push-main` and goes to Aragorn. It never becomes a block, since a block has no override and this one would rest on a guess.

**Do.**

- `hooks/rules.ts` (stays pure): export a pattern for a push that names no branch, and let `matchesOf` take an optional current branch. With `main` or `master`, a bare push matches `push-main` and a bare force push matches `force-push-main`. With the branch unknown, a bare push matches `push-main` and nothing more.
- `hooks/register.ts`: when the command is a bare push, run `git rev-parse --abbrev-ref HEAD` in the session's folder with a short timeout and pass the answer in. No other command pays for it.
- `/council test git push`: read the branch too, or say the answer depends on it.

**Tests.** Pure tests on `matchesOf`: a bare push with branch `main`, with branch `feature`, and with the branch unknown; a bare force push with branch `main` (blocked) and with the branch unknown (council, not blocked). Three gate tests with the world answering `process.run`: on main it goes to Aragorn, on a feature branch it runs with no model call, and with git failing it is reviewed. The last belongs beside the "the gate failing refuses the call" tests.

**README.** Reword the "Limits" line and the push entry in the council table. What stays a limit: a `cd` or `git -C` earlier in the command, another worktree, `push.default` settings, and a protected branch with another name (the extra council pattern covers that).

**Done when.** A bare push on main is reviewed, a bare push on a feature branch costs nothing, a failed lookup never lets the push through unreviewed, and a failed lookup never blocks.

**From the old design.** It read the branch the same way, with a 5-second limit, and treated unknown as protected. Keep those. Leave out what grew around it: the refspec parser, per-repository rules, and the preview of commits a push would send.

## 3. Point at `permissions.deny` for reads

**Why.** `Read .env`, `cat .env` and `source .env` meet no rule, and the file's contents land in the conversation. Claude Code already has the right tool for this: a `permissions.deny` entry such as `Read(.env)`. It costs no model call and cannot be talked round. It also blocks edits to that file, and in a shell command it covers the file commands Claude Code recognises (`cat`, `head`, `sed` and so on). The docs do not mention `source`, and they say a script that opens the file, or a `grep -r` over its folder, is not covered: that is the sandbox's job.

This is the mod's whole answer for reads: a council rule for them is [not planned](#not-planned).

**Do.** Extend the "Limits" line about reads to say so, with one example entry. No code, no tests.

**Done when.** The README tells a reader what to do about reads in one or two sentences.

## 4. Review shell scripts as they are written

**Why.** `rm -rf "$DIR"` typed as a command is seen; `bash cleanup.sh` is not. The honest case is Claude writing `scripts/clean.sh` with a wide delete in it and then running it. A heredoc (`cat > clean.sh <<EOF`) is already seen, since its body is command text. A `Write` of the same file is not.

**Do.** In `hooks/rules.ts`: when a write's path ends in `.sh`, `.bash` or `.zsh`, the command rules also read what is written. Council tier only: a block rule on file contents would refuse a script that merely documents `rm -rf /`. The reviewer is already sent the written text.

**Tests.** A small table beside `PATHS`: a write of `clean.sh` holding `rm -rf "$DIR"` goes to Gandalf, the same text in `notes.md` passes, a harmless script passes, and a script holding `rm -rf /` is reviewed, not blocked.

**README.** One line under "Limits", one example in Gandalf's row. What stays a limit: a script already in the repository, `python -c`, `make` targets, `package.json` scripts, and anything that is not shell.

**Before merging.** This adds reviews to ordinary work, since most cleanup scripts hold an `rm -r`. Run it in shadow mode on a real project for a few days, then look at the meter and at `/council 30` (item 6), which shows whether the refusals were ones you wanted. Shadow mode judges by the reviewer's verdicts, so it also needs the reviewer to see the whole script and the log to tell the truth in shadow mode; both are fixed.

**Done when.** The four table cases pass and no existing test changes.

**From the old design.** It tracked the scripts Claude wrote in the session, read a script from disk when a call ran it, cut it to 120 lines and refused one too long to review. Reading the write itself gets the honest case with no state and no file read.

## 5. Remember an approval within a turn (parked)

**Decided.** Not now. It sits next to "only the person's own command loosens anything", and nobody has shown a repeat review costing anything. Pick it up only when the meter in `/council` shows the same gated call reviewed more than once in a turn, and say so to the owner first.

If it is built, the shape is fixed: the exact same call only, approvals only, cleared on every new message from the person, and never for block rules or Gollum.

**Do.** One list of approved call keys in the state, cleared where `forPrompt` already clears the wipes; a hit runs the call and logs it. `hooks/council.ts`, `hooks/register.ts`, `types/index.d.ts`. A refusal is never remembered.

**Tests.** The same approved call twice makes one model request, and after a new message from the person it is reviewed again. A blocked call and a Gollum refusal are refused the second time too.

**README.** One clause in the "Limits" line about cost.

**Done when.** The new tests pass and the wipes, lockout and "only the person" tests pass unchanged.

## 6. Show the whole combat log (optional)

**Why.** The state keeps 30 entries and `/council` prints 10. Nothing goes to disk, so in shadow mode the other 20 are out of reach.

**Do.** Let `/council` take a number and print up to that many of the entries it already keeps. `hooks/council.ts` and `hooks/register.ts`; update the command's argument hint.

**Tests.** One: after twelve gated calls, `/council 30` lists twelve and `/council` lists ten.

**README.** The `/council` row in "Commands".

**Done when.** The person can copy the full log out of a session before it ends.

## 7. See the commands that delete a whole database

**Why.** Gimli sees `DROP DATABASE` and `docker volume rm`, but not the everyday commands that do the same. Checked against the patterns of 2026-12-26:

| Command | Meets today |
| :- | :- |
| `docker compose down -v` | nothing |
| `docker-compose down --volumes` | nothing |
| `dropdb app` | nothing |
| `pg_restore --clean -d app backup` | nothing |
| `psql -c "TRUNCATE users"` | nothing: `sql-drop` wants the word `TABLE`, which PostgreSQL does not need |

The honest mistake is a clean-up or a restore run against the wrong database, or a `-v` added to a `down` out of habit.

**Do.** Two lines in `RULES` in `hooks/rules.ts`, both Gimli, both council tier:

- `compose-volumes`: `docker compose` or `docker-compose`, then `down` or `rm`, with `-v` or `--volumes`. A plain `down` keeps the volumes and still passes.
- `db-wipe`: `dropdb`; `pg_restore` with `-c` or `--clean`; `truncate` in the text of a `psql`, `mysql` or `mariadb` command. Not `truncate` alone: that is also a file tool and an ordinary word in a commit message.

No block rule: each of these is ordinary work on a development database, and only a reviewer can weigh which one is meant. Commands of a single framework or migration tool stay out; the extra council pattern covers those.

**Tests.** `COMMANDS` lines for the five commands above, each going to Gimli. These must still pass: `docker compose down`, `docker compose up -d`, `pg_restore -d app backup`, `pg_restore --list backup`, `truncate -s 0 app.log` and `git commit -m "truncate long names"`.

**README.** Two examples in Gimli's row of the council table.

**Done when.** The five commands are reviewed, the six others pass untouched, and no existing test changes.

## Not planned

These would bring back what 1.0 removed, or do a job something else does better. They stay limits, and the README already says so.

| Gap | Why not |
| :- | :- |
| Telling a mention from a command in council rules | Needs a shell parser; the old one was 2,369 lines. The cost today is one cheap review. Item 1 covers the case that hurts. |
| A council rule for reads | Decided against. A `permissions.deny` entry is enforced with no model and cannot be talked round; a council rule would let a model decide whether a secret file's contents enter the conversation. 1.0 left reads out on purpose, and the test "path rules are about writes: a read meets none" pins that. Item 3 is the answer. |
| Scripts already in the repository, inline code, other languages | Needs file reads in the gate, size limits and an interpreter table. Item 4 covers what Claude writes. |
| A reviewer that cannot be wrong or talked round | It is a model reading text Claude wrote. The call is already fenced as data, and block rules and Gollum never reach a model. The lever is the model option; a rule that proves too important for a model's judgement moves to the block tier, one word in `RULES`. |
| An audit log on disk | Needs a location, redaction beyond Gollum's shapes, rotation and an option in the manifest. The old one was `audit.ts` plus `redact.ts`, about 570 lines, with two commands on top. Item 6 is the small version. |
| Reviews that cost nothing | A review is one short model call by design. `haiku` is the cheap setting; item 5 would trim repeats if they ever show up. |
