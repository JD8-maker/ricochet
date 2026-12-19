// Turn-of-the-millennium arcade HUD look: deep navy panels, diagonal speed stripes, slanted yellow/red bars,
// hazard chevrons, clipped corners, fat italic type with hard drop shadows. Shared by every canvas panel.
export const UI = { navy: '#0a1440', navy2: '#050a22', blue: '#1e5bff', yellow: '#ffd21f', red: '#ff2a3a', white: '#ffffff', ink: '#050814' };

// clipped-corner panel path
export function cutPath(x, px, py, w, h, c = 28) {
  x.beginPath(); x.moveTo(px + c, py); x.lineTo(px + w, py); x.lineTo(px + w, py + h - c);
  x.lineTo(px + w - c, py + h); x.lineTo(px, py + h); x.lineTo(px, py + c); x.closePath();
}

export function panel(x, w, h, accent = UI.yellow, { alpha = 0.96, header = 0 } = {}) {
  x.save();
  cutPath(x, 4, 4, w - 8, h - 8, 36); x.clip();
  const g = x.createLinearGradient(0, 0, w * 0.4, h);
  g.addColorStop(0, UI.navy); g.addColorStop(1, UI.navy2);
  x.globalAlpha = alpha; x.fillStyle = g; x.fillRect(0, 0, w, h); x.globalAlpha = 1;
  // speed stripes
  x.globalAlpha = 0.07; x.fillStyle = '#7fb0ff';
  for (let i = -12; i < w / 40 + 12; i++) { x.beginPath(); x.moveTo(i * 60, 0); x.lineTo(i * 60 + 22, 0); x.lineTo(i * 60 + 22 - h * 0.6, h); x.lineTo(i * 60 - h * 0.6, h); x.fill(); }
  x.globalAlpha = 1;
  // slanted accent band across the top (and the header block if asked)
  const bh = header || 20;
  x.fillStyle = accent; x.beginPath(); x.moveTo(0, 0); x.lineTo(w * 0.62, 0); x.lineTo(w * 0.62 - bh, bh); x.lineTo(0, bh); x.fill();
  x.fillStyle = UI.red; x.beginPath(); x.moveTo(w * 0.62 + 10, 0); x.lineTo(w * 0.62 + 40, 0); x.lineTo(w * 0.62 + 40 - bh, bh); x.lineTo(w * 0.62 + 10 - bh, bh); x.fill();
  chevrons(x, w * 0.62 + 56, 0, w * 0.38 - 56, Math.min(bh, 20));
  // bottom red strip
  x.fillStyle = UI.red; x.beginPath(); x.moveTo(w * 0.35, h); x.lineTo(w * 0.35 + 14, h - 10); x.lineTo(w, h - 10); x.lineTo(w, h); x.fill();
  x.restore();
  x.lineWidth = 6; x.strokeStyle = UI.white; cutPath(x, 4, 4, w - 8, h - 8, 36); x.stroke();
  x.lineWidth = 2; x.strokeStyle = accent; cutPath(x, 12, 12, w - 24, h - 24, 30); x.stroke();
}

// black/yellow hazard chevrons
export function chevrons(x, px, py, w, h) {
  x.save(); x.beginPath(); x.rect(px, py, w, h); x.clip();
  x.fillStyle = UI.ink; x.fillRect(px, py, w, h);
  x.fillStyle = UI.yellow;
  for (let i = 0; i < w / 14 + 2; i++) { const xx = px + i * 28; x.beginPath(); x.moveTo(xx, py); x.lineTo(xx + 14, py); x.lineTo(xx + 14 - h, py + h); x.lineTo(xx - h, py + h); x.fill(); }
  x.restore();
}

// slanted selection bar
export function bar(x, px, py, w, h, color, on = true) {
  const s = h * 0.35;
  x.beginPath(); x.moveTo(px + s, py); x.lineTo(px + w, py); x.lineTo(px + w - s, py + h); x.lineTo(px, py + h); x.closePath();
  if (on) {
    x.fillStyle = UI.ink; x.save(); x.translate(6, 6); x.fill(); x.restore();
    x.fillStyle = color; x.fill(); x.lineWidth = 4; x.strokeStyle = UI.white; x.stroke();
  } else { x.fillStyle = 'rgba(120,160,255,0.10)'; x.fill(); x.lineWidth = 2; x.strokeStyle = 'rgba(160,190,255,0.35)'; x.stroke(); }
}

// fat italic headline with hard shadow + outline
export function headline(x, text, px, py, size, color = UI.white, { align = 'left', maxW, stroke = UI.ink } = {}) {
  x.save(); x.textAlign = align; x.textBaseline = 'middle';
  x.font = `italic 900 ${size}px "Arial Black", Impact, sans-serif`;
  const d = Math.max(2, size * 0.07);
  x.lineJoin = 'round'; x.lineWidth = Math.max(3, size * 0.16); x.strokeStyle = stroke;
  x.fillStyle = stroke; x.strokeText(text, px + d, py + d, maxW); x.fillText(text, px + d, py + d, maxW);
  x.strokeText(text, px, py, maxW);
  x.fillStyle = color; x.fillText(text, px, py, maxW);
  x.restore();
}
