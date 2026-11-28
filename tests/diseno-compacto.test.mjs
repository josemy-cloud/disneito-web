// Diseño adaptable: al pasar de escritorio a compacto (≤ 1050 px, p. ej. al acoplar DevTools) y volver, la barra de
// herramientas (#tools), el panel de luces (#lightsDock) y el control de cámara (#v3) vuelven a su sitio. Son los
// mismos elementos (con sus eventos), sin duplicados ni nodos de texto «null». La selección, las herramientas, el panel
// de propiedades, el panel de luces y la navegación siguen funcionando, sin errores, en 2D, 3D y dual.
// Antes de la corrección, el panel móvil se retiraba con los elementos dentro y desaparecían del documento.
// Ejecutar: node --test tests/diseno-compacto.test.mjs   (Chrome en CHROME_BIN)
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium, abrirReal, entrarAlEditor } from './harness/real-harness.mjs';

// Proyecto propio de esta prueba (independiente de las de R1.4): un salón con un sofá, una lámpara de pie y una mesa.
function proyectoSalon() {
  S = migrate({ w: [], o: [], i: [], cm: [], ms: [], rooms: [], rv: [], id: 1 }); S.nm = 'Prueba · diseño compacto'; S.pt = '#f1ede4';
  room(0, 0, 600, 450);
  const poner = (n, x, y) => { const e = LIB.find(x => x.n === n); if (!e) throw new Error('Falta en el catálogo: ' + n); S.i.push(Object.assign(JSON.parse(JSON.stringify(e)), { id: nid(), x, y, r: 0, op: [] })); };
  poner('Sofá 2 plazas', 300, 220); poner('Lámpara de pie', 520, 360); poner('Mesa de comedor', 130, 360);
  roomsUpdate(); for (const R of S.rooms) R.ceil = { ...(R.ceil || {}), on: true, h: 250, m: null };
  openDraft(JSON.stringify(S));
}

let browser;
test.before(async () => { browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); });
test.after(async () => { await browser?.close(); });
const sinErrores = s => s.errores.filter(e => !e.startsWith('dialog:'));

async function editor() {
  const s = await abrirReal(browser);
  await entrarAlEditor(s.page);
  await s.page.evaluate(`(${proyectoSalon})()`);
  await s.page.evaluate(async () => {
    window.__esperar = ms => new Promise(ok => setTimeout(ok, ms)); await __esperar(800);
    window.__originales = { tools: document.getElementById('tools'), lightsDock: document.getElementById('lightsDock'), v3: document.getElementById('v3') };
    // Estado de la interfaz: los tres elementos (únicos, originales y en su sitio), sin «null» ni paneles móviles.
    window.__estado = () => {
      const r = {};
      for (const id of ['tools', 'lightsDock', 'v3']) { const l = document.querySelectorAll('#' + id); r[id] = { n: l.length, original: l[0] === __originales[id], conectado: !!l[0]?.isConnected, padre: l[0]?.parentElement?.id || l[0]?.parentElement?.className }; }
      const textos = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (w.nextNode()) if (w.currentNode.textContent === 'null') textos.push(w.currentNode.parentElement?.id);
      r.textoNull = textos.length; r.panelesMoviles = ['mobileContext', 'mobileViews', 'mobileBar'].filter(id => document.getElementById(id)).length;
      r.compacto = useCompact(); r.fitAntesDeLuces = document.getElementById('fitProject')?.previousElementSibling === __originales.lightsDock;
      return r; };
  });
  return s;
}
const ancho = async (s, w) => { await s.page.setViewportSize({ width: w, height: 900 }); await s.page.waitForFunction(c => useCompact() === c && document.body.classList.contains('compact-workspace') === c, w <= 1050, { timeout: 10000 }); await s.page.waitForTimeout(400); };

