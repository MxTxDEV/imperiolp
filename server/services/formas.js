'use strict';
const { q, tx } = require('../db');
const { audit } = require('../audit');
const U = require('../util');
const { criar } = require('../crud');
const { ENTIDADES } = require('../entities');

/** Só as ativas: é o que aparece para escolher nas baixas, nas vendas e nas despesas. */
const listar = () => q.all('SELECT id, nome, bancoId FROM formasPagamento WHERE ativo=1 ORDER BY ordem, nome');
/** Quantas vezes o nome aparece em baixas e em títulos (previsão). */
const USOS = `((SELECT count(*) FROM liquidacoes l WHERE lower(l.forma)=lower(f.nome))
  + (SELECT count(*) FROM contas c WHERE lower(c.formaPrevista)=lower(f.nome)))`;
const cadastro = async () => (await q.all(`SELECT f.id, f.nome, f.bancoId, f.ativo, f.versao, b.nome AS bancoNome, b.ativo AS bancoAtivo, ${USOS} AS usos
  FROM formasPagamento f LEFT JOIN bancos b ON b.id=f.bancoId ORDER BY f.ativo DESC, f.ordem, f.nome`))
  .map(f => ({ ...f, ativo: !!f.ativo, bancoAtivo: f.bancoId ? !!f.bancoAtivo : null, usos: Number(f.usos) }));
const chave = s => s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim().replace(/\s+/g,' ');

async function importar(ctx) {
  const linhas = ctx.body.linhas;
  if (!Array.isArray(linhas) || !linhas.length || linhas.length > 500) throw U.bad('Confira as linhas de pagamento.');
  return tx(async () => {
    const bancos = await q.all('SELECT id,nome,ativo FROM bancos');
    const existentes = await q.all('SELECT nome, bancoId, ativo FROM formasPagamento'), vistos = new Set();
    let novas = 0, contas = 0;
    for (const [ordem,linha] of linhas.entries()) {
      const nome = typeof linha?.nome === 'string' && linha.nome.trim();
      const banco = typeof linha?.banco === 'string' && linha.banco.trim();
      if (!nome || nome.length > 120 || banco === false || banco.length > 80 || vistos.has(nome.toLowerCase()))
        throw U.bad('Forma repetida ou descrição inválida na linha '+(ordem+3)+'.');
      vistos.add(nome.toLowerCase());
      let bancoId = null;
      if (banco) {
        const candidatas = bancos.filter(b => chave(b.nome) === chave(banco));
        let b = candidatas.find(b => b.nome.toLowerCase() === banco.toLowerCase());
        if (!b && ctx.body.unificar !== false && candidatas.length > 1) throw U.conflict('Há mais de uma conta semelhante a '+banco+'. Confira a grafia.');
        if (ctx.body.unificar !== false) b ||= candidatas[0];
        if (b && !b.ativo) throw U.conflict('Restaure a conta arquivada antes de importar: '+b.nome);
        if (!b) {
          const id = await criar(ENTIDADES.bancos,{ nome:banco, tipo:'Banco', saldoInicial:0 },ctx);
          b = { id,nome:banco,ativo:true };
          bancos.push(b);
          contas++;
        }
        bancoId = b.id;
      }
      const anterior = existentes.find(f => f.nome.toLowerCase() === nome.toLowerCase());
      if (anterior && !anterior.ativo) throw U.conflict('Reative a forma de pagamento antes de importar: '+anterior.nome+'. Nenhuma alteração foi salva.');
      if (anterior && anterior.bancoId !== bancoId) throw U.conflict('Vínculo diferente do cadastro para '+nome+'. Nenhuma alteração foi salva.');
      if (!anterior) {
        await q.run('INSERT INTO formasPagamento(nome,bancoId,ordem) VALUES (?,?,?)',nome,bancoId,ordem);
        novas++;
      }
    }
    await audit(ctx,'importar','formasPagamento',null,`Importação de ${contas} contas e ${novas} formas de pagamento`);
    return { contas, novas };
  });
}

