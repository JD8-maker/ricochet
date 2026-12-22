// Same inputs, same 72 Hz clock, JS motor vs C# motor.   NODE_PATH=$(npm root -g) node tools/unity-export/parity.js   (repo served on :8765)
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const BIN = path.join(__dirname, 'headless/bin/Release/net8.0/headless'), CASES = [['park', 'ace'], ['downtown', 'zip'], ['volcano', 'brick'], ['sky', 'puff'], ['rail', 'whirl'], ['ice', 'umbra'], ['close', 'grit'], ['overpass', 'nova']];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 200, height: 120 } }); await p.goto('http://localhost:8765/index.html'); await p.waitForTimeout(3000); let bad = 0;
  for (const [map, who] of CASES) {
    let seed = 99; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647, rows = []; let mx = 0, my = 1, turn = 0, pitch = 0;
    for (let i = 0; i < 1080; i++) { if (i % 48 === 0) { mx = +(R() * 1.4 - 0.7).toFixed(3); my = R() < 0.85 ? 1 : 0; turn = +(R() * 2 - 1).toFixed(3); pitch = +(R() * 40 - 20).toFixed(2); } const j = i % 100; rows.push([mx, my, +(j < 10 || (j > 30 && j < 36) || (j > 55 && j < 75)), +(i % 170 > 120 && i % 170 < 150), +(i % 210 > 195 && i % 210 < 200), 1, turn, pitch]); }
    const js = await p.evaluate(async ([map, who, rows]) => {
      const g = RICOCHET, T = await import('/vendor/three.module.min.js'), C = await import('/js/characters.js'), W = await import('/js/world.js'), I = await import('/js/input.js'), PL = await import('/js/player.js'), M = await import('/js/maps.js'), CB = await import('/js/combat.js');
      if (!window.__par) { window.__par = 1; g.renderer ? g.renderer.setAnimationLoop(null) : 0; window.requestAnimationFrame = () => 0; }
      g.settings.mode = 'free'; g.settings.events = false; g.startMatch(map); for (const f of [g.dummy]) { f.root.position.set(0, 900, 0); f.tick = () => {}; f.update = () => {}; }
      const pl = new PL.Player(g.player.spawn), rig = pl.rig, head = new T.PerspectiveCamera(); rig.add(head); g.scene.add(pl.root); const base = pl.colliderFilter.bind(pl), foe = g.dummy && g.dummy.root; pl.colliderFilter = (c) => base(c);
      const ch = C.CHARS.find((c) => c.id === who); pl.setCharacter(ch); pl.team = 7; CB.makeHittable(pl); head.position.set(0, 1.65, 0);
      for (const m of W.movers) m.t = 0; /* platforms start at a random phase; pin it */ const f = new I.InputFrame(), out = []; let t = 0; const dt = 1 / 72; window.__movers = 0;
      const sync = () => { pl.root.updateMatrixWorld(true); };
      for (const q of rows) { f.move.set(q[0], q[1]); f.jump.set(!!q[2]); f.dash.set(!!q[3]); f.slide.set(!!q[4]); f.sprint = !!q[5]; head.quaternion.setFromEuler(new T.Euler(-q[7] * Math.PI / 180, 0, 0)); const a = head.getWorldPosition(new T.Vector3()); rig.rotation.y -= q[6] * Math.PI / 180; sync(); const c = head.getWorldPosition(new T.Vector3()); rig.position.add(a.sub(c).setY(0)); sync(); t += dt; W.updateWorld(dt, t); pl.simulate(f, head, dt, t); sync(); out.push([pl.pos.x, pl.pos.y, -pl.pos.z, pl.state]); }
      g.scene.remove(pl.root); return { out, yaw: 0 };
    }, [map, who, rows]).catch((e) => ({ err: e.message.slice(0, 400) }));
    if (js.err) { console.log(map, 'JS ERROR', js.err); bad++; continue; }
    const f1 = path.join(os.tmpdir(), 'par_in.txt'), f2 = path.join(os.tmpdir(), 'par_out.txt'); fs.writeFileSync(f1, [`${map} ${who} 0`, ...rows.map((r) => r.join(' '))].join('\n')); execFileSync(BIN, ['motor', f1, f2], { cwd: __dirname });
    const cs = fs.readFileSync(f2, 'utf8').trim().split('\n').map((l) => l.split(' ')); let first = -1, at1 = 0, dist = 0; const states = new Set();
    for (let i = 0; i < cs.length; i++) { let d = 1e9; for (let j = Math.max(0, i - 3); j <= Math.min(js.out.length - 1, i + 3); j++) d = Math.min(d, Math.hypot(cs[i][0] - js.out[j][0], cs[i][1] - js.out[j][1], cs[i][2] - js.out[j][2]));   /* thresholds may trip a frame or three apart: JS is 64-bit, C# is 32-bit */ states.add(js.out[i][3]); if (i) dist += Math.hypot(js.out[i][0] - js.out[i - 1][0], js.out[i][2] - js.out[i - 1][2]); if (d > 0.25 && first < 0) { first = i; console.log('   splits at frame', i, 'js', js.out[i].map((v) => v.toFixed ? +v.toFixed(2) : v).join(' '), '| c#', cs[i].join(' '), '| before js', js.out[i - 1].map((v) => v.toFixed ? +v.toFixed(3) : v).join(' '), 'c#', cs[i - 1].join(' ')); } if (i === 71) at1 = d; }
    console.log(map.padEnd(9), who.padEnd(6), first < 0 ? 'SAME PATH (<25 cm) for 15 s' : `matched ${(first / 72).toFixed(1)} s`, `path ${dist.toFixed(0)} m, states ${[...states].join('/')}`); if (first >= 0) bad++;
  }
  console.log(bad ? bad + ' differ' : 'ALL MATCH'); await b.close();
})();
