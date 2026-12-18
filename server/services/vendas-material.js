'use strict';
// Vendas de material. Regras que não mudam:
//  - orçamento -> venda confirmada -> (se preciso) cancelamento. Só o orçamento se edita ou exclui; venda confirmada nunca é apagada;
//  - o orçamento NÃO mexe no estoque. Confirmar a venda tira cada material do estoque (movimentação tipo "Venda", ao custo médio da época)
//    e lança as contas a receber (entrada e parcelas) no mesmo ato; se faltar estoque de algum item, nada acontece;
//  - cancelar uma venda confirmada estorna as saídas (o material volta ao estoque) e cancela as contas em aberto; com recebimento vigente
//    não cancela (estorne o recebimento antes);
//  - nenhum total é gravado: sai dos itens pela conta de public/js/venda-calc.js (a mesma da tela);
//  - nome/unidade do material e nome do cliente são retratos do momento em que se salva.
const { q, tx } = require('../db');
const { audit } = require('../audit');
const U = require('../util');
const perms = require('../perms');
const fin = require('./financeiro');
const estoque = require('./estoque');
const calc = require('../../public/js/venda-calc');

const MAX_ITENS = 80;
const BRL = c => U.fromC(c).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const txt = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);
const casasOk = (n, max) => { const s = String(n), i = s.indexOf('.'); return i < 0 || s.length - i - 1 <= max; };
const num = v => (v === null || v === undefined || v === '' ? null : (typeof v === 'string' ? Number(v.replace(',', '.')) : v));
const nro = n => String(n).padStart(4, '0');
const podeMargem = user => perms.can(user, 'vendasmat:margem');
const chave = id => `vmat:${id}:`;
/** Telefone como a tela mostra: (11) 98888-7777. */
const fmtDoc = v => { const d = U.onlyDigits(v); return d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : d.length === 14 ? `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}` : String(v || ''); };
const fmtCep = v => { const d = U.onlyDigits(v); return d.length === 8 ? d.slice(0, 5) + '-' + d.slice(5) : String(v || ''); };
/** Endereço do cadastro do cliente numa linha (retrato gravado na venda). */
const enderecoCliente = c => [c.endereco, [c.cidade, c.uf].filter(Boolean).join('/'), c.cep ? 'CEP ' + fmtCep(c.cep) : ''].filter(Boolean).join(' · ');
// Colunas gravadas a partir do corpo (o resto — número, situação, datas de confirmação — é do ciclo de vida).
const COLS = ['clienteId', 'clienteNome', 'clienteContato', 'clienteDoc', 'clienteEndereco', 'data', 'validade', 'descontoC', 'freteC', 'condicao', 'entrega', 'obs',
  'entModo', 'entCep', 'entEndereco', 'entNumero', 'entComplemento', 'entBairro', 'entCidade', 'entUf', 'entReferencia', 'entRecebedor', 'entTelefone', 'entPrevisao'];
const UFS = new Set('AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '));
const ENT_TXT = { entEndereco: 140, entNumero: 20, entComplemento: 80, entBairro: 80, entCidade: 80, entReferencia: 160, entRecebedor: 100 };
const fone = t => { const d = String(t || '').replace(/\D/g, ''); return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : String(t || ''); };

/** Categoria "Venda de materiais": criada pela migração; recriada se um backup antigo a tiver tirado. */
async function categoria(ctx) {
  if (await q.one("SELECT 1 FROM categoriasFin WHERE id = 'cat_vendamat'")) return 'cat_vendamat';
  const mesma = await q.one("SELECT id, tipo FROM categoriasFin WHERE lower(nome) = 'venda de materiais'");
  if (mesma && ['Receita','Receita e Despesa'].includes(mesma.tipo)) return mesma.id;
  const ag = U.nowIso();
  await q.run("INSERT INTO categoriasFin (id, nome, tipo, apropriaObra, criadoEm, atualizadoEm, criadoPor, atualizadoPor) VALUES ('cat_vendamat', ?, 'Receita', 0, ?, ?, ?, ?)", mesma ? 'Venda de materiais (vendas)' : 'Venda de materiais', ag, ag, ctx.user.id, ctx.user.id);
  return 'cat_vendamat';
}

