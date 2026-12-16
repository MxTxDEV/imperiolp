(() => {
  'use strict';
  const { esc, can, brl, dt, modal, toast, falha, ACT, $ } = APP;
  const base = '/api/fiscal/recebidas';
  const hora = (v) => (v ? new Date(v).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'Ainda não realizada');
  const ambiente = (a) => (a === 'PRODUCAO' ? 'Produção' : 'Homologação');
  const nome = (t) => (t === 'NFE' ? 'NF-e' : 'NFS-e');
  const cnpj = (n) => esc(n?.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5'));
  const st = { tipo: '', pagina: 1, busca: '' };
  const botaoA1 = '<button class="btn" data-act="tab" data-k="fiscal" data-v="Certificado A1">Configurar A1</button>';
  const importador = (canImportar) => (canImportar ? '<button class="btn ghost" data-act="rxArquivo">Importar XML</button>' : '');
  let linhas = [],
    despertar;
  APP.recebidas = async () => {
    if (st.busca !== APP.state.q) {
      st.busca = APP.state.q;
      st.pagina = 1;
    }
    const [c, r] = await Promise.all([
      API.get(base + '/estado'),
      API.get(base, { ...st, tipo: st.tipo === 'resumo' ? '' : st.tipo, resumo: st.tipo === 'resumo' ? 1 : 0 }),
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
      <div class="rx-fontes">${fonte('NFE', 'SEFAZ', 'Notas de produtos e materiais')}${fonte('NFSE', 'ADN nacional', 'Serviços informados pelas prefeituras integradas')}</div>
      <section class="card"><div class="rx-top"><h3>Notas recebidas · ${r.total}</h3>${importador(importar && c.cnpj)}</div>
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
            ? `<div class="tw"><table><thead><tr><th>Emissão</th><th>Nota</th><th>Fornecedor</th><th>Valor</th><th>Situação</th><th>Origem</th><th></th></tr></thead>
          <tbody>${linhas
            .map(
              (
                d,
              ) => `<tr><td>${dt(d.emissao)}</td><td><b>${nome(d.tipo)} ${esc(d.numero)}</b><br><small>${ambiente(d.ambiente)}</small></td>
          <td>${esc(d.fornecedor)}<br><small>${cnpj(d.documento)}</small></td><td>${brl(d.valorC / 100)}</td><td>${APP.pill(d.situacao !== 'Recebida' ? d.situacao : d.resumo ? 'Aguardando XML' : 'Completa')}</td>
          <td>${esc(d.origem)}</td><td><button class="btn ghost sm" data-act="rxDetalhes" data-id="${esc(d.id)}">Detalhes</button></td></tr>`,
            )
            .join('')}</tbody></table></div>`
            : `<p class="empty">${st.tipo || st.busca ? 'Nenhuma nota encontrada com estes filtros.' : 'As notas destinadas à empresa aparecerão aqui após a primeira importação.'}</p>`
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
  ACT.rxDetalhes = (id) => {
    const d = linhas.find((x) => x.id === id);
    const campos = [
      ['Fornecedor', d.fornecedor],
      ['CPF ou CNPJ', d.documento],
      ['CNPJ da consulta', d.cnpj],
      ['Emissão', dt(d.emissao)],
      ['Valor', brl(d.valorC / 100)],
      ['Situação', d.situacao],
      ['Origem', d.origem + ' · ' + ambiente(d.ambiente)],
      ['Importação', hora(d.importada)],
      ['NSU', d.nsu || '—'],
      ['Chave de acesso', d.chave],
    ];
    modal(
      nome(d.tipo) + ' ' + esc(d.numero),
      `<div class="fx-kvs">${campos.map(([k, v]) => `<div class="fx-kv"><span>${k}</span>${esc(v)}</div>`).join('')}</div>
      ${d.resumo ? '<p>A SEFAZ enviou o resumo. O XML completo poderá chegar em outra consulta ou ser importado pelo arquivo do fornecedor. Nenhuma manifestação foi enviada.</p>' : ''}
      ${d.origem === 'XML' ? '<p>Arquivo fornecido manualmente. A autorização e a assinatura não foram verificadas.</p>' : ''}`,
      `<button class="btn ghost" data-close>Fechar</button><button class="btn" id="rxDownload">${d.resumo ? 'Baixar resumo' : 'Baixar XML'}</button>`,
      true,
    );
    $('#rxDownload').onclick = () => API.baixar(base + '/' + id + '/xml', (d.resumo ? 'resumo-' : '') + d.chave + '.xml').catch(falha);
  };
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
    APP.dialogo(
      'Importar XML',
      '<label class="full">NF-e ou NFS-e nacional<input type="file" name="xml" accept=".xml" required></label><p class="mut full sm">Use o XML completo do fornecedor, com até 5 MB. A importação manual não verifica a assinatura digital.</p>',
      'Importar',
      async (f) => {
        const file = f.xml.files[0];
        if (!file || file.size > 5 * 1024 * 1024) throw Error('Selecione um XML de até 5 MB.');
        const r = await API.upload(base + '/xml', {}, file, 'application/xml');
        await APP.feito(r.alteradas ? 'XML importado.' : 'Esta nota já consta na lista.');
      },
    );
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
      const titulo = area.querySelector('strong'), acao = area.querySelector('.rx-pick');
      const inicial = titulo.textContent, rotulo = acao.textContent;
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
