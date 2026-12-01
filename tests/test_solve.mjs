// Random-scramble validation: N scrambles like the generator draws (16-18
// moves, no cancelling neighbours), plus boundary cases. Verifies every
// solution with the kit's cube and records lengths/times.
import { Cube as KitCube, parseMoves as kitParse } from '../../kit/rubiks-cube-solver-01-run-20261129-kit/program/scorer/checker/cube.mjs';
import { Cube, moveName } from '../cube.ts';
import { initTables, solve } from '../twophase.ts';

const N = parseInt(process.argv[2] || '150', 10);
const BUDGET = parseInt(process.argv[3] || '2000000', 10);
let seed = 987654321;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;

function genScramble(L) {
  const moves = [];
  let last = -1;
  while (moves.length < L) {
    const m = Math.floor(rnd() * 18);
    const face = (m / 3) | 0;
    if (last !== -1 && (face === last || face === last - 3)) continue;
    moves.push(m);
    last = face;
  }
  return moves;
}

initTables();
let fails = 0, totalLen = 0, maxLen = 0, totalNodes = 0;
const t0 = Date.now();
for (let i = 0; i < N; i++) {
  const L = 16 + Math.floor(rnd() * 3);
  const scr = genScramble(L);
  const facelets = new Cube().apply(scr).toFacelets();
  const cube = Cube.fromFacelets(facelets);
  const r = solve(cube, { maxLength: 22, nodes: BUDGET, stopAt: 14 });
  if (r.moves === null) { fails++; console.log(`#${i}: NO SOLUTION (L=${L})`); continue; }
  const kc = KitCube.fromFacelets(facelets);
  const ok = kc.apply(kitParse(r.moves.map(moveName).join(' '))).isSolved();
  if (!ok) { fails++; console.log(`#${i}: WRONG (L=${L}, len=${r.moves.length})`); continue; }
  totalLen += r.moves.length; maxLen = Math.max(maxLen, r.moves.length); totalNodes += r.nodes;
}
const el = (Date.now() - t0) / 1000;
console.log(`random: ${N} cubes, fails=${fails}, avg len ${(totalLen / N).toFixed(2)}, max len ${maxLen}, avg nodes ${Math.round(totalNodes / N)}, ${el.toFixed(1)}s`);

// Boundary cases
const cases = [
  ['solved', []],
  ['1 move (R)', [3]],
  ['1 move (U2)', [1]],
  ['2 moves (R U)', [3, 0]],
  ['100-move random', genScramble(100)],
  ['superflip-ish: U2 D2 R2 L2 F2 B2', [1, 10, 4, 13, 7, 16]],
  ['40-move random', genScramble(40)],
];
for (const [name, scr] of cases) {
  const facelets = new Cube().apply(scr).toFacelets();
  const cube = Cube.fromFacelets(facelets);
  const t1 = Date.now();
  const r = solve(cube, { maxLength: 22, nodes: 10000000, stopAt: 14 });
  const dt = ((Date.now() - t1) / 1000).toFixed(2);
  if (r.moves === null) { console.log(`${name}: NO SOLUTION`); fails++; continue; }
  const kc = KitCube.fromFacelets(facelets);
  const ok = kc.apply(kitParse(r.moves.map(moveName).join(' '))).isSolved();
  console.log(`${name}: ${r.moves.length} moves in ${dt}s, nodes=${r.nodes}, solved=${ok}`);
  if (!ok) fails++;
}
console.log(fails === 0 ? 'ALL SOLVE TESTS PASS' : `${fails} FAILURES`);
process.exit(fails === 0 ? 0 : 1);
