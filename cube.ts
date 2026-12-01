// Cube model for the Rubik's Cube solver entry.
//
// Everything here is derived from the cube's 3D geometry, not copied from any
// solver: each of the 54 stickers is a point on the cube's surface with an
// outward normal; a face turn is a 90-degree rotation of one layer about that
// face's axis. The cubie model (corner/edge permutation + orientation) is
// derived from the sticker model by turning the solved cube once per face.
//
// Coordinate frame: x right, y up, z towards the viewer (the F face).
// Facelet order is Kociemba's: faces U, R, F, D, L, B, nine facelets each,
// read row by row as the face is seen from outside with U up for R, F, L, B,
// F at the bottom of U's picture and F at the top of D's.

export const FACES = 'URFDLB';

// Outward normal of each face, in FACES order.
const NORMAL: ReadonlyArray<readonly [number, number, number]> = [
  [0, 1, 0], // U
  [1, 0, 0], // R
  [0, 0, 1], // F
  [0, -1, 0], // D
  [-1, 0, 0], // L
  [0, 0, -1], // B
];

// 3D position of facelet (face, row, col), rows/cols 0-based.
function coordOf(face: number, row: number, col: number): [number, number, number] {
  switch (face) {
    case 0: return [col - 1, 1, row - 1]; // U: F edge is the bottom row
    case 1: return [1, 1 - row, 1 - col]; // R: F edge is the left column
    case 2: return [col - 1, 1 - row, 1]; // F
    case 3: return [col - 1, -1, 1 - row]; // D: F edge is the top row
    case 4: return [-1, 1 - row, col - 1]; // L: F edge is the right column
    default: return [1 - col, 1 - row, -1]; // B: R edge is the left column
  }
}

// Facelet index of the sticker at 3D position (x, y, z) with outward normal n.
function faceletAt(nx: number, ny: number, nz: number, x: number, y: number, z: number): number {
  let face: number;
  let row: number;
  let col: number;
  if (ny === 1) { face = 0; row = z + 1; col = x + 1; }
  else if (nx === 1) { face = 1; row = 1 - y; col = 1 - z; }
  else if (nz === 1) { face = 2; row = 1 - y; col = x + 1; }
  else if (ny === -1) { face = 3; row = 1 - z; col = x + 1; }
  else if (nx === -1) { face = 4; row = 1 - y; col = z + 1; }
  else { face = 5; row = 1 - y; col = 1 - x; }
  return face * 9 + row * 3 + col;
}

// Clockwise quarter turn of a face, seen looking at that face from outside:
// a -90 degree rotation about the face's outward axis. Each entry is the
// rotation (x, y, z) -> (x', y', z') plus which layer it moves.
const TURN: ReadonlyArray<{
  axis: 0 | 1 | 2;
  layer: number;
  rot: (x: number, y: number, z: number) => [number, number, number];
}> = [
  { axis: 1, layer: 1, rot: (x, y, z) => [-z, y, x] }, // U
  { axis: 0, layer: 1, rot: (x, y, z) => [x, z, -y] }, // R
  { axis: 2, layer: 1, rot: (x, y, z) => [y, -x, z] }, // F
  { axis: 1, layer: -1, rot: (x, y, z) => [z, y, -x] }, // D
  { axis: 0, layer: -1, rot: (x, y, z) => [x, -z, y] }, // L
  { axis: 2, layer: -1, rot: (x, y, z) => [-y, x, z] }, // B
];

// Sticker permutation of each face's clockwise turn: perm[i] is the facelet
// index the sticker at i moves to.
function stickerPerm(face: number): Uint8Array {
  const t = TURN[face];
  const perm = new Uint8Array(54);
  for (let f = 0; f < 6; f++) {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const i = f * 9 + r * 3 + c;
        const [x, y, z] = coordOf(f, r, c);
        const [nx, ny, nz] = NORMAL[f];
        const layerCoord = t.axis === 0 ? x : t.axis === 1 ? y : z;
        if (layerCoord !== t.layer) { perm[i] = i; continue; }
        const [x2, y2, z2] = t.rot(x, y, z);
        const [nx2, ny2, nz2] = t.rot(nx, ny, nz);
        perm[i] = faceletAt(nx2, ny2, nz2, x2, y2, z2);
      }
    }
  }
  return perm;
}

function applyStickerPerm(facelets: string, perm: Uint8Array): string {
  const out = new Array<string>(54);
  for (let i = 0; i < 54; i++) out[perm[i]] = facelets[i];
  return out.join('');
}

// Corners URF, UFL, ULB, UBR, DFR, DLF, DBL, DRB; edges UR, UF, UL, UB, DR,
// DF, DL, DB, FR, FL, BL, BR. Each cubie's name lists its faces in the order
// its stickers are stored (U/D first for corners).
export const CORNER_NAMES = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
export const EDGE_NAMES = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

// Position of each cubie at the solved state, as (x, y, z).
function cubiePos(name: string): [number, number, number] {
  const x = name.includes('R') ? 1 : name.includes('L') ? -1 : 0;
  const y = name.includes('U') ? 1 : name.includes('D') ? -1 : 0;
  const z = name.includes('F') ? 1 : name.includes('B') ? -1 : 0;
  return [x, y, z];
}

// Facelet indices holding one cubie's stickers, in the order of its name.
function cubieFacelets(name: string): number[] {
  const [x, y, z] = cubiePos(name);
  return [...name].map((ch) => {
    const f = FACES.indexOf(ch);
    const [nx, ny, nz] = NORMAL[f];
    return faceletAt(nx, ny, nz, x, y, z);
  });
}

