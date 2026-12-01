// Kociemba two-phase solver, implemented from scratch for this entry.
//
// The algorithm (Herbert Kociemba's two-phase algorithm; see also the
// cubejs/min2phase family of implementations, which this code does not copy):
// phase 1 searches by iterative deepening for a sequence taking the cube into
// the subgroup <U, D, R2, F2, L2, B2> (edges oriented, corners oriented, the
// four middle-slice edges in the middle layer); phase 2 finishes inside that
// subgroup, where only U/D quarter turns and half turns of the other faces
// are needed. Both phases are IDA* guided by pruning tables, so the search
// is exact and deterministic: it is budgeted by counted search nodes, never
// by the wall clock, so two runs on one cube answer byte for byte alike.
//
// Coordinates:
//   phase 1: twist (corner orientation, 3^7), flip (edge orientation, 2^11),
//            slice (which 4 of the 12 edge slots hold a middle-slice edge,
//            C(12,4) = 495; with its permutation, FRtoBR, 11880).
//   phase 2: URFtoDLF (corners 0..5, C(8,6)*6! = 20160), URtoDF (edges 0..5,
//            C(12,6)*6! = 20160), the middle edges' permutation (4! = 24),
//            and the corner parity (0/1).
// Pruning tables pair coordinates the way the classic implementations do:
//   slice+twist, slice+flip (phase 1), slice+URFtoDLF+parity and
//   slice+URtoDF+parity (phase 2).

import { BASIC, Cube } from './cube.ts';

// ---------------------------------------------------------------- combinatorics

const factorial = (n: number): number => {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
};

const Cnk = (n: number, k: number): number => {
  if (n < k || k < 0) return 0;
  if (k > n / 2) k = n - k;
  let s = 1;
  for (let i = n, j = 1; i !== n - k; i--, j++) {
    s *= i;
    s /= j;
  }
  return s;
};

/**
 * Ranking of a subset + permutation coordinate (the combinadic for the subset,
 * the Lehmer code for the order), over the cubies start..end of the corners or
 * the edges. `fromEnd` ranks the subset from the far end of the positions, so
 * that the middle-slice edges sitting in the last four slots rank 0: phase 2
 * then needs only their permutation (FRtoBR = 0..23 there).
 *
 * get/set are exact inverses; move tables and pruning tables are built from
 * them, so any consistent ranking would do, but this one keeps phase 2 small.
 */
function subsetPermCoord(
  corners: boolean,
  start: number,
  end: number,
  fromEnd: boolean,
): {
  get(cube: Cube): number;
  set(cube: Cube, index: number): Cube;
  size: number;
} {
  const n = end - start + 1;
  const total = corners ? 8 : 12;
  const name = corners ? 'cp' : 'ep';
  const nFact = factorial(n);
  const size = Cnk(total, n) * nFact;

  // Lehmer rank of `our` (a permutation of start..end, in position order).
  const permRank = (our: number[]): number => {
    const rest = [...our].sort((a, b) => a - b);
    let rank = 0;
    for (let i = 0; i < n; i++) {
      const k = rest.indexOf(our[i]);
      rank += k * factorial(n - 1 - i);
      rest.splice(k, 1);
    }
    return rank;
  };
  const permUnrank = (rank: number): number[] => {
    const rest: number[] = [];
    for (let v = start; v <= end; v++) rest.push(v);
    const our: number[] = [];
    let b = rank;
    for (let i = 0; i < n; i++) {
      const f = factorial(n - 1 - i);
      const k = (b / f) | 0;
      our.push(rest[k]);
      rest.splice(k, 1);
      b %= f;
    }
    return our;
  };

  return {
    size,
    get(cube: Cube): number {
      const perm = cube[name] as number[];
      const our: number[] = new Array<number>(n);
      let comb = 0;
      let x = 0;
      if (fromEnd) {
        for (let j = total - 1; j >= 0; j--) {
          if (start <= perm[j] && perm[j] <= end) {
            comb += Cnk(total - 1 - j, x + 1);
            our[n - 1 - x] = perm[j];
            x++;
          }
        }
      } else {
        for (let j = 0; j < total; j++) {
          if (start <= perm[j] && perm[j] <= end) {
            comb += Cnk(j, x + 1);
            our[x] = perm[j];
            x++;
          }
        }
      }
      return comb * nFact + permRank(our);
    },
    set(cube: Cube, index: number): Cube {
      const perm = cube[name] as number[];
      for (let i = 0; i < total; i++) perm[i] = -1;
      let a = (index / nFact) | 0;
      const our = permUnrank(index % nFact);
      let x = n - 1;
      if (fromEnd) {
        for (let j = 0; j < total; j++) {
          const c = Cnk(total - 1 - j, x + 1);
          if (a - c >= 0) {
            perm[j] = our[n - 1 - x];
            a -= c;
            x--;
          }
        }
      } else {
        for (let j = total - 1; j >= 0; j--) {
          const c = Cnk(j, x + 1);
          if (a - c >= 0) {
            perm[j] = our[x];
            a -= c;
            x--;
          }
        }
      }
      return cube;
    },
  };
}

