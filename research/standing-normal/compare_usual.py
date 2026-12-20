# 比べ：中心の作り方 2 案（A2/A3 季節の線の当てはめ、B 窓の真ん中を 31 日でならす）＋今の形（平年中心）を基準に。
# 使い方：python3 research/standing-normal/compare_usual.py research/standing-normal/data（結果は usual.md に写した）
import csv, datetime as dt, math, os, sys, statistics as st
DATA = sys.argv[1]
def num(s):
    s=(s or "").split("#")[0].replace(")","").strip()
    if not s or "]" in s: return None
    return float(s)
obs={"max":{},"min":{}}
for name in ("fs08_obs_47893_early.csv","fs03_obs_47893.csv"):
    with open(os.path.join(DATA,name),encoding="utf-8") as f:
        for r in csv.DictReader(f,fieldnames=["date","max","min"]):
            if r["date"] in (None,"date"): continue
            d=dt.date.fromisoformat(r["date"].strip())
            for k in ("max","min"):
                v=num(r[k])
                if v is not None: obs[k][d]=v
normal={}
with open(os.path.join(DATA,"kochi_normals_1991-2020.csv"),encoding="utf-8") as f:
    for r in csv.DictReader(f): normal[r["md"]]={"max":float(r["max"]),"min":float(r["min"])}
MDS=[(dt.date(2024,1,1)+dt.timedelta(days=i)).strftime("%m-%d") for i in range(366)]
POS={md:i for i,md in enumerate(MDS)}
pos=lambda d: POS[d.strftime("%m-%d")]
HALF=15
def near(p,i): return min((p-i)%366,(i-p)%366)<=HALF
def quant(xs,p):
    xs=sorted(xs); k=(len(xs)-1)*p; f,c=math.floor(k),math.ceil(k); return xs[f]+(xs[c]-xs[f])*(k-f)
def solve(A,b):
    n=len(A); M=[row[:]+[b[i]] for i,row in enumerate(A)]
    for c in range(n):
        p=max(range(c,n),key=lambda r:abs(M[r][c])); M[c],M[p]=M[p],M[c]
        for r in range(n):
            if r!=c:
                f=M[r][c]/M[c][c]
                for k in range(c,n+1): M[r][k]-=f*M[c][k]
    return [M[i][n]/M[i][i] for i in range(n)]
def harm(series,K):
    def feats(i):
        x=2*math.pi*i/366; out=[1.0]
        for k in range(1,K+1): out+= [math.cos(k*x), math.sin(k*x)]
        return out
    n=1+2*K; A=[[0]*n for _ in range(n)]; b=[0]*n
    for d,v in series.items():
        f=feats(pos(d))
        for a in range(n):
            b[a]+=f[a]*v
            for c in range(n): A[a][c]+=f[a]*f[c]
    w=solve(A,b)
    return [sum(wi*fi for wi,fi in zip(w,feats(i))) for i in range(366)]
def smooth_median(series):
    by=[[] for _ in range(366)]
    for d,v in series.items(): by[pos(d)].append(v)
    med=[]
    for i in range(366):
        xs=[v for p in range(366) if near(p,i) for v in by[p]]
        med.append(quant(xs,0.5))
    return [sum(med[(i+j)%366] for j in range(-HALF,HALF+1))/(2*HALF+1) for i in range(366)]
QS=(0.025,0.1,0.25,0.5,0.75,0.9,0.975)
def bands(series,center):
    res=[(pos(d),v-center[pos(d)]) for d,v in series.items()]
    out=[]
    for i in range(366):
        xs=[r for p,r in res if near(p,i)]
        out.append([center[i]+quant(xs,q) for q in QS])
    return out
def bands_normal(series,k):
    # 今の形：平年 ± |差| の 50・80・95% 点
    gaps=[(pos(d),abs(v-normal[d.strftime("%m-%d")][k])) for d,v in series.items()]
    out=[]
    for i in range(366):
        xs=[g for p,g in gaps if near(p,i)]; c=normal[MDS[i]][k]
        a,b_,e=[quant(xs,q) for q in (0.5,0.8,0.95)]
        out.append([c-e,c-b_,c-a,c,c+a,c+b_,c+e])
    return out
