// The player's momentum motor: one persistent velocity bent by states. Ported 1:1 from js/player.js and checked against
// it frame by frame (tools/unity-export/parity). If you tune numbers, tune them in both places.
using System;
using System.Collections.Generic;
using UnityEngine;

namespace Ricochet
{
    public enum MoveState { Ground, Slide, Air, Wall, Homing, Anchor, Grind, Loop }

    public static class Tune
    {
        public const float walk = 5, sprint = 9, groundAccel = 45, friction = 35, overspeedDecay = 3.5f, overspeedTurn = 3, jump = 7.5f, maxFall = 45, coyote = 0.12f, buffer = 0.12f, airAccel = 16, airCap = 7, hitstunControl = 0.2f,
            dash = 15, dashGravityPause = 0.15f, dashCooldown = 0.25f, groundDash = 16, groundDashCooldown = 0.6f, boostDelay = 0.16f, boostDrain = 45, boostRegenDelay = 0.5f, airJumpMul = 0.92f,
            glideFall = 2.2f, glideSpeed = 13, glideDive = 12, glideTurn = 1.8f, flipPop = 5, slideMin = 6, slideBoost = 2.5f, slideFriction = 2.5f, slideMaxTime = 1.2f, slideJumpBonus = 1.5f,
            wallMin = 3.5f, wallFloor = 9.5f, wallGravity = 4, wallLift = 3.2f, wallMaxTime = 3.2f, wallCooldown = 0.35f, wallJumpOut = 7, wallJumpUp = 8, homingSpeed = 24, homingMaxTime = 1.2f, anchorMax = 22, anchorFling = 1.15f,
            grindCatch = 0.85f, grindMin = 12, grindMax = 75, grindPush = 3, grindJump = 1.08f, railBoost = 32, hopWindow = 0.16f, hopBonus = 0.6f;
        public const int maxFlips = 2, maxWallJumps = 3, hopMax = 8; public static readonly float maxGroundCos = Mathf.Cos(50 * Mathf.Deg2Rad);
    }

    public sealed class Motor : Fighter
    {
        public MoveState state = MoveState.Air;
        public Vector3 rigOffset, headLocal = new Vector3(0, 1.65f, 0); public Quaternion headRot = Quaternion.identity;   // play space: offset from the body + head pose inside it
        public Vector3 platformVel, groundNormal = Vector3.up, wallNormal;
        public float statMul = 1, boost = 100, grindSpeed, flyTime = 3, boostIdle; public int bonusDashes, airDashes = 1, airJumps = 1, wallJumps, flips, hopChain, anchorCount;
        public bool boosting, gliding, wantGlide, surfing, stomping, floating, hovering, flying, climbing, jumped, railBoosting;
        public HomingPoint homingTarget; public Projectile board; public Rail rail; public float railS, railDir = 1; public LoopRoute loop;
        public Action<string> onEvent = _ => { }; public Action onRespawn = () => { }; public Action onMantle;

        float now, lastDash = -99, dashHeld, preVy, slideTime, wallRunTime, homingTime, homingStart, loopDistance, loopSpeed;
        float tGrounded = -99, tJump = -99, tFlip = -99, dashGravityUntil, dashReady, homingReady, hitstunUntil, wallCooldownUntil, wallContact = -99, landed = -99, railReady, padReady, surgeReady, tornadoReady, loopReadyAt, burnReady;
        bool jumpHeld, onIce, skipMove, wasSurfing; Col lastWall, wallCol; Vector3 wallN, anchorSum; int anchorSamples; Rail lastRail;
        readonly List<Contact> contacts = new List<Contact>(32);
        readonly Predicate<Col> bodyFilter, groundFilter, wallable;

        public Motor()
        {
            radius = 0.3f; height = 1.7f;
            bodyFilter = c => !(c.projectile != null && !c.Rideable) && !(c.body != null && c.body.heldBy != null);
            groundFilter = c => bodyFilter(c) && !c.skipGround;
            wallable = Wallable;
        }
        // Tagged wall-run walls, plus any tall solid box/pillar (no props, pads, bullets or floors).
        static bool Wallable(Col c)
        {
            if (c.wallrun) return true;
            if (c.tramp != null || c.projectile != null || c.body != null || c.lava || c.pad != null) return false;
            return c.kind == ColKind.Box ? c.max.y - c.min.y > 2.2f : c.kind == ColKind.Cyl && c.y1 - c.y0 > 2.2f && c.r < 30;
        }

        public void SetCharacter(FighterDef d) { def = d; weight = d.weight; surgeReady = 0; Refill(); }
        public bool Grounded => state == MoveState.Ground || state == MoveState.Slide;
        public bool InHitstun => now < hitstunUntil;
        public Quaternion RigRot => Quaternion.Euler(0, yaw, 0);
        public Vector3 HeadWorld => pos + rigOffset + RigRot * headLocal;
        public Vector3 HeadForward => (RigRot * headRot * Vector3.forward).Norm();
        public Vector3 ToWorld(Vector3 local) => pos + rigOffset + RigRot * local;

        /// <summary>Turn the play space around your head (not its centre), so you never get dragged sideways.</summary>
        public void Turn(float degrees)
        {
            if (degrees == 0) return;
            Vector3 before = HeadWorld; yaw += degrees; Vector3 d = before - HeadWorld; rigOffset += d.Flat();
        }

