# R16 の数え方（main 26f123a の src/ui/tempStanding.ts と同じ判定を写した）。動かし方：このフォルダに fs03.csv・fs08.csv（research/forecast-source の fs03_obs_47893.csv・fs08_obs_47893_early.csv）、kochi_daily_2024-12_2026-11.csv（../r15/）、csv/YYYYMM.csv（shiromatz の記録の forecast_YYYYMM.zip から forecast_YYYYMM_390000.csv）を置いて python3 r16.py
# R16 の数え方。入力：fs08.csv・fs03.csv（最高・最低 2021-11〜2026-10）、kochi_daily_2024-12_2026-11.csv（平均・最高・最低）、
# kochi_normals_1991-2020.csv（平年値 日ごと）、csv/YYYYMM.csv（shiromatz の高知 390000、2025-01〜2026-10）。
import csv, datetime as dt, glob, math, statistics as st, collections, sys
D=dt.date; td=dt.timedelta
def r1(x): return math.floor(x*10+0.5)/10
nml={}
for r in csv.DictReader(open("kochi_normals_1991-2020.csv")):
    nml[r["md"]]={k:float(r[k]) for k in ("mean","max","min")}
def N_(d,k): return nml[d.strftime("%m-%d")][k]
A={}
for f in ("fs08.csv","fs03.csv"):
    for r in csv.DictReader(open(f),fieldnames=["date","max","min"]):
        if r["date"]=="date": continue
        A[D.fromisoformat(r["date"])]={"max":float(r["max"]),"min":float(r["min"].split("#")[0])}
B={}
for r in csv.DictReader(open("kochi_daily_2024-12_2026-11.csv")):
    v={k:r[k].replace(")","").strip() for k in ("mean","max","min")}
    if all(v.values()): B[D.fromisoformat(r["date"])]={k:float(x) for k,x in v.items()}
SEAS={12:"冬",1:"冬",2:"冬",3:"春",4:"春",5:"春",6:"夏",7:"夏",8:"夏",9:"秋",10:"秋",11:"秋"}
def cat_z(z):
    a=abs(z); s=1 if z>0 else -1
    return 0 if a<0.5 else s*(1 if a<1 else 2 if a<2 else 3)
def cat_a(a):
    x=abs(a); s=1 if a>0 else -1
    return 0 if x<1 else s*(1 if x<2 else 2 if x<3 else 3)
NAME={-3:"かなり低い",-2:"低め",-1:"やや低め",0:"ふつう",1:"やや高め",2:"高め",3:"かなり高い"}
def pstat(xs):
    m=sum(xs)/len(xs); sd=math.sqrt(sum((x-m)**2 for x in xs)/len(xs)); return m,sd
pct=lambda a,b: f"{a/b*100:.1f}%" if b else "—"
out=[]
def P(*a): out.append(" ".join(str(x) for x in a))

P("# 1. 季節の流れ：範囲の始まりから終わり（その日）までの平年値の動き、と「範囲の平年値の平均 − その日の平年値」（どちらも ℃、その月の日の中央値）")
P("| 月 | 要素 | 7日：動き／ずれ | 30日 | 90日 |"); P("|---|---|---|---|---|")
y=2025
for m in range(1,13):
    for k in ("max","min","mean"):
        cells=[]
        for N in (7,30,90):
            mv=[];bs=[]
            d=D(y,m,1)
            while d.month==m:
                win=[d-td(i) for i in range(N)]
                ns=[N_(w,k) for w in win]
                mv.append(ns[0]-ns[-1]); bs.append(sum(ns)/N-ns[0]); d+=td(1)
            cells.append(f"{st.median(mv):+.1f}／{st.median(bs):+.1f}")
        P(f"| {m} | {k} | "+" | ".join(cells)+" |")

