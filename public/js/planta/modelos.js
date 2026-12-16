// Galeria de modelos de planta: escolhe o modelo pela imagem e, se tiver mais de um andar, qual andar editar.
// Modelos prontos (lidos do PDF do magicplan) trazem a imagem original; os salvos pelos usuários usam a miniatura do desenho.
import { sheet } from './desenho.js';

const esc = (s) => APP.esc(String(s ?? ''));
const andaresTxt = (n) => (n === 1 ? '1 andar' : n + ' andares');
const m2 = (n) => Math.round(n).toLocaleString('pt-BR');

function miniatura(andar) {
  if (andar.img) return `<img src="${esc(andar.img)}" alt="" loading="lazy">`;
  try {
    return sheet(andar.p, window.PlantaMotor.model(andar.p), '', true);
  } catch {
    return '<span class="pl-gal-vazio">Sem prévia</span>';
  }
}
function resumo(m) {
  const area = m.area ?? m.andares.reduce((s, a) => s + (a.area || 0), 0);
  return [andaresTxt(m.andares.length), m.quartos ? m.quartos + (m.quartos === 1 ? ' quarto' : ' quartos') : '', area ? m2(area) + ' m²' : '']
    .filter(Boolean)
    .join(' · ');
}

// abre a galeria; escolher(modelo, índiceDoAndar, comFundo) aplica a planta
export function galeria(root, lista, escolher) {
  const dialog = document.createElement('dialog');
  dialog.className = 'pl-dimensions pl-galeria';
  dialog.setAttribute('aria-labelledby', 'gal-title');
  const contagem = (f) => lista.filter(f).length;
  const filtros = [
    ['todos', 'Todos', () => true],
    ['1', '1 andar', (m) => m.andares.length === 1],
    ['2', '2 andares', (m) => m.andares.length === 2],
    ['3', '3 ou mais', (m) => m.andares.length >= 3],
  ];
  let filtro = 'todos',
    aberto = null;
  dialog.innerHTML = `<form method="dialog">
 <header><h3 id="gal-title">Modelos de planta</h3><button type="button" data-fechar aria-label="Fechar">✕</button></header>
 <div class="pl-gal-filtros" role="group" aria-label="Andares">${filtros
   .map(([k, n, f]) => `<button type="button" data-filtro="${k}" class="${k === filtro ? 'sel' : ''}">${n} <small>${contagem(f)}</small></button>`)
   .join('')}</div>
 <div class="pl-pair"><label>Buscar<input data-busca placeholder="Nome, quartos, origem…"></label>
 <label>Quartos<select data-quartos><option value="">Todos</option>${[1, 2, 3, 4, 5].map((n) => `<option value="${n}">${n}${n === 5 ? ' ou mais' : ''}</option>`).join('')}</select></label></div>
 <div class="pl-gal-lista" data-lista></div>
 <label class="pl-gal-fundo"><input type="checkbox" data-fundo checked> Colocar o desenho original de fundo para conferir (dá para ocultar ou remover depois em Desenho → Referência)</label>
 </form>`;
  const $ = (q) => dialog.querySelector(q),
    lista$ = $('[data-lista]');
  function cartoes() {
    if (aberto) {
      const m = aberto;
      lista$.innerHTML =
        `<div class="pl-gal-passo"><button type="button" data-voltar>← Voltar</button><p><b>${esc(m.nome)}</b><br>Escolha o andar que quer editar.</p></div>` +
        m.andares
          .map(
            (a, i) =>
              `<button type="button" class="pl-gal-card" data-andar="${i}"><span class="pl-gal-img">${miniatura(a)}</span><b>${esc(a.nome || i + 1 + 'º andar')}</b></button>`,
          )
          .join('');
      return;
    }
    const busca = $('[data-busca]').value.trim().toLowerCase(),
      q = +$('[data-quartos]').value,
      f = filtros.find(([k]) => k === filtro)[2];
    const vis = lista
      .map((m, i) => [m, i])
      .filter(
        ([m]) =>
          f(m) &&
          (!q || (q === 5 ? m.quartos >= 5 : m.quartos === q)) &&
          (!busca || (m.nome + ' ' + (m.origem || '') + ' ' + resumo(m)).toLowerCase().includes(busca)),
      );
    lista$.innerHTML =
      vis
        .map(
          ([m, i]) =>
            `<button type="button" class="pl-gal-card" data-modelo="${i}" title="${esc(m.origem || m.nome)}"><span class="pl-gal-img">${miniatura(m.andares[0])}${
              m.andares.length > 1 ? `<i class="pl-gal-tag">${andaresTxt(m.andares.length)}</i>` : ''
            }</span><b>${esc(m.nome)}</b><small>${esc(resumo(m))}${m.origem ? '<br>' + esc(m.origem) : ''}</small></button>`,
        )
        .join('') || '<p>Nenhum modelo encontrado.</p>';
  }
  dialog.onclick = (e) => {
    e.stopPropagation(); // os botões do editor (fora da galeria) não devem tratar estes cliques
    const b = e.target.closest('button');
    if (e.target === dialog || b?.dataset.fechar !== undefined) return dialog.close();
    if (!b) return;
    if (b.dataset.filtro) {
      filtro = b.dataset.filtro;
      dialog.querySelectorAll('[data-filtro]').forEach((x) => x.classList.toggle('sel', x === b));
    }
    if (b.dataset.voltar !== undefined) aberto = null;
    if (b.dataset.modelo) {
      const m = lista[+b.dataset.modelo];
      if (m.andares.length === 1) return fim(m, 0);
      aberto = m;
    }
    if (b.dataset.andar) return fim(aberto, +b.dataset.andar);
    cartoes();
  };
  dialog.oninput = cartoes;
  async function fim(m, i) {
    const fundo = $('[data-fundo]').checked;
    dialog.close();
    await escolher(m, i, fundo);
  }
  dialog.onclose = () => dialog.remove();
  root.append(dialog);
  cartoes();
  dialog.showModal();
  $('[data-busca]').focus();
}

