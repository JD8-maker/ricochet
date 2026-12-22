// Comic outline: the same mesh again, inside out and a bit fatter. Vertices without the ink bit collapse to nothing.
Shader "Ricochet/Ink" {
    Properties { _Width ("Width", Float) = 0.02 }
    SubShader { Tags { "RenderType"="Opaque" "Queue"="Geometry+1" } Cull Front Pass {
        CGPROGRAM
        #pragma vertex vert
        #pragma fragment frag
        #pragma multi_compile_instancing
        #include "RcCommon.cginc"
        float _Width;
        struct v2f { float4 pos : SV_POSITION; float3 w : TEXCOORD0; UNITY_VERTEX_OUTPUT_STEREO };
        v2f vert(a2v v) { v2f o; UNITY_SETUP_INSTANCE_ID(v); UNITY_INITIALIZE_OUTPUT(v2f, o); UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(o);
            float3 w = mul(unity_ObjectToWorld, v.vertex).xyz; float d = distance(w, _WorldSpaceCameraPos); w += UnityObjectToWorldNormal(v.normal) * _Width * clamp(d * 0.12, 0.35, 3);
            o.w = w; o.pos = RcInk(v.color.a) > 0.5 ? mul(UNITY_MATRIX_VP, float4(w, 1)) : float4(0, 0, 0, 0); return o; }
        fixed4 frag(v2f i) : SV_Target { UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(i); return fixed4(RcOut(RcFogMix(float3(0.05, 0.04, 0.09), i.w)), 1); }
        ENDCG
    } }
}
