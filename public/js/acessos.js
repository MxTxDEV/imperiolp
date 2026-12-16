(() => {
  const { esc, can } = APP;
  const gerenciavel = (lista) => lista.every(can);
  const normal = (valor) =>
    valor
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

  APP.formAcesso = async (u) => {
    const perfis = (await API.get('/api/perfis')).filter(
      (p) => (p.ativo || p.id === u?.roleId) && gerenciavel(p.permissoes),
    );
    const proprio = u?.id === APP.ME.id;
    const grupos = new Map();
    for (const c of APP.META.catalogo) {
      if (!grupos.has(c.grupo)) grupos.set(c.grupo, []);
      grupos.get(c.grupo).push(c);
    }
    const senha = u ? 'novaSenha' : 'senha';
    const f = APP.dialogo(
      u ? 'Usuário e acessos' : 'Novo usuário',
      `
      <label>Nome<input name="nome" required value="${esc(u?.nome)}"><span class="err" data-err="nome"></span></label>
      <label>E-mail<input name="email" type="email" required value="${esc(u?.email)}" ${u ? 'readonly' : ''}><span class="err" data-err="email"></span></label>
      <label>${u ? 'Redefinir senha (opcional)' : 'Senha temporária'}<input name="${senha}" type="password" autocomplete="new-password" placeholder="Mínimo 10 caracteres, letras e números"><span class="err" data-err="${senha}"></span></label>
      <label class="chk"><input type="checkbox" name="ativo" ${!u || u.ativo ? 'checked' : ''} ${proprio ? 'disabled' : ''}><span>Permitir login</span></label>
      <p class="full sm mut">A senha temporária deve ser trocada no primeiro acesso. Alterar permissões, bloquear o login ou redefinir a senha encerra as sessões abertas.</p>
      <label class="full">Acesso do usuário<select name="roleId" ${proprio ? 'disabled' : ''}>
        <option value="">Individual · escolher permissões</option>
        ${perfis.map((p) => `<option value="${esc(p.id)}" ${p.id === u?.roleId ? 'selected' : ''}>${esc(p.nome)}${p.sistema ? ' · acesso total' : ''}</option>`).join('')}
      </select><span class="err" data-err="roleId"></span></label>
      <section class="full acesso">
        <div class="ac-bar"><strong aria-live="polite"></strong><button type="button" class="btn ghost sm" data-personalizar>Personalizar para este usuário</button></div>
        <p class="sm mut" data-explica></p><span class="err" data-err="permissoes"></span>
        <div class="ac-bar"><input type="search" placeholder="Buscar módulo ou ação" aria-label="Buscar módulo ou ação">
        <select aria-label="Filtrar permissões" data-mostrar><option value="">Todas</option><option value="sim">Permitidas</option><option value="nao">Negadas</option></select></div>
        <div class="acts" data-lote>
        <button type="button" class="btn ghost sm" data-leitura>Somente leitura nos módulos</button>
        <button type="button" class="btn ghost sm" data-zerar>Limpar todas</button>
        <button type="button" class="btn ghost sm" data-voltar>Restaurar seleção inicial</button></div>
        <p class="sm mut" data-vazio hidden>Nenhuma permissão encontrada.</p>
        <div class="perm-grid">${[...grupos]
          .map(
            ([nome, cs]) => `<fieldset>
          <legend>${esc(nome)}</legend>
          ${cs.map((c) => `<label class="chk"><input type="checkbox" data-ac="${c.key}"><span>${esc(c.label)}</span></label>`).join('')}
          ${cs.length > 1 && !cs[0].key.startsWith('admin:') ? '<button type="button" class="btn ghost sm" data-grupo></button>' : ''}
        </fieldset>`,
          )
          .join('')}</div>
      </section>`,
      u ? 'Salvar alterações' : 'Criar usuário',
      async (form) => {
        const dados = {
          nome: form.elements.nome.value,
          roleId: form.elements.roleId.value || null,
          ativo: form.elements.ativo.checked,
        };
        if (!dados.roleId) dados.permissoes = itens.filter((i) => i.checked).map((i) => i.dataset.ac);
        if (u)
          await API.put('/api/usuarios/' + u.id, {
            ...dados,
            versao: u.versao,
            novaSenha: form.elements.novaSenha.value || undefined,
          });
        else
          await API.post('/api/usuarios', {
            ...dados,
            email: form.elements.email.value,
            senha: form.elements.senha.value,
          });
        await APP.feito('Usuário salvo.');
      },
      true,
    );
    const el = (s) => f.querySelector(s),
      perfil = f.elements.roleId,
      busca = el('[type=search]'),
      filtro = el('[data-mostrar]');
    const itens = [...f.querySelectorAll('[data-ac]')],
      blocos = [...f.querySelectorAll('fieldset')];
    const iniciais = u?.permissoes || [];
    let individuais = u && !u.roleId ? iniciais : [];
    function atualizar() {
      const livre = !perfil.value && !proprio;
      const termo = normal(busca.value.trim());
      el('[data-personalizar]').hidden = !perfil.value || proprio;
      el('[data-lote]').hidden = !livre;
      el('strong').textContent = itens.filter((i) => i.checked).length + ' de ' + itens.length + ' permissões';
      el('[data-explica]').textContent = proprio
        ? 'Seu próprio acesso está protegido.'
        : livre
          ? 'A seleção vale só para esta conta. Marcar uma ação inclui Ver. Retirar Ver desmarca o módulo. Os atalhos acima da grade valem para todos os módulos.'
          : 'Esta conta acompanha as mudanças do perfil. Personalizar cria uma cópia independente.';
      for (const bloco of blocos) {
        const checks = [...bloco.querySelectorAll('input')];
        const grupo = bloco.querySelector('legend').textContent;
        for (const i of checks) {
          i.disabled = !livre || !can(i.dataset.ac);
          i.parentElement.hidden =
            !normal(grupo + ' ' + i.parentElement.textContent).includes(termo) ||
            (filtro.value !== '' && i.checked !== (filtro.value === 'sim'));
        }
        bloco.hidden = checks.every((i) => i.parentElement.hidden);
        const b = bloco.querySelector('button');
        if (b) {
          const pode = checks.filter((i) => !i.disabled);
          b.hidden = !pode.length;
          const todos = pode.every((i) => i.checked);
          b.textContent = todos ? 'Limpar módulo' : 'Marcar módulo';
          b.onclick = () => {
            pode.forEach((i) => (i.checked = !todos));
            atualizar();
          };
        }
      }
      el('[data-vazio]').hidden = blocos.some((b) => !b.hidden);
      if (livre) individuais = itens.filter((i) => i.checked).map((i) => i.dataset.ac);
    }
    function preencher(lista) {
      itens.forEach((i) => (i.checked = (lista.includes('*') || lista.includes(i.dataset.ac)) && can(i.dataset.ac)));
      atualizar();
    }
    perfil.onchange = () => preencher(perfis.find((p) => p.id === perfil.value)?.permissoes || individuais);
    el('[data-personalizar]').onclick = () => {
      perfil.value = '';
      atualizar();
    };
    el('[data-zerar]').onclick = () => preencher([]);
    el('[data-leitura]').onclick = () => preencher(itens.map((i) => i.dataset.ac).filter((k) => k.endsWith(':ver')));
    el('[data-voltar]').onclick = () => {
      perfil.value = u?.roleId || '';
      individuais = u && !u.roleId ? iniciais : [];
      perfil.onchange();
    };
    busca.oninput = filtro.onchange = atualizar;
    busca.onkeydown = (e) => {
      if (e.key === 'Enter') e.preventDefault();
    };
    for (const i of itens)
      i.onchange = () => {
        const bloco = i.closest('fieldset'),
          ver = bloco.querySelector('[data-ac$=":ver"]');
        if (ver && i.checked) ver.checked = true;
        if (i === ver && !i.checked) bloco.querySelectorAll('input').forEach((c) => (c.checked = false));
        atualizar();
      };
    perfil.onchange();
  };
})();
