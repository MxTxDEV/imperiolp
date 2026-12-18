/* Frota: cadastro de veículos e máquinas. O formulário é o genérico (entities.js); aqui ficam a lista,
   os indicadores e o resumo de vencimentos. Os anexos usam o mesmo bloco dos imóveis (documentos-imoveis.js). */
(function () {
'use strict';
const { esc, dt, num, can, pill, kpi, daysTo, nm } = APP;
const E = () => APP.META.entidades.veiculos;
const VENC = [['licenciamentoVence', 'CRLV'], ['ipvaVence', 'IPVA'], ['seguroVence', 'Seguro']];
const fmtPlaca = p => (p && /^[A-Z]{3}\d{4}$/.test(p) ? p.slice(0, 3) + '-' + p.slice(3) : p || '');
/** Situação de um vencimento: vencido, perto (até 30 dias) ou em dia. Calculado na hora, nunca gravado. */
const estado = d => { if (!d) return null; const n = daysTo(d); return n < 0 ? 'venc' : n <= 30 ? 'perto' : 'ok'; };
const chipVenc = (rot, d) => {
  const e = estado(d); if (!e) return '';
  const n = daysTo(d), dica = e === 'venc' ? `venceu há ${-n} dia(s)` : n === 0 ? 'vence hoje' : `vence em ${n} dia(s)`;
  return `<span class="fr-venc fr-s-${e}" title="${rot}: ${dica}">${rot} ${dt(d)}</span>`;
};
APP.pages.frota = () => {
  const V = APP.S.veiculos || [];
  const pend = V.flatMap(v => VENC.map(([k]) => estado(v[k])).filter(e => e === 'venc' || e === 'perto'));
  const vencidos = pend.filter(e => e === 'venc').length;
  return APP.listPage({
    ent: 'veiculos', titulo: 'Frota', sub: 'Veículos e máquinas da empresa: documentos, motorista, obra e vencimentos de licenciamento, IPVA e seguro.',
    antes: `<div class="grid g-kpi">${kpi('🚙', 'blue', V.length, 'Veículos ativos')}${kpi('🛣️', 'green', V.filter(v => v.situacao === 'Em uso').length, 'Em uso')}${kpi('🔧', 'orange', V.filter(v => v.situacao === 'Em manutenção').length, 'Em manutenção')}${kpi('📅', vencidos ? 'red' : 'gold', pend.length, 'Vencimentos em 30 dias', vencidos ? `${vencidos} já vencido(s)` : 'nenhum vencido')}</div>`,
    filtros: [{ k: 'tipo', label: 'Tipo', opcoes: E().campos.tipo.opcoes }, { k: 'situacao', label: 'Situação', opcoes: E().campos.situacao.opcoes }, { k: 'obraId', label: 'Obra', ref: 'obras' }, { k: 'propriedade', label: 'Propriedade', opcoes: E().campos.propriedade.opcoes }],
    cols: [
      { h: 'Veículo', o: 'placa', f: r => `<div class="fr-veic"><span class="fr-placa${r.placa ? '' : ' sem'}" title="${r.placa ? 'Placa' : 'Sem placa: nº da frota'}">${esc(fmtPlaca(r.placa) || r.codigo || 'sem placa')}</span><div><b>${esc([r.marca, r.modelo].filter(Boolean).join(' '))}</b><small class="mut">${esc(r.tipo)}${r.anoModelo ? ' · ' + (r.anoFabricacao && r.anoFabricacao !== r.anoModelo ? r.anoFabricacao + '/' : '') + r.anoModelo : ''}${r.codigo && r.placa ? ' · ' + esc(r.codigo) : ''}${r.cor ? ' · ' + esc(r.cor) : ''}</small></div></div>` },
      { h: 'Situação', o: 'situacao', f: r => pill(r.situacao) },
      { h: 'Motorista / obra', f: r => [r.motoristaId && esc(nm(APP.S.funcionarios, r.motoristaId)), r.obraId && `<small class="mut">${esc(nm(APP.S.obras, r.obraId))}</small>`].filter(Boolean).join('<br>') || '<span class="mut">—</span>' },
      { h: 'Uso', o: 'hodometro', f: r => `<span class="fr-uso">${r.hodometro ? num(r.hodometro) + ' km' : r.horimetro ? num(r.horimetro) + ' h' : '—'}</span>` },
      { h: 'Vencimentos', f: r => VENC.map(([k, rot]) => chipVenc(rot, r[k])).join('') || '<span class="mut">—</span>' },
      ...(can('documentos:ver') ? [APP.colunaDocumentosVeiculo] : []),
    ],
  });
};
})();
