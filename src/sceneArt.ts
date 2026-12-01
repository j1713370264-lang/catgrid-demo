import type { Cell, LevelDef, ObstacleKind } from './types.ts';

export interface BoardRect {
  x: number;
  y: number;
  w: number;
  h: number;
  cellSize: number;
}

export const PALETTE = {
  woodBase: '#E3B987',
  woodGrain: '#D3A470',
  woodSeam: '#C89862',
  sunbeam: '#FFF4CC',
  sunAccent: '#E8A838',
  stickerWhite: '#FFFDF9',
  ink: '#2F2626',
  danger: '#D94B4B',
  sage: '#5EA378'
};

export function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function drawWoodFloorAndProps(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number
): void {
  // 1. 暖蜜木地板底色
  ctx.fillStyle = PALETTE.woodBase;
  ctx.fillRect(0, 0, width, height);

  // 2. 木地板拼接缝与手绘木纹
  const plankH = 74;
  ctx.lineWidth = 2;
  for (let row = 0; row * plankH < height + plankH; row++) {
    const y = row * plankH;
    // 微妙色差
    if (row % 3 === 1) {
      ctx.fillStyle = 'rgba(200, 152, 98, 0.08)';
      ctx.fillRect(0, y, width, plankH);
    } else if (row % 3 === 2) {
      ctx.fillStyle = 'rgba(255, 244, 204, 0.08)';
      ctx.fillRect(0, y, width, plankH);
    }

    ctx.strokeStyle = PALETTE.woodSeam;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();

    // 纵向错位接缝
    const offset = (row % 2) * 165 + ((row * 53) % 80);
    const plankW = 310;
    for (let x = offset - plankW; x < width + plankW; x += plankW) {
      if (x > 0 && x < width) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + plankH);
        ctx.stroke();
      }
      // 轻柔木纹线条
      ctx.save();
      ctx.strokeStyle = PALETTE.woodGrain;
      ctx.lineWidth = 1.4;
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      const gy = y + plankH * 0.42;
      ctx.moveTo(x + 28, gy);
      ctx.bezierCurveTo(x + 95, gy - 7, x + 165, gy + 7, x + 260, gy - 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 3. 四角低对比度手绘客厅道具（仅点缀边缘，绝不干扰中间棋盘）
  drawCornerProps(ctx, width, height);

  // 4. 呼吸感斜向窗格阳光光束
  ctx.save();
  const breath = 0.24 + 0.04 * Math.sin(time * 0.7);
  ctx.fillStyle = PALETTE.sunbeam;
  ctx.globalAlpha = breath;

  const beams = [
    { startX: width * 0.42, w: width * 0.14 },
    { startX: width * 0.62, w: width * 0.12 },
    { startX: width * 0.80, w: width * 0.16 }
  ];
  for (const beam of beams) {
    ctx.beginPath();
    ctx.moveTo(beam.startX, 0);
    ctx.lineTo(beam.startX + beam.w, 0);
    ctx.lineTo(beam.startX + beam.w - height * 0.55, height);
    ctx.lineTo(beam.startX - height * 0.55, height);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawCornerProps(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.save();
  ctx.globalAlpha = 0.82;

  // 左下角：木吉他边角（呼应客厅治愈氛围）
  if (width > 560) {
    ctx.save();
    ctx.translate(42, height - 38);
    ctx.rotate(-0.48);
    ctx.fillStyle = 'rgba(47, 38, 38, 0.12)';
    ctx.beginPath();
    ctx.ellipse(6, 8, 92, 68, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#C9854B';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 90, 66, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#5B3A29';
    ctx.beginPath();
    ctx.arc(22, 0, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#7A4F35';
    ctx.fillRect(62, -11, 80, 22);
    ctx.strokeRect(62, -11, 80, 22);
    ctx.restore();
  }

  // 右下角：龟背竹叶片一角
  if (width > 520) {
    ctx.save();
    ctx.translate(width - 28, height - 24);
    const leaves = [
      { ang: -2.5, len: 74, w: 32, color: '#789A6E' },
      { ang: -2.0, len: 86, w: 34, color: '#87A97C' },
      { ang: -1.55, len: 68, w: 28, color: '#6E8F64' }
    ];
    for (const lf of leaves) {
      ctx.save();
      ctx.rotate(lf.ang);
      ctx.fillStyle = 'rgba(47, 38, 38, 0.10)';
      ctx.beginPath();
      ctx.ellipse(lf.len * 0.55 + 4, 6, lf.len * 0.5, lf.w * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = lf.color;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(lf.len * 0.55, 0, lf.len * 0.5, lf.w * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(lf.len * 0.92, 0);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  ctx.restore();
}

export function drawCarpetBoard(
  ctx: CanvasRenderingContext2D,
  level: LevelDef,
  board: BoardRect,
  time: number
): void {
  const pad = Math.max(18, board.cellSize * 0.28);
  const cx = board.x - pad;
  const cy = board.y - pad;
  const cw = board.w + pad * 2;
  const ch = board.h + pad * 2;

  // 1. 地毯贴地柔影
  ctx.save();
  ctx.fillStyle = 'rgba(47, 38, 38, 0.14)';
  drawRoundedRect(ctx, cx + 4, cy + 8, cw, ch, 26);
  ctx.fill();

  // 2. 地毯主底色
  ctx.fillStyle = level.carpetColor;
  drawRoundedRect(ctx, cx, cy, cw, ch, 24);
  ctx.fill();

  // 3. 几何编织暗纹（裁剪在地毯内部）
  ctx.save();
  drawRoundedRect(ctx, cx, cy, cw, ch, 24);
  ctx.clip();
  ctx.strokeStyle = level.carpetPatternColor;
  ctx.lineWidth = 5;
  const step = 28;
  for (let x = cx - 20; x < cx + cw + 40; x += step) {
    ctx.beginPath();
    for (let y = cy - 10; y <= cy + ch + 20; y += 22) {
      const zig = ((Math.round(y / 22) % 2) === 0 ? -7 : 7);
      if (y === cy - 10) ctx.moveTo(x + zig, y);
      else ctx.lineTo(x + zig, y);
    }
    ctx.stroke();
  }
  ctx.restore();

  // 4. 地毯外圈手绘缝线与墨灰包边
  ctx.strokeStyle = 'rgba(255, 253, 249, 0.55)';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 6]);
  drawRoundedRect(ctx, cx + 8, cy + 8, cw - 16, ch - 16, 18);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2.5;
  drawRoundedRect(ctx, cx, cy, cw, ch, 24);
  ctx.stroke();

  // 5. 地毯网格单元格
  const sunSet = new Set(level.sunbeamCells.map((s) => `${s.r},${s.c}`));
  const obsMap = new Map(level.obstacles.map((o) => [`${o.r},${o.c}`, o.kind]));

  for (let r = 0; r < level.rows; r++) {
    for (let c = 0; c < level.cols; c++) {
      const gx = board.x + c * board.cellSize;
      const gy = board.y + r * board.cellSize;
      const s = board.cellSize;
      const key = `${r},${c}`;
      const isSun = sunSet.has(key);
      const obsKind = obsMap.get(key);

      if (obsKind) {
        // 障碍格底垫
        ctx.fillStyle = 'rgba(47, 38, 38, 0.08)';
        drawRoundedRect(ctx, gx + 4, gy + 4, s - 8, s - 8, 12);
        ctx.fill();
        drawObstacleProp(ctx, obsKind, gx + s / 2, gy + s / 2, s * 0.4, time);
        continue;
      }

      if (isSun) {
        const pulse = 0.52 + 0.08 * Math.sin(time * 2.1 + r + c);
        ctx.fillStyle = `rgba(255, 244, 204, ${pulse})`;
        drawRoundedRect(ctx, gx + 3, gy + 3, s - 6, s - 6, 10);
        ctx.fill();

        ctx.strokeStyle = PALETTE.sunAccent;
        ctx.lineWidth = 2;
        drawRoundedRect(ctx, gx + 3, gy + 3, s - 6, s - 6, 10);
        ctx.stroke();

        // 阳光小太阳徽标
        drawTinySun(ctx, gx + s - 13, gy + 13, 4.5, time);
      } else {
        ctx.fillStyle = 'rgba(255, 253, 249, 0.14)';
        drawRoundedRect(ctx, gx + 3, gy + 3, s - 6, s - 6, 10);
        ctx.fill();
      }

      ctx.strokeStyle = 'rgba(255, 253, 249, 0.85)';
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, gx + 3, gy + 3, s - 6, s - 6, 10);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawTinySun(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  time: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(time * 0.35);
  ctx.fillStyle = PALETTE.sunAccent;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.sunAccent;
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (r + 2), Math.sin(a) * (r + 2));
    ctx.lineTo(Math.cos(a) * (r + 4.5), Math.sin(a) * (r + 4.5));
    ctx.stroke();
  }
  ctx.restore();
}

function drawObstacleProp(
  ctx: CanvasRenderingContext2D,
  kind: ObstacleKind,
  cx: number,
  cy: number,
  r: number,
  time: number
): void {
  ctx.save();
  ctx.translate(cx, cy);

  // 柔和阴影 + 贴纸白底
  ctx.fillStyle = 'rgba(47, 38, 38, 0.14)';
  ctx.beginPath();
  ctx.arc(2, 4, r * 0.92, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.stickerWhite;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
  ctx.fill();

  if (kind === 'plant') {
    // 陶土小花盆 + 绿叶
    ctx.fillStyle = '#D98A6C';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 2, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const sway = Math.sin(time * 1.4) * 0.05;
    ctx.rotate(sway);
    const leafAngles = [-0.8, 0.2, 1.4, -2.2, 2.5];
    ctx.fillStyle = '#6FA072';
    for (const a of leafAngles) {
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.ellipse(r * 0.48, 0, r * 0.36, r * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  } else {
    // 缠绕毛线球
    ctx.fillStyle = '#E88B7B';
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(-r * 0.15, -r * 0.1, r * 0.45, -0.6, 1.8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(r * 0.18, r * 0.15, r * 0.42, 1.5, 4.1);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(r * 0.55, r * 0.32);
    ctx.quadraticCurveTo(r * 0.95, r * 0.5, r * 0.72, r * 0.78);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawPlacementPreview(
  ctx: CanvasRenderingContext2D,
  board: BoardRect,
  cells: Cell[],
  status: 'valid' | 'invalid' | 'conflict'
): void {
  ctx.save();
  for (const cell of cells) {
    const gx = board.x + cell.c * board.cellSize + 4;
    const gy = board.y + cell.r * board.cellSize + 4;
    const s = board.cellSize - 8;

    if (status === 'valid') {
      ctx.fillStyle = 'rgba(255, 253, 249, 0.42)';
      drawRoundedRect(ctx, gx, gy, s, s, 10);
      ctx.fill();
      ctx.strokeStyle = PALETTE.stickerWhite;
      ctx.lineWidth = 3;
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(217, 75, 75, 0.26)';
      drawRoundedRect(ctx, gx, gy, s, s, 10);
      ctx.fill();

      // 暖红斜纹警告
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = 'rgba(217, 75, 75, 0.55)';
      ctx.lineWidth = 3;
      for (let d = -s; d < s * 2; d += 12) {
        ctx.beginPath();
        ctx.moveTo(gx + d, gy);
        ctx.lineTo(gx + d - s, gy + s);
        ctx.stroke();
      }
      ctx.restore();

      ctx.strokeStyle = PALETTE.danger;
      ctx.lineWidth = 2.5;
      drawRoundedRect(ctx, gx, gy, s, s, 10);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawHintGhost(
  ctx: CanvasRenderingContext2D,
  board: BoardRect,
  cells: Cell[],
  time: number
): void {
  if (cells.length === 0) return;
  const pulse = 0.55 + 0.35 * Math.sin(time * 4.5);
  ctx.save();
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    const gx = board.x + cell.c * board.cellSize + 6;
    const gy = board.y + cell.r * board.cellSize + 6;
    const s = board.cellSize - 12;

    ctx.fillStyle = `rgba(94, 163, 120, ${0.24 * pulse})`;
    drawRoundedRect(ctx, gx, gy, s, s, 12);
    ctx.fill();

    ctx.strokeStyle = PALETTE.sage;
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 5]);
    drawRoundedRect(ctx, gx, gy, s, s, 12);
    ctx.stroke();
    ctx.setLineDash([]);

    // 在头部第 0 格标注小猫头简笔提示，明确朝向
    if (i === 0) {
      ctx.fillStyle = PALETTE.sage;
      ctx.beginPath();
      ctx.arc(gx + s / 2, gy + s / 2, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
