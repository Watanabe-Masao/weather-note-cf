"""wnw.py を、手で作った値で確かめる（実際の記録は読まない）。"""
from datetime import date,timedelta
from wnw import count,judge
D=lambda i:date(2020,1,1)+timedelta(days=i)
def day(i,wind,dew,sun=1.0,rain=0.0):
    return {(D(i),t):dict(date=str(D(i)),time=t,direction=wind,wind='3',dew=str(dew),sun=str(sun) if 8<=t<=16 else ('' if t<7 or t>17 else '0'),rain=str(rain if t==3 else 0)) for t in range(1,25)}
def run(*ds):
    H={}
    for i,x in enumerate(ds): H.update(day(i,*x))
    return count(H,(D(1),D(len(ds)-1)))
A,B,s=run(('西',10),('西北西',7)); assert (len(A),len(B),A[0][2])==(1,0,True)          # ちょうど 3℃ は乾いたに入る
A,B,s=run(('西',10),('西北西',7.1)); assert A[0][2] is False
A,B,s=run(('西',10),('西',5)); assert (len(A),len(B),B[0][2])==(0,1,True)               # 西は相手
A,B,s=run(('西',10),('北西',5)); assert s['北寄り']==1 and not A and not B
A,B,s=run(('西北西',10),('西北西',5)); assert s['前の日から西北西か北寄り']==1 and not A
A,B,s=run(('北',10),('西北西',5)); assert s['前の日から西北西か北寄り']==1
A,B,s=run(('西',10,1.0,2.0),('西北西',5)); assert A[0][1]==(0,True)                       # 前の日が雨の組
A,B,s=run(('西',10),('西北西',5,1.0,0.5)); assert not A and not B                         # その日が雨なら晴れでない
A,B,s=run(('西',10),('西北西',5,0.5)); assert not A                                       # 日照 4.5 時間
A,B,s=run(('西',10),('×',5)); assert s['風・露点・前の日の雨が無い']==1
R=lambda n,k,dry:[(D(0),k,i<dry,0) for i in range(n)]
assert judge(R(30,(0,False),9),R(100,(0,False),20))['verdict']=='線を越えた'              # 30% と 20%：1.5倍・10ポイントちょうど
assert judge(R(30,(0,False),8),R(100,(0,False),20))['verdict']=='線に届かない'
assert judge(R(29,(0,False),29),R(100,(0,False),1))['verdict'].startswith('まだ')
j=judge(R(30,(0,False),30)+R(5,(1,True),0),R(100,(0,False),10)); assert (j['use'],j['left'],j['pa'])==(30,5,1.0)
j=judge(R(30,(0,False),0)+R(10,(0,True),0),R(50,(0,False),5)+R(50,(0,True),25)); assert abs(j['pb']-(30*.1+10*.5)/40)<1e-9
print('ok')
