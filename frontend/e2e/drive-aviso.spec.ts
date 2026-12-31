import { test, expect, Page } from '@playwright/test';
import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { abrirConDemo } from './helpers';

// Google simulado: nunca se llama al de verdad. `estado` es lo que responde Drive y `archivos`, lo que hay guardado.
type Archivo = { id: string; name: string; texto: string; md5Checksum: string; modifiedTime: string; parents: string[] };
type Google = { estado: number | 'sinred'; subidas: string[]; nombres: string[]; archivos: Archivo[]; carpetas: string[] };

const archivo = (name: string, texto: string, parents = ['c1']): Archivo =>
  ({ id: `id-${name}`, name, texto, md5Checksum: createHash('md5').update(texto).digest('hex'), modifiedTime: new Date().toISOString(), parents });

async function prepararGoogle(page: Page): Promise<Google> {
  const g: Google = { estado: 200, subidas: [], nombres: [], archivos: [], carpetas: [] };
  await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({
    contentType: 'text/javascript',
    body: `window.google={accounts:{oauth2:{revoke(){},initTokenClient:(c)=>({requestAccessToken:()=>c.callback({access_token:'prueba'})})}}};`,
  }));
  await page.route('https://www.googleapis.com/**', async (r) => {
    const url = new URL(r.request().url());
    const metodo = r.request().method();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (metodo === 'OPTIONS') return r.fulfill({ status: 204, headers });
    if (url.pathname.endsWith('/about')) return r.fulfill({ json: { user: { emailAddress: 'prueba@example.com' } }, headers });
    if (g.estado === 'sinred') return r.abort();
    if (g.estado !== 200) return r.fulfill({ status: g.estado, json: {}, headers });

    if (url.pathname.startsWith('/upload/')) {
      const cuerpo = r.request().postDataBuffer()!.toString('utf8');
      const separador = cuerpo.slice(0, cuerpo.indexOf('\r\n'));
      const [meta, texto] = cuerpo.split(separador).slice(1, 3).map((x) => x.slice(x.indexOf('\r\n\r\n') + 4, -2));
      const { name, parents } = JSON.parse(meta);
      const previo = g.archivos.find((x) => url.pathname.endsWith(`/${encodeURIComponent(x.id)}`) || url.pathname.endsWith(`/${x.id}`));
      const nuevo = archivo(name, texto, previo?.parents ?? parents);
      g.subidas.push(metodo);
      g.archivos = [...g.archivos.filter((x) => x !== previo), nuevo];
      return r.fulfill({ json: { id: nuevo.id, md5Checksum: nuevo.md5Checksum }, headers });
    }
    if (metodo === 'POST') { g.carpetas.push(r.request().postDataJSON().name); return r.fulfill({ json: { id: 'c1' }, headers }); }
    if (url.searchParams.get('alt') === 'media') {
      return r.fulfill({ body: g.archivos.find((x) => x.id === decodeURIComponent(url.pathname.split('/').pop()!))!.texto, headers });
    }
    const q = url.searchParams.get('q')!;
    if (q.includes("mimeType='")) return r.fulfill({ json: { files: g.carpetas.length ? [{ id: 'c1' }] : [] }, headers });
    const nombre = /name='(.*?)'/.exec(q)?.[1];
    if (nombre) g.nombres.push(nombre);
    return r.fulfill({ json: { files: g.archivos.filter((x) => !nombre || x.name === nombre) }, headers });
  });
  return g;
}

/** Deja la app como tras recargar con Drive conectado: datos propios, cuenta «conectada» y ningún token en memoria. */
async function abrirConDriveConectado(page: Page, ruta: string, cambios: Record<string, unknown> = {}) {
  await abrirConDemo(page, '/inicio');
  // Se espera a que la app haya guardado sus datos en IndexedDB…
  await expect.poll(() => editarAlmacen(page, null)).toBe(true);
  // …y se cambian con la app cerrada (un fichero suelto del mismo origen): si sigue abierta, los sobrescribe
  await page.goto('/manifest.json');
  expect(await editarAlmacen(page, cambios)).toBe(true);
  await page.goto(ruta);
}

