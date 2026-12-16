(() => {
  const { esc, can } = APP;
  const url = (id, f, mini = false) =>
    f.id
      ? '/api/imoveis/' + encodeURIComponent(id) + '/fotos/' + encodeURIComponent(f.id) + (mini ? '?mini=1' : '')
      : 'data:image/jpeg;base64,' + f.foto;
  const icone =
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="3"/><circle cx="8" cy="10" r="2"/><path d="m4 19 5-5 3 3 5-6 5 5"/></svg>';
  APP.colunaFotos = {
    h: 'Fotos',
    f: (r) => {
      const fotos = r.fotos || [];
      if (!fotos.length && !can('imoveis:editar')) return '<span class="mut">Sem fotos</span>';
      return `<button class="im-capa" data-act="verFotos" data-id="${r.id}" aria-label="${fotos.length ? 'Ver fotos de' : 'Adicionar fotos a'} ${esc(r.nome)}">${fotos.length ? `<img loading="lazy" alt="" src="${url(r.id, fotos[0], true)}"><span>${fotos.length} ${fotos.length === 1 ? 'foto' : 'fotos'}</span>` : icone + 'Adicionar'}</button>`;
    },
  };
  APP.ACT.verFotos = async (id) => {
    try {
      const r = await API.get('/api/imoveis/' + id);
      if (!r.fotos.length) return can('imoveis:editar') ? APP.openForm('imoveis', id) : APP.toast('Sem fotos.');
      const fotos = r.fotos;
      APP.modal(
        esc(r.nome),
        `<div class="im-galeria"><div class="im-palco"><img alt=""><button aria-label="Foto anterior" data-anterior>‹</button><button aria-label="Próxima foto" data-proxima>›</button></div>
    <div class="im-info" aria-live="polite"></div><div class="im-faixa">${fotos.map((f, i) => `<button aria-label="Mostrar foto ${i + 1}" data-foto="${i}"><img src="${url(id, f, true)}" alt=""></button>`).join('')}</div></div>`,
        `<a class="btn ghost" data-download>Baixar foto</a>${can('imoveis:editar') ? '<button class="btn" data-gerir>Editar fotos</button>' : ''}`,
        true,
      );
      const box = document.querySelector('#modal .mbox'),
        palco = box.querySelector('.im-palco'),
        img = palco.querySelector('img'),
        miniaturas = [...box.querySelectorAll('[data-foto]')];
      let indice = 0;
      function mostrar(n) {
        indice = (n + fotos.length) % fotos.length;
        const f = fotos[indice];
        img.src = url(id, f);
        img.alt = f.legenda || r.nome + ' · Foto ' + (indice + 1);
        const link = box.querySelector('[data-download]');
        link.href = img.src;
        link.download = r.nome + '-' + (indice + 1) + '.jpg';
        box.querySelector('.im-info').textContent =
          indice + 1 + ' de ' + fotos.length + (indice ? '' : ' · Capa') + (f.legenda ? '  —  ' + f.legenda : '');
        miniaturas.forEach((b, i) => b.setAttribute('aria-pressed', i === indice));
        miniaturas[indice].scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
      miniaturas.forEach((b, i) => (b.onclick = () => mostrar(i)));
      for (const [k, d] of [
        ['anterior', -1],
        ['proxima', 1],
      ]) {
        const btn = box.querySelector('[data-' + k + ']');
        btn.hidden = fotos.length < 2;
        btn.onclick = () => mostrar(indice + d);
      }
      box.onkeydown = (e) => {
        if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
          e.preventDefault();
          mostrar(indice + (e.key === 'ArrowRight' ? 1 : -1));
        }
      };
      let inicio;
      img.ontouchstart = (e) => {
        inicio = e.touches.length === 1 ? e.touches[0] : null;
      };
      img.ontouchend = (e) => {
        if (!inicio) return;
        const t = e.changedTouches[0],
          d = t.clientX - inicio.clientX;
        if (Math.abs(d) > Math.max(48, Math.abs(t.clientY - inicio.clientY))) mostrar(indice + (d < 0 ? 1 : -1));
      };
      if (can('imoveis:editar')) box.querySelector('[data-gerir]').onclick = () => APP.openForm('imoveis', id);
      mostrar(0);
      miniaturas[0].focus({ preventScroll: true });
    } catch (e) {
      APP.falha(e);
    }
  };
  async function reduzir(file) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 25 * 1024 * 1024)
      throw Error('Use JPG, PNG ou WebP de até 25 MB.');
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    try {
      const canvas = document.createElement('canvas'),
        ctx = canvas.getContext('2d', { alpha: false });
      for (const max of [1920, 1600, 1280, 960]) {
        const escala = Math.min(1, max / Math.max(bmp.width, bmp.height));
        canvas.width = Math.max(1, Math.round(bmp.width * escala));
        canvas.height = Math.max(1, Math.round(bmp.height * escala));
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
        if (blob && blob.size <= 900000)
          return await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result.split(',')[1]);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
      }
      throw Error('Não foi possível reduzir esta imagem.');
    } finally {
      bmp.close();
    }
  }
  APP.reduzirFoto = reduzir;
  APP.editarFotos = (fm, r) => {
    const box = document.createElement('section');
    box.className = 'full im-editor';
    box.innerHTML = `<div class="im-topo"><h3>Fotos do imóvel</h3><small></small></div>
    <input hidden type="file" accept="image/jpeg,image/png,image/webp" multiple aria-label="Selecionar fotos">
    <button type="button" class="im-soltar">${icone}<b>Adicionar fotos</b><span>Selecione ou arraste imagens · JPG, PNG ou WebP · até 25 MB cada</span></button>
    <p role="status"></p><div class="im-grade"></div>`;
    fm.prepend(box);
    const fotos = [...(r.fotos || [])],
      grid = box.querySelector('.im-grade'),
      area = box.querySelector('button'),
      pick = box.querySelector('input'),
      status = box.querySelector('p'),
      save = document.querySelector('#frmOk');
    let ocupado = false,
      alterado = false;
    function montar() {
      box.querySelector('small').textContent = fotos.length + ' de 12';
      area.disabled = fotos.length === 12 || ocupado;
      grid.innerHTML = fotos
        .map(
          (f, i) => `<div class="im-tile">
       <img alt="Prévia ${i + 1}" src="${url(r.id, f, true)}">
       <input type="text" maxlength="120" placeholder="Legenda opcional" aria-label="Legenda da foto ${i + 1}" value="${esc(f.legenda)}">
       <div>${i ? '<button type="button" class="btn ghost sm" data-capa>Usar como capa</button>' : '<strong>✓ Capa</strong>'}
       ${!f.id || can('imoveis:excluir') ? `<button type="button" class="btn red sm" data-tirar aria-label="Remover foto ${i + 1}">×</button>` : ''}</div></div>`,
        )
        .join('');
      [...grid.children].forEach((tile, i) => {
        const f = fotos[i];
        tile.querySelector('input').oninput = (e) => {
          f.legenda = e.target.value;
          alterado = true;
        };
        tile.onclick = (e) => {
          if (ocupado || !e.target.matches('button')) return;
          if (e.target.hasAttribute('data-tirar')) {
            if (f.id && !confirm('Remover esta foto ao salvar o imóvel?')) return;
            fotos.splice(i, 1);
          } else fotos.unshift(...fotos.splice(i, 1));
          alterado = true;
          montar();
        };
      });
    }
    async function adicionar(files) {
      if (ocupado || save.disabled || !files.length) return;
      ocupado = save.disabled = area.disabled = true;
      const erros = [];
      try {
        for (const [i, file] of files.entries()) {
          if (!box.isConnected) return;
          if (fotos.length >= 12) {
            erros.push('Limite de 12 fotos atingido.');
            break;
          }
          status.textContent = 'Preparando foto ' + (i + 1) + ' de ' + files.length + '…';
          try {
            fotos.push({ foto: await reduzir(file), legenda: '' });
            alterado = true;
          } catch (e) {
            erros.push(file.name + ' · ' + (e.name === 'Error' ? e.message : 'Imagem não reconhecida.'));
          }
        }
      } finally {
        ocupado = save.disabled = false;
        pick.value = '';
        montar();
        status.textContent = erros.join(' ') || 'Confira a capa e salve o imóvel para gravar as fotos.';
      }
    }
    area.onclick = () => pick.click();
    pick.onchange = () => adicionar([...pick.files]);
    area.ondragover = (e) => {
      e.preventDefault();
      area.classList.add('sobre');
    };
    area.ondragleave = () => area.classList.remove('sobre');
    area.ondrop = (e) => {
      e.preventDefault();
      area.classList.remove('sobre');
      adicionar([...e.dataTransfer.files]);
    };
    montar();
    return (dados) => {
      if (alterado) dados.fotos = fotos;
    };
  };
})();
