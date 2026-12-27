# The real city for the game (docs/planes/PLAN-ciudad.md): from what read.py kept of the Catastro, the street axes and the heights of the
# IGN, to src/world/citydata.js (ground, streets, land: every thread has them) and assets/city/castello.bin (the houses, asked for on
# coming near). Metres from ORIGIN, x east, y south, in tenths. Nothing of the source files goes out as it came: no references, no
# addresses, only shapes worked out for the game.
#   python3 tools/city/build.py <data folder>
import pickle,re,sys,math,collections,os,time
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from tiles import to,ORIGIN,lonlat
D=sys.argv[1]; ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..'); t0=time.time()
say=lambda *a:print('%5.1fs'%(time.time()-t0),*a,flush=True)
HALF=1700; N=2*HALF; HS=20; GN=2*1900//HS+1     # the raster's half side; the ground's grid: one height every HS m, over 1,900 m each way
q=pickle.load(open(D+'/ciudad.pickle','rb'))
# --- from UTM to tiles and back: an affine fit is within a few cm over the window
c0=to(752941,4430407); ax=[(to(752941+1000,4430407)[i]-to(752941-1000,4430407)[i])/2000 for i in (0,1)]; ay=[(to(752941,4430407+1000)[i]-to(752941,4430407-1000)[i])/2000 for i in (0,1)]
T=lambda e,n:(c0[0]+(e-752941)*ax[0]+(n-4430407)*ay[0],c0[1]+(e-752941)*ax[1]+(n-4430407)*ay[1])
det=ax[0]*ay[1]-ax[1]*ay[0]
U=lambda x,y:(752941+((x-c0[0])*ay[1]-(y-c0[1])*ay[0])/det,4430407+(ax[0]*(y-c0[1])-ax[1]*(x-c0[0]))/det)
say('fit error m',max(math.dist(T(*p),to(*p)) for p in [(751300,4428800),(754600,4432000),(751300,4432000),(754600,4428800)]))
# --- the ground
L=open(D+'/relieve/mdt5.asc',encoding='latin1').read(); L=L[L.index('ncols'):].split('\n--wcs')[0].split(); H=[float(v) for v in L[10:] if not v.startswith('--')]
if L[10]=='NODATA_value': H=H[1:]
def dtm(x,y):
    e,n=U(x,y); a=(e-749902.5)/5; b=(4433497.5-n)/5; i,j=int(a),int(b); s,t=a-i,b-j; k=j*1300+i
    return (H[k]*(1-s)+H[k+1]*s)*(1-t)+(H[k+1300]*(1-s)+H[k+1301]*s)*t
# (each height, the mean of 5 points round it: the model has bumps where the houses were taken out of it)
G=[[sum(dtm(-1900+i*HS+a,-1900+j*HS+b) for a,b in ((0,0),(6,6),(-6,6),(6,-6),(-6,-6)))/5 for i in range(GN)] for j in range(GN)]
def ground(x,y):
    a=(x+1900)/HS; b=(y+1900)/HS; i,j=int(a),int(b); s,t=a-i,b-j; return (G[j][i]*(1-s)+G[j][i+1]*s)*(1-t)+(G[j+1][i]*(1-s)+G[j+1][i+1]*s)*t
say('ground',min(map(min,G)),max(map(max,G)))
# --- the houses: their parts, simplified
def simp(p,tol=.22):
    p=[a for i,a in enumerate(p) if math.dist(a,p[i-1])>.12]
    ch=True
    while ch and len(p)>3:
        ch=False
        for i in range(len(p)):
            a,b,c=p[i-1],p[i],p[(i+1)%len(p)]; d=math.dist(a,c)
            if d<.05 or abs((c[0]-a[0])*(b[1]-a[1])-(c[1]-a[1])*(b[0]-a[0]))/d<tol: del p[i]; ch=True; break
    return p
def rnd(p): return [(round(x*10)/10,round(y*10)/10) for x,y in p]
area=lambda p:sum(p[i-1][0]*p[i][1]-p[i][0]*p[i-1][1] for i in range(len(p)))/2
R=collections.OrderedDict(); lost=0
for ref,up,dn,P in q['parts']:
    if up<1: continue
    for e,h in P:
        p=rnd(simp([T(*v) for v in e[:-1]]))
        if len(p)<3 or abs(area(p))<2.5: lost+=1; continue
        if max(abs(v) for v in p[0])>1640: continue
        if area(p)<0: p.reverse()                 # (one way round for all: outwards is to the same side)
        hs=[]
        for i in h:
            o=rnd(simp([T(*v) for v in i[:-1]]))
            if len(o)>=3 and abs(area(o))>=5: hs.append(o if area(o)<0 else o[::-1])
        R.setdefault(ref,[]).append([min(up,30),p,hs])
