// One match: owns every fighter, bullet, ring, prop and rule. No MonoBehaviours here, so it also runs headless for testing.
using System;
using System.Collections.Generic;
using UnityEngine;

namespace Ricochet
{
    public enum Mode { Brawl, Team, Royale, Boss, Explore, Tutorial }
    public sealed class Ring { public Vector3 pos, vel; public bool loose; public float life = 1e9f, born; public Vault vault; }
    public sealed class Pickup { public Vector3 pos; public GunDef gun; public Blade blade; public bool medkit, cupcake; public float readyAt, until = 1e9f; }
    public sealed class Caption { public string who, text; public float secs; }

    public sealed class Match
    {
        public readonly SimWorld world; public readonly List<FighterDef> roster; public readonly List<GunDef> guns; public readonly Story story; public readonly Mode mode; public readonly int level; public readonly System.Random rng;
        public readonly Motor player = new Motor(); public readonly HandSim left, right; public readonly Arsenal arsenal; public readonly SkyDuel duel;
        public readonly List<Fighter> fighters = new List<Fighter>(); public readonly List<Projectile> shots = new List<Projectile>(); public readonly List<Ring> rings = new List<Ring>(); public readonly List<Pickup> pickups = new List<Pickup>(); public readonly Queue<Caption> captions = new Queue<Caption>();
        public float now, flatReach, overdrive, odUntil, zone = 1e9f; public bool flat, over, won; public HomingPoint reticle; public string bigText = "", subText = ""; public float bigUntil, startAt; public int teamKills, foeKills, goal; public Vector3 zoneCenter;
        public Vector3 tapePos; public bool tapeHere, tapeLit; public readonly List<Vector3> shards = new List<Vector3>(); public int shardsGot, shardTotal, step = -1;
        readonly List<Vector3> spots = new List<Vector3>(); readonly Dictionary<Fighter, float> respawnAt = new Dictionary<Fighter, float>(); float stopT, slowT, homeReady, lastHomeT, chainT, cakeT = 8, hum, zoneTick, run; HomingPoint lastHome; int chain; Vector3 lastPos;
        static readonly Color32 Gold = new Color32(255, 210, 31, 255), Teal = new Color32(77, 255, 210, 255), White = new Color32(255, 255, 255, 255), Red = new Color32(255, 83, 108, 255), Pink = new Color32(255, 122, 168, 255);

        public Match(SimWorld w, List<FighterDef> r, List<GunDef> g, Story s, Mode m, FighterDef me, int cpus, int lvl, int seed, Blade leftBlade)
        {
            world = w; roster = r; guns = g; story = s; mode = m; level = lvl; rng = new System.Random(seed); left = new HandSim(this, true) { blade = leftBlade }; right = new HandSim(this, false); arsenal = new Arsenal(this); duel = new SkyDuel(this);
            player.world = w; player.match = this; player.SetCharacter(me); player.label = "YOU"; player.pos = player.spawn = w.spawn; player.yaw = Look(w.spawn, w.dummySpawn); fighters.Add(player); player.onRespawn = () => { if (!over && mode != Mode.Explore && mode != Mode.Tutorial) { player.health = Mathf.Max(0, player.health - 35); Fx.Word(player.Center, "-35 FELL OFF", Red, 1); } player.yaw = Look(player.spawn, w.dummySpawn); };
            if (m == Mode.Explore || m == Mode.Tutorial || m == Mode.Boss) swords.AddRange(Blade.All); else { swords.Add(null); if (me.special == "sword") swords.Add(Blade.All[1]); if (leftBlade != null && !swords.Contains(leftBlade)) swords.Add(leftBlade); }
            left.blade = leftBlade ?? (swords.Count > 1 ? swords[1] : null);
            FindSpots(); arsenal.Reset(m == Mode.Explore || m == Mode.Tutorial || m == Mode.Boss); LayRings(); player.onEvent += OnEvent;
            int n = m == Mode.Explore ? 0 : m == Mode.Brawl || m == Mode.Boss || m == Mode.Tutorial ? 1 : Mathf.Max(3, cpus); goal = m == Mode.Brawl ? 5 : m == Mode.Team ? 15 : 0;
            var bag = new List<FighterDef>(r); bag.RemoveAll(d => d.id == me.id); string rival = s?.Get(me.id)?.rival;
            if (m == Mode.Boss) fighters.Add(new Boss(this, r.Find(d => d.id == "bastion") ?? me, w.dummySpawn + Vector3.up * 0.5f, lvl == 0 ? 500 : lvl == 1 ? 750 : 1000));
            else for (int i = 0; i < n; i++) { if (bag.Count == 0) bag.AddRange(r); int k = i == 0 && rival != null && rng.NextDouble() < 0.4 ? bag.FindIndex(d => d.id == rival) : rng.Next(bag.Count); if (k < 0) k = 0; var d = bag[k]; bag.RemoveAt(k); var b = new Bot(this, d, m == Mode.Team ? (i < (n - 1) / 2 ? 0 : 1) : i + 1, SpawnFor(i)) { passive = m == Mode.Tutorial }; b.gun = d.special == "shell" ? Gun("magnum") : Gun("blaster"); fighters.Add(b); }
            if (m != Mode.Explore && m != Mode.Tutorial) { string[] loot = { "shotgun", "sniper", "rocket", "bouncer", "boomerang", "vortex", "bomb", "clasher", "spindrive", "stinger", "swarm", "railmaker", "portal", "flamer", "slugger", "magnum", "sawblade", "waveboard", "yanker", "bricklayer" }; int want = m == Mode.Royale ? 16 : 9; for (int i = 0; i < want && i < spots.Count; i++) pickups.Add(new Pickup { pos = spots[(i * 7 + 3) % spots.Count] + Vector3.up * 0.9f, gun = Gun(loot[rng.Next(loot.Length)]) }); for (int i = 0; i < 4 && i < spots.Count; i++) pickups.Add(new Pickup { pos = spots[(i * 11 + 5) % spots.Count] + Vector3.up * 0.7f, medkit = true }); }
            if (swords.Count < Blade.All.Length)
            {   // swords lie around like guns do, and one is always right next to you
                pickups.Add(new Pickup { pos = NearMe(), blade = Blade.All[swords.Contains(Blade.All[1]) ? 5 : 1] }); int n2 = m == Mode.Royale ? 12 : 6; for (int i = 0; i < n2 && i < spots.Count; i++) pickups.Add(new Pickup { pos = spots[(i * 13 + 9) % spots.Count] + Vector3.up * 0.9f, blade = Blade.All[1 + (i + 1) % (Blade.All.Length - 1)] });
            }
            if (m == Mode.Royale) { zoneCenter = (w.spawn + w.dummySpawn) * 0.5f; zone = 150; } startAt = m == Mode.Explore || m == Mode.Tutorial ? 0 : 2.4f; lastPos = player.pos;
            PlaceTape(); Intro();
        }
        public readonly List<Blade> swords = new List<Blade>();   // what your left hand has found. null = fists, always there
        public void CycleSword(int d) { if (swords.Count < 2) { Fx.Word(left.pos + player.HeadFlat() * 0.5f, "GO FIND A SWORD", White, 0.5f); return; } Draw(swords[(swords.IndexOf(left.blade) + d + swords.Count) % swords.Count]); }
        void Draw(Blade b) { left.blade = b; Fx.Sound(b != null ? "clang" : "grab", left.pos, 0.5f); Fx.Haptic(true, 0.5f, 0.05f); Fx.Word(left.pos + player.HeadFlat() * 0.6f + Vector3.up * 0.2f, b != null ? b.name : "FISTS", b != null ? b.color : White, 0.5f); }
        Vector3 NearMe()
        {
            Vector3 f = (world.dummySpawn - world.spawn).Flat().Norm(), s = new Vector3(f.z, 0, -f.x); foreach (var o in new[] { f * 2.5f - s * 2, -s * 2.4f, s * 2.4f, f * 3.5f, -f * 2.4f }) { Vector3 at = world.spawn + o + Vector3.up * 1.4f; if (!world.phys.Overlap(at, 0.4f, SimWorld.SolidFilter, out _) && world.phys.Raycast(at, Vector3.down, 3, SimWorld.SolidFilter, out var c, out _) && !c.lava) return at - Vector3.up * 0.5f; } return world.spawn + Vector3.up * 0.9f;
        }

