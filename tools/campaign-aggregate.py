import json,sys,collections
rs=[json.loads(l) for f in sys.argv[1:] for l in open(f) if l.startswith('{')]
n=len(rs);types=['Династия','Орки','Хаос']
T=lambda k:[t for t in types if k.startswith(t)][0]
agg=collections.defaultdict(lambda:collections.defaultdict(float));wins=collections.Counter();ends=[]
ex=collections.defaultdict(lambda:[0,0]);tpl=collections.defaultdict(lambda:[0,0,0,0]);eng=[0,0,0]
for r in rs:
  ends.append(r['end']);wins[T(r['winner']) if r['winner'] else 'нет']+=1
  for k,v in r['surv'].items():
    a=agg[T(k)];a['n']+=1;a['alive']+=v['deadAt'] is None;a['peak']+=v['peak'];a['units']+=v['units'];a['regions']+=v['regions']
    if v['deadAt']:a['dead']+=v['deadAt'];a['nd']+=1
  for k,v in r.get('exch',{}).items(): ex[T(k)][0]+=v['killed'];ex[T(k)][1]+=v['lost']
  for k,v in r.get('tpl',{}).items(): t=tpl[k];t[0]+=v['fielded'];t[1]+=v['lost'];t[2]+=v['battles'];t[3]+=v['won']
  e=r['engine'];eng[0]+=e['battles'];eng[1]+=e['rounds'];eng[2]+=e['ms']
print('партий',n,'конец медиана',sorted(ends)[n//2],'победы',dict(wins),'боёв на движке',eng[0],'ср. раундов',round(eng[1]/max(1,eng[0]),1),'ср. мс',round(eng[2]/max(1,eng[0])))
for t,a in agg.items():print(f"  {t:9} дожили {100*a['alive']/a['n']:.0f}%  пик {a['peak']/a['n']:.0f}  в конце {a['units']/a['n']:.0f} отр, {a['regions']/a['n']:.1f} рег  гибель ср {a['dead']/a['nd'] if a['nd'] else 0:.0f}  уничтожил/потерял (очки) {ex[t][0]/n:.0f}/{ex[t][1]/n:.0f} = {ex[t][0]/max(1,ex[t][1]):.2f}")
print('шаблоны (выставлено, погибло, % гибели, % боёв выиграно):')
for k,v in sorted(tpl.items(),key=lambda x:-x[1][0])[:40]:print(f"  {k:28} {v[0]:5} {v[1]:5}  {100*v[1]/v[0]:3.0f}%  {100*v[3]/max(1,v[2]):3.0f}%")
