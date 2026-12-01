import { sound } from './audio.ts';
import { drawCatSticker, drawSpeechBubble, type CatMood } from './catArt.ts';
import { getShapeBounds, LEVELS, rotateCells } from './levels.ts';
import { canPlaceGeometrically, checkWin, evaluateBoard, getCatCells } from './rules.ts';
import {
  drawCarpetBoard,
  drawHintGhost,
  drawPlacementPreview,
  drawWoodFloorAndProps,
  PALETTE,
  type BoardRect
} from './sceneArt.ts';
import type { CatDef, ConflictItem, LevelDef, PlacedCat } from './types.ts';

interface CatRuntime {
  def: CatDef;
  placed: { row: number; col: number } | null;
  rot: 0 | 1 | 2 | 3;
  trayX: number;
  trayY: number;
  trayScale: number;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  wobble: number;
  lift: number;
  rejectTimer: number;
  rejectReasonText: string;
  rejectBubble: string;
  rejectPartnerId?: string;
}

interface FloatingBubble {
  x: number;
  y: number;
  text: string;
  kind: 'conflict' | 'happy';
  life: number;
  maxLife: number;
}

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  rot: number;
  vrot: number;
  life: number;
}

export interface HudCallbacks {
  onLevelChange: (level: LevelDef, solvedIds: Set<string>) => void;
  onStatusToast: (text: string, tone?: 'normal' | 'conflict' | 'happy') => void;
  onWin: (level: LevelDef, steps: number, elapsedSec: number, solvedIds: Set<string>) => void;
  onUndoStateChange: (canUndo: boolean) => void;
}

export class CatGridGame {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: HudCallbacks;

  private width = 960;
  private height = 640;
  private dpr = 1;
  private time = 0;
  private lastTs = 0;
  private rafId = 0;

  private currentLevelIdx = 0;
  private level: LevelDef = LEVELS[0];
  private cats: CatRuntime[] = [];
  private board: BoardRect = { x: 0, y: 0, w: 0, h: 0, cellSize: 70 };

  private undoStack: Array<Array<{ catId: string; placed: { row: number; col: number } | null; rot: 0 | 1 | 2 | 3 }>> = [];
  private solvedLevels = new Set<string>();
  private steps = 0;
  private levelStartTime = 0;
  private won = false;
  private winAnimTime = 0;

  private activeHintCatId: string | null = null;
  private bubbles: FloatingBubble[] = [];
  private confetti: ConfettiParticle[] = [];

  // 指针交互状态
  private pointerId: number | null = null;
  private pointerType = 'mouse';
  private dragCatId: string | null = null;
  private downX = 0;
  private downY = 0;
  private downTime = 0;
  private lastPointerX = 0;
  private dragOffsetX = 0;
  private dragOffsetY = 0;
  private isDragging = false;
  private wasPlacedBeforeDrag = false;
  private prevPlacedState: { row: number; col: number; rot: 0 | 1 | 2 | 3 } | null = null;

  constructor(canvas: HTMLCanvasElement, callbacks: HudCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('无法初始化 Canvas 2D 上下文');
    }
    this.ctx = context;
    this.callbacks = callbacks;