        // ---------------------------------------------------------------- ONE-PRESS BULLET MOVES: reflect, explode, ride, orbit
        float moveReady, trajReady;
        void TickMoves(ref InputFrame f)
        {
            if (!Live || !player.Alive) return; if (f.swordNext.Pressed) CycleSword(1); if (f.swordPrev.Pressed) CycleSword(-1);
            if (f.traj.Pressed && now > trajReady) { trajReady = now + 5; SlowMo(1.6f); Fx.Sound("orb", player.pos, 0.6f); Say("PICK A MOVE", flat ? "N REFLECT   L EXPLODE   J RIDE   U ORBIT" : "X REFLECT   GRIP+X EXPLODE   TRIGGER+X RIDE   GRIP+Y ORBIT", 1.2f); }
            int id = f.reflect.Pressed ? 0 : f.explode.Pressed ? 1 : f.ride.Pressed ? 2 : f.orbit.Pressed ? 3 : -1; if (id < 0) return; bool did = now >= moveReady && Move(id);
            if (did) { moveReady = now + (id == 0 ? 0.6f : 0.25f); f.xEaten = true; f.dash.Pressed = false; } else if (flat || id == 3) { Fx.Word(player.HeadWorld + player.HeadForward * 1.5f, "NO BULLETS", White, 0.5f); Fx.Sound("block", player.pos, 0.4f); }
        }
        public bool Move(int id)
        {
            Projectile best = null; float bs = 1e9f; Vector3 me = player.Center, look = player.HeadForward;
            foreach (var p in shots)
            {
                if (!p.Steerable) continue; Vector3 to = p.pos - me; float d = to.magnitude, s; if (id == 0) { float v = p.vel.magnitude; if (p.team == player.team || d > 14 || d > 4 && (v < 1 || -Vector3.Dot(p.vel, to) < 0.55f * v * d)) continue; s = d; }
                else { if (d > 30) continue; float a = Mathf.Acos(Mathf.Clamp(Vector3.Dot(look, to / Mathf.Max(d, 0.01f)), -1, 1)); if (a > 0.75f && d > 4) continue; s = a * 12 + d * 0.4f; } if (s < bs) { bs = s; best = p; }
            }
            if (best == null) return false; best.moves++; Fx.Haptic(true, 0.8f, 0.06f); Style(12, "redirect");
            switch (id)
            {
                case 0: { Fighter t = best.shooter != null && best.shooter.team != player.team && best.shooter.Alive ? best.shooter : AimTarget(player, best.pos, look, 60, -1); best.Throw((t != null ? (t.Center - best.pos).Norm() : look) * Mathf.Max(26, best.vel.magnitude * 1.2f), player); best.guide = t; Fx.Word(best.pos, "REFLECT!", new Color32(51, 204, 255, 255), 1); Fx.Sound("swat", best.pos, 1); break; }
                case 1: { best.owner = player; best.team = player.team; Explode(best, Mathf.Max(3.4f, best.cfg.explode)); best.Despawn(); break; }
                case 2: { best.MakeBoard(); best.pos = player.pos + Vector3.up * (player.Grounded ? best.Radius + 0.05f : -best.Radius); best.Throw(player.HeadFlat() * Mathf.Max(best.cfg.rideSpeed, player.vel.FlatLen()), player); player.RideNow(best); Fx.Word(best.pos, "RIDE!", new Color32(77, 255, 210, 255), 1); Style(10, "surf"); break; }
                default: { best.Throw(best.vel, player); best.orbitUntil = now + 6; Vector3 o = best.pos - me; best.orbitA = Mathf.Atan2(o.z, o.x); Fx.Word(best.pos, "ORBIT!", new Color32(159, 123, 255, 255), 1); Fx.Sound("homing", best.pos, 0.7f); break; }
            }
            return true;
        }
        static float Look(Vector3 a, Vector3 b) { Vector3 d = b - a; return Mathf.Atan2(d.x, d.z) * Mathf.Rad2Deg; }
        public GunDef Gun(string id) => guns.Find(g => g.id == id) ?? guns[0];
        public bool Live => now >= startAt && !over;
        public Vector3 LastSwing => right.vel.sqrMagnitude > left.vel.sqrMagnitude && right.lastSwing.sqrMagnitude > 0 ? right.lastSwing : left.lastSwing;

