// Table consistency: move-table transitions vs direct cube turns, and pruning
// tables are exact distances (greedy descent reaches 0 in table[state] steps).
import { Cube } from '../cube.ts';
import { debugTables } from '../twophase.ts';

const T = debugTables();
let seed = 424242;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
let fail = 0;
const check = (c, m) => { if (!c) { fail++; console.log('FAIL:', m); } };

// --- coordinate get/set round-trips via move tables -----------------------
// We verify the tables indirectly but rigorously: for random cubes, the
// twist/flip/slice coordinates evolve under moves exactly as the tables say.
// Recompute twist/flip directly from the cube and compare with table walks.
function twistOf(c) { let v = 0; for (let i = 0; i <= 6; i++) v = 3 * v + c.co[i]; return v; }
function flipOf(c) { let v = 0; for (let i = 0; i <= 10; i++) v = 2 * v + c.eo[i]; return v; }
function sliceOf(c) {
  // combination rank (fromEnd) of the 4 slice edges' positions
  const Cnk = (n, k) => { if (n < k || k < 0) return 0; if (k > n / 2) k = n - k; let s = 1; for (let i = n, j = 1; i !== n - k; i--, j++) { s *= i; s /= j; } return s; };
  let comb = 0, x = 0;
  for (let j = 11; j >= 0; j--) if (c.ep[j] >= 8) { comb += Cnk(11 - j, x + 1); x++; }
  return comb;
}
for (let t = 0; t < 300; t++) {
  const n = 1 + Math.floor(rnd() * 30);
  const moves = Array.from({ length: n }, () => Math.floor(rnd() * 18));
  const cube = new Cube().apply(moves);
  let tw = twistOf(cube), fl = flipOf(cube), sl = sliceOf(cube);
  check(T.twist[tw * 18 + 0] === twistOf(cube.clone().turn(0)), `twist table t${t}`);
  check(T.flip[fl * 18 + 0] === flipOf(cube.clone().turn(0)), `flip table t${t}`);
  check(T.slice[sl * 18 + 0] === sliceOf(cube.clone().turn(0)), `slice table t${t}`);
  // walk 5 random moves through tables and compare with direct computation
  let c2 = cube.clone();
  for (let k = 0; k < 5; k++) {
    const m = Math.floor(rnd() * 18);
    tw = T.twist[tw * 18 + m]; fl = T.flip[fl * 18 + m]; sl = T.slice[sl * 18 + m];
    c2.turn(m);
    check(tw === twistOf(c2), `twist walk t${t} k${k}`);
    check(fl === flipOf(c2), `flip walk t${t} k${k}`);
    check(sl === sliceOf(c2), `slice walk t${t} k${k}`);
  }
}
// --- pruning tables: greedy descent reaches 0 in exactly table[state] ------
function descend(table, size, moves, next, trials, label) {
  for (let t = 0; t < trials; t++) {
    let s = Math.floor(rnd() * size);
    const d = table[s];
    check(d !== 255, `${label} state ${s} unreached`);
    let steps = 0;
    while (s !== 0) {
      let best = -1, bestD = 255;
      for (const m of moves) {
        const j = next(s, m);
        if (table[j] < bestD) { bestD = table[j]; best = j; }
      }
      check(bestD === table[s] - 1, `${label} state ${s}: best next ${bestD}, want ${table[s] - 1}`);
      s = best;
      if (++steps > 30) { check(false, `${label} descent loop`); break; }
    }
    check(steps === d, `${label} state: ${steps} steps, table says ${d}`);
  }
}
const all18 = Array.from({ length: 18 }, (_, m) => m);
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
descend(T.sliceTwist, 495 * 2187, all18, (i, m) => T.twist[((i / 495) | 0) * 18 + m] * 495 + T.slice[(i % 495) * 18 + m], 40, 'sliceTwist');
descend(T.sliceFlip, 495 * 2048, all18, (i, m) => T.flip[((i / 495) | 0) * 18 + m] * 495 + T.slice[(i % 495) * 18 + m], 40, 'sliceFlip');
descend(T.sliceURFtoDLFParity, 24 * 20160 * 2, MOVES2, (i, m) => {
  const p = i % 2, s = ((i / 2) | 0) % 24, c = (i / 2 / 24) | 0;
  const pm = [[1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1],[0,1,0,0,1,0,0,1,0,0,1,0,0,1,0,0,1,0]][p][m];
  return (T.URFtoDLF[c * 18 + m] * 24 + T.FRtoBR[s * 18 + m]) * 2 + pm;
}, 40, 'sliceURFtoDLFParity');
descend(T.sliceURtoDFParity, 24 * 20160 * 2, MOVES2, (i, m) => {
  const p = i % 2, s = ((i / 2) | 0) % 24, c = (i / 2 / 24) | 0;
  const pm = [[1,0,1,1,0,1,1,0,1,1,0,1,1,0,1,1,0,1],[0,1,0,0,1,0,0,1,0,0,1,0,0,1,0,0,1,0]][p][m];
  return (T.URtoDF[c * 18 + m] * 24 + T.FRtoBR[s * 18 + m]) * 2 + pm;
}, 40, 'sliceURtoDFParity');
console.log(fail === 0 ? 'ALL TABLE TESTS PASS' : `${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
