// R1.4 · Lado 2D de la vista dual y botones de calidad, con clics reales.
//  B) En la vista dual, seleccionar desde el plano (clic, Mayús, recuadro, Escape) no reconstruye y los recuadros del 3D
//     siguen la selección; arrastrar un mueble reconstruye una vez al terminar y deja ambas vistas sincronizadas.
//  C) Pulsar la calidad activa o cambiar de vista sin cambios no reconstruye; cambiar de calidad reconstruye una vez;
//     un cambio pendiente sigue reconstruyendo. La imagen y el estado gráfico (materiales, luces, sombras, techos,
//     capas, cámara) son idénticos a los de una reconstrucción completa de referencia.
// Proyecto: vivienda mínima determinista (harness/vivienda-minima.mjs). Con NUHIO_REFERENCIAS=1, técnico grande v2 local.
// Ejecutar: node --test tests/plano-dual-calidad-r14.test.mjs   (Chrome en CHROME_BIN)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, abrirReal, entrarAlEditor, root } from './harness/real-harness.mjs';
import { proyectoMinimo } from './harness/vivienda-minima.mjs';

const AMPLIADAS = process.env.NUHIO_REFERENCIAS === '1';
let browser;
test.before(async () => { browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); });
test.after(async () => { await browser?.close(); });
const sinErrores = s => s.errores.filter(e => !e.startsWith('dialog:'));
const opciones = { timeout: 240000 };

async function editor() {
  const s = await abrirReal(browser);
  await entrarAlEditor(s.page);
  if (AMPLIADAS) await s.page.evaluate(t => openDraft(readProjectImport(t).data), readFileSync(`${root}/proyectos-referencia/tecnico-grande-v2.proyecto.json`, 'utf8'));
  else await s.page.evaluate(`(${proyectoMinimo})()`);
  await s.page.evaluate(async () => {
    window.__esperar = ms => new Promise(ok => setTimeout(ok, ms)); await __esperar(800);
    $('#sq').value = 'm'; setQ(); showCeil = false; $('#ckc').checked = false; setMode('3d'); build3d(); await __esperar(300);
    window.__builds = 0; const b = build3d; window.build3d = function () { __builds++; return b.apply(this, arguments); };
    window.__recuadros = () => root.children.filter(n => n.userData.selectionOverlay).map(n => n.object?.userData.id).sort((a, b) => a - b);
    window.__plano = id => { const it = S.i.find(i => i.id === id), r = c2.getBoundingClientRect(); return { x: r.left + it.x * k + ox, y: r.top + it.y * k + oy }; };
    // Muebles del salón visibles y pulsables en el plano (sin piezas móviles), de mayor a menor.
    window.__muebles = () => { const r = c2.getBoundingClientRect(), enPantalla = it => { const x = r.left + it.x * k + ox, y = r.top + it.y * k + oy; return x > r.left + 20 && x < r.right - 20 && y > r.top + 20 && y < r.bottom - 20; };
      return S.i.filter(it => !it.hid && !it.lk && it.e == 0 && it.t !== 'app' && enPantalla(it) && planFurnitureAt(it.x, it.y)?.id === it.id).sort((a, b) => b.w * b.d - a.w * a.d).map(it => it.id); };
  });
  const estado = () => s.page.evaluate(() => ({ builds: __builds, alDia: scene3dCurrent(), sel: sel ? (sel.k === 'group' ? 'group:' + [...sel.ids].sort((a, b) => a - b).join(',') : sel.k + ':' + sel.id) : null, recuadros: __recuadros() }));
  const reiniciar = () => s.page.evaluate(() => { __builds = 0; });
  return { s, estado, reiniciar };
}