refs=list(R); say(len(refs),'houses',sum(map(len,R.values())),'parts',sum(len(a[1]) for v in R.values() for a in v),'corners; dropped',lost)
# --- a picture of them from above: floors every half metre, whose they are every metre
F=bytearray(4*N*N); O=__import__('array').array('I',bytes(4*N*N))
def spans(rings,k):
    "rows of a polygon with holes on a grid of k cells a metre: (row, from, to)"
    E=[(a,b) for r in rings for a,b in zip(r,r[1:]+r[:1]) if a[1]!=b[1]]; lo=min(a[1] for a,b in E); hi=max(a[1] for a,b in E)
    for j in range(max(0,math.ceil((lo+HALF)*k-.5)),min(N*k-1,math.floor((hi+HALF)*k-.5))+1):
        y=(j+.5)/k-HALF; X=sorted(a[0]+(y-a[1])*(b[0]-a[0])/(b[1]-a[1]) for a,b in E if (a[1]<=y)!=(b[1]<=y))
        for x0,x1 in zip(X[::2],X[1::2]):
            i0=max(0,math.ceil((x0+HALF)*k-.5)); i1=min(N*k,math.floor((x1+HALF)*k-.5)+1)
            if i1>i0: yield j,i0,i1
for n,ref in enumerate(refs):
    for up,p,hs in sorted(R[ref],key=lambda a:a[0]):
        for j,a,b in spans([p]+hs,2):
            o=j*2*N; cur=F[o+a:o+b]
            F[o+a:o+b]=bytes([up])*(b-a) if max(cur)<=up else bytes(max(up,v) for v in cur)
        for j,a,b in spans([p]+hs,1): O[j*N+a:j*N+b]=__import__('array').array('I',[n+1])*(b-a)
def floors(x,y):
    i=int((x+HALF)*2); j=int((y+HALF)*2); return F[j*2*N+i] if 0<=i<2*N and 0<=j<2*N else 0
def owner(x,y):
    i=int(x+HALF); j=int(y+HALF); return O[j*N+i] if 0<=i<N and 0<=j<N else 0
say('picture')
# --- the streets
s=open(D+'/calles/RoadLink.xml',encoding='utf8').read(); num=lambda t:(lambda v:list(zip(v[::2],v[1::2])))([float(k) for k in t.split()])
def thin(l,tol=.35):
    if len(l)<3: return l
    a,b=l[0],l[-1]; d=math.dist(a,b) or 1e-9; f=lambda p:abs((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]))/d if d>.1 else math.dist(a,p)
    k=max(range(1,len(l)-1),key=lambda i:f(l[i])); return [a,b] if f(l[k])<tol else thin(l[:k+1],tol)[:-1]+thin(l[k:],tol)
links=[]
for m in re.findall(r'<gml:posList[^>]*>([^<]*)',s):
    l=rnd(thin([T(*v) for v in num(m)]))
    if len(l)>1 and any(max(abs(x),abs(y))<1690 for x,y in l) and all(max(abs(x),abs(y))<1890 for x,y in l): links.append(l)
# (the open air: what a street reaches without going through a house)
free=bytearray(N*N); st=[]
for j in range(N):
    for i in range(0): pass
