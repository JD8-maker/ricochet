// CPU fighters. They read the same collision world you do: run, jump gaps, bounce on trampolines, grind rails, grapple
// across voids, dodge, shoot, lunge, and go scavenge rings when they're losing.
using UnityEngine;

namespace Ricochet
{
    public class Bot : Fighter
    {
        public Fighter target; public GunDef gun; public bool passive, kicking; public Rail rail; public float windup, animSpeed; public Vector3 zipTo; public bool zipping;
        float hitstun, nextShot, nextPunch, nextLunge, nextDodge, nextJump, strafeT, strafe = 1, retarget, stuckT, jumpT, lastGround, railS, railDir, railV, zipReady, lungeUntil, burnT, burstLeft, aimErr; int jumps; Vector3 lastPos, safe; readonly System.Collections.Generic.List<Contact> hits = new System.Collections.Generic.List<Contact>(16);
        public bool Stunned => clock < stunUntil; public override bool Dashing => clock < lungeUntil;
        float React => match.level == 0 ? 0.55f : match.level == 1 ? 0.28f : 0.14f; float Aggro => match.level == 0 ? 0.6f : match.level == 1 ? 1 : 1.35f;
        static bool Walk(Col c) => c.projectile == null && !c.trigger;
        static readonly System.Predicate<Col> WalkF = Walk;
        float R() => (float)match.rng.NextDouble();

        public Bot(Match m, FighterDef d, int team, Vector3 at) { match = m; world = m.world; def = d; label = d.name; this.team = team; pos = spawn = safe = lastPos = at; weight = d.weight; height = 1.8f; radius = 0.35f; aimErr = R(); nextPunch = R(); }

        public override void Knockback(Vector3 dv, float hs) { if (isBoss) dv *= 0.15f; vel += dv; hitstun = Mathf.Max(hitstun, clock + hs); rail = null; zipping = false; grounded = false; windup = 0; }
        public void Respawn2(Vector3 at) { float h = health; Respawn(at); health = h; }
        public void Respawn(Vector3 at) { pos = at; vel = Vector3.zero; health = maxHealth; rail = null; zipping = false; stunUntil = hitstun = clock; lastGround = clock; safe = at; }

        public virtual void Tick(float dt, float now)
        {
            clock = now; if (!Alive) return; grounded = Overlap(pos + Vector3.up * (radius * 0.9f - 0.08f), radius * 0.9f, out var g) && g.n.y > 0.6f && vel.y <= 1;
            if (grounded) { jumps = def.jumps; lastGround = now; if (g.col.tramp != null) { vel = world.TrampolineLaunch(g.col.tramp, vel, false); grounded = false; } else if (!g.col.lava) { if (now > jumpT) safe = pos; vel += (g.col.vel - Vector3.zero).Flat() * 0; } }
            if (grounded && g.col.pad != null) vel = g.col.pad.dir * Mathf.Max(g.col.pad.speed, 18) + Vector3.up * 2;
            if (g.col != null && g.col.lava && now > burnT) { burnT = now + 0.5f; TakeHit(new Hit(5, 0, 0, Vector3.up, pos, null) { kbScale = 0 }); vel.y = 22; }
            if (rail != null) Ride(dt); else if (zipping) Zip(dt);
            else { if (!Stunned && now > hitstun && !passive) Think(dt); else if (grounded) vel = Vec.MoveTowards(vel, Vector3.zero.WithY(vel.y), 30 * dt); if (!grounded || vel.y > 0) vel.y -= SimWorld.Gravity * world.grav * def.grav * (vel.y < 0 ? SimWorld.FallMul : 1) * dt; vel.y = Mathf.Max(vel.y, -45); Move(dt); }
            animSpeed = vel.FlatLen(); if (pos.y < world.killY) match.Fell(this);
        }
        bool Overlap(Vector3 p, float r, out Contact c) => world.phys.Overlap(p, r, WalkF, out c);
        void Move(float dt)
        {
            int n = Mathf.Clamp(Mathf.CeilToInt(vel.magnitude * dt / 0.25f), 1, 40); float s = dt / n; hits.Clear();
            for (int i = 0; i < n; i++)
            {
                pos += vel * s; int from = hits.Count; for (int k = 0; k < 3; k++) { Vector3 p = pos + Vector3.up * (k == 0 ? radius : k == 1 ? height * 0.5f : height - radius); pos += world.phys.Resolve(p, radius, WalkF, hits) - p; }
                for (int k = from; k < hits.Count; k++) { var c = hits[k]; float into = Vector3.Dot(vel - c.col.vel, c.n); if (c.col.tramp != null && into < -1) { vel = world.TrampolineLaunch(c.col.tramp, vel, false); return; } if (into < 0) vel -= c.n * into; }
            }
        }

