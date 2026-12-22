(() => {
  'use strict';
  const { esc, can, brl, dt, parseMoney, fmtMoneyIn, toast, modal, closeModal, $, ACT } = APP;
  const base = '/api/despesas',
    pendente = 'Pendente de envio';
  const normalizar = (s) =>
    String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const nomes = () => APP.S.fornecedores;
  const favorecido = (d) => nomes().find((f) => f.id === d.fornId)?.nome || d.fornNome || 'Sem favorecido';
  const botao = (a, t, id = '', style = 'ghost') =>
    `<button type="button" class="btn ${style}" data-act="${a}" data-id="${esc(id)}">${t}</button>`;
  const pdf = (id, cls = '') => `<a class="btn ghost ${cls}" href="${base}/${esc(id)}/pdf" target="_blank" rel="noopener">Imprimir</a>`;
  let lista = [],
    filtro = '';
  const buscar = (id) => lista.find((r) => r.id === id);
  APP.pages.despesas = async () => {
    lista = await API.get(base);
    const linhas = lista.filter((r) =>
      normalizar(
        [favorecido(r), r.descricao, r.historico, r.centro, r.destinoNome, r.tipo, ...r.parcelas.map((p) => p.obs)].join(' '),
      ).includes(normalizar(APP.state.q)),
    );
    const visiveis = linhas.filter((r) => !filtro || r.status === filtro);
    const tabs = ['', 'Rascunho', pendente, 'Enviado para Contas a Pagar', 'Pago / Concluído'];
    return (
      APP.header(
        'Lançamento de Despesas',
        'Registre gastos com ou sem nota fiscal. Confira cada parcela antes do envio.',
        '<a href="#/contas" data-act="dpPagar" class="btn ghost">Contas a Pagar</a>' +
          (can('financeiro:criar') ? botao('dpNovo', '+ Nova despesa', '', '') : ''),
      ) +
      '<div class="chips">' +
      tabs
        .map((s) =>
          botao(
            'dpFiltro',
            (s || 'Todas') + ' · ' + linhas.filter((r) => !s || r.status === s).length,
            s,
            'chip ' + (s === filtro ? 'on' : ''),
          ),
        )
        .join('') +
      '</div>' +
      (visiveis.length
        ? `<div class="tw"><table><thead><tr><th>Data</th><th>Favorecido / despesa</th><th>Valor líquido</th><th>Parcelas pagas</th><th>Situação</th><th>Conferência</th></tr></thead><tbody>${visiveis
            .map(
              (d) => `<tr>
        <td>${d.data ? dt(d.data) : '—'}</td><td class="dp-text"><b>${esc(favorecido(d))}</b><br>${esc(d.descricao || d.tipo || 'Sem descrição')}${d.destinoNome ? `<br><small class="muted">${esc(d.destinoNome)}</small>` : ''}</td>
        <td><b>${brl(d.liquido ?? d.valor ?? 0)}</b>${d.desconto || d.credito ? `<br><small class="muted">Original ${brl(d.valor || 0)}${d.desconto ? ' · desc. ' + brl(d.desconto) : ''}${d.credito ? ' · créd. ' + brl(d.credito) : ''}</small>` : ''}</td><td>${d.pagas} de ${d.parcelas.length}</td><td>${APP.pill(d.status)}</td>
        <td><div class="acts">${botao('dpVer', d.estado === pendente ? 'Conferir' : 'Abrir', d.id, 'ghost sm')}
        ${can('documentos:ver') ? botao('dpDocs', 'Anexos · ' + (d.totalDocumentos || 0), d.id, 'ghost sm') : ''}
        ${pdf(d.id, 'sm')}${can('financeiro:criar') ? botao('dpDuplicar', 'Duplicar', d.id, 'ghost sm') : ''}
        ${d.estado === pendente && can('financeiro:criar') ? botao('dpEnviar', 'Enviar para Contas a Pagar', d.id, 'sm') : ''}
        ${d.estado === 'Enviado' && can('financeiro:editar') ? botao('dpReabrir', 'Retornar para edição', d.id, 'ghost sm') : ''}</div></td></tr>`,
            )
            .join('')}</tbody></table></div>`
        : '<div class="card empty">Nenhuma despesa nesta seleção.</div>')
    );
  };
  ACT.dpFiltro = (id) => {
    filtro = id || '';
    APP.render();
  };
  ACT.dpPagar = () => {
    APP.state.tab.contas = 'Pagar';
    location.hash = '#/contas';
  };
  ACT.dpDocs = (id) => APP.documentosRegistro('despesas', id, buscar(id).descricao || 'Despesa');
  ACT.dpNovo = () => editar({ data: APP.todayISO(), itens: [], parcelas: [{ vencimento: APP.todayISO() }] });
  ACT.dpVer = (id) => editar(buscar(id));
  /** Cópia aberta como despesa nova: nada é gravado até salvar e o pedido original (com os anexos e títulos dele) não muda. */
  const duplicar = (d) => {
    const c = { copiaDe: d.descricao || favorecido(d), itens: d.itens.map((i) => ({ ...i })), parcelas: d.parcelas.map((p) => ({ ...p })) };
    for (const k of ['fornId', 'fornNome', 'destinoNome', 'tipo', 'descricao', 'data', 'obraId', 'destinoId', 'centro', 'catId', 'historico', 'valor', 'desconto', 'credito']) c[k] = d[k];
    if (!c.parcelas.length) c.parcelas.push({ vencimento: APP.todayISO() });
    editar(c);
  };
  ACT.dpDuplicar = (id) => duplicar(buscar(id));
  ACT.dpEnviar = (id) => {
    const d = buscar(id);
    APP.confirmBox(
      `Gerar ${d.parcelas.length} título(s) para <b>${esc(favorecido(d))}</b>, no valor líquido de <b>${brl(d.liquido ?? d.valor)}</b>? O lançamento ficará bloqueado para edição.${d.parcelas.map((p, i) => `<br>${i + 1} · ${dt(p.vencimento)} · ${brl(p.valor)} · ${esc(p.forma)} · ${esc(p.obs || '')}`).join('')}`,
      () =>
        APP.agir(
          () => API.post(base + '/' + id + '/enviar', { versao: d.versao }),
          'Títulos gerados em Contas a Pagar.',
        ),
      'Enviar para Contas a Pagar',
      false,
    );
  };
  ACT.dpReabrir = (id) => reabrir(buscar(id));
  function reabrir(d) {
    APP.confirmBox(
      `Devolver o lançamento de <b>${esc(favorecido(d))}</b> para edição? Os ${d.parcelas.length} título(s) em Contas a Pagar serão <b>cancelados</b> (ficam no histórico) e o lançamento volta para <b>conferência</b>. Os anexos são mantidos. Depois de corrigir, é só enviar de novo.<br><small>Se alguma parcela já tiver baixa, estorne a baixa antes.</small>`,
      async () => {
        try {
          await API.post(base + '/' + d.id + '/reabrir', { versao: d.versao });
          closeModal();
          filtro = '';
          await APP.render();
          toast('Lançamento devolvido para edição. Corrija e envie de novo.');
        } catch (err) {
          APP.falha(err);
        }
      },
      'Retornar para edição',
      true,
    );
  }
  const campo = (rot, k, v = '', attrs = '') =>
    `<label>${rot}<input name="${k}" value="${esc(v ?? '')}" ${attrs}></label>`;
  const combo = (rot, k, v, arr) =>
    `<label>${rot}<select name="${k}"><option value="">Selecione</option>${arr.map((o) => `<option value="${esc(o.id)}" ${v === o.id ? 'selected' : ''}>${esc(o.nome)}</option>`).join('')}</select></label>`;
  const num = (rot, k, v) => campo(rot, k, fmtMoneyIn(v), 'inputmode="decimal" placeholder="0,00"');
  const rem =
    '<button type="button" class="btn ghost" data-rem title="Remover linha" aria-label="Remover linha">×</button>';
  const item = (i) =>
    `<div class="dp-row dp-item">${campo('Produto ou serviço', 'nome', i.nome, 'maxlength="200"')}${campo('Un.', 'un', i.un)}${num('Quantidade', 'qtd', i.qtd)}${num('Unitário (R$)', 'unitario', i.unitario)}<output></output>${rem}</div>`;
  const parcela = (p) =>
    `<div class="dp-row dp-parc"><b></b>${campo('Vencimento', 'vencimento', p.vencimento, 'type="date"')}${num('Valor (R$)', 'valor', p.valor)}${campo('Forma de pagamento', 'forma', p.forma, 'list="dpFormas" maxlength="120"')}${campo('Observação desta parcela', 'obs', p.obs, 'maxlength="500" placeholder="Nº do cheque, finalidade…"')}<input type="hidden" name="bancoId" value="${esc(p.bancoId || '')}">${rem}</div>`;
  function editar(d, fila = []) {
    const bloqueada = d.estado === 'Enviado' || (d.id && !can('financeiro:editar'));
    const fornecedores = nomes().map((f) => ({ ...f, nome: f.nome + (f.documento ? ' · ' + f.documento : '') }));
    if (d.fornId && !fornecedores.some((f) => f.id === d.fornId))
      fornecedores.push({ id: d.fornId, nome: favorecido(d) + ' (inativo)' });
    const destinos = [...(APP.S.destinos || [])];
    if (d.destinoId && !destinos.some((x) => x.id === d.destinoId)) destinos.push({ id: d.destinoId, nome: (d.destinoNome || 'Destinação') + ' (arquivada)' });
    // com formas cadastradas, só as ativas são sugeridas; a lista fixa é para quem ainda não cadastrou nenhuma
    const formas = APP.S.formasPagamento?.length
      ? APP.S.formasPagamento.map((f) => f.nome)
      : ['PIX', 'Cheque', 'Dinheiro', 'Boleto', 'Transferência', 'Cartão'];
    const sugestoes = (id, arr) =>
      `<datalist id="${id}">${arr.map((x) => `<option value="${esc(x)}"></option>`).join('')}</datalist>`;
    modal(
      d.id ? 'Conferência da despesa' : d.copiaDe ? 'Duplicar despesa' : 'Nova despesa',
      `${d.copiaDe ? `<p class="sm mut">Cópia de <b>${esc(d.copiaDe)}</b>. Altere o que precisar e salve: o pedido original não muda. Confira os vencimentos. Os anexos não são copiados.</p>` : ''}<form id="dp" class="form"><fieldset ${bloqueada ? 'disabled' : ''}>
      <h3>01 &nbsp; Favorecido e despesa</h3>
      <div class="dp-pair">${combo('Favorecido', 'fornId', d.fornId, fornecedores)}
      ${can('fornecedores:criar') ? '<button type="button" class="btn ghost" id="dpForn">+ Cadastrar favorecido</button>' : ''}</div>
      <div class="dp-grid">${campo('Tipo de despesa', 'tipo', d.tipo, 'maxlength="100" list="dpTipos"')}${campo('Data da despesa', 'data', d.data, 'type="date"')}${combo('Categoria', 'catId', d.catId, APP.opcoesCategorias('Despesa'))}
      ${campo('Centro de custo', 'centro', d.centro, 'maxlength="200"')}${combo('Obra relacionada', 'obraId', d.obraId, APP.S.obras)}${destinos.length ? combo('Destinação do gasto', 'destinoId', d.destinoId, destinos) : ''}</div>
      ${campo('Descrição detalhada', 'descricao', d.descricao, 'maxlength="200"')}
      <h3>02 &nbsp; Itens <small>Opcional</small></h3>
      <div id="dpItens">${d.itens.map(item).join('')}</div>
      <div class="dp-pair"><button type="button" id="dpItem" class="btn ghost sm">+ Adicionar item</button><b id="dpSubtotal"></b></div>
      <h3>03 &nbsp; Resumo financeiro</h3>
      <div class="dp-grid dp-resumo">${num('Valor total original (R$)', 'valor', d.valor)}${num('Desconto (R$)', 'desconto', d.desconto)}${num('Crédito / Abatimento (R$)', 'credito', d.credito)}
      <label>Valor líquido a pagar<output id="dpLiquido" class="dp-liquido">—</output></label></div>
      <h3>04 &nbsp; Pagamento <small>Uma linha à vista ou várias parcelas</small></h3>
      <div id="dpParcelas">${d.parcelas.map(parcela).join('')}</div>
      <div class="dp-tools"><button type="button" class="btn ghost sm" id="dpMais">+ Adicionar parcela</button><button type="button" class="btn ghost sm" id="dpDividir">Dividir igualmente</button><b id="dpSaldo" aria-live="polite"></b></div>
      <h3>05 &nbsp; Dados adicionais</h3>
      <label>Histórico geral · visível em Contas a Pagar e nos relatórios<textarea name="historico" maxlength="4000" rows="3">${esc(d.historico || '')}</textarea></label>
      ${sugestoes('dpTipos', ['Materiais', 'Insumos', 'Cartório', 'Veículos', 'Serviços', 'Confraternização', 'Impostos e taxas', 'Administrativa', 'Outros'])}
      ${sugestoes('dpFormas', formas)}
      </fieldset></form>`,
      `<button class="btn ghost" data-close>Fechar</button>${d.id ? pdf(d.id) + (can('financeiro:criar') ? '<button class="btn ghost" id="dpDuplicarM">Duplicar</button>' : '') : ''}${d.estado === 'Enviado' && can('financeiro:editar') ? '<button class="btn" id="dpReabrirM">Retornar para edição</button>' : ''}${bloqueada ? '' : '<button class="btn ghost" id="dpDraft">Salvar rascunho</button><button class="btn" id="dpSalvar">Salvar para conferência</button>'}`,
      true,
    );
    const f = $('#dp'),
      total = f.querySelector('[name=valor]'),
      parcelas = () => [...f.querySelectorAll('.dp-parc')];
    const extrair = (row) =>
      Object.fromEntries(
        [...row.querySelectorAll('input')].map((el) => [
          el.name,
          el.inputMode === 'decimal' ? parseMoney(el.value) : el.value,
        ]),
      );
    function dados() {
      const b = {
        versao: d.versao,
        valor: parseMoney(total.value),
        desconto: parseMoney(f.elements.desconto.value) || 0,
        credito: parseMoney(f.elements.credito.value) || 0,
        itens: [...f.querySelectorAll('.dp-item')].map(extrair),
        parcelas: parcelas().map(extrair),
      };
      for (const k of ['tipo', 'fornId', 'data', 'descricao', 'centro', 'catId', 'obraId', 'historico'])
        b[k] = f.elements[k].value;
      b.destinoId = f.elements.destinoId ? f.elements.destinoId.value : d.destinoId || '';
      return b;
    }
    function atualizar() {
      const b = dados(),
        original = Math.round((Number(b.valor) || 0) * 100),
        cents = original - Math.round(b.desconto * 100) - Math.round(b.credito * 100);
      $('#dpLiquido').textContent = brl(cents / 100);
      $('#dpLiquido').className = 'dp-liquido' + (cents <= 0 && original ? ' down' : '');
      let soma = 0;
      f.querySelectorAll('.dp-item').forEach((r, i) => {
        const x = b.itens[i],
          v = Math.round((x.qtd || 0) * Math.round((x.unitario || 0) * 100));
        soma += v;
        r.querySelector('output').textContent = brl(v / 100);
      });
      $('#dpSubtotal').textContent = b.itens.length ? 'Itens · ' + brl(soma / 100) + ' (confere com o valor original)' : '';
      parcelas().forEach((r, i) => {
        r.querySelector('b').textContent = i + 1;
        r.querySelector('[data-rem]').disabled = b.parcelas.length === 1;
      });
      const falta = cents - b.parcelas.reduce((s, p) => s + Math.round((p.valor || 0) * 100), 0);
      $('#dpSaldo').textContent = falta
        ? (falta > 0 ? 'Faltam ' : 'Excedente ') + brl(Math.abs(falta) / 100)
        : 'Total distribuído · ' + brl(cents / 100);
      $('#dpSaldo').className = falta ? 'down' : 'up';
    }
    atualizar();
    if ($('#dpReabrirM')) $('#dpReabrirM').onclick = () => reabrir(d);
    if ($('#dpDuplicarM')) $('#dpDuplicarM').onclick = () => duplicar(d);
    if (bloqueada) return;
    APP.editarAnexos(f, d, 'despesas', fila);
    f.onsubmit = (e) => e.preventDefault();
    const liquidoC = () => {
      const b = dados();
      return Math.round((b.valor || 0) * 100) - Math.round(b.desconto * 100) - Math.round(b.credito * 100);
    };
    f.oninput = (e) => {
      // outra forma: a conta prevista escolhida em Contas a Pagar deixa de valer
      if (e.target.name === 'forma') e.target.closest('.dp-row').querySelector('[name=bancoId]').value = '';
      if (['valor', 'desconto', 'credito'].includes(e.target.name) && e.target.closest('.dp-resumo') && parcelas().length === 1)
        parcelas()[0].querySelector('[name=valor]').value = fmtMoneyIn(Math.max(liquidoC(), 0) / 100);
      atualizar();
    };
    f.onclick = (e) => {
      if (e.target.matches('[data-rem]')) {
        e.target.closest('.dp-row').remove();
        atualizar();
      }
    };
    f.elements.fornId.onchange = () => {
      const v = nomes().find((x) => x.id === f.elements.fornId.value);
      f.elements.catId.value = v?.categoriaPadraoId || '';
    };
    if ($('#dpForn'))
      $('#dpForn').onclick = () => {
        const b = { ...d, ...dados() };
        APP.openForm('fornecedores', null, {
          aoSalvar: (id) =>
            editar({ ...b, fornId: id, catId: nomes().find((x) => x.id === id)?.categoriaPadraoId || b.catId }, fila),
        });
      };
    $('#dpItem').onclick = () => {
      $('#dpItens').insertAdjacentHTML('beforeend', item({ qtd: 1, un: 'un' }));
      atualizar();
    };
    $('#dpMais').onclick = () => {
      const a = dados().parcelas,
        ini = a[0]?.vencimento || APP.todayISO(),
        dt = new Date(ini + 'T12:00:00Z'),
        dia = dt.getUTCDate();
      dt.setUTCMonth(dt.getUTCMonth() + a.length + 1, 0);
      dt.setUTCDate(Math.min(dt.getUTCDate(), dia));
      $('#dpParcelas').insertAdjacentHTML(
        'beforeend',
        parcela({ vencimento: dt.toISOString().slice(0, 10), forma: a.at(-1)?.forma }),
      );
      atualizar();
    };
    $('#dpDividir').onclick = () => {
      const a = parcelas(),
        v = liquidoC();
      if (!a.length || v <= 0 || v < a.length) return toast('Confira o valor líquido a pagar.', 'erro');
      a.forEach(
        (r, i) =>
          (r.querySelector('[name=valor]').value = fmtMoneyIn(
            (Math.floor(v / a.length) + (i < v % a.length ? 1 : 0)) / 100,
          )),
      );
      atualizar();
    };
    const salvar = async (rascunho) => {
      const b = { ...dados(), rascunho };
      const ok = $('#dpSalvar'),
        draft = $('#dpDraft');
      ok.disabled = draft.disabled = true;
      try {
        const r = d.id ? await API.put(base + '/' + d.id, b) : await API.post(base, b);
        closeModal();
        filtro = '';
        APP.render();
        if (fila.length) APP.documentosRegistro('despesas', r.id, b.descricao || 'Despesa', fila);
        toast(rascunho ? 'Rascunho salvo.' : 'Pendente de envio. Confira os dados e adicione os anexos.');
      } catch (err) {
        APP.falha(err);
        ok.disabled = draft.disabled = false;
      }
    };
    $('#dpDraft').onclick = () => salvar(true);
    $('#dpSalvar').onclick = () => salvar(false);
  }
})();
