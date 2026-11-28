// R1.4 · Selección con clics reales del ratón. Comprueba que ni la primera selección de un mueble o electrodoméstico
// (cargado o recién colocado) ni abrir o cerrar puertas y cajones dejan la escena desactualizada (sin reconstrucciones
// posteriores), que un cambio pendiente no se oculta, que las ediciones reales sí reconstruyen, que la imagen no cambia
// y que en reposo no se dibuja.
// Proyecto: por defecto, una vivienda mínima (cocina y salón) generada de forma determinista con el catálogo de NuHio y
// cargada por openDraft(), como un archivo importado (migrate incluido). Pruebas ampliadas con los proyectos de
// referencia locales (técnico y representativo grandes v2, carpeta proyectos-referencia/, fuera del repositorio):
//   NUHIO_REFERENCIAS=1 node --test tests/seleccion-real-r14.test.mjs   (si faltan los archivos, la prueba falla)
// Ejecutar: node --test tests/seleccion-real-r14.test.mjs   (Chrome en CHROME_BIN)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, abrirReal, entrarAlEditor, root } from './harness/real-harness.mjs';

const AMPLIADAS = process.env.NUHIO_REFERENCIAS === '1';
const referencia = n => readFileSync(`${root}/proyectos-referencia/${n}.proyecto.json`, 'utf8');
const TECNICO = AMPLIADAS ? { archivo: 'tecnico-grande-v2' } : { minimo: true }, REPRESENTATIVO = AMPLIADAS ? { archivo: 'representativo-grande-v2' } : { minimo: true };
const opciones = { timeout: 240000 };

let browser;
test.before(async () => { browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); });
test.after(async () => { await browser?.close(); });

// Vivienda mínima determinista: cocina (muebles con puertas y electrodomésticos) y salón (muebles sin piezas móviles),
// con pintura de paredes y techos de pintura. Las piezas se separan para que cada una se pueda pulsar.
function proyectoMinimo() {
  S = migrate({ w: [], o: [], i: [], cm: [], ms: [], rooms: [], rv: [], id: 1 }); S.nm = 'Prueba R1.4 · vivienda mínima'; S.pt = '#f1ede4';
  room(0, 0, 500, 400); room(520, 0, 600, 450);
  const poner = (n, x, y, r = 0) => { const e = LIB.find(x => x.n === n); if (!e) throw new Error('Falta en el catálogo: ' + n); S.i.push(Object.assign(JSON.parse(JSON.stringify(e)), { id: nid(), x, y, r, op: [] })); };
  poner('Mueble bajo cocina 60', 80, 60); poner('Mueble bajo cocina 60', 160, 60); poner('Horno', 260, 60); poner('Lavavajillas', 340, 60);
  poner('Frigorífico', 430, 60); poner('Armario 2 puertas', 110, 320, 180);
  poner('Sofá 2 plazas', 700, 120); poner('Mesa de comedor', 920, 120); poner('Planta', 1060, 60); poner('Butaca', 640, 300);
  poner('Puf redondo', 760, 300); poner('Mesa auxiliar', 860, 300); poner('Librería', 960, 280);
  roomsUpdate(); for (const R of S.rooms) R.ceil = { ...(R.ceil || {}), on: true, h: 250, m: null };
  openDraft(JSON.stringify(S));
}

