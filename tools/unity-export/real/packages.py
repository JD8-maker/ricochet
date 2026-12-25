import json,os,glob,re,subprocess,sys
D='/opt/unity/Editor/Data';W='/tmp/pk';os.makedirs(W,exist_ok=True)
vers={}
for n in ['inputsystem','xr.management','xr.openxr','xr.core-utils','xr.legacyinputhelpers']:
    t=glob.glob(f'{D}/Resources/PackageManager/Editor/com.unity.{n}-*.tgz')[0];d=f'{W}/{n}';os.makedirs(d,exist_ok=True);subprocess.run(['tar','xzf',t,'-C',d]);vers['com.unity.'+n]=json.load(open(d+'/package/package.json'))['version']
print(vers)
asm={};guid={}
for r in [W,'/p/Assets']:
    for f in glob.glob(r+'/**/*.asmdef',recursive=True):
        j=json.load(open(f,encoding='utf-8-sig'));j['dir']=os.path.dirname(f);asm[j['name']]=j
        if os.path.exists(f+'.meta'):guid[re.search('guid: (\w+)',open(f+'.meta').read())[1]]=j['name']
ns=glob.glob(D+'/NetStandard/ref/2.1.0/*.dll')+glob.glob(D+'/NetStandard/compat/2.1.0/shims/netfx/*.dll')+glob.glob(D+'/NetStandard/Extensions/2.0.0/*.dll')
ns=[n for n in ns if 'Win32.Registry' not in n]
mods=glob.glob(D+'/Managed/UnityEngine/*.dll');csc=[D+'/NetCoreRuntime/dotnet',D+'/DotNetSdkRoslyn/csc.dll','-nologo','-target:library','-langversion:9.0','-nostdlib','-unsafe','-nowarn:0618,0649,0169,0414,0067,0436']
base='DEBUG TRACE UNITY_EDITOR UNITY_EDITOR_LINUX UNITY_ANDROID UNITY_6000 UNITY_6000_3 UNITY_6000_3_31 ENABLE_VR ENABLE_INPUT_SYSTEM ENABLE_IMGUI UNITY_INCLUDE_TESTS_NO PLATFORM_ANDROID'.split()
base+=[f'UNITY_{y}_{m}_OR_NEWER' for y in range(2017,2024) for m in range(1,5)]+[f'UNITY_6000_{m}_OR_NEWER' for m in range(4)]+['UNITY_5_3_OR_NEWER']
open(W+'/xr.openxr/package/Editor/Stub.cs','w').write('namespace Microsoft.Win32{class RegistryKey:System.IDisposable{public RegistryKey OpenSubKey(string s,bool b=false)=>null;public object GetValue(string s,object d=null)=>d;public string[] GetValueNames()=>null;public void SetValue(string a,object b){}public RegistryKey CreateSubKey(string a)=>null;public void Close(){}public void Dispose(){}}static class Registry{public static RegistryKey LocalMachine,CurrentUser;public static object GetValue(string a,string b,object c)=>c;}}')
def ver(v): return tuple(int(x) for x in re.findall(r'\d+',v)[:3])
def ok(v,e):
    v=ver(v);m=re.match(r'^([\[\(])([^,]*),?([^\]\)]*)([\]\)])$',e.replace(' ',''))
    if not m:return v>=ver(e)+(0,)*(3-len(ver(e))) if e else True
    a,b=m[2],m[3];P=lambda s:ver(s)+(0,)*(3-len(ver(s)))
    return (not a or (v>=P(a) if m[1]=='[' else v>P(a))) and (not b or (v<=P(b) if m[4]==']' else v<P(b)))
done={}
def build(n):
    if n in done:return done[n]
    j=asm.get(n)
    if not j:return None
    done[n]=None;ds=list(base)
    for vd in j.get('versionDefines',[]):
        v=vers.get(vd['name']) or ('6000.3.31' if vd['name']=='Unity' else ('1.0.0' if 'modules' in vd['name'] else None))
        if v and ok(v,vd['expression']):ds.append(vd['define'])
    for c in j.get('defineConstraints',[]):
        if not any((x.strip()[1:] not in ds) if x.strip()[0]=='!' else (x.strip() in ds) for x in c.split('||')):print('skip',n,c);return None
    refs=[]
    def add(r):
        r=guid.get(r[5:],r) if r.startswith('GUID:') else r;o=build(r)
        if o and o not in refs:refs.append(o)
    for r in j.get('references',[]):add(r)
    others=[a['dir'] for a in asm.values() if a is not j and a['dir'].startswith(j['dir']+'/')]
    src=[f for f in glob.glob(j['dir']+'/**/*.cs',recursive=True) if not any(f.startswith(o+'/') for o in others) and '~/' not in f]
    # unity compiles any refs that are dlls inside packages too
    dll=[f for f in glob.glob(W+'/**/*.dll',recursive=True) if b'BSJB' in open(f,'rb').read() and not f.startswith(W+'/out')]
    os.makedirs(W+'/out',exist_ok=True);out=f'{W}/out/{n}.dll';allr=list(dict.fromkeys(ns+mods+refs+[o for o in done.values() if o]+dll))
    rsp=f'{W}/out/{n}.rsp';open(rsp,'w').write('\n'.join([f'-out:{out}','-d:'+';'.join(ds)]+[f'-r:"{r}"' for r in allr]+[f'"{s}"' for s in src]))
    p=subprocess.run(csc+['@'+rsp],capture_output=True,text=True);e=[l for l in p.stdout.splitlines() if ' error ' in l or 'error CS' in l]
    print(n,len(src),'files','OK' if p.returncode==0 else f'{len(e)} ERRORS');[print('   ',l[:300]) for l in e[:8]]
    done[n]=out if p.returncode==0 else None;return done[n]
build('Ricochet.XRSetup.Editor');build('Unity.InputSystem')
P='/p/Assets/Ricochet/Scripts';asm['GameNewInput']={'name':'GameNewInput','dir':P,'references':['Unity.InputSystem']}
os.makedirs('/tmp/g');subprocess.run(f'cp {P}/Core/*.cs {P}/Game/*.cs /tmp/g',shell=True);asm['GameNewInput']['dir']='/tmp/g';build('GameNewInput')