// salvar a planta atual como modelo novo ou como mais um andar de um modelo salvo
export function salvarComo(root, meus, salvar) {
  const dialog = document.createElement('dialog');
  dialog.className = 'pl-dimensions';
  dialog.innerHTML = `<form>
 <h3>Salvar cópia como modelo</h3>
 <label>Onde<select name="modelo"><option value="">Modelo novo</option>${meus
   .map((m) => `<option value="${esc(m.id)}">Novo andar de: ${esc(m.nome)} (${andaresTxt(m.andares.length)})</option>`)
   .join('')}</select></label>
 <label data-nome>Nome do modelo<input name="nome" maxlength="100"></label>
 <label>Andar<input name="andar" maxlength="40" placeholder="Ex. Térreo, 1º andar, 2º andar"></label>
 <p role="alert"></p>
 <div class="pl-row"><button type="button">Cancelar</button><button class="primary">Salvar</button></div></form>`;
  const form = dialog.querySelector('form'),
    f = form.elements;
  const ajustar = () => {
    const m = meus.find((x) => x.id === f.modelo.value);
    dialog.querySelector('[data-nome]').hidden = !!m;
    f.andar.value = m ? m.andares.length + 'º andar' : f.andar.value || 'Térreo';
  };
  f.modelo.onchange = ajustar;
  dialog.onclick = (e) => e.stopPropagation();
  ajustar();
  form.querySelector('.pl-row button').onclick = () => dialog.close();
  form.onsubmit = async (e) => {
    e.preventDefault();
    try {
      if (!f.modelo.value && !f.nome.value.trim()) throw Error('Informe o nome do modelo.');
      await salvar({ modelo: f.modelo.value || undefined, nome: f.nome.value.trim(), andar: f.andar.value.trim() });
      dialog.close();
    } catch (error) {
      form.querySelector('[role=alert]').textContent = error.message;
    }
  };
  dialog.onclose = () => dialog.remove();
  root.append(dialog);
  dialog.showModal();
  (f.nome.closest('[hidden]') ? f.andar : f.nome).focus();
}

// imagem do servidor -> data URL (a referência da planta é guardada junto da revisão)
export async function comoDataUrl(url) {
  const r = await fetch(url, { credentials: 'same-origin' });
  if (!r.ok) throw Error('Imagem do modelo indisponível.');
  const blob = await r.blob();
  return await new Promise((ok, erro) => {
    const fr = new FileReader();
    fr.onload = () => ok(fr.result);
    fr.onerror = () => erro(fr.error);
    fr.readAsDataURL(blob);
  });
}