SEASON={12:"冬",1:"冬",2:"冬",3:"春",4:"春",5:"春",6:"夏",7:"夏",8:"夏",9:"秋",10:"秋",11:"秋"}
def score(series,bd):
    s={}
    for d,v in series.items():
        b=bd[pos(d)]; z=SEASON[d.month]; t=s.setdefault(z,[0,0,0])
        if v<b[2]: t[2]+=1
        elif v>b[4]: t[1]+=1
        else: t[0]+=1
    return {z:(100*a/(a+h+l),100*h/(a+h+l),100*l/(a+h+l)) for z,(a,h,l) in s.items()}
def build(method,series,k):
    if method=="now": return bands_normal(series,k)
    if method=="A2": return bands(series,harm(series,2))
    if method=="A3": return bands(series,harm(series,3))
    if method=="B": return bands(series,smooth_median(series))
def jump(bd): return max(max(abs(bd[i][j]-bd[(i+1)%366][j]) for j in range(7)) for i in range(366))
def width_ratio(bd):
    w=[b[4]-b[2] for b in bd]; sp=[w[POS[m]] for m in ("03-15","04-15","10-15","11-10")]; ot=[w[POS[m]] for m in ("01-20","08-01","06-15","12-20")]
    return sum(sp)/4, sum(ot)/4
years=[(dt.date(2021+y,11,1),dt.date(2022+y,10,31)) for y in range(5)]
for k in ("max","min"):
    S=obs[k]
    print(f"== {k}  {min(S)}〜{max(S)} {len(S)}日")
    for m in ("now","A2","A3","B"):
        bd=build(m,S,k); sc=score(S,bd)
        ins=" ".join(f"{z} ふつう{sc[z][0]:.0f} 高{sc[z][1]:.0f} 低{sc[z][2]:.0f}" for z in ("冬","春","夏","秋"))
        ok=all(45<=sc[z][0]<=55 and abs(sc[z][1]-sc[z][2])<=10 for z in sc)
        # 1 年を外して作り、外した年で数える
        errs=[];imb=[]
        for a,b in years:
            tr={d:v for d,v in S.items() if not (a<=d<=b)}; te={d:v for d,v in S.items() if a<=d<=b}
            sc2=score(te,build(m,tr,k))
            for z in sc2: errs.append(abs(sc2[z][0]-50)); imb.append(abs(sc2[z][1]-sc2[z][2]))
        wr=width_ratio(bd)
        print(f" {m:3} 中で：{ins} → 線{'合格' if ok else '不合格'}")
        print(f"     1年外し：ふつうの割合の50からのずれ 平均{st.mean(errs):.1f} 高低の差 平均{st.mean(imb):.1f} ／ 境目の日ごとの跳び 最大{jump(bd):.2f}℃ ／ ふつうの幅 春秋{wr[0]:.2f} 冬夏{wr[1]:.2f}")
print("== 月ごとの中心のずれ（実績 − 中心 の中央値、℃）と、境目をならした後の跳び")
def smooth_q(bd,center):
    res=[[b[j]-center[i] for j in range(7)] for i,b in enumerate(bd)]
    return [[center[i]+sum(res[(i+t)%366][j] for t in range(-HALF,HALF+1))/(2*HALF+1) for j in range(7)] for i in range(366)]
for k in ("max","min"):
    S=obs[k]
    for m,c in (("A2",harm(S,2)),("A3",harm(S,3)),("B",smooth_median(S))):
        by={}
        for d,v in S.items(): by.setdefault(d.month,[]).append(v-c[pos(d)])
        bias=" ".join(f"{mo}:{st.median(by[mo]):+.1f}" for mo in range(1,13))
        bd=smooth_q(bands(S,c),c); sc=score(S,bd)
        ok=all(45<=sc[z][0]<=55 and abs(sc[z][1]-sc[z][2])<=10 for z in sc)
        print(f" {k} {m:3} ずれ {bias} ／ ならした後 跳び最大{jump(bd):.2f}℃ 線{'合格' if ok else '不合格'}")
