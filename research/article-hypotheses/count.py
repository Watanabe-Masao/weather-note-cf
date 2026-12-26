"""仮説5つを数える。使い方：python3 count.py zen（前半）| kou（後半。前半を固めてから1回だけ）。決め方：kimekata.md
材料は、いるフォルダに置く：h_*.csv（obs-hourly）・t_*.csv（obs-10min）・m_*/（model-prev）・chart3_*.json（chart.py）。取り出し方は README.md"""
import csv,io,os,sys,gzip,json,math,zipfile,statistics as st,re
from collections import defaultdict,Counter
from datetime import date,timedelta
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','forecast-source'))
from fs03 import find_csv
F=os.environ['SHIROMATZ']  # shiromatz の公開の記録の forecast フォルダ
def rows(a,b):
    for fn in sorted(os.listdir(F)):
        ym=fn[9:15]
        if not a.strftime('%Y%m')<=ym<=b.strftime('%Y%m'): continue
        raw=find_csv(open(os.path.join(F,fn),'rb').read(),f'forecast_{ym}_390000.csv')
        if raw: yield from csv.DictReader(io.StringIO(raw.decode('utf-8-sig')))
D1=timedelta(days=1); P=sys.argv[1]
PER={'zen':(date(2021,11,1),date(2024,10,31)),'kou':(date(2024,11,1),date(2026,10,31))}[P]
PER3={'zen':(date(2024,2,1),date(2025,5,31)),'kou':(date(2025,6,1),date(2026,10,31))}[P]
PER5=(PER[0],min(PER[1],date(2026,9,30)))
DIR={n:i*22.5 for i,n in enumerate('北 北北東 北東 東北東 東 東南東 南東 南南東 南 南南西 南西 西南西 西 西北西 北西 北北西'.split())}
NORTH={'北西','北北西','北','北北東','北東'}; WEST={'西南西','西','西北西','北西'}; SOUTH={'南東','南南東','南','南南西','南西'}
def num(s):
    try: return float(s)
    except: return None
H={}
for r in csv.DictReader(open(f'h_{P}.csv')): H[(date.fromisoformat(r['date']),int(r['time']))]=r
T=defaultdict(dict)
for r in csv.DictReader(open(f't_{P}.csv')):
    v=num(r['temp']); T[date.fromisoformat(r['date'])][r['time']]=v
def h(d,t,k):
    r=H.get((d,t)); return None if r is None else (r[k].rstrip(' )]') or None if k in('weather','direction') else num(r[k]))
def hs(d,ts,k): return [h(d,t,k) for t in ts]
def days(p):
    d=p[0]
    while d<=p[1]: yield d; d+=D1
