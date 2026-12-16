(() => {
  const { esc, dt, brl, can, todayISO } = APP;
  const input = (name, label, type = 'text', v = '') =>
    `<label>${label}<input name="${name}" type="${type}" value="${esc(v)}" ${type === 'text' ? 'maxlength="120"' : ''} required></label>`;
  const select = (name, label, list) =>
    `<label>${label}<select required name="${name}"><option value="">Selecione</option>${list.map((f) => `<option value="${f.id}">${esc(f.nome)}</option>`).join('')}</select></label>`;
  const funcionario = (name, label) =>
    select(
      name,
      label,
      APP.S.funcionarios.filter((f) => f.status === 'Ativo'),
    );
  const form = (c, fields, btn) =>
    `<form class="form" data-casa="${c?.id || ''}" data-fase="${c?.fase || ''}" data-indice="${c?.historico?.length || 0}" data-rev="${c?.rev || 0}">${fields}<div class="full"><button class="btn" type="submit">${btn}</button></div></form>`;
  const titulo = (c) =>
    `<div class="li"><div><b>${esc(c.nome)}</b><small>${esc(c.cliente || 'Projeto de placas')} · ${c.total ? brl(c.total / 100) : 'A orçar'}</small></div><button class="btn ghost sm" data-planta="${c.obra || c.id}">${c.rev ? 'Abrir planta' : 'Desenhar planta'}</button></div>`;
  function parcelas(c) {
    return c.parcelas
      .map(
        (p, i) =>
          `<div class="li"><div><b>${['Entrada · 50%', 'Início da montagem · 25%', 'Ponto de telhado · 25%'][i]}</b><small>${p.id ? brl(p.valorC / 100) + ' · ' + dt(p.vencimento) : ''}</small></div><div>${p.saldo ? `<span class="down">Pendente ${p.id ? brl(p.saldo / 100) : ''}</span> ${p.id && can('financeiro:liquidar') ? `<button class="btn sm" data-act="cBaixa" data-id="${p.id}">Receber</button>` : ''}` : '✓ Recebido'}</div></div>`,
      )
      .join('');
  }
  function projeto(c) {
    let html = titulo(c) + parcelas(c);
    if (!c.rev) return html + '<p class="mut">Desenhe e salve a planta para preparar o orçamento.</p>';
    if (!c.total)
      return (
        html +
        form(
          c,
          input('cliente', 'Cliente', 'text', c.cliente) +
            input('escopo', 'Serviços incluídos', 'text', c.escopo) +
            input('valor', 'Valor da proposta (R$)'),
          'Aprovar orçamento e fixar planta',
        )
      );
    html += '<p>' + esc(c.escopo) + '</p>';
    if (!c.contrato)
      return (
        html +
        form(c, '<input type="hidden" name="revisar" value="1">', 'Revisar planta e orçamento') +
        form(
          c,
          input('contrato', 'Objeto ou referência do contrato') +
            input('assinatura', 'Data da assinatura', 'date', todayISO()) +
            select(
              'cat',
              'Categoria de receita',
              APP.S.categorias.filter((x) => x.tipo === 'Receita'),
            ),
          'Confirmar assinatura e cobrar 50%',
        )
      );
    return (
      html +
      '<p>Contrato · ' +
      esc(c.contrato) +
      ' · ' +
      dt(c.assinatura) +
      '</p>' +
      form(
        c,
        input('inicio', 'Início previsto', 'date', todayISO()) +
          input('previsao', 'Previsão de término', 'date') +
          input('endereco', 'Endereço') +
          '<label>Matrícula<input name="matricula"></label><label>Engenheiro responsável<input name="resp"></label>' +
          funcionario('jonathan', 'Jonathan · terraplanagem, telhado e entrega') +
          funcionario('carlos', 'Carlos · materiais e sobras') +
          '<a href="#/funcionarios">Cadastrar funcionários</a>',
        'Cadastrar obra de placas',
      )
    );
  }
  APP.casasInicio = () =>
    `<details class="card casas" id="casas70" ${location.hash.includes('casas') || APP.S.casas.some((c) => !c.obra) ? 'open' : ''}><summary>Casas 70% · Nova obra de placas</summary><p>Planta → Orçamento → Contrato → Cadastro da obra</p>${can('obras:criar') ? form(null, input('projeto', 'Nome do projeto'), 'Criar planta') : ''}${APP.S.casas
      .filter((c) => !c.obra)
      .map((c) => `<section><small>${c.rev ? c.fase : 'Planta'}</small>${projeto(c)}</section>`)
      .join('')}</details>`;
  APP.casaDetalhe = (o, c) => {
    const i = c.historico.length,
      atual = c.etapas[i],
      bloqueio = c.parcelas.some((p) => p.saldo);
    const nome = (id) => esc(APP.S.funcionarios.find((f) => f.id === id)?.nome || 'Funcionário indisponível');
    let acao = '';
    if (!atual)
      acao = `<h3>Obra entregue · ${dt(c.historico.at(-1).dia)}</h3><p>Custo final registrado · ${brl(c.custo.total)} (materiais ${brl(c.custo.material)} + contas ${brl(c.custo.contas)})</p><button class="btn ghost" data-act="docBaixar" data-id="${c.laudo}" data-v="Laudo assinado">Baixar laudo assinado</button>`;
    else if (bloqueio)
      acao = '<h3 class="down">Aguardando pagamento integral</h3><p>Etapa bloqueada · ' + atual[0] + '</p>';
    else {
      acao = '<h3>' + (i + 1) + ' / ' + c.etapas.length + ' · ' + atual[0] + '</h3>';
      if (atual[1]) acao += '<p>Responsável · ' + nome(c[atual[1]]) + '</p>';
      if (i === 1) acao += '<p>Terraplanagem agendada para ' + dt(c.agenda) + '</p>';
      if (can('andamento:editar'))
        acao += form(
          c,
          (atual[1]
            ? ''
            : funcionario(
                'func',
                i === 5 ? 'Montador responsável' : i === 13 ? 'Responsável do almoxarifado' : 'Funcionário responsável',
              )) +
            input('dia', 'Data de realização', 'date', todayISO()) +
            (i === 0 ? input('agenda', 'Terraplanagem agendada para', 'date') : '') +
            '<label>Observações<input name="obs" maxlength="500"></label>' +
            (i === 14
              ? '<label>Laudo assinado<input type="file" name="arquivo" accept="application/pdf,image/jpeg,image/png" required></label><label class="chk"><input type="checkbox" name="assinado" required>Confirmo que o laudo está assinado</label>'
              : ''),
          [5, 7].includes(i) ? 'Confirmar e cobrar 25%' : i === 14 ? 'Finalizar obra' : 'Concluir etapa',
        );
    }
    return (
      APP.header(
        'Casas 70%',
        'Obra de placas · ' + o.prog + '% concluída',
        '<a class="btn ghost" href="#/obras">← Obras</a>',
      ) +
      `<div class="card casas">${titulo(c)}<p>${esc(c.contrato)} · ${esc(c.escopo)} · ${esc(o.endereco)}</p>${parcelas(c)}<section>${acao}</section><section><h3>Mapa do processo</h3><p>✓ Planta → Orçamento → Contrato → Cadastro</p>${c.etapas
        .map(([t, k], j) => {
          const h = c.historico[j],
            id = h?.responsavel || c[k];
          return `<div class="li"><div><b>${j + 1}. ${t}</b><small>${id ? nome(id) : ''} ${h ? dt(h.dia) + ' ' + esc(h.obs) : ''} ${j < 2 && c.agenda ? ' · Agendado para ' + dt(c.agenda) : ''}</small></div><span>${h ? '✓ Concluído' : j === i && !bloqueio ? 'Atual' : 'Bloqueado'}</span></div>`;
        })
        .join('')}</section></div>`
    );
  };
  document.addEventListener('submit', async (e) => {
    const f = e.target;
    if (!f.matches('form[data-casa]')) return;
    e.preventDefault();
    const { casa, fase, indice, rev } = f.dataset,
      b = Object.fromEntries(new FormData(f));
    const btn = f.querySelector('button');
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      if (!casa) b.nome = b.projeto;
      if (b.revisar) b.revisar = true;
      if (b.valor) b.valor = APP.parseMoney(b.valor);
      if (
        fase === 'Contrato' &&
        !b.revisar &&
        !confirm(
          'A assinatura já foi realizada? A confirmação gera a cobrança de 50% e encerra as revisões da proposta.',
        )
      )
        return;
      if (b.arquivo) {
        const file = b.arquivo;
        b.laudo = (
          await API.upload(
            '/api/documentos',
            {
              entidade: 'obras',
              entidadeId: APP.S.casas.find((c) => c.id === casa).obra,
              nome: file.name,
              tipo: 'Laudo',
            },
            file,
            file.type,
          )
        ).id;
        delete b.arquivo;
        b.assinado = true;
      }
      const r = await API.post('/api/casas' + (casa ? '/' + casa : ''), { ...b, fase, indice: +indice, rev: +rev });
      await APP.reload();
      APP.render();
      if (!casa) await APP.planta(r.id);
      if (r.obra) location.hash = '#/obras?id=' + r.obra;
    } catch (err) {
      APP.falha(err);
    } finally {
      btn.disabled = false;
    }
  });
})();