        // ---------------------------------------------------------------- the loop
        public void Tick(ref InputFrame f, float real)
        {
            real = Mathf.Min(real, 0.05f); float dt = real; if (stopT > 0) { stopT -= real; dt = real * 0.05f; } else if (slowT > 0) { slowT -= real; dt = real * 0.4f; } if (dt <= 0) return; now += dt; world.Tick(dt, now);
            if (!Live || !player.Alive) { bool a = f.jump.Held, d = f.dash.Held; f.move = Vector2.zero; f.jump = f.dash = f.homing = f.slide = default; f.left.trigger = f.right.trigger = default; if (!Live) f.left.grip = f.right.grip = default; }
            TickMoves(ref f); TickHoming(ref f); player.statMul = now < odUntil ? 1.25f : 1; player.fireBonus = now < odUntil ? 1.25f : 1; player.bonusDashes = now < odUntil ? 1 : 0;
            player.Simulate(ref f, dt, now); duel.Tick(f, dt); left.Tick(f.left, dt); right.Tick(f.right, dt); if (f.next.Pressed) arsenal.Cycle(1); if (f.prev.Pressed) arsenal.Cycle(-1); if (f.slot >= 0 && f.slot < arsenal.owned.Count) arsenal.Select(arsenal.owned[f.slot]); arsenal.Tick(right, dt);
            for (int i = 0; i < fighters.Count; i++) if (fighters[i] is Bot b) { if (Live) b.Tick(dt, now); else b.clock = now; }
            for (int i = 0; i < shots.Count; i++) shots[i].Tick(dt); shots.RemoveAll(p => p.state == ProjState.Dead); TickBodies(dt); TickRings(dt); TickPickups(); TickMomentum(); if (mode == Mode.Explore) TickTape(); else if (tapeHere) TickTape(); if (step >= 0) TickTutorial(f); TickRules(dt);
        }
        public void HitStop(float s) => stopT = Mathf.Max(stopT, s); public void SlowMo(float s) => slowT = Mathf.Max(slowT, s);
        public void Say(string big, string sub = "", float secs = 1.4f) { bigText = big; subText = sub; bigUntil = now + secs; }
        public void Talk(string who, string text, float secs = 0) => captions.Enqueue(new Caption { who = who, text = text, secs = secs > 0 ? secs : 1.6f + text.Length * 0.045f });
        public void Style(float n, string what) { if (now < odUntil || mode == Mode.Tutorial) return; overdrive += n * (player.def.id == "ace" ? 1.3f : 1); if (overdrive < 100) return; overdrive = 0; odUntil = now + 8; player.boost = 100; Fx.Word(player.Center + player.HeadFlat() * 2, "OVERDRIVE!", Pink, 2); Fx.Sound("overdrive", player.pos, 1); }

        public Projectile Spawn(GunDef g, Vector3 p, Vector3 v, Fighter from) { if (shots.Count > 220) shots[0].Despawn(); var s = new Projectile(this, g, p, v, from); shots.Add(s); return s; }
        public void Explode(Projectile p, float R)
        {
            Vector3 c = p.pos;
            foreach (var f in fighters)
            {
                if (!f.Alive) continue; Vector3 d = f.Center - c; float l = d.magnitude; if (l > R + f.radius * (f.isBoss ? 1 : 0)) continue; float k = Mathf.Clamp01(1 - l / R); d = l < 0.01f ? Vector3.up : d / l;
                if (f == p.owner) { float s = p.cfg.selfKick > 0 ? p.cfg.selfKick : 18, q = p.cfg.selfKick > 0 ? Mathf.Max(k, 0.55f) : k; f.Knockback(d * (s * q) + Vector3.up * (6 * q), 0); continue; } if (f.team == p.team) continue;
                f.TakeHit(new Hit(p.cfg.damage * (0.4f + 0.6f * k) * (1 + p.charge) * p.bonus, p.cfg.baseKb * (0.5f + 0.5f * k) + 4, p.cfg.growth * k, d, c, p.owner));
            }
            foreach (var b in world.bodies) { if (b.anchor || b.heldBy != null) continue; Vector3 d = b.pos - c; float l = d.magnitude; if (l < R) b.vel += d.Norm() * (14 * (1 - l / R) / Mathf.Max(1, b.mass / 5)); }
            foreach (var t in world.towers) for (int i = t.blocks.Count - 1; i >= 0; i--) { var b = t.blocks[i]; if (Vector3.Distance(b.col.Center, c) < R + 0.6f && world.BreakBlock(b, 26)) BlockBroke(b.col); }
            Fx.Word(c, "BOOM!", new Color32(255, 106, 26, 255), 1.6f); Fx.Sound("pop", c, 1);
        }
        public Action<Col> onBlockBroke; public void BlockBroke(Col c) { onBlockBroke?.Invoke(c); Fx.Sound("pop", c.Center, 0.4f); }

        public Fighter AimTarget(Fighter me, Vector3 o, Vector3 d, float range, float minDot, bool sight = false)
        {
            Fighter best = null; float bs = -9; foreach (var f in fighters) { if (f == me || f.team == me.team || !f.Alive) continue; Vector3 to = f.Center - o; float l = to.magnitude; if (l > range || l < 0.5f) continue; to /= l; float dot = Vector3.Dot(to, d); if (dot < minDot) continue; float s = dot - l / range * 0.3f; if (s > bs && (!sight || !world.phys.Raycast(o, to, l - 0.9f - f.radius, c => c.projectile == null && c.body == null && !c.trigger && c.pad == null, 0.35f))) { bs = s; best = f; } } return best;
        }
        public Vector3 AimAssist(Vector3 o, Vector3 d, float deg, int team) { float ba = deg * Mathf.Deg2Rad; Vector3 best = Vector3.zero; foreach (var f in fighters) { if (f.team == team || !f.Alive) continue; Vector3 to = (f.Center - o).Norm(); float a = Mathf.Acos(Mathf.Clamp(Vector3.Dot(d, to), -1, 1)); if (a < ba) { ba = a; best = to; } } return best == Vector3.zero ? d : Vector3.Lerp(d, best, 0.7f).Norm(); }

