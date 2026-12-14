/**
 * 新しい種類の条件を 1 面に 1 つだけ出す入門面を探す（2026-12-14、A3 で 4・11・13 面を作った）。
 * 使い方: ALLOWED=これまでに出た種類(カンマ区切り) npx vite-node scripts/generate-intro-stage.ts <新しい種類> <章> <駒数> <ルール数> [試行回数]
 * 唯一解・章のバー・飾りのルールなし・既存面と鏡写しで重ならない、を満たす候補を 3 つまで JSON で出す。
 */
import { SPECIES, SHAPES, validateStage, countSolutions, solverLevel } from '@/engine';
import type { AnimalInstance, CellTerrain, Species, ShapeKey, SpeciesCondition, Stage } from '@/engine';
import { gradeStage, meetsChapterBar } from '@/lib/stage-difficulty';
import { STAGES } from '@/levels/stages';

const [target, chapterArg, piecesArg, rulesArg, triesArg] = process.argv.slice(2);
const chapter = Number(chapterArg);
const pieces = Number(piecesArg);
const ruleCount = Number(rulesArg);
const tries = Number(triesArg ?? 20000);
const allowed = (process.env.ALLOWED ?? '').split(',').filter(Boolean);

const rand = (n: number) => Math.floor(Math.random() * n);
const choice = <T,>(a: readonly T[]): T => a[rand(a.length)];
const shuffle = <T,>(a: T[]): T[] => {
  const o = [...a];
  for (let i = o.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [o[i], o[j]] = [o[j], o[i]];
  }
  return o;
};
const ALL = Object.keys(SPECIES) as Species[];
const cellsOf = (s: Species) => SHAPES[SPECIES[s].shape as ShapeKey].length;

const connected = (g: CellTerrain[][]) => {
  const R = g.length, C = g[0].length;
  const land: [number, number][] = [];
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if (g[r][c] === 'land') land.push([r, c]);
  if (!land.length) return false;
  const seen = new Set([`${land[0][0]},${land[0][1]}`]);
  const st = [land[0]];
  while (st.length) {
    const [r, c] = st.pop()!;
    for (const [nr, nc] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
      if (nr < 0 || nc < 0 || nr >= R || nc >= C || g[nr][nc] !== 'land') continue;
      const k = `${nr},${nc}`;
      if (!seen.has(k)) {
        seen.add(k);
        st.push([nr, nc]);
      }
    }
  }
  return seen.size === land.length;
};

const rule = (kind: string, others: Species[]): SpeciesCondition | null => {
  const t = choice(others);
  switch (kind) {
    case 'minDistance':
      return { kind, from: t, distance: 2 + rand(2) } as SpeciesCondition;
    case 'exactDistance':
      return { kind, with: t, distance: 1 + rand(3) } as SpeciesCondition;
    default:
      return { kind, with: t } as SpeciesCondition;
  }
};

const mirrorKey = (s: Stage) => {
  const key = (rows: CellTerrain[][]) => rows.map((r) => r.join(',')).join('|');
  const v = [s.terrain, s.terrain.map((r) => [...r].reverse()), [...s.terrain].reverse(), [...s.terrain].reverse().map((r) => [...r].reverse())];
  return `${v.map(key).sort()[0]}::${s.animals.map((a) => a.species).sort().join(',')}`;
};
const existing = new Set(STAGES.map(mirrorKey));

let found = 0;
for (let n = 0; n < tries && found < 3; n++) {
  const roster = shuffle(ALL).slice(0, pieces);
  const cells = roster.reduce((a, s) => a + cellsOf(s), 0);
  const sizes: [number, number][] = [];
  for (let r = 3; r <= 5; r++) for (let c = 4; c <= 5; c++) if (r * c >= cells + 2 && r * c <= cells + 10) sizes.push([r, c]);
  if (!sizes.length) continue;
  const [R, C] = choice(sizes);
  const g: CellTerrain[][] = Array.from({ length: R }, () => Array<CellTerrain>(C).fill('land'));
  let land = R * C;
  const want = cells;
  for (let k = 0; k < 200 && land > want; k++) {
    const r = rand(R), c = rand(C);
    if (g[r][c] !== 'land') continue;
    g[r][c] = 'wall';
    if (!connected(g)) g[r][c] = 'land';
    else land--;
  }
  if (land > want) continue;
  let uid = 0;
  const animals: AnimalInstance[] = roster.map((s) => ({ instanceId: `${s}-${uid++}`, species: s }));
  const base: Stage = { id: 'draft', name: 'draft', rows: R, cols: C, terrain: g, animals, animalRules: {} };
  if (validateStage(base).length) continue;
  if (existing.has(mirrorKey(base))) continue;

  const order = shuffle(roster);
  const rules: Partial<Record<Species, SpeciesCondition>> = {};
  const r0 = rule(target, roster.filter((s) => s !== order[0]));
  if (!r0) continue;
  rules[order[0]] = r0;
  for (let i = 1; i < ruleCount; i++) {
    const sp = order[i];
    const r = rule(choice(allowed), roster.filter((s) => s !== sp));
    if (!r) continue;
    rules[sp] = r;
  }
  if (Object.keys(rules).length !== ruleCount) continue;
  const stage: Stage = { ...base, animalRules: rules };
  if (countSolutions(stage, 2) !== 1) continue;
  const grade = gradeStage(stage);
  if (meetsChapterBar(grade, chapter, stage).length) continue;
  const lv = solverLevel(stage);
  let decorative = false;
  for (const sp of Object.keys(rules)) {
    const rest = { ...rules };
    delete rest[sp as Species];
    const t = { ...stage, animalRules: rest };
    if (countSolutions(t, 2) === 1 && solverLevel(t) === lv) decorative = true;
  }
  if (decorative) continue;
  found++;
  console.log(
    JSON.stringify({
      level: grade.level,
      ruleMoves: grade.ruleMoves,
      packings: grade.geometricPackings,
      rows: R,
      cols: C,
      terrain: g.map((row) => row.map((t) => (t === 'land' ? '.' : '#')).join('')),
      animals: roster,
      rules,
    })
  );
}
console.log('done', found);
