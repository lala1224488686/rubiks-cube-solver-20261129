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
