import sys,re,json,glob,os,pymupdf
P,D=sys.argv[1:3]; o={}
for f in sorted(glob.glob(f'{D}/charts/*/*.pdf')):
    ym=os.path.basename(f)[:7]
    for pg in pymupdf.open(f):
        ch=[(c['bbox'],c['c']) for b in pg.get_text('rawdict')['blocks'] for l in b.get('lines',[]) for s in l['spans'] for c in s['chars'] if c['c'].strip()]
        # 見出し「N日(曜)」：同じ高さで隣り合う字をつないで探す
        ch.sort(key=lambda q:(round((q[0][1]+q[0][3])/2),q[0][0]))
        heads=[]
        for i,(q,c) in enumerate(ch):
            if c in '0123456789０１２３４５６７８９':
                s=''.join(x[1] for x in ch[i:i+6]).translate(str.maketrans('０１２３４５６７８９（）','0123456789()'))
                m=re.match(r'(\d{1,2})日\((.)\)',s)
                if m and not(i and ch[i-1][1] in '0123456789' and abs(ch[i-1][0][2]-q[0])<2): heads.append((q[0],(q[1]+q[3])/2,int(m[1])))
        for x,y,d in heads:
            nx=min([h[0] for h in heads if h[0]>x+60 and abs(h[1]-y)<12] or [x+176]); nx=min(nx,x+178)
            k=f'{ym}-{d:02d}'
            t=''.join(c for q,c in ch if x-6<=q[0]<nx-6 and y-6<=(q[1]+q[3])/2<=y+74)
            if len(t)>len(o.get(k,'')): o[k]=t
json.dump(dict(sorted(o.items())),open(f'chart3_{P}.json','w'),ensure_ascii=False,indent=0)
from collections import Counter
print(P,len(o),sum('前線' in v for v in o.values()),sum(len(v) for v in o.values())//len(o),sorted(Counter(k[:7] for k in o).items())[:40])
