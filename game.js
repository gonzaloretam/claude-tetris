'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
  [[8,8,8],[8,0,8],[8,8,8]],                  // Tuerca (hueco central)
];

const LINE_SCORES = [0, 100, 300, 500, 800];

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const themeToggle = document.getElementById('theme-toggle');
const skinSelect = document.getElementById('skin-select');

let gridColor = '#22222e';
let activeSkin = SKINS.retro;

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem('theme', theme); } catch (e) {}
  themeToggle.setAttribute('aria-checked', String(theme === 'light'));
  gridColor = getComputedStyle(document.documentElement).getPropertyValue('--grid').trim() || gridColor;
  // el loop está cancelado en pausa/game over: redibujar a mano
  if (current && next) { draw(); drawNext(); }
}

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * (PIECES.length - 1)) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = gameStartLevel + Math.floor(lines / 10);
    dropInterval = dropIntervalFor(level);
    updateHUD();
  }
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    dropAccum = 0;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  const linesBefore = lines;
  merge();
  clearLines();
  trackCombo(lines > linesBefore);
  spawn();
}

function spawn() {
  current = next;
  next = randomPiece();
  dropAccum = 0;
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  context.save(); // las skins pueden dejar sombras u otros estilos activos
  context.globalAlpha = alpha ?? 1;
  activeSkin.drawBlock(context, x * size, y * size, size, activeSkin.colors[colorIndex]);
  context.restore();
}

function drawGrid() {
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  // centrar según las celdas ocupadas, no según la matriz
  const usedRows = shape.flatMap((row, r) => row.some(v => v) ? [r] : []);
  const usedCols = shape[0].flatMap((_, c) => shape.some(row => row[c]) ? [c] : []);
  const offX = (3 - usedCols[0] - usedCols[usedCols.length - 1]) / 2;
  const offY = (3 - usedRows[0] - usedRows[usedRows.length - 1]) / 2;
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  draw();
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  overlay.classList.remove('hidden');
  showGameOverRecords();
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    closePauseMenu();
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    openPauseMenu();
  }
}

// ---- Menú de pausa ----
const pauseMenu = document.getElementById('pause-menu');
const gameContainer = document.querySelector('.game-container');
const resumeBtn = document.getElementById('resume-btn');
const pauseRestartBtn = document.getElementById('pause-restart-btn');
const pauseControlsBtn = document.getElementById('pause-controls-btn');
const pauseControls = document.getElementById('pause-controls');
const startLevelInput = document.getElementById('start-level');
const startLevelValue = document.getElementById('start-level-value');
const pauseMenuItems = [resumeBtn, pauseRestartBtn, pauseControlsBtn, startLevelInput];

let startLevel = 1;     // elegido en el menú; se aplica en la próxima init()
let gameStartLevel = 1; // con el que empezó la partida en curso

// teclas pulsadas desde que se cerró el menú; la repetición de cualquier otra
// viene de una tecla mantenida desde antes y no debe mover la pieza
const freshKeys = new Set();

function dropIntervalFor(lvl) {
  return Math.max(100, 1000 - (lvl - 1) * 90);
}

function showPauseControls(visible) {
  pauseControls.hidden = !visible;
  pauseControlsBtn.setAttribute('aria-expanded', String(visible));
}

function openPauseMenu() {
  showPauseControls(false);
  startLevelInput.value = startLevel;
  startLevelValue.textContent = startLevel;
  gameContainer.inert = true; // el foco no puede salir a los controles tapados
  pauseMenu.classList.remove('hidden');
  resumeBtn.focus();
}

function closePauseMenu() {
  // sin foco residual, Space no reactiva un botón durante la partida
  if (pauseMenu.contains(document.activeElement)) document.activeElement.blur();
  pauseMenu.classList.add('hidden');
  gameContainer.inert = false;
  freshKeys.clear();
}

function isStaleRepeat(e) {
  if (!e.repeat) freshKeys.add(e.code);
  if (freshKeys.has(e.code)) return false;
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); // evita scroll
  return true;
}

document.addEventListener('keydown', e => {
  if (!paused) return;
  // una tecla mantenida no debe activar botones del menú
  if (e.repeat && (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space')) {
    e.preventDefault();
    return;
  }
  if (e.code !== 'ArrowUp' && e.code !== 'ArrowDown') return;
  e.preventDefault();
  const count = pauseMenuItems.length;
  const index = pauseMenuItems.indexOf(document.activeElement);
  const target = e.code === 'ArrowDown' ? index + 1 : Math.max(index, 0) - 1;
  pauseMenuItems[(target + count) % count].focus();
});

resumeBtn.addEventListener('click', togglePause);
pauseRestartBtn.addEventListener('click', init);
pauseControlsBtn.addEventListener('click', () => showPauseControls(pauseControls.hidden));
startLevelInput.addEventListener('input', () => {
  startLevel = Number(startLevelInput.value);
  startLevelValue.textContent = startLevel;
});

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  if (gameOver) return;
  draw();
  animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  level = gameStartLevel = startLevel;
  paused = false;
  closePauseMenu();
  gameOver = false;
  dropInterval = dropIntervalFor(level);
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  startRecordsGame();
  overlay.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (e.code === 'KeyP' || e.code === 'Escape') { if (!e.repeat) togglePause(); return; }
  if (paused || gameOver) return;
  if (isStaleRepeat(e)) return;
  if (e.code.startsWith('Arrow')) e.preventDefault();
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      if (!e.repeat) hardDrop();
      break;
  }
  updateHUD();
});

function applySkin(id) {
  // hasOwnProperty: descarta ids inválidos y claves heredadas como "constructor"
  const skinId = Object.prototype.hasOwnProperty.call(SKINS, id) ? id : 'retro';
  activeSkin = SKINS[skinId];
  document.documentElement.dataset.skin = skinId;
  try { localStorage.setItem('skin', skinId); } catch (e) {}
  skinSelect.value = skinId;
  // data-theme no se toca: la preferencia vuelve al salir de la skin
  themeToggle.disabled = Boolean(activeSkin.alwaysDark);
  gridColor = getComputedStyle(document.documentElement).getPropertyValue('--grid').trim() || gridColor;
  // el loop está cancelado en pausa/game over: redibujar a mano
  if (current && next) { draw(); drawNext(); }
}

for (const [id, skin] of Object.entries(SKINS)) skinSelect.add(new Option(skin.label, id));
skinSelect.addEventListener('change', () => {
  applySkin(skinSelect.value);
  skinSelect.blur(); // devuelve las flechas al juego
});
// Cerrar el desplegable sin elegir otra skin no dispara change y el foco se queda
// en el select: si se abrió con el puntero y ya está cerrado, la tecla es del juego.
let skinSelectByPointer = false;
skinSelect.addEventListener('pointerdown', () => { skinSelectByPointer = true; });
skinSelect.addEventListener('blur', () => { skinSelectByPointer = false; });
skinSelect.addEventListener('keydown', e => {
  if (skinSelectByPointer && CSS.supports('selector(:open)') && !skinSelect.matches(':open')) {
    e.preventDefault();
    skinSelect.blur();
    return;
  }
  e.stopPropagation(); // con el foco aquí, las teclas no mueven la pieza
  if (e.code === 'Escape') skinSelect.blur();
});
applySkin(document.documentElement.dataset.skin);

restartBtn.addEventListener('click', init);
themeToggle.addEventListener('click', () => {
  applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
  themeToggle.blur(); // evita que Space reactive el botón durante la partida
});

applyTheme(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
gameOver = true; // sin partida hasta pulsar Jugar: bloquea teclas y pausa
showStartScreen();