def isfree(k): return O[k]==0
for l in links:
    for a,b in zip(l,l[1:]):
        n=max(1,int(math.dist(a,b)//2))
        for k in range(n+1):
            i=int(a[0]+(b[0]-a[0])*k/n+HALF); j=int(a[1]+(b[1]-a[1])*k/n+HALF)
            if 0<=i<N and 0<=j<N and not O[j*N+i]: st.append(j*N+i)
while st:
    k=st.pop()
    if free[k] or O[k]: continue
    r=k//N*N; a=k
    while a>r and not free[a-1] and not O[a-1]: a-=1
    b=k
    while b<r+N-1 and not free[b+1] and not O[b+1]: b+=1
    free[a:b+1]=b'\1'*(b+1-a)
    for o in (-N,N):
        if 0<=a+o<N*N:
            on=False
            for z in range(a+o,b+1+o):
                v=not free[z] and not O[z]
                if v and not on: st.append(z)
                on=v
is_open=lambda x,y:(lambda i,j:0<=i<N and 0<=j<N and free[j*N+i])(int(x+HALF),int(y+HALF))
say('open air',sum(free)/1e6,'km2; links',len(links))
grid=collections.defaultdict(list)
for x,y,n,t,ref in q['A']:
    X,Y=T(x,y); grid[int(X//30),int(Y//30)].append((X,Y,t))
def name(l):
    v=collections.Counter()
    for a,b in zip(l,l[1:]):
        n=max(1,int(math.dist(a,b)//12))
        for k in range(n+1):
            x,y=a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n
            for i in(-1,0,1):
                for j in(-1,0,1):
                    for px,py,t in grid.get((int(x//30)+i,int(y//30)+j),()):
                        d=math.hypot(px-x,py-y)
                        if d<26: v[t]+=1/(4+d)
    return q['T'].get(v.most_common(1)[0][0],'') if v else ''
med=lambda v:sorted(v)[len(v)//2] if v else 99
ends=collections.Counter(p for l in links for p in (l[0],l[-1])); S=[]
for l in links:
    a,b=[],[]
    for p,r in zip(l,l[1:]):
        d=math.dist(p,r); ux,uy=(r[0]-p[0])/d,(r[1]-p[1])/d
        for k in range(max(1,int(d//4))):
            f=(k+.5)/max(1,int(d//4)); x,y=p[0]+(r[0]-p[0])*f,p[1]+(r[1]-p[1])*f
            for o,s2 in ((a,1),(b,-1)):
                z=.5
                while z<26 and not floors(x-uy*z*s2,y+ux*z*s2): z+=.5
                o.append(z)
    ra,rb=med(a),med(b); W=ra+rb; mid=l[len(l)//2]; core=math.hypot(mid[0]/300,(mid[1]+10)/360)<1
    if min(ra,rb)>=25: kind,c=2,3.2            # (a road out of the houses: tarmac and its shoulders)
    elif W<6.6 or (core and W<11.5): kind,c=0,0  # (on foot: stone from wall to wall)
    elif W<9.5: kind,c=1,1.7
    elif W<13: kind,c=1,2.6
    elif W<19: kind,c=1,3.3
    else: kind,c=1,3.6
    if kind==1: c=min(c,max(1.4,min(ra,rb)-1.1))
    S.append([l,kind,round(c,1),name(l),ends[l[0]],ends[l[-1]],min(W,40)])
say('streets',collections.Counter((s[1],s[2]) for s in S).most_common(12))
# --- the land, every 4 m: 0 as it was, 1 paved, 2 a garden
M=N//4; near=bytearray(M*M); land=bytearray(M*M)
for j in range(M):
    for i in range(M):
        k=(j*4+2)*N+i*4+2
        if O[k]: near[j*M+i]=1
def grow(src,r):
    a=bytearray(M*M)
    for j in range(M):
        row=src[j*M:j*M+M]; k=row.find(1)
        while k>=0: a[j*M+max(0,k-r):j*M+min(M,k+r+1)]=b'\1'*(min(M,k+r+1)-max(0,k-r)); k=row.find(1,k+1)
    b=bytearray(a)
    for d in range(1,r+1):
        for z in range(M*M):
            if a[z]:
                if z>=d*M: b[z-d*M]=1
                if z<M*M-d*M: b[z+d*M]=1
    return b
close=grow(near,3); wide=grow(near,9)
PARK=[(-835,-300),(-560,-330),(-395,-165),(-420,-20),(-560,20),(-700,-60),(-760,-150)]
def inpoly(x,y,P):
    r=False
    for a,b in zip(P,P[1:]+P[:1]):
        if (a[1]>y)!=(b[1]>y) and x<a[0]+(y-a[1])*(b[0]-a[0])/(b[1]-a[1]): r=not r
    return r
for z in range(M*M):
    x,y=(z%M)*4+2-HALF,(z//M)*4+2-HALF
    land[z]=1 if near[z] or (close[z]) or math.hypot(x/300,(y+10)/360)<1 else 2 if wide[z] else 0
for s in S:
    if s[1]==2: continue
    for a,b in zip(s[0],s[0][1:]):
        n=max(1,int(math.dist(a,b)//3))
        for k in range(n+1):
            x,y=a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n; r=int((s[2]+3)//4)+1
            for i in range(-r,r+1):
                for j in range(-r,r+1):
                    u,v=int((x+HALF)//4)+i,int((y+HALF)//4)+j
                    if 0<=u<M and 0<=v<M and math.hypot(u*4+2-HALF-x,v*4+2-HALF-y)<s[2]+4: land[v*M+u]=1
say('land',collections.Counter(land))
pickle.dump(dict(R=R,S=S,G=G,land=bytes(land),F=bytes(F),free=bytes(free)),open(D+'/built.pickle','wb'))
# --- the walls: only what is seen of them. A run of an edge: from which floor it shows, and what onto (0 street, 1 court, 2 over a neighbour, 3 over its own terrace)
W=collections.Counter(); out=[]
def runs(p,up,me):
    o=[]
    for a,b in zip(p,p[1:]+p[:1]):
        d=math.dist(a,b)
        if d<.3: continue
        ux,uy=(b[0]-a[0])/d,(b[1]-a[1])/d; n=max(1,round(d/1.2)); prev=None
        for k in range(n):
            f=(k+.5)/n; x,y=a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f
            h=min(floors(x+uy*.8,y-ux*.8),floors(x+uy*1.3,y-ux*1.3))
            if h>=up: g=None
            elif h==0: g=(0,0 if is_open(x+uy*1.2,y-ux*1.2) or is_open(x+uy*2.2,y-ux*2.2) else 1)
            else: g=(h,3 if owner(x+uy*1.2,y-ux*1.2)==me else 2)
            if prev and prev[0]==g: prev[2]=k+1
            else:
                if prev and prev[0]: o.append(prev)
                prev=[g,k,k+1,a,b,n]
        if prev and prev[0]: o.append(prev)
    return [(g,(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n),(a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n)) for g,i,j,a,b,n in o]
buf=bytearray(); idx=collections.defaultdict(list)
def vi(v):
    v=int(v); v=v*2 if v>=0 else -v*2-1
    while v>127: buf.append(v&127|128); v>>=7
    buf.append(v)
nw=0
for n,ref in enumerate(refs):
    ps=R[ref]; cx=sum(p[1][0][0] for p in ps)/len(ps); cy=sum(p[1][0][1] for p in ps)/len(ps); idx[int((cy+1728)//64)*54+int((cx+1728)//64)].append(n)
cells=[]; USE={'1_r':0,'3_i':1,'2_a':2,'4_2':3,'4_3':4,'4_1':5}
for cell in range(54*54):
    at=len(buf); hs=idx.get(cell,[]); cells.append(at)
    if not hs: continue
    ox,oy=(cell%54)*64-1728,(cell//54)*64-1728; vi(len(hs))
    for n in hs:
        ref=refs[n]; ps=R[ref]; b=q['B'].get(ref,{}); y=int(b.get('year') or 1950); y=y if 1700<y<2030 else 1950
        rr=[[runs(r,up,n+1) for r in [p]+hs2] for up,p,hs2 in ps]
        g=[ground(*e) for part in rr for ring in part for g0,a,c in ring if g0==(0,0) for e in (a,c)] or [ground(*v) for v in ps[0][1]]
        vi(round(sum(g)/len(g)*10+max(0,(max(g)-min(g))*10*.3))); vi(max(0,(y-1700)//5)); vi(USE.get((b.get('use') or '')[:3],0)); vi(len(ps))
        px,py=ox*10,oy*10
        for (up,p,h2),rs in zip(ps,rr):
            vi(up); vi(1+len(h2))
            for r in [p]+h2:
                vi(len(r))
                for x,yy in r: X,Y=round(x*10),round(yy*10); vi(X-px); vi(Y-py); px,py=X,Y
            fl=[z for ring in rs for z in ring]; vi(len(fl)); nw+=len(fl)
            for (h,k),a,c in fl:
                W[k]+=1; vi(h*4+k)
                for x,yy in (a,c): X,Y=round(x*10),round(yy*10); vi(X-px); vi(Y-py); px,py=X,Y
cells.append(len(buf)); say('walls',nw,dict(W),'bytes',len(buf))
import struct
open(os.path.join(ROOT,'assets/city/castello.bin'),'wb').write(b'CITY1\0\0\0'+struct.pack('<%dI'%len(cells),*cells)+bytes(buf))
