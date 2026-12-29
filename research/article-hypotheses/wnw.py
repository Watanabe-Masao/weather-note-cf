"""「西北西の風で乾く日」の数え（決め方：wnw.md）。使い方：python3 wnw.py <1時間ごとの CSV> <始まりの日> <終わりの日>
CSV は `npm run shelf -- csv obs-hourly --from 2015-12-31 --to 2021-10-31 --out <CSV>` で取り出す。読み方・晴れ・風は k04_2.py と同じ。"""
import csv,math,sys
from collections import Counter,defaultdict
from datetime import date,timedelta
D1=timedelta(days=1)
DIR={n:i*22.5 for i,n in enumerate('北 北北東 北東 東北東 東 東南東 南東 南南東 南 南南西 南西 西南西 西 西北西 北西 北北西'.split())}
season=lambda d:(d.month%12)//3
def side(a): return 'wnw' if 281.25<=a<303.75 else 'north' if a>=303.75 or a<56.25 else 'other'
def load(path):
    H={}
    for r in csv.DictReader(open(path)): H[(date.fromisoformat(r['date']),int(r['time']))]=r
    return H
def count(H,p):
    def num(s):
        try: return float(s.rstrip(' )]'))
        except (ValueError,AttributeError): return None
    def h(d,t,k):
        r=H.get((d,t)); return None if r is None else num(r[k])
    def vec(d):
        x=y=0
        for t in (11,12,13):
            s=h(d,t,'wind'); r=H.get((d,t)); a=r['direction'].rstrip(' )]') if r else None
            if s is None or not a: return None
            if a=='静穏': continue
            if a not in DIR: return None
            x+=s*math.sin(math.radians(DIR[a])); y+=s*math.cos(math.radians(DIR[a]))
        return None if math.hypot(x,y)<1e-9 else round(math.degrees(math.atan2(x,y)),6)%360
    def rain(d):
        v=[h(d,t,'rain') for t in range(1,25)]; return None if None in v else sum(v)
    def sunny(d):
        s=[x for x in (h(d,t,'sun') for t in range(6,20)) if x is not None]; r=rain(d)
        return None if r is None or len(s)<9 else sum(s)>=6-1e-9 and r==0
    dew=lambda d:[h(d,t,'dew') for t in (12,13,14,15)]
    A,B,skip=[],[],Counter(); d=p[0]
    while d<=p[1]:
        s=sunny(d)
        if s is None: skip['晴れか分からない']+=1
        elif s:
            v,u,x,y,r=vec(d),vec(d-D1),dew(d),dew(d-D1),rain(d-D1)
            if v is None or u is None or None in x+y or r is None: skip['風・露点・前の日の雨が無い']+=1
            else:
                z=(sum(x)-sum(y))/4; rec=(d,(season(d),r>=0.5),z<=-3+1e-9,round(z,2)); k=side(v)
                if k=='north': skip['北寄り']+=1
                elif k=='other': B.append(rec)
                elif side(u)!='other': skip['前の日から西北西か北寄り']+=1
                else: A.append(rec)
        d+=D1
    return A,B,skip
def judge(A,B):
    by=defaultdict(list)
    for r in B: by[r[1]].append(r[2])
    use=[r for r in A if r[1] in by]
    if min(len(use),len(B))<30: v='まだ言えない（30日に届かない）'
    else: v=None
    if not use: return dict(use=0,left=len(A),pa=None,pb=None,verdict=v)
    pa=sum(r[2] for r in use)/len(use); pb=sum(sum(by[r[1]])/len(by[r[1]]) for r in use)/len(use)
    return dict(use=len(use),left=len(A)-len(use),pa=pa,pb=pb,verdict=v or ('線を越えた' if pa>=1.5*pb-1e-12 and pa-pb>=.10-1e-12 else '線に届かない'))
def main():
    p=(date.fromisoformat(sys.argv[2]),date.fromisoformat(sys.argv[3])); A,B,skip=count(load(sys.argv[1]),p); j=judge(A,B)
    pc=lambda x:'—' if x is None else f'{x:.1%}'
    print(f'期間 {p[0]}〜{p[1]}　当てはまる日 {len(A)}（比べに使えた {j["use"]}・組の相手が無い {j["left"]}）　相手 {len(B)}　どちらにも入れない・使わない {dict(skip)}')
    print(f'割合 {pc(j["pa"])}　相手（季節と前の日の雨をそろえた）{pc(j["pb"])}　相手（そのまま）{sum(r[2] for r in B)}/{len(B)}　→ {j["verdict"]}')
    print('--参考（合否に使わない）')
    for name,f in (('前の日に雨なし',lambda r:not r[1][1]),('前の日に雨あり',lambda r:r[1][1]),*((n,lambda r,i=i:r[1][0]==i) for i,n in enumerate(('冬','春','夏','秋'))),*((str(y),lambda r,y=y:r[0].year==y) for y in range(p[0].year,p[1].year+1))):
        a,b=[r[2] for r in A if f(r)],[r[2] for r in B if f(r)]; print(f'  {name}：{sum(a)}/{len(a)}　相手 {sum(b)}/{len(b)}')
    z=sorted(r[3] for r in A)
    if z: print('  当てはまる日の露点の差の真ん中',z[len(z)//2] if len(z)%2 else (z[len(z)//2-1]+z[len(z)//2])/2,'　上がった日',sum(x>0 for x in z))
    print('  当てはまる日',[(str(r[0]),r[3]) for r in A])
if __name__=='__main__': main()
