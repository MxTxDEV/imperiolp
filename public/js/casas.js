(() => {
  const { esc, dt, brl, can, todayISO } = APP;
  const input = (name, label, type = 'text', v = '') =>
    `<label>${label}<input name="${name}" type="${type}" value="${esc(v)}" ${type === 'text' ? 'maxlength="120"' : ''} required></label>`;
  const select = (name, label, list) =>
    `<label>${label}<select required name="${name}"><option value="">Selecione</option>${list.map((f) => `<option value="${f.id}">${esc(f.nome)}</option>`).join('')}</select></label>`;
  const opcoesCasa = atual => APP.S.modalidadesCasa.map(m =>
    `<option value="${esc(m)}" ${m===atual?'selected':''}>${esc(m)}</option>`).join('');
  const modalidadeCasa = atual => `<label class="full">Modalidade da casa<select name="modalidade" required>${opcoesCasa(atual)}</select></label>`;
  const adicionais = c => c.adicionais ? `<p class="c70-adicionais"><b>Adicionais</b><br>${esc(c.adicionais)}</p>` : '';
  const funcionario = (name, label) =>
    select(
      name,
      label,
      APP.S.funcionarios.filter((f) => f.status === 'Ativo'),
    );
  const form = (c, fields, btn) =>
    `<form class="form" data-casa="${c?.id || ''}" data-fase="${c?.fase || ''}" data-indice="${c?.historico?.length || 0}" data-rev="${c?.rev || 0}">${fields}<div class="full"><button class="btn" type="submit">${btn}</button></div></form>`;
  function parcelas(c) {
    return c.parcelas
      .map(
        (p, i) =>
          `<div class="li"><div><b>${['Entrada · 50%', 'Início da montagem · 25%', 'Ponto de telhado · 25%'][i]}</b><small>${p.id ? brl(p.valorC / 100) + ' · ' + dt(p.vencimento) : ''}</small></div><div>${p.saldo ? `<span class="down">Pendente ${p.id ? brl(p.saldo / 100) : ''}</span> ${p.id && can('financeiro:liquidar') ? `<button class="btn sm" data-act="cBaixa" data-id="${p.id}">Receber</button>` : ''}` : '✓ Recebido'}</div></div>`,
      )
      .join('');
  }
  const exportar = (c, tipo = 'proposta') => {
    const url = '/api/casas/' + c.id + '/' + tipo + '.pdf';
    return `<div class="c70-export"><strong>${tipo === 'proposta' ? 'Proposta comercial · R' + (c.revisao || 1) : 'Relatório interno da obra'}</strong><a href="${url}" class="btn ghost sm" target="_blank" rel="noopener">Ver PDF ↗</a><a href="${url}?baixar=1" class="btn sm" download>Baixar PDF</a></div>`;
  };
  const moeda = (v) => (v ? (v / 100).toFixed(2).replace('.', ',') : '');
  const item = (a = {}) =>
    `<div class="c70-item"><input required maxlength="120" aria-label="Descrição do item" placeholder="Descrição do item" value="${esc(a.nome || '')}"><input required inputmode="decimal" aria-label="Preço do item em reais" placeholder="R$" value="${moeda(a.valorC)}"><button class="btn ghost" type="button" data-retirar aria-label="Remover item">×</button></div>`;
  const notas = (c, k, t) =>
    `<label class="full">${t}<textarea name="${k}" rows="3" maxlength="500" ${k === 'escopo' ? 'required' : ''}>${esc(c[k] || '')}</textarea></label>`;
  function proposta(c) {
    return (
      modalidadeCasa(c.modalidade) +
      input('cliente', 'Cliente', 'text', c.cliente) +
      `<label>Validade da proposta<input type="date" min="${todayISO()}" name="validade" value="${esc(c.validade || '')}"></label>` +
      notas(c, 'escopo', 'Serviços incluídos') +
      `<label class="full" data-adicionais ${c.modalidade===APP.S.modalidadesCasa[1]?'':'hidden'}>Adicionais incluídos na proposta
        <textarea name="adicionais" maxlength="500" rows="3" placeholder="Descreva os serviços e materiais extras.">${esc(c.adicionais || '')}</textarea>
        <small>Inclua os preços dos adicionais no valor da proposta ou detalhe cada item abaixo.</small></label>` +
      `<div class="full"><div data-itens>${(c.itens || []).map(item).join('')}</div><button type="button" class="btn ghost sm" data-incluir>+ Detalhar preço por item</button></div>
    <label class="full">Valor da proposta (R$)<input required inputmode="decimal" name="valor" value="${moeda(c.anterior)}" ${c.itens?.length ? 'readonly' : ''}></label>
    <output class="full" data-divisao aria-live="polite"></output>
    <details class="full"><summary>Local, prazo, exclusões e contato</summary>
    ${[
      ['local', 'Local da obra'],
      ['prazo', 'Prazo de execução'],
      ['contato', 'Contato comercial'],
    ]
      .map(([k, l]) => `<label>${l}<input name="${k}" maxlength="200" value="${esc(c[k] || '')}"></label>`)
      .join('')}
    ${notas(c, 'exclusoes', 'Itens não incluídos')}${notas(c, 'notas', 'Observações')}</details>`
    );
  }
  function somar(f) {
    const rows = [...f.querySelectorAll('.c70-item')];
    const valor = f.elements.valor;
    valor.readOnly = rows.length > 0;
    if (rows.length)
      valor.value = moeda(rows.reduce((s, r) => s + Math.round((Number(APP.parseMoney(r.children[1].value)) || 0) * 100), 0));
    const total = Math.round(APP.parseMoney(valor.value) * 100),
      a = Math.round(total / 2),
      b = Math.round(total / 4);
    f.querySelector('output').textContent =
      total > 0 ? `Entrada ${brl(a / 100)} · Montagem ${brl(b / 100)} · Telhado ${brl((total - a - b) / 100)}` : '';
  }
  document.addEventListener('input', (e) => {
    const f = e.target.closest('form[data-fase="Orçamento"]');
    if (f) somar(f);
  });
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-incluir],[data-retirar]');
    if (!btn) return;
    const f = btn.form,
      list = f.querySelector('[data-itens]');
    if (btn.hasAttribute('data-incluir')) {
      if (list.children.length >= 60) return APP.toast('Limite de 60 itens.');
      list.insertAdjacentHTML('beforeend', item());
      list.lastElementChild.firstElementChild.focus();
    } else {
      btn.closest('.c70-item').remove();
      if (!list.children.length) f.elements.valor.value = '';
    }
    somar(f);
  });
  function projeto(c) {
    let html = (c.total ? '<p>' + esc(c.cliente) + ' · ' + brl(c.total / 100) + '</p>' : '') + parcelas(c);
    if (!c.rev) return html + '<p class="mut">Desenhe e salve a planta para preparar o orçamento.</p>';
    if (!c.total) return html + form(c, proposta(c), 'Salvar proposta e liberar PDF');
    html += exportar(c) + '<p>' + esc(c.escopo) + '</p>' + adicionais(c);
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
              APP.opcoesCategorias('Receita'),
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
          input('endereco', 'Endereço', 'text', c.local) +
          '<label>CNO da obra<input name="cno" maxlength="30"></label><label>CIB<input name="cib" maxlength="30"></label>' +
          '<label>Matrícula<input name="matricula"></label><label>Engenheiro responsável<input name="resp"></label>' +
          funcionario('jonathan', 'Jonathan · terraplanagem, telhado e entrega') +
          funcionario('carlos', 'Carlos · materiais e sobras') +
          '<a href="#/funcionarios">Cadastrar funcionários</a>',
        'Cadastrar obra de placas',
      )
    );
  }
  const fases = ['Planta', 'Orçamento', 'Contrato', 'Cadastro'];
  const fase = (c) => (c.rev ? c.fase : 'Planta');
  const filtro = (c) =>
    !c.obra
      ? 'Projetos'
      : c.historico.length === c.etapas.length
        ? 'Entregues'
        : c.parcelas.some((p) => p.saldo)
          ? 'Aguardando pagamento'
          : 'Em execução';
  const vinculo = (c) => APP.S.obras.find((o) => o.id === c.obra);
  const lista = () => APP.S.casas.filter((c) => !c.obra || vinculo(c));
  const link = (c) => '#/casas?id=' + c.id;
  const colunas = [...fases, 'Em execução', 'Aguardando pagamento', 'Entregues'];
  const filtros = ['Todos', 'Projetos', ...colunas.slice(4)];
  const proxima = ['Desenhar planta', 'Definir valor e escopo', 'Confirmar assinatura', 'Definir equipe e datas'];
  function cartao(c) {
    const o = vinculo(c), pos = fases.indexOf(fase(c)), i = c.historico?.length || 0;
    const pendente = c.parcelas.find(p => p.saldo);
    const acao = !o ? proxima[pos] : pendente ? 'Conferir pagamento' : c.etapas[i]?.[0] || 'Entrega concluída';
    const progresso = o ? i + ' de ' + c.etapas.length + ' etapas' : 'Preparação · ' + (pos + 1) + '/4';
    const detalhe = pendente ? (can('financeiro:ver') ? brl(pendente.saldo / 100) + ' a receber' : 'Pagamento pendente')
      : o ? 'Previsão · ' + dt(o.previsao) : c.rev ? 'Planta · rev. ' + c.rev : 'Nova planta';
    return `<article class="c70-ticket">
      <a href="${link(c)}" draggable="false">
        <strong>${esc(c.nome)}</strong><span class="c70-modalidade">${esc(c.modalidade)}</span><small>${esc(c.cliente || 'Projeto de placas')}</small>
        <span class="c70-meta${pendente ? ' espera' : ''}">${esc(detalhe)}</span>
        <span class="c70-status">${progresso}${o ? '<b>' + o.prog + '%</b>' : ''}</span>
        <span class="c70-track"><i style="width:${o ? o.prog : (pos+1)*25}%"></i></span>
        <span class="c70-action">${esc(acao)} <span aria-hidden="true">→</span></span>
      </a>
      ${can('*') ? `<button class="c70-remove" data-excluir="casas" data-registro="${esc(c.id)}" aria-label="Excluir ${esc(c.nome)}" title="Excluir projeto">🗑️</button>` : ''}
    </article>`;
  }
  function quadro(todos, filtroAtual, tipo) {
    const q = APP.state.q.trim().toLowerCase();
    const grupos = colunas.map(() => []);
    for (const c of todos) {
      if (tipo && c.modalidade !== tipo) continue;
      if (![c.nome, c.cliente, c.modalidade, vinculo(c)?.endereco].join(' ').toLowerCase().includes(q)) continue;
      grupos[colunas.indexOf(c.obra ? filtro(c) : fase(c))].push(c);
    }
    const visivel = (f, i) => f === 'Todos' || (f === 'Projetos' ? i < fases.length : colunas[i] === f);
    const total = f => grupos.reduce((n, cards, i) => n + (visivel(f,i) ? cards.length : 0), 0);
    const indices = colunas.map((_, i) => i).filter(i => visivel(filtroAtual, i));
    const coluna = i => `<section class="c70-lane lane-${i}" aria-label="${colunas[i]}">
      <header><h3>${colunas[i]}</h3><b>${grupos[i].length}</b></header>
      <div class="c70-stack">${grupos[i].map(cartao).join('') || '<p class="c70-empty">Sem projetos</p>'}</div>
    </section>`;
    return `<div class="c70-toolbar">
      <nav class="c70-tabs" aria-label="Filtrar obras">${filtros.map(f =>
        `<a href="#/casas?f=${encodeURIComponent(f)}${tipo?'&amp;tipo='+encodeURIComponent(tipo):''}" ${f === filtroAtual ? 'aria-current="page"' : ''}>${f} <b>${total(f)}</b></a>`).join('')}</nav>
      <select class="c70-tipo" aria-label="Filtrar por modalidade"><option value="">Todas as modalidades</option>${opcoesCasa(tipo)}</select>
      ${indices.length>1 ? `<select class="c70-jump" aria-label="Ir para etapa"><option value="">Ir para etapa</option>${indices.map(i=>`<option value="${i}">${colunas[i]} (${grupos[i].length})</option>`).join('')}</select>` : ''}
    </div>
    ${total(filtroAtual) ? '' : '<p class="empty">Nenhum projeto nesta seleção.</p>'}
    <div class="c70-board" role="region" aria-label="Kanban de Casas" tabindex="0">${indices.map(coluna).join('')}</div>`;
  }
  document.addEventListener('change', e => {
    if (e.target.matches('.c70-tipo')) {
      const params = new URLSearchParams(location.hash.split('?')[1]);
      if (e.target.value) params.set('tipo',e.target.value); else params.delete('tipo');
      location.hash = '#/casas' + (params.size ? '?' + params.toString() : '');
      return;
    }
    if (e.target.matches('.c70 [name=modalidade]')) {
      const campo = e.target.form.querySelector('[data-adicionais]');
      if (campo) campo.hidden = e.target.value !== APP.S.modalidadesCasa[1];
    }
    if (!e.target.matches('.c70-jump') || !e.target.value) return;
    const lane = document.querySelector('.c70-board .lane-' + Number(e.target.value));
    lane?.scrollIntoView({ block:'nearest', inline:'start' });
    e.target.value = '';
  });
  const barra = (p) => `<progress value="${p}" max="100" aria-label="Avanço da obra">${p}%</progress>`;
  const excluir = c => can('*') ? `<button class="btn red sm" data-excluir="casas" data-registro="${esc(c.id)}" aria-label="Excluir ${esc(c.nome)}">Excluir</button>` : '';
  const acesso = '<a class="btn ghost" href="#/casas">← Casas</a>';
  const desenho = (c) =>
    `<div class="c70-preview" data-previa="${c.obra || c.id}"></div><button class="btn ghost" data-planta="${c.obra || c.id}">${!c.rev ? 'Desenhar planta' : c.fase === 'Orçamento' ? 'Editar planta' : 'Consultar planta'} ↗</button>${c.rev ? `<button class="btn ghost" data-maquete-casa="${c.obra || c.id}">Explorar em 3D</button>` : ''}`;
  APP.hooks.push(async () => {
    const f = document.querySelector('form[data-fase="Orçamento"]');
    if (f) somar(f);
    const alvo = document.querySelector('[data-previa]');
    if (!alvo) return;
    try {
      const { p } = await API.get('/api/plantas/' + alvo.dataset.previa);
      if (!p?.walls.length) {
        alvo.textContent = 'A prévia aparecerá ao salvar o desenho.';
        return;
      }
      await APP.previaCasa(alvo, p);
    } catch {
      alvo.textContent = 'Prévia indisponível.';
    }
  });
  APP.casasInicio = () =>
    `<a id="casas70" class="card c70-gateway" href="#/casas"><strong>Casas</strong><span>70%, 70% com adicionais e 100% · ${lista().length} projetos e obras</span><b>Abrir painel →</b></a>`;
  APP.pages.casas = () => {
    const params = new URLSearchParams(location.hash.split('?')[1]),
      todos = lista(),
      c = todos.find((x) => x.id === params.get('id'));
    if (c?.obra) return APP.casaDetalhe(vinculo(c), c);
    if (c) {
      const pos = fases.indexOf(fase(c));
      return (
        APP.header(esc(c.nome), esc(c.modalidade) + ' · Preparação da obra', acesso + excluir(c)) +
        `<div class="casas c70"><ol class="c70-flow">${fases.map((s, i) => `<li class="${i === pos ? 'agora' : i < pos ? 'feito' : ''}">${i < pos ? '✓' : i + 1} · ${s}</li>`).join('')}</ol><div class="c70-grid"><section class="card"><small>Etapa ${pos + 1} de 4</small><h2>${['Desenhe a planta', 'Prepare a proposta', 'Registre a assinatura', 'Cadastre a obra'][pos]}</h2>${projeto(c)}</section><aside class="card">${desenho(c)}</aside></div></div>`
      );
    }
    const tipo = APP.S.modalidadesCasa.includes(params.get('tipo')) ? params.get('tipo') : '';
    const f = filtros.includes(params.get('f')) ? params.get('f') : 'Todos';
    return (
      APP.header(
        'Casas',
        'Obras de placas · Do primeiro desenho à entrega',
        '<a class="btn ghost" href="#/obras">Todas as obras</a>',
      ) +
      `<div class="casas c70">
    ${can('obras:criar') ? `<div class="card c70-start"><div><small>Novo projeto</small><h2>Comece pela planta</h2><p>Desenhe, prepare a proposta e registre o contrato.</p></div>${form(null, input('projeto', 'Nome do projeto') + modalidadeCasa(tipo), 'Criar planta')}</div>` : ''}
    ${quadro(todos,f,tipo)}</div>`
    );
  };
  APP.casaDetalhe = (o, c) => {
    const i = c.historico.length,
      atual = c.etapas[i],
      bloqueio = c.parcelas.some((p) => p.saldo);
    const nome = (id) => esc(APP.S.funcionarios.find((f) => f.id === id)?.nome || 'Funcionário indisponível');
    let acao = '';
    if (!atual)
      acao = `<h3>Obra entregue · ${dt(c.historico.at(-1).dia)}</h3><p>Custo final registrado · ${brl(c.custo.total)} (materiais ${brl(c.custo.material)} + contas ${brl(c.custo.contas)})</p><button class="btn ghost" data-act="docBaixar" data-id="${c.laudo}" data-v="Laudo assinado">Baixar laudo assinado</button>`;
    else if (bloqueio) acao = '<h3 class="down">Aguardando pagamento integral</h3><p>Etapa bloqueada · ' + atual[0] + '</p>';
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
    const grupos = [
      ['Terraplanagem', 0, 2],
      ['Materiais e entrega', 2, 5],
      ['Montagem e validação', 5, 8],
      ['Cobertura', 8, 11],
      ['Acabamento e entrega', 11, 15],
    ];
    const mapa = grupos
      .map(([titulo, a, b]) => {
        const atual = i >= a && i < b;
        return `<details ${atual ? 'open' : ''}><summary>${titulo} <small>${Math.max(0, Math.min(b, i) - a)}/${b - a}</small></summary>${c.etapas
          .slice(a, b)
          .map(([t, k], n) => {
            const j = n + a,
              h = c.historico[j],
              id = h?.responsavel || c[k],
              estado = h ? 'Concluída' : i === j ? (bloqueio ? 'Pagamento pendente' : 'Atual') : 'A seguir';
            return `<div class="c70-step ${h ? 'feito' : i === j ? 'agora' : ''}"><b>${h ? '✓' : j + 1}</b><div><strong>${t}</strong><small>${[id && nome(id), h && dt(h.dia), j < 2 && c.agenda && 'Agendado para ' + dt(c.agenda)].filter(Boolean).join(' · ')}</small>${h?.obs ? `<p>${esc(h.obs)}</p>` : ''}</div><small>${estado}</small></div>`;
          })
          .join('')}</details>`;
      })
      .join('');
    const saldo = c.parcelas.find((p) => p.saldo);
    const proximas = ['Entrada · 50%', 'Início da montagem · 25%', 'Ponto de telhado · 25%'];
    return (
      APP.header(esc(o.nome), esc(c.modalidade) + ' · ' + esc(c.cliente), acesso + excluir(c)) +
      `<div class="casas c70">
    <div class="card c70-progress"><div><strong>${o.prog}%</strong><span>${i} de ${c.etapas.length} etapas concluídas</span></div>${barra(o.prog)}<span>Previsão · ${dt(o.previsao)}</span></div>
    <div class="c70-grid"><div><section class="card c70-now"><small>${atual ? 'Próxima ação' : 'Encerramento'}</small>${acao}${saldo?.id ? `<a class="btn ghost" href="#parcelas" data-fin>Ver saldo de ${brl(saldo.saldo / 100)} ↓</a>` : ''}</section>
    <section class="card c70-map"><h2>Mapa da obra</h2>${adicionais(c)}${mapa}</section></div>
    <aside><section class="card" id="parcelas"><small>Contrato · ${brl(c.total / 100)}</small><h2>Recebimentos</h2>${parcelas(c)}${proximas
      .slice(c.parcelas.length)
      .map((k) => `<div class="li"><b>${k}</b><small>A gerar</small></div>`)
      .join('')}</section>
    <section class="card"><h2>Planta e dados</h2>${exportar(c)}${can('financeiro:ver') && can('andamento:ver') ? exportar(c, 'relatorio') : ''}<p>${esc(o.endereco)}</p>${desenho(c)}<p>${esc(c.contrato)} · ${esc(c.escopo)}</p><small>Custos registrados · ${brl(o.gasto)}</small></section></aside></div></div>`
    );
  };
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-fin]')) {
      e.preventDefault();
      document.getElementById('parcelas').scrollIntoView({ block: 'center' });
    }
  });
  document.addEventListener('submit', async (e) => {
    const f = e.target;
    if (!f.matches('form[data-casa]')) return;
    e.preventDefault();
    const { casa, fase, indice, rev } = f.dataset,
      b = Object.fromEntries(new FormData(f));
    const btn = f.querySelector('[type=submit]');
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      if (!casa) b.nome = b.projeto;
      if (b.revisar) b.revisar = true;
      if (fase === 'Orçamento')
        b.itens = [...f.querySelectorAll('.c70-item')].map((r) => ({
          nome: r.children[0].value,
          valor: APP.parseMoney(r.children[1].value),
        }));
      if (b.valor) b.valor = APP.parseMoney(b.valor);
      if (
        fase === 'Contrato' &&
        !b.revisar &&
        !confirm('A assinatura já foi realizada? A confirmação gera a cobrança de 50% e encerra as revisões da proposta.')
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
      window.scrollTo(0, 0);
      if (!casa) {
        location.hash = '#/casas?id=' + r.id;
        await APP.planta(r.id);
      }
      if (r.obra && fase === 'Cadastro') location.hash = '#/casas?id=' + casa;
    } catch (err) {
      APP.falha(err);
    } finally {
      btn.disabled = false;
    }
  });
})();