        // ------------------------------------------------------------ step
        public void Simulate(ref InputFrame f, float dt, float time)
        {
            now = clock = time; if (dt <= 0) return; dt = Mathf.Min(dt, 0.05f);
            headLocal = f.headPos; headRot = f.headRot; jumped = false; jumpHeld = f.jump.Held;
            if (f.jump.Pressed) tJump = now; if (f.flip.Pressed) tFlip = now;
            Roomscale(); Vector3 wish = WishDir(f.move);
            if (state == MoveState.Anchor && f.jump.Pressed)
            {   // MANTLE: hanging on something + JUMP = vault up and over
                Vector3 fwd = wish.sqrMagnitude > 0.01f ? wish.Flat().Norm() : HeadFlat();
                onMantle?.Invoke(); anchorCount = 0; state = MoveState.Air; tGrounded = -99; jumped = true;
                vel = new Vector3(fwd.x * 5, 10.5f * Mathf.Sqrt(world.grav), fwd.z * 5); Refill(); f.jump.Pressed = false; onEvent("mantle");
            }
            bool tornado = f.slide.Pressed && f.dash.Held && boost >= 28 && now >= tornadoReady && !InHitstun && (state == MoveState.Ground || state == MoveState.Slide || state == MoveState.Air || state == MoveState.Wall);

            platformVel = Vector3.zero; surfing = false; Projectile ride = null; bool groundOk = false;
            if (ProbeGround(Grounded ? 0.3f : 0.08f, out var g))
            {
                var tr = g.col.tramp;
                if (g.col.lava) Burn();
                else if (tr != null && state != MoveState.Homing && state != MoveState.Anchor && vel.y <= 0.5f) LaunchTrampoline(tr);
                else if (g.n.y >= Tune.maxGroundCos)
                {
                    groundOk = true; groundNormal = g.n; platformVel = g.col.vel; ride = g.col.Rideable ? g.col.projectile : null; board = ride; onIce = g.col.ice || world.slick;
                    if (g.col.pad != null) HitPad(g.col.pad);
                }
            }
            if (state != MoveState.Grind && state != MoveState.Loop) TryGrind(groundOk);
            bool rising = vel.y - platformVel.y > 1;
            if ((state == MoveState.Air || state == MoveState.Wall) && groundOk && !rising && !jumped)
            {
                if (world.bouncy && preVy < -5 && !stomping) { vel.y = -preVy * 0.85f; jumped = true; onEvent("trampoline"); }
                else { state = MoveState.Ground; landed = now; if (preVy < -13) onEvent("slam"); if (stomping) { stomping = false; onEvent("stomp"); } }
            }
            else if (Grounded && !groundOk) state = MoveState.Air;

            if (tornado)
            {
                Vector3 dir = vel.Flat(); if (dir.sqrMagnitude < 0.25f) dir = wish; if (dir.sqrMagnitude < 0.25f) dir = HeadFlat(); dir = dir.Norm();
                vel += dir * 7.5f; vel.y = Mathf.Max(vel.y, 5.5f); state = MoveState.Air; tGrounded = -99; jumped = true; gliding = stomping = false;
                boost -= 28; boostIdle = 0; tornadoReady = now + 2.5f; f.slide.Pressed = f.slide.Held = false; onEvent("tornado");
            }
            if (state == MoveState.Ground) TryStartLoop(groundOk);

            switch (state)
            {
                case MoveState.Ground: UpdateGround(ref f, wish, dt, ride); break;
                case MoveState.Slide: UpdateSlide(wish, dt); break;
                case MoveState.Air: UpdateAir(ref f, wish, dt); break;
                case MoveState.Wall: UpdateWall(ref f, dt); break;
                case MoveState.Homing: UpdateHoming(dt); break;
                case MoveState.Anchor: UpdateAnchor(dt); break;
                case MoveState.Grind: UpdateGrind(ref f, dt); break;
                case MoveState.Loop: UpdateLoop(ref f, dt); break;
            }
            if (surfing && !wasSurfing) onEvent("surf"); wasSurfing = surfing;
            if (state != MoveState.Loop) UpdateBoost(ref f, wish, dt);
            if (world.turbo) boost = 100;
            preVy = vel.y;
            if (skipMove) skipMove = false; else Move(dt);
            if (Grounded && !jumped) Snap();
            CheckGates(); grounded = Grounded;
            if (pos.y < world.killY) Respawn();
        }

        bool TryStartLoop(bool groundOk)
        {
            if (!groundOk || state != MoveState.Ground || InHitstun || now < loopReadyAt || now - tJump <= Tune.buffer) return false;
            foreach (var l in world.loops)
            {
                Vector3 o = pos - l.entry; float along = Vector3.Dot(o, l.forward), lane = Vector3.Dot(o, l.lateral);
                if (along < -1 || along > 0.9f || Mathf.Abs(lane) > l.width * 0.5f - radius) continue;
                float speed = Vector3.Dot(vel, l.forward); if (speed < l.minSpeed) continue;
                loop = l; loopDistance = 0; loopSpeed = speed; state = MoveState.Loop; tJump = tGrounded = -99; boosting = false; onEvent("loopstart"); return true;
            }
            return false;
        }

