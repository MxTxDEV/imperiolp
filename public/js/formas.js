(() => {
  'use strict';
  const { $, esc, can, modal } = APP;
  APP.camposBaixa = (fm, dados) => {
    const { forma, bancoId } = fm.elements;
    const formas = dados.formasPagamento;
    if (!formas?.length) return;
    forma.replaceChildren(new Option('Selecione a forma', ''), ...formas.map(f => new Option(f.nome,f.nome)));
    bancoId.replaceChildren(new Option('Selecione a conta', ''), ...dados.bancos.map(b => new Option(b.nome,b.id)));
    const atualizar = () => {
      const fixa = formas.find(f => f.nome === forma.value)?.bancoId;
      bancoId.disabled = !!fixa;
      bancoId.value = fixa || '';
      if (fixa && !bancoId.value) {
        bancoId.options[0].text = 'Conta arquivada';
        bancoId.value = '';
      } else bancoId.options[0].text = 'Selecione a conta';
    };
    forma.addEventListener('change',atualizar);
    atualizar();
  };
  APP.validarBaixa = fm => {
    const { forma,bancoId } = fm.elements;
    if (!forma.value) { forma.focus(); throw Error('Escolha a forma de pagamento.'); }
    if (!bancoId.value) { bancoId.focus(); throw Error(bancoId.disabled ? 'A conta vinculada está arquivada.' : 'Escolha a conta utilizada nesta baixa.'); }
  };

  /** Lê as abas da planilha no navegador (o arquivo não vai para o servidor): [{ nome, linhas: [{ valor(coluna), numero }] }]. */
  async function abrir(file, todas) {
    if (file.size > 2000000) throw Error('Use uma planilha de até 2 MB.');
    const { unzipSync, strFromU8 } = await import('/vendor/browser.js');
    const partes = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: f => (todas ? /^xl\/(sharedStrings\.xml|workbook\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml)$/ : /^xl\/(sharedStrings|worksheets\/sheet1)\.xml$/).test(f.name) && f.originalSize <= 4000000
    });
    const xml = key => {
      if (!partes[key]) throw Error('Planilha inválida.');
      const doc = new DOMParser().parseFromString(strFromU8(partes[key]),'application/xml');
      if (doc.querySelector('parsererror')) throw Error('Planilha inválida.');
      return doc;
    };
    const textos = partes['xl/sharedStrings.xml'] ? [...xml('xl/sharedStrings.xml').querySelectorAll('si')].map(s=>s.textContent) : [];
    const aba = caminho => {
     const linhas = [];
     for (const row of xml(caminho).querySelectorAll('row')) {
      const valor = col => {
        const c = row.querySelector('c[r="'+col+row.getAttribute('r')+'"]');
        if (!c) return '';
        if (c.querySelector('f')) throw Error('Use descrições em texto, sem fórmulas.');
        const v = c.querySelector('v,is')?.textContent || '';
        return (c.getAttribute('t')==='s' ? textos[Number(v)] : v).trim();
      };
      linhas.push({ valor, numero: row.getAttribute('r') });
     }
     return linhas;
    };
    if (!todas) return [{ nome:'', linhas:aba('xl/worksheets/sheet1.xml') }];
    const alvo = new Map([...xml('xl/_rels/workbook.xml.rels').querySelectorAll('Relationship')].map(r => [r.getAttribute('Id'), r.getAttribute('Target')]));
    return [...xml('xl/workbook.xml').querySelectorAll('sheet')].map(s => {
      const t = alvo.get(s.getAttribute('r:id')) || '';
      return { nome:s.getAttribute('name').trim(), linhas:aba(t.startsWith('/') ? t.slice(1) : 'xl/'+t) };
    });
  }
  APP.lerAba = async file => (await abrir(file))[0].linhas;
  APP.lerAbas = file => abrir(file, true);
  async function ler(file) {
    const linhas = [];
    let cabecalho = false;
    for (const {valor,numero} of await APP.lerAba(file)) {
      const nome = valor('A'), banco = valor('B');
      if (!cabecalho) { cabecalho = /^forma de pagamento$/i.test(nome) && /^banco$/i.test(banco); continue; }
      if (/^observação:/i.test(nome)) break;
      if (!nome && !banco) continue;
      if (!nome) throw Error('Falta a forma de pagamento na linha '+numero+'.');
      linhas.push({ nome,banco });
    }
    if (!linhas.length) throw Error('Use as colunas Forma de pagamento e Banco na primeira aba.');
    return linhas;
  }
  const chave = s => s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim().replace(/\s+/g,' ');
  const tabela = linhas => `<div class="tw"><table><thead><tr><th>Forma de pagamento</th><th>Conta</th></tr></thead>
    <tbody>${linhas.map(f => `<tr><td>${esc(f.nome)}</td><td>${esc(f.banco || 'Escolher na baixa')}</td></tr>`).join('')}</tbody></table></div>`;
  const cadastradas = () => (APP.S.formasPagamento || []).map(f => ({
    nome:f.nome, banco:f.bancoId ? APP.S.bancos.find(b=>b.id===f.bancoId)?.nome || 'Conta arquivada' : ''
  }));
  const base = '/api/financeiro/formas', { ACT } = APP;
  let itens = [], filtro = 'Ativas';
  const buscar = id => itens.find(f => f.id === id);
  const contaDe = f => !f.bancoId ? '<span class="mut">Escolher na baixa</span>' : esc(f.bancoNome)+(f.bancoAtivo ? '' : ' <span class="pill c-red">conta arquivada</span>');
  const acao = (act, rotulo, f, cls = 'ghost') => `<button class="btn ${cls} sm" data-act="${act}" data-id="${esc(f.id)}" aria-label="${rotulo} ${esc(f.nome)}">${rotulo}</button>`;
  APP.pages.formas = async () => {
    itens = await API.get(base);
    const q = chave(APP.state.q), achadas = itens.filter(f => chave(f.nome+' '+(f.bancoNome || '')).includes(q));
    const grupos = { Ativas: achadas.filter(f => f.ativo), Inativas: achadas.filter(f => !f.ativo) }, lista = grupos[filtro];
    return APP.header('Formas de pagamento','Cadastre as formas de pagamento e recebimento e, se quiser, a conta usada em cada uma.',
      '<a class="btn ghost" href="#/bancos">Caixas e bancos</a>'
      + (can('financeiro:criar') && can('financeiro:editar') ? '<button class="btn ghost" id="formasBanco">Importar planilha</button>' : '')
      + (can('financeiro:criar') ? '<button class="btn" data-act="fpNova">+ Nova forma de pagamento</button>' : '')) +
      `<div class="chips">${Object.keys(grupos).map(g => `<button class="chip ${g===filtro ? 'on' : ''}" data-act="fpFiltro" data-id="${g}">${g} · ${grupos[g].length}</button>`).join('')}</div>` +
      (lista.length ? `<div class="tw"><table><thead><tr><th>Forma de pagamento</th><th>Conta vinculada</th><th>Usos</th><th></th></tr></thead><tbody>${lista.map(f => `<tr><td><b>${esc(f.nome)}</b></td><td>${contaDe(f)}</td><td>${f.usos}</td><td><div class="acts">
        ${can('financeiro:editar') ? acao('fpEditar','Editar',f)+(f.ativo ? acao('fpInativar','Inativar',f) : acao('fpReativar','Reativar',f)) : ''}
        ${can('financeiro:excluir') && !f.usos ? acao('fpExcluir','Excluir',f,'red') : ''}</div></td></tr>`).join('')}</tbody></table></div>`
        : `<div class="card empty">Nenhuma forma ${filtro==='Ativas' ? 'ativa' : 'inativa'} encontrada.</div>`);
  };
  function editar(f) {
    const contas = APP.S.bancos.map(b => ({ v:b.id, l:b.nome }));
    if (f?.bancoId && !contas.some(c => c.v === f.bancoId)) contas.push({ v:f.bancoId, l:f.bancoNome+' (arquivada)' });
    const fm = APP.dialogo(f ? 'Editar forma de pagamento' : 'Nova forma de pagamento',
      `<label class="full"><span>Nome <b class="rq" title="obrigatório">*</b></span><input name="nome" maxlength="120" required autocomplete="off" value="${esc(f?.nome || '')}" placeholder="Ex.: PIX Banco do Brasil"><span class="err" data-err="nome"></span></label>
       <label class="full"><span>Conta bancária vinculada (opcional)</span><select name="bancoId"><option value="">Sem conta fixa: escolher na baixa</option>${contas.map(c => `<option value="${esc(c.v)}" ${c.v===f?.bancoId ? 'selected' : ''}>${esc(c.l)}</option>`).join('')}</select><span class="err" data-err="bancoId"></span></label>
       ${f?.usos ? '<p class="full sm mut">As baixas já registradas mantêm o nome e a conta da época. Os títulos em aberto passam a usar o nome novo.</p>' : ''}`,
      'Salvar', async x => {
        const d = { nome:x.nome.value, bancoId:x.bancoId.value || null };
        if (f) await API.put(base+'/'+f.id,{ ...d, versao:f.versao }); else { await API.post(base+'/nova',d); filtro = 'Ativas'; }
        await APP.feito(f ? 'Forma de pagamento alterada.' : 'Forma de pagamento cadastrada.');
      });
    fm.nome.focus();
  }
  const enviar = (id, rota, msg) => APP.agir(() => API.post(base+'/'+id+'/'+rota,{ versao:buscar(id).versao }), msg);
  Object.assign(ACT, {
    fpFiltro: id => { filtro = id; APP.render(); },
    fpNova: () => editar(), fpEditar: id => editar(buscar(id)),
    fpInativar: id => APP.confirmBox(`Inativar <b>${esc(buscar(id).nome)}</b>? Ela deixa de aparecer nas novas baixas. O histórico financeiro não muda e dá para reativar depois.`, () => enviar(id,'inativar','Forma de pagamento inativada.'), 'Inativar', false),
    fpReativar: id => enviar(id,'reativar','Forma de pagamento reativada.'),
    fpExcluir: id => APP.confirmBox(`Excluir <b>${esc(buscar(id).nome)}</b>? Ela nunca foi usada em baixas ou títulos.`, () => APP.agir(() => API.del(base+'/'+id), 'Forma de pagamento excluída.'), 'Excluir'),
  });
  APP.botaoFormas = '<a class="btn ghost" href="#/formas">Formas de pagamento</a>';
  document.addEventListener('click', e => {
    if (!e.target.closest('#formasBanco')) return;
    const pode = can('financeiro:criar') && can('financeiro:editar');
    const atuais = cadastradas();
    modal('Formas de pagamento', `${pode ? '<label>Importar planilha do Excel<input id="arquivoFormas" type="file" accept=".xlsx"></label><p class="sm mut">Use a coluna A para a forma de pagamento e a B para o banco. Deixe a B em branco para escolher a conta na baixa. As contas novas começam com saldo zero.</p>' : ''}
      <div id="previaFormas">${atuais.length ? tabela(atuais) : 'Nenhuma forma importada.'}</div>`,
      '<button class="btn ghost" data-close>Fechar</button><button class="btn" id="importarFormas" hidden>Confirmar importação</button>',true);
    if (!pode) return;
    const input = $('#arquivoFormas'), previa = $('#previaFormas'), btn = $('#importarFormas');
    input.onchange = async () => {
      btn.hidden = true;
      const file = input.files[0];
      if (!file) return;
      input.disabled = true;
      try {
        const linhas = await ler(file);
        const contas = new Map(APP.S.bancos.map(b=>[chave(b.nome),b.nome]));
        const ajustes = new Map();
        for (const f of linhas) if (f.banco) {
          const k = chave(f.banco);
          if (!contas.has(k)) contas.set(k,f.banco);
          if (!APP.S.bancos.some(b=>b.nome===f.banco) && f.banco !== contas.get(k)) ajustes.set(f.banco,contas.get(k));
        }
        previa.innerHTML = (ajustes.size ? `<label class="chk"><input type="checkbox" checked id="unificarGrafias">Usar a mesma conta para grafias semelhantes</label>
          ${[...ajustes].map(([a,b])=>`<p class="sm mut">${esc(a)} → ${esc(b)}</p>`).join('')}` : '')+'<div id="resumoFormas"></div>';
        const opcao = $('#unificarGrafias');
        const mostrar = () => {
          const lista = linhas.map(f=>({ ...f, banco:opcao?.checked && ajustes.get(f.banco) || f.banco }));
          $('#resumoFormas').innerHTML = `<p><strong>${lista.length} formas de pagamento</strong> · ${new Set(lista.map(f=>f.banco).filter(Boolean)).size} contas · ${lista.filter(f=>!f.banco).length} sem conta fixa</p>` + tabela(lista);
        };
        if (opcao) opcao.onchange = mostrar;
        mostrar();
        btn.hidden = false;
        btn.onclick = async () => {
          input.disabled = btn.disabled = true;
          try {
            const r = await API.post('/api/financeiro/formas',{ linhas, unificar:!!opcao?.checked });
            await APP.feito(`Importação concluída. Novas contas: ${r.contas}. Novas formas: ${r.novas}.`);
          } catch (err) { input.disabled = btn.disabled = false; APP.falha(err); }
        };
      } catch (err) { previa.textContent = err.message || 'Não foi possível ler o arquivo.'; }
      finally { input.disabled = false; }
    };
  });
})();