def judge_rows(data,keys):
    res=[]
    days=sorted(data)
    S=set(days)
    for k in keys:
        for N in (7,30,90):
            for d in days:
                win=[d-td(i) for i in range(N)]
                if not all(w in S for w in win): continue
                vals=[r1(data[w][k]) for w in win]; v=vals[0]
                m,sd=pstat(vals)
                z=(v-m)/sd if sd>0 else None
                mo,sdo=pstat(vals[1:])
                zb=(v-mo)/sdo if sdo>0 else None
                a=r1(v-N_(d,k))
                # anomaly-rank: top/bottom
                an=[r1(data[w][k]-N_(w,k)) for w in win]
                top_raw= all(v>=x for x in vals); bot_raw=all(v<=x for x in vals)
                top_an = all(an[0]>=x for x in an); bot_an=all(an[0]<=x for x in an)
                tr={x for x,w in zip(vals,win)}
                imax_raw={w for w,x in zip(win,vals) if x==max(vals)}; imax_an={w for w,x in zip(win,an) if x==max(an)}
                imin_raw={w for w,x in zip(win,vals) if x==min(vals)}; imin_an={w for w,x in zip(win,an) if x==min(an)}
                res.append(dict(k=k,N=N,d=d,s=SEAS[d.month],z=z,zb=zb,a=a,cz=cat_z(z) if z is not None else None,cb=cat_z(zb) if zb is not None else None,ca=cat_a(a),
                    top_raw=top_raw,bot_raw=bot_raw,top_an=top_an,bot_an=bot_an,max_same=imax_raw==imax_an,min_same=imin_raw==imin_an))
    return res
