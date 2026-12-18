'use strict';

// Skins: solo definiciones, sin acceso al DOM. Los colores de página de cada
// skin están en style.css ([data-skin="…"]).
// - colors: índice = tipo de pieza (1–8), igual que los valores del tablero.
// - drawBlock(context, px, py, size, color): dibuja una celda con origen en
//   (px, py). No debe tocar globalAlpha: game.js lo usa para la pieza fantasma.
// - alwaysDark (opcional): la skin ignora el tema claro/oscuro.

// Textura 7×7 de la skin Pixel art: L = luz, D = sombra, . = color base
const PIXEL_TEXTURE = [
  'LLLLLL.',
  'L.....D',
  'L.LL..D',
  'L.L.D.D',
  'L...D.D',
  'L.....D',
  '.DDDDDD',
];

// Rectángulo redondeado con arcTo: roundRect() falta en navegadores no tan viejos
function traceRoundedRect(context, x, y, w, h, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + w, y, x + w, y + h, radius);
  context.arcTo(x + w, y + h, x, y + h, radius);
  context.arcTo(x, y + h, x, y, radius);
  context.arcTo(x, y, x + w, y, radius);
  context.closePath();
}

const SKINS = {
  retro: {
    label: 'Retro',
    colors: [
      null,
      '#4dd0e1', // I - cyan
      '#ffd54f', // O - yellow
      '#ba68c8', // T - purple
      '#81c784', // S - green
      '#e57373', // Z - red
      '#90caf9', // J - light blue
      '#ffb74d', // L - orange
      '#b0bec5', // Tuerca - gris metálico
    ],
    drawBlock(context, px, py, size, color) {
      context.fillStyle = color;
      context.fillRect(px + 1, py + 1, size - 2, size - 2);
      // highlight
      context.fillStyle = 'rgba(255,255,255,0.12)';
      context.fillRect(px + 1, py + 1, size - 2, 4);
    },
  },

  neon: {
    label: 'Neon',
    alwaysDark: true,
    colors: [
      null,
      '#00f0ff', // I
      '#fff200', // O
      '#d400ff', // T
      '#39ff14', // S
      '#ff1744', // Z
      '#2979ff', // J
      '#ff9100', // L
      '#e0e0ff', // Tuerca
    ],
    drawBlock(context, px, py, size, color) {
      context.shadowColor = color;
      context.shadowBlur = 10;
      context.fillStyle = color;
      context.fillRect(px + 3, py + 3, size - 6, size - 6);
      // interior oscuro: solo el borde queda encendido
      context.shadowBlur = 0;
      context.fillStyle = 'rgba(0,0,0,0.65)';
      context.fillRect(px + 5, py + 5, size - 10, size - 10);
    },
  },

  pastel: {
    label: 'Pastel',
    colors: [
      null,
      '#9adbe0', // I
      '#f7dc8f', // O
      '#cdb2e6', // T
      '#aedcae', // S
      '#f4a9b0', // Z
      '#a9c4f0', // J
      '#f8c19a', // L
      '#c3c8d4', // Tuerca
    ],
    drawBlock(context, px, py, size, color) {
      context.fillStyle = color;
      traceRoundedRect(context, px + 1, py + 1, size - 2, size - 2, size * 0.28);
      context.fill();
      // contorno para que bloques y fantasma se distingan sobre fondo claro
      context.strokeStyle = 'rgba(70,50,110,0.5)';
      context.lineWidth = 1;
      traceRoundedRect(context, px + 1.5, py + 1.5, size - 3, size - 3, size * 0.26);
      context.stroke();
      // brillo
      context.fillStyle = 'rgba(255,255,255,0.45)';
      traceRoundedRect(context, px + size * 0.22, py + size * 0.16, size * 0.56, size * 0.14, size * 0.07);
      context.fill();
    },
  },

  pixel: {
    label: 'Pixel art',
    colors: [
      null,
      '#29adff', // I
      '#ffcc27', // O
      '#a4508b', // T
      '#00b543', // S
      '#e8304f', // Z
      '#4a66d8', // J
      '#f58a1f', // L
      '#8f8a99', // Tuerca
    ],
    drawBlock(context, px, py, size, color) {
      context.fillStyle = color;
      context.fillRect(px + 1, py + 1, size - 2, size - 2);
      const cell = (size - 2) / PIXEL_TEXTURE.length;
      PIXEL_TEXTURE.forEach((row, r) => {
        for (let c = 0; c < row.length; c++) {
          if (row[c] === '.') continue;
          context.fillStyle = row[c] === 'L' ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.35)';
          context.fillRect(px + 1 + c * cell, py + 1 + r * cell, cell, cell);
        }
      });
    },
  },
};