/** Confere o corpo e devolve o que gravar (com os retratos) ou lança 422 com erro por campo. */
async function preparar(d, atual) {
  const e = {}, o = { clienteId: d.clienteId || null, clienteNome: txt(d.clienteNome, 140), clienteContato: txt(d.clienteContato, 120), data: d.data || U.hoje(), validade: d.validade || null,
    condicao: txt(d.condicao, 200), entrega: txt(d.entrega, 200), obs: txt(d.obs, 1000), descontoC: 0, freteC: 0, itens: [],
    clienteDoc: '', clienteEndereco: txt(d.clienteEndereco, 200), entModo: d.entModo === 'Retirada' ? 'Retirada' : 'Entrega', entCep: '', entUf: '', entTelefone: '', entPrevisao: null };
  if (o.clienteId) {
    const c = await q.one('SELECT * FROM clientes WHERE id = ?', o.clienteId);
    if (!c || (!c.ativo && !(atual && atual.clienteId === c.id))) e.clienteId = 'Cliente não encontrado ou arquivado.';
    else { o.clienteNome = c.nome; if (!o.clienteContato) o.clienteContato = txt([fone(c.telefone), c.email].filter(Boolean).join(' · '), 120); o.clienteDoc = c.documento ? fmtDoc(c.documento) : ''; o.clienteEndereco = txt(enderecoCliente(c), 200); }
  } else if (txt(d.clienteDoc, 30)) {
    const dg = U.onlyDigits(d.clienteDoc);
    if (dg.length === 11 ? !U.cpfOk(dg) : dg.length === 14 ? !U.cnpjOk(dg) : true) e.clienteDoc = 'CPF ou CNPJ inválido.'; else o.clienteDoc = fmtDoc(dg);
  }
  // entrega: na retirada só valem a data e quem retira; na entrega, o endereço precisa ter rua e cidade se algo dele foi preenchido
  for (const [k, n] of Object.entries(ENT_TXT)) o[k] = txt(d[k], n);
  const cep = txt(d.entCep, 12), uf = txt(d.entUf, 4).toUpperCase(), tel = txt(d.entTelefone, 20), prev = txt(d.entPrevisao, 10);
  if (cep) { if (!U.cepOk(cep)) e.entCep = 'CEP deve ter 8 dígitos.'; else o.entCep = fmtCep(cep); }
  if (uf) { if (!UFS.has(uf)) e.entUf = 'UF inválida.'; else o.entUf = uf; }
  if (tel) { if (!U.phoneOk(tel)) e.entTelefone = 'Telefone inválido. Use DDD + número.'; else o.entTelefone = fone(U.onlyDigits(tel)); }
  if (prev) { if (!U.isDate(prev)) e.entPrevisao = 'Data inválida.'; else if (U.isDate(o.data) && prev < o.data) e.entPrevisao = 'A previsão não pode ser antes da data do orçamento.'; else o.entPrevisao = prev; }
  if (o.entModo === 'Retirada') { for (const k of ['entEndereco', 'entNumero', 'entComplemento', 'entBairro', 'entCidade', 'entReferencia']) o[k] = ''; o.entCep = ''; o.entUf = ''; delete e.entCep; delete e.entUf; }
  else if (['entNumero', 'entComplemento', 'entBairro', 'entCidade', 'entReferencia'].some(k => o[k]) || cep || uf) {
    if (!o.entEndereco) e.entEndereco = 'Informe a rua / avenida da entrega.';
    if (!o.entCidade) e.entCidade = 'Informe a cidade da entrega.';
  } else if (o.entEndereco && !o.entCidade) e.entCidade = 'Informe a cidade da entrega.';
  if (!e.clienteId && o.clienteNome.length < 2) e.clienteNome = 'Escolha um cliente do cadastro ou escreva o nome de quem está comprando.';
  if (!U.isDate(o.data)) e.data = 'Data inválida.'; else if (o.data > U.hoje()) e.data = 'A data não pode ser futura.';
  if (o.validade && !U.isDate(o.validade)) e.validade = 'Data inválida.'; else if (o.validade && !e.data && o.validade < o.data) e.validade = 'A validade não pode ser antes da data do orçamento.';
  for (const k of ['desconto', 'frete']) {
    const v = num(d[k]); if (v === null) continue;
    if (!U.isMoney(v) || v < 0 || v > 1e9) { e[k] = 'Valor inválido (R$, até 2 casas).'; continue; }
    o[k + 'C'] = U.toC(v);
  }
  const itens = Array.isArray(d.itens) ? d.itens : [];
  if (!itens.length) e.itens = 'Adicione pelo menos um material.'; else if (itens.length > MAX_ITENS) e.itens = `No máximo ${MAX_ITENS} materiais por venda.`;
  const vistos = new Set(), jaTinha = new Set((atual && atual.itens || []).map(i => i.matId));
  for (const [n, it] of itens.slice(0, MAX_ITENS).entries()) {
    const m = await q.one('SELECT * FROM materiais WHERE id = ?', it && it.matId);
    if (!m || (!m.ativo && !jaTinha.has(m.id))) { e[`itens.${n}.matId`] = 'Material não encontrado ou arquivado.'; continue; }
    if (vistos.has(m.id)) { e[`itens.${n}.matId`] = `${m.nome} aparece duas vezes. Some as quantidades numa linha só.`; continue; } vistos.add(m.id);
    const qtd = num(it.qtd); if (typeof qtd !== 'number' || !isFinite(qtd) || qtd <= 0 || qtd > 1e9 || !casasOk(qtd, 3)) e[`itens.${n}.qtd`] = `${m.nome}: quantidade maior que zero (até 3 casas).`;
    const p = num(it.precoUnit); if (typeof p !== 'number' || !U.isMoney(p) || p <= 0 || p > 1e8) e[`itens.${n}.precoUnit`] = `${m.nome}: informe o preço unitário de venda.`;
    o.itens.push({ matId: m.id, nome: m.nome, unidade: m.unidade, qtd, precoUnitC: typeof p === 'number' && isFinite(p) ? U.toC(p) : 0 });
  }
  if (!Object.keys(e).length) {
    const t = calc.totais({ itens: o.itens, descontoC: o.descontoC, freteC: o.freteC });
    if (o.descontoC > t.subtotalC) e.desconto = `O desconto passa do valor dos materiais (${BRL(t.subtotalC)}).`;
    else if (t.totalC <= 0) e.desconto = 'O total da venda precisa ser maior que zero.';
  }
  if (Object.keys(e).length) throw U.invalid(e);
  return o;
}

