// Cross-check my cube.ts against the kit's cube.mjs (ground truth).
import { Cube as KitCube, BASIC as KitBASIC, parseMoves as kitParse } from '../../kit/rubiks-cube-solver-01-run-20261129-kit/program/scorer/checker/cube.mjs';
import { Cube, BASIC, SOLVED_FACELETS, CORNER_FACELET, EDGE_FACELET } from '../cube.ts';

let fail = 0;
const check = (cond, msg) => { if (!cond) { fail++; console.log('FAIL:', msg); } };

// 1. BASIC moves identical to kit's
for (let f = 0; f < 6; f++) {
  check(JSON.stringify(BASIC[f].cp) === JSON.stringify(KitBASIC[f].cp), `BASIC[${f}] cp`);
  check(JSON.stringify(BASIC[f].co) === JSON.stringify(KitBASIC[f].co), `BASIC[${f}] co`);
  check(JSON.stringify(BASIC[f].ep) === JSON.stringify(KitBASIC[f].ep), `BASIC[${f}] ep`);
  check(JSON.stringify(BASIC[f].eo) === JSON.stringify(KitBASIC[f].eo), `BASIC[${f}] eo`);
}
// 2. facelet tables match kit's (via round-trip on solved + single turns)
check(new Cube().toFacelets() === SOLVED_FACELETS, 'solved facelets');
for (let f = 0; f < 6; f++) {
  const mine = new Cube().turn(f * 3).toFacelets();
  const kit = new KitCube().turn(f * 3).toFacelets();
  check(mine === kit, `single turn face ${f}: ${mine} vs ${kit}`);
}
// 3. random sequences: facelets must match kit exactly
let seed = 12345;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
for (let t = 0; t < 2000; t++) {
  const n = 1 + Math.floor(rnd() * 40);
  const moves = [];
  let last = -1;
  for (let i = 0; i < n; i++) {
    let m;
    do { m = Math.floor(rnd() * 18); } while (((m / 3) | 0) === last);
    last = (m / 3) | 0;
    moves.push(m);
  }
  const mine = new Cube().apply(moves).toFacelets();
  const kit = new KitCube().apply(moves).toFacelets();
  check(mine === kit, `random seq #${t}: ${mine} vs ${kit}`);
  // fromFacelets round-trip both ways
  const c1 = Cube.fromFacelets(kit);
  const c2 = KitCube.fromFacelets(mine);
  check(c1 !== null && c1.toFacelets() === kit, `fromFacelets mine #${t}`);
  check(c2 !== null && c2.toFacelets() === mine, `fromFacelets kit #${t}`);
}
// 4. invalid facelets rejected
check(Cube.fromFacelets('U'.repeat(54)) === null, 'all-U rejected');
check(Cube.fromFacelets('X'.repeat(54)) === null, 'bad chars rejected');
check(Cube.fromFacelets(SOLVED_FACELETS) !== null, 'solved accepted');
// 5. each single move applied 4x returns to solved
for (let m = 0; m < 18; m++) {
  const c = new Cube();
  for (let k = 0; k < 4; k++) c.turn(m);
  check(c.isSolved(), `move ${m} x4 solved`);
}
console.log(fail === 0 ? 'ALL CUBE TESTS PASS' : `${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