        void UpdateLoop(ref InputFrame f, float dt)
        {
            var l = loop; if (l == null) { state = MoveState.Air; return; }
            if (f.dash.Held && boost > 0) { if (!boosting) onEvent("boost"); boosting = true; boost = Mathf.Max(0, boost - Tune.boostDrain * dt); boostIdle = 0; loopSpeed = Mathf.Min(42, loopSpeed + 12 * dt); }
            else { boosting = false; boostIdle += dt; if (boostIdle > Tune.boostRegenDelay) boost = Mathf.Min(100, boost + def.boostRegen * dt); }
            loopDistance += loopSpeed * dt; float at = Mathf.Min(1, loopDistance / l.length); Vector3 tan = l.TangentAt(at);
            bool early = now - tJump <= Tune.buffer && loopDistance > l.radius * 0.65f, done = loopDistance >= l.length;
            pos = l.PointAt(at); vel = tan * loopSpeed; skipMove = true;
            if (!early && !done) return;
            if (early) { vel.y = Mathf.Max(vel.y + 2.5f, 6.5f); tJump = -99; onEvent("loopjump"); } else { pos = l.exit; landed = now; onEvent("loopexit"); }
            loop = null; state = early ? MoveState.Air : MoveState.Ground; loopReadyAt = now + 0.85f; if (!early) tGrounded = now; boosting = false;
        }

        void UpdateGround(ref InputFrame f, Vector3 wish, float dt, Projectile ride)
        {
            tGrounded = now; Refill(); Vector3 v = (vel - platformVel).Flat();
            if (ride != null) { surfing = true; v *= Mathf.Max(0, 1 - 20 * dt); ride.OnRidden(this, wish, dt); }
            else
            {
                float max = (f.sprint ? Tune.sprint : Tune.walk) * statMul * def.speed * world.speedMul; bool fresh = now - landed < Tune.hopWindow; float speed = v.magnitude;
                if (fresh && speed > max) { /* hold your speed for the hop window */ }
                else if (speed > max + 0.1f && wish.sqrMagnitude > 0.01f && Vector3.Dot(v, wish) > 0)
                { float ns = Mathf.Max(max, speed - Tune.overspeedDecay * (onIce ? 0.12f : 1) * dt); v = Vec.RotateTowards(v / speed, wish.Norm(), Tune.overspeedTurn * dt) * ns; }
                else v = Vec.MoveTowards(v, wish * max, (wish.sqrMagnitude > 0.01f ? Tune.groundAccel : Tune.friction) * (onIce ? 0.08f : 1) * dt);
                if (f.slide.Pressed && v.magnitude >= Tune.slideMin) { state = MoveState.Slide; slideTime = 0; v += v.Norm() * Tune.slideBoost; onEvent("slide"); }
            }
            if (ride == null && f.dash.Pressed && now >= dashReady)
            { v = (wish.sqrMagnitude > 0.01f ? wish.Norm() : HeadFlat()) * Mathf.Max(Tune.groundDash * statMul, v.magnitude); dashReady = now + Tune.groundDashCooldown; lastDash = now; onEvent("dash"); }
            vel = AlongGround(v) + platformVel;
            if (WantsJump() || now - tFlip <= 0.05f) DoJump(0);
        }

        void UpdateSlide(Vector3 wish, float dt)
        {
            tGrounded = now; Refill(); slideTime += dt; Vector3 down = Vector3.down.OnPlane(groundNormal) * (SimWorld.Gravity * world.grav), v = vel - platformVel + down * dt;
            float spd = Mathf.Max(0, v.magnitude - Tune.slideFriction * dt); Vector3 dir = v.sqrMagnitude > 1e-4f ? v.Norm() : Vector3.forward;
            if (wish.sqrMagnitude > 0.01f) dir = Vec.RotateTowards(dir, wish.Norm(), 1.2f * dt);
            vel = AlongGround(dir * spd) + platformVel;
            if (spd < Tune.walk * 0.8f || (slideTime > Tune.slideMaxTime && down.sqrMagnitude < 1)) state = MoveState.Ground;
            if (WantsJump()) DoJump(Tune.slideJumpBonus);
        }