async function gravarItens(id, o) {
  for (const [i, it] of o.itens.entries()) await q.run('INSERT INTO vendaMatItens (id, vendaId, matId, nome, unidade, qtd, precoUnitC, ordem) VALUES (?,?,?,?,?,?,?,?)', U.newId('vmi'), id, it.matId, it.nome, it.unidade, it.qtd, it.precoUnitC, i);
}

/** A venda inteira no formato que a tela e o PDF usam (dinheiro em centavos). Custo e margem só para quem pode ver. */
async function carregar(id, user) {
  const v = await q.one('SELECT * FROM vendasMat WHERE id = ?', id); if (!v) return null;
  const itens = await q.all('SELECT i.*, m.estoque, m.custoMedioC, m.ativo, m.categoria, m.fotoEm FROM vendaMatItens i JOIN materiais m ON m.id = i.matId WHERE i.vendaId = ? ORDER BY i.ordem', id);
  const nomeUser = async uid => (uid && await q.val('SELECT nome FROM users WHERE id = ?', uid)) || '';
  const movs = await q.all("SELECT * FROM movimentacoes WHERE vendaMatId = ? AND tipo = 'Venda' ORDER BY criadoEm", id);
  const movPorMat = new Map(movs.map(m => [m.matId, m]));
  const confirmada = v.status === 'Confirmada' || (v.status === 'Cancelada' && v.confirmadaEm);
  const base = itens.map(i => ({ qtd: i.qtd, precoUnitC: i.precoUnitC, custoUnitC: confirmada ? (movPorMat.has(i.matId) ? movPorMat.get(i.matId).custoUnitC : null) : i.custoMedioC }));
  const t = calc.totais({ itens: base, descontoC: v.descontoC, freteC: v.freteC }), margem = podeMargem(user);
  const contas = await q.all('SELECT * FROM contas WHERE origemChave LIKE ? ORDER BY vencimento, parcela', chave(id) + '%');
  const pagos = new Map((await q.all('SELECT l.contaId, SUM(l.valorC) v FROM liquidacoes l JOIN contas c ON c.id = l.contaId WHERE c.origemChave LIKE ? AND l.estornadaEm IS NULL GROUP BY l.contaId', chave(id) + '%')).map(r => [r.contaId, Number(r.v)]));
  const receber = contas.map(c => { const pago = pagos.get(c.id) || 0; return { id: c.id, descricao: c.descricao, vencimento: c.vencimento, valorC: c.valorC, recebidoC: pago, saldoC: c.status === 'Aberta' ? c.valorC - pago : 0, status: c.status, parcela: c.parcela, parcelas: c.parcelas }; });
  const abertas = receber.filter(c => c.status === 'Aberta');
  return {
    id: v.id, numero: v.numero, status: v.status, clienteId: v.clienteId, clienteNome: v.clienteNome, clienteContato: v.clienteContato, data: v.data, validade: v.validade,
    descontoC: v.descontoC, freteC: v.freteC, condicao: v.condicao, entrega: v.entrega, obs: v.obs, versao: v.versao, criadoEm: v.criadoEm, atualizadoEm: v.atualizadoEm,
    confirmadaEm: v.confirmadaEm, canceladaEm: v.canceladaEm, motivoCancelamento: v.motivoCancelamento,
    clienteDoc: v.clienteDoc, clienteEndereco: v.clienteEndereco, vendedor: await nomeUser(v.criadoPor), confirmadaPorNome: await nomeUser(v.confirmadaPor),
    entModo: v.entModo, entCep: v.entCep, entEndereco: v.entEndereco, entNumero: v.entNumero, entComplemento: v.entComplemento, entBairro: v.entBairro, entCidade: v.entCidade,
    entUf: v.entUf, entReferencia: v.entReferencia, entRecebedor: v.entRecebedor, entTelefone: v.entTelefone, entPrevisao: v.entPrevisao,
    itens: itens.map((i, n) => ({ id: i.id, matId: i.matId, nome: i.nome, unidade: i.unidade, qtd: i.qtd, categoria: i.categoria, fotoEm: i.fotoEm || null, precoUnitC: i.precoUnitC, totalC: t.linhas[n].totalC,
      estoque: i.estoque, ativo: !!i.ativo, falta: v.status === 'Orçamento' ? Math.max(0, U.round3(i.qtd - i.estoque)) : 0,
      custoUnitC: margem ? base[n].custoUnitC : undefined, margemC: margem ? t.linhas[n].margemC : undefined })),
    totais: { subtotalC: t.subtotalC, descontoC: t.descontoC, freteC: t.freteC, totalC: t.totalC, custoC: margem ? t.custoC : undefined, margemC: margem ? t.margemC : undefined, margemPct: margem ? t.margemPct : undefined, custoEstimado: margem ? !confirmada : undefined },
    receber, recebidoC: receber.reduce((s, c) => s + (c.status === 'Aberta' ? c.recebidoC : 0), 0), aReceberC: abertas.reduce((s, c) => s + c.saldoC, 0),
    movimentos: movs.map(m => ({ id: m.id, matId: m.matId, qtd: m.qtd, data: m.data, estornada: !!m.estornada })),
  };
}
const obter = async (id, user) => { const v = await carregar(id, user); if (!v) throw U.notFound('Venda não encontrada.'); return v; };
const linha = async id => { const v = await q.one('SELECT * FROM vendasMat WHERE id = ? FOR UPDATE', id); if (!v) throw U.notFound('Venda não encontrada.'); return v; };

