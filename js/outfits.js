// OUTFITS. Play well in a match and your fighter changes clothes on the spot, and keeps the outfit for good.
// Style points come from K.O.s, ricochets, combos, tricks, dunks and strikes. Looks only: no outfit changes a single stat.
import * as THREE from '../vendor/three.module.min.js?v=12252342';
import { impact } from './fx.js?v=12252342';
import { play } from './sfx.js?v=12252342';
import { hitHooks } from './combat.js?v=12252342';

// maps = the stages that hand this one out first. hat = what goes on your head (built in characters.js)
export const OUTFITS = [
  { id: 'league', name: 'LEAGUE NIGHT', maps: ['lanes', 'park'], hat: 'visor', c: { body: 0xee1068, accent: 0xffc524, shoe: 0xf8f4e6, glove: 0x5b50ff, extra: 0x39e6ff, extra2: 0xf8f4e6 } },
  { id: 'roller', name: 'HIGH ROLLER', maps: ['casino', 'mall', 'deadmall'], hat: 'tophat', c: { body: 0x9a1440, accent: 0x2a2438, shoe: 0x16121f, glove: 0xf8f4e6, extra: 0xffc524, extra2: 0xee1030 } },
  { id: 'gym', name: 'P.E. KIT', maps: ['airhead', 'skatepark', 'close'], hat: 'sweatband', c: { body: 0xff7a1a, accent: 0x2a6adf, shoe: 0xffffff, glove: 0xffffff, extra: 0x39e6ff, extra2: 0xffc524 } },
  { id: 'snow', name: 'SNOW DAY', maps: ['ice', 'cloudline'], hat: 'beanie', c: { body: 0xbfe6ff, accent: 0x3a6ab8, shoe: 0x6b4a34, glove: 0xee3048, extra: 0xffffff, extra2: 0xee3048 } },
  { id: 'lava', name: 'LAVA LAMP', maps: ['volcano'], hat: 'flame', c: { body: 0xff4a1a, accent: 0x4a1020, shoe: 0xffb31a, glove: 0xffc524, extra: 0xffe14d, extra2: 0x7a1030 } },
  { id: 'astro', name: 'ASTRONAUT', maps: ['space', 'reactor'], hat: 'antenna', c: { body: 0xe8ecf4, accent: 0xff7a1a, shoe: 0xc8ccd8, glove: 0xff7a1a, extra: 0x39e6ff, extra2: 0x3a4a6a } },
  { id: 'scuba', name: 'DEEP END', maps: ['aero', 'tidal', 'lagoon', 'rapids'], hat: 'snorkel', c: { body: 0x0f6a8a, accent: 0x18242e, shoe: 0xffe14d, glove: 0xffe14d, extra: 0x5bffd8, extra2: 0xffe14d } },
  { id: 'garden', name: 'GREEN THUMB', maps: ['glasshouse', 'sky'], hat: 'flower', c: { body: 0x4fae4a, accent: 0x7a5030, shoe: 0x5a3a24, glove: 0xffc8dc, extra: 0xff7ab8, extra2: 0xffe14d } },
  { id: 'tilt', name: 'TILT', maps: ['laser', 'pinball', 'rail'], hat: 'antenna', c: { body: 0x2a0a6e, accent: 0x39e6ff, shoe: 0xff3df2, glove: 0x5bff7a, extra: 0xff3df2, extra2: 0xffe14d } },
  { id: 'worker', name: 'HARD HAT', maps: ['shipyard', 'downtown', 'spires', 'causeway'], hat: 'hardhat', c: { body: 0xffa21a, accent: 0x2a3a5a, shoe: 0x6b4a24, glove: 0xf0e0c0, extra: 0xe8ff3a, extra2: 0xd8dde6 } },
  { id: 'party', name: 'BIRTHDAY MENACE', maps: ['couch', 'megamix', 'overpass'], hat: 'party', c: { body: 0xff8ad8, accent: 0x5bffd8, shoe: 0xffe14d, glove: 0xffffff, extra: 0x8a5bff, extra2: 0xff5a5a } },
  { id: 'night', name: 'NIGHT SHIFT', maps: ['city'], hat: 'beanie', c: { body: 0x34408a, accent: 0x5b50ff, shoe: 0x39e6ff, glove: 0x39e6ff, extra: 0x39e6ff, extra2: 0x5b50ff } },
  { id: 'gold', name: 'SOLID GOLD', maps: [], hat: 'crown', c: { body: 0xffc524, accent: 0xd8901a, shoe: 0xfff0b0, glove: 0xffe88a, extra: 0xffffff, extra2: 0xee1068 } },
];
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch (e) { return {}; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
export const owned = read('ricochet.outfits'), wearing = read('ricochet.wearing');
export const ownedBy = (id) => (Array.isArray(owned[id]) ? owned[id] : []).filter((o) => OUTFITS.some((q) => q.id === o));
/** The fighter in whatever they have on. Same id, same stats, different clothes. */
export function dressed(c, outfit = wearing[c.id]) { const o = OUTFITS.find((q) => q.id === outfit); return o ? { ...c, outfit: o.id, hat: o.hat, colors: { ...c.colors, ...o.c, ui: c.colors.ui ?? c.colors.body } } : c; }
/** Next one to win: this stage's own outfit first, then the rest, SOLID GOLD last. null = this fighter has the lot. Pure. */
export function nextOutfit(have, map) { const left = OUTFITS.filter((o) => !have.includes(o.id)); return (left.find((o) => o.maps.includes(map)) || left.find((o) => o.id !== 'gold') || left[0] || null)?.id ?? null; }
export const NEED = [100, 180, 280, 400];

export class Outfits {
  constructor(game) {
    this.game = game; this.reset();
    hitHooks.push((f, h) => { if (h.source !== game.player || f === game.player || game.inLobby) return; this.style(f.health <= 0 ? 35 : (h.melee ? 5 : 2) + Math.min(6, (f.comboCount || 0) * 1.5)); });
  }
  reset() { this.pts = 0; this.won = 0; this.readyAt = 0; }
  get need() { return NEED[Math.min(this.won, NEED.length - 1)]; }
  style(n) { if (!this.game.inLobby && !['explore', 'tutorial'].includes(this.game.settings.mode)) this.pts += n; }
  tick(now) { if (this.pts < this.need || now < this.readyAt || this.game.inLobby || this.game.player.health <= 0) return; this.pts = 0; this.won++; this.readyAt = now + 12; this.award(); }
  award() {
    const g = this.game, id = g.player.char.id, have = ownedBy(id), got = nextOutfit(have, g.modes.map); let wear = got;
    if (got) { owned[id] = [...have, got]; write('ricochet.outfits', owned); } else { const rest = have.filter((o) => o !== wearing[id]); wear = rest[Math.floor(Math.random() * rest.length)]; }   // got them all: just change clothes
    this.wear(id, wear); const o = OUTFITS.find((q) => q.id === wear), p = g.player.center(new THREE.Vector3());
    g.juice.burst(p, 0xffffff, 40, 7, { size: 0.16, life: 0.9, up: 2, colors: [o.c.body, o.c.accent, o.c.extra, 0xffffff] }); g.juice.ring(p, new THREE.Vector3(0, 1, 0), o.c.extra, 4, 0.5); play('overdrive', null, 0.9); play('ring', null, 0.7);
    g.modes.say(o.name, '#' + new THREE.Color(o.c.extra).getHexString(), 1.8, got ? `NEW OUTFIT! ${ownedBy(id).length} OF ${OUTFITS.length} FOR ${g.player.char.name}` : 'OUTFIT CHANGE!');
    impact(p.clone().setY(p.y + 1), o.c.extra, got ? 'NEW OUTFIT!' : 'FRESH!', 1.6);
  }
  wear(charId, outfit) { if (outfit) wearing[charId] = outfit; else delete wearing[charId]; write('ricochet.wearing', wearing); this.game.redress(); }
  /** Menu: step through what this fighter owns, plus their normal clothes. */
  cycle(charId, d = 1) { const l = [null, ...ownedBy(charId)], i = l.indexOf(wearing[charId] || null); this.wear(charId, l[(i + d + l.length) % l.length]); }
}