        void UpdateAir(ref InputFrame f, Vector3 wish, float dt)
        {
            float control = InHitstun ? Tune.hitstunControl : 1; Vector3 vh = vel.Flat(); string sp = def.special; Vector3 look = HeadForward;
            if (wish.sqrMagnitude > 1e-4f) { float cap = Mathf.Max(vh.magnitude, Tune.airCap * statMul * def.speed); vh = (vh + wish * (Tune.airAccel * control * dt)).ClampLen(cap); }
            vel.x = vh.x; vel.z = vh.z;
            // GROUND POUND: everybody has one. Jump or dash out of it if you aimed at a hole. MAKO surges instead while the stick is pushed.
            bool surges = sp == "surge" && wish.sqrMagnitude > 1e-4f && boost >= 24 && now >= surgeReady; if (stomping && (f.dash.Pressed || f.jump.Pressed)) { stomping = false; vel.y = -6; }
            if (f.slide.Pressed && !surges && !stomping && !InHitstun && duelMul == 1 && !ProbeGround(1, out _)) { stomping = true; gliding = false; vel = new Vector3(0, -38, 0); onEvent("stompstart"); }
            if (sp == "surge" && f.slide.Pressed && !stomping && !InHitstun && boost >= 24 && now >= surgeReady)
            {
                Vector3 d = wish.sqrMagnitude < 1e-4f ? look.Flat() : wish;
                if (d.sqrMagnitude > 1e-4f) { vel += d.Norm() * 12; vel.y = Mathf.Max(vel.y, -1) + 2.6f; boost -= 24; boostIdle = 0; surgeReady = now + 1.15f; onEvent("surge"); }
            }
            if (stomping) { vel = new Vector3(0, Mathf.Min(vel.y, -38), 0); return; }
            bool falling = vel.y < 0 && f.jump.Held && now - tJump > 0.15f && !InHitstun; floating = false;
            if (sp == "float" && falling) { vel.y += (-2.2f - vel.y) * Mathf.Min(1, 8 * dt); floating = true; }
            if (sp == "hover" && falling && boost > 0) { if (!hovering) onEvent("hover"); hovering = true; boost = Mathf.Max(0, boost - 22 * dt); boostIdle = 0; vel.y += (0.6f - vel.y) * Mathf.Min(1, 6 * dt); } else hovering = false;
            if (now - tFlip <= 0.3f && flips < Tune.maxFlips && !InHitstun) { flips++; tFlip = -99; vel.y = Mathf.Max(vel.y, 0) + Tune.flipPop; onEvent("flip"); }
            if (sp == "fly" && f.jump.Held && now - tJump > 0.2f && flyTime > 0 && !InHitstun) { if (!flying) onEvent("hover"); flying = true; flyTime -= dt; vel.y += (5.5f - vel.y) * Mathf.Min(1, 4 * dt); } else flying = false;
            if ((sp == "treasure" || sp == "climb") && falling)
            { vel.y += (-2.6f - vel.y) * Mathf.Min(1, 7 * dt); float hs = vel.FlatLen(); if (hs < 12) vel += look.Flat().Norm() * ((12 - hs) * Mathf.Min(1, 3 * dt)); floating = true; }
            if (sp == "climb" && f.jump.Held && now - wallContact < 0.12f && !InHitstun) { vel = new Vector3(-wallN.x * 2, 5.5f, -wallN.z * 2); floating = climbing = true; Refill(); } else climbing = false;
            bool was = gliding; gliding = wantGlide && vel.y < 1 && !InHitstun && now >= dashGravityUntil;
            if (gliding)
            {
                if (!was) onEvent("glide"); Glide(look, dt);
                if (f.dash.Pressed && airDashes > 0 && now >= dashReady) AirDash(wish, look);
                if (WantsJump()) DoJump(0); else if (now - tJump <= Tune.buffer) TryAirJump();
                ProbeWallRun(); TryStartWallRun(); return;
            }
            if (f.dash.Pressed && !InHitstun && airDashes > 0 && now >= dashReady) AirDash(wish, look);
            if (WantsJump()) DoJump(0); else if (now - tJump <= Tune.buffer && !TryWallJump()) TryAirJump();
            ProbeWallRun(); TryStartWallRun();
            if (!floating && !hovering && !flying) ApplyGravity(dt);
        }

        void UpdateWall(ref InputFrame f, float dt)
        {
            wallRunTime += dt;
            if (!world.phys.Overlap(Center - wallNormal * 0.35f, 0.36f, wallable, out var hit)) { EndWall(); return; }
            wallNormal = hit.n.Flat().Norm(); Vector3 along = vel.OnPlane(wallNormal).Flat(); if (along.sqrMagnitude < 0.01f) { EndWall(); return; }
            float spd = along.magnitude, floor = Tune.wallFloor * statMul; spd += Mathf.Sign(floor - spd) * Mathf.Min(Mathf.Abs(floor - spd), 1.5f * dt);
            bool wm = def.special == "wallmaster", climb = f.dash.Held && boost > 0 && !wm; if (climb) { boost = Mathf.Max(0, boost - 18 * dt); boostIdle = 0; }
            float vy = wm ? vel.y * Mathf.Max(0, 1 - 3 * dt) : Mathf.Max(vel.y - Tune.wallGravity * dt, climb ? 8.5f : Tune.wallLift);
            vel = (along.Norm() * spd).WithY(vy) - wallNormal * 2;
            if (now - tJump <= Tune.buffer) { WallRunJump(); return; }
            if (wallRunTime > Tune.wallMaxTime && !wm) EndWall();
        }

        void UpdateHoming(float dt)
        {
            homingTime += dt; var h = homingTarget;
            if (h == null || h.Dead || homingTime > Tune.homingMaxTime * 1.5f) { homingTarget = null; state = MoveState.Air; return; }
            Vector3 to = h.Point() - Center; float dist = to.magnitude, spd = Mathf.Max(Tune.homingSpeed * statMul, homingStart);
            if (dist <= h.arriveRadius + radius + spd * dt) { ArriveHoming(); return; }
            vel = to / dist * spd;
        }