test('dual, lado 2D: clic, Mayús, recuadro y Escape sin reconstruir; los recuadros del 3D siguen la selección', opciones, async () => {
  const { s, estado, reiniciar } = await editor();
  await s.page.click('#mvDual'); await s.page.waitForTimeout(600);
  // Plano a una escala de trabajo, centrado en la estancia del sofá (con el proyecto entero a la escala mínima, un clic
  // cae sobre las cotas de las paredes y abre «Longitud de la pared», comportamiento existente).
  await s.page.evaluate(() => { frameProject(); const it = S.i.find(i => /Sofá/.test(i.n)), R = S.rooms.find(r => r.poly && inPoly(it.x, it.y, r.poly)), xs = R.poly.map(p => p[0]), ys = R.poly.map(p => p[1]);
    k = Math.max(k, .6); ox = c2.clientWidth / 2 - (Math.min(...xs) + Math.max(...xs)) / 2 * k; oy = c2.clientHeight / 2 - (Math.min(...ys) + Math.max(...ys)) / 2 * k; draw(); }); await s.page.waitForTimeout(300);
  assert.ok((await estado()).alDia, 'la escena está al día al entrar en dual');
  await reiniciar();
  const ids = await s.page.evaluate(() => __muebles().slice(0, 3));
  assert.equal(ids.length, 3, 'tres muebles pulsables en el plano');
  for (const id of ids) {
    const p = await s.page.evaluate(id => __plano(id), id);
    await s.page.mouse.click(p.x, p.y); await s.page.waitForTimeout(200);
    const e = await estado(); assert.equal(e.sel, 'i:' + id); assert.deepEqual(e.recuadros, [id], 'recuadro en el 3D'); assert.ok(e.alDia);
    await s.page.keyboard.press('Escape'); await s.page.waitForTimeout(150);
    assert.deepEqual((await estado()).recuadros, []);
  }
  for (const id of ids) { const p = await s.page.evaluate(id => __plano(id), id); await s.page.keyboard.down('Shift'); await s.page.mouse.click(p.x, p.y); await s.page.keyboard.up('Shift'); await s.page.waitForTimeout(150); }
  let e = await estado(); assert.equal(e.sel, 'group:' + [...ids].sort((a, b) => a - b).join(','), 'Mayús acumula la selección'); assert.deepEqual(e.recuadros, [...ids].sort((a, b) => a - b));
  await s.page.keyboard.press('Escape'); await s.page.waitForTimeout(150);
  // Recuadro: desde un punto vacío del suelo, englobando por completo dos muebles pequeños.
  const caja = await s.page.evaluate(() => { const porNombre = ['Puf redondo', 'Mesa auxiliar'].map(n => S.i.find(i => i.n === n)); const [a, b] = porNombre.every(Boolean) ? porNombre : __muebles().slice(-2).map(id => S.i.find(i => i.id === id)); const r = c2.getBoundingClientRect();
    const x0 = Math.min(a.x - a.w / 2, b.x - b.w / 2) - 15, y0 = Math.min(a.y - a.d / 2, b.y - b.d / 2) - 15, x1 = Math.max(a.x + a.w / 2, b.x + b.w / 2) + 15, y1 = Math.max(a.y + a.d / 2, b.y + b.d / 2) + 15;
    const dentro = S.i.filter(it => !it.hid && it.x - it.w / 2 >= x0 && it.x + it.w / 2 <= x1 && it.y - it.d / 2 >= y0 && it.y + it.d / 2 <= y1).map(it => it.id);
    return { a: [r.left + x0 * k + ox, r.top + y0 * k + oy], b: [r.left + x1 * k + ox, r.top + y1 * k + oy], dentro, vacio: !planFurnitureAt(x0, y0) && !planWallAt(x0, y0) }; });
  assert.ok(caja.vacio, 'el recuadro empieza en una zona vacía');
  await s.page.mouse.move(...caja.a); await s.page.mouse.down(); for (let i = 1; i <= 8; i++) await s.page.mouse.move(caja.a[0] + (caja.b[0] - caja.a[0]) * i / 8, caja.a[1] + (caja.b[1] - caja.a[1]) * i / 8); await s.page.mouse.up(); await s.page.waitForTimeout(200);
  e = await estado(); const sel = e.sel || ''; assert.ok(caja.dentro.every(id => sel.includes(String(id))), 'el recuadro selecciona los muebles que contiene (' + sel + ')');
  await s.page.keyboard.press('Escape'); await s.page.waitForTimeout(150);
  e = await estado(); assert.equal(e.builds, 0, 'ninguna reconstrucción al seleccionar desde el plano en la vista dual'); assert.ok(e.alDia);
  // En 2D puro, igual que antes: sin reconstrucciones.
  await s.page.click('#mv2'); await s.page.waitForTimeout(400); await reiniciar();
  const p = await s.page.evaluate(id => __plano(id), ids[0]); await s.page.mouse.click(p.x, p.y); await s.page.keyboard.press('Escape'); await s.page.waitForTimeout(200);
  assert.equal((await estado()).builds, 0, 'en 2D tampoco reconstruye');
  assert.deepEqual(sinErrores(s), []);
  await s.ctx.close();
});

