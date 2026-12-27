"""別の計算での確かめ（読み込み以外を numpy で書き直した物）と、値を見たあとに足した数え（README の「あとから足した数え」）。
使い方：python3 tashikame.py <材料のフォルダ>"""
import sys
import dan1 as d,numpy as np
class stats:
  @staticmethod
  def rankdata(w,_=None):
    w=np.asarray(w);u,i,c=np.unique(w,return_inverse=True,return_counts=True);e=np.cumsum(c);return (e-(c-1)/2)[i]
  @staticmethod
  def spearmanr(a,b):return [np.corrcoef(stats.rankdata(a),stats.rankdata(b))[0,1]]
import json,gzip,glob
R=sys.argv[1]
sig={}
for p in glob.glob(R+'/spread/**/*.gz',recursive=True):
    day=p.split('/')[-2];h=json.loads(gzip.open(p).read())['hourly']
    for it,(a,b) in {'max':(11,16),'min':(3,9)}.items():
        for L in(3,5):
            sig.setdefault((day,it,L),[]).append(np.mean(np.array([np.nan if v is None else v for v in h[f'temperature_2m_spread_previous_day{L+1}'][a:b]],float)))
F={**{k:v for k,v in d.past(R).items()}}
for k,v in d.telegrams(R).items():
    for i,x in v.items():
        if i not in F.setdefault(k,{}) or F[k][i][0]<=x[0]:F[k][i]=x
O=d.observed(R);W=d.widths(R,O);D=d.DAYS
def loc(v):
    v=np.array(v,float);o=np.full(len(v),np.nan)
    for i in range(len(v)):
        w=v[max(0,i-15):i+16];w=w[~np.isnan(w)]
        if not np.isnan(v[i]):o[i]=(stats.rankdata(w,'average')[list(w).index(v[i])]-1)/(len(w)-1)
    return o
def sp(a,b):
    k=~(np.isnan(a)|np.isnan(b));return stats.spearmanr(a[k],b[k])[0]
for it in('max','min'):
  for L in(3,5):
    s=np.array([np.mean(sig[str(x),it,L]) for x in D]);m=np.array([abs(F[x,L][it][1]-O[x][it]) for x in D]);m[np.isnan(s)]=np.nan
    r,ro=loc(s),loc(m);hi,lo=m[r>=2/3],m[r<=1/3]
    print(it,L,len(m)-np.isnan(m).sum(),round(np.nanmean(hi),2),round(np.nanmean(lo),2),'rho',round(sp(r,ro),3),'中央値',np.nanmedian(hi),np.nanmedian(lo))
    if L==3:
        w=loc([W[x,it] for x in D]);k=~(np.isnan(r)|np.isnan(ro));rk=lambda z:stats.rankdata(z[k]);X=np.c_[np.ones(k.sum()),rk(w)]
        res=lambda y:y-X@np.linalg.lstsq(X,y,rcond=None)[0]
        a=res(rk(r));b=res(rk(ro));print('   幅を除いた関係',round(np.corrcoef(a,b)[0,1],3),' ずらし順位',1+sum(np.corrcoef(np.roll(a,-q),b)[0,1]>=np.corrcoef(a,b)[0,1] for q in range(14,len(a)-13)))
        j=[i for i in np.argsort(-r) if r[i]>=.9][:9];print('   割れた日',[(str(D[i]),round(float(s[i]),2),F[D[i],3][it][1],O[D[i]][it]) for i in j])
        # 期間を半分に
        for h in(slice(0,46),slice(46,92)):print('   半分',round(np.nanmean(m[h][r[h]>=2/3]),2),round(np.nanmean(m[h][r[h]<=1/3]),2))
