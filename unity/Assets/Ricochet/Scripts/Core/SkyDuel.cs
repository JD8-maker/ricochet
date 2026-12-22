// SKY DUEL: homing-attack, grapple or yank somebody who is ALSO in the air and neither of you falls. You hang there face to
// face and trade hands until one of you gets blasted out of the sky. Ported from js/skyduel.js.
using System.Collections.Generic;
using UnityEngine;

namespace Ricochet
{
    public sealed class SkyDuel
    {
        const float Dist = 1.15f, Hang = 4.5f; public const int Hits = 6;
        readonly Match m; public Fighter foe; public int hits, taken, count; public float tell; float t0, until, nextSwing, side, cpuReady; Vector3 dir, anchor;
        sealed class Flung { public Fighter f; public float until, last = -1; } readonly List<Flung> flung = new List<Flung>();
        public SkyDuel(Match match) { m = match; }
        public bool Active => foe != null;
        float Tell => m.level == 0 ? 0.75f : m.level == 1 ? 0.55f : 0.42f; float Gap => m.level == 0 ? 1.7f : m.level == 1 ? 1.15f : 0.8f;
        static readonly Color32 Cyan = new Color32(127, 240, 255, 255), Gold = new Color32(255, 210, 31, 255), Red = new Color32(255, 83, 108, 255), White = new Color32(255, 255, 255, 255);
        Vector3 Mid(Fighter f) => (m.player.pos + f.pos) * 0.5f + Vector3.up * 1.3f;

        public bool TryStart(Fighter f, bool byCpu = false)
        {
            var p = m.player; if (foe != null || f == null || f == p || f.isBoss || !f.Alive || f.grounded || f.pos.y < p.pos.y - 6 || p.Grounded || p.state == MoveState.Grind || p.state == MoveState.Loop) return false;
            foe = f; count++; t0 = m.now; until = m.now + Hang; hits = taken = 0; tell = 0; nextSwing = m.now + (byCpu ? 0.7f : 1.1f); anchor = p.pos; side = m.rng.Next(2) * 2 - 1;
            dir = (f.pos - p.pos).Flat(); dir = dir.sqrMagnitude < 0.01f ? p.HeadFlat() : dir.Norm(); p.duelMul = 0.45f; p.Float();
            Fx.Word(Mid(f) + Vector3.up * 0.6f, byCpu ? "SKY DUEL! HANDS UP!" : "SKY DUEL!", Cyan, 1.6f); Fx.Sound("overdrive", p.pos, 0.6f); m.SlowMo(0.35f); Fx.Haptic(true, 1, 0.12f); Fx.Haptic(false, 1, 0.12f); p.onEvent("duel"); return true;
        }

        public void OnHit(Fighter f, in Hit h)
        {
            var p = m.player;
            if (foe == null) { if (f == p && h.melee && h.source != null && m.level > 0 && m.now > cpuReady && p.state == MoveState.Air) { if (TryStart(h.source, true)) cpuReady = m.now + 16; } return; }
            if (f == foe && h.source == p)
            {
                hits++; until = Mathf.Max(until, m.now + 1.6f); if (tell > 0) { tell = 0; nextSwing = m.now + Gap; Fx.Word(Mid(f), "INTERRUPTED!", Gold, 0.9f); }
                if (hits >= Hits) Finish(p, f);
            }
            else if (f == p && h.source == foe) { if (++taken >= 5) Finish(foe, p); }
            else if (f == p || f == foe) End("BROKEN UP!");
        }

