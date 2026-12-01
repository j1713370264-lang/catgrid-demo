import { rotateCells } from './levels.ts';
import type { CatDef, Cell, ConflictItem, EvaluationResult, LevelDef, PlacedCat } from './types.ts';

export function cellKey(r: number, c: number): string {
  return `${r},${c}`;
}

export function getCatCells(catDef: CatDef, row: number, col: number, rot: 0 | 1 | 2 | 3): Cell[] {
  const local = rotateCells(catDef.baseShape, rot);
  return local.map((cell) => ({ r: row + cell.r, c: col + cell.c }));
}

export function isObstacleCell(level: LevelDef, r: number, c: number): boolean {
  return level.obstacles.some((o) => o.r === r && o.c === c);
}

export function isSunbeamCell(level: LevelDef, r: number, c: number): boolean {
  return level.sunbeamCells.some((s) => s.r === r && s.c === c);
}

export function canPlaceGeometrically(
  level: LevelDef,
  placedCats: PlacedCat[],
  movingCatId: string,
  cells: Cell[]
): { ok: boolean; reason?: 'oob' | 'obstacle' | 'overlap' } {
  const occupied = new Set<string>();
  for (const placed of placedCats) {
    if (placed.catId === movingCatId) continue;
    const def = level.cats.find((c) => c.id === placed.catId);
    if (!def) continue;
    for (const cell of getCatCells(def, placed.row, placed.col, placed.rot)) {
      occupied.add(cellKey(cell.r, cell.c));
    }
  }

  for (const cell of cells) {
    if (cell.r < 0 || cell.r >= level.rows || cell.c < 0 || cell.c >= level.cols) {
      return { ok: false, reason: 'oob' };
    }
    if (isObstacleCell(level, cell.r, cell.c)) {
      return { ok: false, reason: 'obstacle' };
    }
    if (occupied.has(cellKey(cell.r, cell.c))) {
      return { ok: false, reason: 'overlap' };
    }
  }

  return { ok: true };
}

function areOrthogonallyAdjacent(aCells: Cell[], bCells: Cell[]): boolean {
  const bSet = new Set(bCells.map((c) => cellKey(c.r, c.c)));
  for (const a of aCells) {
    if (
      bSet.has(cellKey(a.r - 1, a.c)) ||
      bSet.has(cellKey(a.r + 1, a.c)) ||
      bSet.has(cellKey(a.r, a.c - 1)) ||
      bSet.has(cellKey(a.r, a.c + 1))
    ) {
      return true;
    }
  }
  return false;
}

function areChebyshevAdjacent(aCells: Cell[], bCells: Cell[]): boolean {
  for (const a of aCells) {
    for (const b of bCells) {
      if (Math.max(Math.abs(a.r - b.r), Math.abs(a.c - b.c)) <= 1) {
        return true;
      }
    }
  }
  return false;
}

/**
 * 计算棋盘上（含可选候选放置）全部猫咪的性格硬冲突与软提示。
 */
