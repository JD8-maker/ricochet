// A cartoon fighter: body plus four swinging limbs, animated from what the simulation says they're doing. Port of animateFigure().
using UnityEngine;

namespace Ricochet
{
    public sealed class FighterView
    {
        public readonly GameObject root; public readonly FighterDef def; readonly Transform body; readonly Transform[] limb = new Transform[4]; readonly MeshRenderer[] skins; readonly Label name; readonly MaterialPropertyBlock block = new MaterialPropertyBlock();
        GameObject gunGo; GunDef gun; float time, flash, lastHp = -1, aim; static readonly int Flash = Shader.PropertyToID("_Flash");
        static readonly System.Collections.Generic.Dictionary<object, Mesh> meshes = new System.Collections.Generic.Dictionary<object, Mesh>();
        public static Mesh Cached(object key, in MeshData d) { if (!meshes.TryGetValue(key, out var m) || m == null) meshes[key] = m = Art.Build(d); return m; }

        /// <summary>The starter blaster has no model in the web game (it's drawn on the glove there), so build one.</summary>
        public static Mesh GunMesh(GunDef g)
        {
            if (g.mesh.pos.Length > 0) return Cached(g, g.mesh); if (meshes.TryGetValue(g, out var m) && m != null) return m; Color32 body = Art.Inked(new Color32(236, 238, 248, 255)), dark = Art.Inked(new Color32(60, 58, 84, 255)), lit = Art.Glow(new Color32(255, 255, 255, 255), 1);
            return meshes[g] = new Geo().Box(new Vector3(0, 0.045f, 0.06f), new Vector3(0.055f, 0.07f, 0.24f), body).Box(new Vector3(0, -0.03f, -0.02f), new Vector3(0.04f, 0.11f, 0.05f), dark).Tube(new Vector3(0, 0.05f, 0.18f), new Vector3(0, 0.05f, 0.27f), 0.024f, 0.03f, 8, dark).Tube(new Vector3(0, 0.05f, 0.262f), new Vector3(0, 0.05f, 0.275f), 0.022f, 0.022f, 8, lit).Box(new Vector3(0, 0.086f, 0.04f), new Vector3(0.02f, 0.014f, 0.16f), lit).Bake("blaster");
        }

        public FighterView(FighterDef d, Transform parent, bool label = true, bool legsOnly = false)
        {
            def = d; root = Art.Node("Fighter " + d.id, parent); body = Art.Node("body", root.transform).transform; time = d.id.Length * 1.3f;
            if (!legsOnly) Art.Show(body.gameObject, Cached(d.torso.pos, d.torso), Art.Toon, Art.Ink);
            for (int i = legsOnly ? 2 : 0; i < 4; i++) { var g = Art.Prop("limb" + i, body, Cached(d.limbs[i].pos, d.limbs[i])); g.transform.localPosition = d.pivots[i]; limb[i] = g.transform; }
            skins = root.GetComponentsInChildren<MeshRenderer>(); if (label) { name = new Label("name", root.transform, 0.26f, TextAnchor.LowerCenter); name.Set(d.name, Color.white); }
        }

        public void Animate(float dt, float speed, float vy, bool grounded, float attack, bool kick, bool hit)
        {
            float run = Mathf.Clamp01(speed / 12), idle = 1 - run, air = grounded ? 0 : 1, jab = Mathf.Clamp01(attack), k = kick ? jab : 0; time += dt * (5 + run * 8); float st = Mathf.Sin(time) * run, br = Mathf.Sin(time * 0.8f), sway = Mathf.Sin(time * 0.45f) * 0.035f * idle;
            Rot(2, st * 0.82f + air * (vy > 2 ? -0.38f : 0.28f) + k * 1.18f, 0); Rot(3, -st * 0.82f + air * (vy > 2 ? 0.22f : -0.34f) - k * 0.25f, 0);
            Rot(0, -st * 0.48f + sway - jab * (kick ? 0.15f : 0.5f) + (hit ? -0.55f : 0), (hit ? -0.22f : 0) + jab * 0.12f); Rot(1, Mathf.Lerp(st * 0.48f - sway + jab * (kick ? -0.3f : 1.45f) + (hit ? -0.55f : 0), 1.45f, aim), (hit ? 0.22f : 0) - jab * 0.12f);
            body.localPosition = new Vector3(0, grounded ? Mathf.Abs(Mathf.Sin(time * 2)) * 0.045f * run + br * 0.012f * idle : 0.055f + Mathf.Sin(time) * 0.025f, 0); body.localRotation = Quaternion.Euler((hit ? -12.6f : Mathf.Min(11.5f, speed * 0.46f) + jab * 7), 0, (Mathf.Sin(time) * 0.035f * run + br * 0.012f * idle) * Mathf.Rad2Deg);
        }
        // web angles are right handed (-Z forward); mirrored to +Z forward the X rotation changes sign
        void Rot(int i, float x, float z) { if (limb[i] != null) limb[i].localRotation = Quaternion.Euler(-x * Mathf.Rad2Deg, 0, z * Mathf.Rad2Deg); }

