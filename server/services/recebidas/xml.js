'use strict';
const { SaxesParser } = require('saxes');
const U = require('../../util');

// Os nomes locais independem dos prefixos usados no SOAP e nas assinaturas.
function ler(xml) {
  const pilha = [],
    raiz = { filhos: [] };
  const parser = new SaxesParser({ xmlns: true });
  let total = 0;
  parser.on('doctype', () => {
    throw U.bad('XML com DTD não permitido.');
  });
  parser.on('opentag', (tag) => {
    if (pilha.length > 80 || ++total > 120000) throw U.bad('XML excede os limites de leitura.');
    const no = { nome: tag.local, atributos: tag.attributes, filhos: [], texto: '' };
    (pilha.at(-1) || raiz).filhos.push(no);
    pilha.push(no);
  });
  const texto = (s) => {
    if (pilha.length) pilha.at(-1).texto += s;
  };
  parser.on('text', texto);
  parser.on('cdata', texto);
  parser.on('closetag', () => pilha.pop());
  try {
    parser.write(xml).close();
  } catch {
    throw U.bad('XML fiscal inválido.');
  }
  return raiz.filhos[0];
}
function buscar(no, nome) {
  if (!no || no.nome === nome) return no;
  for (const filho of no.filhos) {
    const achou = buscar(filho, nome);
    if (achou) return achou;
  }
}
const filho = (no, k) => no?.filhos.find((x) => x.nome === k);
const val = (no, k) => filho(no, k)?.texto.trim() || '';
const atributo = (no, k) => no?.atributos[k]?.value || '';
const doc = (no) => val(no, 'CNPJ') || val(no, 'CPF');
function cadastro(emit, oficial) {
  const enderecos = [oficial, emit]
    .flatMap((x) => ['enderEmit', 'enderNac', 'end', 'endNac'].map((k) => filho(x, k)))
    .filter(Boolean);
  const lerCampo = (k) =>
    [oficial, emit, ...enderecos, ...enderecos.map((x) => filho(x, 'endNac'))].map((n) => val(n, k)).find(Boolean) || '';
  const texto = (k, max) => lerCampo(k).slice(0, max);
  const email = lerCampo('email') || lerCampo('xEmail'),
    telefone = U.onlyDigits(lerCampo('fone'));
  const uf = lerCampo('UF').toUpperCase(),
    cep = U.onlyDigits(lerCampo('CEP'));
  return {
    fantasia: texto('xFant', 140),
    ie: texto('IE', 30),
    endereco: texto('xLgr', 180),
    numero: texto('nro', 60),
    complemento: texto('xCpl', 120),
    bairro: texto('xBairro', 100),
    cidade: texto('xMun', 100) || texto('xCidade', 100),
    pais: texto('xPais', 80),
    uf: /^[A-Z]{2}$/.test(uf) ? uf : '',
    cep: U.cepOk(cep) ? cep : '',
    telefone: U.phoneOk(telefone) ? (telefone.length > 11 ? telefone.slice(2) : telefone) : '',
    email: U.emailOk(email) ? email.toLowerCase() : '',
  };
}
function nota(xml, cfg, manual = false) {
  const raiz = ler(xml);
  const resumo = raiz.nome === 'resNFe';
  let tipo,
    chave,
    numero,
    data,
    emit,
    nome,
    valor,
    destino,
    amb,
    situacao = 'Recebida';
  if (resumo) {
    if (manual) throw U.bad('Selecione o XML completo da nota.');
    tipo = 'NFE';
    chave = val(raiz, 'chNFe');
    numero = String(Number(chave.slice(25, 34)));
    emit = raiz;
    data = val(raiz, 'dhEmi');
    valor = val(raiz, 'vNF');
    if (val(raiz, 'cSitNFe') === '3') situacao = 'Cancelada';
    if (val(raiz, 'cSitNFe') === '2') situacao = 'Denegada';
    if (doc(emit) === cfg.cnpj) return null;
  } else if (['NFe', 'nfeProc'].includes(raiz.nome)) {
    const inf = buscar(raiz, 'infNFe'),
      ide = filho(inf, 'ide');
    tipo = 'NFE';
    chave = atributo(inf, 'Id').replace(/^NFe/, '');
    numero = val(ide, 'nNF');
    destino = doc(filho(inf, 'dest'));
    amb = val(ide, 'tpAmb');
    emit = filho(inf, 'emit');
    data = val(ide, 'dhEmi') || val(ide, 'dEmi');
    valor = val(buscar(inf, 'ICMSTot'), 'vNF');
  } else if (raiz.nome === 'NFSe') {
    const inf = filho(raiz, 'infNFSe'),
      dps = buscar(inf, 'infDPS');
    tipo = 'NFSE';
    chave = atributo(inf, 'Id').replace(/^NFS/, '');
    numero = val(inf, 'nNFSe');
    amb = val(dps, 'tpAmb');
    destino = doc(filho(dps, 'toma'));
    emit = doc(filho(dps, 'prest')) ? filho(dps, 'prest') : filho(inf, 'emit');
    nome = val(emit, 'xNome') || val(filho(inf, 'emit'), 'xNome');
    data = val(dps, 'dhEmi') || val(inf, 'dhProc');
    valor = val(buscar(dps, 'vServPrest'), 'vServ') || val(filho(inf, 'valores'), 'vLiq');
  } else if (!manual && ['procEventoNFe', 'resEvento', 'evento'].includes(raiz.nome)) {
    const ev = buscar(raiz, 'infEvento') || raiz;
    if (val(ev, 'tpEvento') === '110111') return { evento: 'Cancelada', chave: val(ev, 'chNFe'), tipo: 'NFE' };
    const chaveServico = buscar(ev, 'chNFSe')?.texto.trim();
    if (chaveServico && (buscar(ev, 'e101101') || buscar(ev, 'e105102')))
      return { evento: buscar(ev, 'e105102') ? 'Substituída' : 'Cancelada', chave: chaveServico, tipo: 'NFSE' };
    return null;
  } else if (!manual) return null;
  else throw U.bad('Use uma NF-e ou NFS-e nacional completa.');
  if (!resumo && destino !== cfg.cnpj) {
    if (manual) throw U.bad('O destinatário ou tomador não corresponde ao CNPJ configurado.');
    return null;
  }
  if (!resumo && amb !== '1') throw U.bad('O ambiente da nota não corresponde à consulta.');
  if (
    !(tipo === 'NFE' ? /^\d{44}$/ : /^\d{50}$/).test(chave) ||
    !numero ||
    !U.isDate(data.slice(0, 10)) ||
    !/^\d{1,13}(\.\d{1,2})?$/.test(valor)
  )
    throw U.bad('Confira chave, número, data e valor da nota fiscal.');
  return {
    tipo,
    chave,
    numero,
    emissao: data.slice(0, 10),
    fornecedor: nome || val(emit, 'xNome') || doc(emit),
    documento: doc(emit),
    emitente:
      resumo || (tipo === 'NFE' && !['', '100', '150'].includes(val(buscar(raiz, 'infProt'), 'cStat')))
        ? null
        : cadastro(emit, tipo === 'NFSE' ? filho(filho(raiz, 'infNFSe'), 'emit') : null),
    valorC: U.toC(Number(valor)),
    situacao,
    resumo,
    xml,
  };
}
// A ordem do det no XML identifica a linha mesmo quando cProd se repete.
function extrair(d) {
  const vazio = { produtos: [], parcelas: [] };
  if (d.tipo !== 'NFE' || d.resumo) return vazio;
  const raiz = ler(d.xml),
    inf = buscar(raiz, 'infNFe');
  const filhos = (n, k) => n?.filhos.filter((x) => x.nome === k) || [];
  const centavos = (s) => (/^\d{1,13}(?:\.\d{1,2})?$/.test(s) ? U.toC(s) : null);
  const parcelas = filhos(filho(inf, 'cobr'), 'dup').map((x, i) => ({
    numero: val(x, 'nDup') || String(i + 1),
    vencimento: val(x, 'dVenc'),
    valorC: centavos(val(x, 'vDup')),
  }));
  const produtos = filhos(inf, 'det').map((x, i) => {
    const p = filho(x, 'prod'),
      bruto = centavos(val(p, 'vProd')),
      desconto = centavos(val(p, 'vDesc') || '0');
    return {
      item: i + 1,
      codigo: val(p, 'cProd'),
      ncm: val(p, 'NCM'),
      brutoC: bruto,
      descontoC: desconto,
      unitarioXml: val(p, 'vUnCom'),
      nome: val(p, 'xProd'),
      unidade: val(p, 'uCom'),
      qtd: Number(val(p, 'qCom')),
      unitario: Number(val(p, 'vUnCom')),
      totalC: bruto == null || desconto == null ? null : bruto - desconto,
    };
  });
  const protocolo = val(buscar(raiz, 'infProt'), 'cStat');
  return {
    produtos,
    parcelas,
    bloqueada: !!protocolo && !['100', '150'].includes(protocolo),
    finalidade: val(filho(inf, 'ide'), 'finNFe'),
    operacao: val(filho(inf, 'ide'), 'tpNF'),
  };
}
module.exports = { ler, buscar, val, atributo, nota, extrair };
