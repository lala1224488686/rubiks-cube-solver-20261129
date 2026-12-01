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
// Failure policy: one hard cube must never abort the run, and must never
// starve the cubes after it. If a cube finds no solution within its budget,
// it retries with a larger budget — but only from what is left after
// reserving every later cube its base share — then falls back to stopping
// at the first solution; if even that fails (not observed on any cube), it
// writes an empty answer for that cube alone and the run goes on. A read
// error on one cube's input is handled the same way.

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

/** Writes an empty answer for one instance; never throws. */
function writeEmpty(id: string): void {
  try {
    mkdirSync(join(O, id), { recursive: true });
    writeFileSync(join(O, id, 'solution.txt'), '\n');
  } catch {
    // Nothing more can be done for this instance; the run goes on.
  }
}

initTables();

const ids = readdirSync(I).sort().filter((name) => {
  try {
    return lstatSync(join(I, name)).isDirectory();
  } catch {
    return false;
  }
});

const base = Math.floor(TOTAL_NODES / ids.length);
let leftover = TOTAL_NODES - base * ids.length;
let remaining = TOTAL_NODES;

for (let idx = 0; idx < ids.length; idx++) {
  const id = ids[idx];
  // Nodes that must stay untouched so every later cube keeps its base share.
  const reserve = base * (ids.length - idx - 1);
  try {
    const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
    if (cube === null) {
      // A cube.txt that names no cube cannot be solved; answer it empty and
      // keep solving the rest rather than aborting the run.
      writeEmpty(id);
      continue;
    }
    let budget = Math.max(0, Math.min(base + leftover, remaining));
    leftover = 0;
    let result = solve(cube, { maxLength: 22, nodes: budget, stopAt: TARGET_LENGTH });
    remaining -= result.nodes;
    if (result.moves === null && remaining > reserve) {
      // A first solution is found far inside any sane budget; this only
      // fires if the budget was somehow spent first. Retry with up to ten
      // times the nodes, but only from what is left after the reserve, so
      // this cube can never starve the ones after it.
      budget = Math.max(0, Math.min(budget * 10, remaining - reserve));
      result = solve(cube, { maxLength: 22, nodes: budget, stopAt: TARGET_LENGTH });
      remaining -= result.nodes;
    }
    if (result.moves === null && remaining > reserve) {
      // Last resort: stop at the first solution, however long, with a fixed
      // large budget inside what is left after the reserve.
      budget = Math.max(0, Math.min(100000000, remaining - reserve));
      result = solve(cube, { maxLength: 22, nodes: budget, first: true });
      remaining -= result.nodes;
    }
    // If even that failed, write an empty answer for this cube alone and
    // keep solving the rest, rather than crashing the run.
    const moves = result.moves ?? [];
    leftover += Math.max(0, budget - result.nodes);
    mkdirSync(join(O, id), { recursive: true });
    writeFileSync(join(O, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
  } catch {
    // A read or write error on this cube must not abort the run.
    writeEmpty(id);
  }
}
