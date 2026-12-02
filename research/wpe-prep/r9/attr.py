import json, sys, gzip, zlib
from collections import defaultdict
B64="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
D={c:i for i,c in enumerate(B64)}
def vlq(s):
    out=[];v=0;sh=0
    for ch in s:
        d=D[ch];c=d&32;d&=31;v+=d<<sh
        if c: sh+=5
        else:
            neg=v&1;v>>=1;out.append(-v if neg else v);v=0;sh=0
    return out
js=open(sys.argv[1],encoding='utf-8').read()
m=json.load(open(sys.argv[1]+'.map'))
lines=js.split('\n')
starts=[];off=0
for l in lines: starts.append(off); off+=len(l.encode('utf-8'))+1
src=m['sources']
segs=[]  # (gen byte offset, srcidx)
si=0
for li,line in enumerate(m['mappings'].split(';')):
    col=0
    bline=lines[li] if li<len(lines) else ''
    # map char col to byte col
    for seg in line.split(','):
        if not seg: continue
        f=vlq(seg); col+=f[0]
        if len(f)>=4: si+=f[1]; s=si
        else: s=None
        bcol=len(bline[:col].encode('utf-8'))
        segs.append((starts[li]+bcol,s))
segs.sort()
total=len(js.encode('utf-8'))
jsb=js.encode('utf-8')
size=defaultdict(int); pieces=defaultdict(list)
for i,(o,s) in enumerate(segs):
    e=segs[i+1][0] if i+1<len(segs) else total
    k=src[s] if s is not None else '(対応なし)'
    size[k]+=e-o; pieces[k].append(jsb[o:e])
unm=segs[0][0] if segs else total
size['(対応なし)']+=unm
gz_total=len(gzip.compress(jsb,9))
res=[]
for k,v in size.items():
    g=len(zlib.compress(b''.join(pieces.get(k,[])),9)) if pieces.get(k) else 0
    res.append((k,v,g))
json.dump({"total":total,"gzip_total":gz_total,"mods":res},open(sys.argv[2],'w'),ensure_ascii=False)
print(total,gz_total,len(res))
