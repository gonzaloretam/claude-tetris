'use strict';

// Records locales: top 5, mejor combo y líneas máximas en localStorage.
// Se carga antes que game.js; score, lines, init… se leen al llamar, no al cargar.

const RECORDS_KEY = 'records';
const RECORDS_MAX = 5;
const RECORD_NAME_MAX = 12;
const RECORD_DEFAULT_NAME = 'Jugador';

const startScreen = document.getElementById('start-screen');
const startRecordsView = document.getElementById('start-records');
const overlayRecords = document.getElementById('overlay-records');
const overlayRecordsView = document.getElementById('overlay-records-view');
const recordForm = document.getElementById('record-form');
const recordNameInput = document.getElementById('record-name');

let recordsMemory = sanitizeRecords(null);
let recordsStorageOk = true; // false → solo memoria durante esta sesión
let pendingRecord = null;    // { score, lines } a la espera de nombre
let savedRecordRank = -1;    // fila recién guardada, para mantenerla resaltada
let comboCount = 0;          // piezas consecutivas que limpian línea
let gameBestCombo = 0;

function toRecordCount(value) {
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}

function cleanRecordName(name) {
  const text = typeof name === 'string' ? name.trim() : '';
  return [...text].slice(0, RECORD_NAME_MAX).join('') || RECORD_DEFAULT_NAME;
}

// acepta cualquier valor y devuelve siempre la forma esperada
function sanitizeRecords(data) {
  const top = Array.isArray(data?.top) ? data.top : [];
  return {
    top: top
      .filter(r => toRecordCount(r?.score))
      .map(r => ({ name: cleanRecordName(r.name), score: r.score, lines: toRecordCount(r.lines) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, RECORDS_MAX),
    bestCombo: toRecordCount(data?.bestCombo),
    maxLines: toRecordCount(data?.maxLines),
  };
}

// relee siempre de localStorage: otra pestaña pudo guardar mientras tanto.
// devuelve una copia para que la fila provisional no contamine recordsMemory
function loadRecords() {
  if (!recordsStorageOk) return { ...recordsMemory };
  let raw;
  try {
    raw = localStorage.getItem(RECORDS_KEY);
  } catch (e) {
    recordsStorageOk = false;
    return { ...recordsMemory };
  }
  try {
    recordsMemory = sanitizeRecords(JSON.parse(raw));
  } catch (e) {
    recordsMemory = sanitizeRecords(null);
  }
  return { ...recordsMemory };
}

function saveRecords(data) {
  recordsMemory = data;
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(data));
  } catch (e) {
    recordsStorageOk = false;
  }
}

// posición que ocuparía la puntuación (los empates quedan debajo) o -1 si no entra
function recordRank(top, points) {
  const rank = top.filter(r => r.score >= points).length;
  return points > 0 && rank < RECORDS_MAX ? rank : -1;
}

function insertRecord(top, rank, record) {
  return [...top.slice(0, rank), record, ...top.slice(rank)].slice(0, RECORDS_MAX);
}

function appendRecordText(parent, tag, text, className) {
  const el = document.createElement(tag);
  el.textContent = text; // nunca innerHTML: los nombres los escribe el jugador
  if (className) el.className = className;
  parent.append(el);
  return el;
}

function renderRecords(view, data, highlightRank) {
  view.replaceChildren();
  appendRecordText(view, 'p', 'RECORDS', 'records-title');
  if (data.top.length) {
    const table = document.createElement('table');
    table.className = 'records-table';
    const head = table.createTHead().insertRow();
    for (const title of ['#', 'Nombre', 'Puntos', 'Líneas']) appendRecordText(head, 'th', title);
    const body = table.createTBody();
    data.top.forEach((record, i) => {
      const row = body.insertRow();
      if (i === highlightRank) row.className = 'record-current';
      for (const text of [i + 1, record.name, record.score.toLocaleString(), record.lines])
        appendRecordText(row, 'td', text);
    });
    view.append(table);
  } else {
    appendRecordText(view, 'p', 'Aún no hay records', 'records-empty');
  }
  appendRecordText(view, 'p', `Mejor combo: ${data.bestCombo} · Líneas máximas: ${data.maxLines}`, 'records-stats');
}

