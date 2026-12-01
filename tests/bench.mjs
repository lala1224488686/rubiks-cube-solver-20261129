// Benchmark my solver on the practice set; verifies solutions with the kit's cube.
import { readFileSync, readdirSync } from 'node:fs';
import { Cube as KitCube, parseMoves as kitParse } from '../../kit/rubiks-cube-solver-01-run-20261129-kit/program/scorer/checker/cube.mjs';
import { Cube, moveName } from '../cube.ts';
import { initTables, solve } from '../twophase.ts';

const budget = parseInt(process.argv[2] || '2000000', 10);
const dir = process.argv[3] || '../../kit/rubiks-cube-solver-01-run-20261129-kit/practice/input';
const t0 = Date.now();
initTables();
console.log(`initTables: ${((Date.now() - t0) / 1000).toFixed(2)}s`);
const ids = readdirSync(dir).sort();
let totalNodes = 0, totalLen = 0, fails = 0;
const t1 = Date.now();
for (const id of ids) {
  const s = readFileSync(`${dir}/${id}/cube.txt`, 'utf8').trim();
  const cube = Cube.fromFacelets(s);
  const r = solve(cube, { maxLength: 22, nodes: budget, stopAt: 14 });
  const moves = r.moves ?? [];
  // verify with kit cube
  const kc = KitCube.fromFacelets(s);
  const ok = kc.apply(kitParse(moves.map(moveName).join(' '))).isSolved();
  if (!ok) fails++;
  totalNodes += r.nodes; totalLen += moves.length;
  console.log(`${id}: ${moves.length} moves, ${r.nodes} nodes, solved=${ok} :: ${moves.map(moveName).join(' ')}`);
}
const el = (Date.now() - t1) / 1000;
console.log(`solve total: ${el.toFixed(2)}s, avg len ${(totalLen / ids.length).toFixed(1)}, total nodes ${totalNodes}, fails ${fails}`);
console.log(`nodes/sec ~${Math.round(totalNodes / el)}`);
