Shader "Ricochet/Toon" {
    Properties { _Tint ("Tint", Color) = (1,1,1,1) _Flash ("Flash", Range(0,1)) = 0 _Gloss ("Gloss", Range(0,1)) = 0.6 _Detail ("World detail", Range(0,1)) = 0 }
    SubShader { Tags { "RenderType"="Opaque" "Queue"="Geometry" } Pass {
        CGPROGRAM
        #pragma vertex vert
        #pragma fragment frag
        #pragma multi_compile_instancing
        #include "RcCommon.cginc"
        fixed4 _Tint; float _Flash, _Gloss, _Detail;
        struct v2f { float4 pos : SV_POSITION; float4 col : COLOR; float3 n : TEXCOORD0; float3 w : TEXCOORD1; UNITY_VERTEX_OUTPUT_STEREO };
        v2f vert(a2v v) { v2f o; UNITY_SETUP_INSTANCE_ID(v); UNITY_INITIALIZE_OUTPUT(v2f, o); UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(o);
            o.w = mul(unity_ObjectToWorld, v.vertex).xyz; o.pos = mul(UNITY_MATRIX_VP, float4(o.w, 1)); o.n = UnityObjectToWorldNormal(v.normal); o.col = float4(v.color.rgb, RcGlow(v.color.a)); return o; }
        fixed4 frag(v2f i) : SV_Target { UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(i); float3 c = RcShade(i.col.rgb * _Tint.rgb, normalize(i.n), i.w, i.col.a, _Gloss, _Detail); c = lerp(c, 1, _Flash); return fixed4(RcOut(RcFogMix(c, i.w)), 1); }
        ENDCG
    } }
}
