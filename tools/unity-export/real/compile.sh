D=/opt/unity/Editor/Data; N=$(find $D/NetCoreRuntime $D/DotNetSdk* -name dotnet -type f 2>/dev/null|head -1); C=$(find $D -name csc.dll|head -1); echo "$N $C"
M=$D/Managed/UnityEngine; refs(){ for f in $(find $D/NetStandard/ref/2.1.0 -name '*.dll') "$@"; do echo -n "-r:$f "; done; }
V="UNITY_6000;UNITY_6000_3;UNITY_6000_3_OR_NEWER;UNITY_6000_0_OR_NEWER;UNITY_5_3_OR_NEWER;ENABLE_VR;ENABLE_LEGACY_INPUT_MANAGER"
P=/p/Assets/Ricochet/Scripts
ENG=$(ls $M/UnityEngine*.dll)
echo == EDITOR; $N $C -nologo -target:library -langversion:9.0 -nostdlib -out:/tmp/g.dll "-d:$V;UNITY_EDITOR" $(refs $ENG) $P/Core/*.cs $P/Game/*.cs | sort | uniq -c | cut -c1-260 | head -40
echo == EDMENU; $N $C -nologo -target:library -langversion:9.0 -nostdlib -out:/tmp/e.dll "-d:$V;UNITY_EDITOR" $(refs $M/UnityEngine*.dll $M/UnityEditor*.dll) $P/Editor/*.cs 2>&1| cut -c1-260 | head -30
A=$(find $D/PlaybackEngines/AndroidPlayer/Variations/il2cpp -name 'UnityEngine*.dll'); echo == ANDROID; $N $C -nologo -target:library -langversion:9.0 -nostdlib -out:/tmp/a.dll "-d:$V;UNITY_ANDROID" $(refs $A) $P/Core/*.cs $P/Game/*.cs | grep -v CS0618 | cut -c1-260 | head -30
ls -la /tmp/*.dll
find $D /opt/unity/Editor -name 'UnityShaderCompiler*' | sort -u; ls $D/Resources/PackageManager $D/Resources/PackageManager/*| head -80
