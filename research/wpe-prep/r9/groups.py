import json,pickle,gzip,sys
sys.argv=['x']
exec(open('/tmp/r9/excl.py').read().split("if __name__")[0])
jsb,spans=pickle.load(open('/tmp/r9/spans.pkl','rb'))
def gzsize(removed):
    b=b''.join(jsb[o:e] for o,e,k in spans if k not in removed)
    return len(gzip.compress(b,9)), len(b)
G0,_=gzsize(set())
groups=[
 ("満月の物語（絵本）",["src/ui/MoonStory.tsx"]),
 ("イベントの画面（満月の名前・月の画面を含む、絵本を除く）",["src/ui/EventSheet.tsx"]),
 ("管理者の画面",["src/account/AdminPage.tsx"]),
 ("設定（管理者の画面を除く）",["src/ui/Settings.tsx"]),
 ("β の根拠の画面",["src/beta/BasisSheet.tsx"]),
 ("太陽の画面（空の絵）",["src/ui/SunSheet.tsx"]),
 ("月・年の振り返り",["src/ui/MonthReview.tsx","src/ui/YearReview.tsx"]),
 ("β の記録の画面（空の写真を含む）",["src/ui/ReportSheet.tsx".replace('ui','beta')]),
 ("雨の今の画面",["src/ui/rainNow/RainNowBoard.tsx"]),
 ("台風・条件から選ぶ・肌感・カレンダーの画面",["src/ui/TyphoonSheet.tsx","src/ui/ConditionSheet.tsx","src/ui/FeelSheet.tsx","src/ui/CalendarModal.tsx"]),
]
cum=[];prev=set();prevgz=G0;out=[]
for name,roots in groups:
    cum+=roots
    ex=excl(cum)
    inc=ex-prev
    g,_=gzsize(ex)
    mn=sum(size.get(x,0) for x in inc)
    out.append((name,roots,mn,prevgz-g,sorted(inc,key=lambda x:-size.get(x,0))[:6],len(inc)))
    prev=ex;prevgz=g
print("bundle gz",G0, "total min",len(jsb))
for name,roots,mn,dg,top,n in out:
    print(f"{name}\t{mn/1000:.1f}\t{dg/1000:.1f}\t{n}\t"+", ".join(f"{t}({size.get(t,0)/1000:.1f})" for t in top))
print("合計 min",sum(o[2] for o in out)/1000,"gz",(G0-prevgz)/1000)
json.dump([(o[0],o[1],o[2],o[3],[(t,size.get(t,0)) for t in o[4]],o[5]) for o in out],open('/tmp/r9/groups.json','w'),ensure_ascii=False)