function renderOverlayRecords() {
  const data = loadRecords();
  let rank = savedRecordRank;
  if (pendingRecord) {
    rank = recordRank(data.top, pendingRecord.score);
    if (rank >= 0) {
      const provisional = { ...pendingRecord, name: cleanRecordName(recordNameInput.value) };
      data.top = insertRecord(data.top, rank, provisional);
    }
  }
  recordForm.hidden = !pendingRecord;
  renderRecords(overlayRecordsView, data, rank);
}

function showStartScreen() {
  renderRecords(startRecordsView, loadRecords(), -1);
  startScreen.classList.remove('hidden');
}

// llamada por lockPiece con cada pieza fijada
function trackCombo(clearedLines) {
  comboCount = clearedLines ? comboCount + 1 : 0;
  gameBestCombo = Math.max(gameBestCombo, comboCount);
}

// llamada por endGame con el overlay ya visible
function showGameOverRecords() {
  const data = loadRecords();
  data.bestCombo = Math.max(data.bestCombo, gameBestCombo);
  data.maxLines = Math.max(data.maxLines, lines);
  saveRecords(data);

  savedRecordRank = -1;
  pendingRecord = recordRank(data.top, score) >= 0 ? { score, lines } : null;
  recordNameInput.value = '';
  overlayRecords.hidden = false;
  renderOverlayRecords();

  // un botón enfocado se activaría con el Space de un hard drop
  if (document.activeElement) document.activeElement.blur();
  if (pendingRecord) recordNameInput.focus({ preventScroll: true });
}

function commitPendingRecord() {
  if (!pendingRecord) return;
  const data = loadRecords();
  const rank = recordRank(data.top, pendingRecord.score);
  if (rank >= 0) {
    data.top = insertRecord(data.top, rank, { name: cleanRecordName(recordNameInput.value), ...pendingRecord });
    saveRecords(data);
  }
  pendingRecord = null;
  savedRecordRank = rank;
}

// llamada por init: guarda lo pendiente y deja todo listo para la nueva partida
function startRecordsGame() {
  commitPendingRecord();
  comboCount = 0;
  gameBestCombo = 0;
  overlayRecords.hidden = true;
  startScreen.classList.add('hidden');
}

function resetRecords() {
  const warning = pendingRecord ? ' La puntuación de esta partida tampoco se guardará.' : '';
  if (!confirm(`¿Borrar todos los records?${warning}`)) return;
  pendingRecord = null;
  savedRecordRank = -1;
  saveRecords(sanitizeRecords(null));
  renderRecords(startRecordsView, loadRecords(), -1);
  renderOverlayRecords();
}

recordForm.addEventListener('submit', e => {
  e.preventDefault();
  commitPendingRecord();
  renderOverlayRecords();
});

// tecla mantenida desde la partida: que no escriba ni envíe el formulario
recordNameInput.addEventListener('keydown', e => {
  if (e.repeat && (e.key.length === 1 || e.key === 'Enter')) e.preventDefault();
});

recordNameInput.addEventListener('input', e => {
  if (e.isComposing) return;
  if (/^\s/.test(recordNameInput.value)) recordNameInput.value = recordNameInput.value.trimStart();
  renderOverlayRecords();
});

// cerrar o recargar en game over no debe perder la puntuación
window.addEventListener('pagehide', () => {
  if (!pendingRecord) return;
  commitPendingRecord();
  renderOverlayRecords();
});

document.getElementById('play-btn').addEventListener('click', () => init());
for (const btn of document.querySelectorAll('.records-reset')) btn.addEventListener('click', resetRecords);