export const CORNER_FACELET: ReadonlyArray<readonly [number, number, number]> =
  CORNER_NAMES.map((n) => {
    const fl = cubieFacelets(n);
    return [fl[0], fl[1], fl[2]] as [number, number, number];
  });
export const EDGE_FACELET: ReadonlyArray<readonly [number, number]> =
  EDGE_NAMES.map((n) => {
    const fl = cubieFacelets(n);
    return [fl[0], fl[1]] as [number, number];
  });

export const SOLVED_FACELETS = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';

/** A cube in cubie form: cp/co (8 corners), ep/eo (12 edges). */
export class Cube {
  cp: number[];
  co: number[];
  ep: number[];
  eo: number[];

  constructor(o?: { cp: number[]; co: number[]; ep: number[]; eo: number[] }) {
    this.cp = o ? o.cp.slice() : [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = o ? o.co.slice() : [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = o ? o.ep.slice() : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = o ? o.eo.slice() : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }

  clone(): Cube {
    return new Cube(this);
  }

  /** this = this * m for the corners (m applied first, then this). */
  cornerMultiply(m: Cube): Cube {
    const cp = new Array<number>(8);
    const co = new Array<number>(8);
    for (let to = 0; to < 8; to++) {
      const from = m.cp[to];
      cp[to] = this.cp[from];
      co[to] = (this.co[from] + m.co[to]) % 3;
    }
    this.cp = cp;
    this.co = co;
    return this;
  }

  /** this = this * m for the edges. */
  edgeMultiply(m: Cube): Cube {
    const ep = new Array<number>(12);
    const eo = new Array<number>(12);
    for (let to = 0; to < 12; to++) {
      const from = m.ep[to];
      ep[to] = this.ep[from];
      eo[to] = (this.eo[from] + m.eo[to]) % 2;
    }
    this.ep = ep;
    this.eo = eo;
    return this;
  }

  /** Applies move number m (face * 3 + power: 0 quarter, 1 half, 2 counter-quarter). */
  turn(m: number): Cube {
    const face = BASIC[(m / 3) | 0];
    for (let k = 0; k <= m % 3; k++) this.cornerMultiply(face).edgeMultiply(face);
    return this;
  }

  /** Applies a list of move numbers. */
  apply(moves: Iterable<number>): Cube {
    for (const m of moves) this.turn(m);
    return this;
  }

  isSolved(): boolean {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }

  /** The facelet string (Kociemba order). */
  toFacelets(): string {
    const out = new Array<string>(54);
    for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
    for (let i = 0; i < 8; i++) {
      for (let n = 0; n < 3; n++) {
        out[CORNER_FACELET[i][(n + this.co[i]) % 3]] = CORNER_NAMES[this.cp[i]][n];
      }
    }
    for (let i = 0; i < 12; i++) {
      for (let n = 0; n < 2; n++) {
        out[EDGE_FACELET[i][(n + this.eo[i]) % 2]] = EDGE_NAMES[this.ep[i]][n];
      }
    }
    return out.join('');
  }

  /** The cube a facelet string names, or null when it names no reachable cube. */
  static fromFacelets(s: string): Cube | null {
    if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
    for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
    const c = new Cube();
    const seenC = new Set<number>();
    for (let i = 0; i < 8; i++) {
      let ori = 0;
      while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
      if (ori === 3) return null;
      const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
      const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
      const j = CORNER_NAMES.findIndex(
        (cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2,
      );
      if (j < 0 || seenC.has(j)) return null;
      seenC.add(j);
      c.cp[i] = j;
      c.co[i] = ori;
    }
    const seenE = new Set<number>();
    for (let i = 0; i < 12; i++) {
      const a = s[EDGE_FACELET[i][0]];
      const b = s[EDGE_FACELET[i][1]];
      let j = EDGE_NAMES.findIndex((ec) => ec[0] === a && ec[1] === b);
      let o = 0;
      if (j < 0) {
        j = EDGE_NAMES.findIndex((ec) => ec[0] === b && ec[1] === a);
        o = 1;
      }
      if (j < 0 || seenE.has(j)) return null;
      seenE.add(j);
      c.ep[i] = j;
      c.eo[i] = o;
    }
    if (c.toFacelets() !== s) return null;
    return c;
  }
}

// The six face turns as cubie cubes, derived from the sticker model: turn
// each face of the solved cube once and read off the cubie state.
export const BASIC: ReadonlyArray<Cube> = (() => {
  const out: Cube[] = [];
  for (let f = 0; f < 6; f++) {
    const turned = applyStickerPerm(SOLVED_FACELETS, stickerPerm(f));
    const c = Cube.fromFacelets(turned);
    if (c === null) throw new Error('sticker model produced no cube for face ' + FACES[f]);
    out.push(c);
  }
  return out;
})();

/** The name of move number m: U, U2, U', R, ... B'. */
export const moveName = (m: number): string => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

/** A move string (moves separated by white space) as move numbers, or null on a bad token. */
export function parseMoves(text: string): number[] | null {
  const out: number[] = [];
  for (const tok of text.split(/\s+/)) {
    if (tok === '') continue;
    const m = /^([URFDLB])([2']?)$/.exec(tok);
    if (m === null) return null;
    out.push(FACES.indexOf(m[1]) * 3 + (m[2] === '' ? 0 : m[2] === '2' ? 1 : 2));
  }
  return out;
}
