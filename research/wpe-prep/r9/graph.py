import os, re, json, sys
ROOT='/tmp/wn62'
IMP=re.compile(r'''(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\s+from\s+)?["']([^"']+)["']''')
def strip_types(src):
    return src
def resolve(frm, spec):
    if spec.startswith('.'):
        base=os.path.normpath(os.path.join(os.path.dirname(frm),spec))
        for ext in ('','.ts','.tsx','.js','.json','/index.ts','/index.tsx'):
            p=base+ext
            if os.path.isfile(os.path.join(ROOT,p)): return p
        return None
    if spec.startswith('/'): return None
    pkg=spec.split('/')[0] if not spec.startswith('@') else '/'.join(spec.split('/')[:2])
    return 'node_modules/'+pkg
G={}
def visit(f):
    if f in G: return
    G[f]=set()
    if f.startswith('node_modules/'): return
    src=open(os.path.join(ROOT,f),encoding='utf-8').read()
    for m in IMP.finditer(src):
        stmt=m.group(0)
        if re.match(r'(import|export)\s+type\b',stmt): continue
        r=resolve(f,m.group(1))
        if r and not r.endswith(('.css','.webp','.png','.svg')) and '?' not in m.group(1):
            G[f].add(r); visit(r)
visit('src/main.tsx')
json.dump({k:sorted(v) for k,v in G.items()},open('/tmp/r9/graph.json','w'))
print(len(G))
