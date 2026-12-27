# The second half of build.py: from built.pickle, the lamps and trees of the streets (at the end of assets/city/castello.bin's file mate
# assets/city/street.bin) and src/world/citydata.js, the module every thread reads: heights, land, streets and their names.
#   python3 tools/city/data.py <data folder>
import pickle,sys,os,math,collections,re,html,random,struct
D=sys.argv[1]; ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..'); q=pickle.load(open(D+'/built.pickle','rb')); S,G,land,F,free=q['S'],q['G'],q['land'],q['F'],q['free']
HALF=1700; N=3400; M=850; rnd=random.Random(12)
floors=lambda x,y:(lambda i,j:F[j*2*N+i] if 0<=i<2*N and 0<=j<2*N else 0)(int((x+HALF)*2),int((y+HALF)*2))
opened=lambda x,y:(lambda i,j:0<=i<N and 0<=j<N and free[j*N+i])(int(x+HALF),int(y+HALF))
clear=lambda x,y,r:all(floors(x+a*r,y+b*r)==0 for a,b in ((0,0),(1,0),(-1,0),(0,1),(0,-1))) and opened(x,y)
B=collections.defaultdict(list)
for k,s in enumerate(S):
    for a,b in zip(s[0],s[0][1:]):
        n=max(1,int(math.dist(a,b)//8))
        for i in range(n+1): 
            c=(int((a[0]+(b[0]-a[0])*i/n)//32),int((a[1]+(b[1]-a[1])*i/n)//32))
            if not B[c] or B[c][-1]!=(k,a,b): B[c].append((k,a,b))
def seg(x,y,a,b):
    vx,vy=b[0]-a[0],b[1]-a[1]; t=max(0,min(1,((x-a[0])*vx+(y-a[1])*vy)/(vx*vx+vy*vy or 1))); return math.hypot(x-a[0]-vx*t,y-a[1]-vy*t)
def kerb(x,y,skip=None):
    "how far off the nearest tarmac"
    m=99
    for i in(-1,0,1):
        for j in(-1,0,1):
            for k,a,b in B.get((int(x//32)+i,int(y//32)+j),()):
                if k!=skip: m=min(m,seg(x,y,a,b)-(S[k][2] if S[k][1] else 1.4))
    return m
trees,lamps=[],[]; TB=collections.defaultdict(list)
def far(L,x,y,r): return all(math.hypot(x-u,y-v)>=r for i in(-1,0,1) for j in(-1,0,1) for l,u,v in TB.get((int(x//32)+i,int(y//32)+j),()) if l is L)
def put(L,x,y,*r): L.append((x,y)+r); TB[int(x//32),int(y//32)].append((L,x,y))
for k,s in enumerate(S):
    l,kind,c,nm,e0,e1,W=s
    if kind==2: continue
    tot=sum(math.dist(a,b) for a,b in zip(l,l[1:])); at=0; palm=W>30 or re.search('MAR|REY DON|PUERTA DEL SOL|BORRULL',nm or '')
    for step,L in ((23,lamps),(8.5,trees)):
        if L is trees and W<15: continue
        z=step*.45+4; side=1; pos=0; i=0
        while z<tot-5:
            while i<len(l)-1 and pos+math.dist(l[i],l[i+1])<z: pos+=math.dist(l[i],l[i+1]); i+=1
            if i>=len(l)-1: break
            a,b=l[i],l[i+1]; d=math.dist(a,b); f=(z-pos)/d; ux,uy=(b[0]-a[0])/d,(b[1]-a[1])/d; x,y=a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f
            for sd in ((side,) if L is lamps else (1,-1)):
                nx,ny=-uy*sd,ux*sd
                if L is lamps and (kind==0 or W<9.5):
                    r=.5
                    while r<9 and not floors(x+nx*r,y+ny*r): r+=.25
                    if r<9 and far(lamps,x+nx*r,y+ny*r,12): put(lamps,x+nx*(r-.2),y+ny*(r-.2),math.atan2(-nx,-ny),1)
                    continue
                o=c+(.45 if L is lamps else .95); u,v=x+nx*o,y+ny*o
                if clear(u,v,1.0 if L is lamps else 2.3) and kerb(u,v,k)>.4 and far(lamps,u,v,2.6 if L is trees else 12) and far(trees,u,v,6.2 if L is trees else 2.6): put(L,u,v,*((math.atan2(-nx,-ny),0) if L is lamps else (2 if palm and (int(z)//9)%2 else 0,)))
            side=-side; z+=step
PARK=[(-690,-320),(-430,-195),(-470,-70),(-590,40),(-850,-90)]
def inpoly(x,y,P):
    r=False
    for a,b in zip(P,P[1:]+P[:1]):
        if (a[1]>y)!=(b[1]>y) and x<a[0]+(y-a[1])*(b[0]-a[0])/(b[1]-a[1]): r=not r
    return r
land=bytearray(land)
for z in range(M*M):
    x,y=(z%M)*4+2-HALF,(z//M)*4+2-HALF
    if inpoly(x,y,PARK) and opened(x,y) and kerb(x,y)>3.5 and clear(x,y,5): land[z]=2
for i in range(-850,-430,7):
    for j in range(-320,40,7):
        x,y=i+rnd.uniform(-2,2),j+rnd.uniform(-2,2)
        if inpoly(x,y,PARK) and clear(x,y,3) and kerb(x,y)>3 and rnd.random()<.72 and far(trees,x,y,5): put(trees,x,y,rnd.choice((0,0,1,1,2)))
# (specks of land alone, as what is round them)
for _ in range(2):
    o=bytes(land)
    for z in range(M+1,M*M-M-1):
        r=(o[z-1],o[z+1],o[z-M],o[z+M])
        if o[z] not in r: land[z]=max(set(r),key=r.count)
# (3: paved, with a house over it: for the maps and the ways)
for z in range(M*M):
    if floors((z%M)*4+2-HALF,(z//M)*4+2-HALF): land[z]=3
print(len(trees),'trees',len(lamps),'lamps',collections.Counter(a[3] for a in lamps),collections.Counter(a[2] for a in trees))
A=''.join(chr(c) for c in range(35,126) if c!=92); K=90
def one(v): assert 0<=v<K,v; return A[v]
def two(v): v+=4050; assert 0<=v<8100,v; return A[v//K]+A[v%K]
h=[[round(v*10) for v in r] for r in G]; hs=''; bad=0
for j,r in enumerate(h):
    p=h[j-1][0] if j else 0
    for v in r:
        d=v-p
        if -44<=d<=44: hs+=one(d+44)
        else: hs+=one(89)+two(v-0); bad+=1
        p=v
T={'CL':'Calle','AV':'Avenida','PZ':'Plaza','PS':'Paseo','RD':'Ronda','CR':'Carretera','CM':'Camino','CJ':'Callejón','PJ':'Pasaje','TR':'Travesía','GR':'Grupo','UR':'','PQ':'Parque','GL':'Glorieta','CS':'','LG':'','PG':'Polígono','PD':'','ED':'','AC':'','BO':'Barrio','CH':'','SN':'Senda','CÑ':'Cañada'}
SMALL={'de','del','la','las','los','el','y','i','en','les','els','dels'}
FIX={'Mayor':'Mayor','Rey Don Jaime':'Rey Don Jaime','Maria Agustina':'María Agustina','Colon':'Colón','San Felix':'San Félix','Tetuan':'Tetuán','Cardona Vives':'Cardona Vives','Perez Galdos':'Pérez Galdós','Capuchinos':'Capuchinos','Doctor Clara':'Doctor Clarà','Ramon y Cajal':'Ramón y Cajal','Garcia Morato':'García Morato','Martires':'Mártires','Almazora':'Almassora','Alcora':"L'Alcora",'Lidon':'Lidón','Jose':'José','Tomas':'Tomás','Jeronimo':'Jerónimo','Lopez':'López','Gonzalez':'González','Rodriguez':'Rodríguez','Garcia':'García','Fernandez':'Fernández','Sanchez':'Sánchez','Martinez':'Martínez','Joaquin':'Joaquín','Navarra':'Navarra','Maria':'María','Concepcion':'Concepción','Union':'Unión','Nuñez':'Núñez','Cataluña':'Cataluña','Marques':'Marqués','Leon':'León','Aragon':'Aragón','Cadiz':'Cádiz','Malaga':'Málaga','Rio':'Río','Julian':'Julián','Asuncion':'Asunción','Ntra':'Nuestra','Sra':'Señora','Luzon':'Luzón','Jucar':'Júcar','Dia':'Día','Carbo':'Carbó','Engarceran':'Engarcerán','Benicasim':'Benicàssim','Almeria':'Almería','Cordoba':'Córdoba','Avila':'Ávila','Agustin':'Agustín','Ramon':'Ramón','Jesus':'Jesús','Martin':'Martín','Perez':'Pérez','Gomez':'Gómez','Diaz':'Díaz','Nicolas':'Nicolás','Andres':'Andrés','Sebastian':'Sebastián','Peñiscola':'Peñíscola','Vinaroz':'Vinaròs','Alcala':'Alcalá','Jativa':'Xàtiva','Rios':'Ríos','Musico':'Músico','Poligono':'Polígono','Guitarrista':'Guitarrista','Tarrega':'Tárrega','Ribalta':'Ribalta','Constitucion':'Constitución','Estacion':'Estación','Republica':'República','Industria':'Industria','Farmaceutico':'Farmacéutico','Cid':'Cid'}
def nice(s):
    s=html.unescape(s or '').strip().replace("'",'’'); p=s.split(' ',1)
    if len(p)<2: return ''
    ty=T.get(p[0],None)
    if ty is None or 'NUM' in s or re.fullmatch(r'[\d\s]+',p[1]): return ''
    p[1]=re.sub(r'\([^)]*\)?','',p[1])
    w=[x.lower() if x.lower() in SMALL and i else x.capitalize() for i,x in enumerate(p[1].split())]; n=' '.join(w)
    if ',' in n: a,b=[x.strip() for x in n.split(',',1)]; n=b+' '+a
    if n in FIX: n=FIX[n]
    else: n=' '.join(FIX.get(x,x) for x in n.split())
    return (ty+' '+n).strip()
names=collections.OrderedDict(); names['']=0; ls=[]
def dense(l):
    o=[l[0]]
    for a,b in zip(l,l[1:]):
        n=math.ceil(max(abs(a[0]-b[0]),abs(a[1]-b[1]))/380) or 1
        o+=[(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n) for i in range(1,n+1)]
    return o
def big(v): v+=25000; return A[v//8100]+A[v//90%90]+A[v%90]
for l,kind,c,nm,e0,e1,W in S:
    nm=nice(nm); i=names.setdefault(nm,len(names)); p=[(round(x*10),round(y*10)) for x,y in dense(l)]
    z=one(kind)+one(round(c*10))+two(i)+one(min(e0,9)*9+min(e1,8))+one(min(89,round(W*2)))+big(p[0][0])+big(p[0][1])
    for a,b in zip(p,p[1:]): z+=two(b[0]-a[0])+two(b[1]-a[1])
    ls.append(z)
ld='';z=0
while z<M*M:
    n=1
    while z+n<M*M and land[z+n]==land[z] and n<1980: n+=1
    ld+=A[land[z]*22+n//90]+A[n%90]; z+=n
js=lambda s:"'"+s.replace("'","\\'")+"'"
out=['// The city\'s ground, land and streets, worked out by tools/city from official data and packed (world/city.js reads it). Derived work of',
'// MDT05 and Redes de Transporte (IGR-RT), CC BY 4.0 scne.es, and of data of the Dirección General del Catastro (Spain): see',
'// assets/LICENCIAS.md. Not to be edited by hand.',
'export const HEIGHTS = '+js(hs)+';','export const LAND = '+js(ld)+';','export const STREETS = '+js(' '.join(ls))+';',"export const NAMES = "+js('|'.join(names))+";"]
open(os.path.join(ROOT,'src/world/citydata.js'),'w').write('\n'.join(out)+'\n')
b=bytearray(b'CITY2\0\0\0'+struct.pack('<II',len(lamps),len(trees)))
for x,y,yaw,k in lamps: b+=struct.pack('<hhBB',round(x*10),round(y*10),round(yaw/math.tau*256)%256,k)
for x,y,k in trees: b+=struct.pack('<hhBB',round(x*10),round(y*10),k,rnd.randrange(256))
open(os.path.join(ROOT,'assets/city/street.bin'),'wb').write(b)
print('escaped heights',bad,'sizes: heights',len(hs),'land',len(ld),'streets',sum(map(len,ls)),'names',len(names),len('|'.join(names)),'street.bin',len(b)); print(list(names)[1:60])