async function editor(fuente) {
  const s = await abrirReal(browser);
  await entrarAlEditor(s.page);
  const texto = fuente.archivo ? referencia(fuente.archivo) : null;
  if (!texto) await s.page.evaluate(`(${proyectoMinimo})()`);
  await s.page.evaluate(async texto => {
    window.__esperar = ms => new Promise(ok => setTimeout(ok, ms));
    if (texto) openDraft(readProjectImport(texto).data); await __esperar(1200);
    $('#sq').value = 'm'; setQ(); showCeil = false; $('#ckc').checked = false; setMode('3d'); await __esperar(400);
    vw('iso'); frameProject(); stopOrbit?.(); oc.enableDamping = false; build3d(); await __esperar(300);
    window.__builds = 0; const b = build3d; window.build3d = function () { __builds++; return b.apply(this, arguments); };
    window.__dibujos = 0; const r = r3.render; r3.render = function () { __dibujos++; return r.apply(this, arguments); };
    window.__recuadros = () => root.children.filter(n => n.userData.selectionOverlay).map(n => n.object?.userData.id).sort((a, b) => a - b);
    window.__modelo = id => root.children.find(n => n.userData.id === id && !n.userData.editorOverlay);
    window.__conMovimiento = new Set(MV.filter(m => S.i.includes(m.it)).map(m => m.it.id));
    // Apunta la cámara a un objeto 3D y devuelve el punto de pantalla y lo que el editor elegiría al hacer clic ahí.
    window.__apuntar = obj => {
      const box = new T.Box3().setFromObject(obj), c = box.getCenter(new T.Vector3()), t = Math.max(80, box.getSize(new T.Vector3()).length() * 1.6);
      oc.target.copy(c); cam.position.set(c.x + t * .5, c.y + t * .8, c.z + t * .7); oc.update(); cam.updateMatrixWorld(true);
      const p = c.clone().project(cam), r = r3.domElement.getBoundingClientRect();
      const rc = new T.Raycaster(); rc.setFromCamera(new T.Vector2(p.x, p.y), cam); const h = pickEditor3D(rc); let mv = null, id = null;
      for (let o = h?.object; o; o = o.parent) { if (o.userData.mv && !mv) mv = o.userData.mv; if (o.userData.id && id == null) id = o.userData.id; }
      requestPlanGpu?.(); return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height, id, mv: !!mv, k: mv?.k };
    };
    // Primer objeto que cumple el filtro y que un clic en su centro selecciona (y abre, si debe tener movimiento).
    window.__objetivo = (filtro, conMovimiento) => {
      for (const it of S.i) { if (it.hid || it.lk || !filtro(it)) continue;
        const objs = conMovimiento ? MV.filter(m => m.it === it).map(m => m.o) : [__modelo(it.id)];
        for (const o of objs) { if (!o) continue; const p = __apuntar(o); if (p.id === it.id && p.mv === !!conMovimiento) return { ...p, n: it.n, t: it.t }; } }
      return null;
    };
    window.__foto = async () => { keepRendering(); await __esperar(1200); const c = document.createElement('canvas'); c.width = r3.domElement.width; c.height = r3.domElement.height; const x = c.getContext('2d'); x.drawImage(r3.domElement, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
    window.__comparar = (a, b) => { let n = 0; for (let k = 0; k < a.length; k += 4) if (Math.max(Math.abs(a[k] - b[k]), Math.abs(a[k + 1] - b[k + 1]), Math.abs(a[k + 2] - b[k + 2])) > 8) n++; return n / (a.length / 4); };
  }, texto);
  const clic = async p => { await s.page.mouse.click(p.x, p.y); await s.page.waitForTimeout(120); };
  const escape = async () => { await s.page.keyboard.press('Escape'); await s.page.waitForTimeout(120); };
  const estado = () => s.page.evaluate(() => ({ builds: __builds, alDia: scene3dCurrent(), sel: sel ? sel.k + ':' + sel.id : null, recuadros: __recuadros() }));
  return { s, clic, escape, estado };
}
const sinErrores = s => s.errores.filter(e => !e.startsWith('dialog:'));

test('muebles normales: primera selección y siguientes, con clics reales, sin reconstruir', opciones, async () => {
  const { s, clic, escape, estado } = await editor(TECNICO);
  const vistos = new Set(), objetivos = [];
  for (let k = 0; k < 4; k++) objetivos.push(await s.page.evaluate(v => __objetivo(it => !__conMovimiento.has(it.id) && it.t !== 'app' && !v.includes(it.id), false), [...vistos]).then(o => { if (o) vistos.add(o.id); return o; }));
  assert.ok(objetivos.every(Boolean), 'cuatro muebles sin piezas móviles seleccionables');
  for (const o of objetivos) {
    await s.page.evaluate(id => __apuntar(__modelo(id)), o.id); await s.page.waitForTimeout(100);
    await clic(o); const a = await estado();
    assert.equal(a.sel, 'i:' + o.id, 'selecciona ' + o.n); assert.deepEqual(a.recuadros, [o.id], 'recuadro de ' + o.n); assert.ok(a.alDia, 'escena al día tras seleccionar ' + o.n);
    await clic(o); await escape(); const b = await estado();
    assert.equal(b.sel, null); assert.deepEqual(b.recuadros, []); assert.ok(b.alDia, 'escena al día tras deseleccionar ' + o.n);
  }
  assert.equal((await estado()).builds, 0, 'ninguna reconstrucción');
  assert.deepEqual(sinErrores(s), []);
  await s.ctx.close();
});

test('puertas y cajones: abrir y cerrar con clics, seleccionar durante y después de la animación, sin reconstruir ni perder la imagen', opciones, async () => {
  const { s, clic, escape, estado } = await editor(TECNICO);
  const puerta = await s.page.evaluate(() => __objetivo(it => it.t !== 'app', true));
  const mueble = await s.page.evaluate(id => __objetivo(it => !__conMovimiento.has(it.id) && it.t !== 'app' && it.id !== id, false), puerta?.id);
  assert.ok(puerta && mueble, 'una pieza con puerta o cajón y un mueble normal');
  const v = () => s.page.evaluate(([id, k]) => { const m = MV.find(m => m.it.id === id && m.k === k); return { v: m.v, op: !!m.it.op[k] }; }, [puerta.id, puerta.k]);
  for (const accion of ['abrir', 'cerrar']) {
    await s.page.evaluate(id => __apuntar(MV.find(m => m.it.id === id).o), puerta.id); await s.page.waitForTimeout(100);
    const p = await s.page.evaluate(([id, k]) => __apuntar(MV.find(m => m.it.id === id && m.k === k).o), [puerta.id, puerta.k]);
    await s.page.mouse.click(p.x, p.y); await s.page.waitForTimeout(40);
    const tras = await estado(), durante = await v();
    assert.equal(durante.op, accion === 'abrir', accion + ': cambia op');
    assert.ok(tras.alDia, accion + ': la escena sigue al día');
    // Durante la animación: seleccionar otro mueble y deseleccionar.
    const enCurso = durante.v > .02 && durante.v < .98;
    const m = await s.page.evaluate(id => __apuntar(__modelo(id)), mueble.id);
    await clic(m); const s1 = await estado(); const vMedio = (await v()).v;
    assert.equal(s1.sel, 'i:' + mueble.id); assert.deepEqual(s1.recuadros, [mueble.id]); assert.ok(s1.alDia, accion + ': al día tras seleccionar otro durante la animación');
    await escape(); assert.ok((await estado()).alDia);
    await s.page.waitForFunction(([id, k, o]) => { const m = MV.find(m => m.it.id === id && m.k === k); return o ? m.v > .99 : m.v < .01; }, [puerta.id, puerta.k, accion === 'abrir'], { timeout: 30000 });
    // Después de la animación.
    await clic(m); await escape(); const s2 = await estado();
    assert.ok(s2.alDia && s2.sel === null, accion + ': al día después de la animación');
    s.animacion = { ...(s.animacion || {}), [accion]: { enCurso, vAlSeleccionar: vMedio } };
  }
  assert.equal((await estado()).builds, 0, 'ninguna reconstrucción al abrir, cerrar, seleccionar ni deseleccionar');
  assert.ok(Object.values(s.animacion).some(a => a.enCurso), 'al menos una selección ocurrió con la animación en curso');
  // Imagen: abierta en vivo frente a reconstruida desde cero.
  await s.page.evaluate(([id, k]) => { const m = MV.find(m => m.it.id === id && m.k === k); toggleMotionLive(m); }, [puerta.id, puerta.k]);
  await s.page.waitForFunction(([id, k]) => MV.find(m => m.it.id === id && m.k === k).v > .99, [puerta.id, puerta.k], { timeout: 30000 });
  const dif = await s.page.evaluate(async () => { const a = await __foto(); build3d(); const b = await __foto(); return __comparar(a, b); });
  assert.ok(dif < .001, 'la puerta abierta en vivo y reconstruida se ven igual (' + (dif * 100).toFixed(3) + ' % de píxeles)');
  assert.deepEqual(sinErrores(s), []);
  await s.ctx.close();
});

test('electrodomésticos: la primera selección no cambia el proyecto ni reconstruye; la migración conserva los materiales', opciones, async () => {
  const { s, clic, escape, estado } = await editor(TECNICO);
  const r = await s.page.evaluate(() => {
    const apps = S.i.filter(it => it.t === 'app' && it.cfg);
    // Idempotencia y respeto de materiales elegidos.
    const propio = { g: 'negro mate' }, cfg = { fin: 'blanco', mat: propio }; normalizeApplianceMaterial(cfg);
    const sinMat = { fin: 'blanco' }; normalizeApplianceMaterial(sinMat); const una = JSON.stringify(sinMat); normalizeApplianceMaterial(sinMat);
    return { total: apps.length, conMat: apps.filter(it => it.cfg.mat).length, propioIntacto: cfg.mat === propio && cfg.mat.g === 'negro mate', regla: sinMat.mat.g, idempotente: una === JSON.stringify(sinMat) };
  });
  assert.ok(r.total > 0); assert.equal(r.conMat, r.total, 'todos los electrodomésticos llegan normalizados');
  assert.ok(r.propioIntacto, 'respeta un material propio'); assert.equal(r.regla, 'blanco', 'usa fin como en el panel'); assert.ok(r.idempotente);
  // Primera selección por API (sin pulsar en una puerta) y con un clic real.
  const sinCambios = await s.page.evaluate(() => { const ids = S.i.filter(it => it.t === 'app').map(it => it.id), antes = JSON.stringify(S, scene3dEquivalentEmpty);
    for (const id of ids) { sel = { k: 'i', id }; selPart = null; refreshSelection(); } sel = null; refreshSelection(); return { antes: antes === JSON.stringify(S, scene3dEquivalentEmpty), alDia: scene3dCurrent(), n: ids.length }; });
  assert.ok(sinCambios.antes, 'seleccionar electrodomésticos no cambia S (salvo partColors/pbr vacíos, equivalentes)'); assert.ok(sinCambios.alDia);
  const app = await s.page.evaluate(() => __objetivo(it => it.t === 'app', false) || __objetivo(it => it.t === 'app', true));
  assert.ok(app, 'un electrodoméstico seleccionable con el ratón');
  await clic(app); await escape(); await clic(app); await escape();
  const e = await estado(); assert.ok(e.alDia); assert.equal(e.builds, 0, 'ninguna reconstrucción');
  assert.deepEqual(sinErrores(s), []);
  await s.ctx.close();
});

test('selección múltiple, cambios de vista, cambios pendientes, ediciones reales y reposo', opciones, async () => {
  const { s, clic, escape, estado } = await editor(REPRESENTATIVO);
  const puerta = await s.page.evaluate(() => __objetivo(it => true, true));
  assert.ok(puerta, 'una pieza con puerta o cajón');
  // Abrir y cambiar de vista 2D → dual → 3D con los botones reales.
  await clic(puerta);
  for (const id of ['#mv2', '#mvDual']) { await s.page.click(id); await s.page.waitForTimeout(250); }
  await s.page.evaluate(() => setMode('3d')); await s.page.waitForTimeout(250);
  let e = await estado(); assert.equal(e.builds, 0, 'cambiar de vista tras abrir no reconstruye'); assert.ok(e.alDia);
  // Selección múltiple.
  const ids = await s.page.evaluate(() => { const ids = S.i.filter(it => !it.hid).slice(0, 3).map(it => it.id); selectPlanItems(new Set(ids)); refreshSelection(); return ids; });
  e = await estado(); assert.deepEqual(e.recuadros, [...ids].sort((a, b) => a - b)); assert.equal(e.builds, 0);
  await escape();
  // Cambio pendiente: no lo oculta abrir una puerta; la siguiente selección reconstruye una vez.
  await s.page.evaluate(() => { S.i.find(it => !it.hid).x += 0.5; });
  const p = await s.page.evaluate(([id, k]) => __apuntar(MV.find(m => m.it.id === id && m.k === k).o), [puerta.id, puerta.k]);
  await s.page.mouse.click(p.x, p.y); await s.page.waitForTimeout(120);
  e = await estado(); assert.equal(e.alDia, false, 'el cambio pendiente sigue detectado tras abrir'); assert.equal(e.builds, 0);
  await escape(); e = await estado(); assert.equal(e.builds, 1, 'la siguiente selección reconstruye una vez'); assert.ok(e.alDia);
  // Edición real con el teclado: Supr borra el mueble seleccionado y reconstruye.
  const normal = await s.page.evaluate(() => __objetivo(it => !__conMovimiento.has(it.id) && it.t !== 'app', false));
  await clic(normal); const antes = await s.page.evaluate(() => S.i.length);
  await s.page.keyboard.press('Delete'); await s.page.waitForTimeout(300);
  e = await estado(); const despues = await s.page.evaluate(() => S.i.length);
  assert.equal(despues, antes - 1, 'Supr borra el mueble'); assert.ok(e.builds >= 2, 'la edición reconstruye'); assert.ok(e.alDia);
  // Reposo: sin animaciones ni interacción, el editor deja de dibujar.
  await s.page.waitForFunction(() => MV.every(m => Math.abs((m.it.op[m.k] ? 1 : 0) - m.v) < .01), null, { timeout: 30000 });
  const reposo = await s.page.evaluate(async () => { await __esperar(2500); const d0 = __dibujos; await __esperar(1500); return __dibujos - d0; });
  assert.ok(reposo <= 1, 'en reposo no se dibuja (' + reposo + ' fotogramas en 1,5 s)');
  assert.deepEqual(sinErrores(s), []);
  await s.ctx.close();
});

test('electrodoméstico nuevo colocado con el ratón: llega normalizado, respeta un material propio, se ve igual y su primera selección no reconstruye', opciones, async () => {
  const { s, escape, estado } = await editor({ minimo: true });
  await s.page.evaluate(async () => { setMode('2d'); await __esperar(300); });
  // Igual que «Colocar en proyecto» de la ficha: copia de la entrada del catálogo y herramienta de colocación.
  const colocar = async (wx, wy, mat) => {
    const p = await s.page.evaluate(([wx, wy, mat]) => { const e = LIB.find(x => x.n === 'Lavavajillas');
      place = Object.assign({ op: [], ang: 100, fl: false, lk: false, hid: false, r: 0 }, JSON.parse(JSON.stringify(e))); if (mat) place.cfg.mat = mat; place.id = null; tool = 'place';
      const r = c2.getBoundingClientRect(); return { x: r.left + wx * k + ox, y: r.top + wy * k + oy, n: S.i.length }; }, [wx, wy, mat]);
    await s.page.mouse.move(p.x, p.y); await s.page.mouse.move(p.x + 1, p.y); await s.page.mouse.click(p.x + 1, p.y); await s.page.waitForTimeout(400);
    return s.page.evaluate(n => ({ creados: S.i.length - n, it: S.i.at(-1), catalogo: LIB.find(x => x.n === 'Lavavajillas').cfg }), p.n);
  };
  const a = await colocar(1000, 400), b = await colocar(620, 400, { g: 'negro mate' });
  assert.equal(a.creados, 1, 'se coloca el electrodoméstico'); assert.equal(b.creados, 1);
  assert.deepEqual(a.it.cfg.mat, { g: 'acero' }, 'llega con el acabado del panel (fin)');
  assert.deepEqual(b.it.cfg.mat, { g: 'negro mate' }, 'respeta un material propio');
  assert.equal(a.catalogo.mat, undefined, 'la entrada del catálogo no se modifica');
  // 3D: la primera selección del nuevo y su deselección no cambian la clave ni reconstruyen.
  const r = await s.page.evaluate(async id => { setMode('3d'); await __esperar(400); if (!scene3dCurrent()) build3d(); const b0 = __builds;
    sel = { k: 'i', id }; selPart = null; refreshSelection(); const alSeleccionar = scene3dCurrent(); sel = null; refreshSelection();
    return { builds: __builds - b0, alSeleccionar, alDia: scene3dCurrent() }; }, a.it.id);
  assert.equal(r.builds, 0, 'ninguna reconstrucción'); assert.ok(r.alSeleccionar && r.alDia);
  await escape(); assert.ok((await estado()).alDia);
  // Apariencia: con el acabado normalizado y sin él, la imagen es la misma.
  const dif = await s.page.evaluate(async id => { const it = S.i.find(x => x.id === id); __apuntar(__modelo(id)); const A = await __foto();
    const mat = it.cfg.mat; delete it.cfg.mat; build3d(); const B = await __foto(); it.cfg.mat = mat; build3d(); return __comparar(A, B); }, a.it.id);
  assert.equal(dif, 0, 'misma imagen con y sin el acabado normalizado');
  assert.deepEqual(sinErrores(s), []);
  await s.ctx.close();
});
