'use strict';
// Importação da planilha de funcionários. A mesma conta serve para a prévia (`simular`) e para gravar, então o que a tela mostra é o que acontece.
// Quem já existe (mesmo CPF, mesmo CNPJ ou mesmo nome) não é duplicado nem sobrescrito: só recebe os campos que estavam vazios.
const { q, tx } = require('../db');
const U = require('../util');
const { can } = require('../perms');
const crud = require('../crud');

const chave = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ');
const texto = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
const COMPLETAR = ['cpf', 'cnpj', 'fantasia', 'cargo', 'unidade', 'obraId', 'admissao', 'telefone', 'email', 'creci'];

async function importar(ctx) {
  const { lista, simular } = ctx.body, def = require('../entities').ENTIDADES.funcionarios;
  if (!Array.isArray(lista) || !lista.length || lista.length > 1000) throw U.bad('Selecione a planilha de funcionários (até 1.000 linhas).');
  return tx(async () => {
    const pessoas = await q.all('SELECT * FROM funcionarios'), obras = await q.all('SELECT id, nome FROM obras WHERE ativo=1');
    const editar = can(ctx.user, 'funcionarios:editar'), verSalario = can(ctx.user, 'funcionarios:salario'), itens = [];
    for (const l of lista) {
      const nome = texto(l?.nome, 141), avisos = [], onde = nome || 'Linha sem nome';
      if (nome.length < 2 || nome.length > 140) throw U.bad(onde + ' · Confira o nome completo.');
      const opcao = (k, padrao) => {
        const v = chave(l[k]); if (!v) return padrao;
        const o = def.campos[k].opcoes.find(x => chave(x) === v);
        if (!o) throw U.bad(`${onde} · ${def.campos[k].label} desconhecido: ${texto(l[k], 60)}.`);
        return o;
      };
      const d = { nome, vinculo: opcao('vinculo', 'CLT'), status: opcao('status', 'Ativo') };
      for (const [k, max] of [['cargo', 80], ['unidade', 140], ['fantasia', 140], ['creci', 40]]) if (texto(l[k])) d[k] = texto(l[k], max);
      // dado que não confere fica de fora, com aviso: a pessoa entra e o campo é corrigido depois
      const conferir = (k, rotulo, ok, limpar) => { const v = texto(l[k], 160); if (!v) return; if (ok(v)) d[k] = limpar(v); else avisos.push(`${rotulo} inválido (${v}): não importado`); };
      conferir('cpf', 'CPF', U.cpfOk, U.onlyDigits); conferir('cnpj', 'CNPJ', U.cnpjOk, U.onlyDigits);
      conferir('telefone', 'Telefone', U.phoneOk, U.onlyDigits); conferir('email', 'E-mail', U.emailOk, v => v.toLowerCase());
      conferir('admissao', 'Admissão', U.isDate, v => v);
      if (texto(l.obra)) { const o = obras.filter(x => chave(x.nome) === chave(l.obra)); if (o.length === 1) d.obraId = o[0].id; else avisos.push(`Obra não encontrada (${texto(l.obra, 80)})`); }
      if (l.salario != null && l.salario !== '') {
        if (!verSalario) avisos.push('Salário não importado: seu perfil não tem acesso');
        else if (U.isMoney(l.salario) && l.salario >= 0) d.salario = l.salario; else avisos.push('Salário inválido: não importado');
      }
      const igual = pessoas.find(p => (d.cpf && p.cpf === d.cpf) || (d.cnpj && p.cnpj === d.cnpj && chave(p.nome) === chave(nome)))
        || pessoas.find(p => chave(p.nome) === chave(nome) && !(d.cpf && p.cpf && p.cpf !== d.cpf) && !(d.cnpj && p.cnpj && p.cnpj !== d.cnpj));
      let acao = 'novo';
      if (igual) {
        const falta = Object.fromEntries(COMPLETAR.filter(k => d[k] && !igual[k] && !(k === 'obraId' && igual.status === 'Desligado')).map(k => [k, d[k]]));
        acao = editar && igual.ativo && !igual.daPlanilha && Object.keys(falta).length ? 'completado' : 'existente';
        if (acao === 'completado') { if (!simular) await gravar(() => crud.atualizar(def, igual.id, { ...falta, versao: igual.versao }, ctx), onde); Object.assign(igual, falta, { versao: igual.versao + 1 }); }
        if (!igual.ativo) avisos.push('Já existe e está arquivado');
        if (igual.daPlanilha) avisos.push('Repetido na planilha');
      } else {
        const id = simular ? null : await gravar(() => crud.criar(def, d, ctx), onde);
        pessoas.push({ ...d, id, ativo: 1, daPlanilha: true });
      }
      itens.push({ nome, cargo: d.cargo || '', vinculo: d.vinculo, unidade: d.unidade || '', acao, avisos });
    }
    const n = a => itens.filter(i => i.acao === a).length;
    return { novos: n('novo'), completados: n('completado'), existentes: n('existente'), itens };
  });
}
async function gravar(fn, onde) {
  try { return await fn(); }
  catch (e) { if (e.extra?.erros) throw U.bad(onde + ' · ' + Object.values(e.extra.erros).join(' ')); throw e; }
}
module.exports = { importar };
