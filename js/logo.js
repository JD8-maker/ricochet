// The RICOCHET logo, drawn in code (no image files). Chunky slanted letters that ride a bouncing baseline, a
// bullet trail zig-zagging through them with impact stars where it ricochets, the O is a glowing orb, and a tilted
// tape banner underneath. Used on the start page and the in-game menu screen.
const FONT = (px) => `italic 900 ${px}px "Arial Black", "Segoe UI Black", Impact, "Roboto", system-ui, sans-serif`;

/** Draws the logo with its top-left at (x, y), w wide (about w * 0.36 tall). */
export function drawLogo(ctx, x, y, w, { tagline = 'BREAK THE MOMENTUM', t = 0 } = {}) {
  const s = w / 1000;                 // design space is 1000 x 360
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const word = 'RICOCHET';
  const px = 150;
  ctx.font = FONT(px);
  // per-letter layout: advance by measured width, a zig-zag baseline and alternating tilt = "bouncing"
  const gap = -6;
  const widths = [...word].map((ch) => ctx.measureText(ch).width + gap);
  const total = widths.reduce((a, b) => a + b, 0);
  let cx = (1000 - total) / 2 + 10;
  const letters = [...word].map((ch, i) => {
    const bob = (i % 2 ? -1 : 1) * 16 + Math.sin(t * 3 + i) * 3;
    const L = { ch, x: cx, y: 205 + bob, rot: (i % 2 ? 0.07 : -0.06), w: widths[i] };
    cx += widths[i]; return L;
  });

  // 1) the ricochet trail: bounces between a ceiling and floor line, passing behind the letters
  const pts = [[30, 250]];
  const bounces = [[150, 70], [300, 290], [470, 60], [640, 300], [800, 75], [930, 170]];
  pts.push(...bounces);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 34; path(ctx, pts); ctx.stroke();
  ctx.setLineDash([26, 18]); ctx.lineDashOffset = -t * 120;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 7; path(ctx, pts); ctx.stroke();
  ctx.setLineDash([]);
  for (let i = 1; i < pts.length - 1; i++) star(ctx, pts[i][0], pts[i][1], 26, i % 2 ? '#ff3fa4' : '#ffd23a');

  // 2) letters: drop shadow, fat outline, hot gradient fill, glossy top highlight
  for (const L of letters) {
    ctx.save(); ctx.translate(L.x + L.w / 2, L.y); ctx.rotate(L.rot);
    if (L.ch === 'O') { orb(ctx, 0, -px * 0.36, px * 0.36, t); ctx.restore(); continue; }
    ctx.font = FONT(px); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(20,6,40,0.55)'; ctx.fillText(L.ch, 9, 12);
    ctx.lineWidth = 22; ctx.strokeStyle = '#1a0b2e'; ctx.strokeText(L.ch, 0, 0);
    const g = ctx.createLinearGradient(0, -px * 0.75, 0, 0);
    g.addColorStop(0, '#ffe14d'); g.addColorStop(0.45, '#ff8a1a'); g.addColorStop(1, '#ff2e7a');
    ctx.fillStyle = g; ctx.fillText(L.ch, 0, 0);
    ctx.save(); ctx.beginPath(); ctx.rect(-L.w, -px * 0.8, L.w * 2, px * 0.3); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillText(L.ch, 0, 0); ctx.restore();
    ctx.restore();
  }
  // 3) the bullet itself, at the end of the trail, with speed lines
  const [bx, by] = pts[pts.length - 1];
  for (let k = 0; k < 3; k++) { ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(bx - 40 - k * 6, by - 30 + k * 24); ctx.lineTo(bx - 85 - k * 10, by - 50 + k * 30); ctx.stroke(); }
  const bg = ctx.createRadialGradient(bx, by, 4, bx, by, 34); bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.4, '#9ff8ff'); bg.addColorStop(1, 'rgba(60,200,255,0)');
  ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(bx, by, 34, 0, Math.PI * 2); ctx.fill();

  // 4) tape banner
  if (tagline) {
    ctx.save(); ctx.translate(500, 318); ctx.rotate(-0.035);
    ctx.font = FONT(40); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(tagline).width + 60;
    ctx.fillStyle = '#1a0b2e'; ctx.fillRect(-tw / 2 + 8, -26 + 8, tw, 52);
    ctx.fillStyle = '#4dffd2'; ctx.fillRect(-tw / 2, -26, tw, 52);
    ctx.fillStyle = '#1a0b2e'; ctx.fillText(tagline, 0, 2);
    ctx.restore();
  }
  ctx.restore();
}

function path(ctx, pts) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const [x, y] of pts.slice(1)) ctx.lineTo(x, y); }

function star(ctx, x, y, r, color) {
  ctx.save(); ctx.translate(x, y); ctx.beginPath();
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, rr = i % 2 ? r * 0.42 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  ctx.closePath(); ctx.fillStyle = color; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = '#1a0b2e'; ctx.stroke(); ctx.restore();
}

function orb(ctx, x, y, r, t) {
  ctx.lineWidth = 22; ctx.strokeStyle = '#1a0b2e'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, '#ffd6f4'); g.addColorStop(0.35, '#ff4fd0'); g.addColorStop(1, '#8a1fd6');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.ellipse(x, y, r * 1.35, r * 0.38, -0.4 + t * 0.5, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.ellipse(x - r * 0.38, y - r * 0.45, r * 0.22, r * 0.12, -0.6, 0, Math.PI * 2); ctx.fill();
}
