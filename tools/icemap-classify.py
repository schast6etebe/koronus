import json,numpy as np,colorsys,sys
from PIL import Image,ImageDraw
g=json.load(open('grid.json'));G=g['grid'];C=g['centers'];K=g['corners']
im=Image.open('map.png').convert('RGB');W,Hh=im.size;sx,sy=W/G['width'],Hh/G['height']
a=np.asarray(im).astype(float)/255;r,gg,b=a[...,0],a[...,1],a[...,2]
mx=a.max(-1);mn=a.min(-1);V=mx;S=np.where(mx>0,(mx-mn)/np.maximum(mx,1e-6),0)
snow=(V>0.6)&(S<0.3);rock=(V<0.5)&(S<0.35);water=(S>0.38)&(V<0.62)
LAKE=((650,365),(225,132));RIFT=[(270,448),(420,492),(560,585),(650,662),(752,708)];STEAM=((1085,440),75)
def segd(p,a,b):
  a=np.array(a,float);b=np.array(b,float);p=np.array(p,float);t=np.clip(np.dot(p-a,b-a)/np.dot(b-a,b-a),0,1);return np.linalg.norm(p-(a+t*(b-a)))
CLOUDS=[(0,600,330,853),(300,760,620,853),(1050,0,1280,150),(1170,690,1280,853),(0,0,70,90),(1220,0,1280,690),(930,0,1080,110),(0,500,110,620)]
cloud=lambda x,y:any(a<=x<=c and b<=y<=d for a,b,c,d in CLOUDS)
ter=[];fr=[]
rad=G['size']*0.8
for i,c in enumerate(C):
  x,y=c['x']*sx,c['y']*sy;x0,x1=int(max(0,x-rad*sx)),int(min(W,x+rad*sx));y0,y1=int(max(0,y-rad*sy)),int(min(Hh,y+rad*sy))
  sn=snow[y0:y1,x0:x1].mean();rk=rock[y0:y1,x0:x1].mean();wt=water[y0:y1,x0:x1].mean();fr.append((round(sn,2),round(rk,2),round(wt,2)))
  (lx,ly),(rx,ry)=LAKE
  if ((x-lx)/rx)**2+((y-ly)/ry)**2<=1: t='p'
  elif min(segd((x,y),RIFT[k],RIFT[k+1]) for k in range(len(RIFT)-1))<=31: t='k'
  elif cloud(x,y) or wt>=0.5 or (sn<0.12 and rk<0.3): t='o'
  elif ((x-STEAM[0][0])**2+(y-STEAM[0][1])**2)**.5<=STEAM[1]: t='g'
  elif rk>=0.36: t='m'
  elif rk>=0.18: t='h'
  else: t='p'
  ter.append(t)
# мелкие внутренние «проливы» (вода, не касается края, ≤3 гекса) → лёд-равнина
cols,rows=G['cols'],G['rows']
def nb(i):
  c,r_=i%cols,i//cols;od=r_&1
  d=[(1,0),(-1,0),(0,-1),(0,1),(-1+od,-1),(-1+od,1)] if True else []
  ds=[(1,0),(-1,0),((0 if od else -1),-1),((1 if od else 0),-1),((0 if od else -1),1),((1 if od else 0),1)]
  for dc,dr in ds:
    cc,rr=c+dc,r_+dr
    if 0<=cc<cols and 0<=rr<rows: yield rr*cols+cc
seen=set();changed=0
for i,t in enumerate(ter):
  if t!='o' or i in seen: continue
  comp=[i];seen.add(i);k=0;edge=False
  while k<len(comp):
    j=comp[k];k+=1;cj,rj=j%cols,j//cols
    if cj in(0,cols-1) or rj in(0,rows-1): edge=True
    for q in nb(j):
      if ter[q]=='o' and q not in seen: seen.add(q);comp.append(q)
  if not edge and len(comp)<=3:
    for j in comp: ter[j]='p';changed+=1
# мелкие оторванные льдины (≤3 гекса суши вне острова) → вода
seen=set()
for i,t in enumerate(ter):
  if t=='o' or i in seen: continue
  comp=[i];seen.add(i);k=0
  while k<len(comp):
    j=comp[k];k+=1
    for q in nb(j):
      if ter[q]!='o' and q not in seen: seen.add(q);comp.append(q)
  if len(comp)<=3:
    for j in comp: ter[j]='o'
json.dump({'terrain':''.join(ter)},open('terrain.json','w'))
from collections import Counter;print(Counter(ter),'проливов→лёд',changed)
