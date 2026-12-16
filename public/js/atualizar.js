/* Atualiza a tela sem interromper o preenchimento ou uma gravação. */
(() => {
  'use strict';
  const build = document.querySelector('meta[name="imperio-build"]').content;
  let emCurso = false,
    candidato = '',
    avisou = false;
  const campos = new Set();
  function registrar({ target }) {
    if (target.matches('form input, input[type=file], form select, form textarea, [contenteditable=true]'))
      campos.add(target);
  }
  document.addEventListener('input', registrar, true);
  document.addEventListener('change', registrar, true);

  function ocupado() {
    for (const el of campos) {
      if (!el.isConnected || !el.closest('#auth, #view')) campos.delete(el);
      else if (
        el.isContentEditable ||
        (el.type === 'checkbox' || el.type === 'radio'
          ? el.checked !== el.defaultChecked
          : el.options
            ? el.selectedIndex !==
              Math.max(
                0,
                [...el.options].findIndex((o) => o.defaultSelected),
              )
            : el.value !== el.defaultValue)
      )
        return true;
    }
    return (
      document.hidden ||
      API.gravando() ||
      document.querySelector('#modal:not([hidden]), dialog[open], .pl-editor, .oc-passos') ||
      document.activeElement?.matches('#view input, #view textarea, #view select, [contenteditable=true]')
    );
  }

  async function verificar() {
    if (emCurso || document.hidden || !navigator.onLine) return;
    emCurso = true;
    try {
      const user = APP.ME,
        anterior = APP.S;
      const res = await fetch(user ? '/api/versao' : '/api/saude', {
        cache: 'no-store',
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) return;
      const v = await res.json();
      if (user !== APP.ME || document.hidden) return;
      if (!user && v.ok && document.querySelector('#auth #recarregar')) {
        await APP.iniciar();
        return;
      }
      if (v.build && v.build !== build) {
        // Confirme a troca para evitar recargas durante a transição entre réplicas.
        if (candidato !== v.build) {
          candidato = v.build;
          setTimeout(verificar, 1500);
          return;
        }
        if (ocupado()) {
          if (!avisou) APP.toast('Nova versão disponível. A atualização aguardará o fim da edição.');
          avisou = true;
          return;
        }
        const ultima = Number(sessionStorage.getItem('imperio-reload'));
        if (Date.now() - ultima < 30000) return;
        sessionStorage.setItem('imperio-reload', String(Date.now()));
        location.reload();
        return;
      }
      candidato = '';
      avisou = false;
      if (!user || !anterior || !v.versao || v.versao === anterior.versao || ocupado()) return;
      const [dados, alertas] = await Promise.all(['/api/dataset', '/api/alertas'].map((p) => API.silencioso('GET', p)));
      if (user !== APP.ME || anterior !== APP.S || ocupado()) return;
      APP.S = dados;
      APP.alertas = alertas;
      APP.render();
    } catch {
      // Durante um deploy ou queda de conexão, mantenha a tela até o próximo ciclo.
    } finally {
      emCurso = false;
    }
  }
  setInterval(verificar, 6000);
  document.addEventListener('visibilitychange', verificar);
  window.addEventListener('online', verificar);
  window.addEventListener('focus', verificar);
  window.addEventListener('pageshow', verificar);
})();
