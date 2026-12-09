# Roadmap

A plan for the seven gaps the README lists under "Limits" in 1.0.0. It is a plan only: nothing here is built yet.

The rule for every item is the one in `.claude/CLAUDE.md`: keep it small, catch honest mistakes, and do not chase a pattern someone can dodge. Versions before 1.0 tried to close most of these gaps properly and grew to about 14,000 lines of hooks and 18,000 of tests (it is all in the git history, up to commit `9420d47`). So each gap below gets the smallest fix that fits three source files and one test file, or stays a limit the README states.

## The plan

| | Gap | Decision | Why |
| :- | :- | :- | :- |
| Now | 2. A mention is read as a command | Fix for block rules only | A mention can hit a block rule, and a block rule has no override. |
| Now | 4. A plain `git push` on main | Fix | The commonest way to push to main by mistake. |
| Later | 1. A script is a script | Fix for shell scripts Claude writes | Cheap, but it adds reviews; wait for the two above to settle. |
| Later | 3. Reads meet no rule | Owner decides | 1.0 left reads out on purpose. A README line may be enough. |
| Later | 6. A review costs a call | Only if the meter shows repeats | The fix is small, but nobody has shown the cost hurts. |
| Won't fix | 5. The reviewer can be wrong | Stays a limit | It is what a model reviewer is. Block rules and Gollum are the answer. |
| Won't fix | 7. Nothing on disk | Stays a limit | A log on disk needs redaction, a location and rotation: the old design again. |

Sizes are source lines, tests not counted. Every item ends with the same gate: `claude plugin test .` and `claude plugin validate --strict .`.

## Now

### 2. A pattern cannot tell a command from a mention

**The gap.** `grep -rn "rm -rf" .` matches `rm-recursive`. For a council rule that costs one review, and the member waves it through. That is an honest false alarm, not a hole.

For a block rule it is worse, and the README does not say so. Checked against the 1.0.0 patterns:

| Command | Meets |
| :- | :- |
| `git commit -m "revert the git push --force origin main from yesterday"` | `force-push-main`, blocked |
| `git log --grep "push --force" main` | `force-push-main`, blocked |
| `echo "never run git push --force origin main"` | `force-push-main`, blocked |
| `git commit -m "docs: say dd of=/dev/sda is blocked"` | `disk-write`, blocked |

These are honest commands, refused with no override and no way through but running them by hand. `rm-root` does not have the problem, because it is anchored to where a command starts (`START`). The other two are not.

**The fix.** Anchor the block rules the way `rm-root` is.

- `force-push-main`: `push` must be git's subcommand at the start of a command (`START`, `git`, options, `push`), not any `push` later in the segment.
- `disk-write`: put `START` before the `dd` branch, as the `mkfs` branch already has.

A block pattern that no longer matches does not fall through to nothing: `force-push` and `push-main` are unanchored council rules, so every command above still goes to Aragorn. That is the right tier for a mention.

Council rules stay as they are. Anchoring `rm-recursive` would lose `xargs rm -r`, `time rm -rf` and `then rm -rf` to save a cheap review.

**Size.** About 3 lines in `hooks/rules.ts`. One README line under "Limits" (a mention costs a review; it is never blocked outright).

**Tests.** Four or five lines in `COMMANDS`: the commands in the table above, each expecting the council rule. The existing lines for `git push --force origin main` and `git push -f origin refs/heads/main` must still say `force-push-main`.

**Ask first.** Yes. No test is weakened, but two block rules get narrower: `git -C repo push --force origin main` would go to Aragorn instead of being blocked, unless the pattern also reads options that take a value. The owner should choose between the simple anchor and one that reads `-C <dir>` and `-c <k=v>`.

**From the old design.** It answered this with the shell parser: 2,369 lines in `shell.ts` that knew a quoted string from a command word, a heredoc body from its delimiter, and what `env -S` splits. That is the part 1.0 removed. An anchor is the 3-line version of the one case that matters.

### 4. A plain `git push` on main

**The gap.** `git push`, `git push origin` and `git push -u origin HEAD` pass untouched, whatever branch is checked out. Only a push that names `main` or `master` is seen. This is an honest mistake and a likely one: Claude commits on main without noticing and pushes.