/* ---------- cadastro pela tela ---------- */
async function obter(ctx) {
  const f = await q.one('SELECT * FROM formasPagamento WHERE id=? FOR UPDATE', ctx.params.id);
  if (!f) throw U.notFound('Forma de pagamento não encontrada.');
  if (ctx.body && 'versao' in ctx.body && ctx.body.versao !== f.versao)
    throw U.conflict('Esta forma foi alterada por outra pessoa. Recarregue.');
  return f;
}
async function validar(b, atual) {
  const erros = {}, nome = typeof b.nome === 'string' ? b.nome.trim().replace(/\s+/g,' ') : '', bancoId = b.bancoId || null;
  if (!nome || nome.length > 120) erros.nome = 'Informe o nome (até 120 caracteres).';
  else {
    const igual = await q.one('SELECT ativo FROM formasPagamento WHERE lower(nome)=lower(?) AND id<>?', nome, atual?.id || '');
    if (igual) erros.nome = igual.ativo ? 'Já existe uma forma com este nome.' : 'Já existe uma forma inativa com este nome. Reative-a.';
  }
  if (bancoId && bancoId !== atual?.bancoId && !await q.val('SELECT 1 FROM bancos WHERE id=? AND ativo=1', String(bancoId)))
    erros.bancoId = 'Escolha uma conta ativa.';
  if (Object.keys(erros).length) throw U.invalid(erros);
  return { nome, bancoId };
}
const criarForma = ctx => tx(async () => {
  const { nome, bancoId } = await validar(ctx.body), id = U.newId('fpg');
  await q.run('INSERT INTO formasPagamento(id,nome,bancoId,ordem) VALUES (?,?,?,(SELECT COALESCE(max(ordem),0)+1 FROM formasPagamento))', id, nome, bancoId);
  await audit(ctx,'criar','formasPagamento',id,'Forma de pagamento criada: '+nome,null,{ nome,bancoId });
  return { id };
});
/** O nome novo vale para o que ainda vai ser pago; baixas já registradas guardam o nome e a conta da época. */
async function renomearPrevisoes(de, para) {
  const abertas = await q.all(`UPDATE contas SET formaPrevista=?, versao=versao+1 WHERE lower(formaPrevista)=lower(?) AND status='Aberta'
    AND valorC > (SELECT COALESCE(sum(l.valorC),0) FROM liquidacoes l WHERE l.contaId=contas.id AND l.estornadaEm IS NULL) RETURNING despesaId, parcela`, para, de);
  const alvo = new Set(abertas.map(c => c.despesaId+':'+c.parcela));
  for (const r of await q.all('SELECT id, dados, estado FROM despesas FOR UPDATE')) {
    const d = JSON.parse(r.dados);
    let mudou = false;
    (d.parcelas || []).forEach((p,i) => {
      if (String(p.forma || '').trim().toLowerCase() !== de.toLowerCase()) return;
      if (r.estado === 'Enviado' && !alvo.has(r.id+':'+(i+1))) return;
      p.forma = para; mudou = true;
    });
    if (mudou) await q.run('UPDATE despesas SET dados=?, versao=versao+1 WHERE id=?', JSON.stringify(d), r.id);
  }
}
const editarForma = ctx => tx(async () => {
  const atual = await obter(ctx), { nome, bancoId } = await validar(ctx.body, atual);
  await q.run('UPDATE formasPagamento SET nome=?, bancoId=?, versao=versao+1 WHERE id=?', nome, bancoId, atual.id);
  if (nome !== atual.nome) await renomearPrevisoes(atual.nome, nome);
  await audit(ctx,'editar','formasPagamento',atual.id,'Forma de pagamento alterada: '+(nome !== atual.nome ? atual.nome+' → ' : '')+nome,{ nome:atual.nome,bancoId:atual.bancoId },{ nome,bancoId });
  return { ok: true };
});
const situar = ativo => ctx => tx(async () => {
  const f = await obter(ctx);
  await q.run('UPDATE formasPagamento SET ativo=?, versao=versao+1 WHERE id=?', ativo, f.id);
  await audit(ctx, ativo ? 'restaurar' : 'arquivar','formasPagamento',f.id,'Forma de pagamento '+(ativo ? 'reativada' : 'inativada')+': '+f.nome);
  return { ok: true };
});
const excluirForma = ctx => tx(async () => {
  const f = await obter(ctx);
  const usos = Number(await q.val(`SELECT ${USOS} FROM formasPagamento f WHERE f.id=?`, f.id));
  if (usos) throw U.conflict(`Esta forma já foi usada em ${usos} baixa(s) ou título(s). Inative em vez de excluir: o histórico é preservado.`);
  await q.run('DELETE FROM formasPagamento WHERE id=?', f.id);
  await audit(ctx,'excluir','formasPagamento',f.id,'Forma de pagamento excluída: '+f.nome,{ nome:f.nome,bancoId:f.bancoId });
  return { ok: true };
});
function rotas(route) {
  route('POST', '/api/financeiro/formas', { perm: ['financeiro:criar','financeiro:editar'] }, importar);
  route('GET', '/api/financeiro/formas', { perm: 'financeiro:ver' }, cadastro);
  route('POST', '/api/financeiro/formas/nova', { perm: 'financeiro:criar' }, criarForma);
  route('PUT', '/api/financeiro/formas/:id', { perm: 'financeiro:editar' }, editarForma);
  route('POST', '/api/financeiro/formas/:id/inativar', { perm: 'financeiro:editar' }, situar(0));
  route('POST', '/api/financeiro/formas/:id/reativar', { perm: 'financeiro:editar' }, situar(1));
  route('DELETE', '/api/financeiro/formas/:id', { perm: 'financeiro:excluir' }, excluirForma);
}
module.exports = { listar, importar, rotas };