        void UpdateAnchor(float dt)
        {
            if (anchorSamples > 0) vel = (anchorSum / (anchorSamples * dt)).ClampLen(Tune.anchorMax); else vel *= Mathf.Max(0, 1 - 10 * dt);
            anchorSum = Vector3.zero; anchorSamples = 0; Refill();
        }

        void UpdateBoost(ref InputFrame f, Vector3 wish, float dt)
        {
            dashHeld = f.dash.Held ? dashHeld + dt : 0;
            bool can = (Grounded || state == MoveState.Air) && !InHitstun && !surfing, want = dashHeld > Tune.boostDelay && boost > 0 && can;
            if (want && !boosting) onEvent("boost"); boosting = want;
            if (!boosting) { boostIdle += dt; if (boostIdle > Tune.boostRegenDelay) boost = Mathf.Min(100, boost + def.boostRegen * dt); return; }
            boost = Mathf.Max(0, boost - Tune.boostDrain * dt); boostIdle = 0;
            Vector3 dir = wish.sqrMagnitude > 0.01f ? wish.Norm() : HeadFlat(), b = Grounded ? platformVel : Vector3.zero, vh = new Vector3(vel.x - b.x, 0, vel.z - b.z); float spd = def.boost * statMul * world.speedMul, vy = vel.y;
            float cur = Mathf.Max(vh.magnitude, spd * 0.6f); Vector3 d = Vec.RotateTowards(vh.sqrMagnitude > 0.01f ? vh.Norm() : dir, dir, 5 * dt); float ns = Mathf.Min(spd, cur + 120 * dt);
            vel = new Vector3(d.x * ns + b.x, state == MoveState.Air ? vy * Mathf.Max(0, 1 - 6 * dt) : vy, d.z * ns + b.z);
        }
        public void AddBoost(float n) => boost = Mathf.Min(100, boost + n);

        void Glide(Vector3 fwd, float dt)
        {
            Vector3 flat = fwd.Flat(); if (flat.sqrMagnitude < 1e-4f) flat = Vector3.forward; flat = flat.Norm(); Vector3 vh = vel.Flat(); float spd = vh.magnitude, pitch = fwd.y;
            Vector3 dir = Vec.RotateTowards(spd > 0.5f ? vh / spd : flat, flat, Tune.glideTurn * dt); float dive = Mathf.Max(0, -pitch), up = Mathf.Max(0, pitch), target = (Tune.glideSpeed + dive * Tune.glideDive) * statMul;
            spd = spd < target ? Mathf.Min(target, spd + (6 + dive * 14) * dt) : Mathf.Max(target, spd - (up > 0.2f ? 6 : 1.5f) * dt);
            float vy = -Tune.glideFall - dive * 9; if (up > 0.2f && spd > Tune.glideSpeed * 0.8f) { vy = up * 6; spd -= up * 5 * dt; }
            vel = new Vector3(dir.x * spd, vel.y + (vy - vel.y) * Mathf.Min(1, 4 * dt), dir.z * spd);
        }

        public Vector3 HeadFlat() => (RigRot * Vector3.forward).Flat().Norm();

        // ------------------------------------------------------------ actions
        bool WantsJump() => now - tJump <= Tune.buffer && now - tGrounded <= Tune.coyote;
        void DoJump(float bonus)
        {
            Vector3 v = (vel - platformVel).Flat();
            if (now - landed < Tune.hopWindow && v.magnitude > Tune.sprint * 0.9f) { hopChain = Mathf.Min(Tune.hopMax, hopChain + 1); bonus += Tune.hopBonus * hopChain; if (hopChain >= 2) onEvent("hop"); } else hopChain = 0;
            if (bonus > 0 && v.sqrMagnitude > 0.01f) v += v.Norm() * bonus;
            vel = v + platformVel; vel.y = Mathf.Max(0, platformVel.y) + Tune.jump; LeaveGround(); tJump = -99; onEvent("jump");
        }
        public override bool Dashing => now - lastDash < 0.4f || boosting;
        /// <summary>Something outside the motor (gun, yank, duel) throws you: new velocity, off the floor.</summary>
        public void Launch(Vector3 v) { rail = null; loop = null; vel = v; LeaveGround(); }
        public void Float() { state = MoveState.Air; homingTarget = null; rail = null; airJumps = def.jumps - 1; airDashes = Mathf.Max(airDashes, 1); }
        public void RideNow(Projectile p) { rail = null; loop = null; stomping = false; pos = p.pos + Vector3.up * (p.Radius + 0.02f); vel = p.vel; state = MoveState.Ground; board = p; surfing = true; p.MarkRidden(this); }
        void LeaveGround() { state = MoveState.Air; tGrounded = -99; jumped = true; }

