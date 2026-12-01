# Rubik's Cube Solver

A fast, deterministic 3x3x3 Rubik's Cube solver in TypeScript (Node 22, no
dependencies), built for make.fun's **"Build the best Rubik's Cube solver,
29 November 2026"** bounty (rubiks-cube-solver-01-run-20261129, $175 in USDC).

One program answers all 10 cubes of a set in a single run: it reads
`/input/<id>/cube.txt` (Kociemba facelet string) and writes
`/output/<id>/solution.txt` (moves separated by spaces, half-turn metric).

## Algorithm

**Kociemba's two-phase algorithm**, implemented from scratch (see NOTICE for
the algorithm's origin and prior implementations):

- **Cube model** (`cube.ts`): the cube is derived from 3D geometry — each of
  the 54 stickers is a point with an outward normal, and a face turn is a
  90° rotation of one layer. The cubie model (corner/edge permutation and
  orientation) is derived from the sticker model by turning the solved cube
  once per face, so no move table is transcribed by hand.
- **Phase 1** (`twophase.ts`): iterative-deepening search (IDA*) into the
  subgroup `<U, D, R2, F2, L2, B2>`, guided by pruning tables over the
  coordinates twist (3^7), flip (2^11) and slice (C(12,4)).
- **Phase 2**: IDA* inside the subgroup, guided by pruning tables over the
  corner permutation (20160), the U/D edge permutation (20160), the middle
  edge permutation (24) and the corner parity.
- **Search budget**: the search keeps looking for shorter solutions after
  its first one, until a fixed node budget is spent. The budget is counted
  in search nodes, never wall-clock time, so two runs on one set write byte
  for byte the same answers — as the competition requires. The total budget
  is split across the ten cubes; nodes a cube does not spend roll forward to
  the next ones. A cube solved in 14 moves or fewer needs no more search
  (14 already earns full points against any par in this competition).

## Local test results

Practice set (kit's `practice/`, scored with the kit's sealed scorer):

| | Score | Solved | Avg. length |
|---|---|---|---|
| This solver | **662,198** | 10/10 | 19.5 moves |
| House baseline (two-phase 1.0.0) | 564,967 | 10/10 | 21.7 moves |

Per-cube practice lengths: 16, 20, 20, 21, 19, 20, 20, 19, 20, 20.
Runtime on the build machine: ~15 s wall for the whole set (table build
~2 s + search), inside the 60 s budget. Two consecutive runs produced
byte-identical outputs (determinism check passed).

Random validation (150 scrambles drawn like the generator's: 16–18 moves,
no cancelling neighbours; 2M nodes each): **150/150 solved, 0 failures**,
average 20.2 moves, longest 22. Every solution is verified end to end by
replaying its move string on the kit's own `cube.mjs` (the checker's model)
and confirming the cube is solved — the same replay the sealed checker does.
Boundary cases: solved cube → 0 moves; 1-move scramble → solved; 100-move
scramble → 21 moves; 40-move scramble → 19 moves; 50 scrambles using only
phase-2 moves (cubes already in the subgroup, phase-1 depth 0) → 50/50
solved and replay-verified.

Correctness of the cube model: the six derived face turns are identical to
the kit's `cube.mjs` move tables, and 2,000 random move sequences produce
facelet-for-facelet identical cubes. Move-table transitions and pruning
tables were verified as exact distances (greedy descent reaches the goal in
exactly the table's distance). Coordinate set/get round-trip exhaustively
for every value of every coordinate (twist 2187, flip 2048, FRtoBR 11880,
URFtoDLF 20160, URtoDF 20160, URtoUL 1320, UBtoDF 1320), including the
boundary values 0 and size−1. Node counting is exact: a 100-node budget
spends exactly 100 nodes.

## Usage

```sh
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` is the entry point (Node 22.18+, TypeScript with erasable syntax
only, no dependencies, no network, no clock reads). It builds its move and
pruning tables at startup (~2 s) and then solves each cube in turn.

## Files

- `main.ts` — entry point: I/O, node-budget allocation across the set
- `cube.ts` — cube model derived from 3D geometry (stickers → cubies)
- `twophase.ts` — two-phase search: coordinates, move/pruning tables, IDA*
- `tests/` — test scripts (run from this repo with the kit beside it as in
  the work directory): cube-model cross-checks against the kit's `cube.mjs`,
  move/pruning-table exactness, coordinate set/get round-trips, random
  scramble solving with kit replay verification, node-count precision
- `LICENSE` — MIT (the kit starter's license)
- `NOTICE` — attribution for the algorithm and prior implementations
- `.makefun/owner.json` — payout wallet (claim file for the entry)
