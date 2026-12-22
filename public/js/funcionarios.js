/* Importação da planilha de funcionários: lê todas as abas (CLT, Terceiros, Corretores…) e mostra a prévia calculada pelo servidor. */
(() => {
  'use strict';
  const { $, esc, can, modal } = APP;
  const chave = s => String(s || '').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim().replace(/\s+/g,' ');
  // título da coluna (sem acento) → campo. A ordem das colunas pode mudar de uma aba para outra.
  const COLUNAS = [['nome', /^nome( completo)?$/], ['fantasia', /^nome fantasia$/], ['cpf', /^cpf$/], ['cnpj', /^cnpj$/], ['cargo', /^(cargo|funcao)/], ['unidade', /^(empresa|unidade)/],
    ['vinculo', /^vinculo$/], ['status', /^situacao$/], ['obra', /obra$/], ['salario', /^salario/], ['admissao', /^admissao$/], ['telefone', /^telefone$/], ['email', /^e-?mail$/], ['creci', /^creci$/]];
  const LETRAS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  const daAba = nome => (/terceir/.test(chave(nome)) ? 'Terceiro' : /corretor/.test(chave(nome)) ? 'Corretor' : /clt/.test(chave(nome)) ? 'CLT' : '');
  const data = v => {
    if (/^\d+(\.\d+)?$/.test(v)) return new Date(Math.round((Number(v) - 25569) * 864e5)).toISOString().slice(0,10);
    const m = v.match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return m ? `${m[3]}-${m[2]}-${m[1]}` : v;
  };
  async function ler(file) {
    const lista = [];
    for (const { nome, linhas } of await APP.lerAbas(file)) {
      const i = linhas.findIndex(({ valor }) => /^nome( completo)?$/.test(chave(valor('A'))));
      if (i < 0) continue;
      const mapa = new Map();
      for (const L of LETRAS) { const t = chave(linhas[i].valor(L)), c = t && COLUNAS.find(([k,re]) => re.test(t) && !mapa.has(k)); if (c) mapa.set(c[0], L); }
      for (const { valor } of linhas.slice(i+1)) {
        const p = Object.fromEntries([...mapa].map(([k,L]) => [k, valor(L)]).filter(([,v]) => v));
        if (!Object.keys(p).length) continue;
        p.vinculo ||= daAba(nome);
        if (p.admissao) p.admissao = data(p.admissao);
        if (p.salario) p.salario = /^\d+(\.\d+)?$/.test(p.salario) ? Math.round(Number(p.salario)*100)/100 : APP.parseMoney(p.salario);
        lista.push(p);
      }
    }
    if (!lista.length) throw Error('Nenhum funcionário encontrado. A coluna A precisa ter o título “Nome completo”.');
    return lista;
  }
  const ROTULO = { novo:['Novo','green'], completado:['Completar campos vazios','blue'], existente:['Já cadastrado','gray'] };
  APP.ACT.importarFuncionarios = () => {
    if (!can('funcionarios:criar')) return;
    modal('Importar funcionários', `<label>Planilha do Excel (.xlsx)<input id="funXlsx" type="file" accept=".xlsx"></label>
      <p class="sm mut">Todas as abas são lidas. Quem já está cadastrado não é duplicado: só recebe os campos que estavam vazios. Sem situação informada, entra como Ativo.</p><div id="funPrevia" aria-live="polite"></div>`,
      '<button class="btn ghost" data-close>Cancelar</button><button class="btn" id="funOk" disabled>Confirmar importação</button>', true);
    const input = $('#funXlsx'), previa = $('#funPrevia'), ok = $('#funOk'), url = '/api/funcionarios/importar';
    input.onchange = async () => {
      ok.disabled = true; previa.textContent = '';
      if (!input.files[0]) return;
      input.disabled = true;
      try {
        const lista = await ler(input.files[0]), r = await API.post(url, { lista, simular:true });
        const avisos = r.itens.filter(i => i.avisos.length).length;
        previa.innerHTML = `<p><b>${r.novos} novo(s)</b> · ${r.completados} para completar · ${r.existentes} já cadastrado(s)${avisos ? ` · <span class="down">${avisos} com aviso</span>` : ''}</p>
          <div class="tw"><table><thead><tr><th>Nome</th><th>Cargo / função</th><th>Vínculo</th><th>Empresa / unidade</th><th>Resultado</th></tr></thead><tbody>${r.itens.map(i => `<tr><td><b>${esc(i.nome)}</b>${i.avisos.map(a => `<br><small class="down">${esc(a)}</small>`).join('')}</td>
          <td>${esc(i.cargo || '—')}</td><td>${esc(i.vinculo)}</td><td>${esc(i.unidade || '—')}</td><td><span class="pill c-${ROTULO[i.acao][1]}">${ROTULO[i.acao][0]}</span></td></tr>`).join('')}</tbody></table></div>`;
        ok.disabled = !(r.novos + r.completados);
        ok.onclick = async () => {
          ok.disabled = input.disabled = true;
          const f = await APP.agir(() => API.post(url, { lista }), x => `${x.novos} cadastrado(s) · ${x.completados} completado(s) · ${x.existentes} já existente(s)`);
          if (f) APP.closeModal(); else ok.disabled = input.disabled = false;
        };
      } catch (e) { previa.textContent = e.message || 'Não foi possível ler o arquivo.'; }
      finally { input.disabled = false; }
    };
  };
})();
