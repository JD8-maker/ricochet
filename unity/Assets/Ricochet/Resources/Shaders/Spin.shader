// Rings and other pickups packed in one mesh. uv.xyz = its own centre, uv.w = spin speed, so the GPU does the spinning.
Shader "Ricochet/Spin" {
    SubShader { Tags { "RenderType"="Opaque" "Queue"="Geometry" } Cull Off Pass {
        CGPROGRAM
        #pragma vertex vert
        #pragma fragment frag
        #pragma multi_compile_instancing
        #include "RcCommon.cginc"
        struct v2f { float4 pos : SV_POSITION; float4 col : COLOR; float3 n : TEXCOORD0; float3 w : TEXCOORD1; UNITY_VERTEX_OUTPUT_STEREO };
        v2f vert(a2v v) { v2f o; UNITY_SETUP_INSTANCE_ID(v); UNITY_INITIALIZE_OUTPUT(v2f, o); UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(o);
            float a = _RcFog.w * v.uv.w + v.uv.x * 0.4, s = sin(a), c = cos(a); float3 p = v.vertex.xyz - v.uv.xyz; p = float3(p.x * c + p.z * s, p.y, p.z * c - p.x * s) + v.uv.xyz; float3 n = float3(v.normal.x * c + v.normal.z * s, v.normal.y, v.normal.z * c - v.normal.x * s);
            o.w = mul(unity_ObjectToWorld, float4(p, 1)).xyz; o.pos = mul(UNITY_MATRIX_VP, float4(o.w, 1)); o.n = n; o.col = float4(v.color.rgb, RcGlow(v.color.a)); return o; }
        fixed4 frag(v2f i) : SV_Target { UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(i); return fixed4(RcOut(RcFogMix(RcShade(i.col.rgb, normalize(i.n), i.w, i.col.a, 1, 0), i.w)), 1); }
        ENDCG
    } }
}
