# Roadmap

Work that closes the gaps the README lists under "Limits" without making the mod heavy again. Each item is sized for one development session and can be picked up on its own.

Versions before 1.0 closed most of these gaps properly and grew to about 14,000 lines of hooks and 18,000 of tests (in the git history, up to commit `9420d47`). So the bar for an item here is: it fits the three source files and the one test file, it catches an honest mistake, and it adds no dependency, option or subsystem. What does not clear that bar is under [Not planned](#not-planned), with the reason.

## Items

| # | Item | Closes | Size | Needs a decision first | Status |
| :- | :- | :- | :- | :- | :- |
| 1 | [Stop block rules firing on a mention](#1-stop-block-rules-firing-on-a-mention) | part of "a mention is read as a command" | ~3 lines | yes | open |
| 2 | [See a plain `git push` on main](#2-see-a-plain-git-push-on-main) | "a plain `git push` on main is not seen" | ~20 lines | yes | open |
| 3 | [Point at `permissions.deny` for reads](#3-point-at-permissionsdeny-for-reads) | "reading `.env` meets no rule" (by documentation) | 1 README line | no | open |
| 4 | [Review shell scripts as they are written](#4-review-shell-scripts-as-they-are-written) | part of "a script is a script" | ~6 lines | no | open |
| 5 | [A council rule for reads](#5-a-council-rule-for-reads-optional) (optional) | "reading `.env` meets no rule" (by a rule) | ~11 lines | yes | open |
| 6 | [Remember an approval within a turn](#6-remember-an-approval-within-a-turn-optional) (optional) | part of "a review costs a model call" | ~7 lines | yes | open |
| 7 | [Show the whole combat log](#7-show-the-whole-combat-log-optional) (optional) | part of "nothing is written to disk" | ~3 lines | no | open |

Sizes are source lines; tests and README lines come on top. Items 1 to 4 are in the order worth doing them. Items 5 to 7 are small enough to fit, but each waits on a reason to want it.

## Picking one up

- One item per session, on its own branch. Set its status to `done` in the table in the same commit.
- Read `.claude/CLAUDE.md` first. Do not load the mod into the session that edits it.
- Where an item says "Decide first", settle that with the owner before writing code.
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

`rm-root` does not have the problem: it is anchored to where a command starts (`START`). The other two are not.

**Decide first.** The simple anchor narrows a block rule: `git -C repo push --force origin main` would go to Aragorn instead of being blocked. Either accept that, or have the pattern also read git options that take a value (`-C <dir>`, `-c <k=v>`). No test is weakened either way.

**Do.** In `hooks/rules.ts`:

- `force-push-main`: `push` must be git's subcommand at the start of a command (`START`, `git`, options, `push`), not any `push` later in the segment.
- `disk-write`: put `START` before the `dd` branch, as the `mkfs` branch already has.
- Leave the council rules alone. `force-push` and `push-main` stay unanchored, so a mention still goes to Aragorn; anchoring `rm-recursive` would lose `xargs rm -r` and `then rm -rf` to save a cheap review.

**Tests.** `COMMANDS` lines for the four commands above, each expecting the council rule it falls to (or passing, for the `dd` one). The existing lines for `git push --force origin main`, `git push -f origin refs/heads/main` and `sudo mkfs.ext4 /dev/sdb1` must still hold.

**README.** One line under "Limits": a mention costs a review; it is never blocked outright.

**Done when.** The four commands are no longer blocked, every existing block test passes unchanged, and a real force push to main is still refused.

## 2. See a plain `git push` on main

**Why.** `git push`, `git push origin` and `git push -u origin HEAD` pass untouched whatever branch is checked out. Claude committing on main without noticing and then pushing is the likeliest way to push to main by mistake.

**Decide first.**

- This is the first time the 1.0 mod runs a process (one `git rev-parse`). `hooks/register.ts` is the only file that may.
- A bare force push while on main becomes `force-push-main`, a block.
- An unknown branch (git fails, times out, detached HEAD) counts as main, so the push is reviewed.

**Check first.** That `$.process.run` and its `process.run` test event exist on the current engine. The old design used both; 1.0 uses neither, and the API is early access. If they are gone, this item is blocked: say so and stop.

**Do.**

- `hooks/rules.ts` (stays pure): export a pattern for a push that names no branch, and let `matchesOf` take an optional current branch. With `main` or `master`, a bare push matches `push-main` and a bare force push matches `force-push-main`.
- `hooks/register.ts`: when the command is a bare push, run `git rev-parse --abbrev-ref HEAD` in the session's folder with a short timeout and pass the answer in. No other command pays for it.
- `/council test git push`: read the branch too, or say the answer depends on it.

**Tests.** Two pure tests on `matchesOf` (bare push with branch `main`, with branch `feature`). Three gate tests with the world answering `process.run`: on main it goes to Aragorn, on a feature branch it runs with no model call, and with git failing it is reviewed. The last belongs beside the "the gate failing refuses the call" tests.

**README.** Reword the "Limits" line and the push entry in the council table. What stays a limit: a `cd` or `git -C` earlier in the command, another worktree, `push.default` settings, and a protected branch with another name (the extra council pattern covers that).

**Done when.** A bare push on main is reviewed, a bare push on a feature branch costs nothing, and a failed lookup never lets the push through unreviewed.

**From the old design.** It read the branch the same way, with a 5-second limit, and treated unknown as protected. Keep those. Leave out what grew around it: the refspec parser, per-repository rules, and the preview of commits a push would send.

## 3. Point at `permissions.deny` for reads

**Why.** `Read .env`, `cat .env` and `source .env` meet no rule, and the file's contents land in the conversation. Claude Code already has the right tool for this: a `permissions.deny` entry such as `Read(./.env)`. It is enforced by the security boundary, costs no model call, and cannot be talked round.

**Do.** Extend the "Limits" line about reads to say so, with one example entry. No code, no tests.

**Done when.** The README tells a reader what to do about reads in one or two sentences.

## 4. Review shell scripts as they are written

**Why.** `rm -rf "$DIR"` typed as a command is seen; `bash cleanup.sh` is not. The honest case is Claude writing `scripts/clean.sh` with a wide delete in it and then running it. A heredoc (`cat > clean.sh <<EOF`) is already seen, since its body is command text. A `Write` of the same file is not.

**Do.** In `hooks/rules.ts`: when a write's path ends in `.sh`, `.bash` or `.zsh`, the command rules also read what is written. Council tier only: a block rule on file contents would refuse a script that merely documents `rm -rf /`. The reviewer is already sent the written text.

**Tests.** A small table beside `PATHS`: a write of `clean.sh` holding `rm -rf "$DIR"` goes to Gandalf, the same text in `notes.md` passes, a harmless script passes, and a script holding `rm -rf /` is reviewed, not blocked.

**README.** One line under "Limits", one example in Gandalf's row. What stays a limit: a script already in the repository, `python -c`, `make` targets, `package.json` scripts, and anything that is not shell.

**Before merging.** This adds reviews to ordinary work, since most cleanup scripts hold an `rm -r`. Run it in shadow mode on a real project for a few days and look at the meter.

**Done when.** The four table cases pass and no existing test changes.

**From the old design.** It tracked the scripts Claude wrote in the session, read a script from disk when a call ran it, cut it to 120 lines and refused one too long to review. Reading the write itself gets the honest case with no state and no file read.

## 5. A council rule for reads (optional)

Only if item 3 turns out not to be enough.

**Decide first.** 1.0 left reads out on purpose: the code says a read "is nobody's business here", and the test "path rules are about writes: a read meets none" pins it. That test would change. It is not one of the three that must hold, but reversing the decision is the owner's call.

**Do.** In `hooks/rules.ts`: a third value for a rule's `on` (`read`), filled by `callOf` for the Read tool; one Legolas rule over `.env`, key files, `.ssh` and `.aws/credentials`; one command rule for `cat`, `head`, `source` and friends on `.env`. Council tier. In `hooks/council.ts`: the reviewer's prompt says "read", not "written".

**Tests.** `PATHS`-style lines for reads, two `COMMANDS` lines, `.env.example` still passing, and the changed test above.

**README.** The council table (Legolas) and "Limits".

**Done when.** A read of `.env` goes to Legolas, a read of `.env.example` and of `src/app.ts` passes with no model call.

## 6. Remember an approval within a turn (optional)

Only if the meter in `/council` shows the same gated call being reviewed more than once in a turn. Nobody has shown that yet.

**Decide first.** "Only the person's own command loosens anything" has a test. A cache lets a call run on a reviewer's earlier word. It does not weaken that test, but it sits close to it.

**Do.** One list of approved call keys in the state, cleared where `forPrompt` already clears the wipes; a hit runs the call and logs it. `hooks/council.ts`, `hooks/register.ts`, `types/index.d.ts`. A refusal is never remembered.

**Tests.** One: the same approved call twice makes one model request, and after a new message from the person it is reviewed again.

**README.** One clause in the "Limits" line about cost.

**Done when.** The new test passes and the wipes, lockout and "only the person" tests pass unchanged.

## 7. Show the whole combat log (optional)

**Why.** The state keeps 30 entries and `/council` prints 10. Nothing goes to disk, so in shadow mode the other 20 are out of reach.

**Do.** Let `/council` take a number and print up to that many of the entries it already keeps. `hooks/council.ts` and `hooks/register.ts`; update the command's argument hint.

**Tests.** One: after twelve gated calls, `/council 30` lists twelve and `/council` lists ten.

**README.** The `/council` row in "Commands".

**Done when.** The person can copy the full log out of a session before it ends.

## Not planned

These would bring back what 1.0 removed. They stay limits, and the README already says so.

| Gap | Why not |
| :- | :- |
| Telling a mention from a command in council rules | Needs a shell parser; the old one was 2,369 lines. The cost today is one cheap review. Item 1 covers the case that hurts. |
| Scripts already in the repository, inline code, other languages | Needs file reads in the gate, size limits and an interpreter table. Item 4 covers what Claude writes. |
| A reviewer that cannot be wrong or talked round | It is a model reading text Claude wrote. The call is already fenced as data, and block rules and Gollum never reach a model. The lever is the model option; a rule that proves too important for a model's judgement moves to the block tier, one word in `RULES`. |
| An audit log on disk | Needs a location, redaction beyond Gollum's shapes, rotation and an option in the manifest. The old one was `audit.ts` plus `redact.ts`, about 570 lines, with two commands on top. Item 7 is the small version. |
| Reviews that cost nothing | A review is one short model call by design. `haiku` is the cheap setting; item 6 trims repeats. |
