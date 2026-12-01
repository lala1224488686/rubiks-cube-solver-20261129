// Entry point: solves every cube of one set in a single run.
//
// Reads /input/<id>/cube.txt (Kociemba facelet string) for each instance and
// writes /output/<id>/solution.txt (moves separated by spaces, half-turn
// metric), creating /output/<id>/ itself. Directories come from
// MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR, defaulting to /input and /output.
//
// The whole run is budgeted by counted search nodes, never by the wall clock:
// the search is deterministic, so two executions on one set write the same
// bytes. The total node budget is split across the ten instances; nodes a
// cube does not spend (it already reached 14 moves, the shortest length that
// can still gain points, or its search exhausted) roll forward to the next
// cubes. A global cap keeps the total nodes spent by all ten cubes, retries
// included, at or under TOTAL_NODES, so the run's wall time stays bounded
// whatever the set. Nothing is read from the clock, the environment or the
// network.
//
// Failure policy: one hard cube must never abort the run. If a cube finds no
// solution within its budget, it retries with a larger budget borrowed from
// the global cap, then falls back to stopping at the first solution; if even
// that fails (not observed on any cube), it writes an empty answer for that
// cube alone and the run goes on.

import { lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.ts';
import { initTables, solve } from './twophase.ts';

// Total search nodes for the whole set. Calibrated so the run stays well
// inside the 60 s wall budget (about 13 s on the build machine, leaving room
// for a slower sandbox), while still searching long enough past the first
// solution to shorten it. Runtime is bounded by this number: the search never
// spends more nodes than it, whatever the set.
const TOTAL_NODES = 250000000;
// 14 moves earns full points against any par in this competition (par is
// 14..16), so a cube solved in 14 needs no more search.
const TARGET_LENGTH = 14;

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

initTables();

const base = Math.floor(TOTAL_NODES / 10);
let leftover = TOTAL_NODES - base * 10;
let remaining = TOTAL_NODES;

for (const id of readdirSync(I).sort().filter((name) => {
  try {
    return lstatSync(join(I, name)).isDirectory();
  } catch {
    return false;
  }
})) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) {
    // A cube.txt that names no cube cannot be solved; answer it empty and
    // keep solving the rest rather than aborting the run.
    mkdirSync(join(O, id), { recursive: true });
    writeFileSync(join(O, id, 'solution.txt'), '\n');
    continue;
  }
  let budget = Math.min(base + leftover, remaining);
  leftover = 0;
  let result = solve(cube, { maxLength: 22, nodes: budget, stopAt: TARGET_LENGTH });
  remaining -= result.nodes;
  if (result.moves === null && remaining > 0) {
    // A first solution is found far inside any sane budget; this only fires
    // if the budget was somehow spent first. Retry with up to ten times the
    // nodes, borrowed from the global cap.
    budget = Math.min(budget * 10, remaining);
    result = solve(cube, { maxLength: 22, nodes: budget, stopAt: TARGET_LENGTH });
    remaining -= result.nodes;
  }
  if (result.moves === null && remaining > 0) {
    // Last resort: stop at the first solution, however long, with a fixed
    // large budget inside the global cap.
    budget = Math.min(100000000, remaining);
    result = solve(cube, { maxLength: 22, nodes: budget, first: true });
    remaining -= result.nodes;
  }
  // If even that failed, write an empty answer for this cube alone and keep
  // solving the rest, rather than crashing the run.
  const moves = result.moves ?? [];
  leftover += Math.max(0, budget - result.nodes);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
