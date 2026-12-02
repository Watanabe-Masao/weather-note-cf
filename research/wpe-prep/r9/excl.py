import json,re,sys
G=json.load(open('/tmp/r9/graph.json'))
d=json.load(open('/tmp/r9/index.json'))
size={};gz={}
for k,v,g in d['mods']:
    n=re.sub(r'^(\.\./)+','',k)
    if n.startswith('node_modules/'):
        p=n.split('/'); n='node_modules/'+(p[1] if not p[1].startswith('@') else p[1]+'/'+p[2])
    size[n]=size.get(n,0)+v; gz[n]=gz.get(n,0)+g
def reach(start,cut):
    seen=set();st=[start]
    while st:
        f=st.pop()
        if f in seen or f in cut: continue
        seen.add(f); st.extend(G.get(f,[]))
    return seen
ALL=reach('src/main.tsx',set())
def excl(roots):
    kept=reach('src/main.tsx',set(roots))
    return ALL-kept
if __name__=='__main__':
    res=[]
    for f in G:
        if f.startswith('node_modules') or f=='src/main.tsx': continue
        ex=excl([f])
        res.append((sum(size.get(x,0) for x in ex),sum(gz.get(x,0) for x in ex),f,len(ex)))
    res.sort(reverse=True)
    for s,g,f,n in res[:60]: print(f"{s/1000:7.1f} {g/1000:6.1f} {n:4d} {f}")
    print('total mapped',sum(size.get(x,0) for x in ALL)/1000)