        void Think(float dt)
        {
            float now = clock; if (now > retarget || target == null || !target.Alive) { retarget = now + 1 + R(); target = match.PickTarget(this); } if (target == null) { if (grounded) vel = Vec.MoveTowards(vel, Vector3.zero, 30 * dt); return; }
            Vector3 goal = target.pos; bool scav = match.NearestLoot(pos, 16, out var loot) && health < maxHealth * 0.4f; if (scav) goal = loot;
            Vector3 to = goal - pos, flat = to.Flat(); float dist = flat.magnitude, up = to.y; Vector3 dir = dist > 0.05f ? flat / dist : Facing; bool los = !world.phys.Raycast(Center, (target.Center - Center).Norm(), Mathf.Min(60, Vector3.Distance(Center, target.Center) - 0.8f), WalkF, 0.6f);
            Face(dir, dt); if (now > strafeT) { strafeT = now + 0.6f + R() * 1.2f; strafe = R() < 0.5f ? -1 : 1; if (R() < 0.25f) strafe = 0; }

            // where the feet want to go
            float like = gun == null || gun.id == "shotgun" || gun.id == "flamer" || gun.id == "slugger" ? 1.3f : match.level == 2 ? 5 : 8; Vector3 side = new Vector3(-dir.z, 0, dir.x), wish = scav || dist > like ? dir : dist < like * 0.55f && like > 2 ? -dir * 0.7f : Vector3.zero; if (!scav && dist < 16) wish += side * strafe * 0.7f; wish = wish.ClampLen(1);
            float speed = 8.4f * def.speed * world.speedMul * (match.level == 0 ? 0.75f : match.level == 1 ? 0.95f : 1.1f) * (dist > 12 ? match.level == 0 ? 1.4f : 2.1f : 1);   // they boost to catch up, same as you

            if (grounded)
            {
                if (dist > 22 && now > nextJump && TryRail(goal)) return;
                Vector3 ahead = pos + wish * 1.6f; bool floor = wish.sqrMagnitude < 0.01f || world.phys.Raycast(ahead + Vector3.up * 0.6f, Vector3.down, 3.5f, WalkF, out var under, out _, 0.3f) && !under.lava;
                if (!floor) { if (dist > 3 && (goal - pos).y > -12 && Land(dir, speed)) Jump(speed, dir); else if (now > zipReady && dist > 6 && StartZip(goal)) return; else wish = side * strafe; if (!world.phys.Raycast(pos + wish * 1.6f + Vector3.up * 0.6f, Vector3.down, 3.5f, WalkF, 0.3f)) wish = (safe - pos).Flat().ClampLen(1) * 0.5f; }
                vel = Vec.MoveTowards(vel.Flat(), wish * speed, 48 * dt).WithY(vel.y);
                stuckT = wish.sqrMagnitude > 0.2f && (pos - lastPos).Flat().magnitude < speed * dt * 0.3f ? stuckT + dt : 0; if (stuckT > 0.25f || (up > 1.4f && dist < 9 && now > nextJump && R() < 3 * dt)) { nextJump = now + 0.7f; stuckT = 0; Jump(speed, dir); }
                if ((up > 5 || dist > 26) && now > zipReady && R() < 2.5f * dt) StartZip(goal);
            }
            else
            {
                vel += wish * (17 * dt); float hs = vel.FlatLen(); if (hs > 20) { Vector3 f = vel.Flat() * (1 - 1.5f * dt); vel.x = f.x; vel.z = f.z; }
                bool below = world.phys.Raycast(pos + Vector3.up * 0.3f, Vector3.down, 14, WalkF, out var b, out _, 0.7f) && !b.lava;
                if (vel.y < -3 && (!below || up > 1.5f) && jumps > 0 && now > nextJump) { nextJump = now + 0.35f; jumps--; vel.y = 7.4f; if (!below) { Vector3 h = (safe - pos).Flat(); if (h.magnitude > 1 && now - lastGround > 1.2f) { h = h.Norm() * 7; vel.x = h.x; vel.z = h.z; } } Fx.Sound("jump", pos, 0.3f); }
                else if (vel.y < -6 && !below && now > zipReady) StartZip(safe);
            }
            lastPos = pos; Attack(dt, dist, los, dir); Dodge();
        }
        protected void Face(Vector3 d, float dt) { if (d.sqrMagnitude > 1e-4f) yaw = Mathf.MoveTowardsAngle(yaw, Mathf.Atan2(d.x, d.z) * Mathf.Rad2Deg, 540 * dt); }
        void Jump(float speed, Vector3 dir) { grounded = false; jumps--; jumpT = clock + 0.3f; vel = (dir * Mathf.Max(speed, vel.FlatLen())).WithY(8.2f * Mathf.Sqrt(Mathf.Max(0.3f, world.grav))); Fx.Sound("jump", pos, 0.3f); }
        /// <summary>Would a running jump in this direction land on something?</summary>
        bool Land(Vector3 dir, float speed) { for (float d = 3; d <= 3 + def.jumps * 4; d += 1.5f) if (world.phys.Raycast(pos + dir * d + Vector3.up * 2.5f, Vector3.down, 9, WalkF, out var c, out _, 0.6f) && !c.lava) return true; return false; }

