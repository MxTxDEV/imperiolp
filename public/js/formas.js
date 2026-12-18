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

  // Extrair apenas as duas colunas necessárias, sem enviar o arquivo ao servidor.
  APP.lerAba = async function(file) {
    if (file.size > 2000000) throw Error('Use uma planilha de até 2 MB.');
    const { unzipSync, strFromU8 } = await import('/vendor/browser.js');
    const partes = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: f => ['xl/sharedStrings.xml','xl/worksheets/sheet1.xml'].includes(f.name) && f.originalSize <= 4000000
    });
    const xml = key => {
      const doc = new DOMParser().parseFromString(strFromU8(partes[key]),'application/xml');
      if (doc.querySelector('parsererror')) throw Error('Planilha inválida.');
      return doc;
    };
    const textos = partes['xl/sharedStrings.xml'] ? [...xml('xl/sharedStrings.xml').querySelectorAll('si')].map(s=>s.textContent) : [];
    const linhas = [];

    for (const row of xml('xl/worksheets/sheet1.xml').querySelectorAll('row')) {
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
  APP.pages.formas = () => {
    const q = chave(APP.state.q);
    const lista = cadastradas().filter(f => chave(f.nome+' '+f.banco).includes(q));
    const importar = can('financeiro:criar') && can('financeiro:editar') ? '<button class="btn" id="formasBanco">Importar planilha</button>' : '';
    return APP.header('Formas de pagamento','Consulte a conta vinculada a cada forma de pagamento e recebimento.',
      '<a class="btn ghost" href="#/bancos">Caixas e bancos</a>'+importar) +
      '<div class="card">'+(lista.length ? tabela(lista) : '<p class="empty">Nenhuma forma de pagamento encontrada.</p>')+'</div>';
  };
  APP.botaoFormas = '<button class="btn ghost" id="formasBanco">Formas de pagamento</button>';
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