        void AirDash(Vector3 wish, Vector3 look)
        {
            Vector3 dir = wish.sqrMagnitude > 0.01f ? wish.Norm() : look;
            if (def.special == "warp") { pos += dir * (world.phys.Raycast(Center, dir, 7.6f, SimWorld.SolidFilter, out _, out float d) ? Mathf.Max(0, d - 0.7f) : 7); onEvent("warp"); }
            vel = dir * Mathf.Max(Tune.dash * statMul * def.dash, vel.FlatLen()); if (Mathf.Abs(dir.y) < 0.3f) vel.y = Mathf.Max(vel.y, 1.5f);
            dashGravityUntil = now + Tune.dashGravityPause; dashReady = now + Tune.dashCooldown; airDashes--; lastDash = now; onEvent("dash");
        }
        bool TryAirJump()
        {
            if (airJumps <= 0 || InHitstun) return false; airJumps--; int n = def.jumps - 1 - airJumps;
            vel.y = Mathf.Max(vel.y, Tune.jump * Tune.airJumpMul * (1 - Mathf.Min(0.25f, (n - 1) * 0.05f))); tJump = -99; jumped = true; gliding = false; onEvent("airjump"); return true;
        }
        bool TryWallJump()
        {
            if (now - wallContact > 0.15f || (wallJumps >= Tune.maxWallJumps && def.special != "wallmaster")) return false;
            Vector3 vh = vel.Flat().Reflected(wallN); if (Vector3.Dot(vh, wallN) < 0) vh = vh.OnPlane(wallN); float y = vel.y;
            vel = vh * 1.12f + wallN * Tune.wallJumpOut; vel.y = Mathf.Max(Tune.wallJumpUp, y * 0.65f + Tune.wallJumpUp * 0.5f); wallJumps++; tJump = -99; jumped = true; onEvent("walljump"); return true;
        }
        void ProbeWallRun()
        {
            Vector3 vh = vel.Flat(); if (vh.magnitude < Tune.wallMin) return; Vector3 side = new Vector3(-vh.z, 0, vh.x).Norm(), c = Center;
            for (int s = -1; s <= 1; s += 2) if (world.phys.Overlap(c + side * (s * 0.5f), 0.4f, wallable, out var h) && Mathf.Abs(h.n.y) < 0.3f) { wallN = h.n; wallCol = h.col; wallContact = now; return; }
        }
        void TryStartWallRun()
        {
            if (state != MoveState.Air || wallCol == null || !Wallable(wallCol) || now - wallContact > 0.25f || (now < wallCooldownUntil && wallCol == lastWall) || vel.y < -16) return;
            Vector3 n = wallN, along = vel.Flat().OnPlane(n).Flat();
            if (along.magnitude < Tune.wallMin) { float flat = vel.FlatLen(); if (flat < 3) return; Vector3 t = new Vector3(n.z, 0, -n.x); if (Vector3.Dot(t, HeadFlat()) < 0) t = -t; along = t * Mathf.Max(flat, Tune.wallMin); }
            state = MoveState.Wall; wallNormal = n; wallRunTime = 0; lastWall = wallCol;
            vel = (along.Norm() * Mathf.Max(along.magnitude, Tune.wallFloor * statMul)).WithY(Mathf.Max(vel.y * 0.3f, Tune.wallLift)); Refill(); onEvent("wallrun");
        }
        void WallRunJump()
        {
            Vector3 along = vel.OnPlane(wallNormal).Flat(); float y = vel.y; vel = along * 1.2f + wallNormal * Tune.wallJumpOut; vel.y = Mathf.Max(Tune.wallJumpUp, y + 4.5f);
            state = MoveState.Air; wallCooldownUntil = now + Tune.wallCooldown; tJump = -99; jumped = true; onEvent("walljump");
        }
        void EndWall() { state = MoveState.Air; wallCooldownUntil = now + Tune.wallCooldown; vel += wallNormal; }
        void LaunchTrampoline(Trampoline t) { if (now - t.lastLaunch < 0.2f) return; vel = world.TrampolineLaunch(t, vel, jumpHeld); Refill(); LeaveGround(); onEvent("trampoline"); }