for label,data,keys in (("A：最高・最低 2021-11-01〜2026-10-31（5年）",A,("max","min")),("B：平均 2024-12-01〜2026-11-29（2年）",B,("mean",))):
    R=judge_rows(data,keys)
    P(f"\n# 2〜5（{label}）")
    P("## 2. 今の判定（範囲の母標準偏差）と平年差の判定（±1・2・3℃）の食い違い")
    P("| 要素 | N | 季節 | 日数 | 段が違う | 向きが逆（片方が高い側・片方が低い側） | 今は「低め」以下なのに平年差は「ふつう」以上 | 今は「高め」以上なのに平年差は「ふつう」以下 |"); P("|---|---|---|---|---|---|---|---|")
    for k in keys:
        for N in (7,30,90):
            for s in ("全体","冬","春","夏","秋"):
                rs=[r for r in R if r["k"]==k and r["N"]==N and (s=="全体" or r["s"]==s) and r["cz"] is not None]
                n=len(rs)
                diff=sum(r["cz"]!=r["ca"] for r in rs)
                opp=sum(r["cz"]*r["ca"]<0 for r in rs)
                lowc=[r for r in rs if r["cz"]<=-2]; lowc_bad=sum(r["ca"]>=0 for r in lowc)
                hic=[r for r in rs if r["cz"]>=2]; hic_bad=sum(r["ca"]<=0 for r in hic)
                P(f"| {k} | {N} | {s} | {n} | {pct(diff,n)} | {pct(opp,n)} | {lowc_bad}/{len(lowc)}（{pct(lowc_bad,len(lowc))}） | {hic_bad}/{len(hic)}（{pct(hic_bad,len(hic))}） |")
    P("## 3. 「かなり」「高め以上（高め・低めを含む）」の出る割合")
    P("| 要素 | N | 今：かなり | 今：高め以上 | B（その日を除く）：かなり | B：高め以上 | 平年差：かなり（±3℃） | 平年差：高め以上（±2℃） | 今の |z| の最大 |"); P("|---|---|---|---|---|---|---|---|---|")
    for k in keys:
        for N in (7,30,90):
            rs=[r for r in R if r["k"]==k and r["N"]==N and r["cz"] is not None and r["cb"] is not None]; n=len(rs)
            P(f"| {k} | {N} | {pct(sum(abs(r['cz'])==3 for r in rs),n)}（{sum(abs(r['cz'])==3 for r in rs)}日） | {pct(sum(abs(r['cz'])>=2 for r in rs),n)} | {pct(sum(abs(r['cb'])==3 for r in rs),n)} | {pct(sum(abs(r['cb'])>=2 for r in rs),n)} | {pct(sum(abs(r['ca'])==3 for r in rs),n)} | {pct(sum(abs(r['ca'])>=2 for r in rs),n)} | {max(abs(r['z']) for r in rs):.2f} |")
    P("## 5. いちばん高い／低い日が、気温のままと平年差で入れ替わる割合（範囲ごとに、いちばん高い日・低い日の組が同じか）")
    P("| 要素 | N | いちばん高い日が違う | いちばん低い日が違う | その日を「いちばん高い」と言う日のうち、平年差では違う | 「いちばん低い」で同じく |"); P("|---|---|---|---|---|---|")
    for k in keys:
        for N in (7,30,90):
            rs=[r for r in R if r["k"]==k and r["N"]==N]; n=len(rs)
            t=[r for r in rs if r["top_raw"]]; b=[r for r in rs if r["bot_raw"]]
            P(f"| {k} | {N} | {pct(sum(not r['max_same'] for r in rs),n)} | {pct(sum(not r['min_same'] for r in rs),n)} | {sum(not r['top_an'] for r in t)}/{len(t)}（{pct(sum(not r['top_an'] for r in t),len(t))}） | {sum(not r['bot_an'] for r in b)}/{len(b)}（{pct(sum(not r['bot_an'] for r in b),len(b))}） |")
    if label.startswith("A"):
        P("## 4. 平年差の分布（季節ごと、℃）")
        P("| 要素 | 季節 | 日数 | 10% | 25% | 中央 | 75% | 90% | ±1未満 | ±2未満 | ±3未満 | 段：ふつう／やや／高め／かなり |"); P("|---|---|---|---|---|---|---|---|---|---|---|---|")
        for k in keys:
            for s in ("全体","冬","春","夏","秋"):
                xs=sorted(r1(A[d][k]-N_(d,k)) for d in A if s=="全体" or SEAS[d.month]==s); n=len(xs)
                q=lambda p: xs[min(n-1,int(round((n-1)*p)))]
                c=collections.Counter(abs(cat_a(x)) for x in xs)
                P(f"| {k} | {s} | {n} | {q(.1):+.1f} | {q(.25):+.1f} | {q(.5):+.1f} | {q(.75):+.1f} | {q(.9):+.1f} | {pct(sum(abs(x)<1 for x in xs),n)} | {pct(sum(abs(x)<2 for x in xs),n)} | {pct(sum(abs(x)<3 for x in xs),n)} | {pct(c[0],n)}／{pct(c[1],n)}／{pct(c[2],n)}／{pct(c[3],n)} |")
    else:
        P("## 4. 平年差の分布（平均、季節ごと、℃）")
        P("| 要素 | 季節 | 日数 | 10% | 25% | 中央 | 75% | 90% | ±1未満 | ±2未満 | ±3未満 | 段：ふつう／やや／高め／かなり |"); P("|---|---|---|---|---|---|---|---|---|---|---|---|")
        for s in ("全体","冬","春","夏","秋"):
            xs=sorted(r1(B[d]["mean"]-N_(d,"mean")) for d in B if s=="全体" or SEAS[d.month]==s); n=len(xs)
            q=lambda p: xs[min(n-1,int(round((n-1)*p)))]
            c=collections.Counter(abs(cat_a(x)) for x in xs)
            P(f"| mean | {s} | {n} | {q(.1):+.1f} | {q(.25):+.1f} | {q(.5):+.1f} | {q(.75):+.1f} | {q(.9):+.1f} | {pct(sum(abs(x)<1 for x in xs),n)} | {pct(sum(abs(x)<2 for x in xs),n)} | {pct(sum(abs(x)<3 for x in xs),n)} | {pct(c[0],n)}／{pct(c[1],n)}／{pct(c[2],n)}／{pct(c[3],n)} |")

# 6. forecast range hits
PL={"tempsMin":"tempMin","tempsMax":"tempMax","tempsMinUpper":"tempMinUpper","tempsMaxUpper":"tempMaxUpper","tempsMinLower":"tempMinLower","tempsMaxLower":"tempMaxLower"}
recs={}
for f in sorted(glob.glob("csv/*.csv")):
    for r in csv.DictReader(open(f,encoding="utf-8-sig")):
        r={PL.get(k,k):v for k,v in r.items()}
        if r.get("areaCode")!="74182": continue
        try:
            it=dt.datetime.fromisoformat(r["reportDatetime"]); tg=D.fromisoformat(r["timeDefine"][:10])
        except Exception: continue
        for k in ("max","min"):
            c="tempMax" if k=="max" else "tempMin"
            lo,hi,v=r.get(c+"Lower",""),r.get(c+"Upper",""),r.get(c,"")
            if lo=="" or hi=="" : continue
            recs[(it,tg,k)]=(float(v) if v else None,float(lo),float(hi))
