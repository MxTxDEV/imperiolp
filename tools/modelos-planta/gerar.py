"""Gera os modelos prontos do Império ERP: JSON + imagens das plantas originais."""
import json, sys, os, re, io
import pymupdf
from PIL import Image
pdf, modelos, destino = sys.argv[1:4]
doc = pymupdf.open(pdf)
ms = json.load(open(modelos))
os.makedirs(os.path.join(destino, 'modelos-planta'), exist_ok=True)
out = []
for n, m in enumerate(ms, 1):
    pg = doc[m['pagina'] - 1]
    f = m['fundo']
    pix = pg.get_pixmap(clip=pymupdf.Rect(*f['caixa']), dpi=150)
    im = Image.open(io.BytesIO(pix.tobytes('png'))).convert('RGB')
    nome_img = '%02d.jpg' % n
    im.save(os.path.join(destino, 'modelos-planta', nome_img), quality=70, optimize=True, progressive=True)
    nomes = [l['name'] for l in m['p']['labels']]
    quartos = sum(bool(re.search(r'dormit|quarto|su[ií]te', x, re.I)) for x in nomes)
    banheiros = sum(bool(re.search(r'banheiro|wc|lavabo', x, re.I)) for x in nomes)
    if quartos:
        resumo = '%d quarto%s' % (quartos, '' if quartos == 1 else 's')
    else:
        resumo = max(nomes, key=len) if nomes else 'Ambiente'
    area = round(m['area'])
    out.append({
        'id': 'mp%02d' % n,
        'nome': 'Modelo %02d · %s · %d m²' % (n, resumo, area),
        'origem': 'Projeto 1 (magicplan) · ' + m['titulo'],
        'area': m['area'], 'quartos': quartos, 'banheiros': banheiros, 'comodos': m['comodos'],
        'andares': [{'nome': 'Térreo', 'img': nome_img, 'fundo': {'a': f['a'], 'width': f['width'], 'height': f['height']}, 'p': m['p']}],
    })
json.dump(out, open(os.path.join(destino, 'modelos-planta.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'modelos')