        // ------------------------------------------------------------ rails, pads, gates
        void TryGrind(bool groundOk)
        {
            if (state == MoveState.Homing || state == MoveState.Anchor || state == MoveState.Loop || stomping || InHitstun || vel.y > 3 || (groundOk && vel.FlatLen() < 3)) return;
            var r = world.NearestRail(pos, Tune.grindCatch, now < railReady ? lastRail : null, out float s, out Vector3 p); if (r == null || pos.y < p.y - 0.3f) return;
            Vector3 tan = SimWorld.RailTangent(r, s); float along = Vector3.Dot(vel, tan); if (Mathf.Abs(along) < 1) { along = Vector3.Dot(HeadFlat(), tan); if (along == 0) along = 1; }
            rail = r; railS = s; railDir = along >= 0 ? 1 : -1; grindSpeed = Mathf.Clamp(vel.magnitude * 0.92f, Tune.grindMin, Tune.grindMax);
            state = MoveState.Grind; tJump = -99; gliding = stomping = false; Refill(); onEvent("grind");
        }
        void UpdateGrind(ref InputFrame f, float dt)
        {
            if (rail == null) { state = MoveState.Air; return; }
            Vector3 tan = SimWorld.RailTangent(rail, railS) * railDir; grindSpeed += (-SimWorld.Gravity * world.grav * tan.y * 0.9f + Tune.grindPush) * dt;
            railBoosting = f.dash.Held && boost > 0; if (railBoosting) { grindSpeed += Tune.railBoost * dt; boost = Mathf.Max(0, boost - 35 * dt); boostIdle = 0; }
            grindSpeed = Mathf.Clamp(grindSpeed, Tune.grindMin, Tune.grindMax); railS += railDir * grindSpeed * dt; tGrounded = -99; vel = tan * grindSpeed;
            if (railS <= 0 || railS >= rail.len) { vel.y += 3; LeaveRail(); onEvent("railend"); return; }
            pos = SimWorld.RailPoint(rail, railS) + Vector3.up * 0.06f; skipMove = true;
            if (now - tJump <= Tune.buffer) { vel *= Tune.grindJump; vel.y = Mathf.Max(vel.y, 0) + Tune.jump * 1.15f; tJump = -99; jumped = true; LeaveRail(); onEvent("railjump"); return; }
            if (f.slide.Pressed) { vel.y -= 2; LeaveRail(); }
        }
        void LeaveRail() { lastRail = rail; rail = null; state = MoveState.Air; skipMove = false; railReady = now + 0.4f; Refill(); }
        void HitPad(BoostPad p)
        {
            if (now < padReady) return; padReady = now + 0.3f; Vector3 vh = (vel - platformVel).Flat(); float along = Vector3.Dot(vh, p.dir); Vector3 side = (vh - p.dir * along) * 0.4f; float ns = Mathf.Max(p.speed * world.speedMul, along + 8);
            vel.x = p.dir.x * ns + side.x + platformVel.x; vel.z = p.dir.z * ns + side.z + platformVel.z; landed = now; onEvent("boostpad");
        }
        void CheckGates()
        {
            Vector3 c = Center;
            foreach (var g in world.gates)
            {
                if (now < g.readyAt) continue; Vector3 o = c - g.pos; float ax = Vector3.Dot(o, g.n); if (Mathf.Abs(ax) > 1.4f || (o - g.n * ax).magnitude > g.r) continue; g.readyAt = now + 1;
                if (g.dashSpeed > 0) { if (state == MoveState.Grind) rail = null; LeaveGround(); vel = g.n * g.dashSpeed; Refill(); onEvent("dashring"); continue; }
                float spd = Mathf.Min(80, Mathf.Max(vel.magnitude * 1.3f, 24)); Vector3 dir = vel.sqrMagnitude > 1 ? vel.Norm() : g.n; if (Vector3.Dot(dir, g.n) < 0) g.n = -g.n;
                vel = Vector3.LerpUnclamped(dir, g.n, 0.5f).Norm() * spd; if (state == MoveState.Grind) grindSpeed = Mathf.Min(Tune.grindMax, spd); onEvent("gate");
            }
        }
        public void Refill() { flyTime = 3; airDashes = (def != null ? def.airDashes : 2) + bonusDashes; wallJumps = 0; flips = 0; airJumps = (def != null ? def.jumps : 2) - 1; }
        void ApplyGravity(float dt) { if (now < dashGravityUntil) return; vel.y = Mathf.Max(vel.y - SimWorld.Gravity * world.grav * def.grav * (vel.y < 0 ? SimWorld.FallMul : 1) * dt, -Tune.maxFall); }

        // ------------------------------------------------------------ homing
        public bool BeginHoming(HomingPoint t)
        { if (t == null || state == MoveState.Anchor || now < homingReady) return false; homingTarget = t; state = MoveState.Homing; homingTime = 0; homingStart = vel.magnitude * 0.9f; onEvent("homing"); return true; }
        void ArriveHoming()
        {
            var t = homingTarget; homingTarget = null; state = MoveState.Air; bool opp = t.kind == TargetKind.Opponent;
            if (opp) { homingReady = now + 1.55f; dashReady = Mathf.Max(dashReady, now + 0.45f); } else { Refill(); dashReady = 0; }
            Vector3 flat = vel.Flat().Norm(); float inSpeed = vel.magnitude;
            if (t.kind == TargetKind.Trampoline) { vel = world.TrampolineLaunch(t.tramp, vel, true); onEvent("trampoline"); return; }
            if (opp && match != null && match.duel.TryStart(t.fighter)) { onEvent("hominghit"); return; }
            if (opp)
            {   // homing hits STUN instead of launching: they hang right in front of you for a follow-up
                var h = new Hit(7, 0, 0, vel.Norm(), t.Point(), this, true) { kbScale = 0 }; t.fighter.TakeHit(h); t.fighter.Stun(1.1f); vel = (flat * -1.5f).WithY(Mathf.Min(t.bounceUp, 6)); onEvent("hominghit"); return;
            }
            if (t.kind == TargetKind.Projectile) { var p = t.projectile; if (p.cfg.canRide && p.state == ProjState.Flying) { pos = p.pos + Vector3.up * (p.Radius + 0.03f); vel = p.vel; p.MarkRidden(this); return; } p.Pop(); }
            vel = (flat * Mathf.Min(inSpeed * 0.75f, 16)).WithY(t.bounceUp); onEvent("hominghit");
        }

        // ------------------------------------------------------------ climbing / hanging
        public void BeginAnchor() { anchorCount++; homingTarget = null; state = MoveState.Anchor; }
        public void AddAnchorDelta(Vector3 d) { anchorSum += d; anchorSamples++; }
        public void EndAnchor()
        { anchorCount = Mathf.Max(0, anchorCount - 1); if (anchorCount > 0 || state != MoveState.Anchor) return; state = MoveState.Air; vel = (vel * Tune.anchorFling).ClampLen(Tune.anchorMax); if (vel.magnitude > 4) onEvent("fling"); }