async function criar(ctx, d) {
  const o = await preparar(d || {}, null);
  return tx(async () => {
    const id = U.newId('vmt'), numero = (await q.val('SELECT MAX(numero) FROM vendasMat') || 0) + 1, ag = U.nowIso();
    await q.run(`INSERT INTO vendasMat (id, numero, ${COLS.join(', ')}, criadoEm, atualizadoEm, criadoPor, atualizadoPor) VALUES (?,?,${COLS.map(() => '?').join(',')},?,?,?,?)`,
      id, numero, ...COLS.map(c => o[c]), ag, ag, ctx.user.id, ctx.user.id);
    await gravarItens(id, o);
    const t = calc.totais(o);
    await audit(ctx, 'criar', 'vendasMat', id, `Orçamento de venda nº ${nro(numero)} para ${o.clienteNome}: ${o.itens.length} material(is), ${BRL(t.totalC)}`);
    return { id, numero };
  });
}

async function atualizar(ctx, id, d) {
  d = d || {}; const atual = await carregar(id, ctx.user); if (!atual) throw U.notFound('Venda não encontrada.');
  if (atual.status !== 'Orçamento') throw U.conflict(`A venda está "${atual.status}" e não pode mais ser alterada.`);
  if (d.versao == null) throw U.bad('Informe a versão para salvar.');
  const o = await preparar(d, atual);
  return tx(async () => {
    const r = await q.run(`UPDATE vendasMat SET ${COLS.map(c => c + ' = ?').join(', ')}, versao = versao + 1, atualizadoEm = ?, atualizadoPor = ? WHERE id = ? AND versao = ? AND status = 'Orçamento'`,
      ...COLS.map(c => o[c]), U.nowIso(), ctx.user.id, id, +d.versao);
    if (!r.changes) throw U.conflict('Este orçamento foi alterado por outra pessoa. Recarregue e refaça a alteração.');
    await q.run('DELETE FROM vendaMatItens WHERE vendaId = ?', id);
    await gravarItens(id, o);
    await audit(ctx, 'editar', 'vendasMat', id, `Orçamento de venda nº ${nro(atual.numero)} alterado (${BRL(calc.totais(o).totalC)})`);
  });
}

/** Cria um orçamento novo com os mesmos materiais e preços de qualquer venda (útil para repetir um pedido). */
async function duplicar(ctx, id) {
  const v = await obter(id, ctx.user);
  const ativos = v.itens.filter(i => i.ativo);
  if (!ativos.length) throw U.conflict('Todos os materiais desta venda estão arquivados.');
  const ent = {}; for (const k of COLS) if (k.startsWith('ent') && k !== 'entPrevisao') ent[k] = v[k];
  return criar(ctx, { ...ent, clienteId: v.clienteId && await q.val('SELECT ativo FROM clientes WHERE id = ?', v.clienteId) ? v.clienteId : null, clienteNome: v.clienteNome, clienteContato: v.clienteContato,
    clienteDoc: v.clienteId ? '' : v.clienteDoc, clienteEndereco: v.clienteId ? '' : v.clienteEndereco, condicao: v.condicao, entrega: v.entrega, obs: v.obs, desconto: U.fromC(Math.min(v.descontoC, ativos.reduce((s, i) => s + i.totalC, 0))), frete: U.fromC(v.freteC),
    itens: ativos.map(i => ({ matId: i.matId, qtd: i.qtd, precoUnit: U.fromC(i.precoUnitC) })) });
}

