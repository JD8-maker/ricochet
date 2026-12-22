// Shared by every RICOCHET shader. Lighting comes from our own globals (set per map), so this looks the same in the
// Built-in pipeline and in URP, in Gamma or Linear colour, on a monitor or in both eyes of a headset.
#include "UnityCG.cginc"
float4 _RcSunDir, _RcSky, _RcGround, _RcFogCol, _RcFog; // _RcFog: x near, y far, z on/off, w time
struct a2v { float4 vertex : POSITION; float3 normal : NORMAL; fixed4 color : COLOR; float4 uv : TEXCOORD0; UNITY_VERTEX_INPUT_INSTANCE_ID };
float3 RcOut(float3 c) {
#ifdef UNITY_COLORSPACE_GAMMA
    return c;
#else
    return GammaToLinearSpace(saturate(c));
#endif
}
float RcHash(float2 p) { p = frac(p * float2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return frac((p.x + p.y) * p.x); }
float RcNoise(float2 p) { float2 i = floor(p), f = frac(p); f = f * f * (3 - 2 * f); return lerp(lerp(RcHash(i), RcHash(i + float2(1, 0)), f.x), lerp(RcHash(i + float2(0, 1)), RcHash(i + float2(1, 1)), f.x), f.y); }
// Per-pixel cartoon light: 3 bands with soft edges, cool shadows, a rim of sky light and a glossy highlight.
// glow 0..1 skips the shading. gloss = how shiny. detail = world-space wear and panel seams (only for things that never move).
float3 RcShade(float3 base, float3 n, float3 w, float glow, float gloss, float detail) {
    float3 v = _WorldSpaceCameraPos - w; float d = length(v); v /= max(d, 0.001);
    if (detail > 0) {
        float3 a = abs(n); float2 uv = a.y > 0.6 ? w.xz : a.x > a.z ? w.zy : w.xy; float near = saturate(1 - d / 70) * detail;
        base *= lerp(1, 0.86 + 0.26 * (RcNoise(uv * 0.23) * 0.6 + RcNoise(uv * 1.3) * 0.4), detail);
        float2 g = (0.5 - abs(frac(uv / 4) - 0.5)) * 4; float e = 0.012 + d * 0.0016; float seam = 1 - smoothstep(e, e * 2.2, min(g.x, g.y));
        base *= 1 - seam * 0.2 * near * step(0.985, max(a.x, max(a.y, a.z)));
    }
    float l = dot(n, _RcSunDir.xyz), sun = smoothstep(-0.04, 0.1, l) * 0.5 + smoothstep(0.36, 0.52, l) * 0.5;
    float3 amb = lerp(_RcGround.rgb, _RcSky.rgb, n.y * 0.5 + 0.5), lit = base * lerp(amb * float3(0.6, 0.62, 0.74), float3(1.06, 1.04, 1), sun);
    float rim = 1 - saturate(dot(n, v)); lit += _RcSky.rgb * (rim * rim * rim * gloss * (0.3 + 0.35 * saturate(n.y + 0.4)));
    lit += smoothstep(0.92, 0.97, dot(n, normalize(v + _RcSunDir.xyz))) * sun * gloss * 0.55;
    return lerp(lit, base * 1.08, glow);
}
float3 RcFogMix(float3 c, float3 world) { float d = distance(world, _WorldSpaceCameraPos); return lerp(c, _RcFogCol.rgb, _RcFog.z * saturate((d - _RcFog.x) / max(1, _RcFog.y - _RcFog.x)) * 0.92); }
// vertex alpha byte: low 7 bits = glow, top bit = "this gets an ink outline"
float RcBits(float a) { return floor(a * 255 + 0.5); }
float RcGlow(float a) { float b = RcBits(a); return (b >= 128 ? b - 128 : b) / 127; }
float RcInk(float a) { return RcBits(a) >= 128 ? 1 : 0; }
