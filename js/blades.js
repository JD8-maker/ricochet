// LEFT-HAND BLADES. The left hand carries a melee slot: bare fists or one of these. Swap it in the pause
// menu (LEFT HAND row) any time, or pick up a floor sword to try one. RONIN always has a KATANA in both hands.
//   reach  multiplies the blade's hit length      dmg   damage multiplier      cd   seconds between swings
//   kb     knockback multiplier                   stun  seconds of stun on a hit (0 = none)
//   len    visual blade length (m)                min   swing speed needed to cut
export const BLADES = {
  fists:      { name: 'FISTS' },
  katana:     { name: 'KATANA',     reach: 1.0,  dmg: 1.0,  cd: 0.42, kb: 1.0, stun: 0,    len: 0.78, w: 0.055, color: 0xd7e7f0, guard: 0xd3aa55, desc: 'balanced, long reach' },
  greatsword: { name: 'GREATSWORD', reach: 1.45, dmg: 1.65, cd: 0.8,  kb: 1.6, stun: 0,    len: 1.25, w: 0.11,  color: 0x9aa3b0, guard: 0x5a4a3a, desc: 'slow, huge reach, launches' },
  daggers:    { name: 'DAGGER',     reach: 0.5,  dmg: 0.6,  cd: 0.16, kb: 0.5, stun: 0,    len: 0.36, w: 0.045, color: 0xc8ffd8, guard: 0x2a6a4a, desc: 'tiny, stupid fast combos' },
  flamebrand: { name: 'FLAMEBRAND', reach: 1.0,  dmg: 1.25, cd: 0.5,  kb: 1.1, stun: 0,    len: 0.82, w: 0.07,  color: 0xff6a1a, guard: 0x3a1a10, desc: 'hits harder, burns boost into you', glow: 0.8 },
  zapsaber:   { name: 'ZAP SABER',  reach: 1.1,  dmg: 0.85, cd: 0.45, kb: 0.4, stun: 0.55, len: 0.9,  w: 0.04,  color: 0x66e0ff, guard: 0x222233, desc: 'stuns on hit: free follow-ups', glow: 1 },
  hammer:     { name: 'WARHAMMER',  reach: 0.9,  dmg: 1.9,  cd: 0.95, kb: 2.1, stun: 0.25, len: 0.7,  w: 0.05,  color: 0x8a8f9a, guard: 0x6b4428, desc: 'heavy head, home-run swings', head: true },
};
export const BLADE_ORDER = Object.keys(BLADES);
export function bladeFor(game, hand) {
  if (game.player.char?.special === 'sword') return BLADES.katana;
  if (hand.isLeft && game.settings.leftBlade && game.settings.leftBlade !== 'fists') return BLADES[game.settings.leftBlade];
  return null;
}
