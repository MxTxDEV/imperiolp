/* Foto do material: no cadastro (formulário de Materiais), na lista do Estoque, na venda de material e no PDF da venda.
   O navegador reduz a imagem (APP.reduzirFoto, o mesmo das fotos de imóveis) e manda JPEG; o servidor confere e gera a miniatura. */
(() => {
  const { esc, can } = APP;
  const url = (id, v, mini = true) => `/api/materiais/${encodeURIComponent(id)}/foto?${mini ? 'mini=1&' : ''}v=${encodeURIComponent(v || '')}`;
  const icone = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="3"/><circle cx="8" cy="10" r="2"/><path d="m4 19 5-5 3 3 5-6 5 5"/></svg>';
  /** Miniatura (ou o ícone de "sem foto"). tam: 'sm' (lista), 'md' (venda). */
  APP.fotoMaterial = (id, fotoEm, tam = 'sm') => fotoEm
    ? `<img class="mat-foto ${tam}" loading="lazy" alt="" src="${url(id, fotoEm)}">`
    : `<span class="mat-foto ${tam} vazia" aria-hidden="true">${icone}</span>`;

  /** Bloco de foto no formulário do material. Devolve a função que grava a foto depois que o material foi salvo. */
  APP.editarFotoMaterial = (fm, r) => {
    const pode = can('estoque:editar');
    if (!pode && !r.fotoEm) return null;
    const box = document.createElement('section');
    box.className = 'full mat-foto-ed';
    fm.prepend(box);
    // o seletor de arquivo fica fora do formulário (não vira o "primeiro campo" do formulário)
    const pick = document.createElement('input'); pick.type = 'file'; pick.hidden = true; pick.id = 'matFotoArq'; pick.accept = 'image/jpeg,image/png,image/webp'; pick.setAttribute('aria-label', 'Selecionar foto do material');
    if (pode) fm.after(pick);
    let nova = null, remover = false, ocupado = false;
    const montar = (msg) => {
      const src = nova ? 'data:image/jpeg;base64,' + nova : !remover && r.fotoEm ? url(r.id, r.fotoEm, false) : '';
      box.innerHTML = `<div class="mat-foto-prev">${src ? `<img alt="Foto do material" src="${src}">` : `<span>${icone}<small>Sem foto</small></span>`}</div>
        <div class="mat-foto-txt"><b>Foto do material</b><small class="mut">Aparece na venda de material e no PDF do orçamento. JPG, PNG ou WebP, até 25 MB (o sistema reduz).</small>
        ${pode ? `<div class="acts"><button type="button" class="btn ghost sm" data-esc>${src ? 'Trocar foto' : 'Adicionar foto'}</button>${src ? '<button type="button" class="btn red sm" data-tirar>Remover</button>' : ''}</div>` : ''}
        <p class="sm mut" role="status">${esc(msg || '')}</p></div>`;
      const b = box.querySelector('[data-esc]'); if (b) b.onclick = () => pick.click();
      const t = box.querySelector('[data-tirar]'); if (t) t.onclick = () => { nova = null; remover = !!r.fotoEm; montar('A foto será removida ao salvar.'); };
      pick.onchange = async () => {
        const f = pick.files[0]; pick.value = ''; if (!f || ocupado) return;
        ocupado = true; const ok = document.querySelector('#frmOk'); if (ok) ok.disabled = true; montar('Preparando a foto…');
        try { nova = await APP.reduzirFoto(f); remover = false; montar('Salve o material para gravar a foto.'); }
        catch (e) { montar(e.name === 'Error' ? e.message : 'Imagem não reconhecida.'); }
        finally { ocupado = false; if (ok) ok.disabled = false; }
      };
    };
    montar('');
    if (!pode) return null;
    return async (id) => {
      if (nova) await API.put(`/api/materiais/${encodeURIComponent(id)}/foto`, { foto: nova });
      else if (remover) await API.del(`/api/materiais/${encodeURIComponent(id)}/foto`);
    };
  };
})();
