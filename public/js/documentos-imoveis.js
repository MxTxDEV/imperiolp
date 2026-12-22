(() => {
  const { can, esc, dt } = APP;
  const url = '/api/documentos';
  const tam = (n) => (n >= 1048576 ? APP.num(Math.round(n / 104857.6) / 10) + ' MB' : Math.ceil(n / 1024) + ' KB');
  const icone =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M14 2H5v20h14V7zM14 2v6h5M9 12h6M9 16h6"/></svg>';
  // Cadastros com anexos próprios (qualquer formato, visíveis só a quem vê o cadastro).
  const CAD = {
    despesas: { rotulo:'lançamento', antes:'historico', nome:r=>r.descricao },
    imoveis: { rotulo: 'imóvel', act: 'docsImovel', antes: 'cartorio', nome: (r) => r.nome },
    veiculos: { rotulo: 'veículo', act: 'docsVeiculo', antes: 'obs', nome: (r) => r.placa || r.codigo || 'veículo' },
    contratosImob: { rotulo: 'contrato', act: 'docsContratoImob', antes: 'obs', nome: (r) => r.comprador + ' · ' + r.objeto },
  };
  const coluna = (ent) => ({
    h: 'Documentos',
    f: (r) =>
      `<button class="btn ghost sm idoc-link" data-act="${CAD[ent].act}" data-id="${esc(r.id)}" aria-label="Documentos de ${esc(CAD[ent].nome(r))}">${icone} ${r.totalDocumentos || (can('documentos:criar') ? 'Anexar' : 'Ver')}</button>`,
  });
  APP.colunaDocumentos = coluna('imoveis');
  APP.colunaDocumentosVeiculo = coluna('veiculos');
  APP.colunaDocumentosContrato = coluna('contratosImob');
  const bloco = (ent) => `<section class="full idoc">
 ${
   can('documentos:criar')
     ? `<input hidden type="file" multiple aria-label="Arquivos do ${CAD[ent].rotulo}">
 <button class="im-soltar" type="button">${icone}<b>Adicionar documentos</b><span>Escolha ou arraste arquivos de qualquer formato · até 15 MB cada</span></button>`
     : ''
 }
 <div data-fila></div><p role="status" class="sm mut"></p><div data-salvos></div></section>`;
  function iniciar(box, ent, id, fila, gerir) {
    const rot = CAD[ent].rotulo;
    const el = (s) => box.querySelector(s),
      lista = el('[data-salvos]'),
      pendentes = el('[data-fila]'),
      status = el('[role=status]');
    const area = el('.im-soltar'),
      input = el('[type=file]');
    const enviar = document.querySelector('#idocEnviar');
    let ocupado = false;
    function render() {
      if (enviar) enviar.disabled = !fila.length || ocupado;
      pendentes.innerHTML = fila
        .map(
          (d, i) => `<div class="idoc-item">
       <div><b>${esc(d.file.name)}</b> · ${tam(d.file.size)} ${d.erro ? `<p class="down">${esc(d.erro)}</p>` : ''}</div>
       <button type="button" class="btn ghost sm" data-remover="${i}" aria-label="Retirar ${esc(d.file.name)}">Retirar</button>
       <div class="idoc-dados"><label>Tipo<select data-tipo="${i}">${APP.META.documentoTipos.map((t) => `<option ${d.tipo === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
       <label>Validade (opcional)<input type="date" data-validade="${i}" value="${esc(d.validade)}"></label></div></div>`,
        )
        .join('');
    }
    pendentes.onchange = (e) => {
      const d = e.target.dataset;
      if (d.tipo !== undefined) fila[d.tipo].tipo = e.target.value;
      if (d.validade !== undefined) fila[d.validade].validade = e.target.value;
    };
    pendentes.onclick = (e) => {
      if (e.target.dataset.remover === undefined || ocupado) return;
      fila.splice(+e.target.dataset.remover, 1);
      render();
      status.textContent = '';
    };
    function adicionar(files) {
      if (ocupado) return;
      const erros = [];
      for (const file of files) {
        if (!file.size || file.size > 15 * 1024 * 1024) {
          erros.push(file.name + ' · ' + (file.size ? 'acima de 15 MB' : 'arquivo vazio'));
          continue;
        }
        if (
          fila.some(
            (d) => d.file.name === file.name && d.file.size === file.size && d.file.lastModified === file.lastModified,
          )
        ) {
          erros.push(file.name + ' · já selecionado');
          continue;
        }
        fila.push({ file, tipo: 'Outro', validade: '' });
      }
      render();
      status.textContent =
        erros.join(' · ') || (!gerir && fila.length ? 'Os arquivos serão enviados ao salvar o ' + rot + '.' : '');
    }
    if (area) {
      area.onclick = () => input.click();
      input.onchange = () => {
        adicionar(input.files);
        input.value = '';
      };
      area.ondragover = (e) => {
        e.preventDefault();
        area.classList.add('sobre');
      };
      area.ondragleave = () => area.classList.remove('sobre');
      area.ondrop = (e) => {
        e.preventDefault();
        area.classList.remove('sobre');
        adicionar(e.dataTransfer.files);
      };
    }
    async function carregar(pagina = 1) {
      if (!id) return;
      try {
        const r = await API.get(url, { entidade: ent, entidadeId: id, pagina, tamanho: 8 });
        if (!r.itens.length && pagina > 1) return carregar(pagina - 1);
        const paginas = Math.ceil(r.total / r.tamanho);
        lista.innerHTML =
          `<strong>Documentos salvos (${r.total})</strong>` +
          r.itens
            .map((d) => {
              const path = url + '/' + encodeURIComponent(d.id) + '/arquivo';
              return `<div class="idoc-item"><div><b>${esc(d.nome)}</b><small>${esc(d.tipo)} · ${tam(d.tamanho)} · ${dt(d.criadoEm.slice(0, 10))}${d.validade ? ' · Validade ' + dt(d.validade) : ''}</small></div>
         <div class="acts">${d.mime.startsWith('image/') || d.mime === 'application/pdf' ? `<a class="btn ghost sm" target="_blank" rel="noopener" href="${path}?abrir=1">Abrir</a>` : ''}
         <a class="btn ghost sm" href="${path}" download>Baixar</a>
         ${gerir && can('documentos:excluir') ? `<button class="btn red sm" type="button" data-excluir="${esc(d.id)}">Excluir</button>` : ''}</div></div>`;
            })
            .join('') +
          (paginas > 1
            ? `<div class="pager"><button type="button" class="btn ghost sm" data-pag="${pagina - 1}" ${pagina === 1 ? 'disabled' : ''}>Anterior</button>${pagina} / ${paginas}<button type="button" class="btn ghost sm" data-pag="${pagina + 1}" ${pagina === paginas ? 'disabled' : ''}>Próxima</button></div>`
            : '');
        lista.onclick = async (e) => {
          const { pag, excluir } = e.target.dataset;
          if (ocupado) return;
          if (pag) return carregar(+pag);
          if (
            excluir &&
            confirm('Excluir o arquivo “' + r.itens.find((d) => d.id === excluir).nome + '” deste ' + rot + '?')
          ) {
            try {
              await API.del(url + '/' + excluir);
              await carregar(pagina);
              await APP.reload();
              APP.render();
            } catch (err) {
              APP.falha(err);
            }
          }
        };
      } catch (e) {
        lista.textContent = 'Não foi possível carregar os documentos. ' + e.message;
      }
    }
    async function enviarFila() {
      if (ocupado || !fila.length) return;
      ocupado = true;
      box.inert = true;
      enviar.disabled = true;
      const total = fila.length;
      for (const [i, d] of [...fila].entries()) {
        status.textContent = 'Enviando ' + (i + 1) + ' de ' + total + ' · ' + d.file.name;
        try {
          await API.upload(
            url,
            { entidade: ent, entidadeId: id, nome: d.file.name, tipo: d.tipo, validade: d.validade },
            d.file,
            'application/octet-stream',
          );
          fila.splice(fila.indexOf(d), 1);
        } catch (e) {
          d.erro = e.erros?.arquivo || e.message;
        }
      }
      status.textContent = fila.length
        ? 'Restam ' + fila.length + ' arquivo(s). Confira os avisos e tente novamente.'
        : 'Envio concluído.';
      ocupado = false;
      box.inert = false;
      render();
      await carregar();
      try {
        await APP.reload();
        APP.render();
      } catch (e) {
        APP.falha(e);
      }
      if (!box.isConnected && fila.length)
        APP.toast('Alguns documentos não foram enviados. Confira os anexos do ' + rot + '.', 'erro');
    }
    render();
    if (enviar) enviar.onclick = enviarFila;
    if (gerir && fila.length) enviarFila();
    else carregar();
  }
  APP.documentosRegistro = (ent, id, nome, fila = []) => {
    APP.modal(
      'Documentos do ' + CAD[ent].rotulo,
      `<p class="idoc-titulo">${esc(nome)}</p>` + bloco(ent),
      '<button class="btn ghost" data-close>Fechar</button>' +
        (can('documentos:criar') ? '<button class="btn" id="idocEnviar">Enviar arquivos</button>' : ''),
      true,
    );
    iniciar(document.querySelector('#modal .idoc'), ent, id, fila, true);
  };
  APP.documentosImovel = (id, nome, fila) => APP.documentosRegistro('imoveis', id, nome, fila);
  APP.ACT.docsImovel = async (id) => {
    try {
      const r = await API.get('/api/imoveis/' + id);
      APP.documentosImovel(id, r.nome);
    } catch (e) {
      APP.falha(e);
    }
  };
  APP.ACT.docsVeiculo = async (id) => {
    try {
      const r = await API.get('/api/veiculos/' + id);
      APP.documentosRegistro('veiculos', id, CAD.veiculos.nome(r) + ' · ' + [r.marca, r.modelo].filter(Boolean).join(' '));
    } catch (e) {
      APP.falha(e);
    }
  };
  APP.ACT.docsContratoImob = async (id) => {
    try {
      const r = await API.get('/api/contratosImob/' + id);
      APP.documentosRegistro('contratosImob', id, CAD.contratosImob.nome(r));
    } catch (e) {
      APP.falha(e);
    }
  };
  APP.editarAnexos = (fm, r, ent = 'imoveis', fila = []) => {
    if (!can('documentos:ver') || (!r.id && !can('documentos:criar'))) return fila;
    fm.elements[CAD[ent].antes].closest('label').after(document.createRange().createContextualFragment(bloco(ent)));
    const box = fm.querySelector('.idoc');
    iniciar(box, ent, r.id, fila, false);
    return fila;
  };
})();
