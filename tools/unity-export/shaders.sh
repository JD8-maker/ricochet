#!/bin/bash
# Compile every RICOCHET shader with glslang (flat screen, gamma, and both-eyes-at-once VR) without needing Unity.
# usage: shaders.sh <folder holding UnityCG.cginc>   e.g. a clone of github.com/TwoTailsGames/Unity-Built-in-Shaders, CGIncludes
INC="$1"; D="$(cd "$(dirname "$0")/../../unity/Assets/Ricochet/Resources/Shaders" && pwd)"; T=$(mktemp -d); bad=0
for f in "$D"/*.shader; do n=$(basename "$f" .shader); sed -n '/CGPROGRAM/,/ENDCG/p' "$f" | grep -v 'CGPROGRAM\|ENDCG\|#pragma' | sed '1i #include "HLSLSupport.cginc"\n#include "UnityShaderVariables.cginc"' > "$T/$n.hlsl"
  for v in "" "-DUNITY_COLORSPACE_GAMMA=1" "-DINSTANCING_ON=1 -DSTEREO_INSTANCING_ON=1"; do for s in "vert vert SHADER_STAGE_VERTEX" "frag frag SHADER_STAGE_FRAGMENT"; do set -- $s
    out=$(glslangValidator -D -V --hlsl-offsets --auto-map-bindings --auto-map-locations -S $1 -e $2 -D$3=1 -DSHADER_API_D3D11=1 -DSHADER_TARGET=45 -DUNITY_VERSION=600030 $v -I"$INC" -I"$D" -o "$T/o.spv" "$T/$n.hlsl" 2>&1) || { bad=1; echo "FAIL $n $1 [$v]"; echo "$out" | grep -i error | head -4; }
  done; done; done; rm -r "$T"; [ $bad = 0 ] && echo "ALL SHADERS OK"
