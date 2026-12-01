import type { Cell, LevelDef } from './types.ts';

export const SHAPES: Record<string, Cell[]> = {
  I1: [{ r: 0, c: 0 }],
  I2: [{ r: 0, c: 0 }, { r: 0, c: 1 }],
  I3: [{ r: 0, c: 0 }, { r: 0, c: 1 }, { r: 0, c: 2 }],
  I4: [{ r: 0, c: 0 }, { r: 0, c: 1 }, { r: 0, c: 2 }, { r: 0, c: 3 }],
  O4: [{ r: 0, c: 0 }, { r: 0, c: 1 }, { r: 1, c: 1 }, { r: 1, c: 0 }],
  L3: [{ r: 0, c: 0 }, { r: 1, c: 0 }, { r: 1, c: 1 }],
  L4: [{ r: 0, c: 0 }, { r: 1, c: 0 }, { r: 2, c: 0 }, { r: 2, c: 1 }],
  J4: [{ r: 0, c: 1 }, { r: 1, c: 1 }, { r: 2, c: 1 }, { r: 2, c: 0 }],
  T4: [{ r: 0, c: 1 }, { r: 0, c: 0 }, { r: 0, c: 2 }, { r: 1, c: 1 }]
};

/**
 * 顺时针旋转 cells (rot * 90°) 并归一化至左上角 (0, 0)，保持数组元素顺序以保留头尾锚点。
 */
export function rotateCells(cells: Cell[], rot: 0 | 1 | 2 | 3): Cell[] {
  let current = cells.map((cell) => ({ r: cell.r, c: cell.c }));
  for (let i = 0; i < rot; i++) {
    current = current.map((cell) => ({ r: cell.c, c: -cell.r }));
    let minR = Infinity;
    let minC = Infinity;
    for (const cell of current) {
      if (cell.r < minR) minR = cell.r;
      if (cell.c < minC) minC = cell.c;
    }
    current = current.map((cell) => ({ r: cell.r - minR, c: cell.c - minC }));
  }
  return current;
}

export function getShapeBounds(cells: Cell[]): { rows: number; cols: number } {
  let maxR = 0;
  let maxC = 0;
  for (const cell of cells) {
    if (cell.r > maxR) maxR = cell.r;
    if (cell.c > maxC) maxC = cell.c;
  }
  return { rows: maxR + 1, cols: maxC + 1 };
}

