"""Анализ турнира battle-lab: рейтинг эффективности (Брэдли — Терри с поправкой на бюджет) и «честная» цена.
python3 tools/battle-lab-analyze.py r0.json r1.json ... > report.json
Модель: сила стороны = θ_проекта + γ·ln(бюджет стороны); P(победа A) = σ(сила A − сила B); ничья = ½.
Честная цена отряда = 10 · (e·цена) / (e·цена гвардии без снаряжения), e = exp(θ/γ).
"""
import json, math, sys, collections

runs = [json.load(open(p)) for p in sys.argv[1:]]
designs = {d['id']: d for r in runs for d in r['designs']}
res = [x for r in runs for x in r['results']]
# Бои орков с орками и Хаоса с Хаосом в движке не идут (одна фракция не атакует свою) — исключаем.
ft = {i: d['ft'] for i, d in designs.items()}
res = [x for x in res if not (ft[x['a']] == ft[x['b']] and ft[x['a']] in ('orks', 'chaos'))]
ids = list(designs)
theta = {i: 0.0 for i in ids}
gamma = 1.0
def sig(z): return 1 / (1 + math.exp(-max(-30, min(30, z))))
obs = []
for x in res:
    y = 1.0 if x['win'] == 'a' else 0.0 if x['win'] == 'b' else 0.5
    obs.append((x['a'], x['b'], math.log(x['nA'] * x['pA']), math.log(x['nB'] * x['pB']), y))
lr, lam = 0.05, 0.01
for it in range(4000):
    g = {i: 0.0 for i in ids}; gg = 0.0
    for a, b, la, lb, y in obs:
        p = sig(theta[a] - theta[b] + gamma * (la - lb)); e = y - p
        g[a] += e; g[b] -= e; gg += e * (la - lb)
    for i in ids: theta[i] += lr * (g[i] / len(obs) * 50 - lam * theta[i])
    gamma = max(0.2, gamma + lr * gg / len(obs) * 50)
    mean = sum(theta.values()) / len(ids)
    for i in ids: theta[i] -= mean
ref = 'guard'
eff = {i: math.exp(theta[i] / gamma) for i in ids}
fair = {i: 10 * eff[i] * designs[i]['price'] / (eff[ref] * designs[ref]['price']) for i in ids}
stat = collections.defaultdict(lambda: {'n': 0, 'w': 0, 'd': 0, 'keep': 0.0, 'opp': collections.defaultdict(lambda: [0, 0, 0])})
for x in res:
    for me, other, side in ((x['a'], x['b'], 'a'), (x['b'], x['a'], 'b')):
        s = stat[me]; s['n'] += 1
        won = x['win'] == side; draw = x['win'] == 'draw'
        s['w'] += won; s['d'] += draw; s['keep'] += x['fa'] if side == 'a' else x['fb']
        o = s['opp'][other]; o[0] += won; o[1] += draw; o[2] += 1
out = {'battles': len(res), 'gamma': round(gamma, 3), 'designs': []}
for i in sorted(ids, key=lambda i: -eff[i]):
    s = stat[i]
    vs = sorted(((o, (v[0] + v[1] / 2) / v[2]) for o, v in s['opp'].items()), key=lambda t: t[1])
    out['designs'].append({'id': i, 'name': designs[i]['name'], 'faction': designs[i]['ft'], 'price': designs[i]['price'],
        'efficiency': round(eff[i] / eff[ref], 3), 'fair': round(fair[i]), 'winRate': round((s['w'] + s['d'] / 2) / max(1, s['n']), 3),
        'keep': round(s['keep'] / max(1, s['n']), 3), 'battles': s['n'],
        'worst': [(o, round(r, 2)) for o, r in vs[:3]], 'best': [(o, round(r, 2)) for o, r in vs[-3:]]})
out['pairs'] = [{'a': x['a'], 'b': x['b'], 'nA': x['nA'], 'nB': x['nB'], 'budgetA': x['nA'] * x['pA'], 'budgetB': x['nB'] * x['pB'],
                 'win': x['win'], 'keepA': round(x['fa'], 3), 'keepB': round(x['fb'], 3), 'rounds': x['rounds']} for x in res]
json.dump(out, sys.stdout, ensure_ascii=False)