        bool TryRail(Vector3 goal)
        {
            nextJump = clock + 0.7f; var r = world.NearestRail(pos, 5, null, out float s, out _); if (r == null) return false; float a = Vector3.Distance(SimWorld.RailPoint(r, 0), goal), b = Vector3.Distance(SimWorld.RailPoint(r, r.len), goal); float sign = b < a ? 1 : -1, togo = sign > 0 ? r.len - s : s; if (togo < 12 || Mathf.Min(a, b) > Vector3.Distance(pos, goal) * 0.8f) return false;
            rail = r; railS = s; railDir = sign; railV = Mathf.Max(16, vel.FlatLen()); Fx.Sound("grab", pos, 0.5f); return true;
        }
        void Ride(float dt)
        {
            railV = Mathf.Min(30, railV + 9 * dt); railS += railDir * railV * dt; Vector3 p = SimWorld.RailPoint(rail, railS); vel = (p - pos).Norm() * railV; Face(vel.Flat(), dt); pos = p; grounded = false;
            if (railS <= 0.5f || railS >= rail.len - 0.5f || !world.rails.Contains(rail) || (target != null && Vector3.Distance(target.pos, pos) < 9)) { rail = null; vel.y = Mathf.Max(0, vel.y) + 8; jumps = def.jumps; }
        }
        bool StartZip(Vector3 near)
        {   // CPU grapple: pick a real floor near the goal and reel in
            zipReady = clock + (match.level == 2 ? 2.5f : 4); if (!match.SpotNear(near, pos, 42, out zipTo)) { if (Vector3.Distance(near, safe) > 0.1f) return false; zipTo = safe; } zipping = true; jumpT = clock + 2.4f; Fx.Sound("grab", pos, 0.6f); return true;
        }
        void Zip(float dt)
        {
            Vector3 to = zipTo + Vector3.up * 1.5f - pos; float d = to.magnitude; if (d < 1.6f || clock > jumpT) { zipping = false; vel = vel * 0.35f + Vector3.up * 2; jumps = def.jumps; lastGround = clock; return; }
            Vector3 want = to / d * Mathf.Min(30, 12 + d); want.y += to.Flat().magnitude > 3 ? 5 : 0; vel = Vector3.Lerp(vel, want, Mathf.Min(1, 6 * dt)); grounded = false; Face(to.Flat(), dt); Move(dt);
        }

