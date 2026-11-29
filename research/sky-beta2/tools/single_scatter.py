# python3 -I research/sky-beta2/tools/single_scatter.py（11/29、#537。太陽 +5° の一回散乱だけ）
# 一回散乱だけの細かい積分（550 nm、CPU）。多重散乱を入れないので、本当の値の下限。
import numpy as np, math, sys
R0, RT = 6360.0, 6420.0
ray, HR = 0.0135578, 8.0
oz = 0.0018809
SOLAR = 1.8504
def dens(h, H): return np.exp(-np.maximum(h,0)/H)
def ozd(h): return np.clip(np.where(h<25, h/15-2/3, -h/15+8/3),0,1)
def ext(h, b0, H): return ray*dens(h,HR) + b0*dens(h,H) + oz*ozd(h)
def tr_to_sun(p, s, b0, H):
    # p: (N,3) points; s: sun unit vector. integrate to top; if hits ground -> 0
    out=np.ones(len(p))
    for k in range(len(p)):
        o=p[k]; b=o@s; c=o@o-R0*R0
        disc=b*b-c
        if disc>0 and -b-math.sqrt(disc)>0: out[k]=0; continue
        c2=o@o-RT*RT; t1=-b+math.sqrt(b*b-c2)
        n=400; ts=(np.arange(n)+0.5)/n
        ts=t1*ts**2  # 近くを細かく
        dt=np.diff(np.concatenate([[0],t1*((np.arange(n)+1)/n)**2]))
        q=o+np.outer(ts,s); h=np.linalg.norm(q,axis=1)-R0
        out[k]=math.exp(-np.sum(ext(h,b0,H)*dt))
    return out
def cs(g,mu): k=3/(8*math.pi)*(1-g*g)/(2+g*g); return k*(1+mu*mu)/(1+g*g-2*g*mu)**1.5
def radiance(sun_alt, view_az_diff, view_alt, aod, H):
    b0=aod/H
    s=np.array([0,math.cos(math.radians(sun_alt)),math.sin(math.radians(sun_alt))])
    a=math.radians(view_az_diff); e=math.radians(view_alt)
    v=np.array([math.sin(a)*math.cos(e),math.cos(a)*math.cos(e),math.sin(e)])
    o=np.array([0,0,R0+0.01])
    b=o@v; c=o@o-RT*RT; tmax=-b+math.sqrt(b*b-c)
    n=4000; edges=tmax*(np.arange(n+1)/n)**2; ts=(edges[1:]+edges[:-1])/2; dt=np.diff(edges)
    q=o+np.outer(ts,v); h=np.linalg.norm(q,axis=1)-R0
    e_=ext(h,b0,H); tv=np.exp(-np.cumsum(e_*dt)+e_*dt/2)
    ts_=tr_to_sun(q,s,b0,H)
    mu=float(v@s)
    pr=3/(16*math.pi)*(1+mu*mu)
    sc=ray*dens(h,HR)*pr + 0.9*b0*dens(h,H)*cs(0.8,mu)
    return SOLAR*np.sum(tv*ts_*sc*dt)*1000  # mW
for aod,H in [(0.005328*1.2,1.2),(0.3,0.5),(0.3,1.2),(0.3,3)]:
    print(aod,H,[round(radiance(5.0085,d,a,aod,H),2) for d,a in [(0,3),(90,3),(180,3),(0,90)]])