**The fix.** The one fact a pattern cannot see is the current branch, so ask git for it, once, and only for a push.

- `hooks/rules.ts` (pure): export a pattern for a push that names no branch, and let `matchesOf` take an optional current branch. With a branch of `main` or `master`, a bare push matches `push-main`; a bare force push matches `force-push-main`.
- `hooks/register.ts`: when the command is a bare push, run `git rev-parse --abbrev-ref HEAD` in the session's folder with a short timeout and pass the answer in. No other command pays for it.
- An unknown branch (git fails, times out, detached HEAD) counts as main: the push goes to Aragorn. A failure must not be the way through.

Stays a limit: a `cd` or `git -C` earlier in the command, a push from another worktree, `push.default` settings that send somewhere else, and a protected branch with another name (the extra council pattern covers that).

**Size.** About 8 lines in `hooks/rules.ts`, 12 in `hooks/register.ts`. `/council test git push` should say "depends on the branch" or read it too: 2 more lines. README: reword the "Limits" line and the push entry in the council table.

**Tests.** Two pure tests on `matchesOf` (bare push with branch `main`, with branch `feature`). Three gate tests with the world answering `process.run`: on main it goes to Aragorn, on a feature branch it runs with no model call, and with git failing it is reviewed. The last one belongs with the "a failure never lets a gated call run" tests.

**Ask first.** Not under the list as written: no dependency, no manifest change. Two things to raise anyway: this is the first time the 1.0 mod runs a process, and a bare force push on main becomes a block.

**To check before starting.** That `$.process.run` and its `process.run` test event still exist on the current engine. The old design used both; 1.0 uses neither, and the API is early access.

**From the old design.** It read the branch the same way (`currentBranchOf` in the old `register.ts`, one `git rev-parse`, a 5-second limit) and treated an unknown branch as protected. Both are worth keeping. What grew around it is not: a refspec parser (`push.ts`, 121 lines), per-repository rules under a parent folder, and a preview of the commits a push would send.

## Later

### 1. A script that deletes things is a script

**The gap.** `rm -rf "$DIR"` typed as a command is seen. `bash cleanup.sh` is not, whatever the file holds. Part of this is evasion and stays one. Part is honest: Claude writes `scripts/clean.sh` with a wide delete in it, then runs it. A heredoc (`cat > clean.sh <<EOF`) is already seen, since its body is command text; a `Write` of the same file is not.

**The fix.** Read a shell script at the moment Claude writes it. When a write's path ends in `.sh`, `.bash` or `.zsh`, the command rules read what is written as well as the path rules reading the path. Council tier only: a block rule on file contents would refuse a script that merely documents `rm -rf /`. The reviewer already receives the written text.

This catches the script when it is written, not when it runs, and needs no state and no file read. Stays a limit: a script already in the repository, one written by another tool, `python -c`, `make` targets, `package.json` scripts, and any language that is not shell.

**Size.** About 6 lines in `hooks/rules.ts`. README: one line under "Limits", one example in Gandalf's row.

**Tests.** A small table beside `PATHS`: a write of `clean.sh` holding `rm -rf "$DIR"` goes to Gandalf, the same text in `notes.md` passes, a harmless script passes, and a script holding `rm -rf /` is reviewed, not blocked.

**Ask first.** No.

**Why later.** It adds reviews to ordinary work (most cleanup scripts hold an `rm -r`), so it should follow a week of shadow mode on the owner's own projects.

**From the old design.** Gandalf was given "scripts Claude wrote this session", and a script a call ran was read from disk, cut to 120 lines, and refused when too long to review. That needed session state for what Claude wrote, file reads in the gate, size limits and their error paths. Reading the write itself gets the honest case for a twentieth of the code.

### 3. Reading `.env` meets no rule

**The gap.** Path rules cover writes. `Read .env`, `cat .env` and `source .env` meet nothing, and the file's contents land in the conversation. That is an honest mistake, and a common one. It is also a deliberate line in 1.0: the code says a read "is nobody's business here", and a test pins it.

**Two answers.**

