#!/bin/bash
# usage: sweep.sh label N  (env vars passed through)
cd "$(dirname "$0")/.."
for s in $(seq 1 $2); do BRIEF=1 node tools/sim-campaign.mjs 100 $s 2>/dev/null; done | python3 -c "
import json,sys
rs=[json.loads(l) for l in sys.stdin if l.startswith('{')]
n=len(rs);types={'Династия':'Дин','Орки':'Орки','Хаос':'Хаос'}
agg={}
for r in rs:
  for k,v in r['surv'].items():
    t=[x for x in types if k.startswith(x)][0];a=agg.setdefault(t,{'alive':0,'cnt':0,'peak':0,'units':0,'death':[]})
    a['cnt']+=1;a['alive']+=v['deadAt'] is None;a['peak']+=v['peak'];a['units']+=v['units']
    if v['deadAt']:a['death'].append(v['deadAt'])
wins={};[wins.__setitem__(r['winner'] and [x for x in types if r['winner'].startswith(x)][0] or 'нет',wins.get(r['winner'] and [x for x in types if r['winner'].startswith(x)][0] or 'нет',0)+1) for r in rs]
ends=sorted(r['end'] for r in rs)
print('$1', 'n',n,'конец медиана',ends[n//2],'победы',wins,'бои',sum(r['battles'] for r in rs)//n)
for t,a in agg.items(): print('  ',t,'выжили %d%%'%(100*a['alive']/a['cnt']),'пик ср %.0f'%(a['peak']/a['cnt']),'в конце ср %.0f'%(a['units']/a['cnt']),'гибель ср',(sum(a['death'])//len(a['death'])) if a['death'] else '-')
"
