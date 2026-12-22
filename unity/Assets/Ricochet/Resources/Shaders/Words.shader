// TextMesh letters that respect depth (Unity's stock text shader draws through walls).
Shader "Ricochet/Words" {
    Properties { _MainTex ("Font", 2D) = "white" {} [Enum(UnityEngine.Rendering.CompareFunction)] _ZTest ("ZTest", Float) = 4 }
    SubShader { Tags { "RenderType"="Transparent" "Queue"="Transparent+10" "IgnoreProjector"="True" } Blend SrcAlpha OneMinusSrcAlpha ZWrite Off Cull Off ZTest [_ZTest] Pass {
        CGPROGRAM
        #pragma vertex vert
        #pragma fragment frag
        #pragma multi_compile_instancing
        #include "RcCommon.cginc"
        sampler2D _MainTex;
        struct v2f { float4 pos : SV_POSITION; fixed4 col : COLOR; float2 uv : TEXCOORD0; UNITY_VERTEX_OUTPUT_STEREO };
        v2f vert(a2v v) { v2f o; UNITY_SETUP_INSTANCE_ID(v); UNITY_INITIALIZE_OUTPUT(v2f, o); UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(o); o.pos = UnityObjectToClipPos(v.vertex); o.col = v.color; o.uv = v.uv.xy; return o; }
        fixed4 frag(v2f i) : SV_Target { UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(i); return fixed4(RcOut(i.col.rgb), i.col.a * tex2D(_MainTex, i.uv).a); }
        ENDCG
    } }
}
