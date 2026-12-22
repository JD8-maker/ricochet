// Dumps every map, fighter and gun out of the REAL web game into binary files the Unity project loads.
// Run a server in the repo root (python3 -m http.server 8765), then:
//   NODE_PATH=$(npm root -g) node tools/unity-export/export.js [mapId,mapId...]
// Coordinates are converted to Unity's left-handed space here (z -> -z, triangle winding flipped), so nothing
// on the Unity side has to know three.js ever existed.
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, '../../unity/Assets/Ricochet/Resources');
const only = process.argv[2] ? process.argv[2].split(',') : null;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 320, height: 200 } });
  p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await p.addInitScript(() => {   // remember what was written on each text canvas, so signs can become real text in Unity
    const f = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { this.canvas.__text = t; this.canvas.__fill = this.fillStyle; return f.call(this, t, ...a); };
  });
  await p.goto('http://localhost:8765/index.html'); await p.waitForTimeout(4000);
  await p.evaluate(async () => {
    const T = await import('/vendor/three.module.min.js'), M = await import('/js/maps.js'), P = await import('/js/physics.js'),
      W = await import('/js/world.js'), G = await import('/js/gfx.js'), B = await import('/js/blocks.js'), S = await import('/js/sky.js'), C = await import('/js/characters.js');
    class Out {
      constructor() { this.b = new Uint8Array(1 << 20); this.v = new DataView(this.b.buffer); this.n = 0; }
      need(k) { if (this.n + k > this.b.length) { const nb = new Uint8Array(this.b.length * 2 + k); nb.set(this.b); this.b = nb; this.v = new DataView(nb.buffer); } }
      u8(x) { this.need(1); this.v.setUint8(this.n, x); this.n += 1; }
      i8(x) { this.need(1); this.v.setInt8(this.n, x); this.n += 1; }
      i32(x) { this.need(4); this.v.setInt32(this.n, x, true); this.n += 4; }
      u16(x) { this.need(2); this.v.setUint16(this.n, x, true); this.n += 2; }
      f(x) { this.need(4); this.v.setFloat32(this.n, x, true); this.n += 4; }
      str(s) { const e = new TextEncoder().encode(s); let l = e.length; while (l >= 128) { this.u8(l & 127 | 128); l >>= 7; } this.u8(l); for (const c of e) this.u8(c); }
      vec(v) { this.f(v.x); this.f(v.y); this.f(-v.z); }
      col(h) { const c = new T.Color(h); const s = c.getHex(); this.u8(s >> 16 & 255); this.u8(s >> 8 & 255); this.u8(s & 255); }
      b64() { let s = ''; for (let i = 0; i < this.n; i += 32768) s += String.fromCharCode(...this.b.subarray(i, Math.min(this.n, i + 32768))); return btoa(s); }
    }
    // ---- geometry soup: [x y z nx ny nz r g b a]; alpha: low 7 bits = glow, top bit = has outline
    const texAvg = new Map();
    function avg(tex) {
      if (!tex || !tex.image) return null; if (texAvg.has(tex)) return texAvg.get(tex);
      const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(tex.image, 0, 0, 64, 64);
      const d = x.getImageData(0, 0, 64, 64).data; texAvg.set(tex, d); return d;
    }
    function soup(roots, inv, out, skip) {
      const m4 = new T.Matrix4(), v = new T.Vector3(), nm = new T.Matrix3(), n = new T.Vector3(), c = new T.Color();
      const go = (o) => {
        if (skip && skip(o)) return;
        if (o.visible === false && !o.userData.forceExport) return;
        if (o.isMesh && !o.isInstancedMesh && o.material !== G.outlineMat && o.material.name !== 'Outline' && o.geometry.attributes.position) {
          const g = o.geometry, pa = g.attributes.position, na = g.attributes.normal, ca = g.attributes.color, uv = g.attributes.uv, ix = g.index, mt = Array.isArray(o.material) ? o.material[0] : o.material;
          m4.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(m4); const flip = m4.determinant() < 0;
          let glow = mt.type === 'MeshBasicMaterial' ? 1 : mt.emissive && mt.emissive.getHex() ? Math.min(1, mt.emissiveIntensity) : 0;
          const outline = o.children.some((k) => k.isMesh && k.material === G.outlineMat) || o.__outlined; const tex = avg(mt.map);
          const N = ix ? ix.count : pa.count, base = mt.color || new T.Color(1, 1, 1);
          const push = (i) => {
            v.fromBufferAttribute(pa, i).applyMatrix4(m4); if (na) n.fromBufferAttribute(na, i).applyMatrix3(nm).normalize(); else n.set(0, 1, 0);
            c.copy(base); if (ca && mt.vertexColors) c.multiply(new T.Color(ca.getX(i), ca.getY(i), ca.getZ(i)));
            if (tex && uv) { let U = uv.getX(i) % 1, V = uv.getY(i) % 1; if (U < 0) U++; if (V < 0) V++; const k = (Math.min(63, V * 64 | 0) * 64 + Math.min(63, U * 64 | 0)) * 4; c.multiply(new T.Color().setRGB(tex[k] / 255, tex[k + 1] / 255, tex[k + 2] / 255, T.SRGBColorSpace)); }
            const h = c.getHex(); out.push(v.x, v.y, -v.z, n.x, n.y, -n.z, h >> 16 & 255, h >> 8 & 255, h & 255, Math.round(glow * 127) | (outline ? 128 : 0));
          };
          for (let i = 0; i + 2 < N; i += 3) { const a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i + 1) : i + 1, d = ix ? ix.getX(i + 2) : i + 2;
            if (flip) { push(a); push(b); push(d); } else { push(a); push(d); push(b); } }   // mirrored z = mirrored winding
        }
        for (const k of o.children) if (!(k.isMesh && k.material === G.outlineMat)) go(k);
      };
      for (const r of roots) go(r); return out;
    }
    function writeModel(w, s, from = 0, to = s.length / 10, pick = null) {   // indexed + deduped
      const map = new Map(), vs = [], id = []; const tri = pick || null; const n = tri ? tri.length * 3 : to - from;
      for (let q = 0; q < n; q++) { const i = (tri ? tri[q / 3 | 0] * 3 + q % 3 : from + q) * 10;
        const k = `${Math.round(s[i] * 1000)},${Math.round(s[i + 1] * 1000)},${Math.round(s[i + 2] * 1000)},${Math.round(s[i + 3] * 60)},${Math.round(s[i + 4] * 60)},${Math.round(s[i + 5] * 60)},${s[i + 6]},${s[i + 7]},${s[i + 8]},${s[i + 9]}`;
        let j = map.get(k); if (j === undefined) { j = vs.length; vs.push(i); map.set(k, j); } id.push(j); }
      w.i32(vs.length); w.i32(id.length);
      for (const i of vs) { w.f(s[i]); w.f(s[i + 1]); w.f(s[i + 2]); w.i8(Math.round(s[i + 3] * 127)); w.i8(Math.round(s[i + 4] * 127)); w.i8(Math.round(s[i + 5] * 127)); w.i8(0); w.u8(s[i + 6]); w.u8(s[i + 7]); w.u8(s[i + 8]); w.u8(s[i + 9]); }
      if (vs.length < 65536) for (const j of id) w.u16(j); else for (const j of id) w.i32(j);
    }
    const local = (o) => { o.updateWorldMatrix(true, true); return new T.Matrix4().copy(o.matrixWorld).invert(); };
    const posOnly = (o) => { o.updateWorldMatrix(true, true); const v = new T.Vector3().setFromMatrixPosition(o.matrixWorld); return new T.Matrix4().makeTranslation(-v.x, -v.y, -v.z); };
    window.__maps = M.MAPS.map((m) => m.id);
    window.__exportMap = (id) => {
      const scene = new T.Scene();
      const origAdd = T.Object3D.prototype.add;   // the static baker throws the per-mesh outline flag away; keep a separate look at it below
      const info = M.MAPS.find((m) => m.id === id);
      M.loadMap(id, scene); scene.updateMatrixWorld(true);
      const w = new Out(); w.str('RICOMAP'); w.i32(2);
      w.str(info.id); w.str(info.name); w.str(info.blurb); w.vec(new T.Vector3(...info.spawn)); w.vec(new T.Vector3(...info.dummy));
      w.f(info.grav || 1); w.f(info.killY ?? -30);
      const sk = S.SKIES[info.sky] || S.SKIES.noon; w.col(sk.top); w.col(sk.horizon); w.col(sk.bottom); w.vec(new T.Vector3(...sk.sun.dir)); w.col(sk.sun.color); w.f(sk.sun.size); w.f(sk.sun.glow);
      w.f(info.fog ? info.fog[0] : 0); w.f(info.fog ? info.fog[1] : 0);
      // colliders, in the same order the web physics walks them
      const cols = P.colliders.filter((c) => c.map === id), idx = new Map(cols.map((c, i) => [c, i])); w.i32(cols.length); const seen = {};
      for (const c of cols) {
        for (const k in c.tags) seen[k] = (seen[k] || 0) + 1;
        w.u8(c.kind === 'box' ? 0 : c.kind === 'cyl' ? 1 : 2);
        if (c.kind === 'box') { w.f(c.min.x); w.f(c.min.y); w.f(-c.max.z); w.f(c.max.x); w.f(c.max.y); w.f(-c.min.z); }
        else if (c.kind === 'cyl') { w.f(c.c.x); w.f(-c.c.z); w.f(c.r); w.f(c.y0); w.f(c.y1); }
        else { w.vec(c.c); w.f(c.r); }
        const t = c.tags; w.u8((t.wallrun ? 1 : 0) | (t.lava ? 2 : 0) | (t.ice ? 4 : 0) | (t.skipGround ? 8 : 0) | (t.trigger ? 16 : 0) | (t.boostpad ? 32 : 0) | (t.skipRay ? 64 : 0));
        if (t.boostpad) { w.vec(t.boostpad.dir); w.f(t.boostpad.speed); }
      }
      // moving things
      const dyn = new Set(); const movers = W.movers;
      w.i32(movers.length); for (const m of movers) { dyn.add(m.obj);
        w.vec(m.origin); w.vec(m.travel); w.f(m.period); w.f(m.t); w.f(m.mass || 40); w.f(m.spring ?? 1.2); w.f(m.damp ?? 0.9);
        w.i32(m.cols.length); for (const c of m.cols) w.i32(idx.get(c)); }
      w.i32(W.trampolines.length); for (const t of W.trampolines) { dyn.add(t.vis); w.i32(idx.get(t.col)); w.vec(t.normal); w.f(t.launchSpeed); w.u8(t.dir ? 1 : 0); w.vec(t.dir || new T.Vector3()); w.f(t.blend); w.i32(t.mover ? movers.indexOf(t.mover) : -1); w.col(t.vis.material.color); }
      w.i32(W.rails.length); for (const r of W.rails) { w.i32(r.pts.length); for (const q of r.pts) w.vec(q); }
      w.i32(W.gates.length); for (const g of W.gates) { dyn.add(g.ring); dyn.add(g.inner); w.vec(g.pos); w.vec(g.n); w.f(g.r); w.f(g.dash ? g.dash.speed : 0); }
      w.i32(W.loops.length); for (const l of W.loops) { w.vec(l.entry); w.vec(l.exit); w.vec(l.forward); w.vec(l.lateral); w.f(l.radius); w.f(l.width); w.f(l.minSpeed); w.f(l.length); const s = l.curve.getSpacedPoints(384); w.i32(s.length); for (const q of s) w.vec(q); }
      w.i32(W.ringVaults.length); for (const v of W.ringVaults) { w.vec(v.pos); w.i32(v.n); }
      const bodies = W.bodies; w.i32(bodies.length); for (const o of bodies) { dyn.add(o.mesh); w.str(o.kind); w.i32(idx.get(o.col)); w.vec(o.pos); w.f(o.half.x); w.f(o.half.y); w.f(o.half.z); w.f(o.radius); w.f(o.mass); w.f(o.bounce); w.u8((o.floating ? 1 : 0) | (o.anchor ? 2 : 0) | (o.pullable ? 4 : 0) | (o.debris ? 8 : 0)); }
      // homing points that belong to the map
      const hs = W.homingTargets.filter((h) => h.kind === 'bounce' || h.kind === 'anchor'); w.i32(hs.length);
      for (const h of hs) { if (h.kind === 'bounce') dyn.add(h.ref); w.u8(h.kind === 'bounce' ? 0 : 1); w.vec(h.point(new T.Vector3())); w.f(h.range); w.f(h.bounceUp); w.f(h.arriveRadius); w.i32(h.col ? idx.get(h.col) : -1); w.i32(h.kind === 'anchor' ? bodies.indexOf(h.ref) : -1); }
      w.i32(B.towers.length); for (const t of B.towers) { w.col(t.color); const bl = [...t.blocks.values()].filter((q) => q.alive); w.i32(bl.length); for (const q of bl) w.i32(idx.get(q.col) ?? -1); }
      for (const q of B.blockMeshes) dyn.add(q);
      const districts = id === 'megamix' ? M.MEGAMIX_DISTRICTS : []; w.i32(districts.length); for (const d of districts) w.vec(d.isVector3 ? d : d.pos || new T.Vector3(d.x, d.y, d.z));
      // signs
      const signs = []; scene.traverse((o) => { if (o.isSprite && o.material.map && o.material.map.image && o.material.map.image.__text) signs.push(o); });
      w.i32(signs.length); for (const s of signs) { w.str(s.material.map.image.__text); const q = new T.Vector3().setFromMatrixPosition(s.matrixWorld); w.vec(q); w.f(s.scale.y); w.col(s.material.map.image.__fill || '#fff'); }
      // static geometry, split into 128 m chunks so Unity can frustum cull. Merged outline mesh => every toon (non-basic) tri gets one.
      const roots = scene.children.filter((o) => o.name.startsWith('map:')); const I = new T.Matrix4();
      const st = soup(roots, I, [], (o) => dyn.has(o));
      const lined = new Set(); for (const r of roots) r.traverse((o) => { if (o.isMesh && o.material === G.outlineMat && !dyn.has(o.parent)) { const a = o.geometry.attributes.position; o.updateWorldMatrix(true, false); const v = new T.Vector3(); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); lined.add(`${Math.round(v.x * 100)},${Math.round(v.y * 100)},${Math.round(v.z * -100)}`); } } });
      const chunks = new Map();
      for (let t = 0; t < st.length / 30; t++) { const o = t * 30; for (let k = 0; k < 3; k++) { const i = o + k * 10; if (lined.has(`${Math.round(st[i] * 100)},${Math.round(st[i + 1] * 100)},${Math.round(st[i + 2] * 100)}`)) st[i + 9] |= 128; }
        const cx = (st[o] + st[o + 10] + st[o + 20]) / 3, cz = (st[o + 2] + st[o + 12] + st[o + 22]) / 3, k = Math.floor(cx / 128) + "," + Math.floor(cz / 128); let l = chunks.get(k); if (!l) chunks.set(k, l = []); l.push(t); }
      w.i32(chunks.size); for (const l of chunks.values()) writeModel(w, st, 0, 0, l);
      // dynamic models, deduped by content
      const models = [], mk = new Map(); const model = (s) => { const k = s.length + ':' + s.map((x) => Math.round(x * 100)).join(','); let i = mk.get(k); if (i === undefined) { i = models.length; models.push(s); mk.set(k, i); } return i; };
      const trampVis = new Set(W.trampolines.map((t) => t.vis));
      const mi = movers.map((m) => model(soup([m.obj], posOnly(m.obj), [], (o) => trampVis.has(o)))), bi = bodies.map((o) => model(soup([o.mesh], posOnly(o.mesh), []))), hi = hs.map((h) => h.kind === 'bounce' ? model(soup([h.ref], posOnly(h.ref), [])) : -1);
      w.i32(models.length); for (const s of models) writeModel(w, s); for (const i of mi) w.i32(i); for (const i of bi) w.i32(i); for (const i of hi) w.i32(i);
      return { b64: w.b64(), tags: seen, tris: st.length / 30, cols: cols.length, chunks: chunks.size, towers: B.towers.length, signs: signs.length, models: models.length };
    };
    window.__exportFighters = async () => {
      const w = new Out(); w.i32(C.CHARS.length); const res = [];
      const figs = C.CHARS.map((c) => C.buildFigure(c)); await new Promise((r) => setTimeout(r, 3000));
      C.CHARS.forEach((c, i) => {
        for (const k of ['id', 'name', 'role', 'blurb', 'plus', 'minus', 'special']) w.str(c[k]);
        w.i32(c.jumps); w.i32(c.airDashes); for (const k of ['speed', 'grav', 'weight', 'punch', 'boost', 'boostRegen', 'dash']) w.f(c[k]);
        for (const k of ['body', 'accent', 'shoe', 'glove', 'extra']) w.col(c.colors[k]);
        const g = figs[i], r = g.userData.animRig; g.position.set(0, 0, 0); g.updateMatrixWorld(true);
        const joints = [r.arms[0], r.arms[1], r.legs[0], r.legs[1]], js = new Set(joints);
        const mark = (o) => o.traverse((q) => { if (q.isMesh && q.material !== G.outlineMat && !q.children.length) q.__outlined = !(q.material.emissiveIntensity > 0 && q.material.emissive.getHex()); }); mark(g);
        writeModel(w, soup([g], local(g), [], (o) => js.has(o))); let tris = 0;
        for (const j of joints) { w.vec(j.position); const s = soup([j], local(j), []); tris += s.length / 30; writeModel(w, s); }
        res.push(c.id + ':' + tris);
      });
      return { b64: w.b64(), info: res.join(' ') };
    };
    window.__exportGuns = async () => {
      const W2 = await import('/js/weapons.js'), PR = await import('/js/projectiles.js'); const w = new Out(); const ws = RICOCHET.weapons;
      const ammoOf = { blaster: 'BOLT', shotgun: 'PELLET', sniper: 'SNIPE', rocket: 'ROCKET', grapple: 'BOLT', bouncer: 'BOUNCE', boomerang: 'BOOMER', vortex: 'VORTEX', bomb: 'BOMB', clasher: 'CLASHER_BOLT', spindrive: 'SPINDRIVE', stinger: 'STING', swarm: 'SWARM', railmaker: 'SNIPE', portal: 'BOLT', flamer: 'FLAME', slugger: 'SLUG', magnum: 'MAG', sawblade: 'SAW', waveboard: 'WAVE', yanker: 'BOLT', bricklayer: 'BOLT', orb: 'ORB' };
      const cfgs = Object.keys(ammoOf); const num = (x, d) => x === undefined ? d : Number.isFinite(x) ? x : 1e9;
      w.i32(cfgs.length); for (const k of cfgs) { const c = PR[ammoOf[k]], q = W2.WEAPONS[k] || { name: 'HEAVY ORB', ammo: Infinity, cooldown: 1.2, color: c.color, recoil: [4, 7] };
        w.str(k); w.str(q.name); w.f(num(q.ammo, 1e9)); w.f(num(q.regen, 1)); w.f(q.cooldown); w.col(q.color); w.f(q.recoil ? q.recoil[0] : 0); w.f(q.recoil ? q.recoil[1] : 0); w.u8(q.auto ? 1 : 0);
        w.f(c.speed); w.f(c.gravity); w.f(c.radius); w.f(num(c.lifetime, 1e9)); w.f(num(c.maxBounces, 1e9)); w.f(c.restitution); w.f(c.damage); w.f(c.base); w.f(c.growth); w.f(num(c.knockbackScale, 1)); w.f(num(c.explode, 0)); w.f(num(c.bounceGain, 0)); w.f(num(c.maxSpeed, 0)); w.f(num(c.selfKick, 0)); w.col(c.color);
        w.u8((c.pierce ? 1 : 0) | (c.boomerang ? 2 : 0) | (c.vortex ? 4 : 0) | (c.fuse ? 8 : 0) | (c.canCatch ? 16 : 0) | (c.canReflect ? 32 : 0) | (c.canRide ? 64 : 0) | (c.fly ? 128 : 0)); w.f(num(c.rideSpeed, 0)); w.f(num(c.rideMax, 99)); w.f(num(c.steer, 2)); w.f(num(c.squash, 1));
        const m = ws.models[k]; if (m) { m.visible = true; m.updateWorldMatrix(true, true); writeModel(w, soup([m], local(m), [])); m.visible = false; } else writeModel(w, []); }
      return { b64: w.b64(), info: cfgs.length + ' guns' };
    };
    window.__exportStory = async () => {   // js/story-data.js is the single source of truth for the plot
      const S = await import('/js/story-data.js'), w = new Out(); w.i32(S.PREMISE.length); for (const t of S.PREMISE) w.str(t); w.str(S.ENDING);
      const cast = Object.entries(S.CAST); w.i32(cast.length); for (const [id, c] of cast) { for (const t of [id, c.rival, c.want, c.line, c.beef]) w.str(t); w.i32(c.arc.length); for (const t of c.arc) w.str(t); }
      const tapes = Object.entries(S.TAPES); w.i32(tapes.length); for (const [id, [who, text]] of tapes) { w.str(id); w.str(who); w.str(text); }
      return { b64: w.b64(), info: cast.length + ' fighters, ' + tapes.length + ' tapes' };
    };
  });
  const save = (f, s) => { const d = Buffer.from(s, 'base64'); fs.mkdirSync(path.dirname(path.join(OUT, f)), { recursive: true }); fs.writeFileSync(path.join(OUT, f), d); return (d.length / 1024).toFixed(0) + ' KB'; };
  if (!only || only[0] === 'cast') { let r = await p.evaluate(() => __exportFighters()); console.log('fighters', save('Fighters/fighters.bytes', r.b64), r.info); r = await p.evaluate(() => __exportGuns()); console.log('guns', save('Guns/guns.bytes', r.b64), r.info); r = await p.evaluate(() => __exportStory()); console.log('story', save('Story/story.bytes', r.b64), r.info); }
  if (process.argv[2] === 'cast') { await b.close(); return; }
  for (const id of only || await p.evaluate(() => __maps)) { const r = await p.evaluate((i) => __exportMap(i), id); console.log(id.padEnd(11), save('Maps/' + id + '.bytes', r.b64).padStart(8), 'tris', r.tris, 'cols', r.cols, 'chunks', r.chunks, 'towers', r.towers, 'signs', r.signs, JSON.stringify(r.tags)); }
  await b.close();
})();
