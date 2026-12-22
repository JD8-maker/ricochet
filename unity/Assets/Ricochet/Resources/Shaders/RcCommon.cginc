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
// 3-band cartoon light. glow 0..1 skips the shading.
float3 RcToon(float3 base, float3 n, float glow) {
    float l = dot(n, _RcSunDir.xyz); float band = l > 0.45 ? 1.0 : l > 0.02 ? 0.82 : 0.62;
    float3 amb = lerp(_RcGround.rgb, _RcSky.rgb, n.y * 0.5 + 0.5);
    float3 lit = base * (band + 0.04) * lerp(float3(1, 1, 1), amb, 0.35);
    return lerp(lit, base * 1.08, glow);
}
float3 RcFogMix(float3 c, float3 world) { float d = distance(world, _WorldSpaceCameraPos); return lerp(c, _RcFogCol.rgb, _RcFog.z * saturate((d - _RcFog.x) / max(1, _RcFog.y - _RcFog.x)) * 0.92); }
// vertex alpha byte: low 7 bits = glow, top bit = "this gets an ink outline"
float RcBits(float a) { return floor(a * 255 + 0.5); }
float RcGlow(float a) { float b = RcBits(a); return (b >= 128 ? b - 128 : b) / 127; }
float RcInk(float a) { return RcBits(a) >= 128 ? 1 : 0; }
