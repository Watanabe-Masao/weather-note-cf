# R15 の数え方。動かし方：このフォルダで、research/forecast-source ブランチの fs03_obs_47893.csv・fs08_obs_47893_early.csv を fs03.csv・fs08.csv として置き、python3 r15_rank.py
# kochi_daily_2024-12_2026-11.csv：気象庁「過去の気象データ」日別値（高知 47893、daily_s1）を 2026-12-01 に WebFetch で読んだもの。「)」は準正常値。
import csv, datetime as dt, random, statistics as st, sys
D=dt.date
def load_mm():
    ref={}
    for f in ["fs08.csv","fs03.csv"]:
        for i,l in enumerate(open(f)):
            if i==0: continue
            d,a,b=l.strip().split(",")[:3]; ref[D.fromisoformat(d)]={"max":float(a),"min":float(b)}
    return ref
def load_mean():
    out={};q={}
    for r in csv.DictReader(open("kochi_daily_2024-12_2026-11.csv")):
        d=D.fromisoformat(r["date"])
        for k in ("mean","max","min"):
            v=r[k].strip()
            if ")" in v: q.setdefault(d,[]).append(k)
            v=v.replace(")","").strip()
            if v: out.setdefault(d,{})[k]=float(v)
    return out,q
mm=load_mm(); mean,q=load_mean()
print("準正常:",{str(k):v for k,v in q.items()})
print("blank days:",[str(d) for d in sorted(set(D(2024,12,1)+dt.timedelta(i) for i in range(730))) if d not in mean or len(mean[d])<3])
def rank_stats(data,key,N,desc):
    days=sorted(d for d in data if key in data[d])
    S=set(days)
    tot=tie=top=toptie=bot=bottie=0; ntied_top=[]
    for d in days:
        win=[d-dt.timedelta(i) for i in range(N)]
        if not all(w in S and key in data[w] for w in win): continue
        vals=[round(data[w][key],1) for w in win]; v=vals[0]
        better=sum(1 for x in vals if (x>v if desc else x<v)); same=vals.count(v)-1
        r=better+1; tot+=1
        if same: tie+=1
        if r==1:
            top+=1
            if same: toptie+=1
        worse=sum(1 for x in vals if (x<v if desc else x>v))
        if worse==0:
            bot+=1
            if same: bottie+=1
        # how many windows have a tie at rank 1 at all (regardless of d)
    return tot,tie,top,toptie,bot,bottie
def win_tie_top(data,key,N,desc):
    days=sorted(d for d in data if key in data[d]); S=set(days); tot=t=0
    for d in days:
        win=[d-dt.timedelta(i) for i in range(N)]
        if not all(w in S for w in win): continue
        vals=sorted((round(data[w][key],1) for w in win),reverse=desc); tot+=1
        if vals[0]==vals[1]: t+=1
    return tot,t
print("\n## 同順位（その日の値が範囲の中で他の日と同じ値）")
for name,data,keys in [("最高・最低 2021-11-01〜2026-10-31（5年）",mm,["max","min"]),("平均・最高・最低 2024-12-01〜2026-11-29（2年）",mean,["mean","max","min"])]:
    print("###",name)
    for k in keys:
        for N in (7,30,90):
            tot,tie,top,toptie,bot,bottie=rank_stats(data,k,N,True)
            wt,wtt=win_tie_top(data,k,N,True); wb,wbt=win_tie_top(data,k,N,False)
            print(f"{k} N={N}: 日数{tot} 同順位あり {tie} ({tie/tot:.1%}) | その日が1位 {top}（うち同順位 {toptie}） 最下位 {bot}（うち同順位 {bottie}） | 範囲の1位が2日以上 {wtt}/{wt} ({wtt/wt:.1%}) 最下位が2日以上 {wbt}/{wb} ({wbt/wb:.1%})")
# simulation of forecast rank change
print("\n## 予報の値で順位を出したときの動き（模擬、推測）")
random.seed(1)
MAE={("max",1):0.96,("max",3):1.28,("max",7):1.68,("min",1):0.85,("min",3):1.03,("min",7):1.38}
for k in ("max","min"):
    for L in (1,3,7):
        sd=MAE[(k,L)]*1.2533
        for N in (7,30,90):
            days=sorted(mm); S=set(days); same=0; tot=0; diffs=[]; top_same=0; top_tot=0
            for d in days:
                win=[d-dt.timedelta(i) for i in range(N)]
                if not all(w in S for w in win): continue
                vals=[round(mm[w][k],1) for w in win]
                truth=1+sum(1 for x in vals[1:] if x>vals[0])
                for rep in range(3):
                    f=round(vals[0]+random.gauss(0,sd),1)
                    fr=1+sum(1 for x in vals[1:] if x>f)
                    tot+=1; diffs.append(abs(fr-truth)); same+= fr==truth
                    if truth==1: top_tot+=1; top_same+= fr==1
            print(f"{k} {L}日前 N={N}: 同じ順位 {same/tot:.1%}、順位のずれの平均 {st.mean(diffs):.2f}、中央値 {st.median(diffs)}、90%点 {sorted(diffs)[int(.9*len(diffs))]}、本当は1位の日を1位と出す {top_same/max(top_tot,1):.1%}")
