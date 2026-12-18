'use strict';
// Frota: regras do cadastro de veículos. O cadastro em si é genérico (entities.js + crud.js);
// aqui ficam só as validações de placa, RENAVAM e chassi e os vencimentos que viram alerta.
const { q } = require('../db');
const U = require('../util');

const TIPOS = ['Carro', 'Caminhonete', 'Caminhão', 'Van / utilitário', 'Moto', 'Máquina / equipamento', 'Reboque / carreta', 'Ônibus / micro-ônibus', 'Outro'];
const SEM_PLACA = 'Máquina / equipamento'; // retroescavadeira, betoneira etc. muitas vezes não têm placa nem chassi no padrão VIN
const VENCIMENTOS = [['licenciamentoVence', 'Licenciamento (CRLV)'], ['ipvaVence', 'IPVA'], ['seguroVence', 'Seguro']];

const limpaPlaca = s => String(s || '').toUpperCase().replace(/[\s-]/g, '');
/** Placa antiga (ABC1234) ou Mercosul (ABC1D23). */
const placaOk = s => /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(s);
/** RENAVAM: 11 dígitos (os antigos, de 9, ganham zeros à esquerda) com dígito verificador. */
function renavamOk(s) {
  if (!/^\d{11}$/.test(s) || /^(\d)\1{10}$/.test(s)) return false;
  const pesos = [3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const soma = pesos.reduce((t, p, i) => t + p * +s[i], 0), dv = (soma * 10) % 11;
  return (dv === 10 ? 0 : dv) === +s[10];
}
/** Chassi no padrão VIN: 17 caracteres, sem I, O e Q. */
const chassiOk = s => /^[A-HJ-NPR-Z0-9]{17}$/.test(s);

async function validar(d, atual) {
  const e = {}, v = k => (k in d ? d[k] : atual ? atual[k] : undefined), id = atual ? atual.id : '';
  if ('placa' in d) d.placa = limpaPlaca(d.placa);
  if ('renavam' in d && d.renavam) { const dg = U.onlyDigits(d.renavam); d.renavam = dg.length === 9 ? '00' + dg : dg; }
  if ('chassi' in d) d.chassi = String(d.chassi || '').toUpperCase().replace(/\s/g, '');
  const tipo = v('tipo'), placa = v('placa') || '', codigo = v('codigo') || '';
  if (placa && !placaOk(placa)) e.placa = 'Placa inválida. Use o padrão antigo (ABC1234) ou Mercosul (ABC1D23).';
  else if (!placa && tipo !== SEM_PLACA) e.placa = 'Informe a placa.';
  else if (!placa && !codigo) e.codigo = 'Sem placa, informe o nº da frota para identificar a máquina.';
  if (placa && !e.placa && await q.val('SELECT 1 FROM veiculos WHERE placa = ? AND id <> ?', placa, id)) e.placa = 'Esta placa já está cadastrada.';
  if ('codigo' in d && d.codigo && !e.codigo && await q.val('SELECT 1 FROM veiculos WHERE lower(codigo) = lower(?) AND id <> ?', d.codigo, id)) e.codigo = 'Este nº da frota já está em uso.';
  if ('renavam' in d && d.renavam) {
    if (!renavamOk(d.renavam)) e.renavam = 'RENAVAM inválido (confira os 11 dígitos do documento).';
    else if (await q.val('SELECT 1 FROM veiculos WHERE renavam = ? AND id <> ?', d.renavam, id)) e.renavam = 'Este RENAVAM já está cadastrado.';
  }
  if ('chassi' in d && d.chassi) {
    if (tipo !== SEM_PLACA && !chassiOk(d.chassi)) e.chassi = 'Chassi inválido: são 17 letras e números, sem I, O ou Q.';
    else if (d.chassi.length > 30) e.chassi = 'Máximo de 30 caracteres.';
    else if (await q.val('SELECT 1 FROM veiculos WHERE chassi = ? AND id <> ?', d.chassi, id)) e.chassi = 'Este chassi já está cadastrado.';
  }
  const ano = new Date().getFullYear(), fab = v('anoFabricacao') || 0, mod = v('anoModelo') || 0;
  if (fab && (fab < 1950 || fab > ano)) e.anoFabricacao = `Ano entre 1950 e ${ano}.`;
  if (mod && (mod < 1950 || mod > ano + 1)) e.anoModelo = `Ano entre 1950 e ${ano + 1}.`;
  else if (fab && mod && (mod < fab || mod > fab + 1)) e.anoModelo = 'O ano do modelo é o de fabricação ou o seguinte.';
  if (v('situacao') === 'Em uso' && !v('motoristaId') && !v('obraId')) e.situacao = 'Em uso: informe o motorista ou a obra.';
  return e;
}

/** Vencimentos do cadastro que pedem atenção (até 30 dias à frente). Calculado na hora, nunca gravado. */
async function vencimentos(hoje = U.hoje()) {
  const limite = U.addDays(hoje, 30), out = [];
  const rows = await q.all(`SELECT id, placa, codigo, marca, modelo, ${VENCIMENTOS.map(x => x[0]).join(', ')} FROM veiculos WHERE ativo = 1`);
  for (const r of rows) for (const [k, nome] of VENCIMENTOS) if (r[k] && r[k] <= limite)
    out.push({ veiculo: r.placa || r.codigo, descricao: [r.marca, r.modelo].filter(Boolean).join(' '), item: nome, data: r[k], vencido: r[k] < hoje });
  return out.sort((a, b) => a.data.localeCompare(b.data));
}

module.exports = { TIPOS, SEM_PLACA, VENCIMENTOS, limpaPlaca, placaOk, renavamOk, chassiOk, validar, vencimentos };
