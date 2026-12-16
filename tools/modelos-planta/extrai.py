"""Lê o PDF do magicplan e extrai, por planta, paredes (linha de centro + espessura),
janelas, portas e nomes de cômodos, em metros. Saída: JSON no stdout."""
import sys, re, json, math
import pymupdf, numpy as np
from PIL import Image, ImageDraw

S = 4  # pixels por ponto
TIT = re.compile(r'^(Andar Térreo|\d+º Piso)$')


def subpaths(dr):
    out, cur, last = [], [], None
    for it in dr['items']:
        k = it[0]
        if k == 're':
            r = it[1]
            out.append([(r.x0, r.y0), (r.x1, r.y0), (r.x1, r.y1), (r.x0, r.y1)])
            last = None
            continue
        if k == 'qu':
            q = it[1]
            out.append([(q.ul.x, q.ul.y), (q.ur.x, q.ur.y), (q.lr.x, q.lr.y), (q.ll.x, q.ll.y)])
            last = None
            continue
        p0, p1 = it[1], it[-1]
        if last is None or abs(p0.x - last[0]) > 0.01 or abs(p0.y - last[1]) > 0.01:
            if len(cur) > 2:
                out.append(cur)
            cur = [(p0.x, p0.y)]
        if k == 'c':
            for t in (0.25, 0.5, 0.75):
                a, b, c, e = it[1], it[2], it[3], it[4]
                u = 1 - t
                cur.append((u**3 * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t**3 * e.x,
                            u**3 * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t**3 * e.y))
        cur.append((p1.x, p1.y))
        last = (p1.x, p1.y)
    if len(cur) > 2:
        out.append(cur)
    return out


def preto(c):
    return c is not None and max(c) < 0.03


def branco(c):
    return c is not None and min(c) > 0.97


def runs(col):
    """início/fim (exclusivo) das sequências de 1 num vetor."""
    d = np.diff(np.concatenate(([0], col.astype(np.int8), [0])))
    return list(zip(np.where(d == 1)[0], np.where(d == -1)[0]))


def faixas(mask, tmax, tmin):
    """Segmentos 'horizontais': colunas vizinhas com a mesma faixa vertical curta."""
    H, W = mask.shape
    abertos, prontos = {}, []
    for x in range(W):
        novos = {}
        for y0, y1 in runs(mask[:, x]):
            if not (tmin <= y1 - y0 <= tmax):
                continue
            achou = None
            for k in abertos:
                if abs(k[0] - y0) <= 1 and abs(k[1] - y1) <= 1:
                    achou = k
                    break
            if achou:
                seg = abertos.pop(achou)
                seg['x1'] = x + 1
                seg['ys'].append((y0, y1))
                novos[(y0, y1)] = seg
            else:
                novos[(y0, y1)] = {'x0': x, 'x1': x + 1, 'ys': [(y0, y1)]}
        prontos += abertos.values()
        abertos = novos
    prontos += abertos.values()
    out = []
    for s in prontos:
        y0 = np.median([a for a, b in s['ys']])
        y1 = np.median([b for a, b in s['ys']])
        out.append((s['x0'], s['x1'], float(y0), float(y1)))
    return out