        public void Follow(Fighter f, float now, float dt, Vector3 eye)
        {
            bool on = f.Alive; if (root.activeSelf != on) root.SetActive(on); if (!on) { lastHp = -1; return; }
            root.transform.SetPositionAndRotation(f.pos, Quaternion.Euler(0, f.yaw, 0)); root.transform.localScale = Vector3.one * f.scale; var b = f as Bot; bool stunned = now < f.stunUntil, kick = b != null && b.kicking;
            float attack = now < f.attackUntil ? 1 - Mathf.Clamp01((f.attackUntil - now) / 0.45f) : b != null && b.windup > 0 ? 0.5f : 0; aim = Mathf.MoveTowards(aim, b != null && b.gun != null && !stunned && attack <= 0 && b.target != null ? 1 : 0, dt * 5);
            Animate(dt, f.vel.FlatLen(), f.vel.y, f.grounded, attack, kick, stunned); if (stunned) root.transform.Rotate(0, Mathf.Sin(now * 40) * 5, 0);
            if (lastHp >= 0 && f.health < lastHp - 0.1f) flash = 1; lastHp = f.health; if (flash > 0 || block.isEmpty) { flash = Mathf.Max(0, flash - dt * 7); block.SetFloat(Flash, flash); foreach (var s in skins) s.SetPropertyBlock(block); }
            SetGun(b != null && !b.isBoss ? b.gun : null); if (name == null) return; name.t.localPosition = new Vector3(0, 2.25f, 0); Vector3 d = name.t.position - eye; float far = d.magnitude; name.On(far > 1.5f && far < 70); if (far < 0.01f) return; name.t.rotation = Quaternion.LookRotation(d); name.Size(Mathf.Clamp(far * 0.022f, 0.16f, 0.9f) / f.scale);
        }
        public static void TintGun(GameObject o, GunDef g) { var b = new MaterialPropertyBlock(); b.SetColor("_Tint", Color.Lerp(Color.white, g.color, 0.55f)); o.GetComponent<MeshRenderer>().SetPropertyBlock(b); }
        public void Tag(string s, Color c) => name?.Set(s, c);
        void SetGun(GunDef g)
        {
            if (g == gun) return; gun = g; Art.Kill(gunGo); gunGo = null; if (g == null || limb[1] == null) return; float len = 0; foreach (var p in def.limbs[1].pos) len = Mathf.Min(len, p.y);
            gunGo = Art.Prop("gun", limb[1], GunMesh(g)); gunGo.transform.localPosition = new Vector3(0, len * 0.92f, 0.05f); gunGo.transform.localRotation = Quaternion.Euler(90, 0, 0); gunGo.transform.localScale = Vector3.one * 1.25f; TintGun(gunGo, g);
        }
        /// <summary>Draw after the menu panel (which ignores depth) so the preview isn't hidden behind it.</summary>
        public void OnTop() { var t = new Material(Art.Toon) { renderQueue = 4015 }; var k = new Material(Art.Ink) { renderQueue = 4014 }; k.SetFloat("_Width", 0.012f); foreach (var s in skins) s.sharedMaterials = new[] { t, k }; }
        public void Kill() => Art.Kill(root);
    }
}