        // ---------------------------------------------------------------- homing attack: the green reticle
        void TickHoming(ref InputFrame f)
        {
            reticle = null; if (!player.Alive || player.state == MoveState.Homing || player.state == MoveState.Loop || duel.Active) return; Vector3 o = player.HeadWorld, fwd = player.HeadForward; float best = 1e9f, cone = 28 * Mathf.Deg2Rad;
            for (int i = 0; i < world.homing.Count; i++) Try(world.homing[i], o, fwd, cone, ref best);
            foreach (var x in fighters) if (x != player && x.team != player.team && x.Alive) { if (!foePoints.TryGetValue(x, out var h)) foePoints[x] = h = new HomingPoint { kind = TargetKind.Opponent, fighter = x, bounceUp = 6, arriveRadius = 0.6f + x.radius }; Try(h, o, fwd, cone, ref best); }
            if (f.homing.Pressed && reticle != null && now > homeReady && player.BeginHoming(reticle)) { lastHome = reticle; lastHomeT = now; homeReady = now + (reticle.kind == TargetKind.Opponent ? 1.35f : 0.45f); Fx.Sound("homing", player.pos, 0.8f); }
        }
        readonly Dictionary<Fighter, HomingPoint> foePoints = new Dictionary<Fighter, HomingPoint>();
        void Try(HomingPoint h, Vector3 o, Vector3 fwd, float cone, ref float best)
        {
            if (h.Dead || (h == lastHome && now - lastHomeT < 1.05f) || (player.surfing && h.projectile != null && h.projectile == player.board)) return; bool foe = h.kind == TargetKind.Opponent; Vector3 to = h.Point() - o; float d = to.magnitude, range = foe ? Mathf.Min(h.range, 18) : h.range; if (d < (foe ? 3.5f : 1.5f) || d > range) return;
            float a = Mathf.Acos(Mathf.Clamp(Vector3.Dot(fwd, to / d), -1, 1)); if (a > cone) return; float s = a / cone + d / range * 0.6f; if (s >= best || world.phys.Raycast(o, to / d, d - 1 - (foe ? h.fighter.radius : 0), c => c != h.col && c.projectile == null && !c.trigger, 0.5f)) return; best = s; reticle = h;
        }

        // ---------------------------------------------------------------- momentum hurts people
        float ramT; void TickMomentum()
        {
            float spd = player.vel.magnitude; if (spd < 17 || now < ramT || duel.Active || !player.Alive) return;
            foreach (var f in fighters) if (f.team != player.team && f.Alive && Vector3.Distance(f.Center, player.Center) < 1.3f + f.radius && Vector3.Dot(player.vel, f.Center - player.Center) > 0) { ramT = now + 0.5f; if (f.TakeHit(new Hit(Mathf.Min(16, spd * 0.45f), spd * 0.55f, 8, player.vel.Norm() + Vector3.up * 0.3f, f.Center, player, true))) { Fx.Word(f.Center, "RAM!", Gold, 1.4f); Style(12, "ram"); HitStop(0.05f); } return; }
        }
        public Action<float> onPound;
        void OnEvent(string e)
        {
            bool big = player.def.special == "stomp";   // the heavy two hit the floor harder than you do
            if (e == "stomp" || e == "slam" && player.vel.magnitude > 0) { Fx.Sound("pop", player.pos, 1); foreach (var f in fighters) if (e == "stomp" && f.team != player.team && f.Alive && Vector3.Distance(f.pos, player.pos) < (big ? 5.5f : 4) + (f.isBoss ? f.radius : 0)) { f.TakeHit(new Hit(big ? 8 : 6, 0, 0, Vector3.up, f.Center, player, true) { kbScale = 0 }); f.Stun(big ? 0.9f : 0.6f); } if (e == "stomp") { Fx.Word(player.pos + Vector3.up * 0.3f, "POUND!", Gold, big ? 1.5f : 1.1f); onPound?.Invoke(big ? 5.5f : 4); } }
            if (e == "tornado") foreach (var f in fighters) if (f.team != player.team && f.Alive && Vector3.Distance(f.pos, player.pos) < 3.4f) f.TakeHit(new Hit(8, 12, 8, (f.pos - player.pos).Norm() + Vector3.up, f.Center, player, true));
            if (e == "slide") foreach (var f in fighters) if (f.team != player.team && f.Alive && Vector3.Distance(f.pos, player.pos) < 2.2f) f.TakeHit(new Hit(5, 9, 6, player.vel.Norm() + Vector3.up, f.pos, player, true));
            if (e == "wallrun" || e == "grind" || e == "airjump" || e == "gate") Style(3, e); if (step >= 0) lastEvent = e;
        }