const editarAlmacen = (page: Page, cambios: Record<string, unknown> | null) => page.evaluate((cambios) => new Promise<boolean>((ok) => {
  const p = indexedDB.open('keyval-store');
  p.onsuccess = () => {
    if (!p.result.objectStoreNames.contains('keyval')) return ok(false);
    const s = p.result.transaction('keyval', 'readwrite').objectStore('keyval');
    const q = s.get('cdd-store-cache-v3');
    q.onsuccess = () => {
      const d = q.result && JSON.parse(q.result);
      if (!d?.state?.moduleData || !d.state.cursoData) return ok(false);
      if (!cambios) return ok(true);
      Object.assign(d.state, { dataSource: 'local', isDriveConnected: true, googleClientId: 'prueba', isSidebarOpen: true, ...cambios });
      s.put(JSON.stringify(d), 'cdd-store-cache-v3').onsuccess = () => ok(true);
    };
  };
}), cambios);

const caducado = /no se ha subido a Google Drive porque la conexión ha caducado/;
const fallo = /no se ha subido a Google Drive\. Comprueba la conexión/;

test('tras recargar, avisa de que la conexión ha caducado y no dice «Guardado»', async ({ page }) => {
  const g = await prepararGoogle(page);
  await abrirConDriveConectado(page, '/archivos?tab=nube');
  await expect(page.getByText('Conexión caducada')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sin subir a Drive' })).toBeVisible();
  await page.keyboard.press('Control+s');
  await expect(page.getByText(caducado)).toHaveCount(1);
  await expect(page.getByText(/Proyecto guardado/)).toHaveCount(0);
  expect(g.subidas).toEqual([]);
});

test('al volver a conectar sube lo que estaba abierto y quita el aviso', async ({ page }) => {
  const g = await prepararGoogle(page);
  await abrirConDriveConectado(page, '/archivos?tab=nube');
  await page.getByRole('button', { name: 'Volver a conectar' }).click();
  await expect(page.getByText('Sincronizando con prueba@example.com')).toBeVisible();
  await expect.poll(() => g.subidas.length).toBeGreaterThan(0);
  await expect(page.getByRole('link', { name: 'Sin subir a Drive' })).toHaveCount(0);
  await page.keyboard.press('Control+s');
  await expect(page.getByText(/Proyecto guardado/)).toBeVisible();
});

test('si Drive falla, avisa; si vuelve a funcionar, el aviso se va', async ({ page }) => {
  const g = await prepararGoogle(page);
  await abrirConDriveConectado(page, '/archivos?tab=nube');
  await page.getByRole('button', { name: 'Volver a conectar' }).click();
  await expect.poll(() => g.subidas.length).toBeGreaterThan(1);

  for (const estado of ['sinred', 500] as const) {
    const antes = g.subidas.length;
    g.estado = estado;
    await page.keyboard.press('Control+s');
    await expect(page.getByText(fallo)).toHaveCount(1);
    await expect(page.getByRole('link', { name: 'Sin subir a Drive' })).toBeVisible();
    expect(g.subidas.length).toBe(antes);
    g.estado = 200;
    await page.keyboard.press('Control+s');
    await expect(page.getByRole('link', { name: 'Sin subir a Drive' })).toHaveCount(0);
  }

  // Google deja de aceptar el permiso (caduca al cabo de una hora)
  g.estado = 401;
  await page.keyboard.press('Control+s');
  await expect(page.getByText(caducado)).toHaveCount(1);
  await expect(page.getByText('Conexión caducada')).toBeVisible();
});

// La app trae su Client ID; solo lo pide si se compila con NEXT_PUBLIC_GOOGLE_CLIENT_ID vacío
test('solo pide el Client ID si la app no trae el suyo', async ({ page }) => {
  await prepararGoogle(page);
  await abrirConDriveConectado(page, '/archivos?tab=nube', { isDriveConnected: false, googleClientId: '' });
  await page.getByRole('button', { name: 'Conectar con Google' }).click();
  if (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID !== '') {
    await expect(page.getByText('Sincronizando con prueba@example.com')).toBeVisible();
    await expect(page.getByText('Credenciales OAuth')).toHaveCount(0);
  } else {
    await expect(page.getByText('Introduce tu Google Client ID primero.')).toBeVisible();
    await expect(page.getByText('Credenciales OAuth')).toBeVisible();
  }
});

test('en la app de escritorio no se conectan cuentas: se explica la carpeta de la nube', async ({ page }) => {
  await abrirConDemo(page, '/inicio');
  await page.addInitScript(() => { (window as unknown as { isTauri: boolean }).isTauri = true; });
  await page.goto('/archivos?tab=nube');
  await expect(page.getByRole('heading', { name: 'Guarda en tu carpeta de Google Drive u OneDrive' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Conectar con Google' })).toHaveCount(0);
  await expect(page.getByText('Client ID')).toHaveCount(0);
  await page.locator('main').screenshot({ path: 'test-results/nube-escritorio.png' });
});

/** Conecta, espera a que suban los dos documentos abiertos y devuelve sus nombres en Drive. */
async function nombresSubidos(page: Page, g: Google, aviso = /Proyecto guardado/) {
  g.nombres.length = 0;
  await page.getByRole('button', { name: 'Volver a conectar' }).click();
  await expect.poll(() => new Set(g.nombres).size).toBe(2);
  await page.keyboard.press('Control+s');
  await expect(page.getByText(aviso).first()).toBeVisible();
  return [...new Set(g.nombres)].sort();
}

test('dos documentos sin nombre no se sustituyen en Drive, y cada uno conserva el suyo', async ({ page }) => {
  const g = await prepararGoogle(page);
  const enBlanco = /Todavía no hay nada que guardar/;
  const vacio = { moduleData: null, cursoData: null, activeModuleId: '', activeCursoId: '' };
  await abrirConDriveConectado(page, '/archivos?tab=nube', vacio);
  const primero = await nombresSubidos(page, g, enBlanco);
  expect(primero[0]).toMatch(/^sin-nombre-curso-\d{8}-[a-z]{7}\.fpc$/);
  expect(primero[1]).toMatch(/^sin-nombre-pd-\d{8}-[a-z]{7}\.fpp$/);

  // Tras recargar sigue siendo el mismo documento: mismo nombre
  await page.reload();
  expect(await nombresSubidos(page, g, enBlanco)).toEqual(primero);

  // Otro documento en blanco: otro nombre
  await page.goto('/manifest.json');
  expect(await editarAlmacen(page, vacio)).toBe(true);
  await page.goto('/archivos?tab=nube');
  const segundo = await nombresSubidos(page, g, enBlanco);
  expect(segundo.filter((n) => primero.includes(n))).toEqual([]);
});

test('un documento con fichero propio sube con el nombre de ese fichero; los de ejemplo no suben', async ({ page }) => {
  const g = await prepararGoogle(page);
  await abrirConDriveConectado(page, '/archivos?tab=nube', {
    pdFileSource: { type: 'local', fileName: 'Mi programación.fpp' }, cursoFileSource: { type: 'local', fileName: 'Mi curso.json' },
  });
  expect(await nombresSubidos(page, g)).toEqual(['Mi curso.fpc', 'Mi programación.fpp']);

  await page.goto('/manifest.json');
  expect(await editarAlmacen(page, { dataSource: 'demo', pdFileSource: { type: 'none' }, cursoFileSource: { type: 'none' } })).toBe(true);
  await page.goto('/archivos?tab=nube');
  g.nombres.length = 0;
  await expect(page.getByText('Conexión caducada')).toBeVisible();
  await page.keyboard.press('Control+s');
  await expect(page.getByText(/Son datos de ejemplo: no se guardan/)).toBeVisible();
  await expect(page.getByText(caducado)).toHaveCount(0);
  expect(g.nombres).toEqual([]);
});

test('conectar es un solo botón: crea una única carpeta «Cuaderno FP» y guarda en ella sin activar nada más', async ({ page }) => {
  const g = await prepararGoogle(page);
  await abrirConDriveConectado(page, '/archivos?tab=nube', { isDriveConnected: false });
  await expect(page.getByText('OneDrive')).toHaveCount(0);
  await page.getByRole('button', { name: 'Conectar con Google' }).click();
  await expect(page.getByRole('list').getByText(/\.fpp$/)).toBeVisible();
  await expect(page.getByRole('list').getByText(/\.fpc$/)).toBeVisible();
  expect(g.carpetas).toEqual(['Cuaderno FP']);
  expect(g.archivos.map((a) => a.parents)).toEqual([['c1'], ['c1']]);
  await page.locator('main').screenshot({ path: 'test-results/nube-web.png' });
});

test('en un ordenador nuevo se abre lo guardado en Drive, y se sigue guardando en el mismo archivo', async ({ page }) => {
  const g = await prepararGoogle(page);
  const demo = JSON.parse(readFileSync('public/demo/202526 P 0223-OA.fpp', 'utf8'));
  g.archivos = [archivo('Mi programación.fpp', JSON.stringify(Array.isArray(demo) ? demo[0] : demo))];
  await abrirConDemo(page, '/archivos?tab=nube');
  await page.getByRole('button', { name: 'Conectar con Google' }).click();
  await expect(page.getByText('Los datos de ejemplo no se suben.')).toBeVisible();
  await page.getByRole('button', { name: 'Abrir Mi programación.fpp' }).click();
  await expect(page.getByText('Abierto desde Google Drive: Mi programación.fpp')).toBeVisible();
  await page.keyboard.press('Control+s');
  await expect.poll(() => g.subidas.length).toBeGreaterThan(0);
  // Solo ese archivo: ni duplicados ni el curso de ejemplo
  expect(g.archivos.map((a) => a.name)).toEqual(['Mi programación.fpp']);
  expect(new Set(g.subidas)).toEqual(new Set(['PATCH']));
});

for (const eleccion of ['Abrir la de Drive', 'Subir la que tengo abierta']) {
  test(`si se guardó desde otro equipo no se pisa: «${eleccion}»`, async ({ page }) => {
    const g = await prepararGoogle(page);
    await abrirConDriveConectado(page, '/archivos?tab=nube', {
      pdFileSource: { type: 'local', fileName: 'P.fpp' }, cursoFileSource: { type: 'local', fileName: 'C.fpc' },
    });
    await page.getByRole('button', { name: 'Volver a conectar' }).click();
    await expect.poll(() => g.archivos.length).toBe(2);

    // Otro equipo guarda la programación
    const deOtro = archivo('P.fpp', JSON.stringify({ ...JSON.parse(g.archivos.find((a) => a.name === 'P.fpp')!.texto), config_contexto: { texto_introduccion: 'DEL OTRO EQUIPO' } }));
    g.archivos = [...g.archivos.filter((a) => a.name !== 'P.fpp'), deOtro];
    const enDrive = () => g.archivos.find((a) => a.name === 'P.fpp')!.texto;

    // Aquí se vuelve con la copia antigua: al recargar y conectar no la sube
    await page.reload();
    await page.getByRole('button', { name: 'Volver a conectar' }).click();
    await expect(page.getByText('En Drive hay otra versión de «P.fpp»')).toBeVisible();
    expect(enDrive()).toBe(deOtro.texto);
    await page.locator('main').screenshot({ path: 'test-results/nube-conflicto.png' });

    await page.getByRole('button', { name: eleccion }).click();
    await expect(page.getByText('En Drive hay otra versión de «P.fpp»')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Sin subir a Drive' })).toHaveCount(0);
    await page.keyboard.press('Control+s');
    await expect(page.getByText(/Proyecto guardado/).first()).toBeVisible();
    expect(enDrive().includes('DEL OTRO EQUIPO')).toBe(eleccion === 'Abrir la de Drive');
  });
}
