// Unlit, see-through vertex colours: bars, ropes, trails, the storm wall, menu panels. _ZTest 8 = always on top (HUD).
Shader "Ricochet/Flat" {
    Properties { [Enum(UnityEngine.Rendering.CompareFunction)] _ZTest ("ZTest", Float) = 4 }
    SubShader { Tags { "RenderType"="Transparent" "Queue"="Transparent" "IgnoreProjector"="True" } Blend SrcAlpha OneMinusSrcAlpha ZWrite Off Cull Off ZTest [_ZTest] Pass {
        CGPROGRAM
        #pragma vertex vert
        #pragma fragment frag
        #pragma multi_compile_instancing
        #include "RcCommon.cginc"
        struct v2f { float4 pos : SV_POSITION; float4 col : COLOR; UNITY_VERTEX_OUTPUT_STEREO };
        v2f vert(a2v v) { v2f o; UNITY_SETUP_INSTANCE_ID(v); UNITY_INITIALIZE_OUTPUT(v2f, o); UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(o); o.pos = UnityObjectToClipPos(v.vertex); o.col = v.color; return o; }
        fixed4 frag(v2f i) : SV_Target { UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(i); return fixed4(RcOut(i.col.rgb), i.col.a); }
        ENDCG
    } }
}