        // ------------------------------------------------------------ external
        public override void Knockback(Vector3 dv, float hitstun)
        { stomping = false; loop = null; loopReadyAt = now + 0.75f; anchorCount = 0; homingTarget = null; rail = null; skipMove = false; vel += dv; LeaveGround(); hitstunUntil = now + hitstun; }
        public void Recoil(Vector3 dir, float ground, float air)
        {
            float k = (Grounded ? ground : air) * world.recoilMul; if (k == 0) return;
            if (state == MoveState.Grind && rail != null) { grindSpeed = Mathf.Max(12, grindSpeed - Vector3.Dot(dir, SimWorld.RailTangent(rail, railS) * railDir) * k); return; }
            bool g = Grounded; vel -= dir * k;
            if (dir.y < -0.45f) { vel.y = Mathf.Max(vel.y, -dir.y * k * (g ? 1.15f : 1)); LeaveGround(); } else if (g && k > 5) { vel.y = Mathf.Max(vel.y, 2.5f); LeaveGround(); }
        }
        void Burn()
        { if (now < burnReady) return; burnReady = now + 0.45f; TakeHit(new Hit(9, 19, 3, Vector3.up, pos, null)); vel.y = Mathf.Max(vel.y, 26 * Mathf.Sqrt(world.grav)); onEvent("lava"); }
        public void Respawn()
        { rail = null; loop = null; skipMove = false; hopChain = 0; pos = spawn; vel = Vector3.zero; state = MoveState.Air; stomping = false; homingTarget = null; anchorCount = 0; onRespawn(); }
        public void Teleport(Vector3 p, float yawDeg) { pos = p; vel = Vector3.zero; state = MoveState.Air; yaw = yawDeg; rigOffset = Vector3.zero; rail = null; loop = null; stomping = false; homingTarget = null; anchorCount = 0; hitstunUntil = 0; stunUntil = -99; }

        // ------------------------------------------------------------ collision
        void Roomscale()
        {
            Vector3 h = HeadWorld; float dx = h.x - pos.x, dz = h.z - pos.z;
            if (dx * dx + dz * dz > 1e-6f) { Vector3 b = pos; pos.x += dx; pos.z += dz; ResolveBody(null); rigOffset -= pos - b; }
            height = Mathf.Clamp(h.y - pos.y + 0.1f, 1f, 2.1f);
        }
        Vector3 WishDir(Vector2 m)
        { Vector3 f = HeadForward.Flat(); if (f.sqrMagnitude < 1e-4f) f = Vector3.forward; f = f.Norm(); return (f * m.y + new Vector3(f.z, 0, -f.x) * m.x).ClampLen(1); }
        Vector3 AlongGround(Vector3 v) { float m = v.magnitude; v = v.OnPlane(groundNormal); return v.sqrMagnitude > 1e-8f ? v.SetLen(m) : v; }
        bool ProbeGround(float maxDist, out Contact hit) { float r = radius * 0.9f; return world.phys.Overlap(pos.WithY(pos.y + r - maxDist), r, groundFilter, out hit) && hit.n.y >= 0.3f; }
        void ResolveBody(List<Contact> list)
        {
            for (int it = 0; it < 2; it++) for (int k = 0; k < 3; k++)
            { Vector3 p = pos.WithY(pos.y + (k == 0 ? radius : k == 1 ? height * 0.5f : height - radius)); pos += world.phys.Resolve(p, radius, bodyFilter, list) - p; }
        }
        void Move(float dt)
        {
            int steps = Mathf.Max(1, Mathf.CeilToInt(vel.magnitude * dt / 0.2f)); float sdt = dt / steps; contacts.Clear();
            for (int i = 0; i < steps; i++) { pos += vel * sdt; int start = contacts.Count; ResolveBody(contacts); for (int k = start; k < contacts.Count; k++) HandleContact(contacts[k]); }
        }
        void HandleContact(Contact c)
        {
            var col = c.col; Vector3 n = c.n;
            if (col.tramp != null && state != MoveState.Anchor && Vector3.Dot(vel, col.tramp.normal) < 0) { LaunchTrampoline(col.tramp); return; }
            if (state == MoveState.Homing && homingTarget != null && homingTarget.col == col) { ArriveHoming(); return; }
            float into = Vector3.Dot(vel - col.vel, n); if (into < 0) vel -= n * into;
            if (Mathf.Abs(n.y) < 0.3f) { wallN = n; wallCol = col; wallContact = now; var b = col.body; if (b != null && !b.anchor && b.heldBy == null && b.mass < 30) b.vel -= n * 1.5f; }
        }
        void Snap()
        {
            if (!ProbeGround(0.35f, out _)) return;
            for (int i = 0; i < 6; i++) { if (world.phys.Overlap(pos.WithY(pos.y + radius * 0.9f - 0.06f), radius * 0.9f, bodyFilter, out _)) break; pos.y -= 0.05f; }
        }
    }
}
