'use strict';
const { q } = require('../db');
const { audit } = require('../audit');
const U = require('../util');

async function categoriaPadrao(id) {
  if (!id) return null;
  return q.val(
    `SELECT k.id FROM fornecedores f JOIN categoriasFin k ON k.id=f.categoriaPadraoId
    WHERE f.id=? AND f.ativo=1 AND k.ativo=1 AND NOT k.interna AND k.tipo IN ('Despesa','Receita e Despesa')`,
    id,
  );
}

async function validar(d, atual, ctx) {
  if (ctx.body?.novaCategoria !== undefined) {
    if (!require('../perms').can(ctx.user, 'financeiro:criar')) throw U.forbidden();
    const nome = String(ctx.body.novaCategoria).trim();
    if (!nome || nome.length > 80) return { novaCategoria: 'Informe o nome da nova categoria.' };
    if (await q.val('SELECT 1 FROM categoriasFin WHERE lower(nome)=lower(?) AND ativo=1 AND NOT interna', nome))
      return { novaCategoria: 'Categoria já cadastrada. Selecione a existente ou confira a natureza.' };
    d.categoriaPadraoId = await require('../crud').criar(
      require('../entities').ENTIDADES.categoriasFin,
      { nome, tipo: 'Despesa' },
      ctx,
    );
  }
  if (
    d.categoriaPadraoId &&
    d.categoriaPadraoId !== atual?.categoriaPadraoId &&
    !(await q.val(
      "SELECT 1 FROM categoriasFin WHERE id=? AND ativo=1 AND NOT interna AND tipo IN ('Despesa','Receita e Despesa')",
      d.categoriaPadraoId,
    ))
  )
    return { categoriaPadraoId: 'Selecione uma categoria de despesa ativa.' };
  const doc = 'documento' in d ? d.documento : atual?.documento;
  if (
    !doc &&
    (await q.val(
      'SELECT 1 FROM fornecedores WHERE ativo=1 AND lower(nome)=lower(?) AND id<>?',
      d.nome || atual?.nome,
      atual?.id || '',
    ))
  )
    throw U.conflict('Já existe um fornecedor com esse nome. Confira o cadastro ou informe o CPF/CNPJ.');
}

// Mesma transação da nota. Apenas campos vazios são completados pelo XML.
async function cadastrarEmitente(ctx, d, cnpj) {
  const dados = d.emitente;
  if (!dados || d.resumo || d.evento || d.situacao !== 'Recebida') return;
  const documento = U.onlyDigits(d.documento);
  if (documento === cnpj || !(U.cnpjOk(documento) || U.cpfOk(documento))) return;
  const nome = d.fornecedor.trim().slice(0, 140);
  const campos = Object.keys(dados).filter((k) => dados[k]);
  const agora = U.nowIso(),
    id = U.newId('frn');
  const valores = [id, nome, documento, agora, agora, ctx?.user?.id, ctx?.user?.id, ...campos.map((k) => dados[k])];
  const cols = ['id', 'nome', 'documento', 'criadoEm', 'atualizadoEm', 'criadoPor', 'atualizadoPor', ...campos];
  const novo = await q.run(
    `INSERT INTO fornecedores (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')}) ON CONFLICT DO NOTHING`,
    ...valores,
  );
  if (novo.changes) {
    await audit(ctx, 'criar', 'fornecedores', id, 'Fornecedor cadastrado pelo XML ' + d.tipo + ' ' + d.numero, null, {
      nome,
      documento,
    });
    return;
  }
  const f = await q.one('SELECT * FROM fornecedores WHERE documento=? AND ativo=1 FOR UPDATE', documento);
  if (!f) return;
  const faltam = campos.filter((k) => !f[k]?.trim());
  if (!faltam.length) return;
  await q.run(
    `UPDATE fornecedores SET ${faltam.map((k) => k + '=?').join(',')},versao=versao+1,atualizadoEm=?,atualizadoPor=? WHERE id=?`,
    ...faltam.map((k) => dados[k]),
    agora,
    ctx?.user?.id,
    f.id,
  );
  await audit(ctx, 'editar', 'fornecedores', f.id, 'Campos preenchidos pelo XML ' + d.numero, null, { campos: faltam });
}
module.exports = { categoriaPadrao, validar, cadastrarEmitente };