        // ---------------------------------------------------------------- hits, KOs, rules
        public void OnHit(Fighter f, Hit h)
        {
            duel.OnHit(f, h); if (h.damage <= 0) return; bool me = f == player; int n = me ? Mathf.Min(f.rings, Mathf.Min(20, Mathf.Max(1, Mathf.RoundToInt(f.lastDamage / 2)))) : f.isBoss ? 0 : Mathf.Min(h.melee ? 5 : h.source == player ? 3 : 2, Mathf.RoundToInt(f.lastDamage / 3));   // chip damage must not feed the victim
            if (me) { f.rings -= n; chain = 0; Fx.Haptic(true, 0.8f, 0.1f); Fx.Haptic(false, 0.8f, 0.1f); }
            for (int i = 0; i < n && rings.Count < 700; i++) { float a = i * Mathf.PI * 2 / n + (float)rng.NextDouble() * 0.4f; rings.Add(new Ring { pos = f.Center, vel = new Vector3(Mathf.Cos(a) * 6, 7 + (float)rng.NextDouble() * 3, Mathf.Sin(a) * 6), loose = true, life = 5, born = now }); } if (n > 0) Fx.Sound("ringloss", f.pos, 0.6f);
        }
        public void Fell(Bot b) { if (b.lastHitBy == null || now - b.lastHitAt > 6) { b.falls++; b.health -= 35; } else b.health = 0; if (b.health > 0) b.Respawn2(SpawnFor(rng.Next(99))); }
        void TickRules(float dt)
        {
            if (over) return; if (now < startAt) { int c = Mathf.CeilToInt(startAt - now); bigText = c > 2 ? "READY?" : c.ToString(); subText = mode == Mode.Royale ? "LAST ONE STANDING" : mode == Mode.Boss ? "HE WARNS YOU BEFORE EVERY ATTACK" : mode == Mode.Team ? "FIRST TEAM TO " + goal : "FIRST TO " + goal; bigUntil = startAt + 0.01f; if (now + dt >= startAt) Say("BREAK IT!", "", 0.9f); return; }
            foreach (var f in fighters)
            {
                if (f.eliminated) continue;
                if (f.health <= 0 && !respawnAt.ContainsKey(f))
                {
                    respawnAt[f] = now + (f == player ? 2.2f : 1.8f); var k = now - f.lastHitAt < 8 ? f.lastHitBy : null; if (k != null) k.kos++; if (f.team == player.team) foeKills++; else if (k != null && k.team == player.team || mode != Mode.Team) { if (k == null || k.team == player.team) teamKills++; } Fx.Word(f.Center + Vector3.up, "K.O.!", Gold, 2); Fx.Sound("ringout", f.pos, 1); for (int i = 0; i < 6; i++) Fx.Word(f.Center, null, f.def.body, 1.4f); if (f == player) { arsenal.Clear(); left.Drop(); right.Drop(); player.Float(); Say("K.O.", k != null ? "BY " + k.label : "GRAVITY WINS", 2); } else if (k == player) { HitStop(0.12f); player.Heal(20); Say("K.O.!", f.label, 1.2f); }
                    if (mode == Mode.Royale || mode == Mode.Boss) { f.eliminated = true; if (f == player) End(false); else { int alive = fighters.FindAll(x => x.Alive && x != player).Count; if (alive == 0) End(true); else if (k != player) Say("", f.label + " IS OUT · " + (alive + 1) + " LEFT", 1.5f); } if (over) return; }
                    else if (mode == Mode.Brawl) { if (player.kos >= goal || teamKills >= goal) End(true); else if (foeKills >= goal) End(false); } else if (mode == Mode.Team) { if (teamKills >= goal) End(true); else if (foeKills >= goal) End(false); } if (over) return;
                }
                if (respawnAt.TryGetValue(f, out float t) && now > t) { respawnAt.Remove(f); f.health = f.maxHealth; f.lastHitBy = null; if (f is Bot b) { b.Respawn(SpawnFor(rng.Next(99))); if (mode != Mode.Tutorial) b.gun = pickups.Count > 0 && rng.NextDouble() < 0.4 ? Gun(pickups[rng.Next(pickups.Count)].gun?.id ?? "blaster") : b.def.special == "shell" ? Gun("magnum") : Gun("blaster"); } else { player.Teleport(mode == Mode.Team || mode == Mode.Brawl ? SpawnFor(rng.Next(99)) : player.spawn, player.yaw); } }
            }
            if (mode == Mode.Royale) { zone = Mathf.Max(14, zone - dt * 1.05f); if (now > zoneTick) { zoneTick = now + 0.5f; foreach (var f in fighters) if (f.Alive && (f.pos - zoneCenter).Flat().magnitude > zone) { f.health = Mathf.Max(0, f.health - 3); if (f == player) Fx.Word(player.Center + player.HeadFlat() * 2, "GET IN THE RING!", Red, 0.7f); } } }
        }
        void End(bool win) { over = true; won = win; Say(win ? "YOU WIN!" : "YOU LOSE!", win ? "MENU FOR ANOTHER" : "EMBARRASSING. AGAIN?", 1e6f); Fx.Sound(win ? "overdrive" : "ringout", player.pos, 1); }
        public Fighter PickTarget(Bot b) { Fighter best = null; float bd = 1e9f; foreach (var f in fighters) { if (f == b || f.team == b.team || !f.Alive) continue; float d = Vector3.Distance(f.pos, b.pos) * (f == b.lastHitBy ? 0.6f : 1) * (f == b.target ? 0.8f : 1); if (story != null && f.def != null && story.Rivals(f.def.id, b.def.id)) d *= 0.7f; if (d < bd) { bd = d; best = f; } } return best; }