        void Attack(float dt, float dist, bool los, Vector3 dir)
        {
            float now = clock; Vector3 to = target.Center - Center; float d3 = to.magnitude;
            if (windup > 0) { if (now < windup) return; windup = 0; attackUntil = now + 0.22f; nextPunch = now + (1.1f + R() * 0.6f) / Aggro; if (d3 < 2.3f + target.radius && match.now - target.attackUntil > -9) { float k = def.punch * (match.level == 0 ? 0.7f : match.level == 1 ? 1 : 1.2f); if (target.TakeHit(new Hit((kicking ? 7 : 5) * k, kicking ? 8 : 5, 8, (to.Norm() + Vector3.up * 0.2f).Norm(), target.Center, this, true))) Fx.Sound("punch", target.pos, 0.8f); } return; }
            if (d3 < 2.1f + target.radius && now > nextPunch && los) { windup = now + React; kicking = R() < 0.4f; attackUntil = windup + 0.2f; if (target is Motor) Fx.Word(pos + Vector3.up * 2.1f, "!", new Color32(255, 59, 59, 255), 0.8f); return; }
            if (match.level > 0 && dist > 4 && dist < 20 && now > nextLunge && los && Mathf.Abs(to.y) < 8 && R() < 1.6f * dt * Aggro) { nextLunge = now + 4 / Aggro; lungeUntil = now + 0.5f; vel = (to + target.vel * 0.35f).Norm() * (22 + 4 * match.level); vel.y = Mathf.Max(vel.y, 3); grounded = false; Fx.Sound("whoosh", pos, 0.7f); return; }
            if (gun == null || !los || now < nextShot) return; float range = Mathf.Min(55, gun.speed * Mathf.Min(gun.lifetime, 2)); if (d3 > range) return;
            float cd = Mathf.Max(gun.cooldown * 1.7f, 0.12f) + (gun.auto ? 0 : gun.ammo < 1e6f ? gun.regen * 0.8f : 0.35f); if (gun.auto || gun.id == "blaster") { if (burstLeft <= 0) { burstLeft = 5; nextShot = now + (0.9f + R()) / Aggro; return; } burstLeft--; cd = Mathf.Max(gun.cooldown, 0.1f); } nextShot = now + cd / Aggro;
            aimErr = Mathf.Lerp(aimErr, R(), 0.5f); float t = Mathf.Min(1.2f, d3 / gun.speed), miss = match.level == 0 ? 0.11f : match.level == 1 ? 0.05f : 0.02f; Vector3 lead = target.Center + (target.vel * t) * (match.level == 0 ? 0.3f : 0.85f); if (gun.gravity > 0) lead.y += 0.5f * gun.gravity * t * t; Vector3 muzzle = Center + dir * 0.6f + Vector3.up * 0.25f, a = (lead - muzzle).Norm() + new Vector3(R() - 0.5f, R() - 0.5f, R() - 0.5f) * miss * 2;
            int n = gun.id == "shotgun" ? 7 : gun.id == "swarm" ? 3 : 1; for (int i = 0; i < n; i++) { var p = match.Spawn(gun, muzzle, (a + (n > 1 ? new Vector3(R() - 0.5f, R() - 0.5f, R() - 0.5f) * 0.2f : Vector3.zero)).Norm() * gun.speed, this); if (gun.id == "swarm") { p.guide = target; p.turn = 2; } } Fx.Sound(gun.explode > 0 ? "whoosh" : "pew", muzzle, 0.35f); attackUntil = now + 0.12f;
        }
        void Dodge()
        {
            if (match.level == 0 || clock < nextDodge) return;
            foreach (var p in match.shots) { if (p.team == team || p.state != ProjState.Flying) continue; Vector3 to = Center - p.pos; float d = to.magnitude; if (d > 9 || Vector3.Dot(p.vel.Norm(), to / Mathf.Max(d, 0.01f)) < 0.93f) continue; nextDodge = clock + (match.level == 2 ? 0.9f : 1.8f); if (R() > (match.level == 2 ? 0.75f : 0.45f)) return; Vector3 s = Vector3.Cross(Vector3.up, p.vel.Norm()) * (R() < 0.5f ? -1 : 1); if (grounded && world.phys.Raycast(pos + s * 3 + Vector3.up, Vector3.down, 4, WalkF, 0.4f)) { vel = s * 13 + Vector3.up * 3; grounded = false; Fx.Sound("whoosh", pos, 0.4f); } return; }
        }
    }

