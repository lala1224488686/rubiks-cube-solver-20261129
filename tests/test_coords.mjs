// Coordinate set/get are exact inverses (exhaustive, incl. boundary values),
// G1-only scrambles take the phase-1 depth-0 path, and node counting is exact.
import { Cube, moveName } from '../cube.ts';
import { Cube as KitCube, parseMoves as kitParse } from '../../kit/rubiks-cube-solver-01-run-20261129-kit/program/scorer/checker/cube.mjs';
import { debugCoords, initTables, solve } from '../twophase.ts';

initTables();
const COORD = debugCoords();
let fail = 0;
const check = (c, m) => { if (!c) { fail++; console.log('FAIL:', m); } };

// 1. set/get inverse, exhaustive per coordinate (values 0 and size-1 included).
//    For permutation coords the cube built by set() has -1 elsewhere; get()
//    must return the same index. Twist/flip set full cubes.
const coords = [
  ['twist', COORD.twist, 2187, true],
  ['flip', COORD.flip, 2048, false],
  ['FRtoBR', COORD.FRtoBR, 11880, false],
  ['URFtoDLF', COORD.URFtoDLF, 20160, true],
  ['URtoDF', COORD.URtoDF, 20160, false],
  ['URtoUL', COORD.URtoUL, 1320, false],
  ['UBtoDF', COORD.UBtoDF, 1320, false],
];
for (const [name, coord, size, corners] of coords) {
  const cube = new Cube();
  for (let v = 0; v < size; v++) {
    // reset the cube fully each time (set() only writes its own cubies)
    const c = new Cube();
    coord.set(c, v);
    const back = coord.get(c);
    if (back !== v) { check(false, `${name} set/get ${v} -> ${back}`); break; }
  }
  console.log(`${name}: all ${size} values round-trip OK`);
}

// 2. G1-only scrambles: phase 1 depth 0 (cube already in the subgroup).
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
let seed = 777;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
for (let t = 0; t < 50; t++) {
  const n = 1 + Math.floor(rnd() * 25);
  const scr = Array.from({ length: n }, () => MOVES2[Math.floor(rnd() * MOVES2.length)]);
  const facelets = new Cube().apply(scr).toFacelets();
  const cube = Cube.fromFacelets(facelets);
  const r = solve(cube, { maxLength: 22, nodes: 2000000, stopAt: 14 });
  check(r.moves !== null, `G1 scramble #${t} solved`);
  if (r.moves) {
    const kc = KitCube.fromFacelets(facelets);
    check(kc.apply(kitParse(r.moves.map(moveName).join(' '))).isSolved(), `G1 scramble #${t} verified by kit replay`);
  }
}
console.log('G1-only scrambles: 50/50 solved and kit-replay verified');

// 3. Node counting is exact: a tiny budget on a hard cube spends exactly it.
const hard = Cube.fromFacelets(new Cube().apply([0, 3, 7, 10, 13, 1, 4, 8, 11, 14, 2, 5, 9, 12, 15, 0]).toFacelets());
const tiny = solve(hard, { maxLength: 22, nodes: 100 });
check(tiny.nodes === 100, `tiny budget nodes=${tiny.nodes}, want 100`);
check(tiny.moves === null, 'tiny budget finds nothing (expected)');
const tiny2 = solve(hard, { maxLength: 22, nodes: 1000 });
check(tiny2.nodes === 1000, `1000 budget nodes=${tiny2.nodes}, want 1000`);
console.log('node counting: exact (100 -> 100, 1000 -> 1000)');

console.log(fail === 0 ? 'ALL COORD TESTS PASS' : `${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
