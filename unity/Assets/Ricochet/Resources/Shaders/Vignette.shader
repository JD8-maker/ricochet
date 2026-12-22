// Comfort tunnel: a small sphere stuck to your head that darkens the edges when you go fast. +Z = straight ahead.
Shader "Ricochet/Vignette" {
    Properties { _Intensity ("Intensity", Range(0,1)) = 0 _Color ("Color", Color) = (0.02,0.02,0.05,1) }
    SubShader { Tags { "RenderType"="Transparent" "Queue"="Overlay" } Blend SrcAlpha OneMinusSrcAlpha ZWrite Off ZTest Always Cull Off Pass {
        CGPROGRAM
        #pragma vertex vert
        #pragma fragment frag
        #pragma multi_compile_instancing
        #include "RcCommon.cginc"
        float _Intensity; float4 _Color;
        struct v2f { float4 pos : SV_POSITION; float3 d : TEXCOORD0; UNITY_VERTEX_OUTPUT_STEREO };
        v2f vert(a2v v) { v2f o; UNITY_SETUP_INSTANCE_ID(v); UNITY_INITIALIZE_OUTPUT(v2f, o); UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(o); o.pos = UnityObjectToClipPos(v.vertex); o.d = v.vertex.xyz; return o; }
        fixed4 frag(v2f i) : SV_Target { UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(i); float d = normalize(i.d).z, inner = lerp(0.2, 0.85, _Intensity); return fixed4(RcOut(_Color.rgb), saturate((inner - d) / 0.25) * saturate(_Intensity * 3)); }
        ENDCG
    } }
}