async function excluir(ctx, id) {
  return tx(async () => {
    const v = await linha(id);
    if (v.status !== 'Orçamento') throw U.conflict('Só orçamentos podem ser excluídos. Venda confirmada se cancela (e fica no histórico).');
    await q.run('DELETE FROM vendasMat WHERE id = ?', id);
    await audit(ctx, 'excluir', 'vendasMat', id, `Orçamento de venda nº ${nro(v.numero)} excluído (${v.clienteNome})`);
  });
}

/**
 * Confirma a venda: tira do estoque e lança as contas a receber.
 * @param d { data, versao, entrada: { valor, vencimento, recebida, bancoId, forma }, parcelas, primeiroVencimento, intervalo: 'mensal'|'dias', intervaloDias }
 */
async function confirmar(ctx, id, d) {
  d = d || {};
  return tx(async () => {
    const v = await linha(id);
    if (v.status !== 'Orçamento') throw U.conflict(v.status === 'Confirmada' ? 'Esta venda já foi confirmada.' : 'O orçamento está cancelado. Duplique-o para vender de novo.');
    if (d.versao != null && +d.versao !== v.versao) throw U.conflict('Este orçamento foi alterado por outra pessoa. Recarregue antes de confirmar.');
    const itens = await q.all('SELECT * FROM vendaMatItens WHERE vendaId = ? ORDER BY ordem', id);
    if (!itens.length) throw U.conflict('O orçamento não tem materiais.');
    const e = {}, data = d.data || U.hoje();
    if (!U.isDate(data)) e.data = 'Data inválida.'; else if (data > U.hoje()) e.data = 'A data da venda não pode ser futura.';
    if (v.clienteId && !await q.val('SELECT ativo FROM clientes WHERE id = ?', v.clienteId)) e.clienteId = 'O cliente foi arquivado. Edite o orçamento e escolha outro.';
    // estoque: confere tudo antes de mexer em qualquer item, para dizer de uma vez o que falta
    const mats = new Map(), faltas = [];
    for (const it of itens) {
      const m = await q.one('SELECT * FROM materiais WHERE id = ? FOR UPDATE', it.matId); mats.set(it.id, m);
      if (!m.ativo) faltas.push(`${m.nome} está arquivado`);
      else if (m.estoque + 1e-9 < it.qtd) faltas.push(`${m.nome}: há ${String(m.estoque).replace('.', ',')} ${m.unidade}, a venda pede ${String(it.qtd).replace('.', ',')}`);
    }
    if (faltas.length) throw U.conflict('Estoque insuficiente para confirmar. ' + faltas.join('; ') + '.');
    const t = calc.totais({ itens, descontoC: v.descontoC, freteC: v.freteC }), totalC = t.totalC;
    // pagamento: entrada (pode ser o total, "à vista") + parcelas do restante
    const ent = d.entrada || {}, entV = num(ent.valor), entradaC = entV === null ? 0 : (U.isMoney(entV) && entV >= 0 ? U.toC(entV) : NaN);
    if (Number.isNaN(entradaC)) e['entrada.valor'] = 'Valor de entrada inválido.'; else if (entradaC > totalC) e['entrada.valor'] = `A entrada passa do total da venda (${BRL(totalC)}).`;
    const restanteC = Number.isNaN(entradaC) ? 0 : totalC - entradaC;
    const entVenc = ent.recebida ? (ent.vencimento || data) : ent.vencimento;
    if (entradaC > 0 && !U.isDate(entVenc)) e['entrada.vencimento'] = 'Informe o vencimento da entrada.';
    if (entradaC > 0 && ent.recebida && !perms.can(ctx.user, 'financeiro:liquidar')) throw U.forbidden('Seu perfil não pode registrar recebimentos. Deixe a entrada em aberto ou peça a quem pode baixar.');
    const n = restanteC > 0 ? Number(d.parcelas) : 0;
    if (restanteC > 0 && (!Number.isInteger(n) || n < 1 || n > 60)) e.parcelas = 'Parcelas de 1 a 60 para o restante.';
    if (restanteC > 0 && !U.isDate(d.primeiroVencimento)) e.primeiroVencimento = 'Informe o vencimento da 1ª parcela.';
    const intervalo = d.intervalo === 'dias' ? 'dias' : 'mensal', dias = Number(d.intervaloDias) || 30;
    if (intervalo === 'dias' && (!Number.isInteger(dias) || dias < 1 || dias > 365)) e.intervaloDias = 'Intervalo de 1 a 365 dias.';
    if (Object.keys(e).length) throw U.invalid(e);
    // 1) estoque
    for (const it of itens) await estoque.gravar(ctx, mats.get(it.id), { data, tipo: 'Venda', sinal: -1, qtd: it.qtd, custoUnitC: mats.get(it.id).custoMedioC, vendaMatId: id, doc: `Venda nº ${nro(v.numero)}`, motivo: txt(v.clienteNome, 200) });
    // 2) contas a receber
    const cat = await categoria(ctx), desc = `Venda de material nº ${nro(v.numero)} — ${v.clienteNome}`.slice(0, 180);
    const baseConta = { tipo: 'Receber', catId: cat, clienteId: v.clienteId || null, competencia: data, doc: `Venda ${nro(v.numero)}` };
    if (entradaC > 0) await fin.criarContas(ctx, Object.assign({}, baseConta, { descricao: restanteC > 0 ? desc + ' (entrada)' : desc, valor: U.fromC(entradaC), vencimento: entVenc, origemChave: chave(id) + 'entrada',
      jaPago: ent.recebida ? { data: entVenc > U.hoje() ? U.hoje() : entVenc, bancoId: ent.bancoId || undefined, forma: ent.forma } : undefined }));
    if (restanteC > 0) await fin.criarContas(ctx, Object.assign({}, baseConta, { descricao: desc, valor: U.fromC(restanteC), vencimento: d.primeiroVencimento, parcelas: n, periodicidade: intervalo, intervaloDias: dias, origemChave: chave(id) + 'parc' }));
    await q.run("UPDATE vendasMat SET status = 'Confirmada', data = ?, confirmadaEm = ?, confirmadaPor = ?, versao = versao + 1, atualizadoEm = ?, atualizadoPor = ? WHERE id = ?", data, U.nowIso(), ctx.user.id, U.nowIso(), ctx.user.id, id);
    await audit(ctx, 'confirmar', 'vendasMat', id, `Venda de material nº ${nro(v.numero)} confirmada para ${v.clienteNome}: ${BRL(totalC)} (${itens.length} material(is) saíram do estoque)`, null, { total: U.fromC(totalC), entrada: U.fromC(entradaC), parcelas: n });
    return { ok: true, totalC };
  });
}

