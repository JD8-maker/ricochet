// The RICOCHET logo (assets/logo.png, drawn by the game's creator). drawLogo gives it a slow sway, a glint that sweeps across
// the letters and a spark off the ricochet star. Used on the start page, the menu screen and the alley TVs.
const img = new Image(); let ready = false; const waiting = [];
img.onload = () => { ready = true; for (const f of waiting) f(); };
img.src = new URL('../assets/logo.png', import.meta.url).href;
export const onLogo = (f) => (ready ? f() : waiting.push(f));

let glint = null;
/** Draws the logo with its top-left at (x, y), w wide (about w * 0.36 tall). */
export function drawLogo(ctx, x, y, w, { t = 0, sway = 1 } = {}) {
  const h = w * 0.359;
  if (!ready) { ctx.save(); ctx.font = `italic 900 ${w * 0.15}px "Arial Black", Impact, sans-serif`; ctx.fillStyle = '#f8f4e6'; ctx.fillText('RICOCHET', x + w * 0.06, y + h * 0.6); ctx.restore(); return; }
  ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(Math.sin(t * 1.3) * 0.012 * sway); const k = 1 + Math.sin(t * 2.1) * 0.008 * sway; ctx.scale(k, k);
  ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, -w / 2, -h / 2, w, h);
  const sweep = (t % 4) / 0.9;   // every 4 s
  if (sweep < 1) {
    glint = glint || document.createElement('canvas'); const gw = Math.ceil(w), gh = Math.ceil(h); if (glint.width !== gw) { glint.width = gw; glint.height = gh; }
    const g = glint.getContext('2d'), gx = (sweep * 1.5 - 0.25) * gw; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, gw, gh); g.drawImage(img, 0, 0, gw, gh); g.globalCompositeOperation = 'source-in';
    const lg = g.createLinearGradient(gx - gw * 0.07, 0, gx + gw * 0.07, gh * 0.25); lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, 'rgba(255,255,255,0.75)'); lg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = lg; g.fillRect(0, 0, gw, gh);
    ctx.drawImage(glint, -w / 2, -h / 2, w, h);
  }
  ctx.restore();
}
