(() => {
  let ready, scene;
  function load() {
    return (ready ||= (async () => {
      for (const src of ['/vendor/polygon-clipping.umd.min.js', '/js/planta/motor.js'])
        await new Promise((ok, no) => {
          const script = document.createElement('script');
          script.onload = ok;
          script.onerror = () => no(Error('Falha ao carregar a geometria.'));
          script.src = src;
          document.head.append(script);
        });
      return import('/js/planta/editor.js');
    })().catch((e) => {
      ready = null;
      throw e;
    }));
  }
  APP.planta = async (id) => {
    try {
      if (document.querySelector('.pl-editor')) return;
      const obra = APP.by(APP.S.obras, id) || APP.S.casas.find(c=>c.id===id);
      if (!obra) throw Error('Obra indisponível.');
      const [editor, data] = await Promise.all([load(), API.get('/api/plantas/' + id)]);
      await editor.open(obra, data);
    } catch (e) {
      APP.falha(e);
    }
  };
  document.addEventListener('click', (e) => {
    const id = e.target.closest('[data-planta]')?.dataset.planta;
    if (id) APP.planta(id);
  });
  async function montar() {
    const host = document.querySelector('[data-maquete]');
    if (scene?.host === host) return;
    scene?.dispose();
    scene = null;
    if (!host) return;
    try {
      const id = host.dataset.maquete,
        o = APP.by(APP.S.obras, id),
        data = await API.get('/api/plantas/' + id);
      const editor = await load();
      if (!host.isConnected || scene?.host === host) return;
      scene = { host, ...(await editor.preview(host, o, data)) };
    } catch (e) {
      host.textContent = e.message;
    }
  }
  APP.hooks.push(montar);
  APP.montarPlanta = montar;
})();
