// Health, hits, stun and launch rules shared by the player, CPUs and bosses. Ported from js/combat.js.
using System;
using System.Collections.Generic;
using UnityEngine;

namespace Ricochet
{
    public struct Hit
    {
        public float damage, baseKb, growth, kbScale; public Vector3 dir, point; public Fighter source; public bool melee;
        public Hit(float damage, float baseKb, float growth, Vector3 dir, Vector3 point, Fighter source, bool melee = false) { this.damage = damage; this.baseKb = baseKb; this.growth = growth; kbScale = 1; this.dir = dir; this.point = point; this.source = source; this.melee = melee; }
    }

    public abstract class Fighter
    {
        public SimWorld world; public Match match; public FighterDef def; public string label;
        public Vector3 pos, vel, spawn; public float yaw;      // yaw in degrees, 0 = +Z
        public float radius = 0.35f, height = 1.8f, weight = 1, health = 100, maxHealth = 100, stunUntil = -99, lastDamage, attackUntil = -99; public int team, kos, falls, rings;
        public float duelMul = 1, fireBonus = 1, scale = 1; public bool grounded, isBoss, eliminated; public readonly Dictionary<Vault, float> vaultSeen = new Dictionary<Vault, float>(); public Fighter lastHitBy; public float lastHitAt = -99, comboUntil = -99, clock; public int comboCount;
        Fighter lastMeleeOn; float lastMeleeAt = -99;
        public bool Alive => !eliminated && health > 0;
        public Vector3 Center => pos + Vector3.up * (height * 0.5f);
        public Vector3 Facing => new Vector3(Mathf.Sin(yaw * Mathf.Deg2Rad), 0, Mathf.Cos(yaw * Mathf.Deg2Rad));
        public abstract void Knockback(Vector3 dv, float hitstun);
        /// <summary>TURTLE's shell stops most of what comes from behind. BEAN can't be shot mid-dash.</summary>
        public virtual float Guard(in Hit h)
        {
            if (def == null) return 1; if (def.special == "bean" && !h.melee && Dashing) return 0;
            Vector3 d = h.dir.Flat(); return def.special == "shell" && d.sqrMagnitude > 1e-4f && Vector3.Dot(d.Norm(), Facing) > 0.35f ? 0.35f : 1;
        }
        public virtual bool Dashing => false;

        /// <returns>true if the hit landed (not blocked by team rules, death or a clash)</returns>
        public bool TakeHit(Hit h)
        {
            if (h.source != null && h.source.team == team) return false;
            if (!Alive) return false;
            var src = h.source; float now = clock; lastHitBy = src; lastHitAt = now;
            float guard = Guard(h);
            if (h.melee && src != null && !isBoss && !src.isBoss && lastMeleeOn == src && now - lastMeleeAt < 0.18f)
            {   // CLASH: two melee hits on each other at once cancel, both get shoved apart
                lastMeleeOn = null; src.lastMeleeOn = null; Vector3 push = (pos - src.pos).Flat(); if (push.sqrMagnitude < 1e-4f) push = Vector3.right; push = push.Norm() * 9;
                Knockback(push.WithY(3), 0.2f); src.Knockback((-push).WithY(3), 0.2f); Fx.Word(h.point, "CLASH!", new Color32(255, 255, 255, 255), 1.2f); Fx.Sound("block", h.point); return false;
            }
            if (h.melee && src != null) { src.lastMeleeOn = this; src.lastMeleeAt = now; }
            float dmg = Mathf.Max(0, h.damage * guard * (h.melee ? 1.15f : 1) * (src != null ? src.duelMul : 1)); lastDamage = dmg * 2; health = Mathf.Max(0, health - lastDamage);
            float kb = (h.baseKb * guard + 8 * guard + h.growth * guard * 0.025f) / Mathf.Max(0.1f, weight) * Mathf.Max(0, h.kbScale);
            Vector3 d = h.dir.sqrMagnitude < 1e-6f ? Vector3.up : h.dir.Norm(); d.y = Mathf.Max(d.y, 0.25f); d = d.Norm();
            bool combo = src != null && now < comboUntil; float kf = combo ? kb * 0.72f : kb;
            if (kf > 0) Knockback(d * kf, 0.28f + kb * 0.02f + (combo ? 0.15f : 0));
            if (src != null) { comboUntil = now + 1.4f; comboCount = combo ? comboCount + 1 : 1; }
            if (guard < 1) { Fx.Word(h.point, "BLOCK", new Color32(128, 230, 255, 255), 0.7f); Fx.Sound("block", h.point); }
            else
            {
                if (comboCount >= 2) Fx.Word(h.point + Vector3.up * 0.6f, comboCount + " HIT COMBO!", new Color32(255, 61, 242, 255), Mathf.Min(1.8f, 0.8f + comboCount * 0.15f));
                Fx.Word(h.point, h.kbScale > 0 ? (kb > 18 ? "KA-POW!" : kb > 9 ? "WHAM!" : "POW") : null, new Color32(255, 230, 51, 255), Mathf.Clamp(kb / 12, 0.6f, 1.6f));
                Fx.Sound("punch", h.point, Mathf.Clamp(kb / 15, 0.25f, 1));
            }
            match?.OnHit(this, h); return true;
        }

        /// <summary>Freeze in place so close-up follow-ups land. Bosses shrug it off.</summary>
        public void Stun(float secs)
        {
            if (isBoss) return;
            stunUntil = Mathf.Max(stunUntil, clock + secs); vel = new Vector3(0, Mathf.Min(Mathf.Max(vel.y, 1.5f), 3), 0);
            Fx.Word(pos + Vector3.up * (height + 0.3f), "STUNNED!", new Color32(255, 240, 107, 255), 0.8f);
        }
        public void Heal(float hp) { if (Alive) health = Mathf.Min(maxHealth, health + hp); }
    }

    /// <summary>The core reports what happened through here; the Unity layer turns it into particles, comic words, sound and haptics.</summary>
    public static class Fx
    {
        public static Action<Vector3, string, Color32, float> OnWord; public static Action<string, Vector3, float> OnSound; public static Action<bool, float, float> OnHaptic;
        public static void Word(Vector3 p, string text, Color32 c, float size) => OnWord?.Invoke(p, text, c, size);
        public static void Sound(string id, Vector3 p, float vol = 0.8f) => OnSound?.Invoke(id, p, vol);
        public static void Haptic(bool left, float amp, float secs) => OnHaptic?.Invoke(left, amp, secs);
    }
}
