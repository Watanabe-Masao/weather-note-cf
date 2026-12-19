# 去年のこの時期と比べる札（12/19 渡辺さん、統合審査 R-02・R-04）の数え。
# 高知（47893）の確定の最高気温（research/standing-normal/data の観測）で、今日の最高が「去年の同じ日付の前後 H 日」の
# いちばん低い値を下回る・いちばん高い値を上回る日数を数える。季節（3 か月）で区切る形とも比べる。
# 前後 15 日のときは、月ごとの出る日数と、去年のいちばんの日が期間のどこ（前 1〜10 日目・中 11〜21・後 22〜31）にあったかも数える。
# 回し方：python3 research/last-year-max/count.py
import datetime as dt,collections
import os
R=os.path.join(os.path.dirname(__file__),'..','standing-normal','data')+'/'
obs={}
for f in ['fs08_obs_47893_early.csv','fs03_obs_47893.csv']:
    for i,line in enumerate(open(R+f)):
        if i==0: continue
        p=line.strip().split(',')
        if len(p)<3 or not p[1]: continue
        obs[p[0]]=float(p[1])
ds=sorted(obs); print("days",len(ds),ds[0],ds[-1])
D=lambda s: dt.date.fromisoformat(s)
def back(d):  # same date last year (2/29 -> 2/28)
    try: return d.replace(year=d.year-1)
    except ValueError: return d.replace(year=d.year-1,day=28)
for H in (7,10,15):
  lo=hi=n=skip=0; mon=collections.Counter(); runs=0; prev=False
  for s in ds:
    d=D(s); c=back(d)
    if D(ds[0])>c-dt.timedelta(H): continue
    w=[obs.get((c+dt.timedelta(k)).isoformat()) for k in range(-H,H+1)]
    if any(x is None for x in w): skip+=1; continue
    n+=1; v=obs[s]
    b=v<min(w); a=v>max(w)
    lo+=b; hi+=a
    if b: mon[d.month]+=1
  yrs=n/365.25
  print(f"±{H}: 比べた日 {n} ({yrs:.1f}年) 欠けで外す {skip}  下回る {lo} ({lo/yrs:.1f}/年)  上回る {hi} ({hi/yrs:.1f}/年)  月別(下回る) {dict(sorted(mon.items()))}")
# 季節（3 か月）：去年の同じ季節の全体
def season(d):
    m=d.month; y=d.year
    if m in (12,1,2): return ('冬', y if m==12 else y-1)
    return ({3:'春',4:'春',5:'春',6:'夏',7:'夏',8:'夏',9:'秋',10:'秋',11:'秋'}[m], y)
import itertools
byS=collections.defaultdict(list)
for s in ds: byS[season(D(s))].append(obs[s])
lo=hi=n=0; mon=collections.Counter()
for s in ds:
    d=D(s); k,y=season(d); prev=byS.get((k,y-1))
    if not prev or len(prev)<88: continue
    n+=1; v=obs[s]
    if v<min(prev): lo+=1; mon[k]+=1
    if v>max(prev): hi+=1
print(f"季節: 比べた日 {n} 下回る {lo} ({lo/(n/365.25):.1f}/年) 上回る {hi} ({hi/(n/365.25):.1f}/年) 季節別 {dict(mon)}")
# R-02：前後 15 日のとき、月ごとの日数と、去年のいちばんの日の位置（前端 1〜10 日目・真ん中 11〜21・後端 22〜31）
H=15
pos={'lo':collections.Counter(),'hi':collections.Counter()}; mon={'lo':collections.Counter(),'hi':collections.Counter()}
posAll={'lo':collections.Counter(),'hi':collections.Counter()}
edge={'lo':0,'hi':0}
for s in ds:
    d=D(s); c=back(d)
    if D(ds[0])>c-dt.timedelta(H): continue
    w=[obs[(c+dt.timedelta(k)).isoformat()] for k in range(-H,H+1)]
    v=obs[s]
    for side,f,hit in (('lo',min,v<min(w)),('hi',max,v>max(w))):
        m=f(w); i=w.index(m)  # 最初のいちばん
        part='前' if i<10 else '中' if i<21 else '後'
        posAll[side][part]+=1
        if i in (0,30): edge[side]+=1
        if hit: pos[side][part]+=1; mon[side][d.month]+=1
print("R-02 前後15日")
for side in ('lo','hi'):
    print(side, "出た日の月別", dict(sorted(mon[side].items())), "出た日のいちばんの日の位置", dict(pos[side]), "全部の日でのいちばんの日の位置", dict(posAll[side]), "両端ちょうど", edge[side])