export function evaluateBoard(
  level: LevelDef,
  placedCats: PlacedCat[],
  candidate?: PlacedCat
): EvaluationResult {
  const merged = new Map<string, PlacedCat>();
  for (const p of placedCats) {
    merged.set(p.catId, p);
  }
  if (candidate) {
    merged.set(candidate.catId, candidate);
  }

  const entries: Array<{ def: CatDef; placement: PlacedCat; cells: Cell[] }> = [];
  for (const placement of merged.values()) {
    const def = level.cats.find((c) => c.id === placement.catId);
    if (!def) continue;
    entries.push({
      def,
      placement,
      cells: getCatCells(def, placement.row, placement.col, placement.rot)
    });
  }

  const hardConflicts: ConflictItem[] = [];
  const softWarnings: ConflictItem[] = [];
  const satisfiedPairs: Array<[string, string]> = [];
  const sunSet = new Set(level.sunbeamCells.map((s) => cellKey(s.r, s.c)));

  // 1. 单体地形约束（喜阳 / 怕热）
  for (const item of entries) {
    if (item.def.traits.includes('sun_lover')) {
      const allInSun = item.cells.every((c) => sunSet.has(cellKey(c.r, c.c)));
      if (!allInSun) {
        hardConflicts.push({
          catId: item.def.id,
          reason: 'needs_sun',
          bubble: '☀️❄️',
          label: `${item.def.name}必须全身踩在阳光格内`,
          severity: 'hard'
        });
      }
    }
    if (item.def.traits.includes('shade_lover')) {
      const anyInSun = item.cells.some((c) => sunSet.has(cellKey(c.r, c.c)));
      if (anyInSun) {
        hardConflicts.push({
          catId: item.def.id,
          reason: 'avoids_sun',
          bubble: '☀️💦',
          label: `${item.def.name}长毛怕热，不能碰到阳光格`,
          severity: 'hard'
        });
      }
    }
  }

  // 2. 两两社交与噪音区约束
  const orthogonalNeighbors = new Map<string, Set<string>>();
  for (const item of entries) {
    orthogonalNeighbors.set(item.def.id, new Set<string>());
  }

  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const A = entries[i];
      const B = entries[j];
      const ortho = areOrthogonallyAdjacent(A.cells, B.cells);

      if (ortho) {
        orthogonalNeighbors.get(A.def.id)!.add(B.def.id);
        orthogonalNeighbors.get(B.def.id)!.add(A.def.id);

        const grumpyNoisy =
          (A.def.traits.includes('grumpy') && B.def.traits.includes('noisy')) ||
          (A.def.traits.includes('noisy') && B.def.traits.includes('grumpy'));
        if (grumpyNoisy) {
          const grumpyCat = A.def.traits.includes('grumpy') ? A.def : B.def;
          const noisyCat = A.def.traits.includes('noisy') ? A.def : B.def;
          hardConflicts.push({
            catId: grumpyCat.id,
            otherCatId: noisyCat.id,
            reason: 'grumpy_noisy',
            bubble: '💢⇄🔊',
            label: `${grumpyCat.name}受不了${noisyCat.name}一直喵喵叫`,
            severity: 'hard'
          });
        }
      }

      const snoreWake =
        (A.def.traits.includes('snorer') && B.def.traits.includes('light_sleeper')) ||
        (A.def.traits.includes('light_sleeper') && B.def.traits.includes('snorer'));
      if (snoreWake && areChebyshevAdjacent(A.cells, B.cells)) {
        const sleeper = A.def.traits.includes('light_sleeper') ? A.def : B.def;
        const snorer = A.def.traits.includes('snorer') ? A.def : B.def;
        hardConflicts.push({
          catId: sleeper.id,
          otherCatId: snorer.id,
          reason: 'snore_wake',
          bubble: '💤⚡',
          label: `${sleeper.name}被${snorer.name}的呼噜吵醒了`,
          severity: 'hard'
        });
      }
    }
  }

  // 3. 社恐猫邻居计数约束（邻接其他猫数量 <= 1）
  for (const item of entries) {
    if (item.def.traits.includes('shy')) {
      const count = orthogonalNeighbors.get(item.def.id)!.size;
      if (count > 1) {
        hardConflicts.push({
          catId: item.def.id,
          reason: 'too_crowded',
          bubble: '💦👥',
          label: `${item.def.name}社恐，最多只能挨着 1 只其他猫`,
          severity: 'hard'
        });
      }
    }
  }

  // 4. 粘人搭档检查（软约束：等待双方都落格后才决定是否满足）
  const checkedPairs = new Set<string>();
  for (const item of entries) {
    if (item.def.traits.includes('clingy') && item.def.partnerId) {
      const partnerEntry = entries.find((e) => e.def.id === item.def.partnerId);
      if (!partnerEntry) continue;
      const pairKey = [item.def.id, partnerEntry.def.id].sort().join('|');
      if (checkedPairs.has(pairKey)) continue;
      checkedPairs.add(pairKey);

      if (orthogonalNeighbors.get(item.def.id)!.has(partnerEntry.def.id)) {
        satisfiedPairs.push([item.def.id, partnerEntry.def.id]);
      } else {
        softWarnings.push({
          catId: item.def.id,
          otherCatId: partnerEntry.def.id,
          reason: 'clingy_unpaired',
          bubble: '💔',
          label: `${item.def.name}和${partnerEntry.def.name}想紧贴在一起`,
          severity: 'soft'
        });
      }
    }
  }

  return { hardConflicts, softWarnings, satisfiedPairs };
}

export function checkWin(level: LevelDef, placedCats: PlacedCat[]): boolean {
  if (placedCats.length !== level.cats.length) return false;
  const evalResult = evaluateBoard(level, placedCats);
  return evalResult.hardConflicts.length === 0 && evalResult.softWarnings.length === 0;
}
