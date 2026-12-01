import { PALETTE, drawRoundedRect } from './sceneArt.ts';
import type { CatDef, Cell, SpeciesType } from './types.ts';

export type CatMood = 'normal' | 'dragging' | 'conflict' | 'happy' | 'sleeping';

export interface CatRenderOptions {
  cellSize: number;
  localCells: Cell[];
  centerX: number;
  centerY: number;
  scaleX: number;
  scaleY: number;
  wobbleAngle: number;
  liftOffset: number;
  mood: CatMood;
  time: number;
  isHintTarget?: boolean;
  isPaired?: boolean;
}

interface SpeciesColors {
  base: string;
  secondary: string;
  accent: string;
  nose: string;
}

const SPECIES_COLORS: Record<SpeciesType, SpeciesColors> = {
  black_long: { base: '#3B3438', secondary: '#292326', accent: '#E8A838', nose: '#E99CA7' },
  orange_tabby: { base: '#F2A65A', secondary: '#D97B34', accent: '#FFF4DF', nose: '#E88B8E' },
  calico: { base: '#FFFBF3', secondary: '#E9944C', accent: '#3B3438', nose: '#E99CA7' },
  cow_cat: { base: '#FAF7F2', secondary: '#353033', accent: '#F2C14E', nose: '#E99CA7' },
  grey_grumpy: { base: '#8B8E98', secondary: '#676A75', accent: '#F6E8EA', nose: '#D98E97' },
  ragdoll: { base: '#F5EFE6', secondary: '#B6A89E', accent: '#9AB8D3', nose: '#E99CA7' },
  siamese: { base: '#F3E6D3', secondary: '#5C4438', accent: '#75A8D3', nose: '#4A362C' },
  tabby_brown: { base: '#B58963', secondary: '#7D573A', accent: '#F5E7D6', nose: '#D98E97' },
  white_sleepy: { base: '#FCFBF8', secondary: '#E5DFEC', accent: '#A894C9', nose: '#E99CA7' }
};

let cachedCanvas: HTMLCanvasElement | null = null;
function getScratchCanvas(w: number, h: number): HTMLCanvasElement {
  if (!cachedCanvas) {
    cachedCanvas = document.createElement('canvas');
  }
  if (cachedCanvas.width < w || cachedCanvas.height < h) {
    cachedCanvas.width = Math.max(cachedCanvas.width, w);
    cachedCanvas.height = Math.max(cachedCanvas.height, h);
  }
  return cachedCanvas;
}

function getBounds(cells: Cell[]): { rows: number; cols: number } {
  let maxR = 0;
  let maxC = 0;
  for (const c of cells) {
    if (c.r > maxR) maxR = c.r;
    if (c.c > maxC) maxC = c.c;
  }
  return { rows: maxR + 1, cols: maxC + 1 };
}

/**
 * 绘制连通的多格猫躯干轮廓，含 2x2 实心补洞与双耳。
 */