    /// <summary>OVERCLOCK: the park's safety computer in a very large body. Three attacks, every one announced first.</summary>
    public sealed class Boss : Bot
    {
        public string phaseName = ""; float next; int attack = -1; float chargeUntil, tellUntil; Vector3 chargeDir; bool slam;
        public Boss(Match m, FighterDef d, Vector3 at, float hp) : base(m, d, 1, at) { isBoss = true; scale = 3.2f; radius = 1.2f; height = 5.8f; weight = 6; health = maxHealth = hp; label = "OVERCLOCK"; gun = null; next = 3; }
        public override void Tick(float dt, float now)
        {
            clock = now; if (!Alive) return; target = match.player; bool rage = health < maxHealth * 0.5f; Vector3 to = target.pos - pos, f = to.Flat(); grounded = world.phys.Overlap(pos + Vector3.up * (radius * 0.9f - 0.1f), radius * 0.9f, SimWorld.SolidFilter, out var g) && g.n.y > 0.5f && vel.y <= 1; Face(f.Norm(), dt * 0.4f);
            if (tellUntil > 0 && now > tellUntil) { tellUntil = 0; Go(rage); }
            else if (tellUntil == 0 && now > next && now > chargeUntil && !slam) { attack = (attack + 1 + match.rng.Next(2)) % 4; tellUntil = now + (rage ? 0.7f : 1.1f); attackUntil = tellUntil; phaseName = attack == 0 ? "BULLET RING: JUMP!" : attack == 1 ? "HOMING SWARM: RUN OR SWAT!" : attack == 2 ? "SLAM: GET OFF THE FLOOR!" : "CHARGE: SIDESTEP!"; Fx.Word(Center + Vector3.up * 3.6f, phaseName, new Color32(255, 91, 104, 255), 2.2f); Fx.Sound("homing", pos, 1); }
            if (now < chargeUntil) { vel = chargeDir * (rage ? 30 : 24) + Vector3.up * vel.y; if (Vector3.Distance(Center, target.Center) < 2.6f) { target.TakeHit(new Hit(9, 16, 10, chargeDir + Vector3.up * 0.5f, target.Center, this, true)); chargeUntil = 0; } }
            else if (grounded) vel = Vec.MoveTowards(vel, f.magnitude > 9 && tellUntil == 0 ? f.Norm() * 6 : Vector3.zero, 40 * dt).WithY(vel.y);
            if (slam && grounded && vel.y <= 0.1f) { slam = false; Fx.Word(pos + Vector3.up, "KABOOM!", new Color32(255, 210, 31, 255), 2.4f); Fx.Sound("ringout", pos, 1); match.HitStop(0.06f); foreach (var x in match.fighters) if (x.team != team && x.Alive && x.grounded && Vector3.Distance(x.pos, pos) < 16) x.TakeHit(new Hit(10, 14, 8, (x.pos - pos).Norm() + Vector3.up, x.Center, this)); }
            vel.y -= SimWorld.Gravity * world.grav * dt; pos += vel * dt; for (int k = 0; k < 3; k++) { Vector3 p = pos + Vector3.up * (k == 0 ? radius : k == 1 ? height * 0.5f : height - radius), q = world.phys.Resolve(p, radius, SimWorld.SolidFilter, null); pos += q - p; if (k == 0 && q.y > p.y) vel.y = Mathf.Max(vel.y, 0); } animSpeed = vel.FlatLen(); if (pos.y < world.killY) { pos = spawn; vel = Vector3.zero; }
        }
        void Go(bool rage)
        {
            next = clock + (rage ? 1.6f : 2.6f); var bolt = match.Gun("bouncer"); var sting = match.Gun("swarm");
            if (attack == 0) for (int i = 0; i < (rage ? 26 : 18); i++) { float a = i * Mathf.PI * 2 / (rage ? 26 : 18); match.Spawn(bolt, pos + new Vector3(Mathf.Sin(a) * 1.8f, 0.9f, Mathf.Cos(a) * 1.8f), new Vector3(Mathf.Sin(a), 0, Mathf.Cos(a)) * 15, this); }
            else if (attack == 1) for (int i = 0; i < (rage ? 9 : 6); i++) { var p = match.Spawn(sting, Center + Vector3.up * 2.5f, (Vector3.up + new Vector3(Mathf.Sin(i), 0, Mathf.Cos(i))).Norm() * sting.speed, this); p.guide = target; p.turn = 1.9f; }
            else if (attack == 2) { slam = true; grounded = false; vel = (target.pos - pos).Flat().ClampLen(14) + Vector3.up * 15; pos += Vector3.up * 0.3f; } else { chargeDir = (target.pos - pos).Flat().Norm(); chargeUntil = clock + 0.9f; Fx.Sound("whoosh", pos, 1); }
        }
    }
}
