'use strict';
const { q, tx } = require('../../db');
const U = require('../../util');
const { audit } = require('../../audit');
const a1 = require('./certificado');
const dist = require('./distribuicao');
const { nota } = require('./xml');
const proc = require('./processar');
const { cadastrarEmitente } = require('../fornecedores');
const tipos = ['NFE', 'NFSE'];
const depois = (minutos) => new Date(Date.now() + minutos * 60000).toISOString();

async function gravar(c, d, origem) {
  const ch = [c.cnpj, c.ambiente, d.tipo, d.chave];
  if (d.evento)
    return (
      await q.run(
        'UPDATE fiscalRecebidas SET situacao=? WHERE cnpj=? AND ambiente=? AND tipo=? AND chave=? AND situacao<>?',
        d.evento,
        ...ch,
        d.evento,
      )
    ).changes;
  const anterior = await q.one(
    'SELECT id,resumo,origem,situacao FROM fiscalRecebidas WHERE cnpj=? AND ambiente=? AND tipo=? AND chave=?',
    ...ch,
  );
  if (anterior && !(anterior.resumo && !d.resumo) && !(anterior.origem === 'XML' && origem !== 'XML' && !d.resumo)) return 0;
  const situacao = anterior && anterior.situacao !== 'Recebida' ? anterior.situacao : d.situacao;
  await q.run(
    `INSERT INTO fiscalRecebidas (id,cnpj,ambiente,tipo,chave,numero,emissao,fornecedor,documento,valorC,situacao,resumo,xml,origem,nsu,importada)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(cnpj,ambiente,tipo,chave) DO UPDATE SET numero=excluded.numero,
    emissao=excluded.emissao,fornecedor=excluded.fornecedor,documento=excluded.documento,valorC=excluded.valorC,situacao=excluded.situacao,
    resumo=excluded.resumo,xml=excluded.xml,origem=excluded.origem,nsu=COALESCE(excluded.nsu,fiscalRecebidas.nsu),importada=excluded.importada`,
    U.newId('recf'),
    ...ch,
    d.numero,
    d.emissao,
    d.fornecedor,
    d.documento,
    d.valorC,
    situacao,
    d.resumo,
    d.xml,
    origem,
    d.nsu,
    U.nowIso(),
  );
  return 1;
}

