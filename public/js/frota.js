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
    acoesTopo: APP.can('frota:criar') ? '<button class="btn ghost" data-act="importarFrota">Importar relação de veículos</button>' : '',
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

APP.ACT.importarFrota = () => {
  APP.modal('Importar relação de veículos', '<p>Selecione a planilha com placa, RENAVAM e proprietário nas primeiras colunas. Registros existentes serão preservados.</p><input id="frotaXlsx" type="file" accept=".xlsx"><div id="frotaPrevia"></div>',
    '<button class="btn ghost" data-close>Cancelar</button><button class="btn" id="frotaOk" disabled>Confirmar importação</button>', true);
  const ok = APP.$('#frotaOk'), previa = APP.$('#frotaPrevia');
  APP.$('#frotaXlsx').onchange = async e => {
    ok.disabled = true;
    previa.textContent = '';
    const file = e.target.files[0];
    if (!file) return;
    e.target.disabled = true;
    try {
      const rows = await APP.lerAba(file);
      const i = rows.findIndex(({valor:v}) => /^placa$/i.test(v('A')) && /^renavam$/i.test(v('B')));
      if (i < 0) throw Error('Confira as colunas Placa e RENAVAM.');
      const lista = rows.slice(i+1).filter(({valor:v})=>v('A') || v('B')).map(({valor:v,numero})=>{
        if (!v('A') || !v('B') || v('J').toLowerCase() !== 'ativo') throw Error('Confira placa, RENAVAM e situação ativa na linha '+numero+'.');
        const tipo = v('F').split('/').pop().trim();
        return { placa:v('A'), renavam:v('B').padStart(11,'0'), proprietario:v('C'), documentoProprietario:v('D'),
          codigo:v('E'), tipo:tipo==='Automóvel'?'Carro':tipo, marca:v('G'), modelo:v('H'), anoModelo:Number(v('I')),
          obs:'Classificação no CRLV: '+v('F'), combustivel:'Não informado', categoriaCnh:'Não informado', propriedade:'Não informado' };
      });
      previa.innerHTML = '<p>'+lista.length+' veículos ativos · Cadastro como disponíveis</p><div class="tw"><table><thead><tr><th>Placa</th><th>Modelo</th><th>Proprietário</th></tr></thead><tbody>'+
        lista.map(r=>'<tr><td>'+APP.esc(r.placa)+'</td><td>'+APP.esc(r.modelo)+'</td><td>'+APP.esc(r.proprietario)+'</td></tr>').join('')+'</tbody></table></div>';
      ok.disabled = !lista.length;
      ok.onclick = async () => {
        ok.disabled = e.target.disabled = true;
        const r = await APP.agir(()=>API.post('/api/frota/importar',{lista}), x=>x.novos+' cadastrados · '+x.existentes+' já existentes');
        if (r) APP.closeModal();
        else ok.disabled = e.target.disabled = false;
      };
    } catch(err) { previa.textContent = err.message; }
    finally { e.target.disabled = false; }
  };
};