def planta(pg, y0, y1, k):
    reg = pymupdf.Rect(20, y0, 580, y1)
    drs = [d for d in pg.get_drawings() if reg.contains((d['rect'].tl + d['rect'].br) / 2)]
    paredes, janelas, arcos, pisos, finas = [], [], [], [], []
    for d in drs:
        f = d.get('fill')
        if d['type'] == 'f' and f and f[0] < 0.01 and abs(f[2] - 0.098) < 0.01:
            pisos += subpaths(d)
        if d['type'] == 'f' and preto(d.get('fill')) and (d.get('fill_opacity') or 1) > 0.9:
            paredes += subpaths(d)
        elif d['type'] in ('f', 'fs') and branco(d.get('fill')) and (d['type'] == 'f' or preto(d.get('color'))):
            r = d['rect']
            a, b = sorted((r.width, r.height))
            if 1.6 <= a <= 4.6 and b >= 3 * a and b > 5:
                janelas.append(r)
        elif d['type'] == 's' and preto(d.get('color')) and 0.4 <= (d.get('width') or 0) <= 0.5 and min(d['rect'].width, d['rect'].height) < 0.3 and max(d['rect'].width, d['rect'].height) > 5:
            finas.append(d['rect'])
        elif d['type'] == 's' and any(it[0] == 'c' for it in d['items']) and preto(d.get('color')):
            r = d['rect']
            if 5 < max(r.width, r.height) < 45 and min(r.width, r.height) > 4:
                arcos.append(r)
    if not paredes:
        return None
    xs = [p[0] for s in paredes for p in s] + [r.x0 for r in janelas] + [r.x1 for r in janelas]
    ys = [p[1] for s in paredes for p in s] + [r.y0 for r in janelas] + [r.y1 for r in janelas]
    ox, oy = min(xs) - 4, min(ys) - 4
    W, H = int((max(xs) - ox + 4) * S), int((max(ys) - oy + 4) * S)
    img = Image.new('1', (W, H), 0)
    dr = ImageDraw.Draw(img)
    px = lambda p: ((p[0] - ox) * S, (p[1] - oy) * S)
    for s in paredes:
        dr.polygon([px(p) for p in s], fill=1)
    meia = 0.05 * k  # parede desenhada como linha: 10 cm
    for r in finas:
        cx, cy = (r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2
        q = (r.x0 - meia, cy - meia, r.x1 + meia, cy + meia) if r.width > r.height else (cx - meia, r.y0 - meia, cx + meia, r.y1 + meia)
        dr.rectangle([px(q[:2]), px(q[2:])], fill=1)
    so = np.array(img, dtype=bool)
    # janela só vale se as duas pontas encostam em parede (ou em outra janela)
    def toca(x, y):
        X, Y = int((x - ox) * S), int((y - oy) * S)
        if 0 <= Y < so.shape[0] and 0 <= X < so.shape[1] and so[Y, X]:
            return True
        return any(q is not eu and not q.contains((eu.tl + eu.br) / 2) and q.x0 - 0.3 <= x <= q.x1 + 0.3 and q.y0 - 0.3 <= y <= q.y1 + 0.3 for q in janelas0)
    janelas0 = list({(round(r.x0, 1), round(r.y0, 1), round(r.x1, 1), round(r.y1, 1)): r for r in janelas}.values())
    janelas = []
    for r in janelas0:
        cx, cy = (r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2
        outros = [q for q in janelas0 if q is not r]
        if r.width >= r.height:
            ends = [(r.x0 - 0.6, cy), (r.x1 + 0.6, cy)]
        else:
            ends = [(cx, r.y0 - 0.6), (cx, r.y1 + 0.6)]
        eu = r
        if all(toca(*e) for e in ends):
            janelas.append(r)
    for r in janelas:
        dr.rectangle([px((r.x0, r.y0)), px((r.x1, r.y1))], fill=1)
    mask = np.array(img, dtype=bool)
    tmax, tmin = int(0.42 * k * S), max(3, int(0.075 * k * S))
    hs = faixas(mask, tmax, tmin)
    vs = faixas(mask.T, tmax, tmin)
    m = lambda v: v / S / k  # pixels -> metros
    segs = []
    for x0, x1, a, b in hs:
        t = b - a
        if x1 - x0 >= max(1.3 * t, 0.12 * k * S):
            segs.append({'o': 'h', 'c': m((a + b) / 2), 't': m(t), 'i': m(x0), 'f': m(x1)})
    for v0, v1, a, b in vs:
        t = b - a
        if v1 - v0 >= max(1.3 * t, 0.12 * k * S):
            segs.append({'o': 'v', 'c': m((a + b) / 2), 't': m(t), 'i': m(v0), 'f': m(v1)})
    tom = lambda r: {'x0': (r.x0 - ox) / k, 'x1': (r.x1 - ox) / k, 'y0': (r.y0 - oy) / k, 'y1': (r.y1 - oy) / k}
    nomes = []
    linhas = []
    for b in pg.get_text('dict')['blocks']:
        for l in b.get('lines', []):
            t = ''.join(s['text'] for s in l['spans']).strip()
            bb = l['bbox']
            if y0 < bb[1] < y1 and t:
                linhas.append((t, bb, l['spans'][0]['size']))
    for t, bb, sz in linhas:
        if sz > 11.5 or 'm²' in t or re.fullmatch(r'[\d.,× ()]+', t):
            continue
        cx, cy = (bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2
        if any('m²' in u and abs((ub[1]) - bb[3]) < 2.5 and abs((ub[0] + ub[2]) / 2 - cx) < 30 for u, ub, _ in linhas):
            nomes.append({'nome': t, 'x': (cx - ox) / k, 'y': (cy - oy) / k + 0.35})
    drs = [d for d in drs if d['rect'].width < 500]  # sem a linha tracejada que separa as plantas
    caixa = [min(d['rect'].x0 for d in drs), min(d['rect'].y0 for d in drs), max(d['rect'].x1 for d in drs), max(d['rect'].y1 for d in drs)]
    return {'ox': ox, 'oy': oy, 'caixa': caixa, 'pisos': [[[(x - ox) / k, (y - oy) / k] for x, y in sp] for sp in pisos], 'segs': segs, 'janelas': [tom(r) for r in janelas], 'arcos': [tom(r) for r in arcos], 'nomes': nomes}


def main(path):
    doc = pymupdf.open(path)
    res = []
    for pg in doc:
        bar = [d['rect'] for d in pg.get_drawings() if d['rect'].y0 > 780 and d['type'] == 's']
        k = bar[0].width / 8 if bar else 15.02
        tit = []
        for b in pg.get_text('dict')['blocks']:
            for l in b.get('lines', []):
                for s in l['spans']:
                    if TIT.match(s['text'].strip()):
                        tit.append((s['bbox'][1], s['text'].strip()))
        info = {}
        for b in pg.get_text('dict')['blocks']:
            for l in b.get('lines', []):
                t = ''.join(s['text'] for s in l['spans'])
                mm = re.search(r'ÁREA TOTAL:\s*([\d.]+) m².*ÁREA DE MORADIA:\s*([\d.]+) m².*CÔMODOS:\s*(\d+)', t)
                if mm and l['bbox'][1] > 95:
                    info[round(l['bbox'][1])] = mm.groups()
        tit.sort()
        for i, (ty, nome) in enumerate(tit):
            fim = tit[i + 1][0] - 5 if i + 1 < len(tit) else 780
            p = planta(pg, ty + 15, fim, k)
            if not p:
                continue
            g = min(info.items(), key=lambda kv: abs(kv[0] - ty))[1]
            p.update({'regiao': [ty + 15, fim], 'titulo': nome, 'area': float(g[0]), 'moradia': float(g[1]), 'comodos': int(g[2]), 'pagina': pg.number + 1,
                      'escala': k})
            res.append(p)
    json.dump(res, sys.stdout, ensure_ascii=False)


main(sys.argv[1])
