import json
OS={115,140,175,215,283,355,415,450,500,535,570,650,715,895,980,1060,1245}
UF={115,140,175,283,355,450,495,570,645,715,825,895,980,1060,1245}
# Springhill: standard front heights from the Springhill Assembled Catalogue 2027 (data/door_sizes.json)
SH={140,175,283,310,315,345,355,448,450,490,495,500,571,640,715,775,845,900,1060,1215,1245,1400,1430}
SUP=[('OS',OS),('Uform',UF),('Springhill',SH)]
G=2.5;T=2.5
uppers=[(h,) for h in [355,448,450,490,495,500,571,570,640,645,650,715,775,845,895,900,980]]+[(355,355),(450,450)]
lowers=[(h,) for h in [283,355,448,450,490,495,500,570,571,640,645,650,715]]+[(175,355),(283,283),(140,355),(175,283),(355,283),(355,355),(140,283)]
apps={'Double 880':(880,'dbl',None),'Single 585':(585,'sgl',None),'585 + micro 380':(585,'sgl',380),'585 + micro 450':(585,'sgl',450),'880 + micro 380':(880,'dbl',380),'880 + micro 450':(880,'dbl',450)}
out=[];seen=set()
for H in [1965,2145,2150,2155]:
  n=0
  rows=[]
  for an,(oh,k,m) in apps.items():
    A=oh+(m+18 if m else 0)
    for up in uppers:
      for lo in lowers:
        hs=up+lo
        sp=[nm for nm,S in SUP if all(h in S for h in hs)]
        if not sp: continue
        used=T+sum(up)+G*(len(up)-1)+A+sum(lo)+G*(len(lo)-1)
        gL=H-used-12.5
        if 2.5<=gL<=10: fil=0
        elif 20<=gL-2.5<=50 and len(sp)>=2: fil=gL-2.5
        else: continue
        tm=T+sum(up)+G*(len(up)-1)+12.5
        bm=sum(lo)+G*(len(lo)-1)+(fil+G if fil else gL)
        rows.append((an,up,lo,sp,fil,tm,bm,oh,k,m))
  rows.sort(key=lambda r:(r[0],bool(r[4]),r[1],r[2]))
  for an,up,lo,sp,fil,tm,bm,oh,k,m in rows:
    n+=1
    bot=[[h,'door' if h>=490 else ('pot' if len(lo)==1 else 'drw')] for h in lo]
    u={'id':f"N{H}-{n:02d}",'H':H,'nw':'+'.join(sp),'top':[[h,'door'] for h in up],'ov':{'h':oh,'k':k},'bot':bot,'tm':tm,'bm':round(bm,1)}
    if m:u['mic']={'k':'open','h':m}
    if fil:u['fil']={'h':round(fil,1),'at':'below'}
    out.append(u)
import os
json.dump(out,open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','data','oven_new_options.json'),'w'),separators=(',',':'))
from collections import Counter
print(len(out),Counter(u['nw'] for u in out),Counter((u['H'],'fil' in u) for u in out))
