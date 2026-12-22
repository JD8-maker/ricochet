Shader "Ricochet/Sky" {
    Properties { _Top ("Top", Color) = (0.2,0.5,1,1) _Horizon ("Horizon", Color) = (0.8,0.9,1,1) _Bottom ("Bottom", Color) = (0.3,0.5,0.9,1) _Sun ("Sun colour", Color) = (1,1,0.8,1) _SunSize ("Sun size", Float) = 0.04 _Glow ("Glow", Float) = 0.4 _Stars ("Stars", Range(0,1)) = 0 }
    SubShader { Tags { "Queue"="Background" "RenderType"="Background" "PreviewType"="Skybox" } Cull Off ZWrite Off Pass {
        CGPROGRAM
        #pragma vertex vert
        #pragma fragment frag
        #pragma multi_compile_instancing
        #include "RcCommon.cginc"
        float4 _Top, _Horizon, _Bottom, _Sun; float _SunSize, _Glow, _Stars;
        struct v2f { float4 pos : SV_POSITION; float3 d : TEXCOORD0; UNITY_VERTEX_OUTPUT_STEREO };
        v2f vert(a2v v) { v2f o; UNITY_SETUP_INSTANCE_ID(v); UNITY_INITIALIZE_OUTPUT(v2f, o); UNITY_INITIALIZE_VERTEX_OUTPUT_STEREO(o); o.pos = UnityObjectToClipPos(v.vertex); o.d = v.vertex.xyz; return o; }
        fixed4 frag(v2f i) : SV_Target { UNITY_SETUP_STEREO_EYE_INDEX_POST_VERTEX(i); float3 d = normalize(i.d);
            float3 c = d.y > 0 ? lerp(_Horizon.rgb, _Top.rgb, pow(saturate(d.y), 0.55)) : lerp(_Horizon.rgb, _Bottom.rgb, pow(saturate(-d.y), 0.4));
            if (d.y > 0.02) { float2 k = d.xz / (d.y + 0.16) * 1.3 + _RcFog.w * 0.012; float m = RcNoise(k) * 0.55 + RcNoise(k * 2.3 + 7) * 0.3 + RcNoise(k * 5.1 + 3) * 0.15, up = saturate((d.y - 0.02) * 6);
                float3 puff = lerp(_Horizon.rgb, float3(1, 1, 1), 0.7) * lerp(0.86, 1.04, smoothstep(0.5, 0.75, m)); c = lerp(c, puff, (1 - _Stars) * smoothstep(0.5, 0.68, m) * up * 0.8); c += _Stars * smoothstep(0.45, 0.85, m) * up * (_Horizon.rgb * 0.45 + _Sun.rgb * 0.12); }
            float3 q = floor(d * 160); float h = frac(sin(dot(q, float3(12.9898, 78.233, 37.719))) * 43758.5453); c += _Stars * step(0.9975, h) * saturate(d.y * 4 + 0.3) * 0.8;
            float s = dot(d, _RcSunDir.xyz), edge = 1 - _SunSize * _SunSize * 0.5; c += _Sun.rgb * _Glow * (pow(saturate(s), 60) + 0.35 * pow(saturate(s), 6)); c = lerp(c, _Sun.rgb, smoothstep(edge - 0.0004, edge, s));
            return fixed4(RcOut(c), 1); }
        ENDCG
    } }
}