        // ---------------------------------------------------------------- places to stand
        void FindSpots()
        {
            var cols = new List<Col>(world.phys.colliders); Vector3 mid = (world.spawn + world.dummySpawn) * 0.5f; var pool = new List<Vector3>();
            foreach (var c in cols)
            {
                if (c.lava || c.trigger || c.pad != null || c.tramp != null || c.body != null || c.projectile != null || c.dynamic || c.kind == ColKind.Sphere) continue; float w, d, top; Vector3 o = c.Center; if (c.kind == ColKind.Box) { w = c.max.x - c.min.x; d = c.max.z - c.min.z; top = c.max.y; } else { w = d = c.r * 1.5f; top = c.y1; } if (w < 2.4f || d < 2.4f) continue; int n = Mathf.Clamp((int)(w * d / 160), 1, 24);
                for (int i = 0; i < n; i++) { Vector3 p = new Vector3(o.x + (n == 1 ? 0 : ((float)rng.NextDouble() - 0.5f) * (w - 1.6f)), top, o.z + (n == 1 ? 0 : ((float)rng.NextDouble() - 0.5f) * (d - 1.6f))); if ((p - mid).Flat().magnitude < 160 && p.y > world.killY + 6 && p.y < Mathf.Max(world.spawn.y, world.dummySpawn.y) + 60) pool.Add(p); }
            }
            for (int i = pool.Count - 1; i > 0; i--) { int j = rng.Next(i + 1); (pool[i], pool[j]) = (pool[j], pool[i]); } for (int gap = 9; gap >= 5 && spots.Count < 24; gap -= 2) foreach (var p in pool) { if (spots.Count >= 90) break; if (spots.Exists(s => (s - p).sqrMagnitude < gap * gap)) continue; if (!world.phys.Overlap(p + Vector3.up * 0.95f, 0.7f, SimWorld.SolidFilter, out _) && !world.phys.Overlap(p + Vector3.up * 0.2f, 0.15f, c => c.lava, out _)) spots.Add(p); }
        }
        public IReadOnlyList<Vector3> Spots => spots;
        Vector3 SpawnFor(int i) { if (mode == Mode.Brawl || mode == Mode.Tutorial || spots.Count < 4) return i == 0 || spots.Count < 4 ? world.dummySpawn + Vector3.up * 0.2f : Far(i); return Far(i); }
        Vector3 Far(int i) { Vector3 best = world.dummySpawn; float bs = -1; for (int k = 0; k < 16; k++) { Vector3 p = spots[(i * 5 + rng.Next(spots.Count)) % spots.Count]; float d = 99; foreach (var f in fighters) if (f.Alive) d = Mathf.Min(d, Vector3.Distance(f.pos, p)); d = 60 - Mathf.Abs(d - 28); if (d < 0) d = 0;   // close enough to find a fight, far enough to breathe
            if (mode == Mode.Royale && now > 1 && (p - zoneCenter).Flat().magnitude > zone * 0.8f) d = 0; if (d > bs) { bs = d; best = p; } } return best + Vector3.up * 0.3f; }
        public bool SpotNear(Vector3 goal, Vector3 from, float range, out Vector3 best) { float bd = Vector3.Distance(goal, from) * 0.85f; best = default; bool ok = false; foreach (var s in spots) { float a = Vector3.Distance(s, from); if (a > range || a < 4) continue; float d = Vector3.Distance(s, goal); if (d < bd) { bd = d; best = s; ok = true; } } return ok; }

        // ---------------------------------------------------------------- rings, banks, pickups
        void LayRings()
        {
            Vector3 up = Vector3.up * 1.15f; foreach (var p in world.pads) Line(p.pos + up + p.dir * 3, p.dir, 9, 2.2f); foreach (var r in world.rails) for (float s = 3; s < r.len - 2 && rings.Count < 480; s += 3.2f) rings.Add(new Ring { pos = SimWorld.RailPoint(r, s) + Vector3.up * 1.3f }); foreach (var v in world.vaults) FillVault(v);
            Vector3 d = (world.dummySpawn - world.spawn).Flat(); if (d.magnitude > 2) { d = d.Norm(); Vector3 side = new Vector3(-d.z, 0, d.x) * 2.2f; Line(world.spawn + up + side + d * 2, d, 8, 2); Line(world.spawn + up - side + d * 2, d, 8, 2); }
        }
        void Line(Vector3 a, Vector3 d, int n, float gap) { int max = world.phys.Raycast(a, d, n * gap, SimWorld.SolidFilter, out _, out float dist) ? Mathf.FloorToInt((dist - 0.6f) / gap) : n; for (int i = 0; i < max; i++) rings.Add(new Ring { pos = a + d * (i * gap) }); }
        void FillVault(Vault v) { for (int i = 0; i < v.n; i++) { float a = i * 2.39996f, r = 0.35f * Mathf.Sqrt(i); rings.Add(new Ring { pos = v.pos + new Vector3(Mathf.Cos(a) * r, 0.5f + i % 3 * 0.55f, Mathf.Sin(a) * r), vault = v }); } v.count = v.n; v.next = 0; }
        bool VaultOk(Fighter f, Vault v) { if (!f.vaultSeen.TryGetValue(v, out float t) || now > t + 44) { f.vaultSeen[v] = now; return true; } return now <= t + 4; }
        static int Heals(Fighter f) => f.health < f.maxHealth * 0.35f ? 3 : f.health > f.maxHealth * 0.8f ? 1 : 2;
        void TickRings(float dt)
        {
            Vector3 c = player.Center; float reach = 1.25f + Mathf.Min(1, player.vel.FlatLen() / 30) * 0.6f; if (player.def.special == "treasure") reach *= 2.6f; reach *= reach * 1.4f; if (now > chainT) chain = 0;
            for (int i = rings.Count - 1; i >= 0; i--)
            {
                var r = rings[i]; if (r.loose) { r.life -= dt; r.vel.y -= 22 * dt; r.pos += r.vel * dt; if (r.life <= 0 || r.pos.y < world.killY - 10) { rings.RemoveAt(i); continue; } if (world.phys.Overlap(r.pos, 0.3f, SimWorld.SolidFilter, out _)) { r.pos -= r.vel * dt; r.vel = new Vector3(r.vel.x * 0.7f, Mathf.Abs(r.vel.y) * 0.6f, r.vel.z * 0.7f); } if (now - r.born < 0.35f) continue; }
                Fighter who = null; if (player.Alive && (r.pos - c).sqrMagnitude < reach) who = player; else if (r.loose || r.vault != null) foreach (var f in fighters) if (f != player && f.Alive && !f.isBoss && (r.pos - f.Center).sqrMagnitude < 2.2f) { who = f; break; }
                if (who == null || (r.vault != null && !VaultOk(who, r.vault))) continue; if (r.vault != null && --r.vault.count <= 0) r.vault.next = now + 30; rings.RemoveAt(i); who.Heal(r.loose && who != player ? 1 : Heals(who)); if (who != player) continue; player.rings++; player.AddBoost(6); chain++; chainT = now + 0.9f; Fx.Sound("ring", c, 0.5f); if (chain % 10 == 0) Fx.Word(c + Vector3.up + player.HeadFlat(), player.rings + " RINGS", Gold, 0.8f);
            }
            foreach (var v in world.vaults) if (v.count <= 0 && v.next > 0 && now > v.next) FillVault(v);
        }
        public bool NearestLoot(Vector3 p, float max, out Vector3 at) { at = default; float bd = max * max; bool ok = false; foreach (var r in rings) if (r.loose || r.vault != null) { float d = (r.pos - p).sqrMagnitude; if (d < bd) { bd = d; at = r.pos; ok = true; } } foreach (var k in pickups) if (k.medkit && now > k.readyAt) { float d = (k.pos - p).sqrMagnitude; if (d < bd) { bd = d; at = k.pos; ok = true; } } return ok; }
        void TickPickups()
        {
            if (player.def.special == "bean" && now > cakeT) { cakeT = now + 18; for (int i = 0; i < 8; i++) { float a = (float)rng.NextDouble() * 6.283f, r = 7 + (float)rng.NextDouble() * 7; Vector3 at = player.pos + new Vector3(Mathf.Cos(a) * r, 3, Mathf.Sin(a) * r); if (!world.phys.Raycast(at, Vector3.down, 12, SimWorld.SolidFilter, out var c, out float d) || c.lava) continue; at.y += 0.5f - d; pickups.Add(new Pickup { pos = at, cupcake = true, until = now + 15 }); Fx.Word(at + Vector3.up, "CUPCAKE!", Pink, 1); break; } }
            for (int i = pickups.Count - 1; i >= 0; i--)
            {
                var k = pickups[i]; if (now > k.until) { pickups.RemoveAt(i); continue; } if (now < k.readyAt) continue;
                foreach (var f in fighters)
                {
                    if (!f.Alive || f.isBoss || Vector3.Distance(f.Center, k.pos) > (f == player ? 1.7f : 1.3f)) continue;
                    if (k.blade != null) { if (f != player || swords.Contains(k.blade)) continue; swords.Add(k.blade); Draw(k.blade); Say(k.blade.name, swords.Count > 3 ? flat ? "B = SWAP SWORDS" : "LEFT GRIP + RIGHT STICK UP/DOWN = SWAP" : "JUST SWING IT. NO BUTTON", 1.6f); k.readyAt = now + 12; break; } if (k.cupcake) { if (f != player) continue; player.Heal(25); player.boost = 100; Fx.Word(k.pos, "NOM! +25", Pink, 1.4f); Fx.Sound("overdrive", k.pos, 0.6f); pickups.RemoveAt(i); break; }
                    if (k.medkit) { if (f.health >= f.maxHealth) continue; f.Heal(40); k.readyAt = now + 20; Fx.Word(k.pos, "+40", new Color32(102, 255, 130, 255), 1); Fx.Sound("catch", k.pos, 0.8f); break; }
                    if (f == player) { arsenal.Give(k.gun.id); Fx.Word(k.pos, k.gun.name + "!", k.gun.color, 1.1f); Fx.Haptic(false, 0.8f, 0.1f); } else ((Bot)f).gun = k.gun.damage > 0 && k.gun.id != "portal" && k.gun.id != "railmaker" && k.gun.id != "bricklayer" && k.gun.id != "waveboard" && k.gun.id != "yanker" ? k.gun : ((Bot)f).gun; k.readyAt = now + 12; Fx.Sound("grab", k.pos, 0.7f); break;
                }
            }
        }

