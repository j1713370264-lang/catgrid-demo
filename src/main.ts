import './style.css';
import { sound } from './audio.ts';
import { CatGridGame } from './game.ts';
import { LEVELS } from './levels.ts';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const levelTabsEl = document.getElementById('level-tabs') as HTMLDivElement;
const levelTitleEl = document.getElementById('level-title') as HTMLSpanElement;
const toastEl = document.getElementById('status-toast') as HTMLDivElement;
const btnUndo = document.getElementById('btn-undo') as HTMLButtonElement;
const btnReset = document.getElementById('btn-reset') as HTMLButtonElement;
const btnHint = document.getElementById('btn-hint') as HTMLButtonElement;
const btnSound = document.getElementById('btn-sound') as HTMLButtonElement;

const winModal = document.getElementById('win-modal') as HTMLDivElement;
const winSubtitle = document.getElementById('win-subtitle') as HTMLParagraphElement;
const winStats = document.getElementById('win-stats') as HTMLParagraphElement;
const btnWinReplay = document.getElementById('btn-win-replay') as HTMLButtonElement;
const btnWinNext = document.getElementById('btn-win-next') as HTMLButtonElement;

let toastTimer: number | null = null;

function renderLevelTabs(activeId: string, solvedIds: Set<string>): void {
  levelTabsEl.innerHTML = '';
  LEVELS.forEach((lvl, idx) => {
    const btn = document.createElement('button');
    btn.className = 'level-pill';
    if (lvl.id === activeId) btn.classList.add('active');
    if (solvedIds.has(lvl.id)) btn.classList.add('solved');
    btn.textContent = lvl.id;
    btn.title = lvl.title;
    btn.addEventListener('click', () => {
      winModal.classList.add('hidden');
      game.loadLevel(idx);
    });
    levelTabsEl.appendChild(btn);
  });
}

function showToast(text: string, tone: 'normal' | 'conflict' | 'happy' = 'normal'): void {
  toastEl.textContent = text;
  toastEl.dataset.tone = tone;
  toastEl.classList.add('visible');
  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
  }
  toastTimer = window.setTimeout(() => {
    toastEl.classList.remove('visible');
  }, 3200);
}

const game = new CatGridGame(canvas, {
  onLevelChange(level, solvedIds) {
    levelTitleEl.textContent = `《${level.title}》`;
    renderLevelTabs(level.id, solvedIds);
    winModal.classList.add('hidden');
  },
  onStatusToast(text, tone) {
    showToast(text, tone);
  },
  onWin(level, steps, elapsedSec, solvedIds) {
    renderLevelTabs(level.id, solvedIds);
    winSubtitle.textContent = `「${level.title}」全员呼噜满格通过`;
    winStats.textContent = `放置步数 ${steps} 步 · 用时 ${elapsedSec} 秒`;
    btnWinNext.textContent = level.index < LEVELS.length ? '下一关' : '回到第 1 关';
    winModal.classList.remove('hidden');
  },
  onUndoStateChange(canUndo) {
    btnUndo.disabled = !canUndo;
  }
});

btnUndo.addEventListener('click', () => game.undo());
btnReset.addEventListener('click', () => game.restartLevel());
btnHint.addEventListener('click', () => game.showHint());
btnSound.addEventListener('click', () => {
  sound.setEnabled(!sound.enabled);
  btnSound.textContent = sound.enabled ? '音效 开' : '音效 关';
  btnSound.classList.toggle('muted', !sound.enabled);
});

btnWinReplay.addEventListener('click', () => {
  winModal.classList.add('hidden');
  game.restartLevel();
});

btnWinNext.addEventListener('click', () => {
  winModal.classList.add('hidden');
  game.nextLevel();
});