for (const vista of ['2d', '3d', 'dual']) {
  test(`vista ${vista}: tres ciclos escritorio → compacto → escritorio conservan la interfaz y sus controles`, { timeout: 240000 }, async () => {
    const s = await editor();
    await s.page.evaluate(async v => { setMode(v); await __esperar(500); }, vista);
    for (let ciclo = 1; ciclo <= 3; ciclo++) {
      await ancho(s, 1000);
      const c = await s.page.evaluate(() => __estado());
      for (const id of ['tools', 'lightsDock', 'v3']) assert.ok(c[id].n === 1 && c[id].original && c[id].conectado, `${vista} ciclo ${ciclo}: ${id} dentro del diseño compacto`);
      await ancho(s, 1400);
      const e = await s.page.evaluate(() => __estado());
      for (const id of ['tools', 'lightsDock', 'v3']) assert.ok(e[id].n === 1 && e[id].original && e[id].conectado, `${vista} ciclo ${ciclo}: ${id} de vuelta, único y original (${JSON.stringify(e[id])})`);
      assert.equal(e.tools.padre, 'view', 'la barra de herramientas vuelve a la vista'); assert.equal(e.v3.padre, 'cameraDock'); assert.ok(e.fitAntesDeLuces, 'el panel de luces vuelve junto a Encuadrar');
      assert.equal(e.textoNull, 0, 'sin nodos de texto «null»'); assert.equal(e.panelesMoviles, 0, 'sin paneles móviles en el escritorio');
    }
    // La vista dual pasa a 2D en el diseño compacto (comportamiento existente): se vuelve a la vista de la prueba.
    await s.page.evaluate(async v => { if (mode + (dualView ? 'dual' : '') !== v) setMode(v); await __esperar(400); }, vista);
    // Barra de herramientas: los botones originales responden (herramienta Pared y Escape para volver a Seleccionar).
    const herramienta = await s.page.evaluate(async () => { const b = [...__originales.tools.querySelectorAll('button')].find(b => /pared/i.test(b.title + b.textContent)); if (!b) return 'sin botón'; b.click(); await __esperar(100); const t1 = tool; return t1; });
    assert.equal(herramienta, 'wall', 'la herramienta Pared se activa desde la barra');
    await s.page.keyboard.press('Escape'); assert.equal(await s.page.evaluate(() => tool), 'sel');
    // La herramienta Pared pasa a 2D desde el 3D (comportamiento existente): se vuelve a la vista de la prueba.
    await s.page.evaluate(async v => { if (mode + (dualView ? 'dual' : '') !== v && !(v === 'dual' && dualView)) setMode(v); await __esperar(400); }, vista);
    // Selección y panel de propiedades: clic real en el sofá (en el plano o en el 3D, según la vista).
    const punto = await s.page.evaluate(() => { const it = S.i.find(i => /Sofá/.test(i.n));
      // En el plano se centra el sofá: tras los cambios de tamaño, el desplazamiento del plano puede dejarlo fuera de la vista.
      if (mode === '2d' || dualView) { ox = c2.clientWidth / 2 - it.x * k; oy = c2.clientHeight / 2 - it.y * k; draw(); const r = c2.getBoundingClientRect(); return { x: r.left + it.x * k + ox, y: r.top + it.y * k + oy, id: it.id, n: it.n }; }
      const g = root.children.find(n => n.userData.id === it.id && !n.userData.editorOverlay); const c = new T.Box3().setFromObject(g).getCenter(new T.Vector3()); oc.enableDamping = false; oc.target.copy(c); cam.position.set(c.x + 120, c.y + 200, c.z + 180); oc.update(); cam.updateMatrixWorld(true);
      const p = c.clone().project(cam), r = r3.domElement.getBoundingClientRect(); return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height, id: it.id, n: it.n }; });
    await s.page.mouse.click(punto.x, punto.y); await s.page.waitForTimeout(300);
    const sel1 = await s.page.evaluate(() => ({ sel: sel ? sel.k + ':' + sel.id : null, panel: $('#pr')?.textContent || document.querySelector('h4')?.textContent || '' }));
    assert.equal(sel1.sel, 'i:' + punto.id, 'el clic selecciona el sofá'); assert.ok(sel1.panel.includes(punto.n), 'el panel de propiedades muestra el sofá');
    await s.page.keyboard.press('Escape'); await s.page.waitForTimeout(200);
    // Panel de luces y navegación (en 3D o dual).
    if (vista !== '2d') {
      const luces = await s.page.evaluate(async () => { const d = __originales.lightsDock; d.querySelector('summary').click(); await __esperar(200); return { abierto: d.open, visible: !d.hidden, texto: $('#lightsList').textContent }; });
      assert.ok(luces.abierto && luces.visible, 'el panel de luces se abre'); assert.match(luces.texto, /Lámpara/i, 'lista la lámpara del proyecto');
      const camara = await s.page.evaluate(async () => { const antes = cam.position.toArray().map(Math.round).join(); $('#vT').click(); await __esperar(300); return antes !== cam.position.toArray().map(Math.round).join(); });
      assert.ok(camara, 'el botón de vista cenital mueve la cámara');
    }
    assert.deepEqual(sinErrores(s), [], 'sin errores de JavaScript');
    await s.ctx.close();
  });
}
