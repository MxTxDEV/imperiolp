(() => {
  'use strict';
  const { esc, brl, $, can, modal, closeModal, falha } = APP;
  let tipo = 'casas', busca = '';
  APP.painelExclusoes = async () => {
    const { tipos, itens } = await API.get('/api/exclusoes' + API.qs({ tipo, q:busca }));
    return `<section class="card"><h2>Exclusão definitiva</h2>
      <p>Escolha um registro para revisar o que será apagado. A busca mostra até 100 resultados.</p>
      <form class="form" id="buscarExclusao">
        <label>Cadastro ou operação<select name="tipo">${tipos.map(([k,n]) =>
          `<option value="${esc(k)}" ${tipo===k?'selected':''}>${esc(n)}</option>`).join('')}</select></label>
        <label>Nome, número ou identificador<input name="busca" value="${esc(busca)}" maxlength="150"></label>
        <div class="full"><button class="btn ghost">Buscar</button></div>
      </form>
      ${itens.map(r => `<div class="li"><div><strong>${esc(r.nome)}</strong><br><small>${esc(r.id)}</small></div>
        <button class="btn ghost sm" data-excluir="${esc(tipo)}" data-registro="${esc(r.id)}">Revisar exclusão</button></div>`).join('') ||
        '<p class="empty">Nenhum registro encontrado.</p>'}</section>`;
  };
  document.addEventListener('submit', e => {
    if (e.target.id !== 'buscarExclusao') return;
    e.preventDefault();
    tipo = e.target.elements.tipo.value;
    busca = e.target.elements.busca.value.trim();
    APP.render();
  });
  document.addEventListener('change', e => {
    if (e.target.matches('#buscarExclusao select')) {
      e.target.form.elements.busca.value = '';
      e.target.form.requestSubmit();
    }
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-excluir][data-registro]');
    if (b) APP.excluirDefinitivo(b.dataset.excluir,b.dataset.registro);
  });
  APP.excluirDefinitivo = async (ent,id) => {
    if (!can('*')) return;
    const url = '/api/exclusoes/'+encodeURIComponent(ent)+'/'+encodeURIComponent(id);
    try {
      const { nome, resumo, financeiro:f, chave } = await API.get(url);
      modal('Excluir definitivamente?', `<p><strong>${esc(nome)}</strong> · ${esc(id)}</p>
        <p>Esta ação não pode ser desfeita. Confira os registros afetados.</p>
        <ul class="vinc">${resumo.map(([label,n]) => `<li><b>${n}</b> ${esc(label)}</li>`).join('')}</ul>
        ${f.pagar || f.receber || f.baixas ? `<p><b>Financeiro</b><br>Títulos a pagar · ${brl(f.pagar/100)}<br>Títulos a receber · ${brl(f.receber/100)}<br>Baixas vigentes · ${brl(f.baixas/100)}</p>
        <p>Os saldos serão recalculados. Pagamentos externos não serão estornados.</p>` : ''}
        <label>Digite <b>EXCLUIR</b> para confirmar<input id="confirmarExclusao" autocomplete="off" autocapitalize="characters"></label>`,
        '<button class="btn ghost" data-close>Cancelar</button><button class="btn red" id="apagarRegistro" disabled>Excluir definitivamente</button>');
      const input = $('#confirmarExclusao'), btn = $('#apagarRegistro');
      input.oninput = () => { btn.disabled = input.value.trim() !== 'EXCLUIR'; };
      btn.onclick = async () => {
        btn.disabled = input.disabled = true;
        try {
          const { pendentes, plantas } = await API.post(url,{ chave, confirmacao:input.value.trim() });
          try { for (const k of plantas) localStorage.removeItem('planta:'+APP.ME.id+':'+k); } catch {}
          closeModal();
          await APP.reload();
          if (/^#\/(casas|obras)\?/.test(location.hash)) location.hash = location.hash.split('?')[0];
          else APP.render();
          if (pendentes) APP.toast('Excluído. Arquivos pendentes de remoção no servidor: '+pendentes,'erro');
          else APP.toast('Exclusão concluída.');
        } catch (e) { closeModal(); falha(e); }
      };
    } catch (e) { falha(e); }
  };
})();
