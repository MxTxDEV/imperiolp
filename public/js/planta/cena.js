import * as T from '/vendor/three.module.min.js';
const G = window.PlantaMotor;
export function cena(host, select) {
  const canvas = document.createElement('canvas'),
    gl = canvas.getContext('webgl2', { antialias: true, preserveDrawingBuffer: true });
  if (!gl) {
    host.textContent = 'WebGL 2 indisponível. Use a planta 2D ou ative a aceleração gráfica.';
    return;
  }
  host.replaceChildren(canvas);
  const renderer = new T.WebGLRenderer({ canvas, context: gl, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const world = new T.Scene(),
    cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 50000),
    sun = new T.DirectionalLight(0xfff5da, 2.1);
  world.background = new T.Color(0xe1e7e6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0003;
  world.add(sun, sun.target, new T.HemisphereLight(0xf6fbff, 0xd8cbc2, 1.8));
  let mesh = new T.Group(),
    scale = 1,
    yaw = 0.68,
    pitch = 0.62,
    span = 10,
    tx = 0,
    ty = 0,
    anim,
    drag,
    disposed = false;
  const target = new T.Vector3(),
    boxGeo = new T.BoxGeometry(),
    materials = new Map();
  function material(color, opacity = 1) {
    const k = color + '/' + opacity;
    if (!materials.has(k))
      materials.set(
        k,
        new T.MeshStandardMaterial({
          color,
          roughness: 0.84,
          side: T.DoubleSide,
          transparent: opacity < 1,
          opacity,
          depthWrite: opacity === 1,
        }),
      );
    return materials.get(k);
  }
  function draw() {
    if (disposed) return;
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    const half = (span * 0.77) / scale,
      aspect = w / h,
      x = half * Math.max(1, aspect),
      y = half * Math.max(1, 1 / aspect);
    Object.assign(cam, { left: -x + tx, right: x + tx, top: y + ty, bottom: -y + ty });
    cam.position.setFromSphericalCoords(span * 3, Math.PI / 2 - pitch, yaw).add(target);
    cam.lookAt(target);
    cam.updateProjectionMatrix();
    renderer.render(world, cam);
  }
  const resize = new ResizeObserver(() => {
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    draw();
  });
  resize.observe(host);
  function clear() {
    world.remove(mesh);
    mesh.children.forEach((o) => {
      if (o.geometry !== boxGeo) o.geometry.dispose();
      if (o.isInstancedMesh) o.dispose();
    });
    materials.forEach((m) => m.dispose());
    materials.clear();
    mesh = new T.Group();
  }
  function update(p, m, progress, opt = {}) {
    clear();
    const levels = opt.levels || [{ p, m, progress }];
    const [x, y, X, Y] = G.bounds(levels.flatMap(({ m: { bounds: [a,b,c,d] } }) => [[a,b],[c,d]]));
    const H = levels.reduce((h, floor) => h + G.rise(floor.p), 0);
    span = Math.max(2, Math.hypot(X - x, Y - y), H * 1.8);
    target.set((x + X) / 2, H * 0.4, (y + Y) / 2);
    sun.target.position.copy(target);
    sun.position.copy(target).add(new T.Vector3(span, 2 * span, span * 0.45));
    Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, far: span * 5 });
    sun.shadow.camera.updateProjectionMatrix();
    let z = 0;
    levels.forEach(({ p, m, progress }, index) => {
      const from = mesh.children.length;
      drawLevel(p, m, progress, {
        ...opt, index, upper: index < levels.length - 1,
        selected: index === (opt.index || 0) ? opt.selected : null,
      });
      for (const child of mesh.children.slice(from)) {
        child.position.y += z;
        child.userData.floor = index;
      }
      z += G.rise(p);
    });
    world.add(mesh);
    draw();
  }
  function drawLevel(p, m, progress, opt) {
    const batches = new Map(),
      dummy = new T.Object3D();
    function box(id, a, b, z, h, t, color, alpha = 1) {
      const w = { a, b };
      if (!G.len(w) || !h || !t) return;
      const mat = material(id && opt.selected === id ? '#24b69e' : color, alpha);
      if (!batches.has(mat)) batches.set(mat, []);
      dummy.position.set((a[0] + b[0]) / 2, z + h / 2, (a[1] + b[1]) / 2);
      dummy.rotation.y = -G.angle(w);
      dummy.scale.set(G.len(w), h, t);
      dummy.updateMatrix();
      batches.get(mat).push([dummy.matrix.clone(), id]);
    }
    const [cx, , cy] = target.toArray(),
      r = span * 0.88;
    if (!opt.index) box(null, [cx - r, cy], [cx + r, cy], -0.19, 0.09, 2 * r, 0xaabbab);
    const terra = progress.get('terra');
    if (!opt.index && terra)
      box(
        'terra',
        [cx - r * 0.74, cy],
        [cx - r * 0.74 + 1.48 * r * Math.abs(Math.sign(terra) < 0 ? 1 : terra), cy],
        -0.104,
        0.01,
        r * 1.48,
        0xc9b69b,
        terra < 0 ? 0.16 : 1,
      );
    const visible = new Map();
    for (const e of m.pieces) {
      const v = progress.get(e.id);
      if (!v) continue;
      const f = v < 0 ? 1 : v,
        alpha = v < 0 ? 0.16 : 1,
        w = e.wall,
        id = e.id;
      if (w) {
        if (e.phase === 'fundacao') {
          box(id, w.a, G.at(w, G.len(w) * f), -0.09, 0.09, w.t * 1.45, 0xa8a59f, alpha);
          continue;
        }
        if (opt.hideOuter && !w.internal) continue;
        visible.set(w.id, Math.max(visible.get(w.id) || 0, alpha));
        for (const [a, b, A, B] of e.parts) {
          const d = e.panel && opt.seams ? Math.min(0.009, (A - a) * 0.1, (B - b) * 0.1) : 0;
          box(
            id,
            G.at(w, a + d),
            G.at(w, A - d),
            b + d,
            B - b - 2 * d,
            w.t,
            opt.cuts && e.cropped ? 0xe7a944 : w.color || 0xedebe4,
            alpha,
          );
        }
      } else if (e.item) {
        const i = e.item,
          [a, b, A, B] = G.bounds([i.a, i.b]),
          height = i.kind === 'Escada' && opt.upper ? G.rise(p) : i.h,
          n = i.kind === 'Escada' ? Math.min(100, Math.ceil(height / 0.18)) : 1;
        for (let j = 0; j < n; j++) {
          const h = (height * (j + 1)) / n;
          box(
            id,
            [a, b + ((B - b) * (j + 0.5)) / n],
            [a + (A - a) * f, b + ((B - b) * (j + 0.5)) / n],
            i.kind === 'Varanda' ? -h : 0,
            h,
            (B - b) / n,
            i.color || 0xb4ada2,
            alpha,
          );
        }
      } else if (e.path && !opt.hideRoof) {
        const pts = e.path.slice(0, -1),
          tri = T.ShapeUtils.triangulateShape(
            pts.map(([x, y]) => new T.Vector2(x, y)),
            [],
          );
        const geo = new T.BufferGeometry();
        geo.setAttribute(
          'position',
          new T.Float32BufferAttribute(
            pts.flatMap(([x, y, h]) => [x, h, y]),
            3,
          ),
        );
        geo.setIndex(tri.flat());
        geo.computeVertexNormals();
        // Fechamento vertical ilustrativo das bordas externas inclinadas.
        const base = e.base ?? p.settings.level;
        for (let i = 0; i < pts.length; i++) {
          const [x, y, h] = pts[i],
            [a, b, k] = pts[(i + 1) % pts.length];
          if (
            Math.max(h, k) <= base ||
            m.pieces.some(
              (q) =>
                q !== e &&
                q.path?.some(([u, v], j) => u === a && v === b && q.path[j + 1]?.[0] === x && q.path[j + 1]?.[1] === y),
            )
          )
            continue;
          const face = new T.BufferGeometry();
          face.setAttribute('position', new T.Float32BufferAttribute([x, base, y, x, h, y, a, k, b, a, base, b], 3));
          face.setIndex([0, 1, 2, 0, 2, 3]);
          face.computeVertexNormals();
          const side = new T.Mesh(face, material(0xd8d4c9, alpha * f));
          side.userData.id = id;
          mesh.add(side);
        }
        const roof = new T.Mesh(geo, material(opt.selected === id || opt.selected === e.section ? 0x24b69e : e.color || (e.section ? 0xa0583f : 0x596775), alpha * f));
        roof.userData.id = id;
        roof.castShadow = true;
        mesh.add(roof);
      }
    }
    if (progress.get('fundfloor'))
      for (const poly of m.rooms.flatMap(room => room.surfaces || [room.poly])) {
        const curve = (r) => r.map(([x, y]) => new T.Vector2(x, -y)),
          shape = new T.Shape(curve(poly[0]));
        shape.holes = poly.slice(1).map((r) => new T.Path(curve(r)));
        const floor = new T.Mesh(new T.ShapeGeometry(shape), material(0xd6c9b5, progress.get('fundfloor')));
        floor.rotation.x = -Math.PI / 2;
        floor.receiveShadow = true;
        mesh.add(floor);
      }
    if (opt.final)
      for (const g of p.gaps) {
        const w = p.walls.find((w) => w.id === g.wall);
        if (!visible.has(w.id) || g.kind === 'Abertura') continue;
        box(
          g.id,
          G.at(w, g.d),
          G.at(w, g.d + g.width),
          g.sill,
          g.h,
          w.t * 0.25,
          g.color || (g.kind === 'Porta' ? 0xa37752 : 0x7eb2c4),
          g.kind === 'Porta' ? 1 : 0.45,
        );
      }
    for (const [mat, arr] of batches) {
      const o = new T.InstancedMesh(boxGeo, mat, arr.length);
      o.userData.ids = arr.map(([matrix, id], i) => {
        o.setMatrixAt(i, matrix);
        return id;
      });
      o.castShadow = !mat.transparent;
      o.receiveShadow = true;
      mesh.add(o);
    }
  }
  function view(k) {
    if (k === 'fit') {
      scale = 1;
      tx = ty = 0;
      draw();
      return;
    }
    if (k === '+' || k === '-') {
      scale = Math.max(0.1, Math.min(50, scale * (k === '+' ? 1.2 : 1 / 1.2)));
      draw();
      return;
    }
    const [a, b] = {
      top: [0, 1.57079],
      front: [0, 0],
      side: [Math.PI / 2, 0],
      iso: [0.68, 0.62],
      left: [yaw - 0.55, pitch],
      right: [yaw + 0.55, pitch],
    }[k];
    const start = performance.now(),
      u = yaw,
      v = pitch;
    cancelAnimationFrame(anim);
    function tick(t) {
      const f = 1 - (1 - Math.min(1, (t - start) / 280)) ** 3;
      yaw = u + (a - u) * f;
      pitch = v + (b - v) * f;
      draw();
      if (f < 1) anim = requestAnimationFrame(tick);
    }
    anim = requestAnimationFrame(tick);
  }
  canvas.oncontextmenu = (e) => e.preventDefault();
  canvas.onwheel = (e) => {
    e.preventDefault();
    view(e.deltaY < 0 ? '+' : '-');
  };
  // Toque: dois dedos = pinça para aproximar e afastar; enquanto houver pinça, girar e selecionar ficam suspensos.
  const toques = new Map();
  let pinca = null;
  const abertura = () => {
    const [a, b] = [...toques.values()];
    return Math.hypot(a.x - b.x, a.y - b.y) || 1;
  };
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) canvas.addEventListener(t, (e) => e.preventDefault());
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    if (e.pointerType === 'touch') {
      toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (toques.size >= 2) {
        drag = null;
        pinca = { d: abertura(), s: scale };
        return;
      }
    }
    drag = [e.clientX, e.clientY, yaw, pitch, tx, ty, e.button || e.shiftKey || host.dataset.pan === 'true'];
  };
  canvas.onpointermove = (e) => {
    if (e.pointerType === 'touch' && toques.has(e.pointerId)) {
      toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinca) {
        if (toques.size >= 2) {
          scale = Math.max(0.1, Math.min(50, (pinca.s * abertura()) / pinca.d));
          draw();
        }
        return;
      }
    }
    if (!drag) return;
    const [x, y, a, b, u, v, pan] = drag,
      dx = e.clientX - x,
      dy = e.clientY - y;
    if (pan) {
      tx = u - (dx * (cam.right - cam.left)) / canvas.clientWidth;
      ty = v + (dy * (cam.top - cam.bottom)) / canvas.clientHeight;
    } else {
      yaw = a - dx * 0.009;
      pitch = Math.max(0.01, Math.min(1.57079, b + dy * 0.009));
    }
    draw();
  };
  canvas.onpointercancel = (e) => {
    toques.delete(e.pointerId);
    if (!toques.size) pinca = null;
    drag = null;
  };
  canvas.onpointerup = (e) => {
    if (e.pointerType === 'touch') {
      toques.delete(e.pointerId);
      if (pinca) {
        if (!toques.size) pinca = null;
        drag = null;
        return;
      }
    }
    if (drag && Math.hypot(drag[0] - e.clientX, drag[1] - e.clientY) < 4) {
      const ray = new T.Raycaster();
      ray.setFromCamera({ x: (2 * e.offsetX) / canvas.clientWidth - 1, y: 1 - (2 * e.offsetY) / canvas.clientHeight }, cam);
      for (const h of ray.intersectObjects(mesh.children)) {
        const d = h.object.userData,
          id = d.ids?.[h.instanceId] || d.id;
        if (id) {
          select(id, d.floor);
          break;
        }
      }
    }
    drag = null;
  };
  return {
    view,
    update,
    canvas,
    dispose() {
      disposed = true;
      cancelAnimationFrame(anim);
      resize.disconnect();
      clear();
      boxGeo.dispose();
      sun.shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
