# From UTM 30N to the game's tiles, as metres from ORIGIN (x along the Torre de la Sal's street, 29.2 degrees east of north; y to its sea). The same formulas as src/world/sheets.js
import math
RAD=math.pi/180; R=6371008.8; S=R*.9945; HX,HY=0,0; HLON,HLAT=0.165365,40.134417
dot=lambda a,b:a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
def unit(p): l=math.sqrt(dot(p,p)); return [v/l for v in p]
C=unit([0.763873103,-0.040032893,0.64412363]); L=math.hypot(C[0],C[1]); E=[-C[1]/L,C[0]/L,0]
D=[C[2]*E[1],-C[2]*E[0],C[1]*E[0]-C[0]*E[1]]; V=unit([math.cos(HLAT*RAD)*math.cos(HLON*RAD),math.cos(HLAT*RAD)*math.sin(HLON*RAD),math.sin(HLAT*RAD)]); NA=unit([.8729,-.4879,0])
def sh(p): t=S/dot(p,C); return dot(p,E)*t,dot(p,D)*t
def north(p):
    q=unit([-p[2]*p[0],-p[2]*p[1],1-p[2]*p[2]]); w=dot(p,C); t=dot(q,C); u=dot(q,E)*w-dot(p,E)*t; v=dot(q,D)*w-dot(p,D)*t; l=math.hypot(u,v); return u/l,v/l
hu,hv=sh(V); nu,nv=north(V); c,s=nu*NA[0]+nv*NA[1],nu*NA[1]-nv*NA[0]; X=HX-(c*hu-s*hv); Y=HY-(s*hu+c*hv)
def fromLonLat(lon,lat):
    a,b=lon*RAD,lat*RAD; k=math.cos(b); u,v=sh([k*math.cos(a),k*math.sin(a),math.sin(b)]); return c*u-s*v+X,s*u+c*v+Y
def lonlat(e,n,l0=-3):
    a=6378137.0; f=1/298.257222101; k=.9996; e2=f*(2-f); ep=e2/(1-e2); M=n/k; mu=M/(a*(1-e2/4-3*e2**2/64-5*e2**3/256)); e1=(1-math.sqrt(1-e2))/(1+math.sqrt(1-e2))
    p=mu+(3*e1/2-27*e1**3/32)*math.sin(2*mu)+(21*e1**2/16-55*e1**4/32)*math.sin(4*mu)+151*e1**3/96*math.sin(6*mu)+1097*e1**4/512*math.sin(8*mu)
    C1=ep*math.cos(p)**2; T=math.tan(p)**2; q=1-e2*math.sin(p)**2; N=a/math.sqrt(q); r=a*(1-e2)/q**1.5; d=(e-5e5)/(N*k)
    lat=p-N*math.tan(p)/r*(d*d/2-(5+3*T+10*C1-4*C1*C1-9*ep)*d**4/24+(61+90*T+298*C1+45*T*T-252*ep-3*C1*C1)*d**6/720)
    lon=(d-(1+2*T+C1)*d**3/6+(5-2*C1+28*T-3*C1*C1+8*ep+24*T*T)*d**5/120)/math.cos(p); return l0+lon/RAD,lat/RAD
ORIGIN=tuple(round(v) for v in fromLonLat(-0.0376,39.9860))
def to(e,n): x,y=fromLonLat(*lonlat(e,n)); return x-ORIGIN[0],y-ORIGIN[1]