        // ---------------------------------------------------------------- props
        void TickBodies(float dt)
        {
            foreach (var b in world.bodies)
            {
                if (b.anchor && b.floating && b.vel == Vector3.zero && b.heldBy == null) { continue; } Vector3 was = b.pos;
                if (b.heldBy != null) b.vel = ((b.target - b.pos) / Mathf.Max(dt, 0.005f)).ClampLen(30);
                else { if (b.floating) { if (now - b.lastRelease > 4) b.vel += (b.home + Vector3.up * (Mathf.Sin(now * 1.2f + b.seed) * 0.15f) - b.pos) * (0.4f * dt); b.vel *= Mathf.Max(0, 1 - 1.2f * dt); } else { b.vel.y -= SimWorld.Gravity * world.grav * dt; b.vel *= Mathf.Max(0, 1 - 0.1f * dt); } float sp = b.spin.magnitude; if (sp > 0.01f) b.rot = Quaternion.AngleAxis(sp * dt * Mathf.Rad2Deg, b.spin / sp) * b.rot; b.spin *= Mathf.Max(0, 1 - 1.5f * dt); }
                b.pos += b.vel * dt; touch.Clear(); b.pos = world.phys.Resolve(b.pos, b.radius, c => c != b.col && c.projectile == null && !c.trigger, touch);
                foreach (var t in touch) { float vn = Vector3.Dot(b.vel, t.n); if (t.col.tramp != null) { if (b.vel.y <= 0.5f) b.vel = world.TrampolineLaunch(t.col.tramp, b.vel, false); continue; } if (vn < 0) { b.vel -= t.n * (vn * (1 + b.bounce)); if (t.n.y > 0.6f) { b.vel.x *= 0.96f; b.vel.z *= 0.96f; } if (now - b.thrownTime < 2 && vn < -6) { if (t.col.block != null && world.BreakBlock(t.col.block, 30)) BlockBroke(t.col); Fx.Sound("punch", b.pos, 0.4f); } } }
                if (now - b.thrownTime < 2 && b.vel.magnitude > 6) foreach (var f in fighters) { if (f.team == b.thrownTeam || !f.Alive || SimPhysics.CapsuleDist(f.pos, f.radius, f.height, b.pos) > b.radius) continue; float s = b.vel.magnitude; f.TakeHit(new Hit(b.debris ? Mathf.Min(20, 8 + s * 0.52f) : 0.6f * s, 5, 8, b.vel.Norm(), b.pos, b.thrower)); b.vel *= -0.3f; b.thrownTime = -99; Fx.Word(b.pos, "BONK!", Gold, 1.1f); break; }
                if (b.pos.y < world.killY) { b.pos = b.home; b.vel = Vector3.zero; } world.phys.Translate(b.col, b.pos - was, dt);
            }
        }
        readonly List<Contact> touch = new List<Contact>(16);

