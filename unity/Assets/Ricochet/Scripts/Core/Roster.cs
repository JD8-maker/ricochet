using System.Collections.Generic;
using System.IO;
using UnityEngine;

namespace Ricochet
{
    public sealed class FighterDef
    {
        public string id, name, role, blurb, plus, minus, special; public int jumps, airDashes;
        public float speed, grav, weight, punch, boost, boostRegen, dash; public Color32 body, accent, shoe, glove, extra;
        public MeshData torso; public readonly Vector3[] pivots = new Vector3[4]; public readonly MeshData[] limbs = new MeshData[4]; // left arm, right arm, left leg, right leg

        public static List<FighterDef> Load(byte[] data)
        {
            var l = new List<FighterDef>(); using var r = new BinaryReader(new MemoryStream(data)); int n = r.ReadInt32();
            for (int i = 0; i < n; i++)
            {
                var f = new FighterDef { id = r.ReadString(), name = r.ReadString(), role = r.ReadString(), blurb = r.ReadString(), plus = r.ReadString(), minus = r.ReadString(), special = r.ReadString(), jumps = r.ReadInt32(), airDashes = r.ReadInt32(),
                    speed = r.ReadSingle(), grav = r.ReadSingle(), weight = r.ReadSingle(), punch = r.ReadSingle(), boost = r.ReadSingle(), boostRegen = r.ReadSingle(), dash = r.ReadSingle(),
                    body = SimWorld.C(r), accent = SimWorld.C(r), shoe = SimWorld.C(r), glove = SimWorld.C(r), extra = SimWorld.C(r), torso = SimWorld.ReadMesh(r) };
                for (int k = 0; k < 4; k++) { f.pivots[k] = SimWorld.V(r); f.limbs[k] = SimWorld.ReadMesh(r); }
                l.Add(f);
            }
            return l;
        }
    }

    public sealed class GunDef
    {
        public string id, name; public float ammo, regen, cooldown, recoilGround, recoilAir; public Color32 color; public bool auto; public MeshData mesh;
        // what it shoots
        public float speed, gravity, radius, lifetime, maxBounces, restitution, damage, baseKb, growth, kbScale, explode, bounceGain, maxSpeed, selfKick, rideSpeed, rideMax, steer, squash; public Color32 shotColor;
        public bool pierce, boomerang, vortex, fuse, canCatch, canReflect, canRide, fly;

        /// <summary>A copy of this bullet you can stand on, whatever it was before.</summary>
        public GunDef Board() { var g = (GunDef)MemberwiseClone(); g.canRide = true; g.radius = Mathf.Max(0.35f, radius); g.rideSpeed = Mathf.Max(15, rideSpeed); g.rideMax = Mathf.Max(4, rideMax); g.steer = Mathf.Max(2.5f, steer); g.gravity = 0; g.lifetime = Mathf.Max(6, lifetime); g.boomerang = g.vortex = g.fuse = false; return g; }
        public static List<GunDef> Load(byte[] data)
        {
            var l = new List<GunDef>(); using var r = new BinaryReader(new MemoryStream(data)); int n = r.ReadInt32();
            for (int i = 0; i < n; i++)
            {
                var g = new GunDef { id = r.ReadString(), name = r.ReadString(), ammo = r.ReadSingle(), regen = r.ReadSingle(), cooldown = r.ReadSingle(), color = SimWorld.C(r), recoilGround = r.ReadSingle(), recoilAir = r.ReadSingle(), auto = r.ReadByte() != 0,
                    speed = r.ReadSingle(), gravity = r.ReadSingle(), radius = r.ReadSingle(), lifetime = r.ReadSingle(), maxBounces = r.ReadSingle(), restitution = r.ReadSingle(), damage = r.ReadSingle(), baseKb = r.ReadSingle(), growth = r.ReadSingle(), kbScale = r.ReadSingle(),
                    explode = r.ReadSingle(), bounceGain = r.ReadSingle(), maxSpeed = r.ReadSingle(), selfKick = r.ReadSingle(), shotColor = SimWorld.C(r) };
                int f = r.ReadByte(); g.pierce = (f & 1) != 0; g.boomerang = (f & 2) != 0; g.vortex = (f & 4) != 0; g.fuse = (f & 8) != 0; g.canCatch = (f & 16) != 0; g.canReflect = (f & 32) != 0; g.canRide = (f & 64) != 0; g.fly = (f & 128) != 0; g.rideSpeed = r.ReadSingle(); g.rideMax = r.ReadSingle(); g.steer = r.ReadSingle(); g.squash = r.ReadSingle();
                g.mesh = SimWorld.ReadMesh(r); l.Add(g);
            }
            return l;
        }
    }
}
