import { LEVELS, rotateCells } from '../src/levels.ts';
import { canPlaceGeometrically, cellKey, checkWin, evaluateBoard, getCatCells } from '../src/rules.ts';
import type { CatDef, Cell, LevelDef, PlacedCat } from '../src/types.ts';

interface SolveStats {
  hintValid: boolean;
  geoSolutions: number;
  legalSolutions: number;
}

function getUniqueOrientations(cat: CatDef): Array<{ rot: 0 | 1 | 2 | 3; cells: Cell[] }> {
  const seen = new Set<string>();
  const out: Array<{ rot: 0 | 1 | 2 | 3; cells: Cell[] }> = [];
  for (const rot of [0, 1, 2, 3] as const) {
    const cells = rotateCells(cat.baseShape, rot);
    const sig = cells
      .map((c) => `${c.r},${c.c}`)
      .sort()
      .join(';');
    if (!seen.has(sig)) {
      seen.add(sig);
      out.push({ rot, cells });
    }
  }
  return out;
}

function solveLevel(level: LevelDef, enforceTraits: boolean, maxCount = 500): number {
  const validCellsCount = level.rows * level.cols - level.obstacles.length;
  const catsTotal = level.cats.reduce((acc, c) => acc + c.baseShape.length, 0);
  if (validCellsCount !== catsTotal) {
    throw new Error(`Level ${level.id}: valid cells (${validCellsCount}) !== cat cells (${catsTotal})`);
  }

  // 按格数降序 + 约束较强优先排序以加速回溯
  const sortedCats = [...level.cats].sort((a, b) => b.baseShape.length - a.baseShape.length);
  const orientationsMap = new Map(sortedCats.map((c) => [c.id, getUniqueOrientations(c)]));
  const placed: PlacedCat[] = [];
  let count = 0;

  function backtrack(idx: number): void {
    if (count >= maxCount) return;
    if (idx === sortedCats.length) {
      if (!enforceTraits || checkWin(level, placed)) {
        count++;
      }
      return;
    }

    const cat = sortedCats[idx];
    const orientations = orientationsMap.get(cat.id)!;

    for (const ori of orientations) {
      for (let r = 0; r < level.rows; r++) {
        for (let c = 0; c < level.cols; c++) {
          const cells = ori.cells.map((cell) => ({ r: r + cell.r, c: c + cell.c }));
          const geo = canPlaceGeometrically(level, placed, cat.id, cells);
          if (!geo.ok) continue;

          const candidate: PlacedCat = { catId: cat.id, row: r, col: c, rot: ori.rot };
          if (enforceTraits) {
            const evalRes = evaluateBoard(level, placed, candidate);
            if (evalRes.hardConflicts.length > 0) continue;
          }

          placed.push(candidate);
          backtrack(idx + 1);
          placed.pop();
          if (count >= maxCount) return;
        }
      }
    }
  }

  backtrack(0);
  return count;
}

function verifyHint(level: LevelDef): boolean {
  const placed: PlacedCat[] = [];
  const used = new Set<string>();
  for (const cat of level.cats) {
    const cells = getCatCells(cat, cat.hintSolution.row, cat.hintSolution.col, cat.hintSolution.rot);
    const geo = canPlaceGeometrically(level, placed, cat.id, cells);
    if (!geo.ok) {
      console.error(`[FAIL] ${level.id} hint geometric fail on ${cat.id}: ${geo.reason}`);
      return false;
    }
    for (const cell of cells) {
      used.add(cellKey(cell.r, cell.c));
    }
    placed.push({
      catId: cat.id,
      row: cat.hintSolution.row,
      col: cat.hintSolution.col,
      rot: cat.hintSolution.rot
    });
  }
  const expectedCount = level.rows * level.cols - level.obstacles.length;
  if (used.size !== expectedCount) {
    console.error(`[FAIL] ${level.id} hint cells=${used.size}, expected=${expectedCount}`);
    return false;
  }
  if (!checkWin(level, placed)) {
    const evalRes = evaluateBoard(level, placed);
    console.error(`[FAIL] ${level.id} hint fails trait constraints:`, evalRes);
    return false;
  }
  return true;
}

let allPassed = true;
console.log('=== CatGrid 离线关卡数学验证报告 ===');
for (const level of LEVELS) {
  const hintValid = verifyHint(level);
  const geoSolutions = solveLevel(level, false, 500);
  const legalSolutions = solveLevel(level, true, 500);
  const stats: SolveStats = { hintValid, geoSolutions, legalSolutions };

  const necessityOk = level.index === 1 ? legalSolutions >= 1 : geoSolutions > legalSolutions && legalSolutions >= 1;
  const status = hintValid && necessityOk ? 'PASS' : 'FAIL';
  if (status !== 'PASS') allPassed = false;

  console.log(
    `[${status}] ${level.id}《${level.title}》 | hint=${stats.hintValid} | geoSolutions=${stats.geoSolutions}${stats.geoSolutions === 500 ? '+' : ''} | legalSolutions=${stats.legalSolutions}`
  );
}

if (!allPassed) {
  throw new Error('关卡数学校验未通过');
}