        // ---------------------------------------------------------------- story, tapes, tutorial
        void Intro()
        {
            if (story == null) return; if (mode == Mode.Tutorial) { step = 0; Talk("OVERCLOCK", "First day? Great. Nobody has ever died in the tutorial. On paper."); return; } if (mode == Mode.Explore) { Talk("OVERCLOCK", "Something is hidden here. Find 5 shards and I will light it up. I did not say that."); return; } if (mode == Mode.Boss) { Talk("OVERCLOCK", "I built this place to keep you moving. So MOVE."); return; }
            var me = player.def; var mine = story.Get(me.id); foreach (var f in fighters) if (f != player && mine != null && story.Rivals(me.id, f.def.id)) { var t = story.Get(f.def.id); Talk(f.def.name, t.rival == me.id ? t.beef : t.line); Talk(me.name, mine.rival == f.def.id ? mine.beef : mine.line); return; } if (mine != null) Talk(me.name, mine.line);
        }
        void PlaceTape()
        {
            if (story == null || mode == Mode.Tutorial || mode == Mode.Boss || story.TapeFor(world.id) == null || spots.Count == 0 || (mode != Mode.Explore && story.found.Contains(world.id))) return; var by = new List<Vector3>(spots); by.Sort((a, b) => Far2(b).CompareTo(Far2(a))); tapePos = by[0] + Vector3.up * 1.2f; tapeHere = true; if (mode != Mode.Explore) return; int n = Mathf.Min(5, by.Count - 1), gap = Mathf.Max(1, (by.Count - 1) / 5); for (int i = 0; i < n; i++) shards.Add(by[1 + i * gap] + Vector3.up * 1.2f); shardTotal = shards.Count;
        }
        float Far2(Vector3 p) => (p - world.spawn).Flat().magnitude + Mathf.Max(0, p.y - world.spawn.y) * 1.6f;
        void TickTape()
        {
            Vector3 c = player.Center; for (int i = shards.Count - 1; i >= 0; i--) if (Vector3.Distance(shards[i], c) < 1.9f) { shardsGot++; Fx.Word(shards[i], "SHARD " + shardsGot + "/" + shardTotal, Teal, 1.2f); Fx.Sound("ring", c, 0.9f); player.AddBoost(40); shards.RemoveAt(i); if (shards.Count == 0) { tapeLit = true; Talk("OVERCLOCK", "Fine. Look for the yellow light."); } }
            if (!tapeHere) return; float d = Vector3.Distance(tapePos, c); if (d < 30 && now > hum) { hum = now + 0.25f + d * 0.06f; Fx.Sound("ui", tapePos, 0.5f); } if (d > 2) return; tapeHere = false; tapeLit = false; bool fresh = story.found.Add(world.id); story.save?.Invoke(); var t = story.TapeFor(world.id); captions.Clear(); Talk(t.who, t.text, 6 + t.text.Length * 0.03f); Fx.Word(tapePos, "TAPE " + story.found.Count + "/" + story.tapes.Count, Gold, 1.6f); Fx.Sound("overdrive", c, 0.8f); player.Heal(100); if (fresh && (story.found.Count == 6 || story.found.Count == 14)) Talk("STORY LOG", "New chapter unlocked for every fighter."); if (fresh && story.found.Count == story.tapes.Count) Talk("THE END?", story.ending, 14);
        }
        public string ExploreStatus() { string s = "SHARDS " + shardsGot + "/" + shardTotal + "   TAPES " + (story?.found.Count ?? 0) + "/22   "; if (!tapeHere) return s + "TAPE FOUND"; float d = Vector3.Distance(tapePos, player.pos); return s + (d < 15 ? "RIGHT THERE" : d < 35 ? "HOT" : d < 70 ? "WARM" : "COLD"); }
        string lastEvent = "";
        public static readonly string[][] Steps = {
            new[] { "MOVE", "Left stick. Walk it off.", "WASD to run, mouse to look." }, new[] { "JUMP", "A to jump. Again in the air.", "SPACE. Again in the air." }, new[] { "DASH", "Push the left stick IN. Hold it to BOOST.", "Hold SHIFT to BOOST. Tap it to dash." }, new[] { "SLIDE", "Click the right stick while running.", "C while running." }, new[] { "GROUND POUND", "Jump, then click the right stick.", "Jump, then C in the air." }, new[] { "GRAPPLE", "Point the grapple high, hold right trigger, let go to fling.", "Hold left click on something high." }, new[] { "HOMING", "Look at the green marker, press B.", "Look at the green marker, press Q." }, new[] { "HIT HIM", "Swing your left hand at the orange idiot. For real. Swing.", "Right click swings the sword. B swaps swords." }, new[] { "SURF", "Fire the WAVEBOARD. You're riding a bullet. Look up to climb.", "Left click. Look up to climb." } };
        void TickTutorial(in InputFrame f)
        {
            run += Mathf.Min(1, Vector3.Distance(player.pos, lastPos)); lastPos = player.pos; string e = lastEvent; lastEvent = ""; var t = Steps[step]; subText = (step + 1) + "/" + Steps.Length + "  " + (flat ? t[2] : t[1]); bigText = t[0]; bigUntil = now + 1;
            bool ok = step == 0 ? run > 12 : step == 1 ? e == "airjump" : step == 2 ? e == "boost" : step == 3 ? e == "slide" : step == 4 ? e == "stomp" : step == 5 ? e == "grapple" : step == 6 ? e == "hominghit" || e == "homing" : step == 7 ? e == "landed" : e == "surf" || player.surfing; if (!ok) return; Fx.Word(player.Center + player.HeadFlat() * 2 + Vector3.up * 0.4f, "NICE!", new Color32(77, 255, 102, 255), 1.2f); Fx.Sound("ring", player.pos, 1); step++; if (step == 5) arsenal.Select(Gun("grapple")); if (step == 8) arsenal.Select(Gun("waveboard")); if (step < Steps.Length) return; step = -1; over = true; won = true; Say("DONE!", "YOU ARE QUALIFIED TO BE HIT BY STRANGERS", 1e6f);
        }
    }
}
