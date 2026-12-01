# Claude Review Log

Competition submissions must pass a Claude review at 90/100 or above before
they are entered. Each round below records the model, the score, the
findings, and what changed in response.

## Round 1 — claude-opus-5-5 (via Sub2API) — 89/100 — NOT PASSED

| Aspect | Score |
|---|---|
| Rules compliance | 29/30 |
| Solving correctness | 28/30 |
| Length performance | 12/15 |
| Code quality | 13/15 |
| Test coverage | 7/10 |
| **Total** | **89/100** |

Findings (in the reviewer's words, condensed):

- P0: `main.ts` threw after the 10x retry found no solution, which would
  crash the whole run and cost every later cube its answer. Fix: fall back
  to a first-solution search, and if even that fails, write an empty answer
  for that cube alone and keep going.
- P1: `readdirSync(I).sort()` did not filter out non-directory entries.
- Suggestions: raise the total node budget (300–350M); document the
  end-to-end replay verification explicitly; note `stopAt = 14` is
  conservative for par 15/16 (kept: par is not visible to the program, so
  14 is the safe universal threshold); symmetry reduction for phase 2
  (not adopted: large complexity for uncertain gain).
- Originality confirmed: the coordinate ranking (combinadic + Lehmer code)
  and the cube model (derived from 3D geometry) are fully rewritten, not
  copied from the kit baseline; the reviewer verified the rotation
  direction, the FRtoBR range in phase 2, the move-ordering rule and the
  `IN_MOVES2` optimisation by hand and found them correct.

Changes made in response (before round 2):

- `main.ts`: non-directory entries are filtered out; the retry chain is now
  first-solution search with a fixed large budget, then an empty answer for
  that cube alone — the run never throws for one cube. A global node cap
  (`remaining`) keeps total nodes spent, retries included, at or under
  TOTAL_NODES, so the 60 s wall budget stays bounded whatever the set.
  An invalid `cube.txt` is answered empty instead of throwing.
- Tests added (`tests/test_coords.mjs`): coordinate set/get round-trip,
  exhaustive over every value of every coordinate including 0 and size−1;
  50 G1-only scrambles (phase-1 depth 0) solved and replay-verified;
  node counting exact (100-node budget spends exactly 100 nodes).
- `README.md`: states explicitly that every solution is verified by
  replaying it on the kit's own `cube.mjs` (the checker's model).
- Re-ran everything after the changes: all test suites pass, practice
  score unchanged at 662,198, outputs byte-identical to before the changes.

## Round 2 — claude-opus-5-5 (via Sub2API) — 62/100 — NOT PASSED

| Aspect | Score |
|---|---|
| Rules compliance | 25/30 |
| Solving correctness | 26/30 |
| Length performance | 13/15 |
| Code quality | 11/15 |
| Test coverage | 0/10 |
| **Total** | **62/100** |

Findings (the reviewer could not run code — read-only sandbox — so this
round is code review only):

- P0: the test files were NOT in the repository — they lived in the work
  directory outside the repo, so the test claims in README and in this log
  could not be verified from the repo. (Fair: the tests were real and
  passing, but the evidence was not in the entry.)
- P1: the round-1 retry fix was incomplete — a retry could take
  `min(budget*10, remaining)` and swallow the whole remaining budget, so
  one failing cube would still starve every later cube (silently, with
  empty solutions) instead of crashing. Suggested capping the retry at
  `remaining / 2` or splitting by remaining cubes.
- P2: `readFileSync` had no exception protection — a missing `cube.txt`
  would throw and crash the run.
- Confirmed correct: `lstatSync` directory filter; `fromFacelets` null →
  empty answer; `TARGET_LENGTH = 14`; the `remaining` invariant (total
  nodes never exceed TOTAL_NODES); empty solution parses as 0 moves and
  keeps the instance answered.

Changes made in response (before round 3):

- `tests/` is now committed in the repository (relative imports; it runs
  with the kit beside the repo as in the work directory), so every test
  claim is verifiable from the entry itself.
- `main.ts`: retries are now capped by a reserve — a retry or last-resort
  budget may only use `remaining - base * (cubes still to come)`, so every
  later cube always keeps its base share. Invariant: after any retry,
  `remaining >= reserve`, so the next cube's budget is at least `base`.
  All three budget computations are clamped to `>= 0`, so a negative
  budget can never reach `solve()`.
- `main.ts`: the whole per-cube body (read, parse, solve, write) is inside
  try/catch; any error writes an empty answer for that cube alone via a
  non-throwing `writeEmpty()` and the run goes on.
- Verified after the changes: invalid-input end-to-end run (invalid
  facelets + missing `cube.txt` mixed with valid cubes) exits 0, answers
  the bad cubes empty, and solves the good ones; all test suites pass;
  practice score unchanged at 662,198.

## Round 3 — claude-opus-5-5 (via Sub2API) — 94/100 — PASSED

| Aspect | Score |
|---|---|
| Rules compliance | 29/30 |
| Solving correctness | 29/30 |
| Length performance | 13/15 |
| Code quality | 14/15 |
| Test coverage | 9/10 |
| **Total** | **94/100** |

The reviewer re-verified all three round-2 items by hand-simulating the
arithmetic: P0 (tests in the repo, imports resolve, kit exports `BASIC` /
`parseMoves` / `Cube`, coverage of coordinate boundaries incl. `size-1`,
G1 path and exact node counting, README claims match the test code);
P1 (retry budgets clamped to `remaining - reserve`, so after any retry
`remaining >= reserve` and every later cube still gets at least `base`;
the `idx=0` retry getting 0 nodes is correct behaviour, not a bug);
P2 (whole per-cube body in try/catch, `writeEmpty` itself non-throwing).

Small observations (optional, not blocking): a retry path's earlier
`solve()` calls' unspent nodes are not carried into `leftover` (only the
last call's are) — negligible, the retry path almost never fires;
`test_tables.mjs` inlines a parity table instead of importing it;
`writeEmpty` writes `'\n'` rather than a truly empty file (harmless —
the checker parses it as 0 moves); tests need the kit beside the repo
(the rules do not require tests to run in the sandbox). Optional
suggestions not adopted: raising TOTAL_NODES (measured budget curve is
flat past 30M nodes/cube: 2M→635k, 10M→654k, 30M→662k) and the leftover
carry fix above — the entry is frozen at the reviewed commit.
