// LEFT-HAND BLADES. You start with fists, find swords on the map, and keep every one you touch (see SwordRack).
// Swap: hold LEFT GRIP + right stick up/down (desktop B), or the pause menu. RONIN always has a KATANA to start.
//   reach  multiplies the blade's hit length      dmg   damage multiplier      cd   seconds between swings
//   kb     knockback multiplier                   stun  seconds of stun on a hit (0 = none)
//   len    visual blade length (m)                min   swing speed needed to cut
export const BLADES = {
  fists:      { name: 'FISTS' },
  katana:     { name: 'KATANA',     reach: 1.0,  dmg: 1.0,  cd: 0.42, kb: 1.0, stun: 0,    len: 0.78, w: 0.055, color: 0xd7e7f0, guard: 0xd3aa55, lift: 11, desc: 'balanced, long reach' },
  greatsword: { name: 'GREATSWORD', reach: 1.45, dmg: 1.65, cd: 0.8,  kb: 1.6, stun: 0,    len: 1.25, w: 0.11,  color: 0x9aa3b0, guard: 0x5a4a3a, lift: 14, desc: 'slow, huge reach, launches' },
  daggers:    { name: 'DAGGER',     reach: 0.5,  dmg: 0.6,  cd: 0.16, kb: 0.5, stun: 0,    len: 0.36, w: 0.045, color: 0xc8ffd8, guard: 0x2a6a4a, desc: 'tiny, stupid fast combos' },
  flamebrand: { name: 'FLAMEBRAND', reach: 1.0,  dmg: 1.25, cd: 0.5,  kb: 1.1, stun: 0,    len: 0.82, w: 0.07,  color: 0xff6a1a, guard: 0x3a1a10, desc: 'hits harder, burns boost into you', glow: 0.8, lift: 13 },
  zapsaber:   { name: 'ZAP SABER',  reach: 1.1,  dmg: 0.85, cd: 0.45, kb: 0.4, stun: 0.55, len: 0.9,  w: 0.04,  color: 0x66e0ff, guard: 0x222233, desc: 'stuns on hit: free follow-ups', glow: 1 },
  hammer:     { name: 'WARHAMMER',  reach: 0.9,  dmg: 1.9,  cd: 0.95, kb: 2.1, stun: 0.25, len: 0.7,  w: 0.05,  color: 0x8a8f9a, guard: 0x6b4428, desc: 'heavy head, home-run swings', head: true, lift: 15 },
  glowstick:  { name: 'GLOWSTICK',  reach: 1.12, dmg: 1.05, cd: 0.34, kb: 0.8, stun: 0,    len: 0.95, w: 0.04,  color: 0x5bff7a, guard: 0xc9cfe0, desc: 'bats bullets back all by itself', glow: 2, deflect: true, lift: 12 },
  breaker:    { name: 'LANE BREAKER', reach: 1.7, dmg: 1.8, cd: 0.85, kb: 1.7, stun: 0.15, len: 1.5,  w: 0.24,  color: 0xb9c6da, guard: 0xee1068, desc: 'stupidly big. fills a LIMIT meter', lift: 17 },
};
export const BLADE_ORDER = Object.keys(BLADES);
export function bladeFor(game, hand) {
  if (game.shields && game.shields.hand === hand.side) return null;
  if (hand.isLeft && game.swords && game.swords.holstered) return null;
  if (!hand.isLeft) return game.player.char?.special === 'sword' ? BLADES.katana : null;
  const id = game.swords ? game.swords.current : 'fists';
  return id === 'fists' ? null : BLADES[id];
}

/** The swords you have found this match, and the one in your left hand. */
export class SwordRack {
  constructor(game, onChange) { this.game = game; this.onChange = onChange; this.owned = new Set(['fists']); this.current = 'fists'; this.holstered = false; this.drawT = -9; }
  reset(all) {
    const ronin = this.game.player?.char?.special === 'sword';
    this.owned = new Set(all ? BLADE_ORDER : ronin ? ['fists', 'katana'] : ['fists']);
    this.current = all || ronin ? 'katana' : 'fists'; this.holstered = false;
  }
  has(id) { return this.owned.has(id); }
  grant(id) { this.owned.add(id); this.select(id); }
  select(id) { if (!this.owned.has(id) || id === this.current) return; this.current = id; this.holstered = false; this.drawT = this.game.now || 0; this.onChange && this.onChange(BLADES[id]); }
  cycle(step) {
    if (this.holstered && this.current !== 'fists') { this.holstered = false; this.drawT = this.game.now || 0; this.onChange && this.onChange(BLADES[this.current]); return; }
    let i = BLADE_ORDER.indexOf(this.current);
    do i = (i + step + BLADE_ORDER.length) % BLADE_ORDER.length; while (!this.owned.has(BLADE_ORDER[i]));
    this.select(BLADE_ORDER[i]);
  }
}
