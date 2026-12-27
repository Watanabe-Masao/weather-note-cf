"""外部レビュー（1回目）の指摘を、実物で確かめた数え（値を見たあと。判定に使わない）。
使い方：python3 review1.py <材料のフォルダ>"""
import sys
import dan1 as d
R=sys.argv[1];S,P,T,O=d.spreads(R),d.past(R),d.telegrams(R),d.observed(R);W=d.widths(R,O)
f=lambda t,L,i:max(x for x in(P.get((t,L),{}).get(i),T.get((t,L),{}).get(i)) if x)[1]
def trail(v,n=30):
    o=[]
    for i,x in enumerate(v):
        w=[y for y in v[max(0,i-n):i+1] if y is not None]
        o.append(None if x is None or len(w)<16 else (sum(y<x for y in w)+(sum(y==x for y in w)-1)/2)/(len(w)-1))
    return o
def part(a,b,c):
    q=[z for z in zip(a,b,c) if None not in z];r=lambda i,j:d.spearman([z[i] for z in q],[z[j] for z in q])
    ab,ac,bc=r(0,1),r(0,2),r(1,2);return (ab-ac*bc)/((1-ac**2)*(1-bc**2))**.5
print('過去30日だけの中での順位：割れた日・そろった日の日数、差、関係、66通りの中の順')
for i in d.HOURS:
    for L in(3,5):
        m=[abs(f(t,L,i)-O[t][i]) for t in d.DAYS];s=[d.split_of(S,t,i,L+1) for t in d.DAYS]
        m2=[x if y is not None else None for x,y in zip(m,s)]
        r,ro=trail(s),trail(m2);hi=[x for x,k in zip(m2,r) if k is not None and k>=2/3];lo=[x for x,k in zip(m2,r) if k is not None and k<=1/3]
        rho=d.spearman(r,ro);pl=1+sum(d.spearman(r[k:]+r[:k],ro)>=rho for k in d.SHIFTS)
        print('過去だけの窓',i,L,len(hi),len(lo),round(d.mean(hi)-d.mean(lo),2),round(rho,2),pl)
    m=[abs(f(t,3,i)-O[t][i]) for t in d.DAYS];w=d.local([W[t,i] for t in d.DAYS])
    for L in(4,3):print('4つのモデルの幅を除いた関係',i,'計算',L,'日前',round(part(d.local([d.split_of(S,t,i,L) for t in d.DAYS]),d.local(m),w),3))
