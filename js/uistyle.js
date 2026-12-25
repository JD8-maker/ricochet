// Turn-of-the-millennium arcade HUD look: deep navy panels, diagonal speed stripes, slanted yellow/red bars,
// hazard chevrons, clipped corners, fat italic type with hard drop shadows. Shared by every canvas panel.
export const UI = { navy: '#23106e', navy2: '#0a0428', blue: '#5b50ff', yellow: '#ffc524', red: '#ee1068', white: '#f8f4e6', ink: '#05031a' };   // colours come straight off the logo

/** Black-light bowling carpet: squiggles, rings and triangles thrown around (same place every time). */
export function carpet(x, w, h, { n = 60, size = 26, alpha = 0.16, seed = 1 } = {}) {
  const r = (i) => { const v = Math.sin((i + seed) * 127.1) * 43758.5453; return v - Math.floor(v); };
  x.save(); x.globalAlpha = alpha; x.lineWidth = size * 0.22; x.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    x.save(); x.translate(r(i) * w, r(i + 500) * h); x.rotate(r(i + 900) * 6.283); const s = size * (0.7 + r(i + 77) * 0.8); x.strokeStyle = x.fillStyle = ['#ee1068', '#ffc524', '#39e6ff', '#5bff7a', '#b06bff', '#ff8a1a'][i % 6]; x.beginPath();
    if (i % 4 === 0) { for (let k = 0; k < 6; k++) x.lineTo((k - 2.5) * s * 0.4, k % 2 ? s * 0.28 : -s * 0.28); x.stroke(); }
    else if (i % 4 === 1) { x.arc(0, 0, s * 0.42, 0, Math.PI * 2); x.stroke(); }
    else if (i % 4 === 2) { x.moveTo(0, -s * 0.5); x.lineTo(s * 0.5, s * 0.4); x.lineTo(-s * 0.5, s * 0.4); x.closePath(); x.fill(); }
    else { for (let k = 0; k <= 24; k++) { const a = k * 0.42; x.lineTo(Math.cos(a) * s * 0.026 * k, Math.sin(a) * s * 0.026 * k); } x.stroke(); }
    x.restore();
  }
  x.restore();
}
/** 90s chrome lettering: bright top, colour, hard horizon line, bright bounce, colour. */
export function chrome(x, y0, y1, color) {
  const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, '#ffffff'); g.addColorStop(0.34, color); g.addColorStop(0.5, color); g.addColorStop(0.53, 'rgba(20,4,60,0.55)'); g.addColorStop(0.56, '#ffffff'); g.addColorStop(0.74, color); g.addColorStop(1, color); return g;
}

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
  carpet(x, w, h, { n: Math.round(w * h / 26000), size: Math.min(44, w * 0.03 + 8), alpha: 0.13 });
  x.globalAlpha = 0.05; x.fillStyle = '#b0a6ff';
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
  if (size >= 30) {   // extruded + chrome, like the letters on the alley TV
    for (let i = Math.round(d * 1.4); i > 0; i--) { x.fillStyle = i % 2 ? '#ee1068' : '#b00c5a'; x.fillText(text, px + i * 0.7, py + i * 0.7, maxW); }
    x.fillStyle = color; x.fillText(text, px, py, maxW); x.fillStyle = chrome(x, py - size * 0.42, py + size * 0.42, color);
  } else x.fillStyle = color;
  x.fillText(text, px, py, maxW);
  x.restore();
}
