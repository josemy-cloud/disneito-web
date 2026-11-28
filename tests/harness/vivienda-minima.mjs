// Vivienda mínima determinista para las pruebas de R1.4 y del diseño adaptable: cocina (muebles con puertas y
// electrodomésticos) y salón (muebles sin piezas móviles y una lámpara de pie), con pintura de paredes y techos de
// pintura. Se genera con el catálogo de NuHio y se abre con openDraft(), como un archivo importado (migrate incluido).
// Las piezas están separadas para que cada una se pueda pulsar en 2D y en 3D.
// Uso: await page.evaluate(`(${proyectoMinimo})()`)
export function proyectoMinimo() {
  S = migrate({ w: [], o: [], i: [], cm: [], ms: [], rooms: [], rv: [], id: 1 }); S.nm = 'Prueba R1.4 · vivienda mínima'; S.pt = '#f1ede4';
  room(0, 0, 500, 400); room(520, 0, 600, 450);
  const poner = (n, x, y, r = 0) => { const e = LIB.find(x => x.n === n); if (!e) throw new Error('Falta en el catálogo: ' + n); S.i.push(Object.assign(JSON.parse(JSON.stringify(e)), { id: nid(), x, y, r, op: [] })); };
  poner('Mueble bajo cocina 60', 80, 60); poner('Mueble bajo cocina 60', 160, 60); poner('Horno', 260, 60); poner('Lavavajillas', 340, 60);
  poner('Frigorífico', 430, 60); poner('Armario 2 puertas', 110, 320, 180);
  poner('Sofá 2 plazas', 700, 120); poner('Mesa de comedor', 920, 120); poner('Planta', 1060, 60); poner('Butaca', 640, 300);
  poner('Puf redondo', 760, 300); poner('Mesa auxiliar', 860, 300); poner('Librería', 960, 280); poner('Lámpara de pie', 1080, 200);
  roomsUpdate(); for (const R of S.rooms) R.ceil = { ...(R.ceil || {}), on: true, h: 250, m: null };
  openDraft(JSON.stringify(S));
}