/** Cancela: orçamento só muda de situação; venda confirmada devolve o material ao estoque e cancela as contas em aberto. */
async function cancelar(ctx, id, motivo) {
  return tx(async () => {
    const v = await linha(id);
    if (v.status === 'Cancelada') throw U.conflict('Esta venda já está cancelada.');
    motivo = txt(motivo, 300); if (motivo.length < 3) throw U.invalid({ motivo: 'Informe o motivo do cancelamento.' });
    if (v.status === 'Confirmada') {
      if (!perms.can(ctx.user, 'vendasmat:cancelar')) throw U.forbidden('Seu perfil não pode cancelar vendas confirmadas.');
      const recebido = await q.val('SELECT COUNT(*) FROM liquidacoes l JOIN contas c ON c.id = l.contaId WHERE c.origemChave LIKE ? AND l.estornadaEm IS NULL', chave(id) + '%');
      if (recebido) throw U.conflict('Há valores já recebidos desta venda. Estorne os recebimentos no financeiro (e devolva ao cliente, se for o caso) antes de cancelar.');
      for (const c of await q.all("SELECT id FROM contas WHERE origemChave LIKE ? AND status = 'Aberta'", chave(id) + '%')) await fin.cancelarConta(ctx, c.id, 'Venda de material cancelada: ' + motivo, true);
      for (const mv of await q.all("SELECT id FROM movimentacoes WHERE vendaMatId = ? AND tipo = 'Venda' AND estornada = 0", id)) await estoque.estornar(ctx, mv.id, `Venda nº ${nro(v.numero)} cancelada: ${motivo}`, { venda: true });
    } else if (!perms.can(ctx.user, 'vendasmat:editar')) throw U.forbidden('Seu perfil não pode cancelar orçamentos.');
    await q.run("UPDATE vendasMat SET status = 'Cancelada', canceladaEm = ?, canceladaPor = ?, motivoCancelamento = ?, versao = versao + 1, atualizadoEm = ?, atualizadoPor = ? WHERE id = ?", U.nowIso(), ctx.user.id, motivo, U.nowIso(), ctx.user.id, id);
    await audit(ctx, 'cancelar', 'vendasMat', id, `${v.status === 'Confirmada' ? 'Venda' : 'Orçamento'} de material nº ${nro(v.numero)} cancelado: ${motivo}`);
  });
}