// Reserva curta em transação. Nunca manter o bloqueio global do ERP durante a chamada externa.
async function sincronizar(ctx, tipo, transporte) {
  if (!tipos.includes(tipo)) throw U.bad('Tipo inválido.');
  const c = await a1.atual(),
    cred = a1.identidade(c);
  if (!ctx && !c.automatico) return;
  const ch = [c.cnpj, c.ambiente, tipo],
    lote = U.newId('fila');
  const where = ' WHERE cnpj=? AND ambiente=? AND tipo=?';
  let nsu = await tx(async () => {
    await q.run('INSERT INTO fiscalFilas (cnpj,ambiente,tipo) VALUES (?,?,?) ON CONFLICT DO NOTHING', ...ch);
    const r = await q.one('SELECT * FROM fiscalFilas' + where + ' FOR UPDATE', ...ch);
    if (r.proxima && r.proxima > U.nowIso()) throw U.conflict('Aguarde o horário da próxima consulta.');
    await q.run(
      "UPDATE fiscalFilas SET ultima=?,proxima=?,lote=?,aviso='Consultando…'" + where,
      U.nowIso(),
      depois(3),
      lote,
      ...ch,
    );
    return r.nsu;
  });
  let alteradas = 0,
    aviso;
  try {
    for (let i = 0; i < 5; i++) {
      const pagina = await dist.consultar(c, tipo, nsu, cred, transporte);
      const fim = pagina.fim || i === 4;
      await tx(async () => {
        const atual = await a1.atual();
        if (atual?.versao !== c.versao || (await q.val('SELECT lote FROM fiscalFilas' + where + ' FOR UPDATE', ...ch)) !== lote)
          throw U.conflict('A configuração ou consulta mudou. Tente novamente.');
        const novas = [];
        for (const d of pagina.docs) {
          const mudou = await gravar(c, d, tipo === 'NFE' ? 'SEFAZ' : 'ADN');
          alteradas += mudou;
          if (mudou && !d.evento) novas.push(d);
        }
        for (const d of novas) {
          await cadastrarEmitente(ctx, d, c.cnpj);
          await proc.automaticas(ctx, atual, d, 'SEFAZ');
        }
        if (BigInt(pagina.ultimo) > BigInt(nsu)) nsu = pagina.ultimo;
        aviso = pagina.fim ? 'Consulta em dia.' : 'Há mais lotes para consultar.';
        await q.run(
          'UPDATE fiscalFilas SET nsu=?,proxima=?,aviso=?,lote=?' + where,
          nsu,
          depois(pagina.fim ? 62 : fim ? 1 : 3),
          fim ? aviso : 'Consultando…',
          fim ? null : lote,
          ...ch,
        );
        await audit(
          ctx,
          'sincronizar',
          'fiscalRecebidas',
          null,
          `${tipo} · ${c.cnpj} · NSU ${nsu} · ${alteradas} alterações acumuladas`,
        );
      });
      if (fim) break;
    }
    return { alteradas, aviso };
  } catch (err) {
    const msg =
      err instanceof U.HttpError
        ? err.message
        : err.code === 'ABORT_ERR'
          ? 'Tempo de consulta esgotado. O último NSU confirmado foi preservado.'
          : err.code === 'Z_DATA_ERROR'
            ? 'Arquivo fiscal compactado inválido. O lote não foi gravado.'
            : 'Não foi possível concluir a consulta. Verifique a conexão, o A1 e a resposta do serviço fiscal.';
    await tx(async () => {
      await q.run('UPDATE fiscalFilas SET proxima=?,aviso=?,lote=NULL' + where + ' AND lote=?', depois(65), msg, ...ch, lote);
      await audit(ctx, 'falha', 'fiscalRecebidas', null, tipo + ' · ' + msg);
    });
    throw U.conflict(msg);
  }
}
let rodando = false;
async function automatico(transporte) {
  if (rodando) return;
  rodando = true;
  try {
    const c = await a1.atual();
    if (!c?.automatico || !c.segredo || c.validade <= U.nowIso()) return;
    for (const tipo of tipos) {
      const proxima = await q.val(
        'SELECT proxima FROM fiscalFilas WHERE tipo=? AND cnpj=? AND ambiente=?',
        tipo,
        c.cnpj,
        c.ambiente,
      );
      if (!proxima || proxima <= U.nowIso())
        await sincronizar(null, tipo, transporte).catch((e) => {
          if (!(e instanceof U.HttpError)) throw e;
        });
    }
  } finally {
    rodando = false;
  }
}
async function importar(ctx) {
  const xml = ctx.rawBody.toString('utf8');
  return tx(async () => {
    const c = await a1.estado();
    if (!c.cnpj) throw U.conflict('Configure primeiro o CNPJ em Certificado A1.');
    const d = nota(xml, c, true);
    const alteradas = await gravar(c, d, 'XML');
    if (alteradas) await audit(ctx, 'importar', 'fiscalRecebidas', d.chave, d.tipo + ' por XML');
    if (ctx.query.auto === '1' && !proc.autoriza(ctx.user)) throw U.forbidden();
    if (alteradas) await cadastrarEmitente(ctx, d, c.cnpj);
    else {
      // Reimportação de uma nota antiga usa o original já guardado e nunca relança parcelas.
      const anterior = await q.one(
        "SELECT xml FROM fiscalRecebidas WHERE cnpj=? AND ambiente=? AND tipo=? AND chave=? AND situacao='Recebida' AND NOT resumo",
        c.cnpj,
        c.ambiente,
        d.tipo,
        d.chave,
      );
      if (anterior) await cadastrarEmitente(ctx, nota(anterior.xml, c, true), c.cnpj);
    }
    const parcelas = alteradas ? await proc.automaticas(ctx, c, d, 'XML') : 0;
    return { alteradas, parcelas };
  });
}
async function listar({ query: f, user }) {
  const w = ['1=1'],
    p = [];
  if (tipos.includes(f.tipo)) {
    w.push('tipo=?');
    p.push(f.tipo);
  }
  if (f.resumo === '1') w.push('resumo=true');
  if (f.busca) {
    w.push("strpos(lower(fornecedor || ' ' || documento || ' ' || numero || ' ' || chave || ' ' || cnpj),lower(?))>0");
    p.push(f.busca.trim().slice(0, 150));
  }
  if (f.fornecedor) {
    w.push('strpos(lower(fornecedor),lower(?))>0');
    p.push(f.fornecedor.trim().slice(0, 150));
  }
  if (f.documento) {
    if (!U.onlyDigits(f.documento)) throw U.bad('Informe os dígitos do CPF ou CNPJ.');
    w.push('strpos(documento,?)>0');
    p.push(U.onlyDigits(f.documento));
  }
  if (f.numero) {
    w.push('numero=?');
    p.push(f.numero.trim());
  }
  if ((f.de && !U.isDate(f.de)) || (f.ate && !U.isDate(f.ate)) || (f.de && f.ate && f.de > f.ate))
    throw U.bad('Confira o período de emissão.');
  if (f.de) {
    w.push('emissao>=?');
    p.push(f.de);
  }
  if (f.ate) {
    w.push('emissao<=?');
    p.push(f.ate);
  }
  if (f.pendente === 'estoque') w.push("tipo='NFE' AND NOT entrada AND situacao='Recebida'");
  if (f.pendente === 'contas') w.push("titulos=0 AND situacao='Recebida'");
  if (f.pendente === 'sim') w.push("situacao='Recebida' AND (titulos=0 OR (tipo='NFE' AND NOT entrada))");
  const where = ' FROM (' + proc.indicadores + ') n WHERE ' + w.join(' AND ');
  const total = Number(await q.val('SELECT COUNT(*)' + where, ...p));
  const pagina = Math.min(Math.ceil(total / 25) || 1, Math.max(1, parseInt(f.pagina) || 1));
  const itens = await q.all(
    'SELECT id,tipo,cnpj,ambiente,numero,chave,emissao,fornecedor,documento,valorC,situacao,resumo,nsu,origem,importada,revisao,titulos,pago,entrada,devolvida' +
      where +
      ' ORDER BY emissao DESC,id LIMIT 25 OFFSET ?',
    ...p,
    (pagina - 1) * 25,
  );
  return { total, pagina, itens: itens.map((d) => proc.status(d, user)) };
}
async function baixar(ctx) {
  const r = await q.one('SELECT chave,xml,resumo FROM fiscalRecebidas WHERE id=?', ctx.params.id);
  if (!r) throw U.notFound();
  return {
    __raw: true,
    body: Buffer.from(r.xml),
    headers: {
      'Content-Type': 'application/xml',
      'Content-Disposition': `attachment; filename="${r.resumo ? 'resumo-' : ''}${r.chave}.xml"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  };
}
function rotas(route) {
  const base = '/api/fiscal/recebidas',
    ver = { perm: 'fiscal:ver' },
    config = { perm: 'fiscal:config' };
  proc.rotas(route, base);
  route('GET', base, ver, listar);
  route('GET', base + '/estado', ver, a1.estado);
  route('PUT', base + '/certificado', config, a1.salvar);
  route('DELETE', base + '/certificado', config, a1.remover);
  route('POST', base + '/consultar/:tipo', { perm: 'fiscal:importar' }, (ctx) => sincronizar(ctx, ctx.params.tipo));
  route('POST', base + '/xml', { perm: 'fiscal:importar', raw: true, maxRaw: 5 * 1024 * 1024 }, importar);
  route('GET', base + '/:id/pdf', ver, async (ctx) => {
    const nota = await q.one('SELECT chave,xml,tipo,situacao,resumo FROM fiscalRecebidas WHERE id=?', ctx.params.id);
    if (!nota) throw U.notFound();
    return require('../danfe').pdfNota(nota);
  });
  route('GET', base + '/:id/xml', ver, baixar);
}
module.exports = { rotas, sincronizar, automatico };