test('dual, lado 2D: arrastrar un mueble reconstruye una vez al terminar y deja ambas vistas sincronizadas', opciones, async () => {
  const { s, estado, reiniciar } = await editor();
  await s.page.click('#mvDual'); await s.page.waitForTimeout(600); await s.page.evaluate(() => { frameProject(); draw(); }); await s.page.waitForTimeout(300);
  const pieza = await s.page.evaluate(() => { const id = __muebles().find(id => { const it = S.i.find(i => i.id === id); return fits(Object.assign({}, it, { x: it.x + 30 })); }); return { id, ...__plano(id), k }; });
  assert.ok(pieza.id, 'un mueble que se puede desplazar 30 cm');
  await reiniciar();
  const x0 = await s.page.evaluate(id => S.i.find(i => i.id === id).x, pieza.id);
  await s.page.mouse.move(pieza.x, pieza.y); await s.page.mouse.down(); for (let i = 1; i <= 10; i++) await s.page.mouse.move(pieza.x + 30 * pieza.k * i / 10, pieza.y); await s.page.mouse.up(); await s.page.waitForTimeout(400);
  const r = await s.page.evaluate(id => { const it = S.i.find(i => i.id === id), g = root.children.find(n => n.userData.id === id && !n.userData.editorOverlay); return { x: it.x, malla: g.position.x, z: it.y, mallaZ: g.position.z }; }, pieza.id);
  const e = await estado();
  assert.ok(Math.abs(r.x - x0 - 30) <= 10, 'el mueble se desplaza (' + x0 + ' → ' + r.x + ')');
  assert.equal(e.builds, 1, 'una reconstrucción al terminar el desplazamiento'); assert.ok(e.alDia, 'la escena queda al día');
  assert.ok(Math.abs(r.malla - r.x) < .5 && Math.abs(r.mallaZ - r.z) < .5, 'el 3D muestra el mueble en su nueva posición');
  // La selección siguiente ya no paga ninguna reconstrucción diferida.
  await reiniciar(); const otro = await s.page.evaluate(id => { const o = __muebles().find(x => x !== id); return { id: o, ...__plano(o) }; }, pieza.id);
  await s.page.mouse.click(otro.x, otro.y); await s.page.keyboard.press('Escape'); await s.page.waitForTimeout(200);
  assert.equal((await estado()).builds, 0, 'la selección siguiente no reconstruye');
  // Deshacer (edición real) sigue reconstruyendo.
  await reiniciar(); await s.page.evaluate(() => undo()); await s.page.waitForTimeout(300);
  const d = await estado(); assert.ok(d.builds >= 1 && d.alDia, 'deshacer reconstruye');
  assert.deepEqual(sinErrores(s), []);
  await s.ctx.close();
});

