APP.editarSocios = (fm, reg) => {
  const box = document.createElement('section');
  box.className = 'full im-socios';
  box.innerHTML = `<label class="chk"><input type="checkbox" id="possuiSocios"><span>Possui sócios?</span></label>
 <div hidden data-escolha>
 <div class="im-topo"><strong>Sócios do imóvel</strong><a href="#/socios" target="_blank" rel="noopener">Abrir cadastro</a></div>
 <input type="search" placeholder="Buscar por nome" aria-label="Buscar sócios">
 <div data-lista></div>
 <div class="im-topo"><span aria-live="polite" class="sm mut"></span><button class="btn ghost sm" type="button">Atualizar lista</button></div>
 </div>`;
  fm.elements.inscricao.closest('label').after(box);
  const toggle = box.querySelector('#possuiSocios'),
    area = box.querySelector('[data-escolha]'),
    busca = box.querySelector('[type=search]'),
    lista = box.querySelector('[data-lista]'),
    status = box.querySelector('[aria-live]'),
    atualizar = box.querySelector('button');
  const selecionados = new Map((reg.socios || []).map((s) => [s.id, s]));
  let opcoes = [],
    carregado = false;
  const normalizar = (s) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  function render() {
    const termo = normalizar(busca.value.trim());
    const todos = new Map(selecionados);
    opcoes.forEach((s) => todos.set(s.id, s));
    const visiveis = [...todos.values()].filter((s) => normalizar(s.nome).includes(termo));
    lista.innerHTML =
      visiveis
        .map(
          (s) =>
            `<label class="chk"><input type="checkbox" value="${APP.esc(s.id)}" ${selecionados.has(s.id) ? 'checked' : ''}><span>${APP.esc(s.nome)}${s.ativo === 0 ? ' (arquivado)' : s.documento ? ' · final ' + APP.esc(s.documento.slice(-4)) : ''}</span></label>`,
        )
        .join('') || (termo ? 'Nenhum resultado.' : 'Cadastre um sócio e atualize a lista.');
    status.textContent = selecionados.size === 1 ? '1 selecionado' : selecionados.size + ' selecionados';
    lista.onchange = (e) => {
      const id = e.target.value;
      if (e.target.checked) selecionados.set(id, todos.get(id));
      else selecionados.delete(id);
      status.textContent = selecionados.size === 1 ? '1 selecionado' : selecionados.size + ' selecionados';
    };
  }
  async function carregar() {
    atualizar.disabled = true;
    status.textContent = 'Carregando…';
    try {
      opcoes = await API.get('/api/socios/opcoes');
      carregado = true;
      render();
    } catch {
      status.textContent = 'Falha ao carregar. Atualize a lista.';
    } finally {
      atualizar.disabled = false;
    }
  }
  atualizar.onclick = carregar;
  busca.oninput = render;
  toggle.checked = selecionados.size > 0;
  toggle.onchange = () => {
    area.hidden = !toggle.checked;
    if (toggle.checked && !carregado) carregar();
  };
  toggle.onchange();
  return (dados) => {
    if (toggle.checked && !selecionados.size) {
      busca.focus();
      APP.toast('Selecione pelo menos um sócio ou desmarque “Possui sócios?”.', 'erro');
      return false;
    }
    dados.socios = toggle.checked ? [...selecionados.keys()] : [];
    return true;
  };
};