export const LEVELS: LevelDef[] = [
  {
    id: '1-01',
    index: 1,
    title: '第一次挤猫窝',
    subtitle: '轻点猫咪旋转，拖拽填满午后地毯',
    rows: 3,
    cols: 3,
    carpetColor: '#F1B2C4',
    carpetPatternColor: '#E79DB2',
    obstacles: [],
    sunbeamCells: [],
    cats: [
      {
        id: 'lv1_black',
        name: '黑条长猫',
        species: 'black_long',
        shapeName: 'I3',
        baseShape: SHAPES.I3,
        traits: ['calm'],
        traitSummary: '黑条长猫 · 性格温顺，哪儿都能睡',
        hintSolution: { row: 0, col: 0, rot: 1 }
      },
      {
        id: 'lv1_calico',
        name: '三花折耳',
        species: 'calico',
        shapeName: 'L3',
        baseShape: SHAPES.L3,
        traits: ['calm'],
        traitSummary: '三花折耳 · 喜欢缩在拐角打盹',
        hintSolution: { row: 0, col: 1, rot: 2 }
      },
      {
        id: 'lv1_cow',
        name: '奶牛小不点',
        species: 'cow_cat',
        shapeName: 'I1',
        baseShape: SHAPES.I1,
        traits: ['calm'],
        traitSummary: '奶牛小不点 · 专门补齐小空位',
        hintSolution: { row: 1, col: 1, rot: 0 }
      },
      {
        id: 'lv1_orange',
        name: '橘色圆团',
        species: 'orange_tabby',
        shapeName: 'I2',
        baseShape: SHAPES.I2,
        traits: ['calm'],
        traitSummary: '橘色圆团 · 软绵绵的标准两格猫',
        hintSolution: { row: 2, col: 1, rot: 0 }
      }
    ]
  },
  {
    id: '1-02',
    index: 2,
    title: '别挨着我',
    subtitle: '暴躁猫绝不和话痨猫贴边挨着',
    rows: 3,
    cols: 4,
    carpetColor: '#F1B2C4',
    carpetPatternColor: '#E79DB2',
    obstacles: [],
    sunbeamCells: [],
    cats: [
      {
        id: 'lv2_grumpy',
        name: '暴躁黑条',
        species: 'black_long',
        shapeName: 'I3',
        baseShape: SHAPES.I3,
        traits: ['grumpy'],
        traitSummary: '暴躁黑条 · 脾气很冲，不能正交挨着话痨猫',
        hintSolution: { row: 0, col: 0, rot: 1 }
      },
      {
        id: 'lv2_calico',
        name: '三花软垫',
        species: 'calico',
        shapeName: 'O4',
        baseShape: SHAPES.O4,
        traits: ['calm'],
        traitSummary: '三花软垫 · 性格温顺，天然隔音墙',
        hintSolution: { row: 0, col: 1, rot: 0 }
      },
      {
        id: 'lv2_grey',
        name: '温顺灰L',
        species: 'grey_grumpy',
        shapeName: 'L4',
        baseShape: SHAPES.L4,
        traits: ['calm'],
        traitSummary: '温顺灰猫 · 默默帮大家隔开距离',
        hintSolution: { row: 1, col: 1, rot: 3 }
      },
      {
        id: 'lv2_noisy',
        name: '话痨小橘',
        species: 'orange_tabby',
        shapeName: 'I1',
        baseShape: SHAPES.I1,
        traits: ['noisy'],
        traitSummary: '话痨小橘 · 一直在喵喵叫，别放暴躁猫旁边',
        hintSolution: { row: 0, col: 3, rot: 0 }
      }
    ]
  },
  {
    id: '1-03',
    index: 3,
    title: '阳光午睡',
    subtitle: '墨镜喜阳猫全格晒太阳，长毛布偶怕热避阳',
    rows: 4,
    cols: 4,
    carpetColor: '#E8B7A6',
    carpetPatternColor: '#DC9F8B',
    obstacles: [],
    sunbeamCells: [
      { r: 0, c: 0 },
      { r: 0, c: 1 },
      { r: 1, c: 0 },
      { r: 1, c: 1 }
    ],
    cats: [
      {
        id: 'lv3_sun',
        name: '暖阳橘团',
        species: 'orange_tabby',
        shapeName: 'I2',
        baseShape: SHAPES.I2,
        traits: ['sun_lover'],
        traitSummary: '暖阳橘团 · 身体必须全部踩在阳光格内',
        hintSolution: { row: 0, col: 0, rot: 0 }
      },
      {
        id: 'lv3_grey',
        name: '小灰团子',
        species: 'grey_grumpy',
        shapeName: 'L3',
        baseShape: SHAPES.L3,
        traits: ['calm'],
        traitSummary: '小灰团子 · 性格随和，阳光阴凉都行',
        hintSolution: { row: 0, col: 1, rot: 3 }
      },
      {
        id: 'lv3_noisy',
        name: '话痨奶牛',
        species: 'cow_cat',
        shapeName: 'L3',
        baseShape: SHAPES.L3,
        traits: ['noisy'],
        traitSummary: '话痨奶牛 · 爱唱歌，小心别吵到暴躁长黑',
        hintSolution: { row: 1, col: 0, rot: 0 }
      },
      {
        id: 'lv3_shade',
        name: '怕热布偶',
        species: 'ragdoll',
        shapeName: 'L4',
        baseShape: SHAPES.L4,
        traits: ['shade_lover'],
        traitSummary: '怕热布偶 · 长毛怕晒，任何一格不能碰阳光',
        hintSolution: { row: 2, col: 0, rot: 3 }
      },
      {
        id: 'lv3_grumpy',
        name: '暴躁长黑',
        species: 'black_long',
        shapeName: 'I4',
        baseShape: SHAPES.I4,
        traits: ['grumpy'],
        traitSummary: '暴躁长黑 · 讨厌噪音，必须远离话痨奶牛',
        hintSolution: { row: 0, col: 3, rot: 1 }
      }
    ]
  },
  {
    id: '1-04',
    index: 4,
    title: '贴贴与社恐',
    subtitle: '蝴蝶结搭档必须贴紧，社恐猫最多只挨 1 只猫',
    rows: 4,
    cols: 4,
    carpetColor: '#B8CBB9',
    carpetPatternColor: '#A2B9A4',
    obstacles: [
      { r: 0, c: 3, kind: 'plant' },
      { r: 3, c: 0, kind: 'yarn' }
    ],
    sunbeamCells: [],
    cats: [
      {
        id: 'lv4_shy',
        name: '社恐煤球',
        species: 'black_long',
        shapeName: 'I2',
        baseShape: SHAPES.I2,
        traits: ['shy'],
        traitSummary: '社恐煤球 · 最多只能正交挨着 1 只其他猫咪',
        hintSolution: { row: 0, col: 0, rot: 1 }
      },
      {
        id: 'lv4_tabby',
        name: '温和狸花',
        species: 'tabby_brown',
        shapeName: 'J4',
        baseShape: SHAPES.J4,
        traits: ['calm'],
        traitSummary: '温和狸花 · 稳重好脾气，能挡住多余社交',
        hintSolution: { row: 0, col: 0, rot: 0 }
      },
      {
        id: 'lv4_siamese',
        name: '蓝结暹罗',
        species: 'siamese',
        shapeName: 'L3',
        baseShape: SHAPES.L3,
        traits: ['clingy'],
        partnerId: 'lv4_ragdoll',
        ribbonColor: '#4E82B4',
        traitSummary: '蓝结暹罗 · 粘人搭档，必须紧挨粉结布偶',
        hintSolution: { row: 0, col: 2, rot: 0 }
      },
      {
        id: 'lv4_ragdoll',
        name: '粉结布偶',
        species: 'ragdoll',
        shapeName: 'L3',
        baseShape: SHAPES.L3,
        traits: ['clingy'],
        partnerId: 'lv4_siamese',
        ribbonColor: '#D96B8A',
        traitSummary: '粉结布偶 · 粘人搭档，必须紧挨蓝结暹罗',
        hintSolution: { row: 2, col: 2, rot: 2 }
      },
      {
        id: 'lv4_orange',
        name: '小橘团',
        species: 'orange_tabby',
        shapeName: 'I2',
        baseShape: SHAPES.I2,
        traits: ['calm'],
        traitSummary: '小橘团 · 在毛线球旁边舒舒服服躺平',
        hintSolution: { row: 3, col: 1, rot: 0 }
      }
    ]
  },
  {
    id: '1-05',
    index: 5,
    title: '午夜呼噜风暴',
    subtitle: '呼噜怪外扩一圈（含斜角）全是噪音区',
    rows: 4,
    cols: 5,
    carpetColor: '#C4B7D6',
    carpetPatternColor: '#B1A2C7',
    obstacles: [],
    sunbeamCells: [
      { r: 0, c: 3 },
      { r: 0, c: 4 },
      { r: 1, c: 3 },
      { r: 1, c: 4 }
    ],
    cats: [
      {
        id: 'lv5_snorer',
        name: '呼噜胖橘',
        species: 'orange_tabby',
        shapeName: 'O4',
        baseShape: SHAPES.O4,
        traits: ['snorer'],
        traitSummary: '呼噜胖橘 · 周围 8-邻接全是震天呼噜声',
        hintSolution: { row: 2, col: 0, rot: 0 }
      },
      {
        id: 'lv5_sleeper',
        name: '浅睡白猫',
        species: 'white_sleepy',
        shapeName: 'I2',
        baseShape: SHAPES.I2,
        traits: ['light_sleeper'],
        traitSummary: '浅睡白猫 · 戴眼罩也要避开呼噜怪外扩一圈',
        hintSolution: { row: 0, col: 0, rot: 0 }
      },
      {
        id: 'lv5_sun',
        name: '晒阳三花',
        species: 'calico',
        shapeName: 'L3',
        baseShape: SHAPES.L3,
        traits: ['sun_lover'],
        traitSummary: '晒阳三花 · 全身都得晒到右上角阳光',
        hintSolution: { row: 0, col: 3, rot: 2 }
      },
      {
        id: 'lv5_shade',
        name: '怕热黑条',
        species: 'black_long',
        shapeName: 'I3',
        baseShape: SHAPES.I3,
        traits: ['shade_lover'],
        traitSummary: '怕热黑条 · 不能踩到任何阳光格',
        hintSolution: { row: 3, col: 2, rot: 0 }
      },
      {
        id: 'lv5_tabby',
        name: '大长条狸花',
        species: 'tabby_brown',
        shapeName: 'L4',
        baseShape: SHAPES.L4,
        traits: ['calm'],
        traitSummary: '大长条狸花 · 性格沉稳，天然隔音带',
        hintSolution: { row: 0, col: 0, rot: 3 }
      },
      {
        id: 'lv5_cow',
        name: '贪玩奶牛',
        species: 'cow_cat',
        shapeName: 'T4',
        baseShape: SHAPES.T4,
        traits: ['calm'],
        traitSummary: '贪玩奶牛 · 四脚朝天卡住中间空档',
        hintSolution: { row: 1, col: 2, rot: 2 }
      }
    ]
  }
];