        void Finish(Fighter winner, Fighter loser)
        {
            var p = m.player; bool won = winner == p; Vector3 d = won ? Vector3.Lerp(m.left.lastSwing.sqrMagnitude > 0 ? m.LastSwing : dir, dir, 0.45f) : (-dir).WithY(-0.2f); d.y = Mathf.Clamp(d.y, -0.75f, 0.9f); d = d.Norm();
            float force = (won ? 30 : 17) / Mathf.Max(0.7f, Mathf.Sqrt(loser.weight)); foe = null; loser.Knockback(-loser.vel + d * force, won ? 1.1f : 0.35f);
            if (won) { flung.Add(new Flung { f = loser, until = m.now + 1.3f }); loser.stunUntil = m.now + 1.1f; loser.health = Mathf.Max(0, loser.health - 8); p.vel = d * -3 + Vector3.up * 7; p.AddBoost(35); m.Style(45, "smash"); m.HitStop(0.12f); m.SlowMo(0.6f); }
            Fx.Word(Mid(won ? loser : winner), won ? (d.y < -0.4f ? "METEOR SMASH!" : "SKY SMASH!") : "KNOCKED OUT OF THE SKY!", won ? Gold : Red, 2); Fx.Sound("ringout", p.pos, 1);
        }
        public void End(string word)
        {
            var f = foe; if (f == null) return; foe = null; tell = 0; m.player.vel = dir * -7 + Vector3.up * 6; f.vel = dir * 7 + Vector3.up * 5; f.stunUntil = m.now + 0.35f; Fx.Word(Mid(f), word, White, 1); Fx.Sound("block", f.pos, 0.7f);
        }

        /// <summary>Runs right after the player motor. Springs, not teleports, hold you both up.</summary>
        public void Tick(in InputFrame inp, float dt)
        {
            for (int i = flung.Count - 1; i >= 0; i--)
            {
                var q = flung[i]; float v = q.f.vel.magnitude; if (m.now > q.until || !q.f.Alive) { flung.RemoveAt(i); continue; }
                if (q.last - v > 9) { flung.RemoveAt(i); q.f.health = Mathf.Max(0, q.f.health - 10); q.f.stunUntil = m.now + 0.9f; Fx.Word(q.f.Center, "WALL SPLAT!", White, 1.8f); Fx.Sound("punch", q.f.pos, 1); m.HitStop(0.08f); } else q.last = v;
            }
            var p = m.player; var f = foe; if (f == null) { p.duelMul = 1; return; }
            if (!f.Alive || !p.Alive || p.Grounded || p.state == MoveState.Homing || p.state == MoveState.Grind || p.state == MoveState.Anchor || !m.fighters.Contains(f)) { foe = null; return; }
            if (m.now - t0 > 0.4f && tell == 0 && (inp.dash.Pressed || inp.jump.Pressed)) { foe = null; f.stunUntil = m.now + 0.25f; return; }
            if (m.now > until) { End("BREAK!"); return; }
            anchor.y += dt * 0.35f; p.vel = Vector3.Lerp(p.vel, ((anchor - p.pos) * 7).ClampLen(9), Mathf.Min(1, 9 * dt)); p.vel.y += SimWorld.Gravity * m.world.grav * dt * p.def.grav; p.Refill();
            Vector3 want = p.pos + dir * (Dist + f.radius) + new Vector3(-dir.z, 0, dir.x) * (Mathf.Sin((m.now - t0) * 2.3f) * 0.22f * side);
            f.vel = Vector3.Lerp(f.vel, ((want - f.pos) * 11).ClampLen(24), Mathf.Min(1, 14 * dt)); f.stunUntil = m.now + 0.12f; f.yaw = Mathf.Atan2(-dir.x, -dir.z) * Mathf.Rad2Deg;
            if (tell == 0 && m.now > nextSwing) { tell = m.now + Tell; f.attackUntil = tell; Fx.Word(f.pos + Vector3.up * 2.1f, "!", Red, 1.3f); Fx.Sound("whoosh", f.pos, 0.5f); }
            else if (tell > 0 && m.now >= tell)
            {
                tell = 0; nextSwing = m.now + Gap * (0.8f + (float)m.rng.NextDouble() * 0.5f); if (Guarding(inp)) { nextSwing += 0.35f; Fx.Word(Mid(f), "BLOCKED!", Cyan, 1); Fx.Sound("block", p.pos, 0.9f); return; }
                p.TakeHit(new Hit(2.6f * f.def.punch, 0, 0, -dir, p.Center, f, true) { kbScale = 0 });
            }
        }
        /// <summary>Both fists up between your face and theirs.</summary>
        bool Guarding(in InputFrame i)
        {
            if (m.flat) return i.slide.Held; bool G(Vector3 h, Vector3 v, in InputFrame q) { Vector3 o = h - q.headPos; return o.y > -0.38f && o.magnitude < 0.6f && Vector3.Dot(o, q.headRot * Vector3.forward) > 0.12f && v.magnitude < 1.6f; }
            return G(i.left.pos, m.left.vel, i) && G(i.right.pos, m.right.vel, i);
        }
    }
}