test('calidad y vistas: calidad activa 0, cambio de calidad 1, cambios de vista 0, cambio pendiente 1', opciones, async () => {
  const { s, estado, reiniciar } = await editor();
  const pulsar = async id => { await reiniciar(); await s.page.click(id); await s.page.waitForTimeout(500); const e = await estado(); return e.builds; };
  const r = {
    mismaCalidad: await pulsar('#mvm'), aRealista: await pulsar('#mvq'), realistaOtraVez: await pulsar('#mvq'),
    a2D: await pulsar('#mv2'), de2DaRealista: await pulsar('#mvq'), aDual: await pulsar('#mvDual'), deDualaRealista: await pulsar('#mvq'),
    aRapida: await pulsar('#mvf'), deRapidaAMateriales: await pulsar('#mvm'),
  };
  assert.deepEqual(r, { mismaCalidad: 0, aRealista: 1, realistaOtraVez: 0, a2D: 0, de2DaRealista: 0, aDual: 0, deDualaRealista: 0, aRapida: 1, deRapidaAMateriales: 1 });
  assert.equal(await s.page.evaluate(() => $('#sq').value), 'm');
  // (El paso por el diseño compacto sin reconstruir se comprobó aparte: depende también de la corrección del diseño
  // adaptable, y esta prueba debe poder ejecutarse sin ella.)
  // Un cambio pendiente sigue reconstruyendo al pulsar la calidad activa.
  await s.page.evaluate(() => { S.i[0].x += 1; });
  assert.equal(await pulsar('#mvm'), 1, 'con un cambio pendiente, la calidad activa reconstruye una vez');
  assert.ok((await estado()).alDia);
  assert.deepEqual(sinErrores(s), []);
  await s.ctx.close();
});

test('calidad: resultado idéntico a una reconstrucción completa (materiales, luces, sombras, techos, capas y cámara)', opciones, async () => {
  const { s } = await editor();
  await s.page.evaluate(() => { vw('iso'); frameProject(); stopOrbit?.(); oc.enableDamping = false; editorHidden.add('item:' + S.i.find(i => /Sofá/.test(i.n)).id); draw(); });
  const res = await s.page.evaluate(async () => {
    const foto = async () => { keepRendering(); await __esperar(1500); const c = document.createElement('canvas'); c.width = r3.domElement.width; c.height = r3.domElement.height; const x = c.getContext('2d'); x.drawImage(r3.domElement, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
    const comparar = (a, b) => { let n = 0; for (let k = 0; k < a.length; k += 4) if (Math.max(Math.abs(a[k] - b[k]), Math.abs(a[k + 1] - b[k + 1]), Math.abs(a[k + 2] - b[k + 2])) > 8) n++; return n; };
    const grafico = () => { let visibles = 0, sombras = 0; root.traverse(o => { if (o.isMesh && o.visible && !layerMeshHidden(o)) { visibles++; if (o.castShadow) sombras++; } });
      return JSON.stringify({ sombras: r3.shadowMap.enabled, sol: sun.castShadow, exp: r3.toneMappingExposure, hemi: hemi.intensity, fill: fill.intensity, rim: rim.intensity, ratio: r3.getPixelRatio(), techos: showCeil, visibles, sombras, cam: cam.position.toArray().map(v => Math.round(v)) }); };
    const out = [];
    for (const techos of [false, true]) for (const q of ['f', 'm', 'q']) {
      if (showCeil !== techos) { showCeil = techos; $('#ckc').checked = techos; build3d(); }
      setMode('2d'); await __esperar(200); $('#mv' + q).click(); await __esperar(300);   // camino optimizado: 2D → calidad
      const A = await foto(), gA = grafico();
      build3d(); const B = await foto(), gB = grafico();                                // referencia: reconstrucción completa
      out.push({ q, techos, pixeles: comparar(A, B), mismoEstado: gA === gB, estado: gA === gB ? null : [gA, gB] });
    }
    return out;
  });
  for (const r of res) { assert.equal(r.pixeles, 0, `calidad ${r.q}, techos ${r.techos}: misma imagen`); assert.ok(r.mismoEstado, `calidad ${r.q}, techos ${r.techos}: mismo estado gráfico ${JSON.stringify(r.estado)}`); }
  assert.deepEqual(sinErrores(s), []);
  await s.ctx.close();
});