function drawBodySkeleton(
  ctx: CanvasRenderingContext2D,
  cells: Cell[],
  cellSize: number,
  ox: number,
  oy: number,
  bodyWidth: number,
  color: string,
  includeEars: boolean,
  fluffy: boolean
): void {
  const cellSet = new Set(cells.map((c) => `${c.r},${c.c}`));
  const pts = cells.map((c) => ({
    r: c.r,
    c: c.c,
    x: ox + (c.c + 0.5) * cellSize,
    y: oy + (c.r + 0.5) * cellSize
  }));

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = bodyWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. 每个单元格画微线保证 1x1 饱满
  for (const p of pts) {
    ctx.beginPath();
    ctx.moveTo(p.x - 0.1, p.y);
    ctx.lineTo(p.x + 0.1, p.y);
    ctx.stroke();
  }

  // 2. 正交连通桥接
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const d = Math.abs(pts[i].r - pts[j].r) + Math.abs(pts[i].c - pts[j].c);
      if (d === 1) {
        ctx.beginPath();
        ctx.moveTo(pts[i].x, pts[i].y);
        ctx.lineTo(pts[j].x, pts[j].y);
        ctx.stroke();
      }
    }
  }

  // 3. 2x2 矩形空洞填补
  for (const p of pts) {
    if (
      cellSet.has(`${p.r},${p.c + 1}`) &&
      cellSet.has(`${p.r + 1},${p.c}`) &&
      cellSet.has(`${p.r + 1},${p.c + 1}`)
    ) {
      ctx.fillRect(p.x, p.y, cellSize, cellSize);
    }
  }

  // 4. 蓬松长毛波浪边（怕热布偶）
  if (fluffy) {
    const fluffR = bodyWidth * 0.24;
    for (const p of pts) {
      for (let a = 0; a < 6; a++) {
        const ang = (a * Math.PI) / 3 + 0.3;
        ctx.beginPath();
        ctx.arc(
          p.x + Math.cos(ang) * (bodyWidth * 0.34),
          p.y + Math.sin(ang) * (bodyWidth * 0.34),
          fluffR,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    }
  }

  // 5. 头部双耳（置于第 0 格顶部）
  if (includeEars && pts.length > 0) {
    const head = pts[0];
    const earOffsetX = cellSize * 0.21;
    const earBaseY = head.y - bodyWidth * 0.32;
    const earTipY = head.y - bodyWidth * 0.68;
    const earW = cellSize * 0.17;
    const pad = (bodyWidth - cellSize * 0.78) * 0.5;

    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(head.x + dir * (earOffsetX - earW * 0.7), earBaseY);
      ctx.lineTo(head.x + dir * (earOffsetX + earW * 0.15), earTipY);
      ctx.lineTo(head.x + dir * (earOffsetX + earW * 0.9), earBaseY + cellSize * 0.08);
      ctx.closePath();
      ctx.fill();
      if (pad > 0) {
        ctx.lineWidth = pad * 2;
        ctx.stroke();
      }
    }
  }

  ctx.restore();
}

