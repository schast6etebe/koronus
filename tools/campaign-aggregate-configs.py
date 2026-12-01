import json,glob,collections,os,sys
FAC=['Манибег','Рогал','Карреон','Орки','Хаос']
def load(tag):
    p=f'/home/claude/camp2/{tag}.jsonl'
    return [json.loads(l) for l in open(p) if l.startswith('{')] if os.path.exists(p) else []
def summary(rs):
    n=len(rs); out={'n':n,'fac':{},'tpl':{},'ends':[r['end'] for r in rs]}
    wins=collections.Counter((r['winner'] or 'нет') for r in rs); out['wins']=dict(wins)
    for f in FAC:
        a=[r['surv'][f] for r in rs if f in r['surv']]; ex=[r.get('exch',{}).get(f,{'killed':0,'lost':0}) for r in rs]
        raids=[x for r in rs for x in r.get('raids',[]) if x['j']=={'Манибег':'d1','Рогал':'d2','Карреон':'d3','Орки':'ork','Хаос':'ch'}[f]]
        k=sum(e['killed'] for e in ex); l=sum(e['lost'] for e in ex)
        dead=[x['deadAt'] for x in a if x['deadAt']]
        out['fac'][f]={'alive':round(100*sum(1 for x in a if x['deadAt'] is None)/max(1,n)),'peak':round(sum(x['peak'] for x in a)/max(1,n),1),
          'units':round(sum(x['units'] for x in a)/max(1,n),1),'regions':round(sum(x['regions'] for x in a)/max(1,n),1),
          'death':round(sum(dead)/len(dead)) if dead else None,'win':wins.get(f,0),'winPct':round(100*wins.get(f,0)/max(1,n)),
          'exch':round(k/max(1,l),2),'killed':round(k/max(1,n)),'lost':round(l/max(1,n)),
          'raids':len(raids),'raidOk':sum(1 for x in raids if x['ok'])}
    t=collections.defaultdict(lambda:[0,0,0,0])
    for r in rs:
        for k,v in r.get('tpl',{}).items(): x=t[k];x[0]+=v['fielded'];x[1]+=v['lost'];x[2]+=v['battles'];x[3]+=v['won']
    out['tpl']={k:{'fielded':v[0],'lostPct':round(100*v[1]/max(1,v[0])),'winPct':round(100*v[3]/max(1,v[2]))} for k,v in t.items()}
    out['engine']={'battles':sum(r['engine']['battles'] for r in rs),'rounds':round(sum(r['engine']['rounds'] for r in rs)/max(1,sum(r['engine']['battles'] for r in rs)),1)}
    out['ambush']=sum(r.get('ambush',0) for r in rs); out['ambushSet']=sum(r.get('ambushSet',0) for r in rs)
    return out
tags={'base':'С доктринами (Хаос: скверна 1000, 2000 жертв)','nodoc':'Без доктрин (все династии одинаковые)','t2000b1500':'Хаос: скверна 2000, 1500 жертв','t2000b1000':'Хаос: скверна 2000, 1000 жертв','t3000b1000':'Хаос: скверна 3000, 1000 жертв','t3000b700':'Хаос: скверна 3000, 700 жертв'}
res={k:{'label':v,**summary(load(k))} for k,v in tags.items()}
json.dump(res,open('/home/claude/camp2/summary.json','w'),ensure_ascii=False)
for k,v in res.items():
    print(f"== {v['label']} (партий {v['n']}, боёв {v['engine']['battles']}, засад {v['ambush']}/{v['ambushSet']}) победы {v['wins']}")
    for f,x in v['fac'].items(): print(f"   {f:8} дожили {x['alive']:3}%  побед {x['winPct']:3}%  обмен {x['exch']:.2f}  в конце {x['units']} отр / {x['regions']} рег  пик {x['peak']}  гибель {x['death']}  вылазки {x['raidOk']}/{x['raids']}")