// Twist: base-3 digits of co[0..6] (co[7] follows from the orientation sum).
const twistCoord = {
  size: 2187,
  get(cube: Cube): number {
    let v = 0;
    for (let i = 0; i <= 6; i++) v = 3 * v + cube.co[i];
    return v;
  },
  set(cube: Cube, v: number): Cube {
    let parity = 0;
    for (let i = 6; i >= 0; i--) {
      const ori = v % 3;
      v = (v / 3) | 0;
      cube.co[i] = ori;
      parity += ori;
    }
    cube.co[7] = (3 - (parity % 3)) % 3;
    return cube;
  },
};

// Flip: base-2 digits of eo[0..10] (eo[11] follows from the orientation sum).
const flipCoord = {
  size: 2048,
  get(cube: Cube): number {
    let v = 0;
    for (let i = 0; i <= 10; i++) v = 2 * v + cube.eo[i];
    return v;
  },
  set(cube: Cube, v: number): Cube {
    let parity = 0;
    for (let i = 10; i >= 0; i--) {
      const ori = v % 2;
      v = (v / 2) | 0;
      cube.eo[i] = ori;
      parity += ori;
    }
    cube.eo[11] = (2 - (parity % 2)) % 2;
    return cube;
  },
};

const COORD = {
  twist: twistCoord,
  flip: flipCoord,
  FRtoBR: subsetPermCoord(false, 8, 11, true),
  URFtoDLF: subsetPermCoord(true, 0, 5, false),
  URtoDF: subsetPermCoord(false, 0, 5, false),
  URtoUL: subsetPermCoord(false, 0, 2, false),
  UBtoDF: subsetPermCoord(false, 3, 5, false),
};

const cornerParity = (cube: Cube): number => {
  let s = 0;
  for (let i = 7; i >= 1; i--) {
    for (let j = i - 1; j >= 0; j--) if (cube.cp[j] > cube.cp[i]) s++;
  }
  return s % 2;
};

// ---------------------------------------------------------------- tables

const N_TWIST = 2187;
const N_FLIP = 2048;
const N_SLICE = 495;
const N_FRtoBR = 11880;
const N_URFtoDLF = 20160;
const N_URtoDF = 20160;
const N_URtoUL = 1320;
const N_UBtoDF = 1320;

// Phase 2's moves: U, U2, U', R2, F2, D, D2, D', L2, B2.
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;

