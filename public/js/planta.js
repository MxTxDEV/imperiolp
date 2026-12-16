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
  APP.previaCasa = async (alvo, p) => {
    await load();
    const { render, fmt } = await import('./planta/desenho.js');
    if (!alvo.isConnected) return;
    const G = window.PlantaMotor, floors = G.levels(p),
      models = floors.map((f,i) => G.floorModel(f, floors[i-1])),
      m = models[0],
      [x, y, X, Y] = m.bounds;
    alvo.innerHTML = `<svg role="img" aria-label="Planta baixa" viewBox="${x - 0.5} ${y - 0.5} ${X - x + 1} ${Y - y + 1}">${render({ ...p, ref: null }, m, [], { mini: true, hideRoof: true })}</svg><small>${floors.length > 1 ? floors.length + ' pavimentos · ' : ''}${models.reduce((s,v) => s + v.rooms.length,0)} ambientes · ${fmt(models.reduce((s,v) => s + v.totals['Útil (m²)'],0))} m² úteis · ${floors.reduce((s,f) => s + f.gaps.length,0)} vãos</small>`;
  };
  APP.planta = async (id, tridimensional = false) => {
    try {
      if (document.querySelector('.pl-editor')) return;
      const obra = APP.by(APP.S.obras, id) || APP.S.casas.find((c) => c.id === id);
      if (!obra) throw Error('Obra indisponível.');
      const [editor, data] = await Promise.all([load(), API.get('/api/plantas/' + id)]);
      await editor.open(obra, data);
      if (tridimensional) document.querySelector('.pl-editor [data-c="3D"]')?.click();
    } catch (e) {
      APP.falha(e);
    }
  };
  document.addEventListener('click', (e) => {
    const id = e.target.closest('[data-planta]')?.dataset.planta;
    if (id) APP.planta(id);
    const modelo = e.target.closest('[data-maquete-casa]');
    if (modelo) APP.planta(modelo.dataset.maqueteCasa, true);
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
