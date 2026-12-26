"""k04_2.py を使わない照らし（pandas）と、あとから見た参考の数。使い方：python3 k04_2_check.py <1時間ごとの CSV> <k04_2.py の出力>"""
import sys,re
import pandas as pd, numpy as np
h=pd.read_csv(sys.argv[1],dtype={'direction':str,'marks':str})
day=h.groupby('date').agg(sun=('sun','sum'),rain=('rain','sum'))
names='北 北北東 北東 東北東 東 東南東 南東 南南東 南 南南西 南西 西南西 西 西北西 北西 北北西'.split()
an=h.direction.map({n:np.deg2rad(22.5*i) for i,n in enumerate(names)}).fillna(0); sp=h.wind.where(h.direction!='静穏',0)
k=h.time.isin([11,12,13]); g=lambda s:s[k].groupby(h.date[k]).sum()
dr=np.rad2deg(np.arctan2(g(sp*np.sin(an)),g(sp*np.cos(an))))%360; nor=(dr>=303.75)|(dr<56.25)
m=h[h.time.between(12,15)].groupby('date').dew.mean(); cl=(day.sun>=5.9999)&(day.rain==0)
t=pd.DataFrame(dict(cl=cl,p=cl.shift(1),nor=nor,q=nor.shift(1),dd=m-m.shift(1),pd=m.shift(1),c=cl.shift(2)))
t=t[(t.cl==True)&(t.p==True)]; A=t[(t.nor==True)&(t.q==False)]; B=t.drop(A.index); hit=lambda x:((x.dd<=-2.9999).sum(),len(x))
print('別計算',hit(A),hit(B))
got=set(re.findall(r"'(20\d\d-\d\d-\d\d)'",open(sys.argv[2]).read())); print('くいちがう日',set(A.index)^got)
print('--参考（あとから見た）'); y=lambda x:x.index.str[:4]
print('年ごと',{Y:(hit(A[y(A)==Y]),hit(B[y(B)==Y])) for Y in sorted(set(y(t)))})
print('前の日が北寄りでない日どうし',hit(B[B.q==False]),'両日とも北寄り',hit(B[(B.nor==True)&(B.q==True)]))
print('露点差の真ん中',A.dd.median(),B.dd.median(),'上がった日',(A.dd>0).sum(),(B.dd>0).sum())
print('2日目だけ',hit(A[A.c!=True]),hit(B[B.c!=True]))
print('大きく乾いた日のうち変わった日',hit(A)[0],hit(A)[0]+hit(B)[0])