P(f"\n# 6. 週間予報の予測範囲に実績が入った割合（shiromatz の記録、高知 74182、発表 {min(x[0] for x in recs).date()}〜{max(x[0] for x in recs).date()}、範囲のある値 {len(recs)} 件）")
P("実績は気象庁の日別値（最高・最低、0〜24時）。「入った」＝下端 ≤ 実績 ≤ 上端。実績をそのまま（小数1桁）と、整数に四捨五入してから、の2通り。")
P("| 要素 | 何日先 | 件数 | そのまま | 整数にして | 範囲の幅の中央値 |"); P("|---|---|---|---|---|---|")
rows=[]
for (it,tg,k),(v,lo,hi) in recs.items():
    if tg not in A: continue
    lead=(tg-it.date()).days; act=A[tg][k]
    rows.append(dict(k=k,lead=lead,h=it.hour,s=SEAS[tg.month],raw=lo<=act<=hi,rnd=lo<=math.floor(act+0.5)<=hi,w=hi-lo))
for k in ("max","min"):
    for L in sorted({r["lead"] for r in rows}):
        rs=[r for r in rows if r["k"]==k and r["lead"]==L]; n=len(rs)
        if not n: continue
        P(f"| {k} | {L} | {n} | {pct(sum(r['raw'] for r in rs),n)} | {pct(sum(r['rnd'] for r in rs),n)} | {st.median(r['w'] for r in rs):.0f} |")
P("| 要素 | 季節 | 件数（2〜7日先） | そのまま | 整数にして |"); P("|---|---|---|---|---|")
for k in ("max","min"):
    for s in ("冬","春","夏","秋"):
        rs=[r for r in rows if r["k"]==k and r["s"]==s]; n=len(rs)
        P(f"| {k} | {s} | {n} | {pct(sum(r['raw'] for r in rs),n)} | {pct(sum(r['rnd'] for r in rs),n)} |")
P("発表の時刻：",dict(collections.Counter(r["h"] for r in rows)))
print("\n".join(out))

# 4b. 平年差の絶対値の分位（境目の目安）と、中央を平年差の中央値にずらしたとき
print("\n# 4b. |平年差| の分位（境目の目安、℃）。左：平年からの離れ、右：その季節の平年差の中央値からの離れ")
print("| 要素 | 季節 | 50% | 80% | 90% | 95% | 中央値 | 中央値から 50%／80%／95% |"); print("|---|---|---|---|---|---|---|---|")
for k,data in (("max",A),("min",A),("mean",B)):
    for s in ("全体","冬","春","夏","秋"):
        xs=[r1(data[d][k]-N_(d,k)) for d in data if s=="全体" or SEAS[d.month]==s]
        med=st.median(xs); ab=sorted(abs(x) for x in xs); cb=sorted(abs(x-med) for x in xs); n=len(ab)
        q=lambda a,p: a[min(n-1,int(round((n-1)*p)))]
        print(f"| {k} | {s} | {q(ab,.5):.1f} | {q(ab,.8):.1f} | {q(ab,.9):.1f} | {q(ab,.95):.1f} | {med:+.1f} | {q(cb,.5):.1f}／{q(cb,.8):.1f}／{q(cb,.95):.1f} |")
# 年ごとの平年差の平均（温暖化のずれ）
print("\n# 4c. 年ごとの平年差の平均（℃）")
for k,data in (("max",A),("min",A),("mean",B)):
    by=collections.defaultdict(list)
    for d in data: by[d.year].append(data[d][k]-N_(d,k))
    print(k, {y:f"{sum(v)/len(v):+.2f}（{len(v)}日）" for y,v in sorted(by.items())})