    this.resize();
    this.loadLevel(0);
    this.bindEvents();
    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
  }

  private handleResize = (): void => {
    this.resize();
    this.computeLayout(false);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'r' || e.key === 'R' || e.key === ' ') {
      if (this.dragCatId) {
        e.preventDefault();
        this.rotateDraggedCat();
      }
    } else if ((e.key === 'z' || e.key === 'Z') && (e.ctrlKey || e.metaKey || !this.dragCatId)) {
      this.undo();
    }
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);

    this.canvas.addEventListener('pointerdown', (e) => {
      sound.unlock();
      if (this.won) return;

      // 右键直接旋转
      if (e.button === 2) {
        e.preventDefault();
        if (this.dragCatId) {
          this.rotateDraggedCat();
        } else {
          const hit = this.hitTestCat(e.clientX, e.clientY);
          if (hit) this.tryRotateCatInPlace(hit);
        }
        return;
      }

      if (this.pointerId !== null) {
        // 第二根手指轻点屏幕任意处旋转当前拖拽中的猫（单手+辅助双指体验）
        if (this.dragCatId && this.isDragging) {
          this.rotateDraggedCat();
        }
        return;
      }

      const hit = this.hitTestCat(e.clientX, e.clientY);
      if (!hit) return;

      this.pointerId = e.pointerId;
      this.pointerType = e.pointerType || 'mouse';
      this.canvas.setPointerCapture(e.pointerId);
      this.dragCatId = hit.def.id;
      this.downX = e.clientX;
      this.downY = e.clientY;
      this.lastPointerX = e.clientX;
      this.downTime = performance.now();
      this.isDragging = false;
      this.dragOffsetX = hit.x - e.clientX;
      this.dragOffsetY = hit.y - e.clientY;
      this.wasPlacedBeforeDrag = hit.placed !== null;
      this.prevPlacedState = hit.placed ? { row: hit.placed.row, col: hit.placed.col, rot: hit.rot } : null;

      hit.scaleX = 0.92;
      hit.scaleY = 1.12;
      hit.rejectTimer = 0;
      sound.playPickup();
      this.callbacks.onStatusToast(hit.def.traitSummary, 'normal');
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.pointerId || !this.dragCatId) return;
      const cat = this.cats.find((c) => c.def.id === this.dragCatId);
      if (!cat) return;

      const dist = Math.hypot(e.clientX - this.downX, e.clientY - this.downY);
      if (!this.isDragging && dist > 8) {
        this.isDragging = true;
        cat.placed = null;
      }

      if (this.isDragging) {
        const dx = e.clientX - this.lastPointerX;
        cat.wobble = Math.max(-0.18, Math.min(0.18, dx * 0.012));
        cat.x = e.clientX + this.dragOffsetX;
        cat.y = e.clientY + this.dragOffsetY;
      }

      this.lastPointerX = e.clientX;
    });

    const onPointerEnd = (e: PointerEvent) => {
      if (e.pointerId !== this.pointerId || !this.dragCatId) return;
      const cat = this.cats.find((c) => c.def.id === this.dragCatId);
      try {
        this.canvas.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      this.pointerId = null;
      this.dragCatId = null;
      if (!cat) return;

      const elapsed = performance.now() - this.downTime;
      if (!this.isDragging && elapsed < 260) {
        this.tryRotateCatInPlace(cat);
        return;
      }

      this.finishDrag(cat);
    };

    this.canvas.addEventListener('pointerup', onPointerEnd);
    this.canvas.addEventListener('pointercancel', onPointerEnd);
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  public resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
  }

  public loadLevel(index: number): void {
    this.currentLevelIdx = Math.max(0, Math.min(LEVELS.length - 1, index));
    this.level = LEVELS[this.currentLevelIdx];
    this.won = false;
    this.winAnimTime = 0;
    this.steps = 0;
    this.levelStartTime = performance.now();
    this.undoStack = [];
    this.activeHintCatId = null;
    this.bubbles = [];
    this.confetti = [];
    this.dragCatId = null;
    this.pointerId = null;

    this.cats = this.level.cats.map((def) => ({
      def,
      placed: null,
      rot: 0,
      trayX: 0,
      trayY: 0,
      trayScale: 1,
      x: this.width / 2,
      y: this.height / 2,
      scaleX: 1,
      scaleY: 1,
      wobble: 0,
      lift: 0,
      rejectTimer: 0,
      rejectReasonText: '',
      rejectBubble: ''
    }));

    this.computeLayout(true);
    this.callbacks.onLevelChange(this.level, this.solvedLevels);
    this.callbacks.onUndoStateChange(false);
    this.callbacks.onStatusToast(this.level.subtitle, 'normal');
    requestAnimationFrame(() => this.computeLayout(true));
  }

  public restartLevel(): void {
    this.loadLevel(this.currentLevelIdx);
  }

  public getCurrentLevelIndex(): number {
    return this.currentLevelIdx;
  }

  public nextLevel(): void {
    const next = (this.currentLevelIdx + 1) % LEVELS.length;
    this.loadLevel(next);
  }

  public undo(): void {
    if (this.won || this.undoStack.length === 0) return;
    const snapshot = this.undoStack.pop()!;
    for (const snap of snapshot) {
      const cat = this.cats.find((c) => c.def.id === snap.catId);
      if (cat) {
        cat.placed = snap.placed ? { ...snap.placed } : null;
        cat.rot = snap.rot;
        cat.rejectTimer = 0;
      }
    }
    sound.playRotate();
    this.callbacks.onUndoStateChange(this.undoStack.length > 0);
  }

  public showHint(): void {
    if (this.won) return;
    // 优先找尚未放置在 hintSolution 位置的猫
    const target =
      this.cats.find(
        (c) =>
          !c.placed ||
          c.placed.row !== c.def.hintSolution.row ||
          c.placed.col !== c.def.hintSolution.col ||
          c.rot !== c.def.hintSolution.rot
      ) || this.cats[0];

    this.activeHintCatId = target.def.id;
    target.scaleX = 0.88;
    target.scaleY = 1.16;
    sound.playHappyPair();
    this.callbacks.onStatusToast(`猫薄荷提示：将「${target.def.name}」放入绿色虚线框位置`, 'happy');
  }

  private pushUndoSnapshot(): void {
    const snap = this.cats.map((c) => ({
      catId: c.def.id,
      placed: c.placed ? { ...c.placed } : null,
      rot: c.rot
    }));
    this.undoStack.push(snap);
    this.callbacks.onUndoStateChange(true);
  }

  private computeLayout(snapPositions: boolean): void {
    const hudEl = document.querySelector('.hud-top');
    const hudBottom = hudEl ? hudEl.getBoundingClientRect().bottom : 64;
    const topBarReserve = Math.ceil(hudBottom + 14);
    const bottomToastReserve = 52;
    const isWide = this.width >= 820;

    if (isWide) {
      const availH = this.height - topBarReserve - bottomToastReserve - 24;
      const availW = this.width * 0.44;
      const cellSize = Math.floor(
        Math.max(52, Math.min(86, availW / this.level.cols, availH / this.level.rows))
      );
      const bw = this.level.cols * cellSize;
      const bh = this.level.rows * cellSize;
      this.board = {
        x: Math.round((this.width - bw) / 2),
        y: Math.round(topBarReserve + (this.height - topBarReserve - bottomToastReserve - bh) / 2),
        w: bw,
        h: bh,
        cellSize
      };

      const leftCats: CatRuntime[] = [];
      const rightCats: CatRuntime[] = [];
      this.cats.forEach((c, idx) => {
        if (idx % 2 === 0) leftCats.push(c);
        else rightCats.push(c);
      });

      const sideMargin = 18;
      const leftAvailW = Math.max(120, this.board.x - sideMargin * 2 - 14);
      const rightStartX = this.board.x + this.board.w + 14 + sideMargin;
      const rightAvailW = Math.max(120, this.width - rightStartX - sideMargin);

      this.layoutColumnTray(
        leftCats,
        sideMargin + leftAvailW / 2,
        leftAvailW,
        topBarReserve + 12,
        this.height - bottomToastReserve - 10
      );
      this.layoutColumnTray(
        rightCats,
        rightStartX + rightAvailW / 2,
        rightAvailW,
        topBarReserve + 12,
        this.height - bottomToastReserve - 10
      );
    } else {
      // 手机/窄屏：棋盘上方居中，猫咪自适应流式排布在下方托盘区
      const totalAvailH = Math.max(280, this.height - topBarReserve - bottomToastReserve);
      const availBoardH = totalAvailH * 0.52;
      const availBoardW = this.width - 52;
      const cellSize = Math.floor(
        Math.max(40, Math.min(68, availBoardW / this.level.cols, availBoardH / this.level.rows))
      );
      const bw = this.level.cols * cellSize;
      const bh = this.level.rows * cellSize;
      this.board = {
        x: Math.round((this.width - bw) / 2),
        y: Math.round(topBarReserve + 18),
        w: bw,
        h: bh,
        cellSize
      };

      const trayTop = this.board.y + this.board.h + 26;
      const trayBottom = this.height - bottomToastReserve - 8;
      this.layoutFlowTray(this.cats, 16, this.width - 16, trayTop, trayBottom);
    }

    if (snapPositions) {
      for (const cat of this.cats) {
        const target = this.getCatTargetPos(cat);
        cat.x = target.x;
        cat.y = target.y;
      }
    }
  }

  private layoutColumnTray(
    list: CatRuntime[],
    cx: number,
    availW: number,
    topY: number,
    bottomY: number
  ): void {
    if (list.length === 0) return;
    const availH = Math.max(120, bottomY - topY);
    const gap = 14;

    // 寻找最大不碰撞缩放比例
    let scale = 0.86;
    for (let attempt = 0; attempt < 6; attempt++) {
      let totalH = 0;
      let maxW = 0;
      for (const cat of list) {
        const bounds = getShapeBounds(rotateCells(cat.def.baseShape, cat.rot));
        const w = (bounds.cols + 0.45) * this.board.cellSize * scale;
        const h = (bounds.rows + 0.55) * this.board.cellSize * scale;
        totalH += h;
        if (w > maxW) maxW = w;
      }
      totalH += gap * Math.max(0, list.length - 1);
      if (totalH <= availH && maxW <= availW) break;
      const ratio = Math.min(availH / Math.max(1, totalH), availW / Math.max(1, maxW));
      scale *= Math.min(0.92, ratio * 0.96);
    }

    const heights = list.map((cat) => {
      const bounds = getShapeBounds(rotateCells(cat.def.baseShape, cat.rot));
      return (bounds.rows + 0.55) * this.board.cellSize * scale;
    });
    const usedH = heights.reduce((a, b) => a + b, 0) + gap * Math.max(0, list.length - 1);
    let curY = topY + Math.max(0, (availH - usedH) / 2);

    list.forEach((cat, idx) => {
      cat.trayScale = scale;
      cat.trayX = cx;
      cat.trayY = curY + heights[idx] / 2;
      curY += heights[idx] + gap;
    });
  }

  private layoutFlowTray(
    list: CatRuntime[],
    leftX: number,
    rightX: number,
    topY: number,
    bottomY: number
  ): void {
    if (list.length === 0) return;
    const availW = Math.max(200, rightX - leftX);
    const availH = Math.max(90, bottomY - topY);
    const gapX = 16;
    const gapY = 12;

    const packWithScale = (scale: number) => {
      const rows: Array<{ items: Array<{ cat: CatRuntime; w: number; h: number }>; w: number; h: number }> = [];
      let curRow: { items: Array<{ cat: CatRuntime; w: number; h: number }>; w: number; h: number } = {
        items: [],
        w: 0,
        h: 0
      };

      for (const cat of list) {
        const bounds = getShapeBounds(rotateCells(cat.def.baseShape, cat.rot));
        const w = (bounds.cols + 0.45) * this.board.cellSize * scale;
        const h = (bounds.rows + 0.55) * this.board.cellSize * scale;
        const extraW = curRow.items.length > 0 ? gapX : 0;
        if (curRow.items.length > 0 && curRow.w + extraW + w > availW) {
          rows.push(curRow);
          curRow = { items: [{ cat, w, h }], w, h };
        } else {
          curRow.items.push({ cat, w, h });
          curRow.w += extraW + w;
          curRow.h = Math.max(curRow.h, h);
        }
      }
      if (curRow.items.length > 0) rows.push(curRow);

      const totalH = rows.reduce((acc, r) => acc + r.h, 0) + gapY * Math.max(0, rows.length - 1);
      const maxRowW = Math.max(...rows.map((r) => r.w));
      return { rows, totalH, maxRowW };
    };

    let scale = 0.72;
    let packed = packWithScale(scale);
    for (let attempt = 0; attempt < 8; attempt++) {
      if (packed.totalH <= availH && packed.maxRowW <= availW) break;
      scale *= 0.88;
      packed = packWithScale(scale);
    }

    let curY = topY + Math.max(0, (availH - packed.totalH) / 2);
    for (const row of packed.rows) {
      let curX = leftX + (availW - row.w) / 2;
      for (const item of row.items) {
        item.cat.trayScale = scale;
        item.cat.trayX = curX + item.w / 2;
        item.cat.trayY = curY + row.h / 2;
        curX += item.w + gapX;
      }
      curY += row.h + gapY;
    }
  }

  private getCatTargetPos(cat: CatRuntime): { x: number; y: number } {
    if (cat.placed) {
      const local = rotateCells(cat.def.baseShape, cat.rot);
      const bounds = getShapeBounds(local);
      return {
        x: this.board.x + (cat.placed.col + bounds.cols / 2) * this.board.cellSize,
        y: this.board.y + (cat.placed.row + bounds.rows / 2) * this.board.cellSize
      };
    }
    return { x: cat.trayX, y: cat.trayY };
  }

  private getCurrentScale(cat: CatRuntime): number {
    if (cat.def.id === this.dragCatId || cat.placed) {
      return 1;
    }
    return cat.trayScale;
  }

  private hitTestCat(px: number, py: number): CatRuntime | null {
    // 逆序命中：拖拽中 > 已落格 > 托盘中
    const ordered = [...this.cats].sort((a, b) => {
      const pa = a.placed ? 1 : 0;
      const pb = b.placed ? 1 : 0;
      return pa - pb;
    });

    for (let i = ordered.length - 1; i >= 0; i--) {
      const cat = ordered[i];
      if (cat.rejectTimer > 0) continue;
      const scale = this.getCurrentScale(cat);
      const cs = this.board.cellSize * scale;
      const local = rotateCells(cat.def.baseShape, cat.rot);
      const bounds = getShapeBounds(local);
      const ox = cat.x - (bounds.cols * cs) / 2;
      const oy = cat.y - cat.lift - (bounds.rows * cs) / 2;
      const hitPad = 8;

      for (const cell of local) {
        const cx = ox + cell.c * cs;
        const cy = oy + cell.r * cs;
        if (px >= cx - hitPad && px <= cx + cs + hitPad && py >= cy - hitPad && py <= cy + cs + hitPad) {
          return cat;
        }
      }
    }
    return null;
  }

  private rotateDraggedCat(): void {
    if (!this.dragCatId) return;
    const cat = this.cats.find((c) => c.def.id === this.dragCatId);
    if (!cat) return;
    cat.rot = ((cat.rot + 1) % 4) as 0 | 1 | 2 | 3;
    cat.scaleX = 0.88;
    cat.scaleY = 1.14;
    sound.playRotate();
  }

  private tryRotateCatInPlace(cat: CatRuntime): void {
    const oldRot = cat.rot;
    const newRot = ((cat.rot + 1) % 4) as 0 | 1 | 2 | 3;

    if (!cat.placed) {
      cat.rot = newRot;
      cat.scaleX = 0.88;
      cat.scaleY = 1.14;
      sound.playRotate();
      this.computeLayout(false);
      return;
    }

    // 如果已经在棋盘上，尝试原地或向内微调 1 格完成旋转
    const placedList = this.getPlacedCatsExcluding(cat.def.id);
    const candidates = [
      { r: cat.placed.row, c: cat.placed.col },
      { r: cat.placed.row, c: cat.placed.col - 1 },
      { r: cat.placed.row - 1, c: cat.placed.col },
      { r: cat.placed.row, c: cat.placed.col + 1 },
      { r: cat.placed.row + 1, c: cat.placed.col }
    ];

    for (const pos of candidates) {
      const cells = getCatCells(cat.def, pos.r, pos.c, newRot);
      const geo = canPlaceGeometrically(this.level, placedList, cat.def.id, cells);
      if (geo.ok) {
        const candPlacement: PlacedCat = { catId: cat.def.id, row: pos.r, col: pos.c, rot: newRot };
        const evalRes = evaluateBoard(this.level, placedList, candPlacement);

        this.pushUndoSnapshot();
        cat.rot = newRot;
        cat.placed = { row: pos.r, col: pos.c };
        if (evalRes.hardConflicts.length > 0) {
          this.triggerReject(cat, evalRes.hardConflicts[0]);
        } else {
          cat.scaleX = 1.14;
          cat.scaleY = 0.86;
          this.steps++;
          sound.playRotate();
          this.afterValidPlace(cat, evalRes.softWarnings, evalRes.satisfiedPairs);
        }
        return;
      }
    }

    // 实在转不开则轻抖复原
    cat.rot = oldRot;
    cat.scaleX = 1.12;
    cat.scaleY = 0.88;
    sound.playReject();
    this.callbacks.onStatusToast('周围位置不够转身，先拖到空地旋转吧', 'conflict');
  }

  private getPlacedCatsExcluding(excludeId?: string): PlacedCat[] {
    const out: PlacedCat[] = [];
    for (const c of this.cats) {
      if (c.def.id === excludeId || !c.placed || c.rejectTimer > 0) continue;
      out.push({ catId: c.def.id, row: c.placed.row, col: c.placed.col, rot: c.rot });
    }
    return out;
  }

  private getSnapGridCoord(cat: CatRuntime): { row: number; col: number } {
    const local = rotateCells(cat.def.baseShape, cat.rot);
    const bounds = getShapeBounds(local);
    const topLeftX = cat.x - (bounds.cols * this.board.cellSize) / 2;
    const topLeftY = cat.y - cat.lift - (bounds.rows * this.board.cellSize) / 2;
    return {
      row: Math.round((topLeftY - this.board.y) / this.board.cellSize),
      col: Math.round((topLeftX - this.board.x) / this.board.cellSize)
    };
  }

  private finishDrag(cat: CatRuntime): void {
    cat.wobble = 0;
    const snap = this.getSnapGridCoord(cat);
    const cells = getCatCells(cat.def, snap.row, snap.col, cat.rot);
    const placedList = this.getPlacedCatsExcluding(cat.def.id);
    const geo = canPlaceGeometrically(this.level, placedList, cat.def.id, cells);

    if (!geo.ok) {
      if (this.wasPlacedBeforeDrag && this.prevPlacedState) {
        // 从棋盘拖到外面 -> 记录撤销并回托盘
        this.undoStack.push(
          this.cats.map((c) =>
            c.def.id === cat.def.id
              ? { catId: c.def.id, placed: { row: this.prevPlacedState!.row, col: this.prevPlacedState!.col }, rot: this.prevPlacedState!.rot }
              : { catId: c.def.id, placed: c.placed ? { ...c.placed } : null, rot: c.rot }
          )
        );
        this.callbacks.onUndoStateChange(true);
      }
      cat.placed = null;
      sound.playThump();
      return;
    }

    const candPlacement: PlacedCat = { catId: cat.def.id, row: snap.row, col: snap.col, rot: cat.rot };
    const evalRes = evaluateBoard(this.level, placedList, candPlacement);

    if (this.wasPlacedBeforeDrag && this.prevPlacedState) {
      this.undoStack.push(
        this.cats.map((c) =>
          c.def.id === cat.def.id
            ? { catId: c.def.id, placed: { row: this.prevPlacedState!.row, col: this.prevPlacedState!.col }, rot: this.prevPlacedState!.rot }
            : { catId: c.def.id, placed: c.placed ? { ...c.placed } : null, rot: c.rot }
        )
      );
      this.callbacks.onUndoStateChange(true);
    } else {
      this.pushUndoSnapshot();
    }

    cat.placed = { row: snap.row, col: snap.col };

    if (evalRes.hardConflicts.length > 0) {
      this.triggerReject(cat, evalRes.hardConflicts[0]);
      return;
    }

    this.steps++;
    cat.scaleX = 1.15;
    cat.scaleY = 0.85;
    sound.playThump();
    sound.playMeow(cat.def.species, cat.def.baseShape.length, cat.def.traits);
    this.afterValidPlace(cat, evalRes.softWarnings, evalRes.satisfiedPairs);
  }

  private triggerReject(cat: CatRuntime, conflict: ConflictItem): void {
    cat.rejectTimer = 0.34;
    cat.rejectBubble = conflict.bubble;
    cat.rejectReasonText = conflict.label;
    cat.rejectPartnerId = conflict.otherCatId;
    cat.scaleX = 1.12;
    cat.scaleY = 0.88;
    sound.playReject();
    this.callbacks.onStatusToast(conflict.label, 'conflict');

    const target = this.getCatTargetPos(cat);
    this.bubbles.push({
      x: target.x,
      y: target.y - this.board.cellSize * 0.45,
      text: conflict.bubble,
      kind: 'conflict',
      life: 0,
      maxLife: 1.05
    });
  }

  private afterValidPlace(
    cat: CatRuntime,
    softWarnings: ConflictItem[],
    satisfiedPairs: Array<[string, string]>
  ): void {
    if (this.activeHintCatId === cat.def.id) {
      if (
        cat.placed &&
        cat.placed.row === cat.def.hintSolution.row &&
        cat.placed.col === cat.def.hintSolution.col &&
        cat.rot === cat.def.hintSolution.rot
      ) {
        this.activeHintCatId = null;
      }
    }

    // 如果粘人搭档刚好贴上，播放开心双音 + 冒爱心
    if (satisfiedPairs.some(([a, b]) => a === cat.def.id || b === cat.def.id)) {
      sound.playHappyPair();
      const target = this.getCatTargetPos(cat);
      this.bubbles.push({
        x: target.x,
        y: target.y - this.board.cellSize * 0.35,
        text: '♥',
        kind: 'happy',
        life: 0,
        maxLife: 0.95
      });
      this.callbacks.onStatusToast('粘人搭档贴贴成功！', 'happy');
    } else if (softWarnings.length > 0) {
      this.callbacks.onStatusToast(softWarnings[0].label, 'normal');
    }

    const placedAll = this.getPlacedCatsExcluding();
    if (checkWin(this.level, placedAll)) {
      this.triggerWin();
    }
  }

  private triggerWin(): void {
    this.won = true;
    this.winAnimTime = 0;
    this.activeHintCatId = null;
    this.solvedLevels.add(this.level.id);
    sound.playWinChorus();

    // 生成暖色纸屑撒花粒子
    const colors = ['#E8A838', '#5EA378', '#F1B2C4', '#FFF4CC', '#75A8D3'];
    for (let i = 0; i < 48; i++) {
      this.confetti.push({
        x: this.board.x + Math.random() * this.board.w,
        y: this.board.y + Math.random() * this.board.h * 0.5,
        vx: (Math.random() - 0.5) * 260,
        vy: -120 - Math.random() * 220,
        color: colors[i % colors.length],
        size: 5 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 10,
        life: 0
      });
    }

    const elapsedSec = Math.max(1, Math.round((performance.now() - this.levelStartTime) / 1000));
    setTimeout(() => {
      if (this.won) {
        this.callbacks.onWin(this.level, this.steps, elapsedSec, this.solvedLevels);
      }
    }, 820);
  }

  private loop = (ts: number): void => {
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    this.time += dt;

    this.update(dt);
    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number): void {
    if (this.won) {
      this.winAnimTime += dt;
    }

    for (const cat of this.cats) {
      const isDragged = cat.def.id === this.dragCatId && this.isDragging;

      // 硬冲突弹飞计时结束 -> 弹回托盘
      if (cat.rejectTimer > 0) {
        cat.rejectTimer -= dt;
        if (cat.rejectTimer <= 0) {
          cat.rejectTimer = 0;
          cat.placed = null;
          cat.rejectPartnerId = undefined;
          cat.scaleX = 0.88;
          cat.scaleY = 1.14;
        }
      }

      if (!isDragged) {
        const target = this.getCatTargetPos(cat);
        const speed = 16;
        const alpha = 1 - Math.exp(-speed * dt);
        cat.x += (target.x - cat.x) * alpha;
        cat.y += (target.y - cat.y) * alpha;
        cat.wobble += (0 - cat.wobble) * alpha;
      }

      const targetLift = isDragged ? (this.pointerType === 'touch' ? 44 : 14) : 0;
      cat.lift += (targetLift - cat.lift) * (1 - Math.exp(-18 * dt));

      // 弹簧回正果冻缩放
      const targetScale = isDragged ? 1.07 : 1;
      const springAlpha = 1 - Math.exp(-14 * dt);
      cat.scaleX += (targetScale - cat.scaleX) * springAlpha;
      cat.scaleY += (targetScale - cat.scaleY) * springAlpha;
    }

    // 浮窗气泡老化
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.life += dt;
      b.y -= 18 * dt;
      if (b.life >= b.maxLife) {
        this.bubbles.splice(i, 1);
      }
    }

    // 通关纸屑物理
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const p = this.confetti[i];
      p.life += dt;
      p.vy += 420 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      if (p.life > 2.4) {
        this.confetti.splice(i, 1);
      }
    }
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // 1. 阳光客厅木地板与角落道具
    drawWoodFloorAndProps(ctx, this.width, this.height, this.time);

    // 2. 编织地毯、网格与障碍道具
    drawCarpetBoard(ctx, this.level, this.board, this.time);

    // 3. 猫薄荷提示幽灵轮廓
    if (this.activeHintCatId) {
      const hintCat = this.cats.find((c) => c.def.id === this.activeHintCatId);
      if (hintCat) {
        const hintCells = getCatCells(
          hintCat.def,
          hintCat.def.hintSolution.row,
          hintCat.def.hintSolution.col,
          hintCat.def.hintSolution.rot
        );
        drawHintGhost(ctx, this.board, hintCells, this.time);
      }
    }

    // 4. 拖拽落格实时预览与预警连线
    let liveConflictTargetIds = new Set<string>();
    let livePreviewEval: ReturnType<typeof evaluateBoard> | null = null;
    if (this.dragCatId && this.isDragging) {
      const dragCat = this.cats.find((c) => c.def.id === this.dragCatId);
      if (dragCat) {
        const snap = this.getSnapGridCoord(dragCat);
        const cells = getCatCells(dragCat.def, snap.row, snap.col, dragCat.rot);
        const placedList = this.getPlacedCatsExcluding(dragCat.def.id);
        const geo = canPlaceGeometrically(this.level, placedList, dragCat.def.id, cells);

        if (geo.ok) {
          const cand: PlacedCat = { catId: dragCat.def.id, row: snap.row, col: snap.col, rot: dragCat.rot };
          livePreviewEval = evaluateBoard(this.level, placedList, cand);
          const hasHard = livePreviewEval.hardConflicts.length > 0;
          drawPlacementPreview(ctx, this.board, cells, hasHard ? 'conflict' : 'valid');
          if (hasHard) {
            for (const c of livePreviewEval.hardConflicts) {
              liveConflictTargetIds.add(c.catId);
              if (c.otherCatId) liveConflictTargetIds.add(c.otherCatId);
            }
          }
        } else {
          // 仅绘制落在棋盘范围以内的部分提示红斜纹
          const insideCells = cells.filter(
            (c) => c.r >= 0 && c.r < this.level.rows && c.c >= 0 && c.c < this.level.cols
          );
          if (insideCells.length > 0) {
            drawPlacementPreview(ctx, this.board, insideCells, 'invalid');
          }
        }
      }
    }

    // 检查当前棋盘上哪些粘人搭档已配对
    const placedNow = this.getPlacedCatsExcluding();
    const boardEval = evaluateBoard(this.level, placedNow);
    const pairedIds = new Set<string>();
    for (const [a, b] of boardEval.satisfiedPairs) {
      pairedIds.add(a);
      pairedIds.add(b);
    }

    // 5. 按层级渲染猫咪（托盘 -> 已落格 -> 冲突震动 -> 正在拖拽）
    const drawOrder = [...this.cats].sort((a, b) => {
      const rank = (c: CatRuntime) =>
        c.def.id === this.dragCatId ? 3 : c.rejectTimer > 0 ? 2 : c.placed ? 1 : 0;
      return rank(a) - rank(b);
    });

    for (const cat of drawOrder) {
      const local = rotateCells(cat.def.baseShape, cat.rot);
      const scale = this.getCurrentScale(cat);
      const cs = this.board.cellSize * scale;

      let mood: CatMood = 'normal';
      let shakeX = 0;
      let shakeY = 0;

      if (cat.rejectTimer > 0 || liveConflictTargetIds.has(cat.def.id)) {
        mood = 'conflict';
        if (cat.rejectTimer > 0) {
          shakeX = Math.sin(this.time * 65) * 6;
          shakeY = Math.cos(this.time * 52) * 3;
        }
      } else if (this.won) {
        const idx = this.cats.indexOf(cat);
        if (this.winAnimTime > idx * 0.08) {
          mood = 'happy';
        }
      } else if (cat.def.id === this.dragCatId && this.isDragging) {
        mood = 'dragging';
      }

      drawCatSticker(ctx, cat.def, {
        cellSize: cs,
        localCells: local,
        centerX: cat.x + shakeX,
        centerY: cat.y + shakeY,
        scaleX: cat.scaleX,
        scaleY: cat.scaleY,
        wobbleAngle: cat.wobble,
        liftOffset: cat.lift,
        mood,
        time: this.time,
        isHintTarget: this.activeHintCatId === cat.def.id && !cat.placed,
        isPaired: pairedIds.has(cat.def.id)
      });
    }

    // 6. 绘制实时拖拽性格冲突红虚线预警
    if (livePreviewEval && livePreviewEval.hardConflicts.length > 0 && this.dragCatId) {
      const dragCat = this.cats.find((c) => c.def.id === this.dragCatId);
      if (dragCat) {
        for (const conflict of livePreviewEval.hardConflicts) {
          const partnerId = conflict.otherCatId === dragCat.def.id ? conflict.catId : conflict.otherCatId;
          if (partnerId) {
            const partner = this.cats.find((c) => c.def.id === partnerId);
            if (partner) {
              ctx.save();
              ctx.strokeStyle = PALETTE.danger;
              ctx.lineWidth = 2.5;
              ctx.setLineDash([6, 5]);
              ctx.beginPath();
              ctx.moveTo(dragCat.x, dragCat.y - dragCat.lift);
              ctx.lineTo(partner.x, partner.y);
              ctx.stroke();
              ctx.restore();
            }
          }
        }
      }
    }

    // 7. 冲突气泡与满意爱心浮层
    for (const b of this.bubbles) {
      const fade = b.life > b.maxLife * 0.7 ? 1 - (b.life - b.maxLife * 0.7) / (b.maxLife * 0.3) : 1;
      drawSpeechBubble(ctx, b.x, b.y, b.text, b.kind, Math.max(0, fade));
    }

    // 8. 通关暖色纸屑
    for (const p of this.confetti) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, 1 - p.life / 2.4);
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size * 0.55);
      ctx.restore();
    }

    ctx.restore();
  }
}
