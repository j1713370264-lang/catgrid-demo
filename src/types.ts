export interface Cell {
  r: number;
  c: number;
}

export type TraitType =
  | 'calm'
  | 'grumpy'
  | 'noisy'
  | 'sun_lover'
  | 'shade_lover'
  | 'clingy'
  | 'shy'
  | 'snorer'
  | 'light_sleeper';

export type SpeciesType =
  | 'black_long'
  | 'orange_tabby'
  | 'calico'
  | 'cow_cat'
  | 'grey_grumpy'
  | 'ragdoll'
  | 'siamese'
  | 'tabby_brown'
  | 'white_sleepy';

export type ObstacleKind = 'plant' | 'yarn' | 'box';

export interface ObstacleCell extends Cell {
  kind: ObstacleKind;
}

export interface CatDef {
  id: string;
  name: string;
  species: SpeciesType;
  shapeName: string;
  /** 以 (r, c) 表示的基础格集合，第 0 格默认为头部锚点，最后一格为尾部锚点 */
  baseShape: Cell[];
  traits: TraitType[];
  partnerId?: string;
  ribbonColor?: string;
  /** 仅用于底部轻微说明条与图鉴，游戏内主要依靠表情与气泡识别 */
  traitSummary: string;
  hintSolution: {
    row: number;
    col: number;
    rot: 0 | 1 | 2 | 3;
  };
}

export interface LevelDef {
  id: string;
  index: number;
  title: string;
  subtitle: string;
  rows: number;
  cols: number;
  carpetColor: string;
  carpetPatternColor: string;
  obstacles: ObstacleCell[];
  sunbeamCells: Cell[];
  cats: CatDef[];
}

export interface PlacedCat {
  catId: string;
  row: number;
  col: number;
  rot: 0 | 1 | 2 | 3;
}

export interface ConflictItem {
  catId: string;
  otherCatId?: string;
  reason: 'grumpy_noisy' | 'needs_sun' | 'avoids_sun' | 'snore_wake' | 'too_crowded' | 'clingy_unpaired';
  bubble: string;
  label: string;
  severity: 'hard' | 'soft';
}

export interface EvaluationResult {
  hardConflicts: ConflictItem[];
  softWarnings: ConflictItem[];
  satisfiedPairs: Array<[string, string]>;
}
