(() => {
  'use strict';
  const { esc, can, brl, dt, modal, toast, falha, ACT, $ } = APP;
  const base = '/api/fiscal/recebidas';
  const hora = (v) =>
    v ? new Date(v).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'Ainda não realizada';
  const ambiente = (a) => (a === 'PRODUCAO' ? 'Produção' : 'Homologação');
  const nome = (t) => (t === 'NFE' ? 'NF-e' : 'NFS-e');
  const cnpj = (n) => esc(n?.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5'));
  const st = { tipo: '', pagina: 1, busca: '' };
  const botaoA1 = '<button class="btn" data-act="tab" data-k="fiscal" data-v="Certificado A1">Configurar A1</button>';
  const importador = (canImportar) => (canImportar ? '<button class="btn ghost" data-act="rxArquivo">Importar XML</button>' : '');
  const filtros = {};
  const opcoes = (lista, atual) =>
    lista.map(([v, t]) => `<option value="${esc(v)}" ${atual === v ? 'selected' : ''}>${esc(t)}</option>`).join('');
  function pesquisa() {
    const campo = (key, label, type = 'text', def = '') =>
      `<label>${label}<input type="${type}" name="${key}" value="${esc(filtros[key] || def)}"></label>`;
    return `<form class="form rx-filtros">
      ${campo('fornecedor', 'Nome ou razão social')}${campo('documento', 'CPF ou CNPJ')}${campo('numero', 'Nº da nota')}
      <label>Processamento<select name="pendente">${opcoes(
        [
          ['', 'Todos'],
          ['sim', 'Pendentes'],
          ['contas', 'Sem contas a pagar'],
          ['estoque', 'Sem entrada no estoque'],
        ],
        filtros.pendente,
      )}</select></label>
      <label>Emissão<select name="periodo">${opcoes(
        [
          ['', 'Todas as datas'],
          ['dia', 'Dia'],
          ['semana', 'Semana'],
          ['mes', 'Mês'],
          ['ano', 'Ano'],
          ['intervalo', 'Intervalo'],
        ],
        filtros.periodo,
      )}</select></label>
      <div class="rx-ref">${campo('referencia', 'Data de referência', 'date', APP.todayISO())}</div>
      <div class="rx-periodo">${campo('de', 'De', 'date')}${campo('ate', 'Até', 'date')}</div>
      <div class="acts"><button class="btn" type="submit">Pesquisar</button><button type="button" class="btn ghost" data-act="rxLimpar">Limpar</button></div>
    </form>`;
  }
  function intervalo() {
    const { periodo, referencia: r } = filtros;
    if (periodo === 'intervalo') return { de: filtros.de, ate: filtros.ate };
    if (!periodo) return { de: '', ate: '' };
    const data = new Date(r + 'T12:00:00Z'),
      ano = r.slice(0, 4),
      mes = r.slice(0, 7);
    if (periodo === 'ano') return { de: ano + '-01-01', ate: ano + '-12-31' };
    if (periodo === 'mes')
      return {
        de: mes + '-01',
        ate: new Date(Date.UTC(data.getUTCFullYear(), data.getUTCMonth() + 1, 0)).toISOString().slice(0, 10),
      };
    if (periodo === 'semana') {
      const de = APP.addDays(r, -((data.getUTCDay() + 6) % 7));
      return { de, ate: APP.addDays(de, 6) };
    }
    return { de: r, ate: r };
  }
  document.addEventListener('submit', (e) => {
    if (!e.target.matches('.rx-filtros')) return;
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    if (f.periodo === 'intervalo' ? !f.de || !f.ate || f.ate < f.de : f.periodo && !f.referencia)
      return toast('Confira as datas de emissão.', 'erro');
    if (f.documento && !/\d/.test(f.documento)) return toast('Informe o CPF ou CNPJ.', 'erro');
    Object.assign(filtros, f);
    st.pagina = 1;
    APP.render();
  });
  ACT.rxLimpar = () => {
    for (const k of Object.keys(filtros)) delete filtros[k];
    st.tipo = '';
    st.pagina = 1;
    APP.state.q = '';
    $('#q').value = '';
    APP.render();
  };
  const temPdf = (d) => d.tipo === 'NFE' && !d.resumo;
  const baixarPdf = (id, chave) => API.baixar(base + '/' + id + '/pdf', 'DANFE-' + chave + '.pdf').catch(falha);
  ACT.rxPdf = (id, btn) => baixarPdf(id, btn.dataset.chave);
  function linha(d) {
    const selo = (texto, cor = '') => `<span class="rx-selo ${cor}">${esc(texto)}</span>`;
    const lancado = (v) => selo(v ? 'Lançado' : 'Não lançado', v ? 'ok' : '');
    return `<article class="rx-nota">
      <div><button class="rx-link" data-act="rxDetalhes" data-id="${esc(d.id)}">${nome(d.tipo)} ${esc(d.numero)}</button>
      <small>${dt(d.emissao)} · ${esc(d.origem)}</small>
      ${temPdf(d) ? `<button class="rx-link" data-act="rxPdf" data-id="${esc(d.id)}" data-chave="${esc(d.chave)}" aria-label="Baixar PDF da NF-e ${esc(d.numero)}">Baixar PDF</button>` : ''}</div>
      <div><b>${esc(d.fornecedor)}</b><small>${cnpj(d.documento)}</small></div>
      <b>${brl(d.valorC / 100)}</b>
      <div><small>Contas a pagar</small>${lancado(d.contas)}</div>
      <div><small>Pagamento</small>${selo(d.pagamento, d.pagamento === 'Pago' ? 'ok' : d.pagamento === 'Parcialmente pago' ? 'parcial' : '')}</div>
      <div><small>Estoque</small>${d.tipo === 'NFSE' ? selo(d.estoque) : lancado(d.entrada)}${d.devolvida ? '<small>Com devolução</small>' : ''}</div>
      <div><small>Situação da nota</small>${selo(d.processamento, d.processamento === 'Completa' ? 'ok' : 'parcial')}
      ${!d.ok ? '<small>' + esc(d.situacao !== 'Recebida' ? d.situacao : d.resumo ? 'Aguardando XML' : ambiente(d.ambiente)) + '</small>' : ''}</div>
      <button class="btn ghost rx-mais" data-act="rxMenu" aria-label="Mais ações da nota ${esc(d.numero)}" title="Mais ações" data-id="${esc(d.id)}">•••</button>
    </article>`;
  }
  ACT.rxAuto = (cnpj, b) => {
    const ativo = b.dataset.ativo !== '1';
    APP.confirmBox(
      ativo
        ? 'Gerar contas a pagar nas próximas consultas à SEFAZ para este CNPJ? Só entram NF-e completas com duplicatas que somem o valor total, usando a categoria padrão do fornecedor ou, se não houver, a de compras. Nenhum pagamento será feito.'
        : 'Desativar a geração automática de contas para novas NF-e?',
      async () => {
        try {
          await API.put(base + '/contas-auto', { ativo, cnpj });
          await APP.feito('Preferência atualizada.');
        } catch (e) {
          falha(e);
        }
      },
      ativo ? 'Ativar' : 'Desativar',
      false,
    );
  };
  let linhas = [],
    despertar;
  APP.recebidas = async () => {
    if (st.busca !== APP.state.q) {
      st.busca = APP.state.q;
      st.pagina = 1;
    }
    const [c, r] = await Promise.all([
      API.get(base + '/estado'),
      API.get(base, {
        ...st,
        ...filtros,
        ...intervalo(),
        tipo: st.tipo === 'resumo' ? '' : st.tipo,
        resumo: st.tipo === 'resumo' ? 1 : 0,
      }),
    ]);
    linhas = r.itens;
    st.pagina = r.pagina;
    const valido = c.ativo && new Date(c.validade) > new Date(),
      importar = can('fiscal:importar');
    clearTimeout(despertar);
    const proxima = c.filas
      .map((f) => Date.parse(f.proxima))
      .filter((v) => v > Date.now())
      .sort((a, b) => a - b)[0];
    if (proxima && valido)
      despertar = setTimeout(
        () => {
          if ($('.rx-fonte') && !APP.modalAberto()) APP.render();
          else if ($('.rx-fonte'))
            despertar = setTimeout(() => {
              if ($('.rx-fonte')) APP.render();
            }, 10000);
        },
        Math.min(86400000, proxima - Date.now() + 1000),
      );
    const fonte = (tipo, titulo, desc) => {
      const fila = c.filas.find((f) => f.tipo === tipo);
      const espera = fila?.proxima && new Date(fila.proxima) > new Date();
      return `<section class="card rx-fonte"><div class="rx-top"><h3>${titulo}</h3><span class="pill c-blue">${nome(tipo)}</span></div>
        <p class="mut sm">${desc}</p>
        <div class="rx-info"><span>Última consulta</span><b>${hora(fila?.ultima)}</b></div>
        ${fila ? `<div class="rx-info"><span>Último NSU</span><b>${esc(fila.nsu)}</b></div><p class="sm">${esc(fila.aviso)}</p>` : ''}
        ${importar ? `<button class="btn ghost" data-act="rxConsultar" data-id="${tipo}" ${!valido || espera ? 'disabled' : ''}>${espera ? 'Disponível em ' + hora(fila.proxima) : 'Buscar ' + nome(tipo)}</button>` : ''}</section>`;
    };
    const pags = Math.ceil(r.total / 25);
    return `<div class="rx">
      <section class="card rx-top"><div><h3>${valido ? cnpj(c.cnpj) : c.ativo ? 'Certificado vencido' : 'Configure o certificado digital'}</h3>
        <p class="sm mut">${
          valido
            ? esc(c.uf) + ' · ' + ambiente(c.ambiente) + ' · Consulta ' + (c.automatico ? 'automática' : 'manual')
            : 'Use o certificado A1 da empresa para consultar as notas destinadas ao CNPJ.'
        }</p></div>
        ${!valido && can('fiscal:config') ? botaoA1 : ''}</section>
      <details class="rx-consultas"><summary>Consultas à SEFAZ e ao ADN</summary><div class="rx-fontes">${fonte('NFE', 'SEFAZ', 'Notas de produtos e materiais')}${fonte('NFSE', 'ADN nacional', 'Serviços informados pelas prefeituras integradas')}</div></details>
      <section class="card"><div class="rx-top"><h3>Notas recebidas · ${r.total}</h3><div class="acts">${valido && importar && can('fiscal:config') && can('financeiro:criar') ? `<button class="btn ghost" data-act="rxAuto" data-ativo="${c.contasAuto ? 1 : 0}" data-id="${esc(c.cnpj)}">Contas automáticas · ${c.contasAuto ? 'Ativas' : 'Desativadas'}</button>` : ''}${importador(importar && c.cnpj)}</div></div>
        ${pesquisa()}
        <div class="chips">${[
          ['', 'Todas'],
          ['NFE', 'NF-e'],
          ['NFSE', 'NFS-e'],
          ['resumo', 'Aguardando XML'],
        ]
          .map(([k, t]) => `<button class="chip ${k === st.tipo ? 'on' : ''}" data-act="rxFiltro" data-id="${k}">${t}</button>`)
          .join('')}</div>
        ${
          linhas.length
            ? linhas.map(linha).join('')
            : `<p class="empty">${st.tipo || st.busca || filtros.periodo !== undefined ? 'Nenhuma nota encontrada com estes filtros.' : 'As notas destinadas à empresa aparecerão aqui após a primeira importação.'}</p>`
        }
        ${pags > 1 ? `<div class="pager"><button class="btn ghost" data-act="rxPag" data-id="-1" ${r.pagina === 1 ? 'disabled' : ''}>Anterior</button>${r.pagina} de ${pags}<button class="btn ghost" data-act="rxPag" data-id="1" ${r.pagina >= pags ? 'disabled' : ''}>Próxima</button></div>` : ''}
      </section></div>`;
  };
  ACT.rxPag = (id) => {
    st.pagina += Number(id);
    APP.render();
  };
  ACT.rxFiltro = (id) => {
    st.tipo = id || '';
    st.pagina = 1;
    APP.render();
  };
  const quantidade = (v) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 6 });
  function parcelas(d) {
    const l = d.lancamentos.length ? d.lancamentos : d.parcelas;
    return (
      `<h3>${l.length} parcela(s) · ${brl(d.valorC / 100)}</h3>` +
      (l.length
        ? l
            .map(
              (p, i) =>
                `<div class="rx-info"><span>Parcela ${esc(p.numero || String(i + 1))} · ${p.vencimento ? dt(p.vencimento) : 'Sem vencimento'}</span><b>${brl(p.valorC / 100)}${p.pagoC != null ? ' · Pago ' + brl(p.pagoC / 100) : ''}</b></div>`,
            )
            .join('')
        : '<p class="mut">O XML não informa duplicatas.</p>')
    );
  }
  const produto = (p) =>
    `<div><b>${esc(p.codigo)} ${esc(p.nome)}</b><small>${quantidade(p.qtd)} ${esc(p.unidade)} × R$ ${quantidade(p.unitario)} · Líquido ${brl(p.totalC / 100)}</small></div>`;
  function tabelaProdutos(produtos) {
    if (!produtos.length) return '';
    const moeda = (v) => (v == null ? '—' : brl(v / 100));
    const unitario = (p) =>
      p.unitarioXml && Number.isFinite(p.unitario)
        ? p.unitario.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 10 })
        : '—';
    return `<section class="rx-produtos"><h3>Produtos da nota · ${produtos.length} ${produtos.length === 1 ? 'item' : 'itens'}</h3>
      <div class="rx-linha rx-titulos" aria-hidden="true"><span>Descrição</span><span>NCM</span><span>Quantidade</span><span>Valor unitário</span><span>Total do item</span></div>
      ${produtos
        .map(
          (p) => `<article class="rx-linha">
        <div><strong>${esc(p.nome)}</strong>${p.codigo ? `<small>Cód. ${esc(p.codigo)}</small>` : ''}</div>
        <div><span>NCM</span>${esc(p.ncm || '—')}</div>
        <div><span>Quantidade</span>${quantidade(p.qtd)} ${esc(p.unidade)}</div>
        <div><span>Valor unitário</span>${unitario(p)}</div>
        <div><span>Total do item</span><b>${moeda(p.brutoC)}</b>${p.descontoC ? `<small>Desconto ${moeda(p.descontoC)}</small><small>Líquido ${moeda(p.totalC)}</small>` : ''}</div>
      </article>`,
        )
        .join('')}</section>`;
  }
  function resumo(d) {
    return `<div class="rx-resumo">${tabelaProdutos(d.produtos)}${parcelas(d)}
    ${d.movs.length ? '<h3>Movimentações de estoque</h3>' + d.movs.map((x) => `<div class="rx-info"><div>${esc(x.tipo)} · ${dt(x.data)} · ${esc(x.nome)} ${x.estornada ? '(estornada)' : ''}<small>${esc(x.loteDevolucao || x.id)} · ${esc(x.motivo)}</small></div><b>${quantidade(x.qtd)} ${esc(x.unidade)} × ${brl(x.custoUnitC / 100)}</b></div>`).join('') : ''}</div>`;
  }
  const rotulo = {
    pdf: 'Baixar PDF (DANFE)',
    detalhes: 'Consultar detalhes da nota fiscal',
    contas: 'Lançar contas a pagar',
    'estornar-contas': 'Estornar contas a pagar',
    entrada: 'Lançar entrada no estoque',
    'estornar-entrada': 'Estornar movimentação de estoque',
    devolver: 'Gerar devolução de mercadorias',
    'estornar-devolucao': 'Estornar devolução',
  };
  const cab = (d) => nome(d.tipo) + ' ' + esc(d.numero) + ' · ' + brl(d.valorC / 100);
  ACT.rxMenu = (id) => abrir(id, 'menu').catch(falha);
  async function abrir(id, acao) {
    const d = await API.get(base + '/' + id + '/detalhes');
    if (acao === 'detalhes') return mostrar(d);
    const itens = d.produtos.length > 0,
      habil = d.ok && !d.bloqueada;
    const lista = [
      ['detalhes', true, true],
      ['pdf', d.tipo === 'NFE', temPdf(d)],
      ['contas', can('financeiro:criar'), habil && !d.contas],
      ['estornar-contas', can('financeiro:estornar'), d.contas],
      ['entrada', can('estoque:criar'), habil && itens && !d.entrada],
      ['estornar-entrada', can('estoque:estornar'), d.entrada && !d.devolvida],
      ['devolver', can('estoque:editar'), habil && d.entrada && d.produtos.some((p) => p.disponivel > 0)],
      ['estornar-devolucao', can('estoque:estornar') && d.devolvida, true],
    ];
    const aviso = !habil
      ? 'Lançamentos indisponíveis. Confira a situação e o XML completo da nota.'
      : d.tipo === 'NFSE'
        ? 'Notas de serviço não movimentam estoque.'
        : !itens
          ? 'Não há produtos no XML.'
          : d.devolvida
            ? 'Para estornar a entrada, estorne as devoluções primeiro.'
            : '';
    modal(
      cab(d),
      `<p>${esc(d.fornecedor)}</p><div class="rx-menu">${lista
        .filter((x) => x[1])
        .map(([k, , ok]) => `<button class="btn ghost" data-rx="${k}" ${ok ? '' : 'disabled'}>${rotulo[k]}</button>`)
        .join('')}</div><p class="mut sm">${aviso}</p>`,
    );
    $('.rx-menu').onclick = (e) => {
      const k = e.target.closest('button')?.dataset.rx;
      if (!k) return;
      if (k === 'pdf') return baixarPdf(id, d.chave);
      if (k === 'detalhes') return mostrar(d);
      operar(d, k);
    };
  }
  function operar(d, k) {
    const post = async (body) => {
      const resultado = await API.post(base + '/' + d.id + '/' + k, { ...body, revisao: d.revisao, importada: d.importada });
      await APP.feito(k === 'devolver' ? 'Devolução registrada no estoque.' : 'Operação concluída.');
      if (resultado.lote) await abrir(d.id, 'detalhes');
    };
    if (k === 'estornar-entrada' || k === 'estornar-contas')
      return APP.pedirMotivo(
        rotulo[k],
        cab(d) +
          (k === 'estornar-contas'
            ? '. Todas as parcelas serão canceladas. Estorne antes as baixas no Financeiro.'
            : '. Todos os itens serão retirados do estoque.'),
        (motivo) => post({ motivo }).catch(falha),
        'Estornar',
      );
    const motivo = '<label class="full">Motivo<input name="motivo" required minlength="3" maxlength="300"></label>';
    let corpo = `<p class="full">${cab(d)} · ${esc(d.fornecedor)}</p>`;
    if (k === 'contas') {
      const cats = [
        { id: d.tipo === 'NFE' ? 'cat_estoque' : 'cat_outrasdsp', nome: 'Padrão da nota fiscal' },
        ...APP.opcoesCategorias('Despesa'),
      ];
      corpo += `<div class="full rx-resumo">${parcelas(d)}</div>
        <label>Categoria de despesa${APP.sel('catId', APP.opsNome(cats), d.categoriaPadraoId || (d.tipo === 'NFE' ? 'cat_estoque' : 'cat_outrasdsp'))}</label>
        ${APP.campoDestino()}
        ${!d.parcelas.length ? '<label>Vencimento da parcela única<input type="date" name="vencimento" required></label>' : ''}`;
    }
    if (k === 'entrada') {
      const opts = APP.S.materiais.map((m) => [m.id, m.nome + ' · ' + m.un]);
      corpo +=
        '<p class="full mut sm">Confira as unidades antes de lançar. Cada entrada usa a quantidade do XML e o valor do produto após desconto, com custo unitário arredondado em centavos.</p>';
      for (const p of d.produtos) {
        const match = APP.S.materiais.find(
          (m) => m.nome.toLowerCase() === p.nome.toLowerCase() && m.un.toLowerCase() === p.unidade.toLowerCase(),
        );
        corpo += `<div class="full rx-item">${produto(p)}<label>Material no estoque<select name="mat" required><option value="">Vincular material…</option>${opcoes(opts, match?.id)}</select></label></div>`;
      }
    }
    if (k === 'devolver') {
      corpo += '<p class="full mut">A devolução registra a saída do estoque. Não emite NF-e nem altera as contas a pagar.</p>';
      for (const p of d.produtos)
        corpo += `<div class="full rx-item">${produto(p)}<label>Devolver até ${quantidade(p.disponivel)}<input name="qtd" type="number" step="0.001" min="0" max="${p.disponivel}" value="0" required></label></div>`;
      corpo += motivo;
    }
    if (k === 'estornar-devolucao') {
      const lotes = [...new Set(d.movs.filter((x) => x.loteDevolucao && !x.estornada).map((x) => x.loteDevolucao))];
      corpo +=
        `<label class="full">Devolução<select name="lote">${opcoes(
          lotes.map((l) => [
            l,
            l +
              ' · ' +
              d.movs
                .filter((m) => m.loteDevolucao === l)
                .map((m) => m.nome + ' × ' + m.qtd)
                .join(', '),
          ]),
        )}</select></label>` + motivo;
    }
    APP.dialogo(
      rotulo[k],
      corpo,
      k === 'devolver' ? 'Confirmar saída' : 'Confirmar',
      async (form) => {
        if (!form.reportValidity()) return;
        const f = new FormData(form);
        try {
          await post({
            catId: f.get('catId'),
            destinoId: f.get('destinoId') || null,
            vencimento: f.get('vencimento'),
            motivo: f.get('motivo'),
            lote: f.get('lote'),
            materiais: f.getAll('mat'),
            quantidades: f.getAll('qtd').map(Number),
          });
        } catch (e) {
          falha(e);
        }
      },
      true,
    );
  }
  document.addEventListener('click', (e) => {
    const nota = e.target.closest('.rx-nota');
    if (nota && !e.target.closest('button,a') && !window.getSelection()?.toString())
      nota.querySelector('[data-act=rxDetalhes]').click();
  });
  ACT.rxDetalhes = (id) => abrir(id, 'detalhes').catch(falha);
  function mostrar(d) {
    const id = d.id;
    const campos = [
      ['Fornecedor', d.fornecedor],
      ['CPF ou CNPJ', d.documento],
      ['Emissão', dt(d.emissao)],
      ['Valor', brl(d.valorC / 100)],
      ['Situação', d.situacao],
      ['CNPJ da consulta', d.cnpj],
      ['Origem', d.origem + ' · ' + ambiente(d.ambiente)],
      ['Importação', hora(d.importada)],
      ['NSU', d.nsu || '—'],
      ['Chave de acesso', d.chave],
    ];
    const grade = (lista) =>
      `<div class="fx-kvs rx-dados">${lista.map(([k, v]) => `<div class="fx-kv"><span>${k}</span>${esc(v)}</div>`).join('')}</div>`;
    modal(
      nome(d.tipo) + ' ' + esc(d.numero),
      `${grade(campos.slice(0, 5))}
      <details class="rx-origem"><summary>Chave de acesso e dados da importação</summary>${grade(campos.slice(5))}</details>
      ${d.resumo ? '<p>A SEFAZ enviou o resumo. O XML completo poderá chegar em outra consulta ou ser importado pelo arquivo do fornecedor. Nenhuma manifestação foi enviada.</p>' : ''}
      ${resumo(d)}
      ${d.origem === 'XML' ? '<p>Arquivo fornecido manualmente. A autorização e a assinatura não foram verificadas.</p>' : ''}`,
      `<button class="btn ghost" data-close>Fechar</button><button class="btn" id="rxDownload">${d.resumo ? 'Baixar resumo' : 'Baixar XML'}</button>${temPdf(d) ? '<button class="btn" id="rxPdf">Baixar PDF (DANFE)</button>' : ''}`,
      true,
    );
    for (const lote of new Set(d.movs.map((x) => x.loteDevolucao).filter(Boolean))) {
      const btn = document.createElement('button');
      btn.className = 'btn ghost';
      btn.textContent = 'PDF de devolução · ' + lote;
      btn.onclick = () => API.baixar(base + '/' + id + '/devolucao/' + lote, lote + '.pdf').catch(falha);
      $('.rx-resumo').append(btn);
    }
    if (temPdf(d)) $('#rxPdf').onclick = () => baixarPdf(id, d.chave);
    $('#rxDownload').onclick = () =>
      API.baixar(base + '/' + id + '/xml', (d.resumo ? 'resumo-' : '') + d.chave + '.xml').catch(falha);
  }
  ACT.rxConsultar = async (tipo, b) => {
    b.disabled = true;
    b.textContent = 'Consultando…';
    try {
      const r = await API.post(base + '/consultar/' + tipo);
      toast(r.aviso + ' Notas novas ou atualizadas: ' + r.alteradas + '.');
    } catch (e) {
      falha(e);
    } finally {
      APP.render();
    }
  };
  ACT.rxArquivo = () => {
    const form = APP.dialogo(
      'Importar XML',
      '<label class="full rx-upload"><span class="rx-pick">Selecionar XML</span><strong id="rxNome">NF-e ou NFS-e nacional</strong><input type="file" name="xml" accept=".xml" required></label><p class="mut full sm">Use o XML completo do fornecedor, com até 5 MB. O sistema cadastra o emitente pelo CPF ou CNPJ e completa os campos vazios. A importação manual não verifica a assinatura digital.</p>' +
        (can('financeiro:criar')
          ? '<label class="full rx-auto"><input type="checkbox" name="auto"><span>Gerar contas a pagar<small>Usar as duplicatas da NF-e e a categoria do fornecedor ou o padrão de compras. Sem parcelas válidas, a nota fica pendente.</small></span></label>'
          : ''),
      'Importar',
      async (f) => {
        const file = f.xml.files[0];
        if (!file || file.size > 5 * 1024 * 1024) throw Error('Selecione um XML de até 5 MB.');
        const r = await API.upload(base + '/xml', { auto: f.auto?.checked ? 1 : 0 }, file, 'application/xml');
        await APP.feito(
          r.alteradas
            ? r.parcelas
              ? `XML importado · ${r.parcelas} parcela(s) lançada(s).`
              : f.auto?.checked
                ? 'XML importado. Confira as parcelas pendentes.'
                : 'XML importado.'
            : 'Esta nota já consta na lista.',
        );
      },
    );
    form.xml.onchange = () => {
      $('#rxNome').textContent = form.xml.files[0]?.name || 'NF-e ou NFS-e nacional';
    };
  };
  APP.certificadoFiscal = async () => {
    const c = await API.get(base + '/estado');
    return `<div class="fx-cfg"><section class="card fx-card"><h3>Certificado de consulta · A1</h3>
      <p>${c.ativo ? esc(c.titular) + ' · ' + (new Date(c.validade) <= new Date() ? 'Vencido' : 'Válido até') + ' ' + hora(c.validade) : 'Nenhum certificado cadastrado para receber notas.'}</p>
      <p class="mut sm">O A1 autentica as consultas à SEFAZ e ao ADN. A chave privada fica cifrada no servidor. A senha é usada apenas para abrir o arquivo.</p>
      <p class="mut sm">A emissão pelo ID Fiscal continua independente, na aba Configuração.</p>
      <div class="acts"><button class="btn" data-act="rxEditar">${c.ativo ? 'Alterar configuração ou substituir A1' : 'Cadastrar certificado'}</button>
        ${c.ativo ? '<button class="btn ghost" data-act="rxRemover">Remover certificado</button>' : ''}</div></section>
      <section class="card fx-card"><h3>Consulta de documentos</h3>
      <p>${cnpj(c.cnpj) || 'CNPJ não configurado'} · ${esc(c.uf)} · ${ambiente(c.ambiente)} · ${c.automatico ? 'Automática' : 'Manual'}</p>
      <p class="sm mut">A busca retoma o último NSU do CNPJ. O intervalo é de 62 minutos com a fila em dia, 65 minutos após falhas e 1 minuto se ainda houver lotes. A trava também vale para buscas manuais. A busca não envia ciência nem confirmação de operação.</p></section></div>`;
  };
  ACT.rxEditar = async () => {
    try {
      const c = await API.get(base + '/estado');
      const form = APP.dialogo(
        'Certificado digital A1',
        `<label>CNPJ da empresa<input name="cnpj" value="${esc(c.cnpj)}" maxlength="18" inputmode="numeric"></label>
        <label>UF da empresa${APP.sel('uf', [{ v: '', l: 'Selecione' }, ...c.ufs.map((v) => ({ v, l: v }))], c.uf)}</label>
        <label class="full">Arquivo do certificado
          <span class="rx-upload">
            <input type="file" name="arquivo" accept=".pfx,.p12" aria-label="Selecionar certificado A1">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></svg>
            <span><strong aria-live="polite">${c.ativo ? 'Manter certificado atual' : 'Selecione o certificado'}</strong><small>PFX ou P12 · até 250 KB</small></span>
            <span class="rx-pick">${c.ativo ? 'Substituir' : 'Selecionar'}</span>
          </span>
        </label>
        <label class="full">Senha do certificado<input name="senha" type="password" autocomplete="new-password" placeholder="${c.ativo ? 'Somente para um novo arquivo' : 'Digite a senha do arquivo'}"></label>
        <label class="full rx-auto">
          <span><strong>Consulta automática</strong><small>NF-e e NFS-e em produção. Com a fila em dia, a próxima busca é liberada após 62 minutos.</small></span>
          <input type="checkbox" role="switch" name="automatico" ${c.automatico ? 'checked' : ''} aria-label="Consulta automática">
        </label>`,
        'Salvar configuração',
        async (f) => {
          const file = f.arquivo.files[0],
            dados = { cnpj: f.cnpj.value, uf: f.uf.value, automatico: f.automatico.checked };
          if (file) {
            if (!file.size || file.size > 250000) throw Error('Selecione um certificado de até 250 KB.');
            dados.arquivo = await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result.split(',')[1]);
              reader.onerror = () => reject(Error('Erro ao ler o certificado.'));
              reader.readAsDataURL(file);
            });
            dados.senha = f.senha.value;
          }
          if (
            (!c.automatico || file || c.cnpj !== dados.cnpj) &&
            dados.automatico &&
            !confirm('Ativar consultas automáticas de documentos reais para o CNPJ ' + dados.cnpj + '?')
          )
            return;
          await API.put(base + '/certificado', dados);
          APP.state.tab.fiscal = 'Recebidas';
          await APP.feito('Configuração de consulta salva.');
        },
      );
      const area = form.querySelector('.rx-upload');
      const titulo = area.querySelector('strong'),
        acao = area.querySelector('.rx-pick');
      const inicial = titulo.textContent,
        rotulo = acao.textContent;
      form.arquivo.onchange = () => {
        const file = form.arquivo.files[0];
        titulo.textContent = file?.name || inicial;
        titulo.title = titulo.textContent;
        area.classList.toggle('selecionado', !!file);
        acao.textContent = file ? 'Trocar' : rotulo;
      };
    } catch (e) {
      falha(e);
    }
  };
  ACT.rxRemover = () =>
    APP.confirmBox(
      'Remover o A1 de consulta? As notas importadas serão mantidas e a busca automática será desligada.',
      async () => {
        try {
          await API.del(base + '/certificado');
          APP.render();
          toast('Certificado removido.');
        } catch (e) {
          falha(e);
        }
      },
      'Remover',
    );
})();
