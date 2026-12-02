import json,re,sys,pickle
exec(open('/tmp/r9/attr.py').read().split("segs.sort()")[0].replace("js=open(sys.argv[1]","js=open('/tmp/wn62/dist/client/assets/index-CB3n43RL.js'").replace("m=json.load(open(sys.argv[1]+'.map'))","m=json.load(open('/tmp/wn62/dist/client/assets/index-CB3n43RL.js.map'))"))
segs.sort()
jsb=js.encode('utf-8'); total=len(jsb)
spans=[]
for i,(o,s) in enumerate(segs):
    e=segs[i+1][0] if i+1<len(segs) else total
    k=re.sub(r'^(\.\./)+','',src[s]) if s is not None else None
    if k and k.startswith('node_modules/'):
        p=k.split('/'); k='node_modules/'+(p[1] if not p[1].startswith('@') else p[1]+'/'+p[2])
    spans.append((o,e,k))
pickle.dump((jsb,spans),open('/tmp/r9/spans.pkl','wb'))
print(len(spans))
