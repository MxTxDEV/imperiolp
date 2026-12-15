const G = require('../public/js/planta/motor');
const wall = (a, b, internal = false) => ({ a, b, h: 3, t: 0.1, id: G.id(), panel: 'modelo', internal });
function polygon(points) {
  return {
    walls: points.map((a, i) => wall(a, points[(i + 1) % points.length])),
    settings: { roof: 'Duas águas', slope: 22, level: 3, spacing: 3, postX: 0.12, postY: 0.12 },
    panels: [{ id: 'modelo', name: 'Teste', h: 0.5, width: 1, t: 0.1 }],
    labels: [],
    gaps: [],
    items: [],
  };
}
function demo() {
  const p = polygon(G.rect([0, 0], [9, 6]));
  p.walls.push(wall([0, 3], [9, 3], true), wall([3, 0], [3, 3], true), wall([6, 0], [6, 6], true));
  G.split(p);
  for (const [i, name] of ['Quarto 1', 'Quarto 2', 'Banheiro', 'Sala', 'Cozinha'].entries())
    p.labels.push({
      id: G.id(),
      name,
      a: [
        [1, 1],
        [4, 1],
        [7, 1],
        [1, 4],
        [7, 4],
      ][i],
    });
  for (const w of p.walls) {
    const door = w.internal || (w.a[1] === 6 && w.b[1] === 6);
    p.gaps.push({
      id: G.id(),
      wall: w.id,
      d: 1,
      width: door ? 0.85 : 1.1,
      sill: door ? 0 : 1,
      h: door ? 2.1 : 1.2,
      kind: door ? 'Porta' : 'Janela',
    });
  }
  p.items.push({ id: G.id(), a: [0, 6], b: [6, 7.5], h: 0.12, kind: 'Varanda' });
  return p;
}
module.exports = { demo, polygon, wall };
