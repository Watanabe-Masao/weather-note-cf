# コールドムーンの光と影を、毎コマの型抜き（mask）・ぼかし（filter）・色の重ね方（mix-blend-mode）なしで描けるように、先に絵へ焼き込む
# （2026-12-25、iPhone の描く負荷）。手で走らせ、出来た物は、元（pack/light/）を weather-note-art-src に入れてマージし、一覧（node scripts/art-src-list.ts）と webp をこのリポジトリに置く：
#   python3 scripts/story-cold-light.py && node scripts/story-assets.ts cold   （そのあと STORY_ASSET_VERSION を上げる）
# 元：weather-note-art-src（隣に置くか、ART_SRC で場所を教える）の story/cold/pack/ の素材と、light/source.json（焼き込む前の場面の SVG の層。2026-12-25 の ColdWorld.tsx から取り出した）。
# 出す物：pack/light/*.png と、幹の輪郭の線（src/design/story/coldTrunk.ts）。Playwright・Pillow・numpy・OpenCV を使う。
#   足し算（screen）の層 → 白に近い色の透けた絵、かけ算（multiply）の層 → 黒に近い色の透けた絵。普通に重ねて、ほぼ同じ見え方になる。
import io, json, os, re, tempfile
import cv2, numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); P=os.path.abspath((os.environ.get('ART_SRC') or ROOT+'/../weather-note-art-src')+'/story/cold/pack')+'/'; OUT=P+'light/'; assert os.path.isdir(OUT),f'元の画像がありません：{OUT}'
F={'limb':'c05e-limb','trunk-fork':'c05d-trunk-fork','trunk-plain':'c05b-trunk-plain','trunk-hole':'c05-trunk-hole','trunk-dawn':'c05c-trunk-dawn','bough':'c09c-bough','hole-sleep':'a11-hole-sleep-feather','perch':'c01-perch','cling':'c03c-cling','middle-c2':'c08-middle-c2'}
fix=lambda s:re.sub(r'/event/story/cold/([\w-]+)\.webp\?v=\d+',lambda m:'file://'+P+F[m[1]]+'.png',s)
q=json.load(open(OUT+'source.json',encoding='utf-8')); defs=fix(q['defs'])
clean=lambda s:re.sub(r'(visibility|opacity|translate|rotate|scale|transform-origin): [^;"]+;?','',re.sub(r' opacity="0"','',s))
T=q['trunk']; path=re.search(r'<path class="cw-trunk" d="([^"]+)"',T)[1]; subs=['M'+x for x in path.split('M')[1:]]
imgs=re.findall(r'<image[^>]*>(?:</image>)?',T); g=re.findall(r'<g clip-path.*?</g>',T)
def im(n): return next(x for x in imgs if F[n] in fix(x) or n in x)
bodies={}
with sync_playwright() as p:
    b=p.chromium.launch(args=['--allow-file-access-from-files']); 
    def rend(body,box,ppu):
        x0,y0,x1,y1=box; W=round((x1-x0)*ppu);H=round((y1-y0)*ppu)
        c=b.new_context(viewport={'width':W,'height':H}); pg=c.new_page()
        html=f'<!doctype html><style>html,body{{margin:0;background:transparent}}svg{{display:block}}</style><svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="{x0} {y0} {x1-x0} {y1-y0}" preserveAspectRatio="none"><defs>{defs}</defs>{q["filt"]}{q["lsg"]}{body}</svg>'
        fn=os.path.join(tempfile.gettempdir(),'cold-light.html'); open(fn,'w').write(html); pg.goto('file://'+fn); pg.wait_for_timeout(700)
        a=np.asarray(Image.open(io.BytesIO(pg.screenshot(omit_background=True))).convert('RGBA')).copy(); c.close(); return a
    save=lambda n,a:(Image.fromarray(a.astype(np.uint8)).save(OUT+n+'.png'),print(n,a.shape))
    # 1) 縁をぼかした幹
    limbs=f'<path d="{subs[1]} {subs[2]}" fill="#f3e9e4"/>'+fix(''.join(g))
    save('limbs',rend(limbs,(36,-300,316,70),2.6))
    fork=fix(im('trunk-fork')); hole=fix(im('trunk-hole')); plain=fix(im('trunk-plain'))
    save('fork',rend(fork,(98,20,304,430),3.75)); 
    save('hole',rend(hole,(176,482,262,642),9.7))
    # 2) 光
    def screen(a):  # 足し算（screen）の層を、白に近い色の透けた絵に
        s=a[...,:3].astype(float)*a[...,3:]/255; m=s.max(-1,keepdims=True); o=np.zeros_like(a); o[...,:3]=np.where(m>0,s/np.maximum(m,1e-6)*255,255); o[...,3]=m[...,0]; return o
    noblend=lambda s:s.replace('mix-blend-mode: screen;','')
    save('crest',screen(rend(clean(noblend(q['crest'])),(-300,660,700,1000),1)))
    save('afterglow',rend(clean(q['after']),(-60,380,480,580),1))
    save('longshadow',rend(clean(q['ls']),(180,650,660,800),2))
    HX,HY=217,548
    bl=clean(fix(q['bl'])).replace('<g class','<g opacity="0.85" class'); bl2=clean(fix(q['bl2'])).replace('<g class','<g opacity="0.55" class')
    save('birdlight',rend(f'<g clip-path="url(#cw-hole)">{bl}{bl2}</g>',(HX-15,HY-15,HX+15,HY+15),16))
    band=clean(noblend(q['band']))
    for n,cx in (('r',22),('c',0),('l',-22)):
        off=cx+49; save('rim-'+n,screen(rend(re.sub(r'transform="matrix\(1,0,0,1,100,0\)"',f'transform="translate({off} 0)"',band),(HX-32,HY-34,HX+32,HY+34),5)))
    bird=lambda s:re.sub(r'data-svg-origin="[^"]*"|transform="matrix[^"]*"','',clean(fix(s)))
    pb=json.loads(json.dumps(re.search(r'x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"',q['perch']).groups())); x,y,w,h=map(float,pb)
    print(re.findall('style="[^"]*"',bird(q['perch']))[:5])
    save('perch-warm',rend(bird(q['perch']),(x,y,x+w,y+h),768/w))
    x,y,w,h=map(float,re.search(r'x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"',q['seed']).groups())
    save('cling-warm',rend(bird(q['seed']),(x,y,x+w,y+h),640/w))
    # 根元の雪（幹にかかる分だけ）と、稜線より上に出る中景の林（沈める形）
    TR=f'<path d="{path}" fill="#fff"/>'+plain+hole+fork+fix(''.join(g))
    box=(176,684,262,712); m=rend(q['mound'],box,10); t=rend(TR,box,10)[...,3]/255.; m=m.astype(float); m[...,3]*=t; save('mound',m)
    LAND='M-700 560 L -200 500 L -120 540 L -20 470 L 60 520 L 130 462 L 210 516 L 290 474 L 370 522 L 450 482 L 540 530 L 1100 500 L 1100 1400 L -700 1400 Z'
    box=(-110,496,510,560); mi=f'<image href="file://{P}{F["middle-c2"]}.png" x="-110" y="496" width="620" height="{620*724/2172}"/>'
    m=rend(mi,box,3).astype(float); l=rend(f'<path d="{LAND}"/>',box,3)[...,3]/255.; m[...,3]*=1-l; save('middle-top',m)
    # 3) 木の輪郭
    a=rend(f'<path d="{path}" fill="#fff"/>'+plain+hole+fork+fix(''.join(g)),(36,-300,316,716),6)[...,3]
    b.close()
