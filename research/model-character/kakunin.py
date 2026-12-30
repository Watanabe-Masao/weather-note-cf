"""count.py と別の書き方で、主な数を数え直す。＋あとから足した参考（答えには使わない）。
使い方: python3 kakunin.py <model-prev の 47893 のフォルダ> <csv>"""
import csv,glob,gzip,json,sys,math
from collections import defaultdict
from datetime import datetime,timedelta
from statistics import mean
R,C=sys.argv[1:3]
key=lambda s:(datetime.fromisoformat(s)-timedelta(hours=1)).date().isoformat()  # 0時は前の日の24時
P=defaultdict(lambda:defaultdict(list)); mid=defaultdict(lambda:defaultdict(list))
for f in glob.glob(R+'/*/*.json.gz'):
    m=f.split('/')[-1][:-8]; j=json.loads(gzip.open(f).read()); h=(j[0] if isinstance(j,list) else j)['hourly']
    g=lambda n:next((h[k] for k in h if k.startswith(n+'_previous_day1')),[None]*len(h['time']))
    for t,a,b,c in zip(h['time'],g('temperature_2m'),g('shortwave_radiation'),g('cloud_cover')):
        d=key(t); hh=int(t[11:13]) or 24
        if a is not None:P[m,'t'][d].append(a)
        if b is not None and 10<=hh<=15:P[m,'r'][d].append(b)
        if c is not None and 9<=hh<=15:P[m,'c'][d].append(min(100,max(0,c)))
O=defaultdict(list);S=defaultdict(float);W=defaultdict(float);G=defaultdict(float)
for r in csv.DictReader(open(C)):
    d=r['date']
    if r['temp']:O[d].append(float(r['temp']))
    S[d]+=float(r['sun'] or 0);W[d]+=float(r['rain'] or 0)
    if 10<=int(r['time'])<=15:G[d]+=float(r['radiation'] or 0)/.0036
days=[d for d in O if '2024-02-01'<=d<='2026-11-30' and len(O[d])==24]
def mavg(z):
    q=defaultdict(list)
    for d,v in z.items():q[d[5:7]].append(v)
    return mean(mean(v) for v in q.values() if len(v)>=3)
for m in('ecmwf_ifs025','gfs_global','icon_global','jma_gsm'):
    T=P[m,'t'];ok=[d for d in days if len(T[d])==24]
    print(m,len(ok),'差 %+.2f 最高 %+.2f 最低 %+.2f'%tuple(mavg({d:f(T[d])-f(O[d]) for d in ok}) for f in(lambda x:max(x)-min(x),max,min)))
def an(z):
    q=defaultdict(list)
    for d,v in z.items():q[d[:7]].append(v)
    return {d:v-mean(q[d[:7]]) for d,v in z.items()}
def toa(d):
    n=datetime.fromisoformat(d).timetuple().tm_yday;B=2*math.pi*(n-81)/364;la=math.radians(33.567);de=math.radians(23.45*math.sin(2*math.pi*(284+n)/365))
    e=9.87*math.sin(2*B)-7.53*math.cos(B)-1.5*math.sin(B);s=0
    for i in range(36):s+=max(0,math.sin(la)*math.sin(de)+math.cos(la)*math.cos(de)*math.cos(math.radians(15*(9+(i+.5)/6+(4*(133.549-135)+e)/60-12))))/6
    return .75*1361*(1+.033*math.cos(2*math.pi*n/365))*s
A={d:toa(d) for d in days}
M3=('ecmwf_ifs025','gfs_global','icon_global')
ok=[d for d in days if all(len(P[m,'t'][d])==24 and len(P[m,'r'][d])==6 and len(P[m,'c'][d])==7 for m in M3)]
sl=lambda x,y,D:10*sum(x[d]*y[d] for d in D)/sum(x[d]**2 for d in D)
ox,oy=an({d:100*G[d]/A[d] for d in ok}),an({d:max(O[d]) for d in ok})
for m in M3:
    x,y=an({d:100*sum(P[m,'r'][d])/A[d] for d in ok}),an({d:max(P[m,'t'][d]) for d in ok})
    f=lambda D:'%.2f(%d日)'%(sl(x,y,D)/sl(ox,oy,D),len(D))
    print('つながりの比',m,f(ok),'｜更新ごと',[f([d for d in ok if a<=d<b]) for a,b in(('2','2024-11-12'),('2024-11-12','2026-05-12'),('2026-05-12','3'))] if m==M3[0] else '',
      '｜あとからの参考 観測の雨1mm未満',f([d for d in ok if W[d]<1]),'季節',{s:f([d for d in ok if int(d[5:7])%12//3==i]) for i,s in enumerate('冬春夏秋')})
al=[d for d in ok if all(mean(P[m,'c'][d])>=90 for m in M3)]
print('3つとも雲90%以上',len(al),{m:round(mavg({d:100*sum(P[m,'r'][d])/A[d] for d in al}),1) for m in M3},'観測',round(mavg({d:100*G[d]/A[d] for d in al}),1))
E4={m:an({d:max(P[m,'t'][d])-max(O[d]) for d in days if len(P[m,'t'][d])==24}) for m in M3+('jma_gsm',)}
c=[d for d in days if all(d in e for e in E4.values())]
for s in(-1,1):
    h=[d for d in c if all(s*e[d]>=1 for e in E4.values())];print('同じ向き',s,len(h),'日 雨',sum(W[d]>=1 for d in h),'晴れ',sum(W[d]<1 and S[d]>=6 for d in h),h[-6:])