/** Totais de várias vendas de uma vez (itens + custo da baixa), sem gravar nada. */
async function totaisDe(vendas) {
  if (!vendas.length) return new Map();
  const ids = vendas.map(v => v.id), marcas = ids.map(() => '?').join(',');
  const itens = await q.all(`SELECT i.vendaId, i.matId, i.qtd, i.precoUnitC, m.custoMedioC FROM vendaMatItens i JOIN materiais m ON m.id = i.matId WHERE i.vendaId IN (${marcas}) ORDER BY i.ordem`, ...ids);
  const custos = new Map((await q.all(`SELECT vendaMatId, matId, custoUnitC FROM movimentacoes WHERE tipo = 'Venda' AND vendaMatId IN (${marcas})`, ...ids)).map(r => [r.vendaMatId + '|' + r.matId, r.custoUnitC]));
  const porVenda = new Map(ids.map(id => [id, []]));
  for (const i of itens) porVenda.get(i.vendaId).push(i);
  return new Map(vendas.map(v => {
    const conf = !!v.confirmadaEm, its = porVenda.get(v.id).map(i => ({ qtd: i.qtd, precoUnitC: i.precoUnitC, custoUnitC: conf ? (custos.has(v.id + '|' + i.matId) ? custos.get(v.id + '|' + i.matId) : null) : i.custoMedioC }));
    return [v.id, Object.assign(calc.totais({ itens: its, descontoC: v.descontoC, freteC: v.freteC }), { nItens: its.length })];
  }));
}

async function listar(query, user) {
  const w = [], p = {};
  if (['Orçamento', 'Confirmada', 'Cancelada'].includes(query.status)) { w.push('v.status = @st'); p.st = query.status; }
  if (query.clienteId) { w.push('v.clienteId = @cli'); p.cli = query.clienteId; }
  if (U.isDate(query.de)) { w.push('v.data >= @de'); p.de = query.de; } if (U.isDate(query.ate)) { w.push('v.data <= @ate'); p.ate = query.ate; }
  const b = String(query.busca || '').trim();
  if (b) {
    p.b = '%' + b.replace(/[%_\\]/g, x => '\\' + x) + '%';
    w.push(`(sem_acento(v.clienteNome) LIKE sem_acento(@b) ESCAPE '\\' OR EXISTS (SELECT 1 FROM vendaMatItens i WHERE i.vendaId = v.id AND sem_acento(i.nome) LIKE sem_acento(@b) ESCAPE '\\')${/^\d+$/.test(b) ? ' OR v.numero = @n' : ''})`); if (/^\d+$/.test(b)) p.n = Number(b);
  }
  const ws = w.length ? 'WHERE ' + w.join(' AND ') : '', tam = Math.min(100, Math.max(1, parseInt(query.tamanho) || 25)), pag = Math.max(1, parseInt(query.pagina) || 1);
  const total = await q.val(`SELECT COUNT(*) FROM vendasMat v ${ws}`, ...(ws ? [p] : []));
  const rows = await q.all(`SELECT v.* FROM vendasMat v ${ws} ORDER BY v.numero DESC LIMIT @lim OFFSET @off`, Object.assign({}, p, { lim: tam, off: (pag - 1) * tam }));
  const tots = await totaisDe(rows), margem = podeMargem(user);
  const receb = new Map(rows.length ? (await q.all(`SELECT c.origemChave, c.status, c.valorC, (SELECT COALESCE(SUM(l.valorC),0) FROM liquidacoes l WHERE l.contaId = c.id AND l.estornadaEm IS NULL) pago FROM contas c WHERE c.origemChave LIKE 'vmat:%' AND c.status = 'Aberta' AND split_part(c.origemChave, ':', 2) IN (${rows.map(() => '?').join(',')})`, ...rows.map(r => r.id)))
    .reduce((m, c) => { const vid = c.origemChave.split(':')[1], a = m.get(vid) || { recebidoC: 0, aReceberC: 0 }; a.recebidoC += Number(c.pago); a.aReceberC += c.valorC - Number(c.pago); m.set(vid, a); return m; }, new Map()) : []);
  return {
    total, pagina: pag, tamanho: tam,
    itens: rows.map(v => { const t = tots.get(v.id), r = receb.get(v.id) || { recebidoC: 0, aReceberC: 0 }; return { id: v.id, numero: v.numero, status: v.status, clienteId: v.clienteId, clienteNome: v.clienteNome, data: v.data, validade: v.validade, nItens: t.nItens, totalC: t.totalC, margemC: margem ? t.margemC : undefined, margemPct: margem ? t.margemPct : undefined, recebidoC: r.recebidoC, aReceberC: r.aReceberC, vencido: v.status === 'Orçamento' && !!v.validade && v.validade < U.hoje() }; }),
  };
}