cs,_=cv2.findContours((a>20).astype(np.uint8),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
out=[]
for c in cs:
    if cv2.contourArea(c)<600: continue
    k=cv2.approxPolyDP(c,0.9,True)[:,0,:].astype(float)
    # 画素の真ん中を通るので、外へ半画素
    out.append('M'+' '.join(f'{(x+.5)/6+36:.1f} {(y+.5)/6-300:.1f}' for x,y in k)+'Z'); print('輪郭の点',len(k))
f=ROOT+'/src/design/story/coldTrunk.ts'; t=open(f,encoding='utf-8').read()
open(f,'w',encoding='utf-8').write(t[:t.index('  "')]+'  "'+' '.join(out)+'";\n')
A=lambda n:np.asarray(Image.open(P+n+'.png').convert('RGBA')).astype(float)
def sc(a,b=0):  # b：後ろの明るさの目安（夕暮れ・朝の空は明るいので、色が沈まないように白へ寄せる）
    s=a[...,:3]*a[...,3:]/255; m=s.max(-1,keepdims=True); k=np.where(m>0,s/np.maximum(m,1e-6),1); return np.dstack([(b+(1-b)*k)*255,m[...,0]])
save('air',sc(A('c12-air'),.65)); save('moon-air',sc(A('c12b-moon-air')))
def mul(a):  # かけ算の層（白＝変えない）を、黒に近い色の透けた絵に
    al=a[...,3:]/255; s=a[...,:3]/255*al+(1-al); d=1-s; m=d.max(-1,keepdims=True); col=np.where(m>0,1-d/np.maximum(m,1e-6),0); return np.dstack([col*255,m[...,0]*255])
save('mist',mul(A('c12c-mist')))
r=A('moon-relief'); H,W=r.shape[:2]; r=mul(r); yy,xx=np.mgrid[:H,:W]; d=np.hypot(xx-(W-1)/2,yy-(H-1)/2)*(2*62*1.06/min(W,H)); r[...,3]*=np.clip((62-d)*4+.5,0,1); save('relief',r)