// Parity flips on each of the 18 moves (a quarter turn of any face flips it).
const PARITY_MOVE: ReadonlyArray<readonly [number, number]> = [
  [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1],
  [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
];

// Moves allowed after a move of face `last` (6 = none yet): never the same
// face twice running, and opposite faces only in the order U D, R L, F B.
const NEXT1: ReadonlyArray<Int8Array> = Array.from({ length: 7 }, (_, last) => {
  const out: number[] = [];
  for (let face = 0; face < 6; face++) {
    if (last === 6 || (face !== last && face !== last - 3)) {
      for (let p = 0; p < 3; p++) out.push(face * 3 + p);
    }
  }
  return Int8Array.from(out);
});
const NEXT2: ReadonlyArray<Int8Array> = Array.from({ length: 7 }, (_, last) =>
  Int8Array.from(MOVES2.filter((m) => last === 6 || (((m / 3) | 0) !== last && ((m / 3) | 0) !== last - 3))),
);

interface Tables {
  twist: Int32Array;
  flip: Int32Array;
  FRtoBR: Int32Array;
  URFtoDLF: Int32Array;
  URtoDF: Int32Array;
  URtoUL: Int32Array;
  UBtoDF: Int32Array;
  merge: Int32Array;
  slice: Int32Array; // sliceMove[slice * 18 + m]: slice after move m
  sliceTwist: Uint8Array;
  sliceFlip: Uint8Array;
  sliceURFtoDLFParity: Uint8Array;
  sliceURtoDFParity: Uint8Array;
}

let T: Tables | null = null;

// Move table for one coordinate: table[i * 18 + m] is the coordinate after
// move m. Built by setting a cube to each value and turning it once per face
// (three successive turns give the three powers of that face).
function moveTable(
  coord: { get(cube: Cube): number; set(cube: Cube, index: number): Cube },
  size: number,
  corners: boolean,
): Int32Array {
  const table = new Int32Array(size * 18);
  const cube = new Cube();
  const apply = corners ? 'cornerMultiply' : 'edgeMultiply';
  for (let i = 0; i < size; i++) {
    coord.set(cube, i);
    for (let j = 0; j < 6; j++) {
      for (let k = 0; k < 3; k++) {
        cube[apply](BASIC[j]);
        table[i * 18 + j * 3 + k] = coord.get(cube);
      }
      cube[apply](BASIC[j]);
    }
  }
  return table;
}

// Breadth-first pruning table: table[state] is the fewest moves to the goal
// state 0, capped at 255. `next(state, move)` must be a pure transition.
function pruningTable(size: number, moves: readonly number[], next: (i: number, m: number) => number): Uint8Array {
  const table = new Uint8Array(size).fill(255);
  table[0] = 0;
  const queue = new Int32Array(size);
  let head = 0;
  let tail = 0;
  queue[tail++] = 0;
  while (head < tail) {
    const i = queue[head++];
    const d = table[i] + 1;
    for (const m of moves) {
      const j = next(i, m);
      if (table[j] === 255) {
        table[j] = d;
        queue[tail++] = j;
      }
    }
  }
  return table;
}

/** Builds every table once (a few seconds, deterministic). */
export function initTables(): Tables {
  if (T !== null) return T;
  const twist = moveTable(COORD.twist, N_TWIST, true);
  const flip = moveTable(COORD.flip, N_FLIP, false);
  const FRtoBR = moveTable(COORD.FRtoBR, N_FRtoBR, false);
  const URFtoDLF = moveTable(COORD.URFtoDLF, N_URFtoDLF, true);
  const URtoDF = moveTable(COORD.URtoDF, N_URtoDF, false);
  const URtoUL = moveTable(COORD.URtoUL, N_URtoUL, false);
  const UBtoDF = moveTable(COORD.UBtoDF, N_UBtoDF, false);

  // merge[URtoUL * 336 + UBtoDF]: the URtoDF index holding both halves.
  const merge = new Int32Array(336 * 336);
  const a = new Cube();
  const b = new Cube();
  for (let x = 0; x < 336; x++) {
    for (let y = 0; y < 336; y++) {
      COORD.URtoUL.set(a, x);
      COORD.UBtoDF.set(b, y);
      let bad = false;
      for (let i = 0; i < 12; i++) {
        if (a.ep[i] !== -1) {
          if (b.ep[i] !== -1) { bad = true; break; }
          b.ep[i] = a.ep[i];
        }
      }
      merge[x * 336 + y] = bad ? -1 : COORD.URtoDF.get(b);
    }
  }

  // Slice transition, from a representative FRtoBR value (permutation 0):
  // which slots hold the middle edges after a move depends only on the set
  // of slots, never on their order.
  const slice = new Int32Array(N_SLICE * 18);
  for (let s = 0; s < N_SLICE; s++) {
    for (let m = 0; m < 18; m++) slice[s * 18 + m] = (FRtoBR[s * 24 * 18 + m] / 24) | 0;
  }

  const all18 = Array.from({ length: 18 }, (_, m) => m);
  const sliceTwist = pruningTable(N_SLICE * N_TWIST, all18, (i, m) => {
    const s = i % N_SLICE;
    const t = (i / N_SLICE) | 0;
    return twist[t * 18 + m] * N_SLICE + slice[s * 18 + m];
  });
  const sliceFlip = pruningTable(N_SLICE * N_FLIP, all18, (i, m) => {
    const s = i % N_SLICE;
    const f = (i / N_SLICE) | 0;
    return flip[f * 18 + m] * N_SLICE + slice[s * 18 + m];
  });
  // In phase 2 the middle edges sit in the last four slots, so their FRtoBR
  // index is just their permutation (0..23) and the move table row for it
  // stays inside that range.
  const sliceURFtoDLFParity = pruningTable(24 * N_URFtoDLF * 2, MOVES2, (i, m) => {
    const parity = i % 2;
    const s = ((i / 2) | 0) % 24;
    const c = (i / 2 / 24) | 0;
    return (URFtoDLF[c * 18 + m] * 24 + FRtoBR[s * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  const sliceURtoDFParity = pruningTable(24 * N_URtoDF * 2, MOVES2, (i, m) => {
    const parity = i % 2;
    const s = ((i / 2) | 0) % 24;
    const c = (i / 2 / 24) | 0;
    return (URtoDF[c * 18 + m] * 24 + FRtoBR[s * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });

  T = { twist, flip, FRtoBR, URFtoDLF, URtoDF, URtoUL, UBtoDF, merge, slice, sliceTwist, sliceFlip, sliceURFtoDLFParity, sliceURtoDFParity };
  return T;
}

/** Tables, exposed for tests (not part of the entry's runtime path). */
export function debugTables(): Tables {
  return initTables();
}

/** Coordinates, exposed for tests (not part of the entry's runtime path). */
export function debugCoords(): typeof COORD {
  return COORD;
}

// ---------------------------------------------------------------- the search

export interface SolveResult {
  moves: number[] | null;
  nodes: number;
}

/**
 * The shortest solution of `cube` found within `nodes` search nodes and
 * `maxLength` moves (half-turn metric). Keeps searching after its first
 * solution for shorter ones until the node budget is spent, so a bigger budget
 * means a shorter answer; with `first` it stops at the first solution. The
 * search is purely node-budgeted: same cube, same budget, same answer.
 * `stopAt`: stop searching once a solution of this length or shorter is
 * found (a length that already earns full points needs no improvement).
 */
export function solve(
  cube: Cube,
  { maxLength = 22, nodes = Infinity, first = false, stopAt = 0 } = {},
): SolveResult {
  const t = initTables();
  const flip0 = COORD.flip.get(cube);
  const twist0 = COORD.twist.get(cube);
  const frtobr0 = COORD.FRtoBR.get(cube);
  const slice0 = (frtobr0 / 24) | 0;
  const parity0 = cornerParity(cube);
  const urftodlf0 = COORD.URFtoDLF.get(cube);
  const urtoul0 = COORD.URtoUL.get(cube);
  const ubtodf0 = COORD.UBtoDF.get(cube);

  const path = new Int8Array(64);
  let best: number[] | null = null;
  let bestLen = maxLength + 1;
  let spent = 0;
  let stop = false;

  const dist1 = (flip: number, twist: number, s: number): number =>
    Math.max(t.sliceFlip[N_SLICE * flip + s], t.sliceTwist[N_SLICE * twist + s]);
  const dist2 = (urtodf: number, urftodlf: number, frtobr: number, parity: number): number =>
    Math.max(
      t.sliceURtoDFParity[(24 * urtodf + frtobr) * 2 + parity],
      t.sliceURFtoDLFParity[(24 * urftodlf + frtobr) * 2 + parity],
    );

  function phase2(depth: number, togo: number, urtodf: number, urftodlf: number, frtobr: number, parity: number, last: number): boolean {
    if (++spent > nodes) {
      stop = true;
      return false;
    }
    if (togo === 0) return dist2(urtodf, urftodlf, frtobr, parity) === 0;
    if (dist2(urtodf, urftodlf, frtobr, parity) > togo) return false;
    const next = NEXT2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (
        phase2(
          depth + 1,
          togo - 1,
          t.URtoDF[urtodf * 18 + m],
          t.URFtoDLF[urftodlf * 18 + m],
          t.FRtoBR[frtobr * 18 + m],
          PARITY_MOVE[parity][m],
          (m / 3) | 0,
        )
      ) {
        return true;
      }
      if (stop) return false;
    }
    return false;
  }

  function startPhase2(d1: number): void {
    let urftodlf = urftodlf0;
    let frtobr = frtobr0;
    let parity = parity0;
    let urtoul = urtoul0;
    let ubtodf = ubtodf0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      urftodlf = t.URFtoDLF[urftodlf * 18 + m];
      frtobr = t.FRtoBR[frtobr * 18 + m];
      parity = PARITY_MOVE[parity][m];
      urtoul = t.URtoUL[urtoul * 18 + m];
      ubtodf = t.UBtoDF[ubtodf * 18 + m];
    }
    const urtodf = t.merge[urtoul * 336 + ubtodf];
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    const d2min = dist2(urtodf, urftodlf, frtobr, parity);
    for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
      if (phase2(d1, d2, urtodf, urftodlf, frtobr, parity, last)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bestLen = d1 + d2;
        if (first || bestLen <= stopAt) stop = true;
        return;
      }
      if (stop) return;
    }
  }

  function phase1(depth: number, togo: number, flip: number, twist: number, s: number, last: number): void {
    if (++spent > nodes) {
      stop = true;
      return;
    }
    if (togo === 0) {
      // A phase-1 solution ending in a phase-2 move is also found with that
      // move counted in phase 2, so only start phase 2 here otherwise.
      if (dist1(flip, twist, s) === 0 && (depth === 0 || !IN_MOVES2[path[depth - 1]])) startPhase2(depth);
      return;
    }
    if (dist1(flip, twist, s) > togo) return;
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      phase1(
        depth + 1,
        togo - 1,
        t.flip[flip * 18 + m],
        t.twist[twist * 18 + m],
        t.slice[s * 18 + m],
        (m / 3) | 0,
      );
      if (stop) return;
    }
  }

  for (let d1 = 0; d1 < bestLen && !stop; d1++) phase1(0, d1, flip0, twist0, slice0, 6);
  return { moves: best, nodes: Math.min(spent, nodes) };
}