season=lambda d:(d.month%12)//3
def ext(d,a,b,f):
    v=[x for t,x in T[d].items() if a<=t<=b]
    need=(int(b[:2])*6+int(b[3:])//10)-(int(a[:2])*6+int(a[3:])//10)+1
    return f(v) if len(v)==need and None not in v else None
# 予報：前の日の 16〜21 時台の発表（いちばん遅い物）
FC=defaultdict(dict)
# 夜に出し直した日は、記録に 17 時の短期の予報が残っていない（週間だけ残る）。短期の予報（中部の 6 時間ごとの確率）が入った発表だけを見る
SHORT={r['reportDatetime'] for r in rows(min(PER[0],PER3[0])-D1*31,max(PER[1],PER3[1])) if r['areaCode']=='390010' and (r.get('pops') or r.get('pop'))}
lo,hi=min(PER[0],PER3[0]),max(PER[1],PER3[1])
for r in rows(lo-D1*31,hi):
    rep,td=r['reportDatetime'],r['timeDefine']; d0=date.fromisoformat(rep[:10]); t=date.fromisoformat(td[:10])
    if (t-d0).days!=1 or not '16'<=rep[11:13]<='21' or rep not in SHORT: continue
    f=FC[t]
    if f.get('rep')!=rep:
        if f.get('rep','')>rep: continue
        f.clear(); f['rep']=rep; f['pop']={}
    if r['areaCode'] in('74181','74182'):
        v=r.get('temps') or r.get('temp') or ''
        if v: f['min' if td[11:13]=='00' else 'max' if td[11:13]=='09' else 'x']=float(v)
    elif r['areaCode']=='390010':
        p=r.get('pops') or r.get('pop') or ''
        if p and td[11:13] in('00','06','12','18'): f['pop'][td[11:13]]=int(p)
        w=r.get('winds') or r.get('wind') or ''
        if w: f['wind']=w.replace('\u3000',' ')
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
# ①
MOVE=date(2023,3,2)  # 風速計の高さ 15.5m → 58.8m
nights={}; sk=Counter()
for d in days(PER):
    k=[(d-D1,t) for t in(21,22,23,24)]+[(d,t) for t in range(1,7)]
    w=[h(a,t,'weather') for a,t in k]; s=[h(a,t,'wind') for a,t in k]
    if None in w or None in s: sk['夜の値']+=1; continue
    nights[d]=(sum(x=='晴れ' for x in w),sum(s)/10)
if P=='zen':
    med={f'{m}{s}':st.median(v[1] for d,v in nights.items() if season(d)==s and (d>=MOVE)==m) for s in range(4) for m in(False,True)}; json.dump(med,open('med2.json','w'))
else: med=json.load(open('med2.json'))
print('① 夜の風の真ん中（冬春夏秋）',med)
rec=[]
for d,(n,s) in nights.items():
    m=ext(d,'00:10','09:00',min); f=FC[d].get('min')
    if m is None or f is None: sk['最低の観測' if m is None else '予報']+=1; continue
    rec.append((d,n>=8 and s<=med[f'{d>=MOVE}{season(d)}'],m-f<=-1+1e-9,round(m-f,1),n>=8))
report('①',rec,sk); print('   差の平均 当てはまる %.2f 相手 %.2f'%(st.mean(r[3] for r in rec if r[1]),st.mean(r[3] for r in rec if not r[1])))
# ②
def sunny(d):
    s=hs(d,range(6,20),'sun'); r=hs(d,range(1,25),'rain')
    if None in r: return None
    s=[x for x in s if x is not None]
    if len(s)<9: return None
    return sum(s)>=6-1e-9 and sum(r)==0
sk=Counter(); rec=[]; rec2=[]
for d in days(PER):
    a,b,c=sunny(d),sunny(d-D1),sunny(d-2*D1)
    if None in(a,b,c): sk['晴れ']+=1; continue
    if not(a and b): continue
    v,u=vec(d,(11,12,13)),vec(d-D1,(11,12,13)); x,y=hs(d,range(12,16),'dew'),hs(d-D1,range(12,16),'dew')
    if v is None or u is None or None in x+y: sk['風・露点']+=1; continue
    z=sum(x)/4-sum(y)/4; r=(d,north(v) and not north(u),z<=-3+1e-9,round(z,1)); rec2.append(r)
    if not c: rec.append(r)
report('②',rec,sk); report('②参考（3日目からも）',rec2,sk)
# ③
M={}
for d0,_,fs in os.walk(f'm_{P}'):
    for f in fs:
        if f.endswith('.gz'):
            j=json.load(gzip.open(os.path.join(d0,f)))['hourly']
            for t,v in zip(j['time'],j['precipitation_previous_day1']): M[(f[:-8],date.fromisoformat(t[:10]),int(t[11:13]))]=v
MS=sorted({k[0] for k in M}); sk=Counter(); rec=[]; four=0
def maxerr(d):
    m=ext(d,'09:00','18:00',max); f=FC[d].get('max')
    return None if m is None or f is None else round(m-f,1)
for d in days(PER3):
    p=FC[d].get('pop',{})
    if len(p)<3: sk['降水確率']+=1; continue
    if max(p.values())<50: continue
    v=[[M.get((m,d,t)) for t in range(10,16)] for m in MS]
    if any(None in x for x in v): sk['モデル']+=1; continue
    e=maxerr(d)
    if e is None: sk['最高']+=1; continue
    n=sum(sum(max(q,0) for q in x)>=1-1e-9 for x in v); rec.append((d,n>=3,e<=-2+1e-9,e,n))
print('モデル',MS); report('③',rec,sk,f'4℃以上：当てはまる {sum(r[3]<=-4 for r in rec if r[1])}・相手 {sum(r[3]<=-4 for r in rec if not r[1])}')
# ④
sk=Counter(); rec=[]
for d in days(PER):
    w=FC[d].get('wind')
    if w is None: sk['予報の風']+=1; continue
    q=re.search(r'日中 (\S+?)の風',w)
    if not q or q.group(1) not in('南','南東','南西'): continue
    r=hs(d,range(1,25),'rain')
    if None in r: sk['雨']+=1; continue
    on=next((i+1 for i,x in enumerate(r) if x>=.5),None)
    if on is None or not 7<=on<=15: continue
    a=hs(d,range(9,16),'direction'); e=maxerr(d)
    if None in a or e is None: sk['風・最高']+=1; continue
    we,so=sum(x in WEST for x in a),sum(x in SOUTH for x in a)
    if we>=3.5: rec.append((d,True,e<=-2+1e-9,e,on))
    elif so>=3.5: rec.append((d,False,e<=-2+1e-9,e,on))
    else: sk['どちらでもない風']+=1
report('④',rec,sk)
# ⑤
C=json.load(open(f'chart3_{P}.json')); sk=Counter(); res=[]
for d in days(PER5):
    x=C.get(str(d))
    if x is None: sk['解説文']+=1; continue
    if '前線' not in x: continue
    g=lambda i,k:h(d+D1*((i-1)//24),(i-1)%24+1,k)   # i=1〜24 がその日
    R={i:g(i,'rain') for i in range(-23,34)}
    if any(v is None for v in R.values()): sk['雨']+=1; continue
    for e in range(6,16):
        if R[e]>=.5 and all(R[i]<.5 for i in range(e+1,e+7)):
            tot=0;i=e;gap=0
            while i>=-23 and gap<=2:
                if R[i]>=.5: tot+=R[i];gap=0
                else: gap+=1
                i-=1
            if tot<5: continue
            a={i:g(i,'direction') for i in range(e,e+14)}
            if None in a.values(): sk['風']+=1; continue
            lag=0 if a[e] in NORTH and a[e+1] in NORTH else next((i-e for i in range(e+1,e+13) if a[i] in NORTH and a[i+1] in NORTH),None)
            res.append((str(d),e,round(tot,1),lag))
n=len(res); y=sum(r[3] is not None and r[3]>=1 for r in res); L=[r[3] for r in res if r[3]]
print(f'⑤：あとから変わった {y}/{n}={y/n if n else 0:.1%}　もう北寄り {sum(r[3]==0 for r in res)}　12時間で変わらない {sum(r[3] is None for r in res)}　あいだの真ん中 {st.median(L) if L else None} 時間　分布 {sorted(Counter(L).items())}　変わった時刻 {sorted(Counter((r[1]+r[3]-1)%24+1 for r in res if r[3]).items())}　使わない {dict(sk)}　{"30日に届かない→まだ言えない" if n<30 else "線を越えた" if y/n>=2/3 else "線に届かない"}')
OUT['⑤']=res; json.dump(OUT,open(f'out2_{P}.json','w'),ensure_ascii=False)
