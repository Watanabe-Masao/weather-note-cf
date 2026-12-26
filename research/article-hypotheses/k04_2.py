"""K-04 の調べ直し（決め方：k04-2.md）。使い方：python3 k04_2.py <1時間ごとの CSV> <始まりの日> <終わりの日>
数え方は count.py の「②参考（3日目からも）」をそのまま写した。CSV は `npm run shelf -- csv obs-hourly --from 2016-01-01 --to 2021-10-31 --out <CSV>` で取り出す。"""
import csv,sys,math
from collections import Counter
from datetime import date,timedelta
D1=timedelta(days=1); PER=(date.fromisoformat(sys.argv[2]),date.fromisoformat(sys.argv[3]))
DIR={n:i*22.5 for i,n in enumerate('北 北北東 北東 東北東 東 東南東 南東 南南東 南 南南西 南西 西南西 西 西北西 北西 北北西'.split())}
def num(s):
    try: return float(s)
    except: return None
H={}
for r in csv.DictReader(open(sys.argv[1])): H[(date.fromisoformat(r['date']),int(r['time']))]=r
def h(d,t,k):
    r=H.get((d,t)); return None if r is None else (r[k].rstrip(' )]') or None if k in('weather','direction') else num(r[k]))
def hs(d,ts,k): return [h(d,t,k) for t in ts]
def days(p):
    d=p[0]
    while d<=p[1]: yield d; d+=D1
season=lambda d:(d.month%12)//3
def vec(d,ts):
    x=y=0
    for t in ts:
        s,a=h(d,t,'wind'),h(d,t,'direction')
        if s is None or a is None: return None
        if a=='静穏': continue
        if a not in DIR: return None
        x+=s*math.sin(math.radians(DIR[a])); y+=s*math.cos(math.radians(DIR[a]))
    if x==y==0: return None
    return math.degrees(math.atan2(x,y))%360
north=lambda a:a>=303.75 or a<56.25
OUT={}
def report(name,recs,skip,extra=''):
    """recs: (日, 当てはまるか, 結果)"""
    A=[r for r in recs if r[1]]; B=[r for r in recs if not r[1]]
    pa=sum(r[2] for r in A)/len(A) if A else float('nan')
    w=Counter(season(r[0]) for r in A); pb=0; ok=0
    for s,n in w.items():
        b=[r[2] for r in B if season(r[0])==s]
        if b: pb+=n*sum(b)/len(b); ok+=n
    pb=pb/ok if ok else float('nan')
    raw=sum(r[2] for r in B)/len(B) if B else float('nan')
    v='30日に届かない→まだ言えない' if min(len(A),len(B))<30 else ('線を越えた' if pa>=1.5*pb and pa-pb>=.10 else '線に届かない')
    print(f'{name}：当てはまる日 {sum(r[2] for r in A)}/{len(A)}={pa:.1%}　相手（季節をそろえた）{pb:.1%}（そのまま {sum(r[2] for r in B)}/{len(B)}={raw:.1%}）　差 {100*(pa-pb):.1f}pt　倍 {pa/pb if pb else float("inf"):.2f}　{v}　使わない日 {dict(skip)} {extra}')
    print('   季節（冬春夏秋）',[(sum(r[2] for r in A if season(r[0])==s),sum(season(r[0])==s for r in A),sum(r[2] for r in B if season(r[0])==s),sum(season(r[0])==s for r in B)) for s in range(4)])
    OUT[name]=[(str(r[0]),int(r[1]),int(r[2]))+tuple(r[3:]) for r in recs]
def sunny(d):
    s=hs(d,range(6,20),'sun'); r=hs(d,range(1,25),'rain')
    if None in r: return None
    s=[x for x in s if x is not None]
    if len(s)<9: return None
    return sum(s)>=6-1e-9 and sum(r)==0
sk=Counter(); rec2=[]
for d in days(PER):
    a,b,c=sunny(d),sunny(d-D1),sunny(d-2*D1)
    if None in(a,b,c): sk['晴れ']+=1; continue
    if not(a and b): continue
    v,u=vec(d,(11,12,13)),vec(d-D1,(11,12,13)); x,y=hs(d,range(12,16),'dew'),hs(d-D1,range(12,16),'dew')
    if v is None or u is None or None in x+y: sk['風・露点']+=1; continue
    z=sum(x)/4-sum(y)/4; r=(d,north(v) and not north(u),z<=-3+1e-9,round(z,1)); rec2.append(r)
report('K-04（晴れが2日以上続いた日）',rec2,sk)
print('   当てはまる日',[(str(r[0]),r[3]) for r in rec2 if r[1]])
