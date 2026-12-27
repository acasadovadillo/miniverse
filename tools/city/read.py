# Reads the Catastro files (docs/planes/mapa/ciudad-datos) and leaves the city's window as one small pickle. In UTM 30N metres
import re,sys,pickle,collections
D,OUT=sys.argv[1],sys.argv[2]
X0,Y0,X1,Y1=750400,4427900,755400,4432900
num=lambda s:[float(v) for v in s.split()]
def feats(path,tag):
    buf=[];on=False
    for l in open(path,encoding='latin1'):
        if '<gml:featureMember' in l: buf=[];on=True
        if on: buf.append(l)
        if '</gml:featureMember' in l: on=False; yield ''.join(buf)
def rings(s):
    out=[]
    for p in re.split(r'<gml:PolygonPatch>',s)[1:]:
        ext=re.search(r'<gml:exterior>.*?<gml:posList[^>]*>([^<]*)',p,re.S); ins=re.findall(r'<gml:interior>.*?<gml:posList[^>]*>([^<]*)',p,re.S)
        f=lambda t:(lambda v:list(zip(v[::2],v[1::2])))(num(t))
        if ext: out.append((f(ext[1]),[f(i) for i in ins]))
    return out
inside=lambda P:any(X0<x<X1 and Y0<y<Y1 for e,_ in P for x,y in e[:1])
g=lambda r,s,d=None:(lambda m:m[1] if m else d)(re.search(r,s))
B={};parts=[]
for s in feats(D+'/edificios/A.ES.SDGC.BU.12900.building.gml','Building'):
    P=rings(s)
    if not P or not inside(P): continue
    i=g(r'localId>([^<]*)',s)
    B[i]=dict(rings=P,year=g(r'<bu-core2d:beginning>(-?\d+)',s),use=g(r'currentUse>([^<]*)',s),state=g(r'conditionOfConstruction>([^<]*)',s),homes=g(r'numberOfDwellings>([^<]*)',s),units=g(r'numberOfBuildingUnits>([^<]*)',s),m2=g(r'<bu-ext2d:value[^>]*>([^<]*)',s))
for s in feats(D+'/edificios/A.ES.SDGC.BU.12900.buildingpart.gml','BuildingPart'):
    P=rings(s)
    if P and inside(P): parts.append((g(r'localId>([^<]*)',s).split('_part')[0],int(g(r'numberOfFloorsAboveGround>(\d+)',s,'0')),int(g(r'numberOfFloorsBelowGround>(\d+)',s,'0')),P))
A=[];T={}
for s in feats(D+'/direcciones/A.ES.SDGC.AD.12900.gml','Address'):
    if '<AD:Address ' in s:
        x,y=num(g(r'<gml:pos>([^<]*)',s,'0 0'))
        if X0<x<X1 and Y0<y<Y1: A.append((x,y,g(r'<AD:designator>([^<\s]+)',s),g(r'#ES\.SDGC\.TN\.([\d.]+)',s),g(r'localId>([^<]*)',s).split('.')[-1]))
    elif '<AD:ThoroughfareName ' in s: T[g(r'gml:id="ES\.SDGC\.TN\.([\d.]+)',s)]=g(r'<GN:text>\s*([^<]*)',s,'').strip()
pickle.dump(dict(B=B,parts=parts,A=A,T=T),open(OUT,'wb'))
print(len(B),'buildings',len(parts),'parts',len(A),'addresses',len(T),'streets')
print('use',collections.Counter(b['use'] for b in B.values()).most_common(8)); print('floors',sorted(collections.Counter(p[1] for p in parts).items()))
print('decade',sorted(collections.Counter((b['year'] or '?')[:3] for b in B.values()).items()))