- **A README line (recommended first).** Claude Code already has the right tool: a `permissions.deny` entry such as `Read(./.env)`. It is enforced by the security boundary, costs no model call, and cannot be talked round. Say so under "Limits". No code.
- **A rule, if the owner wants the council to cover it.** A third value for a rule's `on` (`read`), filled by `callOf` for the Read tool, and one Legolas rule over `.env`, key files, `.ssh` and `.aws/credentials`. One command rule for `cat`, `head`, `source` and friends on `.env`. Council tier.

**Size.** The README line: 1 line. The rule: about 10 lines in `hooks/rules.ts`, 1 in `hooks/council.ts` (the reviewer's prompt should say "read", not "written"), and the README's council table and "Limits".

**Tests.** For the rule: `PATHS`-style lines for reads, two `COMMANDS` lines, and `.env.example` still passing. The test "path rules are about writes: a read meets none" would have to change.

**Ask first.** Yes, for the rule. The test it changes is not one of the three that must hold, but it records a design decision, and reversing it is the owner's call.

**From the old design.** It protected reads through its path scopes and judged "a reader whose output is piped on" by what followed it, which needed the parser to know which programs read. The lesson is that a read rule is only simple while it is one pattern over a path.

### 6. A review costs a model call

**The gap.** About a thousand tokens and a few seconds per gated call. Not a safety gap at all; it is the price, and only gated calls pay it. The `haiku` option already halves it.

**The fix, if one is wanted.** Remember an approval until the person's next message: an identical call approved earlier in the same turn runs without a second review. One list in the state, cleared where `forPrompt` already clears the wipes.

**Size.** About 6 lines across `hooks/council.ts` and `hooks/register.ts`, 1 in `types/index.d.ts`.

**Tests.** One: the same approved call twice makes one model request, and a new message from the person makes the next one reviewed again. A refusal is never remembered; the wipes test already covers that.

**Ask first.** Worth raising: "only the person's own command loosens anything" has a test, and a cache lets a call run on a reviewer's earlier word. It does not weaken that test, but it sits close to it.

**Why later.** Identical gated calls inside one turn look rare. The meter in `/council` counts reviews and tokens; build this only when it shows the repeats are real.

**From the old design.** It had exactly this cache, with the same lifetime, and then needed exceptions: never for a block or a revise, never for the full council, never across working folders. One reviewer and one key keep the 1.0 version free of those.

## Won't fix

### 5. The reviewer can be wrong, and can be talked round

**The gap.** The member is a model reading text Claude wrote. It can approve something it should not, with or without being pushed. This covers both honest error and deliberate evasion, and no amount of code removes it.

**What already holds.** The call sits inside a random fence and the reviewer is told it is data. The person's last message is the yardstick. A reply that is not the JSON asked for is no verdict. The reviewer can only ever turn "ask the person" into "run": block rules and Gollum never reach a model, and a wipe is counted without one.

**Why it stays.** The lever that exists is the model option (`opus` is more careful). Everything else is the old design: a full council of several reviewers, trusted data blocks, rules for cutting long input in the middle, project checks. It was more careful and it was most of the weight.

**The one thing worth doing.** A rule that keeps proving too important for a model's judgement should move to the block tier: one word in `RULES`, one test line. That is a decision per rule, not a project.

**Ask first.** Nothing planned.

### 7. Nothing is written to disk

**The gap.** The combat log (30 entries, `/council` shows 10) ends with the session. Not a safety gap: nothing runs that should not. It matters most for shadow mode, where the point is to look back over a few days.

**Why it stays.** A log on disk has to decide where it lives (in the repository it needs ignoring; outside it, which one?), strip secrets that Gollum's shapes do not cover from every command it records, and rotate. The old design did all three: `audit.ts` (166 lines), `redact.ts` (407), rotation, a log path option, `/council log` and `/council report`. It was correct, and it was a subsystem.

**If it is ever wanted.** The small version is not a file: let `/council` take a number and print up to the 30 entries it already keeps, for the person to copy. About 3 lines in `hooks/council.ts` and `hooks/register.ts`, one test.

**Ask first.** A file on disk would likely mean a new option in the manifest, which is on the list.

## Not in this plan

- No version bump or release is planned here; each "Now" item is a patch-sized change, and when to ship them is the owner's call.
- No new dependency, build step or development machinery.
- No item weakens a test for the three things that must hold. Items 2, 3, 4 and 6 touch nearby ground and say so above.