function paintSpeciesMarkings(
  ctx: CanvasRenderingContext2D,
  species: SpeciesType,
  cells: Cell[],
  cellSize: number,
  ox: number,
  oy: number,
  colors: SpeciesColors
): void {
  const bounds = getBounds(cells);
  const w = bounds.cols * cellSize;
  const h = bounds.rows * cellSize;
  const head = cells[0];
  const hx = ox + (head.c + 0.5) * cellSize;
  const hy = oy + (head.r + 0.5) * cellSize;

  ctx.save();
  if (species === 'orange_tabby' || species === 'tabby_brown') {
    ctx.strokeStyle = colors.secondary;
    ctx.lineWidth = cellSize * 0.09;
    ctx.lineCap = 'round';
    for (const cell of cells) {
      const cx = ox + (cell.c + 0.5) * cellSize;
      const cy = oy + (cell.r + 0.5) * cellSize;
      if (cell === head) {
        // 额头 M 虎斑小条纹
        ctx.beginPath();
        ctx.moveTo(cx - cellSize * 0.08, cy - cellSize * 0.34);
        ctx.lineTo(cx - cellSize * 0.08, cy - cellSize * 0.22);
        ctx.moveTo(cx, cy - cellSize * 0.36);
        ctx.lineTo(cx, cy - cellSize * 0.21);
        ctx.moveTo(cx + cellSize * 0.08, cy - cellSize * 0.34);
        ctx.lineTo(cx + cellSize * 0.08, cy - cellSize * 0.22);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(cx - cellSize * 0.28, cy - cellSize * 0.14);
        ctx.lineTo(cx - cellSize * 0.10, cy - cellSize * 0.06);
        ctx.moveTo(cx + cellSize * 0.28, cy + cellSize * 0.12);
        ctx.lineTo(cx + cellSize * 0.08, cy + cellSize * 0.18);
        ctx.stroke();
      }
    }
  } else if (species === 'calico') {
    // 橘色 & 深棕花斑
    ctx.fillStyle = colors.secondary;
    ctx.beginPath();
    ctx.arc(hx - cellSize * 0.22, hy - cellSize * 0.18, cellSize * 0.26, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = colors.accent;
    ctx.beginPath();
    ctx.arc(ox + w * 0.68, oy + h * 0.66, cellSize * 0.28, 0, Math.PI * 2);
    ctx.fill();

    if (cells.length >= 3) {
      const mid = cells[1];
      ctx.fillStyle = colors.secondary;
      ctx.beginPath();
      ctx.arc(
        ox + (mid.c + 0.65) * cellSize,
        oy + (mid.r + 0.35) * cellSize,
        cellSize * 0.22,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  } else if (species === 'cow_cat') {
    ctx.fillStyle = colors.secondary;
    // 头顶半边八字刘海
    ctx.beginPath();
    ctx.arc(hx - cellSize * 0.2, hy - cellSize * 0.24, cellSize * 0.26, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 1; i < cells.length; i++) {
      const c = cells[i];
      ctx.beginPath();
      ctx.ellipse(
        ox + (c.c + 0.52) * cellSize,
        oy + (c.r + 0.55) * cellSize,
        cellSize * 0.24,
        cellSize * 0.18,
        i * 0.8,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  } else if (species === 'siamese') {
    // 暹罗重点色脸蛋与四肢末端
    ctx.fillStyle = colors.secondary;
    ctx.beginPath();
    ctx.ellipse(hx, hy + cellSize * 0.03, cellSize * 0.25, cellSize * 0.21, 0, 0, Math.PI * 2);
    ctx.fill();
    const tail = cells[cells.length - 1];
    ctx.beginPath();
    ctx.arc(ox + (tail.c + 0.5) * cellSize, oy + (tail.r + 0.5) * cellSize, cellSize * 0.24, 0, Math.PI * 2);
    ctx.fill();
  } else if (species === 'ragdoll') {
    ctx.fillStyle = colors.secondary;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.arc(hx - cellSize * 0.22, hy - cellSize * 0.22, cellSize * 0.24, 0, Math.PI * 2);
    ctx.arc(hx + cellSize * 0.22, hy - cellSize * 0.22, cellSize * 0.24, 0, Math.PI * 2);
    ctx.fill();
  } else if (species === 'grey_grumpy') {
    ctx.fillStyle = colors.secondary;
    ctx.globalAlpha = 0.42;
    ctx.beginPath();
    ctx.ellipse(hx, hy + cellSize * 0.2, cellSize * 0.24, cellSize * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (species === 'black_long') {
    // 轻微光泽高光条
    ctx.strokeStyle = 'rgba(255, 253, 249, 0.16)';
    ctx.lineWidth = cellSize * 0.08;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(hx - cellSize * 0.1, hy - cellSize * 0.15, cellSize * 0.18, Math.PI * 1.1, Math.PI * 1.6);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawCatSticker(
  ctx: CanvasRenderingContext2D,
  cat: CatDef,
  opts: CatRenderOptions
): void {
  const { cellSize, localCells, centerX, centerY, scaleX, scaleY, wobbleAngle, liftOffset, mood, time } = opts;
  const bounds = getBounds(localCells);
  const bw = bounds.cols * cellSize;
  const bh = bounds.rows * cellSize;
  const bodyWidth = cellSize * 0.78;
  const isFluffy = cat.traits.includes('shade_lover');
  const colors = SPECIES_COLORS[cat.species];

  // 准备离屏毛色贴图（source-atop 实现 0 溢出斑纹）
  const pad = Math.ceil(cellSize * 0.55);
  const scratchW = Math.ceil(bw + pad * 2);
  const scratchH = Math.ceil(bh + pad * 2);
  const furCanvas = getScratchCanvas(scratchW, scratchH);
  const fctx = furCanvas.getContext('2d')!;
  fctx.clearRect(0, 0, furCanvas.width, furCanvas.height);

  drawBodySkeleton(fctx, localCells, cellSize, pad, pad, bodyWidth, colors.base, true, isFluffy);
  fctx.globalCompositeOperation = 'source-atop';
  paintSpeciesMarkings(fctx, cat.species, localCells, cellSize, pad, pad, colors);
  fctx.globalCompositeOperation = 'source-over';

  ctx.save();
  ctx.translate(centerX, centerY - liftOffset);
  ctx.rotate(wobbleAngle);
  ctx.scale(scaleX, scaleY);

  const ox = -bw / 2;
  const oy = -bh / 2;

  // 1. 呼噜怪：背景先画向外扩散的柔和呼噜波纹
  if (cat.traits.includes('snorer') && mood !== 'dragging') {
    const wave = (time * 0.7) % 1;
    ctx.save();
    ctx.strokeStyle = '#E8A838';
    ctx.globalAlpha = (1 - wave) * 0.42;
    ctx.lineWidth = 2.5;
    drawRoundedRect(
      ctx,
      ox - cellSize * 0.25 - wave * cellSize * 0.45,
      oy - cellSize * 0.25 - wave * cellSize * 0.45,
      bw + cellSize * 0.5 + wave * cellSize * 0.9,
      bh + cellSize * 0.5 + wave * cellSize * 0.9,
      24
    );
    ctx.stroke();
    ctx.restore();
  }

  // 2. 轻柔贴地阴影（随抬升高度拉远并柔化）
  const shadowY = 5 + liftOffset * 0.35;
  const shadowX = 2 + liftOffset * 0.12;
  drawBodySkeleton(
    ctx,
    localCells,
    cellSize,
    ox + shadowX,
    oy + shadowY,
    bodyWidth + 9,
    'rgba(47, 38, 38, 0.16)',
    true,
    isFluffy
  );

  // 3. 摇摆尾巴（放在贴纸描边层里）
  drawTail(ctx, localCells, cellSize, ox, oy, colors.base, time, mood);

  // 4. 4px 暖白贴纸外轮廓
  drawBodySkeleton(
    ctx,
    localCells,
    cellSize,
    ox,
    oy,
    bodyWidth + 8,
    PALETTE.stickerWhite,
    true,
    isFluffy
  );

  // 5. 提示目标呼吸金边
  if (opts.isHintTarget) {
    const pulse = 0.6 + 0.4 * Math.sin(time * 6);
    drawBodySkeleton(
      ctx,
      localCells,
      cellSize,
      ox,
      oy,
      bodyWidth + 11,
      `rgba(94, 163, 120, ${pulse})`,
      true,
      isFluffy
    );
  }

  // 6. 墨灰细描边
  drawBodySkeleton(
    ctx,
    localCells,
    cellSize,
    ox,
    oy,
    bodyWidth + 3,
    PALETTE.ink,
    true,
    isFluffy
  );

  // 7. 贴上裁剪后的毛色与花纹
  ctx.drawImage(furCanvas, 0, 0, scratchW, scratchH, ox - pad, oy - pad, scratchW, scratchH);

  // 8. 绘制可爱小肉垫脚爪 + 头部五官与性格饰品
  drawPaws(ctx, localCells, cellSize, ox, oy, colors);
  drawFaceAndTraits(ctx, cat, localCells[0], cellSize, ox, oy, colors, mood, time, opts.isPaired);

  ctx.restore();
}

function drawTail(
  ctx: CanvasRenderingContext2D,
  cells: Cell[],
  cellSize: number,
  ox: number,
  oy: number,
  furColor: string,
  time: number,
  mood: CatMood
): void {
  const tailCell = cells[cells.length - 1];
  const tx = ox + (tailCell.c + 0.5) * cellSize;
  const ty = oy + (tailCell.r + 0.5) * cellSize;

  // 计算远离倒数第二格的方向
  let dx = 1;
  let dy = 0.3;
  if (cells.length > 1) {
    const prev = cells[cells.length - 2];
    dx = tailCell.c - prev.c;
    dy = tailCell.r - prev.r;
  }
  const baseAng = Math.atan2(dy, dx);
  const wagSpeed = mood === 'conflict' ? 16 : mood === 'happy' ? 8 : 3.2;
  const wag = Math.sin(time * wagSpeed + tailCell.r) * (mood === 'conflict' ? 0.36 : 0.2);

  ctx.save();
  ctx.translate(tx, ty);
  ctx.rotate(baseAng + wag);

  const len = cellSize * 0.58;
  ctx.lineCap = 'round';
  // 白边 -> 墨线 -> 毛色
  for (const pass of [
    { w: cellSize * 0.24, c: PALETTE.stickerWhite },
    { w: cellSize * 0.17, c: PALETTE.ink },
    { w: cellSize * 0.12, c: furColor }
  ]) {
    ctx.strokeStyle = pass.c;
    ctx.lineWidth = pass.w;
    ctx.beginPath();
    ctx.moveTo(cellSize * 0.18, 0);
    ctx.quadraticCurveTo(len * 0.68, -cellSize * 0.22, len, -cellSize * 0.06);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPaws(
  ctx: CanvasRenderingContext2D,
  cells: Cell[],
  cellSize: number,
  ox: number,
  oy: number,
  colors: SpeciesColors
): void {
  if (cells.length < 2) return;
  ctx.save();
  ctx.fillStyle = colors.base === '#3B3438' ? '#4C4449' : '#FFFDF9';
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.6;
  const tail = cells[cells.length - 1];
  const px = ox + (tail.c + 0.5) * cellSize;
  const py = oy + (tail.r + 0.5) * cellSize + cellSize * 0.24;
  ctx.beginPath();
  ctx.ellipse(px - cellSize * 0.12, py, cellSize * 0.08, cellSize * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(px + cellSize * 0.12, py, cellSize * 0.08, cellSize * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawFaceAndTraits(
  ctx: CanvasRenderingContext2D,
  cat: CatDef,
  headCell: Cell,
  cellSize: number,
  ox: number,
  oy: number,
  colors: SpeciesColors,
  mood: CatMood,
  time: number,
  isPaired?: boolean
): void {
  const hx = ox + (headCell.c + 0.5) * cellSize;
  const hy = oy + (headCell.r + 0.5) * cellSize;
  const bodyWidth = cellSize * 0.78;
  const isBlack = cat.species === 'black_long';
  const lineCol = isBlack ? '#FFFDF9' : PALETTE.ink;

  ctx.save();
  // 内耳粉色三角
  const earOffsetX = cellSize * 0.21;
  const earBaseY = hy - bodyWidth * 0.30;
  const earTipY = hy - bodyWidth * 0.56;
  ctx.fillStyle = '#F2B5BE';
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(hx + dir * (earOffsetX - cellSize * 0.06), earBaseY);
    ctx.lineTo(hx + dir * (earOffsetX + cellSize * 0.02), earTipY);
    ctx.lineTo(hx + dir * (earOffsetX + cellSize * 0.09), earBaseY + cellSize * 0.03);
    ctx.closePath();
    ctx.fill();
  }

  // 腮红（社恐猫更加明显）
  const isShy = cat.traits.includes('shy');
  ctx.fillStyle = isShy ? 'rgba(235, 118, 130, 0.55)' : 'rgba(242, 152, 165, 0.42)';
  ctx.beginPath();
  ctx.ellipse(hx - cellSize * 0.19, hy + cellSize * 0.04, cellSize * 0.075, cellSize * 0.045, 0, 0, Math.PI * 2);
  ctx.ellipse(hx + cellSize * 0.19, hy + cellSize * 0.04, cellSize * 0.075, cellSize * 0.045, 0, 0, Math.PI * 2);
  ctx.fill();

  // 眼睛：根据状态与性格绘制
  const eyeY = hy - cellSize * 0.05;
  const eyeDX = cellSize * 0.13;
  const eyeR = cellSize * 0.058;

  if (cat.traits.includes('sun_lover')) {
    // 喜阳猫：圆框小墨镜
    ctx.fillStyle = '#2F2626';
    ctx.strokeStyle = '#E8A838';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hx - eyeDX, eyeY, eyeR * 1.45, 0, Math.PI * 2);
    ctx.arc(hx + eyeDX, eyeY, eyeR * 1.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(hx - eyeDX + eyeR * 1.4, eyeY);
    ctx.lineTo(hx + eyeDX - eyeR * 1.4, eyeY);
    ctx.stroke();
  } else if (cat.traits.includes('light_sleeper') && mood !== 'conflict') {
    // 浅睡猫：淡紫睡眠眼罩
    ctx.fillStyle = '#B8A6D9';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.8;
    drawRoundedRect(ctx, hx - cellSize * 0.24, eyeY - cellSize * 0.075, cellSize * 0.48, cellSize * 0.15, 6);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#6A5B8C';
    ctx.beginPath();
    ctx.arc(hx - eyeDX, eyeY + 1, eyeR * 0.8, 0.2, Math.PI - 0.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(hx + eyeDX, eyeY + 1, eyeR * 0.8, 0.2, Math.PI - 0.2);
    ctx.stroke();
  } else if (mood === 'happy' || cat.traits.includes('snorer')) {
    // 笑眼 / 呼噜闭眼
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      if (cat.traits.includes('snorer') && mood !== 'happy') {
        ctx.arc(hx + dir * eyeDX, eyeY, eyeR * 0.9, 0.2, Math.PI - 0.2);
      } else {
        ctx.arc(hx + dir * eyeDX, eyeY + eyeR * 0.4, eyeR * 0.95, Math.PI + 0.25, -0.25);
      }
      ctx.stroke();
    }
  } else if (mood === 'conflict') {
    // 炸毛叉眼 X X
    ctx.strokeStyle = isBlack ? '#FF9494' : PALETTE.danger;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (const dir of [-1, 1]) {
      const ex = hx + dir * eyeDX;
      ctx.beginPath();
      ctx.moveTo(ex - eyeR, eyeY - eyeR);
      ctx.lineTo(ex + eyeR, eyeY + eyeR);
      ctx.moveTo(ex + eyeR, eyeY - eyeR);
      ctx.lineTo(ex - eyeR, eyeY + eyeR);
      ctx.stroke();
    }
  } else {
    // 正常圆眼（黑猫金瞳、其他墨黑瞳带白高光）
    const pupilColor = isBlack ? '#F5C451' : '#2F2626';
    const rScale = mood === 'dragging' ? 1.22 : 1;
    for (const dir of [-1, 1]) {
      const ex = hx + dir * eyeDX;
      ctx.fillStyle = pupilColor;
      ctx.beginPath();
      ctx.arc(ex, eyeY, eyeR * rScale, 0, Math.PI * 2);
      ctx.fill();

      if (isBlack) {
        ctx.fillStyle = '#2F2626';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, eyeR * 0.42, eyeR * 0.82, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#FFFDF9';
      ctx.beginPath();
      ctx.arc(ex - eyeR * 0.35, eyeY - eyeR * 0.35, eyeR * 0.32, 0, Math.PI * 2);
      ctx.fill();
    }

    // 暴躁猫粗眉毛
    if (cat.traits.includes('grumpy')) {
      ctx.strokeStyle = isBlack ? '#E8A838' : PALETTE.ink;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hx - eyeDX - eyeR * 1.2, eyeY - eyeR * 1.7);
      ctx.lineTo(hx - eyeDX + eyeR * 0.7, eyeY - eyeR * 0.9);
      ctx.moveTo(hx + eyeDX + eyeR * 1.2, eyeY - eyeR * 1.7);
      ctx.lineTo(hx + eyeDX - eyeR * 0.7, eyeY - eyeR * 0.9);
      ctx.stroke();
    }
  }

  // 粉嫩小鼻子与嘴巴
  const noseY = hy + cellSize * 0.03;
  ctx.fillStyle = colors.nose;
  ctx.beginPath();
  ctx.moveTo(hx - 3.2, noseY - 1.5);
  ctx.lineTo(hx + 3.2, noseY - 1.5);
  ctx.lineTo(hx, noseY + 2.6);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = lineCol;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  if (cat.traits.includes('noisy')) {
    // 话痨猫张嘴唱歌状
    ctx.fillStyle = '#E87A82';
    ctx.beginPath();
    ctx.ellipse(hx, noseY + 6.5, 4.2, 4.5 + Math.sin(time * 9) * 1.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (cat.traits.includes('shade_lover') && mood === 'conflict') {
    // 怕热吐舌头
    ctx.fillStyle = '#F18E98';
    ctx.beginPath();
    ctx.arc(hx, noseY + 6, 4, 0, Math.PI);
    ctx.fill();
  } else {
    // 经典倒 w 猫嘴
    ctx.beginPath();
    ctx.arc(hx - 3.2, noseY + 4, 3.2, 0.1, Math.PI - 0.1);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(hx + 3.2, noseY + 4, 3.2, 0.1, Math.PI - 0.1);
    ctx.stroke();
  }

  // 两侧胡须
  ctx.strokeStyle = isBlack ? 'rgba(255,253,249,0.5)' : 'rgba(47,38,38,0.45)';
  ctx.lineWidth = 1.2;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(hx + dir * cellSize * 0.22, hy + 1);
    ctx.lineTo(hx + dir * cellSize * 0.34, hy - 2);
    ctx.moveTo(hx + dir * cellSize * 0.22, hy + 5);
    ctx.lineTo(hx + dir * cellSize * 0.35, hy + 7);
    ctx.stroke();
  }

  // 性格专属外显标识（零文字即可秒懂）
  if (cat.traits.includes('grumpy')) {
    // 头顶微红怒纹 💢 简笔
    const ax = hx + cellSize * 0.25;
    const ay = hy - cellSize * 0.28;
    ctx.strokeStyle = PALETTE.danger;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ax - 3, ay - 3);
    ctx.lineTo(ax - 1, ay - 1);
    ctx.lineTo(ax - 3, ay + 1);
    ctx.moveTo(ax + 3, ay - 3);
    ctx.lineTo(ax + 1, ay - 1);
    ctx.lineTo(ax + 3, ay + 1);
    ctx.stroke();
  }

  if (cat.traits.includes('noisy')) {
    // 嘴旁浮动声波小弧与音符
    const pulse = (time * 1.8) % 1;
    ctx.strokeStyle = '#E8A838';
    ctx.lineWidth = 1.8;
    ctx.globalAlpha = 1 - pulse * 0.5;
    ctx.beginPath();
    ctx.arc(hx + cellSize * 0.26, hy - cellSize * 0.08, 4 + pulse * 5, -0.7, 0.7);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  if (cat.traits.includes('clingy')) {
    // 脖子/头侧彩色蝴蝶结
    const ribX = hx;
    const ribY = hy + cellSize * 0.24;
    ctx.fillStyle = cat.ribbonColor || '#D96B8A';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(ribX, ribY);
    ctx.lineTo(ribX - 9, ribY - 5);
    ctx.lineTo(ribX - 9, ribY + 5);
    ctx.closePath();
    ctx.moveTo(ribX, ribY);
    ctx.lineTo(ribX + 9, ribY - 5);
    ctx.lineTo(ribX + 9, ribY + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(ribX, ribY, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (isPaired) {
      // 贴贴成功暖心标记
      const bob = Math.sin(time * 4) * 2;
      ctx.fillStyle = PALETTE.sage;
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('♥', hx + cellSize * 0.25, hy - cellSize * 0.28 + bob);
    }
  }

  if (cat.traits.includes('snorer')) {
    const floatY = ((time * 16) % 14);
    ctx.fillStyle = '#7D689E';
    ctx.globalAlpha = 1 - floatY / 16;
    ctx.font = '700 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Zzz', hx + cellSize * 0.26, hy - cellSize * 0.26 - floatY);
    ctx.globalAlpha = 1;
  }

  if (cat.traits.includes('shy')) {
    // 害羞小水滴 / 缩头微颤
    ctx.fillStyle = '#7FB4D8';
    ctx.beginPath();
    ctx.arc(hx - cellSize * 0.24, hy - cellSize * 0.16, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function drawSpeechBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  kind: 'conflict' | 'happy',
  alpha = 1
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '600 14px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
  const metrics = ctx.measureText(text);
  const w = Math.max(44, metrics.width + 18);
  const h = 28;

  ctx.fillStyle = 'rgba(47, 38, 38, 0.16)';
  drawRoundedRect(ctx, x - w / 2 + 2, y - h + 3, w, h, 14);
  ctx.fill();

  ctx.fillStyle = PALETTE.stickerWhite;
  ctx.strokeStyle = kind === 'conflict' ? PALETTE.danger : PALETTE.sage;
  ctx.lineWidth = 2.2;
  drawRoundedRect(ctx, x - w / 2, y - h, w, h, 14);
  ctx.fill();
  ctx.stroke();

  // 小三角尾巴
  ctx.beginPath();
  ctx.moveTo(x - 5, y);
  ctx.lineTo(x + 5, y);
  ctx.lineTo(x, y + 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y - h / 2 + 1);
  ctx.restore();
}
