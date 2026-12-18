'use strict';
const { q, tx } = require('../db');
const { audit } = require('../audit');
const U = require('../util');
const { criar } = require('../crud');
const { ENTIDADES } = require('../entities');

const listar = () => q.all('SELECT nome, bancoId FROM formasPagamento ORDER BY ordem, nome');
const chave = s => s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim().replace(/\s+/g,' ');

async function importar(ctx) {
  const linhas = ctx.body.linhas;
  if (!Array.isArray(linhas) || !linhas.length || linhas.length > 500) throw U.bad('Confira as linhas de pagamento.');
  return tx(async () => {
    const bancos = await q.all('SELECT id,nome,ativo FROM bancos');
    const existentes = await listar(), vistos = new Set();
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
module.exports = { listar, importar };