/** Painel do topo: vendas confirmadas no período (padrão: mês atual), orçamentos em aberto e quanto falta receber. */
async function resumo(query, user) {
  const hoje = U.hoje(), de = U.isDate(query.de) ? query.de : hoje.slice(0, 8) + '01', ate = U.isDate(query.ate) ? query.ate : hoje;
  const conf = await q.all("SELECT * FROM vendasMat WHERE status = 'Confirmada' AND data >= ? AND data <= ?", de, ate);
  const abertos = await q.all("SELECT * FROM vendasMat WHERE status = 'Orçamento'");
  const tc = await totaisDe(conf), ta = await totaisDe(abertos);
  const soma = (lista, mapa, k) => lista.reduce((s, v) => s + mapa.get(v.id)[k], 0);
  const vendidoC = soma(conf, tc, 'totalC'), margemC = soma(conf, tc, 'margemC'), liquidoC = conf.reduce((s, v) => s + tc.get(v.id).subtotalC - tc.get(v.id).descontoC, 0);
  const aReceberC = Number(await q.val("SELECT COALESCE(SUM(c.valorC),0) - COALESCE((SELECT SUM(l.valorC) FROM liquidacoes l JOIN contas k ON k.id = l.contaId WHERE k.origemChave LIKE 'vmat:%' AND k.status = 'Aberta' AND l.estornadaEm IS NULL),0) FROM contas c WHERE c.origemChave LIKE 'vmat:%' AND c.status = 'Aberta'"));
  // materiais mais vendidos no período (por valor)
  const top = conf.length ? await q.all(`SELECT i.matId, MIN(i.nome) nome, MIN(i.unidade) unidade, SUM(i.qtd) qtd FROM vendaMatItens i WHERE i.vendaId IN (${conf.map(() => '?').join(',')}) GROUP BY i.matId`, ...conf.map(v => v.id)) : [];
  const valorMat = new Map(); for (const v of conf) for (const i of await q.all('SELECT matId, qtd, precoUnitC FROM vendaMatItens WHERE vendaId = ?', v.id)) valorMat.set(i.matId, (valorMat.get(i.matId) || 0) + calc.totalItem(i.qtd, i.precoUnitC));
  return {
    de, ate, vendas: conf.length, vendidoC, ticketC: conf.length ? Math.round(vendidoC / conf.length) : 0,
    margemC: podeMargem(user) ? margemC : undefined, margemPct: podeMargem(user) ? (liquidoC > 0 ? Math.round(margemC / liquidoC * 1000) / 10 : null) : undefined,
    orcamentosAbertos: abertos.length, orcamentosC: soma(abertos, ta, 'totalC'), aReceberC,
    maisVendidos: top.map(t => ({ matId: t.matId, nome: t.nome, unidade: t.unidade, qtd: U.round3(t.qtd), valorC: valorMat.get(t.matId) || 0 })).sort((a, b) => b.valorC - a.valorC).slice(0, 5),
  };
}

/** Listas para montar a venda (não depende de o perfil ver as telas de Estoque, Clientes e Bancos). */
async function opcoes(user) {
  const margem = podeMargem(user);
  return {
    materiais: (await q.all('SELECT id, nome, categoria, unidade, estoque, custoMedioC, precoVendaC, fotoEm FROM materiais WHERE ativo = 1 ORDER BY nome')).map(m => ({ id: m.id, nome: m.nome, categoria: m.categoria, unidade: m.unidade, estoque: m.estoque, precoVendaC: m.precoVendaC || null, fotoEm: m.fotoEm || null, custoMedioC: margem ? m.custoMedioC : undefined })),
    clientes: (await q.all('SELECT id, nome, documento, telefone, email, cep, endereco, cidade, uf FROM clientes WHERE ativo = 1 ORDER BY nome')).map(c => ({ id: c.id, nome: c.nome, documento: c.documento ? fmtDoc(c.documento) : '', contato: [fone(c.telefone), c.email].filter(Boolean).join(' · '),
      telefone: fone(c.telefone), cidade: [c.cidade, c.uf].filter(Boolean).join('/'), enderecoTxt: enderecoCliente(c), endereco: { entEndereco: c.endereco || '', entCidade: c.cidade || '', entUf: c.uf || '', entCep: c.cep ? fmtCep(c.cep) : '' } })),
    formasPagamento: await require('./formas').listar(),
    bancos: await q.all('SELECT id, nome FROM bancos WHERE ativo = 1 ORDER BY nome'),
    podeMargem: margem, podeReceber: perms.can(user, 'financeiro:liquidar'), maxItens: MAX_ITENS,
  };
}

module.exports = { opcoes, criar, atualizar, duplicar, excluir, confirmar, cancelar, listar, resumo, obter, carregar, MAX_ITENS };
